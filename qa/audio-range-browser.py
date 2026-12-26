"""Real native volume control and resumed movement in the standalone build."""
import os, json
from pathlib import Path
from playwright.sync_api import sync_playwright
FILE=(Path(__file__).resolve().parents[1]/'local-play'/'Последний вокзал.html').as_uri()
KEY='sever.station.shift.v1'
def state(page):
    return page.evaluate("(key)=>{window.dispatchEvent(new Event('pagehide'));return JSON.parse(localStorage.getItem(key)).state}",KEY)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('STATION_CHROMIUM'),args=['--no-sandbox','--disable-gpu','--single-process','--no-zygote'])
    page=browser.new_page(viewport={'width':1180,'height':820}); errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(FILE);page.locator('#introStart').click();page.locator('canvas').wait_for();page.locator('#pause').click()
    slider=page.locator('#soundVolume');slider.wait_for(state='visible');before=state(page)
    slider.focus()
    for key,expected in [('Home','0'),('ArrowRight','5'),('ArrowUp','10'),('End','100'),('ArrowLeft','95'),('ArrowDown','90')]:
        slider.press(key);assert slider.input_value()==expected,(key,slider.input_value(),expected)
        assert page.locator('#soundVolumeValue').text_content()==expected+'%'
    after=state(page);assert (before['x'],before['y'],before['age'])==(after['x'],after['y'],after['age'])
    assert json.loads(page.evaluate("localStorage.getItem('sever.station.audio.v1')"))['volume']==.9
    slider.press('PageDown');assert int(slider.input_value())<90
    page.locator('#resume').click();page.keyboard.down('ArrowRight');page.wait_for_timeout(350);page.keyboard.up('ArrowRight');after=state(page)
    assert after['x']>before['x']+5,(before['x'],after['x']);assert not errors,errors
    print('PASS native Home/End/arrows/PageDown, saved value, paused avatar stationary, resumed ArrowRight movement',before['x'],after['x'])
    page.close();browser.close()
