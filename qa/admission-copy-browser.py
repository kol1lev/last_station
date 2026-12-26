"""Real hosted entry with a naturally earned phase-one rescue fixture.
Verify explicit admission copy, geometry and actual reward on phone sizes."""
import json,mimetypes,os,subprocess
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];D=ROOT/'dist';KEY='sever.station.shift.v1';out=Path(os.environ.get('STATION_EVIDENCE','/tmp/station-admission-copy'));out.mkdir(exist_ok=True,parents=True)
fixture=subprocess.check_output(['node','--input-type=module','-e', '''
import {AlphaShift} from './src/game/alpha.ts';import {tutorialGoal} from './src/game/tutorial.ts';import {serialize} from './src/game/save.ts';import {POINTS} from './src/game/layout.ts';
const m=new AlphaShift(),dt=1/60;
for(const key of ['wood','metal','repair','coal','fuel']){const p=tutorialGoal(m);if(p.stage!==key)throw Error(p.stage);for(let i=0;i<1800&&Math.hypot(m.x-p.destination.x,m.y-p.destination.y)>4;i++)m.tick(dt,p.destination.x-m.x,p.destination.y-m.y);for(let i=0;i<900&&tutorialGoal(m)?.stage===key;i++)m.tick(dt,0,0);}
const p={x:POINTS.hall.x,y:POINTS.hall.y+82};for(let i=0;i<1800&&Math.hypot(m.x-p.x,m.y-p.y)>4;i++)m.tick(dt,p.x-m.x,p.y-m.y);
if(!m.fixed||!m.fuelled||m.served||tutorialGoal(m).stage!=='hall')throw Error('invalid natural fixture');console.log(serialize(m));'''],cwd=ROOT,text=True).strip()
legacy_only=os.environ.get('STATION_LEGACY_ONLY')=='1'
if legacy_only:
 raw=json.loads(fixture);raw['state']['served']=1;raw['state']['coins']=6
 # A real historical phase-I payload had no training-marker fields.
 for name in ['tutorialDone','tutorialUpgradeAt','tutorialUpgradeBaseline','tutorialSwordDone']:raw['state'].pop(name,None)
 fixture=json.dumps(raw)
files={str(p.relative_to(D)):p.read_bytes() for p in D.rglob('*')if p.is_file()};errors=[];outside=[]
def serve(r):
 u=urlsplit(r.request.url);key=u.path.removeprefix('/last_station/') or 'index.html'
 if u.hostname=='station.local' and u.path.startswith('/last_station/') and key in files:r.fulfill(body=files[key],content_type=mimetypes.guess_type(key)[0] or 'application/octet-stream')
 else:outside.append(r.request.url);r.abort()
with sync_playwright() as pw:
 for w,h in ([(320,568),(390,844),(844,390)] if legacy_only else [(320,568),(390,844),(844,390),(1280,800)]):
  b=pw.chromium.launch(executable_path=os.environ.get('STATION_CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process','--no-zygote'])
  try:
   p=b.new_page(viewport={'width':w,'height':h},is_mobile=w<1000,has_touch=w<1000,device_scale_factor=1);p.route('**/*',serve);p.on('pageerror',lambda e:errors.append(str(e)));p.add_init_script('if(!localStorage.getItem('+json.dumps(KEY)+'))localStorage.setItem('+json.dumps(KEY)+','+json.dumps(fixture)+')');p.goto('https://station.local/last_station/');p.wait_for_function("()=>document.querySelector('#app').dataset.entry==='game'",timeout=60000)
   p.wait_for_selector('#admitBadge[data-lesson="true"]:not([hidden])',state='visible',timeout=60000)
   r=p.evaluate('''()=>{const e=document.querySelector('#admitBadge'),r=e.getBoundingClientRect(),inner=e.querySelector('.admitPlate').getBoundingClientRect(),rr=[...e.querySelectorAll('.admitLessonRow')].map(el=>{const b=el.getBoundingClientRect(),c=[...el.children].map(x=>x.getBoundingClientRect());return {ok:c.every(x=>x.left>=inner.left-1&&x.right<=inner.right+1&&x.top>=inner.top-1&&x.bottom<=inner.bottom+1)&&c[0].right<=c[1].left+.5,txt:el.innerText,font:getComputedStyle(el).fontSize}});const obstacles=[...document.querySelectorAll('.mission,.meters,#context,#siteInfo,#feedback,#plan,#soundToggle,#stick')].filter(x=>!x.hidden&&x.getBoundingClientRect().width>3&&x.getBoundingClientRect().height>3);return {width:r.width,height:r.height,inViewport:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,rows:rr,overlap:obstacles.filter(x=>{const b=x.getBoundingClientRect();return r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top}).map(x=>x.id||x.className),title:e.title};}''')
   assert r['inViewport'] and r['width']==196 and r['height']==80 and all(x['ok'] and float(x['font'][:-2])>=12 for x in r['rows']) and not r['overlap'],r
   assert 'Работяга тратит' in r['rows'][0]['txt'] and '−8' in r['rows'][0]['txt'] and 'тепла' in r['rows'][0]['txt'] and 'и приносит' in r['rows'][1]['txt'] and '+6' in r['rows'][1]['txt'] and 'монет' in r['rows'][1]['txt'],r
   p.screenshot(path=str(out/f'admission-{"legacy-" if legacy_only else ""}{w}x{h}.png'));print('PASS visible explicit admission',('legacy' if legacy_only else 'new'),w,h,r,flush=True)
   if legacy_only:assert p.locator('#taskDisplay').get_attribute('data-tutorial')==''
   if w==390 and not legacy_only:
    p.locator('#route').tap();p.wait_for_function("()=>Number(document.querySelector('#tokens').textContent)>=6",timeout=60000);p.evaluate("window.dispatchEvent(new Event('pagehide'))");m=json.loads(p.evaluate('localStorage.getItem('+json.dumps(KEY)+')'))['state'];assert m['served']>=1 and m['coins']==6*m['served'];print('PASS actual first guest',m['served'],m['coins'],flush=True)
  finally:b.close()
 assert not errors and not outside,(errors,outside)
