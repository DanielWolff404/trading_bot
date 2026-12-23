"""Generate an independent calendar reference only. Never synthesize prices."""
import exchange_calendars as xc
import json
from pathlib import Path
calendar=xc.get_calendar('XNYS',start='2016-12-19',end='2026-12-18')
reference={str(k.date()):[int(r.open.timestamp()*1000),int(r.close.timestamp()*1000)]
           for k,r in calendar.schedule.iterrows()}
Path('.local/history-center/reference.json').write_text(json.dumps(reference))
print(xc.__version__,len(reference))
