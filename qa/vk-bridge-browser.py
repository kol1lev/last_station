"""Real built entry + Chromium UI. VK responses are synthetic; no real VK, ads or account writes.
For native success cases build a separate directory with VITE_VK_VERIFY_URL=https://verify.example.invalid/launch
and pass STATION_VK_TEST_DIST. Set STATION_VK_ONLY=1 to run only the native fixture."""
import json,os
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
dist=Path(os.environ.get('STATION_VK_TEST_DIST', ROOT/'dist'))
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(dist)))
Thread(target=server.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('STATION_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
    def nav(page,url=BASE):page.goto(url);page.locator('#introStart').wait_for(state='visible',timeout=60000)
    def play(page):
        if page.locator('#requiredTerms').is_visible():page.locator('#acceptDocs').check()
        page.locator('#introStart').click();page.locator('#app[data-entry=game]').wait_for()
    def runid(page):
        return page.evaluate("""()=>{const k=Object.keys(localStorage).find(k=>/^sever\\.station\\.shift\\.v1(?:\\.[a-f0-9]{32})?$/.test(k));return k?JSON.parse(localStorage[k]).state.runId:null}""")
    if not os.environ.get('STATION_VK_ONLY'):
        page=browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/mc.yandex.*/**',lambda r:r.abort())
        nav(page);assert page.locator('#introStart').is_disabled()
        assert page.locator('#requiredTerms a').count()==2 and runid(page) is None
        page.locator('#menuSettings').click();page.locator('#menuVolume').fill('20');page.locator('#menuSettings').click()
        stats=page.locator('#intro [data-analytics-consent] input')
        if stats.is_visible():stats.uncheck()
        play(page);id1=runid(page);assert id1
        page.locator('#pause').click();assert not page.locator('#rewardBox').is_visible()
        page.locator('#toMenu').click();assert page.locator('#introStart').inner_text().startswith('Продолжить')
        page.locator('#newShift').click();page.locator('#confirmNo').click();play(page);assert runid(page)==id1
        page.reload();page.locator('#newShift').wait_for();play(page);assert runid(page)==id1
        page.locator('#pause').click();page.locator('#again').click();page.locator('#confirmYes').click();play(page);assert runid(page)!=id1
        assert not errors,errors
        print('PASS standalone: required legal consent separate from analytics; volume; no ads; menu/continue; restart confirmation; reload preserves run',flush=True)
        page.close()
        page=browser.new_page();page.goto(BASE+'?vk_app_id=54999719');page.locator('#bootConsent').check();page.locator('#bootContinue').click();page.locator('#bootRetry').wait_for();assert not page.locator('#introStart').is_visible()
        print('PASS unverified VK entry blocked with visible retry',flush=True);page.close()
        file=ROOT/'local-play'/'Последний вокзал.html'
        if file.exists():
            page=browser.new_page();nav(page,file.as_uri())
            with page.expect_popup() as info:page.locator('#requiredTerms a').first.click()
            popup=info.value;popup.wait_for_load_state();assert popup.locator('h1').count()==1
            popup.close();play(page);print('PASS offline: in-file legal text and gameplay launch',flush=True);page.close()
    if os.environ.get('STATION_VK_TEST_DIST'):
        ctx=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
        native=ctx.new_page();err=[];native.on('pageerror',lambda e:err.append(str(e)))
        fixture="""window.calls=[];window.adOK=false;window.checkMode='empty';window.memory={};window.emitVK=(type,d={})=>window.dispatchEvent(new CustomEvent('VKWebAppEvent',{detail:{type,data:d}}));window.webkit={messageHandlers:new Proxy({}, {get(_,event){return {postMessage(p){window.calls.push(event);let result={result:true};
        if(event==='VKWebAppStorageGetKeys')result={keys:Object.keys(memory).slice(p.offset,p.offset+p.count)};
        if(event==='VKWebAppStorageSet')memory[p.key]=p.value;
        if(event==='VKWebAppStorageGet')result={keys:p.keys.map(key=>({key,value:memory[key]||''}))};
        if(event==='VKWebAppCheckNativeAds'){
          if(window.checkMode==='failure'){queueMicrotask(()=>emitVK(event+'Failed',{request_id:p.request_id,error_type:'client_error',error_data:{error_code:1,error_reason:'fixture-only'}}));return;}
          result={result:window.checkMode==='ready'};
        }
        if(event==='VKWebAppShowNativeAds'){if(window.holdAd){window.late=()=>emitVK(event+'Result',{request_id:p.request_id,result:true});return;}result={result:window.adOK};}
        queueMicrotask(()=>emitVK(event+'Result',{request_id:p.request_id,...result}));}}}})};"""
        ctx.add_init_script(fixture)
        posts=[]
        def verify(route):
            posts.append(route.request.method)
            route.fulfill(status=200,content_type='application/json',body='{"ok":true}',headers={'Access-Control-Allow-Origin':BASE.rstrip('/')})
        ctx.route('https://verify.example.invalid/launch',verify)
        # Fixture-only values; local server never touches a real VK account or advertisement.
        native.goto(BASE+'?vk_app_id=54999719&vk_user_id=101&vk_platform=mobile_iphone&sign=local-ui-fixture')
        native.locator('#bootConsent').wait_for();assert native.locator('#bootContinue').is_disabled() and not posts
        assert native.evaluate('calls')==['VKWebAppInit']
        native.locator('#bootConsent').check();assert not posts;native.locator('#bootContinue').click()
        native.locator('#introStart').wait_for();assert posts==['POST'] and not native.locator('#requiredTerms').is_visible() and not native.locator('#intro [data-analytics-consent]').is_visible()
        native.wait_for_function("window.calls.includes('VKWebAppStorageGetKeys')")
        native.wait_for_function("!document.getElementById('cloudStatus').textContent.includes('Проверяем')");play(native)
        native.evaluate("emitVK('VKWebAppViewHide')");native.locator('#resume').wait_for()
        native.evaluate("emitVK('VKWebAppViewRestore')");assert native.locator('#resume').is_visible()
        # No inventory: the VK pause shows the button and clear status,
        # including when pause originated from native screen hide/restore.
        reward=native.locator('#rewardAd')
        reward.wait_for(state='visible')
        assert reward.is_visible() and '50 монет' in reward.inner_text()
        native.wait_for_function("document.querySelector('#rewardStatus').textContent.includes('не предоставил рекламу')")
        coins=float(native.locator('#tokens').inner_text())
        assert native.evaluate("!calls.includes('VKWebAppShowNativeAds')")
        # SDK error: button remains retryable, no show call, no money.
        native.evaluate("window.checkMode='failure'");reward.click()
        native.wait_for_function("document.querySelector('#rewardStatus').textContent.includes('Не удалось проверить')")
        assert reward.is_visible() and reward.is_enabled() and float(native.locator('#tokens').inner_text())==coins
        assert native.evaluate("!calls.includes('VKWebAppShowNativeAds')")
        # Explicit retry later, positive inventory and an unchanged pause.
        native.evaluate("window.checkMode='ready'");reward.click()
        native.wait_for_function("document.querySelector('#rewardStatus').textContent.includes('Ролик доступен')")
        reward.click();native.wait_for_function("document.querySelector('#rewardStatus').textContent.includes('не подтверждён')")
        assert float(native.locator('#tokens').inner_text())==coins and reward.is_visible()
        # After a declined show, re-check; only a new confirmed result grants 20.
        native.evaluate('window.adOK=true');reward.click()
        native.wait_for_function("document.querySelector('#rewardStatus').textContent.includes('Ролик доступен')")
        reward.click();native.wait_for_function("document.querySelector('#rewardStatus').textContent.includes('Получено: 50 монет')")
        assert float(native.locator('#tokens').inner_text())==coins+50 and reward.is_visible()
        reward.click();native.wait_for_function("document.querySelector('#rewardStatus').textContent.includes('Ролик доступен')")
        native.evaluate('window.holdAd=true');reward.click();native.locator('#resume').click()
        assert not native.locator('#modal').is_visible()
        native.evaluate('window.late()');native.wait_for_timeout(160);assert float(native.locator('#tokens').inner_text())==coins+50
        native.locator('#pause').click()
        native.locator('#toMenu').click();native.wait_for_function("Object.keys(memory).some(k=>k.endsWith('_h'))")
        assert native.evaluate("calls.filter(x=>x==='VKWebAppShowNativeAds').length")==3
        # Fresh physical-device analogue: isolated browser context, no copied
        # cookies/localStorage. Only the real bridge key/value payload is transferred.
        expected=runid(native);cloud=native.evaluate('Object.assign({},memory)')
        ctx2=browser.new_context(viewport={'width':844,'height':390},is_mobile=True,has_touch=True)
        ctx2.add_init_script(fixture+'window.memory='+json.dumps(cloud)+';')
        ctx2.route('https://verify.example.invalid/launch',verify)
        other=ctx2.new_page();other.goto(native.url)
        other.locator('#bootConsent').check();other.locator('#bootContinue').click();other.locator('#newShift').wait_for()
        play(other);assert runid(other)==expected and float(other.locator('#tokens').inner_text())==coins+50
        print('PASS second isolated browser profile restores actual compressed shift, same run and rewarded balance, solely from VK storage fixture',flush=True)
        ctx2.close()
        native.locator('#menuSettings').click();native.locator('#eraseProgress').click();native.locator('#confirmYes').click()
        native.wait_for_function("Object.entries(memory).filter(([k,v])=>k!=='ls2_reset'&&v).length===0 && Object.keys(memory).includes('ls2_reset')")
        assert not err,err
        print('PASS simulated native VK: authenticated UI; explicit docs; no Metrica; ViewHide/Restore remain paused; no-fill and SDK error remain retryable; declined ad +0, confirmed +50, late success ignored; cloud upload and erase',flush=True)
        ctx.close()
    browser.close()
server.shutdown()
