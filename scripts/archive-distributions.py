"""Audit cached issuer disclosures separately from IBKR price series."""
import html, json, zipfile, re, hashlib
import datetime as dt
from pathlib import Path
import xml.etree.ElementTree as ET
root=Path('.local/history-center')
folder=root/'audit'
days={int(x.replace('-','')) for x in json.loads((root/'reference.json').read_text())}
days.remove(20250109)
events={}
for path in sorted(folder.glob('*.html')):
    sym=path.stem.upper()
    if sym not in {'SHY','IWM','EFA','EEM','LQD','TLT'}:continue
    data=html.unescape(path.read_text())
    assert sym in re.search('<title>(.*?)</title>',data,re.S).group(1)
    rows=json.JSONDecoder().raw_decode(data.split('"distributionTableData":',1)[1])[0]
    cols={x['name']:x['value'] for x in rows}
    assert len(set(map(len,cols.values())))==1
    events[sym]=[]
    for i,day in enumerate(cols['exDate']):
        if not 20161219<=day<=20261218:continue
        row={k:v[i] for k,v in cols.items()}
        events[sym].append(row)
with zipfile.ZipFile(folder/'msft.xlsx') as z:
    def date(v):
        return int((dt.date(1899,12,30)+dt.timedelta(days=int(v))).strftime('%Y%m%d'))
    rows=ET.fromstring(z.read('xl/worksheets/sheet1.xml')).findall('.//{*}row')
    events['MSFT']=[]
    for r in rows[1:]:
        c={x.get('r')[0]:x.findtext('{*}v') for x in r}
        if not c.get('D') or not c['D'].isdigit():continue
        d=date(c['D'])
        if 20161219<=d<=20261218:
            events['MSFT'].append(dict(exDate=d,totalDistribution=c['B'],recordDate=date(c['E']),payableDate=date(c['F'])))
assert len(events)==7
for sym,records in events.items():
    assert len({r['exDate'] for r in records})==len(records)
    unmatched=0
    for r in records:
        assert r['exDate'] in days and r['payableDate']>=r['exDate'] and float(r['totalDistribution'])>0
        if sym!='MSFT':
            parts=sum(float(r[k]) for k in ('incomeAmount','shortTermCapitalGain','longTermCapitalGain','returnOnCapital'))
            unmatched+=abs(parts-float(r['totalDistribution']))>0.000002
    print(sym,len(records),min(x['exDate'] for x in records),max(x['exDate'] for x in records),unmatched,sum(x['payableDate']>20261218 for x in records))
payload=json.dumps(events,sort_keys=True).encode()
h=hashlib.sha256(payload).hexdigest()
(folder/(h+'.events.json')).write_bytes(payload)
print(h)
