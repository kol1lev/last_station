"""Production entry point, native touchscreen CDP drag, keyboard, fullscreen and pause."""
import os, pathlib, mimetypes, json
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
D=pathlib.Path(__file__).resolve().parents[1]/'dist'
E=pathlib.Path(os.environ.get('STATION_EVIDENCE','/tmp/station-rework-screens'))
E.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
 def launch():return p.chromium.launch(executable_path=os.environ.get('STATION_CHROMIUM'),args=['--no-sandbox','--disable-gpu','--single-process','--no-zygote'])
 b=launch()
 def prepare(width,height,touch=False):
  ctx=b.new_context(viewport={'width':width,'height':height},has_touch=touch,is_mobile=touch);pg=ctx.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
  def route(r):
   key=urlsplit(r.request.url).path.lstrip('/') or 'index.html';f=D/key
   r.fulfill(status=200 if f.is_file() else 404,body=f.read_bytes() if f.is_file() else b'',content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
  pg.route('http://station.local/**',route);pg.goto('http://station.local/');(pg.locator('#introStart').tap if touch else pg.locator('#introStart').click)();pg.locator('canvas').wait_for();pg.wait_for_timeout(350)
  size=pg.locator('canvas').bounding_box();assert size['x']==0 and size['y']==0 and size['width']==width and size['height']==height,size
  assert pg.evaluate('document.documentElement.scrollWidth')==width
  return pg,errs,ctx
 def state(pg):
  return pg.evaluate("""()=>{window.dispatchEvent(new Event('pagehide'));return JSON.parse(localStorage.getItem('sever.station.shift.v1')).state}""")
 pg,err,ctx=prepare(1180,770)
 pg.screenshot(path=str(E/'desktop.png'))
 s=state(pg);pg.keyboard.down('s')
 for i in range(35):
  pg.wait_for_timeout(100)
  if state(pg)['y']>=730:break
 pg.keyboard.up('s');pg.wait_for_timeout(1600)
 t=state(pg);assert t['y']>s['y']+85 and t['bag']['wood']>0,(s['y'],t['y'],t['bag'])
 pg.screenshot(path=str(E/'desktop-cargo.png'))
 pg.keyboard.press('Escape');pg.locator('#modal').wait_for(state='visible');paused=state(pg);pg.wait_for_timeout(400);assert state(pg)['age']==paused['age'];pg.keyboard.press('Escape');pg.locator('#modal').wait_for(state='hidden')
 assert not err,err;print('desktop fullscreen + keyboard + cargo + pause PASS',t['bag']);b.close()
 for width,height in [(390,844),(844,390)]:
  b=launch();pg,err,ctx=prepare(width,height,True);pg.screenshot(path=str(E/(str(width)+'-start.png')))
  cdp=ctx.new_cdp_session(pg);x=width*.26;y=height*.58
  initial=state(pg)
  def touch(name,points):
   cdp.send('Input.dispatchTouchEvent',{'type':name,'touchPoints':points})
  touch('touchStart',[{'x':x,'y':y}]);touch('touchMove',[{'x':x,'y':y+64}])
  pg.wait_for_timeout(470);pg.screenshot(path=str(E/(str(width)+'-stick.png')))
  for i in range(35):
   if state(pg)['y']>=730:break
   pg.wait_for_timeout(100)
  touch('touchEnd',[]);pg.wait_for_timeout(1600)
  after=state(pg);assert after['y']>initial['y']+85 and after['bag']['wood']>0,(initial['y'],after['y'],after['bag']);pg.wait_for_timeout(350);release=state(pg)
  assert abs(release['x']-after['x'])<1 and abs(release['y']-after['y'])<1
  pg.screenshot(path=str(E/(str(width)+'-cargo.png')));assert not err,err
  print(width,height,'fullscreen + native drag + wood + release PASS',after['bag']);b.close()
