"""Local reproducible smoke test. Set STATION_CHROMIUM to a headless binary if needed."""
import os, mimetypes, pathlib
from playwright.sync_api import sync_playwright
BASE=pathlib.Path(__file__).resolve().parents[1]/'dist'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('STATION_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-web-security','--disable-gpu','--single-process','--no-zygote'])
 pg=b.new_page(viewport={'width':1100,'height':820}); errors=[]; pg.on('pageerror',lambda e:errors.append(str(e)))
 def serve(route):
  from urllib.parse import urlsplit
  key=urlsplit(route.request.url).path.lstrip('/') or 'index.html'; src=BASE/key
  if not src.is_file():return route.fulfill(status=404)
  route.fulfill(body=src.read_bytes(),content_type=mimetypes.guess_type(str(src))[0] or 'application/octet-stream')
 pg.route('http://station.local/**',serve);pg.goto('http://station.local/');pg.wait_for_selector('canvas');pg.wait_for_timeout(300)
 assert 'Почини печь' in pg.locator('#goal').inner_text()
 pg.locator('details summary').click();pg.locator('button[data-place=wood]').click();pg.wait_for_timeout(3400)
 print('Entry + navigation:',pg.locator('#readout').inner_text(),pg.locator('#hint').inner_text(),errors)
 assert 'заготовка' in pg.locator('#hint').inner_text() and not errors
 b.close()
