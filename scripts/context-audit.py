"""Reconcile local checkpoints without exposing any forecast, prompt or key."""
import hashlib
import json
from pathlib import Path
from collections import Counter

root=Path('.local/context-run')
source=Path('.local/prediction/blind.ndjson')
frozen=json.loads((root/'authorization.json').read_text())
assert hashlib.sha256(source.read_bytes()).hexdigest()==frozen['freeze']
ids=[json.loads(line)['digest'] for line in source.read_text().splitlines()]
assert len(ids)==len(set(ids))==120
entries={r['id']:r for r in json.loads(Path('.grok-usage/requests.json').read_text())}
progress=json.loads((root/'progress.json').read_text())
paid=Counter()
times=[]
providers=set()
for k in ids[:progress['count']]:
    receipt=json.loads((root/(k+'.json')).read_text())
    marker=json.loads((root/(k+'.claim')).read_text())
    assert marker['reservation']==receipt['reservation']
    entry=entries[marker['reservation']]
    assert entry['providerId']==receipt['provider'] and receipt['provider'] not in providers
    providers.add(receipt['provider'])
    assert entry['model']==frozen['model'] and entry['usage']['billed']
    ticks=int(receipt['usage']['cost_in_usd_ticks'])
    assert ticks/1e10==entry['usage']['usd']<=marker['reserve']
    paid[entry['at']//86400000]+=ticks
    times.append(entry['at'])
assert all(t>=s+60000 for s,t in zip(times,times[6:]))
assert sum(paid.values())==round(progress['spent']*1e10)
assert sum(paid.values())<=14000000000 and all(n<=5000000000 for n in paid.values())
assert len(list(root.glob('*.claim')))<=min(120,len(times)+1)
print(progress['state'],len(providers),'unique provider receipts, USD',sum(paid.values())/1e10,
      'peak rolling minute',max((sum(t-60000<s<=t for s in times) for t in times),default=0))
