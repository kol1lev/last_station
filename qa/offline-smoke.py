"""Open the generated single file directly using a real Chromium (no HTTP server)."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('STATION_CHROMIUM'),args=['--no-sandbox','--disable-gpu','--single-process','--no-zygote'])
 page=b.new_page(viewport={'width':1180,'height':820}); errors=[];net=[];warnings=[]
 page.on('pageerror',lambda x:errors.append(str(x)))
 page.on('request',lambda r:net.append(r.url[:100]) if r.url.startswith(('https:','http:')) else None)
 page.on('console',lambda x:warnings.append(x.text[:160]) if x.type in ['error','warning'] else None)
 page.goto((Path(__file__).resolve().parents[1]/'local-play'/'Последний вокзал.html').as_uri());page.wait_for_timeout(500)
 if errors:raise RuntimeError(str(errors))
 page.locator('#introStart').wait_for(state='visible');page.locator('#introStart').click();page.locator('canvas').wait_for();page.wait_for_function("()=>document.querySelector('#taskDisplay').dataset.tutorial==='wood'",timeout=60000);page.locator('#route').click();page.wait_for_function("()=>Number(document.querySelector('#wood').textContent)>0",timeout=60000);hint=page.locator('#hint').inner_text()
 print('offline file:',hint,page.locator('#readout').inner_text(),errors,net,warnings)
 assert int(page.locator("#wood").text_content())>0 and page.locator("#taskDisplay").get_attribute("data-tutorial") in ("wood","metal") and not errors and not net and not warnings
 if os.environ.get('STATION_SCREEN'):page.screenshot(path=os.environ['STATION_SCREEN'])
 b.close()
