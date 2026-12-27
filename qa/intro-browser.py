"""Real offline intro, start-only simulation, native input and bundled font QA."""
import os, json
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1];FILE=(root/'local-play'/'Последний вокзал.html').as_uri();KEY='sever.station.shift.v1'
out=Path(os.environ.get('STATION_EVIDENCE','/tmp/station-v91-intro'));out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    for w,h,touch in [(320,568,True),(390,844,True),(844,390,True),(1280,800,False)]:
        browser=p.chromium.launch(executable_path=os.environ.get('STATION_CHROMIUM'),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
        page=browser.new_page(viewport={'width':w,'height':h},has_touch=touch,is_mobile=touch,device_scale_factor=1);errors=[];remote=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:remote.append(r.url) if r.url.startswith(('http:','https:')) else None)
        page.add_init_script("window.__audioCount=0;const AC=window.AudioContext;if(AC)window.AudioContext=class extends AC{constructor(...a){super(...a);window.__audioCount++}};")
        page.goto(FILE);intro=page.locator('#introStart');intro.wait_for(state='visible');page.wait_for_function("()=>document.querySelector('#introArt').complete&&document.querySelector('#introArt').naturalWidth>0")
        assert page.locator('#intro').is_visible() and not page.locator('#hud').is_visible()
        assert page.locator('#introStory').inner_text().splitlines()==['Наступила вечная зима.','Ты хранитель последнего тёплого вокзала.','Согрей и собери работяг, построй поезд и отправь их на юг.','Не дай пламени погаснуть.']
        geom=page.evaluate("""()=>({w:innerWidth,h:innerHeight,scrollW:document.documentElement.scrollWidth,scrollH:document.documentElement.scrollHeight,labels:['#introTitle','#introStory','#introStart'].map(s=>{const e=document.querySelector(s),r=e.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(e);return {s,rect:r.toJSON(),glyph:range.getBoundingClientRect().toJSON(),scrollW:e.scrollWidth,width:e.clientWidth,scrollH:e.scrollHeight,height:e.clientHeight,font:getComputedStyle(e).fontFamily}}),font:[...document.fonts].map(f=>({family:f.family,weight:f.weight,status:f.status})),focus:document.activeElement.id})""")
        assert geom['w']==geom['scrollW']==w and geom['h']==geom['scrollH']==h,geom
        assert len([f for f in geom['font']if f['family']=='Nunito'and f['status']=='loaded'])==2,geom
        for item in geom['labels']:
            r=item['rect'];g=item['glyph'];assert r['left']>=0 and r['top']>=0 and r['right']<=w+1 and r['bottom']<=h+1 and item['scrollW']<=item['width']+1,(w,h,item)
            # Unframed title glyphs and their soft shadow may extend by a
            # few normal font ascent/descent pixels; never beyond viewport.
            assert g['left']>=0 and g['top']>=0 and g['right']<=w+1 and g['bottom']<=h+1,(w,h,item)
            if item['s']=='#introStart':assert item['scrollH']<=item['height']+1,(w,h,item)
            assert 'Nunito' in item['font']
        assert geom['focus']=='acceptDocs' and intro.is_disabled(),geom['focus']
        page.keyboard.press('ArrowRight');page.keyboard.press('Escape');page.wait_for_timeout(700);page.evaluate("window.dispatchEvent(new Event('pagehide'))")
        assert page.locator('#intro').is_visible() and page.locator('#warmth').text_content()=='85%' and page.evaluate("localStorage.getItem('sever.station.shift.v1')") is None and page.evaluate('window.__audioCount')==0
        page.screenshot(path=str(out/f'intro-{w}x{h}.png'))
        page.reload();intro.wait_for(state='visible');assert page.evaluate("localStorage.getItem('sever.station.shift.v1')") is None
        page.locator('#acceptDocs').check();intro.focus()
        if touch:intro.tap()
        else:page.keyboard.press('Enter')
        page.wait_for_function("()=>document.querySelector('#app').dataset.entry==='game'")
        a=json.loads(page.evaluate("localStorage.getItem('sever.station.shift.v1')"))['state'];assert a['age']==0 and a['x']==1260 and a['y']==820 and a['heat']==85
        assert page.locator('#hud').is_visible() and not page.locator('#intro').is_visible()
        page.wait_for_timeout(220);page.screenshot(path=str(out/f'playing-{w}x{h}.png'))
        page.reload();intro.wait_for();assert intro.inner_text()=='Продолжить';intro.click();page.wait_for_function("()=>document.querySelector('#app').dataset.entry==='game'")
        page.locator('#pause').click();page.locator('#again').click();page.locator('#confirmYes').click();intro.wait_for(state='visible');intro.focus();assert page.evaluate("localStorage.getItem('sever.station.shift.v1')") is None
        if not touch:page.keyboard.press('Space');page.wait_for_function("()=>document.querySelector('#app').dataset.entry==='game'")
        assert not errors and not remote,(errors,remote)
        print('PASS intro',w,h,'local fonts',geom['font'],'CTA',geom['labels'][2]['rect']['width'],'no old save/pre-start input/audio; fresh start/reload/restart',flush=True)
        browser.close()
