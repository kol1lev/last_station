"""Smoke the built game in standalone, iframe and an emulated iOS VK WebView."""
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import os
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/host':
            self.send_response(200)
            self.send_header('Content-Type','text/html')
            self.end_headers()
            self.wfile.write(f"""<script>
              window.handshakes = [];
              addEventListener('message', e => {{
                if (e.data?.handler === 'VKWebAppInit') handshakes.push(e.data);
              }});
            </script><iframe style="width:100%;height:90vh" src="http://127.0.0.1:{self.server.server_port}/?vk_app_id=54999719&vk_platform=desktop_web"></iframe>""".encode())
        else:
            super().do_GET()
    def log_message(self, *args): pass

server = ThreadingHTTPServer(('0.0.0.0', 0), partial(Handler,directory=str(root/'dist')))
Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}"
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('STATION_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-gpu'])
    for mode in ('standalone','iframe','ios','offline'):
        ctx=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
        page=ctx.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        if mode == 'iframe':
            page.goto(f'http://localhost:{server.server_port}/host')
            page.wait_for_function('window.handshakes.length === 1')
            target=page.frame_locator('iframe')
        elif mode == 'ios':
            page.add_init_script("""window.handshakes=[];window.webkit={messageHandlers:{VKWebAppClose:{postMessage(){}},VKWebAppInit:{postMessage(x){handshakes.push(x)}}}};""")
            page.goto(base+'/?vk_app_id=54999719&vk_platform=mobile_iphone')
            page.wait_for_function('window.handshakes.length === 1')
            target=page
        else:
            page.goto((root/'local-play'/'Последний вокзал.html').as_uri() if mode=='offline' else base)
            target=page
        target.locator('#introStart').wait_for(state='visible',timeout=30000)
        target.locator('#introStart').tap()
        target.locator('canvas').wait_for(state='visible')
        target.locator('#app[data-entry="game"]').wait_for(state='visible')
        assert not errors,(mode,errors)
        print('PASS',mode,'launches without waiting for VK response',flush=True)
        ctx.close()
    browser.close()
server.shutdown()
