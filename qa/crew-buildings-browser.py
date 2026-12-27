"""Built-game regression: a restored fixture starts just west of a real hire tile.
A local response hook observes the renderer without shipping a debug entry point."""
import json, mimetypes, os, re, subprocess
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
dist=root/'dist'
files={p.relative_to(dist).as_posix():p.read_bytes() for p in dist.rglob('*') if p.is_file()}
entry=next(k for k in files if k.startswith('assets/index-') and k.endswith('.js'))
source=files[entry].decode()
match=list(re.finditer(r'[A-Za-z_$][\w$]*\(`game`\)',source))[-1]
files[entry]=(source[:match.start()]+'globalThis.__game='+match[0]+source[match.end():]).encode()
def serve(route):
 url=urlsplit(route.request.url)
 k=url.path.lstrip('/') or 'index.html'
 if url.hostname=='station.local' and k in files:route.fulfill(body=files[k], content_type=mimetypes.guess_type(k)[0] or 'application/octet-stream')
 else:route.abort()
def fixture(job):
 return subprocess.check_output(['node','--input-type=module','-e',"""
import {AlphaShift} from './src/game/alpha.ts';import {Battle} from './src/game/battle.ts';
import {hire} from './src/game/crew.ts';import {serialize} from './src/game/save.ts';
const job=process.argv[1],m=Object.assign(new AlphaShift(),{phase:job==='mechanic'?3:2,fixed:true,fuelled:true,heat:100,coins:100,served:job==='mechanic'?24:9,queue:0,passengers:[],stoveBuild:{wood:2,scrap:1},tutorialDone:true});
if(m.phase===3){m.battle=new Battle();m.battle.rest=1000;m.battle.repair=1;m.crew=['cook','stoker','porter'].map(hire);m.crew.forEach(w=>w.wait=300);}
const p=m.pads.find(p=>p.key===job);m.x=p.x-50;m.y=p.y;console.log(serialize(m));
""",job],cwd=root,text=True).strip()
key='sever.station.shift.v1'
def play(pg):
 pg.locator('#introStart').wait_for()
 if pg.locator('#requiredTerms').is_visible():pg.locator('#acceptDocs').check()
 pg.locator('#introStart').click();pg.locator('#app[data-entry=game]').wait_for()
 pg.wait_for_function("window.__game?.scene?.getScene('GameScene')?.diorama")
def observe(pg,site,job):
 pg.evaluate("""([site,job])=>{
  const s=window.__game.scene.getScene('GameScene'),im=s.diorama.places.find(p=>p.site.id===site).image;
  window.obs={steps:[],read:()=>({seen:im.visible,cropped:im.isCropped,h:im.isCropped?im._crop.height/im.frame.realHeight:1,n:s.shift.crew.filter(w=>w.job===job).length,age:s.shift.age})};
  window.__game.events.on('poststep',()=>{if(window.obs.steps.length<3000)window.obs.steps.push(window.obs.read())});
 }""",[site,job])
def run(b,job,site,reduced=False):
 pg=b.new_page(viewport={'width':1040,'height':720},device_scale_factor=1,reduced_motion='reduce' if reduced else 'no-preference')
 errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.route('**/*',serve)
 initial=fixture(job)
 pg.add_init_script(f'if(!localStorage.getItem({json.dumps(key)}))localStorage.setItem({json.dumps(key)},{json.dumps(initial)})')
 pg.goto('http://station.local/?v=116');play(pg);observe(pg,site,job)
 pg.wait_for_function("obs.steps.length>5");assert not pg.evaluate("obs.read().seen"),site
 pg.keyboard.down('ArrowRight')
 try:pg.wait_for_function("([job])=>window.__game.scene.getScene('GameScene').shift.purchasePadAt()?.key===job",arg=[job])
 finally:pg.keyboard.up('ArrowRight')
 pg.wait_for_function("()=>obs.read().seen&&obs.read().n===1",timeout=20000)
 pg.wait_for_function("()=>obs.read().seen&&!obs.read().cropped&&obs.read().n===1")
 steps=pg.evaluate("obs.steps"); parts=[s['h'] for s in steps if s['n'] and s['cropped']]
 if reduced:assert not parts
 else:
  assert len(parts)>=3 and min(parts)<.40 and max(parts)>.75 and all(b>=a for a,b in zip(parts,parts[1:])),(site,parts)
 assert not any(s['seen'] and not s['n'] for s in steps)
 pg.evaluate("window.dispatchEvent(new Event('pagehide'))")
 pg.reload();play(pg);observe(pg,site,job)
 pg.wait_for_function("obs.steps.length>8");assert all(s['seen'] and s['n']==1 and not s['cropped'] for s in pg.evaluate('obs.steps')),site
 assert not errors,errors;pg.close()
 print('PASS built game: empty → physical first hire → '+('instant reduced-motion' if reduced else f'{len(parts)} cropped construction frames')+' → finished; retained on reload:',site,flush=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('STATION_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 for job,site in [('cook','canteen'),('porter','store'),('mechanic','workshop')]:run(b,job,site)
 run(b,'cook','canteen',True)
 b.close()
