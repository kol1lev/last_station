"""Real offline browser: prominent development banner, nonblocking control and no replay."""
import json, os, subprocess, time
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]; KEY='sever.station.shift.v1'
FILE=(ROOT/'local-play'/'Последний вокзал.html').as_uri()
fixture=subprocess.check_output(['node','--input-type=module','-e', '''
import {AlphaShift} from './src/game/alpha.ts';import {serialize} from './src/game/save.ts';
const m=Object.assign(new AlphaShift(),{x:1260,y:727,fixed:true,fuelled:true,heat:80,coins:100,served:4,queue:1,passengers:[{id:1,x:1292,y:719,state:'wait'}],stoveBuild:{wood:2,scrap:1}});console.log(serialize(m));
'''],cwd=ROOT,text=True).strip()
out=Path(os.environ.get('STATION_EVIDENCE','/tmp/station-phase-visual'));out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
 for w,h,touch,reduced in [(320,568,True,False),(390,844,True,False),(844,390,True,False),(1280,800,False,False),(390,844,True,True)]:
  b=p.chromium.launch(executable_path=os.environ.get('STATION_CHROMIUM'),args=['--no-sandbox','--disable-gpu','--single-process','--no-zygote'])
  pg=b.new_page(viewport={'width':w,'height':h},is_mobile=touch,has_touch=touch,device_scale_factor=1);errors=[];remote=[]
  if reduced:pg.emulate_media(reduced_motion='reduce')
  pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('request',lambda r:remote.append(r.url) if r.url.startswith(('http:','https:')) else None)
  pg.add_init_script('if(!localStorage.getItem(%s))localStorage.setItem(%s,%s)'%(json.dumps(KEY),json.dumps(KEY),json.dumps(fixture)))
  pg.goto(FILE);pg.locator('canvas').wait_for();pg.wait_for_function("()=>document.querySelector('#app').dataset.phaseCue==='development'&&+getComputedStyle(document.querySelector('#phaseBanner')).opacity>=.85")
  geo=pg.evaluate('''()=>{const el=document.querySelector('#phaseBanner'),rect=el.getBoundingClientRect(),t=document.createRange();t.selectNodeContents(el.querySelector('span'));const r=t.getBoundingClientRect(),isOver=q=>rect.left<q.right&&rect.right>q.left&&rect.top<q.bottom&&rect.bottom>q.top;return {text:el.innerText,rect:rect.toJSON(),glyph:r.toJSON(),overlap:['#taskDisplay','#route','.meters','#admitBadge','#context','#feedback'].filter(s=>{const q=document.querySelector(s);return q.getClientRects().length&&isOver(q.getBoundingClientRect())}),pointer:getComputedStyle(el).pointerEvents,tint:getComputedStyle(document.querySelector('#field'),'::after').opacity,chapter:getComputedStyle(document.querySelector('#chapter')).display};}''')
  assert geo['text']=='Фаза 2\nРазвитие' and geo['pointer']=='none' and geo['chapter']=='none' and float(geo['tint'])>.3,geo
  assert not geo['overlap'],(w,h,geo)
  r,g=geo['rect'],geo['glyph'];assert r['left']>=0 and r['top']>=0 and r['right']<=w and r['bottom']<=h and g['left']>=r['left'] and g['right']<=r['right'] and g['top']>=r['top']-1 and g['bottom']<=r['bottom']+1,geo
  pg.screenshot(path=str(out/f'cue-{w}x{h}-{reduced}.png'))
  # An actual pointer/keyboard pause during the cue cancels it. Resume and
  # reload stay in phase 2 without redisplaying the celebration.
  if touch:pg.locator('#pause').tap()
  else:pg.keyboard.press('p')
  pg.wait_for_selector('#modal:not([hidden])');pg.wait_for_function("()=>document.querySelector('#phaseBanner').hidden&&!document.querySelector('#app').dataset.phaseCue")
  if touch:pg.locator('#resume').tap()
  else:pg.keyboard.press('Escape')
  pg.wait_for_selector('#modal',state='hidden');pg.evaluate("window.dispatchEvent(new Event('pagehide'))");s=json.loads(pg.evaluate('localStorage.getItem(%s)'%json.dumps(KEY)))['state'];assert s['served']==5 and s['phase']==2
  pg.reload();pg.wait_for_function("()=>document.querySelector('#app').dataset.phase==='2'");assert pg.locator('#phaseBanner').is_hidden() and pg.locator('#chapter').is_visible()
  assert not errors and not remote,(errors,remote)
  print('PASS development actual browser',w,h,'reduced',reduced,'badge',r['width'],r['height'],'no collisions, pause/reload no replay',flush=True);b.close()
