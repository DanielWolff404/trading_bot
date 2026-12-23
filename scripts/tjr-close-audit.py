"""Offline RTH comparison. Never writes to the candle archive."""
import json, sys, math
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

root = Path(sys.argv[1])
for symbol in 'SPY QQQ AAPL NVDA TSLA MSFT'.split():
    def read(frame):
        return json.loads((root / f'{symbol}-{frame}.json').read_text())
    source = read('schedule')
    stock = source['stock']
    if stock['symbol'] != symbol or stock['currency'] != 'USD':
        raise ValueError(symbol)
    schedule = source['data']
    zone = ZoneInfo(schedule['timeZone'])
    def local(value):
        return datetime.strptime(value,'%Y%m%d-%H:%M:%S').replace(tzinfo=zone)
    def bars(frame):
        record = read(frame)
        if record['stock'] != stock:
            raise ValueError(frame)
        result = {}
        last = ''
        for b in record['data']:
            if not (b['time'] > last and all(math.isfinite(b[k]) for k in ('open','high','low','close','volume'))
                    and b['volume'] >= 0 and 0 < b['low'] <= min(b['open'],b['close'])
                    <= max(b['open'],b['close']) <= b['high']):
                raise ValueError((symbol,frame,b['time']))
            last = b['time']
            result[last if frame=='1d' else datetime.fromisoformat(last.replace('Z','+00:00'))] = b
        return result
    daily = bars('1d')
    reference = {}
    for step in (60,1,5,15,240):
        raw = bars({60:'1h',240:'4h'}.get(step,f'{step}m'))
        rows = {}
        rejected = 0
        for session in schedule['sessions']:
            start,end = map(local,(session['startDateTime'],session['endDateTime']))
            if end <= min(raw) or start > max(raw):
                continue
            if end <= start or start.strftime('%Y%m%d') != session['refDate']:
                raise ValueError(session)
            # Test the observed UTC grid with truncated opening and closing bars.
            grid = [start]
            t = datetime.fromtimestamp(((int(end.timestamp())-1)//(60*step))*60*step,zone)
            while t > start:
                grid.append(t)
                t -= timedelta(minutes=step)
            actual = [t for t in raw if start <= t < end]
            if actual != sorted(grid) or end > datetime.now(zone):
                rejected += 1
                continue
            day = start.date().isoformat()
            if day in rows:
                raise ValueError(day)
            batch = [raw[t] for t in actual]
            rows[day] = (batch[0]['open'],max(b['high'] for b in batch),min(b['low'] for b in batch),
                         batch[-1]['close'],sum(b['volume'] for b in batch))
        if step == 60:
            reference = rows
        if step == 240 and len(sys.argv) == 3:
            with (Path(sys.argv[2]) / f'{symbol}-4h-derived.json').open('x') as out:
                json.dump([dict(zip(('time','open','high','low','close','volume'),(d,*r))) for d,r in rows.items()],out)
        delta = [round(row[3]-daily[d]['close'],6) for d,row in rows.items() if d in daily]
        common = rows.keys() & reference.keys()
        print(symbol,step,len(rows),rejected,len(delta),sum(x!=0 for x in delta),max(map(abs,delta),default=None),
              len(common),sum(rows[d][3]!=reference[d][3] for d in common))
