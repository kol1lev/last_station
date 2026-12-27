"""Isolated production-entry check. Uses only synthetic saves and paid in-game purchases."""
import json
import mimetypes
import os
import re
import subprocess
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
asset = next((dist / "assets").glob("index-*.js"))
# Expose this scene in our intercepted QA response only, not in the build.
source = asset.read_text()
call = list(re.finditer(r'[\w$]+\(`game`\)', source))[-1]
hooked = source[:call.start()] + 'globalThis.qaGame=' + source[call.start():]
key = 'sever.station.shift.v1'
fixture_program = """
import {AlphaShift} from './src/game/alpha.ts';
import {Battle} from './src/game/battle.ts';
import {serialize, restore} from './src/game/save.ts';
import {hire} from './src/game/crew.ts';
const phase=Number(process.argv[1]), m=new AlphaShift();
if(phase>1)Object.assign(m,{phase,served:phase===3?24:5,fixed:true,fuelled:true,heat:100,stoveBuild:{wood:2,scrap:1},
    coins:8999,bag:{wood:4,scrap:4,coal:4},stock:{wood:45,scrap:45,coal:45},
    crew:['cook','stoker','porter'].map(k=>hire(k)),tutorialDone:true,x:1080,y:664});
if(phase===3){m.battle=new Battle();m.battle.repair=1;m.battle.rest=120;m.trainFrameBuilt=true}
const text=serialize(m);if(restore(text)?.phase!==phase)throw Error('fixture');console.log(text);
"""
scene = "qaGame.scene.getScene('GameScene')"
counts = "(s=>[document.querySelector('#swordCount').textContent,document.querySelector('#bowCount').textContent])"
bounds = """()=>{const box=s=>document.querySelector(s).getBoundingClientRect(), c=box('.meter.token'),h=box('#siegeArms'),p=box('#pause'),mission=box('.mission');
return {w:innerWidth,hudX:h.x,deltaY:Math.abs(c.y-h.y),inside:h.x>=0&&h.right<=innerWidth&&p.right<=innerWidth&&p.left>=0,overlapsMission:h.left<mission.right&&h.top<mission.bottom};}"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("STATION_CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    for phase, size in [(1,(390,844)),(2,(390,844)),(3,(1280,800))]:
        fixture = subprocess.check_output(["node","--input-type=module","-e",fixture_program,str(phase)],cwd=root,text=True).strip()
        ctx = browser.new_context(viewport={"width":size[0],"height":size[1]},service_workers="block")
        pg = ctx.new_page()
        errors=[]
        pg.on("pageerror",lambda e:errors.append(str(e)))
        def route(r):
            u=urlsplit(r.request.url)
            if u.hostname!="station.test": return r.abort()
            f=dist / (u.path.lstrip("/") or "index.html")
            if f==asset:return r.fulfill(body=hooked,content_type="text/javascript")
            if f.is_file() and f.is_relative_to(dist):return r.fulfill(body=f.read_bytes(),content_type=mimetypes.guess_type(f)[0] or "application/octet-stream")
            return r.fulfill(status=404,body="")
        pg.route("**/*",route)
        pg.add_init_script(f"if(!localStorage.getItem('{key}')) localStorage.setItem('{key}',{json.dumps(fixture)});")
        def start():
            try: pg.locator('#introStart').wait_for(state="visible",timeout=35000)
            except Exception:
                print('BOOT',pg.locator('#boot').inner_text(),pg.evaluate("typeof qaGame"),errors,flush=True);raise
            if pg.locator('#acceptDocs').is_visible():pg.locator('#acceptDocs').check()
            pg.locator('#introStart').click()
            pg.wait_for_function(f"window.qaGame&&{scene}.shift.phase==={phase}&&!{scene}.introOpen")
        pg.goto("https://station.test/?metrics=local",wait_until="domcontentloaded");start()
        if phase<3:
            assert not pg.locator('#siegeArms').is_visible()
            ctx.close(); print('PASS hidden in phase',phase,flush=True); continue
        for w,h in [(1280,800),(390,844),(320,700),(844,390)]:
            pg.set_viewport_size({"width":w,"height":h})
            geom=pg.evaluate(bounds)
            assert geom["inside"] and not geom["overlapsMission"] and geom["deltaY"]<=7,geom
            print("PASS wallet and arms, screen",w,h,geom,flush=True)
        pg.set_viewport_size({"width":390,"height":844})
        assert pg.evaluate(counts+'()')==['0','0']
        # The marker must exist BELOW the bow from before tower construction through a capped roster.
        def marker(n):
            pg.wait_for_function(f"""(n)=>{{const d={scene}.diorama,i=d.padIcons.get('archery.roster'),t=d.recipeTexts.get('archer.count');
                return i?.visible && t?.visible && t.text===n+'/3' && Math.abs(t.x-i.x)<1 && t.y-t.height/2>=i.y+i.displayHeight/2-1;}}""",arg=n,timeout=10000)
        marker(0)
        def pay(action,n):
            # Position and accelerate the fixture on the real square. No direct write to a weapon or roster count.
            before_after=pg.evaluate(f"""([key,n])=>{{const s={scene},m=s.shift,p=m.pads.find(a=>a.key===key);if(!p)throw Error('missing '+key);
             const read=()=>key==='sword'?m.sword:key==='archer'?m.battle.archers.length:Number(m.battle.archerTower);
             const before=read();m.x=p.x;m.y=p.y;m.resetUpgradeHold();for(let i=0;i<1000&&read()<n;i++)m.tick(.05,0,0);
             m.x=p.x-40;m.y=p.y;m.resetUpgradeHold();s.diorama.actor.setPosition(m.x,m.y);s.cameras.main.centerOn(m.x,m.y);
             s.renderUI();return [before,read()];}}""",[action,n])
            assert before_after==[n-1,n],(action,before_after)
        pay('archerTower',1);marker(0)
        for n in [1,2,3]:
            pay('archer',n);marker(n)
            assert pg.evaluate(counts+'()')==['0',str(n)]
        assert not pg.evaluate(f"()=>{scene}.shift.pads.some(p=>p.key==='archer')")
        for n in [1,2,3]:
            pay('sword',n)
            assert pg.evaluate(counts+'()')==[str(n),'3']
        print('PASS real tower, all three paid archers and swords',flush=True)
        pg.locator('#pause').click() # real pause persists this session
        pg.reload(wait_until='domcontentloaded');start()
        assert pg.evaluate(counts+'()')==['3','3']
        assert not errors,errors
        print('PASS real tower, 0/3→3/3; HUD 0→3 for both, save/reload; layout',size,geom,flush=True)
        ctx.close()
    browser.close()
