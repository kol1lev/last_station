"""Full-pipeline smoke test: real compiled game, Chromium iframe and actual local Node verifier.
Build first: VITE_VK_VERIFY_URL=https://verifier.invalid/vk/verify ./node_modules/.bin/vite build --outDir /tmp/station-vk-qa
Run: python3 qa/vk-auth-browser.py /tmp/station-vk-qa
No external host is contacted. The test's random HMAC key is never printed or saved.
"""
import base64, hashlib, hmac, html, mimetypes, os, secrets, subprocess, sys
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
build=Path(sys.argv[1]).resolve()
game='https://kol1lev.github.io/last_station/'
origin='https://kol1lev.github.io'
secret=secrets.token_hex(32)
entry="import {createVerifierServer as start} from './backend/vk-auth/node.mjs'; const s=start(process.env.VK_APP_SECRET);s.listen(0,'127.0.0.1',()=>console.log(s.address().port));"
server=subprocess.Popen(['node','--input-type=module','-e',entry], cwd=root, env={**os.environ,'VK_APP_SECRET':secret}, stdout=subprocess.PIPE, text=True)
port=int(server.stdout.readline())
try:
  fields={'vk_app_id':'54999719','vk_user_id':'123','vk_platform':'desktop_web','vk_language':'ru'}
  s='&'.join(f'{k}={fields[k]}' for k in sorted(fields))
  sig=base64.urlsafe_b64encode(hmac.new(secret.encode(),s.encode(),hashlib.sha256).digest()).decode().rstrip('=')
  valid=urlencode({**fields,'sign':sig,'access_token':'not-forwarded'})
  with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('STATION_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    for variant,framed,params,ok,want in [('standalone',False,'',True,0),('verified',True,valid,True,1),('tampered',True,valid.replace('123','456',1),False,1),('missing',True,'',False,0),('outside-vk',False,valid,False,0)]:
      ctx=browser.new_context(service_workers='block');p=ctx.new_page(); calls=[]; external=[]
      def route(r):
        u=urlsplit(r.request.url)
        if u.netloc=='vk.com':
          return r.fulfill(content_type='text/html',body='<iframe style="width:100vw;height:90vh" src="'+html.escape(game+('?' + params if params else ''))+'"></iframe>')
        if u.netloc=='kol1lev.github.io' and u.path.startswith('/last_station/'):
          file=build/(u.path[len('/last_station/'):] or 'index.html');assert file.is_relative_to(build)
          if file.is_file(): return r.fulfill(body=file.read_bytes(),content_type=mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
          return r.fulfill(status=404,body='')
        if u.netloc=='verifier.invalid':
          hdr=r.request.all_headers(); assert hdr['origin']==origin; assert 'referer' not in hdr and 'cookie' not in hdr
          if r.request.method=='POST':
            body=r.request.post_data or ''; assert 'access_token' not in parse_qs(body); calls.append(1)
          else: body=None
          req=Request(f'http://127.0.0.1:{port}/vk/verify',data=body.encode() if body else None,method=r.request.method,headers={k:v for k,v in hdr.items() if k in ('origin','content-type','access-control-request-method','access-control-request-headers')})
          try: response=urlopen(req,timeout=3)
          except HTTPError as e: response=e
          with response:
            return r.fulfill(status=response.status,headers={k:v for k,v in response.headers.items() if k.lower() not in ('connection','transfer-encoding','keep-alive','date')},body=response.read())
        external.append(u.hostname);return r.abort()
      ctx.route('**/*',route)
      p.goto('https://vk.com/test-host' if framed else game+('?' + params if params else ''),wait_until='domcontentloaded')
      frame=p.frame_locator('iframe') if framed else p
      if framed or params:
        gate=frame.locator('#bootLegal'); gate.wait_for(state='visible',timeout=15000)
        agree=frame.locator('#bootConsent'); submit=frame.locator('#bootContinue')
        assert not agree.is_checked() and not submit.is_enabled()
        assert not calls and not frame.locator('#game canvas').count()
        assert gate.get_by_role('link').count()==2
        agree.check(); submit.evaluate('el=>el.click()')
        p.wait_for_timeout(80)
        assert not calls and gate.is_visible()
        submit.click()
      if ok:
        frame.locator('#introStart').wait_for(state='visible',timeout=25000)
        if framed: assert not frame.locator('#bootLegal').is_visible()
      else:
        frame.locator('#bootRetry').wait_for(state='visible',timeout=12000)
        assert 'VK' in frame.locator('#bootMessage').inner_text()
        assert not frame.locator('#game canvas').count()
      assert len(calls)==want and not external, (variant,len(calls),external)
      print('PASS',variant);ctx.close()
    browser.close()
finally:
  server.terminate();server.wait(timeout=5)
