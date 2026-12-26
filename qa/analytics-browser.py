"""Run against a Vite build compiled with a TEST counter ID (e.g. 12345678).
All requests, including the Yandex SDK, are intercepted. This checks actual
browser consent and API calls, *not* real delivery or report statistics.

VITE_METRICA_COUNTER_ID=12345678 npx vite build --outDir /tmp/station-counter-test
STATION_CHROMIUM=/path/to/chromium python qa/analytics-browser.py /tmp/station-counter-test
"""
import json, os, pathlib, sys, mimetypes
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
BASE=pathlib.Path(sys.argv[1]).resolve(); CONSENT='sever.station.analytics.v1'; TAG='https://mc.yandex.ru/metrika/tag.js'; KEY='sever.station.shift.v1'; ORIGIN='https://qa.station.local'; URL=ORIGIN+'/last_station/'
files={str(p.relative_to(BASE)):p.read_bytes() for p in BASE.rglob('*') if p.is_file()};sdk=[];unexpected=[]
OUT=pathlib.Path(os.environ.get('STATION_EVIDENCE','/tmp/station-analytics-browser'));OUT.mkdir(parents=True,exist_ok=True)
def route(r):
 u=urlsplit(r.request.url)
 if r.request.url==TAG:
  sdk.append(r.request.url);return r.fulfill(body='window.__qaYm=[];window.ym=(...args)=>window.__qaYm.push(args);',content_type='application/javascript')
 if u.netloc=='qa.station.local' and u.path.startswith('/last_station/'):
  k=u.path[len('/last_station/'):]or'index.html'
  if k in files:return r.fulfill(body=files[k],content_type=mimetypes.guess_type(k)[0]or'application/octet-stream')
 unexpected.append(r.request.url);r.abort()
def methods(p):return p.evaluate('window.__qaYm?.map(c=>c[1])??[]')
def set_consent(p,container,on):
 q=p.locator(container+' [data-analytics-consent] input');q.wait_for(state='visible');q.check() if on else q.uncheck()
def assert_geometry(p,w,h):
 g=p.evaluate('''()=>['#introTitle','#introStory','#introStart','#intro [data-analytics-consent]'].map(sel=>{const e=document.querySelector(sel),r=e.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(e);return {sel,r:r.toJSON(),glyph:range.getBoundingClientRect().toJSON(),scroll:e.scrollWidth,cw:e.clientWidth};})''')
 for item in g:
  r,gl=item['r'],item['glyph'];assert r['left']>=0 and r['top']>=0 and r['right']<=w+1 and r['bottom']<=h+1 and gl['left']>=0 and gl['right']<=w+1 and gl['top']>=0 and gl['bottom']<=h+1 and item['scroll']<=item['cw']+1,(w,h,item)
 for a,b in zip(g,g[1:]):assert a['r']['bottom']<=b['r']['top']+1,(w,h,a,b)
with sync_playwright() as pw:
 for w,h,touch in [(320,568,True),(390,844,True),(844,390,True),(1280,800,False)]:
  b=pw.chromium.launch(executable_path=os.environ.get('STATION_CHROMIUM'),args=['--no-sandbox','--disable-gpu','--single-process','--no-zygote']);p=b.new_page(viewport={'width':w,'height':h},is_mobile=touch,has_touch=touch,device_scale_factor=1);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.route('**/*',route);count=len(sdk);p.goto(URL+'?source=not_forwarded#demo');start=p.locator('#introStart');start.wait_for();assert_geometry(p,w,h);assert p.locator('#intro [data-analytics-consent] input').is_checked() and start.inner_text()=='Начать со статистикой' and len(sdk)==count and p.evaluate('localStorage.getItem(%s)'%json.dumps(CONSENT)) is None
  p.screenshot(path=str(OUT/f'consent-{w}x{h}.png'))
  p.keyboard.press('Tab');assert p.evaluate("document.activeElement.matches('#intro [data-analytics-consent] input')")
  if w!=320:
   yes_width=start.bounding_box()['width'];set_consent(p,'#intro',False);assert start.inner_text()=='Начать без статистики' and start.bounding_box()['width']==yes_width;assert_geometry(p,w,h)
   assert json.loads(p.evaluate('localStorage.getItem(%s)'%json.dumps(CONSENT)))['allowed'] is False
   p.screenshot(path=str(OUT/f'decline-{w}x{h}.png'));set_consent(p,'#intro',True);assert start.inner_text()=='Начать со статистикой'
   assert json.loads(p.evaluate('localStorage.getItem(%s)'%json.dumps(CONSENT)))['allowed'] is False,'positive draft cannot overwrite refusal before Start'
  p.wait_for_timeout(180);assert len(sdk)==count and not methods(p),'prestart draft must not load the tag';assert p.evaluate("localStorage.getItem('sever.station.shift.v1')") is None
  (start.tap if touch else start.click)();p.wait_for_function("()=>window.__qaYm?.some(c=>c[1]==='reachGoal'&&c[2]==='run_start')");assert len(sdk)==count+1 and json.loads(p.evaluate('localStorage.getItem(%s)'%json.dumps(CONSENT)))['allowed'] is True
  q=p.evaluate('window.__qaYm');assert [c[1]for c in q[:3]]==['init','hit','reachGoal'];assert q[1][2]==URL and q[2][2]=='run_start';data=q[2][3];assert set(data)=={'game_version','game_seconds','run_id','phase'} and data['game_seconds']==0 and data['phase']==1;assert q[0][2]['defer'] and q[0][2]['disableYtm'] and not q[0][2]['webvisor'] and not q[0][2]['clickmap']
  p.evaluate("window.dispatchEvent(new Event('pagehide'))");p.reload();p.wait_for_function("()=>window.__qaYm?.some(c=>c[1]==='hit')");assert 'reachGoal' not in methods(p),'resumed run must not replay start';assert p.locator('#intro').is_hidden()
  p.locator('#pause').click();set_consent(p,'#modal',False);p.wait_for_function("()=>window.__qaYm?.some(c=>c[1]==='destruct')");c=len(sdk);p.locator('#again').click();start.wait_for();assert not p.locator('#intro [data-analytics-consent] input').is_checked() and start.inner_text()=='Начать без статистики';assert json.loads(p.evaluate('localStorage.getItem(%s)'%json.dumps(CONSENT)))['allowed'] is False;(start.tap if touch else start.click)();p.wait_for_timeout(250);assert len(sdk)==c and methods(p)[-1]=='destruct';assert not errors,errors
  print('PASS configured consent/pause/reload/restart and four-size geometry',w,h,'sanitized run_start',data,flush=True);b.close()
 # A real refusal before starting survives reload, and another positive
 # selection remains only a draft until the explicitly labelled Start.
 b=pw.chromium.launch(executable_path=os.environ.get('STATION_CHROMIUM'),args=['--no-sandbox','--disable-gpu','--single-process','--no-zygote']);p=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True);p.route('**/*',route);count=len(sdk);p.goto(URL);start=p.locator('#introStart');start.wait_for();set_consent(p,'#intro',False);p.reload();start.wait_for();assert start.inner_text()=='Начать без статистики' and not p.locator('#intro [data-analytics-consent] input').is_checked();set_consent(p,'#intro',True);p.reload();start.wait_for();assert start.inner_text()=='Начать без статистики' and len(sdk)==count;start.tap();p.wait_for_function("()=>document.querySelector('#app').dataset.entry==='game'");assert len(sdk)==count;p.reload();p.wait_for_function("()=>document.querySelector('#app').dataset.entry==='game'");assert len(sdk)==count;p.locator('#pause').tap();assert not p.locator('#modal [data-analytics-consent] input').is_checked();set_consent(p,'#modal',True);p.wait_for_function("()=>window.__qaYm?.some(c=>c[1]==='hit')");assert 'reachGoal' not in methods(p) and len(sdk)==count+1;print('PASS first refusal/draft reload, refused active shift, opt-in from pause without historical run_start',flush=True);b.close()
 # A JS synthetic click may start gameplay, but must not turn the visual
 # default into consent. Restoring that old shift remains unconsented.
 b=pw.chromium.launch(executable_path=os.environ.get('STATION_CHROMIUM'),args=['--no-sandbox','--disable-gpu','--single-process','--no-zygote']);p=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True);p.route('**/*',route);count=len(sdk);p.goto(URL);start=p.locator('#introStart');start.wait_for();p.evaluate("document.querySelector('#introStart').click()");p.wait_for_function("()=>document.querySelector('#app').dataset.entry==='game'");assert len(sdk)==count and p.evaluate('localStorage.getItem(%s)'%json.dumps(CONSENT)) is None;p.reload();p.wait_for_function("()=>document.querySelector('#app').dataset.entry==='game'");assert len(sdk)==count;p.locator('#pause').tap();assert not p.locator('#modal [data-analytics-consent] input').is_checked();print('PASS untrusted Start and older undecided resumed save do not collect',flush=True);b.close()
 b=pw.chromium.launch(executable_path=os.environ.get('STATION_CHROMIUM'),args=['--no-sandbox','--disable-gpu','--single-process','--no-zygote']);p=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True);p.route('**/*',route);count=len(sdk);p.goto(URL+'?metrics=local');assert p.locator('#introStart').inner_text()=='Начать';p.locator('#introStart').tap();assert len(sdk)==count;p.wait_for_function("()=>window.stationEvents?.some(c=>c.event==='run_start')");assert p.locator('#intro [data-analytics-consent]').is_hidden();p.locator('#pause').tap();assert p.locator('#modal [data-analytics-consent]').is_hidden();with_download=p.expect_download()
 with with_download as download:p.locator('#exportAnalytics').tap()
 path=download.value.path();rows=json.loads(path.read_text());assert rows[0]['event']=='run_start' and rows[0]['game_version']==rows[0]['version'];assert len(sdk)==count;print('PASS local-only export',rows[0],flush=True);b.close()
assert not unexpected,unexpected
print('PASS mock SDK only; no real external requests, all assets resolved under /last_station/',flush=True)
