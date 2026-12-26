"""Focused production smoke test using a state from a full simulation, not a human playtest."""
import os,json,mimetypes
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];D=ROOT/'dist';fixture=Path(os.environ['STATION_FIXTURES'])/'defense.json'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('STATION_CHROMIUM'),args=['--no-sandbox','--disable-gpu','--single-process','--no-zygote']);pg=b.new_page(viewport={'width':844,'height':390},has_touch=True,is_mobile=True);errs=[];remote=[]
 pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('request',lambda r: remote.append(r.url) if r.url.startswith(('https://','http://')) and not r.url.startswith('http://station.local/') else None)
 def serve(r):
  f=D/(urlsplit(r.request.url).path.lstrip('/') or 'index.html');r.fulfill(status=200 if f.is_file() else 404,body=f.read_bytes() if f.is_file() else b'',content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
 pg.route('http://station.local/**',serve);pg.add_init_script("localStorage.setItem('sever.station.shift.v1',"+json.dumps(fixture.read_text())+");");pg.goto('http://station.local/');pg.locator('canvas').wait_for();pg.wait_for_timeout(300)
 pg.locator('#plan summary').tap();pg.locator('button[data-place=defense]').tap();pg.locator('button[data-action=beam]').wait_for(timeout=8000)
 rect=pg.locator('#actions').bounding_box();vp=pg.evaluate('({w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight})');assert rect and rect['y']+rect['height']<=391 and vp=={'w':844,'h':390},(rect,vp)
 before=pg.locator('#readout').inner_text();pg.locator('button[data-action=beam]').tap();pg.wait_for_timeout(150);after=pg.locator('#actions').inner_text()
 print('844x390 battle actions:',rect,'page:',vp,'beam:',after.splitlines()[-1],'JS/network:',errs,len(remote));assert not errs and not remote
 if os.environ.get('STATION_SCREEN'):pg.screenshot(path=os.environ['STATION_SCREEN'])
 b.close()
