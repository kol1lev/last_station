"""Read-only browser QA of a local production snapshot. Uses actual UI interactions."""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import json,time,math,hashlib,mimetypes,os
root=Path(__file__).resolve().parents[1];out=Path(os.getenv('STATION_EVIDENCE','/tmp/station-clarity-evidence'));out.mkdir(parents=True,exist_ok=True)
dist=Path(os.getenv('DIST',str(root/'dist')));files={str(f.relative_to(dist)):f.read_bytes()for f in dist.rglob('*')if f.is_file()}
key='sever.station.shift.v1';outside=[];errors=[];start=time.monotonic()
print('hash',[(k,hashlib.sha256(v).hexdigest()[:12])for k,v in files.items()if k.endswith(('.js','.css'))],flush=True)
def note(*v):print(round(time.monotonic()-start,2),*v,flush=True)
def serve(r):
 u=urlsplit(r.request.url);f=u.path.lstrip('/')or'index.html'
 if u.hostname.endswith('.station.local') and f in files:r.fulfill(body=files[f],content_type=mimetypes.guess_type(f)[0]or'application/octet-stream')
 else:outside.append(r.request.url);r.abort()
def init(b,w,h,touch=False,fixture=None):
 pg=b.new_page(viewport={'width':w,'height':h},is_mobile=touch,has_touch=touch,device_scale_factor=1);pg.route('**/*',serve);pg.on('pageerror',lambda e:errors.append(str(e)))
 if fixture:
  fx=Path(fixture).read_text()
  pg.add_init_script(f'if(!localStorage.getItem({json.dumps(key)}))localStorage.setItem({json.dumps(key)},{json.dumps(fx)})')
 pg.goto('http://qa-'+(Path(fixture).stem if fixture else 'clean')+'.station.local/');pg.wait_for_function("()=>document.querySelector('#app').dataset.entry!=='loading'");
 if pg.locator('#introStart').is_visible():(pg.locator('#introStart').tap if touch else pg.locator('#introStart').click)()
 pg.wait_for_selector('canvas');pg.wait_for_selector('#nextStep');pg.wait_for_timeout(800);return pg
def dims(pg,w,h):
 g=pg.evaluate("""()=>({w:innerWidth,h:innerHeight,sw:document.documentElement.scrollWidth,sh:document.documentElement.scrollHeight,c:document.querySelector('canvas').getBoundingClientRect().toJSON()})""");note('viewport',g);assert g['w']==g['sw']==g['c']['width']==w and g['h']==g['sh']==g['c']['height']==h
def pic(pg,name):pg.screenshot(path=str(out/(name+'.png')))
def saved(pg):return pg.evaluate("(k)=>{try{return JSON.parse(localStorage.getItem(k)).state}catch{return null}}",key)
def nextsave(pg,old=None):
 t=old['age']if old else -1;pg.wait_for_function("([k,t])=>{try{return JSON.parse(localStorage.getItem(k)).state.age>t}catch{return false}}",arg=[key,t],timeout=14000);return saved(pg)
def state_when(pg,cond):
 pg.wait_for_function("(k)=>{try{const s=JSON.parse(localStorage.getItem(k)).state;return "+cond+"}catch{return false}}",arg=key,timeout=18000);return saved(pg)
def snap(tag,s):
 note(tag,{k:s.get(k)for k in ['age','x','y','bag','stoveBuild','coins','layoutVersion','phase','fixed','fuelled','served','drops']})
def hold(pg,k,sec):
 pg.keyboard.down(k);pg.wait_for_timeout(int(sec*1000));pg.keyboard.up(k);pg.wait_for_timeout(80)
def touch(pg,a,b,sec,cancel=False):
 c=pg.context.new_cdp_session(pg)
 def emit(t,v=None):c.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[]if v is None else[{'x':v[0],'y':v[1],'id':1,'radiusX':5,'radiusY':5,'force':1}]})
 emit('touchStart',a)
 for i in range(1,6):
  q=i/5;emit('touchMove',(a[0]+(b[0]-a[0])*q,a[1]+(b[1]-a[1])*q));pg.wait_for_timeout(40)
 pg.wait_for_timeout(int(sec*1000));emit('touchCancel'if cancel else'touchEnd');c.detach()
def readstep(pg):
 s=pg.locator('#nextStep').inner_text();r=pg.locator('#route').get_attribute('title');note('guidance',s,r);assert len(s.strip())>4;return s,r
def info(pg):
 s={k:pg.locator(k).inner_text() for k in ['#infoTitle','#infoBody','#infoEffect','#infoRecipe']}
 s.update({k:pg.locator('#siteInfo').get_attribute(k)for k in['data-site','data-resource']})
 note('info',s);return s
def open_resource(pg,k,touch=False):
 e=pg.locator('[data-info-resource="'+k+'"]')
 if e.count()==0:note('unknown resource chips',pg.locator('[data-info-resource]').evaluate_all('(xs)=>xs.map(x=>x.outerHTML)'));raise AssertionError(k)
 (e.tap if touch else e.click)()
 pg.locator('#siteInfo').wait_for(state='visible')
 s=info(pg);assert s['#infoTitle'].strip() and len(s['#infoBody'].strip())>12 and len(s['#infoEffect'].strip())>8;return s
def route(pg,site,touch=False):
 s,r=readstep(pg);assert site.lower() in (s+' '+(r or '')).lower(),('wrong visible target',site,s,r)
 btn=pg.locator('#route');(btn.tap if touch else btn.click)()
def waitbag(pg,k,n,timeout=16000):pg.wait_for_function("([k,n])=>Number(document.getElementById(k)?.textContent)>=n",arg=[k,n],timeout=timeout)
def check_dom(pg):
 return pg.evaluate("""()=>[...document.querySelectorAll('#nextStep,#siteInfo,#route,#context,#pause,.meters,.mission')].filter(x=>x.getClientRects().length&&getComputedStyle(x).display!='none').map(x=>({id:x.id||x.className,rect:x.getBoundingClientRect().toJSON(),text:x.innerText}))""")
mode=os.getenv('MODE','desktop')
with sync_playwright()as p:
 b=p.chromium.launch(executable_path=os.getenv('STATION_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process','--no-zygote'])
 if mode=='desktop':
  pg=init(b,1280,800);dims(pg,1280,800);assert not pg.locator('#siteInfo').is_visible();pic(pg,'desktop-start');readstep(pg)
  note('initial hud',check_dom(pg));s0=nextsave(pg);snap('initial',s0)
  for k in ['wood','scrap','coal']:open_resource(pg,k);pic(pg,'desktop-resource-'+k)
  # Actual route button guides novice, no knowledge of coordinates.
  route(pg,'лес');waitbag(pg,'wood',2);readstep(pg);pic(pg,'desktop-wood-secured');s=state_when(pg,'s.bag.wood>=2');snap('wood gathered',s)
  route(pg,'печь');pg.wait_for_function("()=>document.querySelector('#nextStep').dataset.target==='scrap'",timeout=18000)
  t=state_when(pg,'s.stoveBuild.wood===2');snap('wood delivered',t);assert t['stoveBuild']['wood']==2 and t['bag']['wood']<s['bag']['wood'];pic(pg,'desktop-wood-delivered');assert not pg.locator('#siteInfo').is_visible()
  pg.reload();pg.wait_for_selector('#nextStep');u=nextsave(pg,t);assert u['stoveBuild']['wood']==2;readstep(pg);pic(pg,'desktop-reload');
  route(pg,'металл');waitbag(pg,'scrap',1);readstep(pg);pic(pg,'desktop-metal-secured')
  route(pg,'печь');pg.wait_for_function("()=>document.querySelector('#nextStep').dataset.target==='coal'",timeout=18000)
  u=state_when(pg,'s.fixed');snap('fixed',u);assert u['fixed'];pic(pg,'desktop-need-fuel')
  route(pg,'карьер');waitbag(pg,'coal',3);readstep(pg);pic(pg,'desktop-coal-secured')
  route(pg,'печь');pg.wait_for_function("()=>document.querySelector('#nextStep').dataset.target==='hall'",timeout=18000)
  u=state_when(pg,'s.fuelled');assert u['fuelled'];snap('fuelled',u);pic(pg,'desktop-fuelled');
  route(pg,'вокзал');pg.wait_for_function("()=>Number(document.querySelector('#guestCount span').textContent)>=1",timeout=18000);u=state_when(pg,'s.coins>0 && s.served>=1');assert u['coins']>0 and u['served']>=1;pic(pg,'desktop-first-passenger');snap('first passenger reward',u)
  pg.keyboard.press('Escape');pg.wait_for_selector('#modal');pg.locator('#again').click();pg.locator('#introStart').click();pg.wait_for_function("()=>document.querySelector('#wood').textContent==='0'");s=nextsave(pg);assert s['phase']==1 and not s['fixed'] and s['served']==0;pic(pg,'desktop-restart')
  note('Desktop actual guided early loop, save/resume, reward and restart PASS')
 elif mode=='mobile':
  pg=init(b,390,844,True);dims(pg,390,844);assert not pg.locator('#siteInfo').is_visible();pic(pg,'portrait-start');readstep(pg);s=nextsave(pg);snap('mobile initial',s)
  for k in ['wood','scrap','coal']:open_resource(pg,k,True);pic(pg,'portrait-resource-'+k)
  # Actual mobile canvas tap on initial visible hall then stove. Tap doesn't move.
  pg.touchscreen.tap(130,155);pg.wait_for_function("()=>document.querySelector('#siteInfo').dataset.site==='hall'");z=info(pg);assert 'печь' in z['#infoBody'].lower();pic(pg,'portrait-tap-hall')
  pg.touchscreen.tap(330,336);pg.wait_for_function("()=>document.querySelector('#siteInfo').dataset.site==='stove'");z=info(pg);assert 'Доски 0/2' in z['#infoRecipe'] and 'Металл 0/1' in z['#infoRecipe'];pic(pg,'portrait-tap-stove');pg.locator('#closeInfo').tap();pg.locator('#siteInfo').wait_for(state='hidden')
  t=nextsave(pg,s);assert math.hypot(t['x']-s['x'],t['y']-s['y'])<1;assert t['coins']==s['coins']
  # Native touch gesture. At startup forest south.
  touch(pg,(190,510),(190,650),.98);assert not pg.locator('#stick').is_visible()
  waitbag(pg,'wood',2);v=state_when(pg,'s.bag.wood>=2');assert v['y']>t['y']+70;pic(pg,'portrait-touch-forest');snap('mobile drag harvested',v)
  readstep(pg)
  pg.set_viewport_size({'width':844,'height':390});pg.wait_for_timeout(600);dims(pg,844,390);pic(pg,'landscape-forest')
  route(pg,'печь',True);pg.wait_for_function("()=>document.querySelector('#nextStep').dataset.target==='scrap'",timeout=18000);u=state_when(pg,'s.stoveBuild.wood===2');assert u['stoveBuild']['wood']==2;snap('mobile route wood delivery',u);pic(pg,'landscape-wood-delivered');note('landscape hud',check_dom(pg))
  pg.locator('#pause').tap();pg.wait_for_selector('#modal');before=pg.locator('#readout').text_content();pg.wait_for_timeout(1000);assert pg.locator('#readout').text_content()==before;pg.locator('#resume').tap()
  note('Mobile actual taps for resource info, drag collection, route delivery, rotation/pause PASS')
 elif mode=='migration':
  fixture=Path(os.environ['STATION_V4_FIXTURE']);pg=init(b,844,390,True,fixture);s=state_when(pg,'s.layoutVersion===3');snap('v4 outskirts migration',s)
  old=json.loads(fixture.read_text())['state'];assert s['layoutVersion']>old['layoutVersion'];assert s['bag']==old['bag'] and s['phase']==old['phase'];assert all(any(q['id']==p['id'] and q['count']==p['count'] and q['resource']==p['resource'] for q in s['drops']) for p in old['drops']);assert len({p['id']for p in s['drops']})==len(s['drops']);pic(pg,'landscape-migrated-v4');note('Migration preserved prior pile exactly; new reserve grove naturally generates new overflow while standing nearby')
 note('errors',errors,'external',outside);assert not outside and not errors
 b.close()
