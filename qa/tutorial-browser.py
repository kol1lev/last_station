"""Actual offline entry, optional route targets the same real tutorial objects."""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];KEY='sever.station.shift.v1';FILE=(ROOT/'local-play'/'Последний вокзал.html').as_uri();out=Path(os.environ.get('STATION_EVIDENCE','/tmp/station-tutorial-browser'));out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('STATION_CHROMIUM'),args=['--no-sandbox','--disable-gpu','--single-process','--no-zygote']);p=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=1);errors=[];remote=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:remote.append(r.url) if r.url.startswith(('http:','https:')) else None);p.goto(FILE);p.locator('#introStart').tap();p.wait_for_selector('canvas');
 stages=['wood','metal','repair','coal','fuel','hall','upgrade',''];
 for stage,next_stage in zip(stages,stages[1:]):
  p.wait_for_function("(s)=>document.querySelector('#taskDisplay').dataset.tutorial===s",arg=stage,timeout=60000);p.screenshot(path=str(out/f'tutorial-{stage}.png'))
  if stage=='upgrade':
   for _ in range(12):
    if p.locator('#taskDisplay').get_attribute('data-tutorial')==next_stage:break
    old=p.locator('#route').get_attribute('title');p.locator('#route').tap()
    p.wait_for_function("([old,next])=>document.querySelector('#taskDisplay').dataset.tutorial===next||document.querySelector('#route').title!==old",arg=[old,next_stage],timeout=60000)
   assert p.locator('#taskDisplay').get_attribute('data-tutorial')==next_stage
  else:
   p.locator('#route').tap();p.wait_for_function("(s)=>document.querySelector('#taskDisplay').dataset.tutorial===s",arg=next_stage,timeout=60000)
  print('PASS actual route button',stage,'→',next_stage or 'finished',p.locator('#readout').inner_text().replace('\n',' / '),flush=True)
  if stage=='hall':assert p.locator('#admitCost').text_content()=='−8' and p.locator('#admitReward').text_content()=='+6'
 p.evaluate("window.dispatchEvent(new Event('pagehide'))");s=json.loads(p.evaluate("localStorage.getItem(%s)"%json.dumps(KEY)))['state'];assert s['tutorialDone'] and s['pack']>=1 and s['served']>=1
 p.reload();p.wait_for_function("()=>document.querySelector('#app').dataset.entry==='game'");assert p.locator('#taskDisplay').get_attribute('data-tutorial')=='' and not errors and not remote,(errors,remote);print('PASS tutorial finished/save/reload never replays',flush=True);b.close()
