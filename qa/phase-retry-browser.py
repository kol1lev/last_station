"""Production-browser regression. A QA-only module hook exposes the actual Phaser
scene; no test hooks are shipped in the game and no private user save is used."""
import json, mimetypes, os, re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

D=Path(__file__).resolve().parents[1]/"dist"
KEY="sever.station.shift.v1"
files={str(p.relative_to(D)):p.read_bytes() for p in D.rglob("*") if p.is_file()}
asset=next(k for k in files if k.endswith(".js"))
source=files[asset].decode()
# Expose the returned game only in this intercepted test response.
matches=list(re.finditer(r"([A-Za-z_$][\w$]*)\(`game`\)",source))
assert matches,"Production game entry not found"
last=matches[-1]
hooked=source[:last.start()]+"globalThis.__stationGame="+last.group(0)+source[last.end():]
assert hooked!=source,"Production game entry not found"
files[asset]=hooked.encode()
errors=[];outside=[]
def serve(route):
    url=urlsplit(route.request.url)
    k=url.path.lstrip("/") or "index.html"
    if url.hostname!="station.local" or k not in files:
        outside.append(route.request.url);route.abort();return
    route.fulfill(body=files[k],content_type=mimetypes.guess_type(k)[0] or "application/octet-stream")
def scene_ready(p):
    try:p.wait_for_function("window.__stationGame?.scene?.getScene('GameScene')?.diorama",timeout=60000,polling=100)
    except Exception:
        print("scene startup failure",p.evaluate("({game:!!window.__stationGame,canvas:!!document.querySelector('canvas'),saved:localStorage.getItem('sever.station.shift.v1')?.slice(0,250)})"),errors,outside,flush=True)
        raise
    print("scene ready",flush=True)
def saved(p):
    return p.evaluate("(k)=>JSON.parse(localStorage.getItem(k))",KEY)
def wait_phase(p,phase):
    p.wait_for_function("(p)=>__stationGame.scene.getScene('GameScene').shift.phase===p",arg=phase)
    p.wait_for_function("([key,p])=>JSON.parse(localStorage.getItem(key))?.checkpoint?.phase===p",arg=[KEY,phase])
    return saved(p)
def finish_tour(p):
    # The separately merged v97 camera tour freezes the simulation.
    # On the original isolated checkpoint build this button is absent.
    skip=p.locator("#skipSiegeTour")
    if skip.count() and skip.is_visible():
        skip.click()
        skip.wait_for(state="hidden")
def lose(p):
    finish_tour(p)
    p.evaluate("()=>{__stationGame.scene.getScene('GameScene').shift.heat=0}")
    p.locator("#modal").wait_for(state="visible")
    p.locator("#retryPhase").wait_for(state="visible")
    p.wait_for_function("(k)=>JSON.parse(localStorage.getItem(k))?.state.lost===true",arg=KEY)
    return saved(p)
def click_phase_retry(p,old,kind):
    assert p.locator("#retryPhase").inner_text()==("Повторить с сохранения" if kind=="legacy" else "Повторить фазу")
    p.locator("#retryPhase").click()
    p.locator("#modal").wait_for(state="hidden")
    p.wait_for_function("([k,id])=>{const s=JSON.parse(localStorage.getItem(k));return s?.state.runId!==id&&!s.state.lost}",arg=[KEY,old["state"]["runId"]])
    result=saved(p)
    entry=json.loads(old["checkpoint"]["snapshot"])["state"]
    assert result["checkpoint"]["snapshot"]==old["checkpoint"]["snapshot"]
    assert result["state"]["phase"]==entry["phase"]
    for field in ["coins","served","queue","bag","stock","crew","pack","bottomless","toolLevels","x","y","age","heat"]:
        assert result["state"][field]==entry[field],field
    assert result["state"]["runId"]!=old["state"]["runId"]
    assert result["checkpoint"]["runId"]==result["state"]["runId"]
    assert result["state"]["attemptStartAge"]==entry["age"]
    if entry.get("battle"):
        for field in ["wave","rest","aliveTime","integrity","repair","forts","structures"]:
            assert result["state"]["battle"][field]==entry["battle"][field],field
    starts=p.evaluate("window.stationEvents.filter(e=>e.event==='run_start')")
    assert starts[-1]["run_id"]==result["state"]["runId"] and starts[-1]["phase"]==entry["phase"]
    assert starts[-1]["game_seconds"]==0 and starts[-1]["properties"]=={"start_mode":"phase_retry","checkpoint":kind}
    fresh=p.evaluate("(id)=>window.stationEvents.filter(e=>e.run_id===id)",result["state"]["runId"])
    assert not any(e["event"] in ["phase_enter","first_guest","worker_hired","wave_cleared"] for e in fresh)
    return result

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get("STATION_CHROMIUM","/tmp/chromium"),args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--single-process","--no-zygote"])
    pg=b.new_page(viewport={"width":1280,"height":800},device_scale_factor=1)
    pg.route("**/*",serve);pg.on("pageerror",lambda e:(errors.append(str(e)),print("PAGE ERROR",e,flush=True)))
    pg.goto("http://station.local/?metrics=local");scene_ready(pg)
    pg.locator("#introStart").click();initial=wait_phase(pg,1);print("initial checkpoint",flush=True)
    assert initial["checkpoint"]["kind"]=="entry" and json.loads(initial["checkpoint"]["snapshot"])["state"]["age"]==0
    failed=lose(pg);print("first defeat",flush=True);assert pg.locator("#again").inner_text()=="Начать заново"
    pg.reload();scene_ready(pg);pg.locator("#retryPhase").wait_for(state="visible")
    assert not pg.locator("#intro").is_visible() and saved(pg)["state"]["lost"]
    assert not pg.evaluate("window.stationEvents.some(e=>e.event==='run_start'||e.event==='run_end')")
    first_retry=click_phase_retry(pg,failed,"entry");print("first retry",flush=True)
    # An actual simulation-frame admission enters II, then III. Ready state
    # is a controlled QA fixture, but the service and transition are real.
    def next_admission(served,age,coins):
        pg.evaluate("""([served,age,coins])=>{const s=__stationGame.scene.getScene('GameScene'),m=s.shift,h=s.diorama.places.find(v=>v.site.id==='hall').site;
          Object.assign(m,{fixed:true,fuelled:true,stoveBuild:{wood:2,scrap:1},heat:95,served,age,coins,queue:2,x:h.x,y:h.y+22,last:'hall',work:2,clock:0,
          bag:{wood:2,scrap:1,coal:3},stock:{wood:4,scrap:5,coal:3},passengers:[{id:21,x:h.x+32,y:h.y+27,state:'wait'},{id:22,x:h.x+57,y:h.y+27,state:'wait'}]});m.resetPassengerIds();s.nextSave=1e7}
        """,[served,age,coins])
    next_admission(4,50,12)
    enter2=wait_phase(pg,2);print("phase2 boundary",flush=True);assert enter2["checkpoint"]["kind"]=="entry"
    assert json.loads(enter2["checkpoint"]["snapshot"])["state"]["coins"]==18
    next_admission(23,130,40)
    pg.wait_for_function("()=>__stationGame.scene.getScene('GameScene').shift.served>=24")
    assert pg.evaluate("()=>__stationGame.scene.getScene('GameScene').shift.phase===2&&!__stationGame.scene.getScene('GameScene').shift.battle")
    # Actual purchase holds for all three mandatory staff. Position changes arrange the QA
    # fixture only; the production payment and completion path does the work.
    for job in ['cook','stoker','porter']:
        pg.evaluate("""job=>{const m=__stationGame.scene.getScene('GameScene').shift,p=m.pads.find(p=>p.key===job);m.x=p.x;m.y=p.y;m.resetUpgradeHold();m.queue=0;m.passengers=[];m.clock=0;}""",job)
        pg.wait_for_function("job=>__stationGame.scene.getScene('GameScene').shift.crew.some(w=>w.job===job)",arg=job,timeout=60000)
    assert pg.evaluate("()=>{const m=__stationGame.scene.getScene('GameScene').shift;return m.phase===2&&m.trainUnlocked&&!m.battle}")
    before=pg.evaluate("""()=>{const m=__stationGame.scene.getScene('GameScene').shift,p=m.pads.find(p=>p.site==='train'&&p.key==='repair');m.x=p.x;m.y=p.y;m.resetUpgradeHold();m.bag={wood:0,scrap:0,coal:0};m.stock={wood:28,scrap:26,coal:30};m.crew.forEach(w=>w.wait=1000);m.heat=100;m.queue=0;m.passengers=[];m.clock=0;return m.coins;}""")
    enter3=wait_phase(pg,3);print("phase3 boundary",flush=True);entry3=json.loads(enter3["checkpoint"]["snapshot"])["state"]
    assert entry3["battle"]["wave"]==0 and entry3["battle"]["repair"]==1 and entry3["battle"]["rest"]==35 and entry3["battle"]["aliveTime"]==0
    assert entry3["coins"]==before+12 and entry3["stock"]=={"wood":22,"scrap":20,"coal":18}
    pg.evaluate("()=>{const m=__stationGame.scene.getScene('GameScene').shift;m.coins=999;m.stock.wood=99;m.pack=2}")
    failed3=lose(pg)
    pg.reload();scene_ready(pg);pg.locator("#retryPhase").wait_for(state="visible")
    retry3=click_phase_retry(pg,failed3,"entry");print("phase3 retry",flush=True)
    assert retry3["state"]["coins"]==entry3["coins"]
    # The same immutable checkpoint survives another defeat and different ID.
    again3=click_phase_retry(pg,lose(pg),"entry")
    assert again3["state"]["runId"]!=retry3["state"]["runId"] and again3["checkpoint"]["snapshot"]==retry3["checkpoint"]["snapshot"]
    # Full restart never starts phase III; the real welcome/CTA stays required.
    finish_tour(pg)
    pg.locator("#pause").click();pg.locator("#again").click()
    pg.locator("#introStart").wait_for(state="visible")
    assert saved(pg) is None
    pg.locator("#introStart").click();full=wait_phase(pg,1)
    assert full["state"]["age"]==0 and full["state"]["coins"]==0 and full["state"]["runId"]!=again3["state"]["runId"]
    # Simulate an old active save without checkpoint. On load, checkpoint is
    # conservative and the retry button explicitly says it is a saved point.
    legacy={"v":1,"state":entry3};legacy["state"]=dict(legacy["state"],coins=31,age=entry3["age"]+12)
    pg.add_init_script("localStorage.setItem("+json.dumps(KEY)+","+json.dumps(json.dumps(legacy))+")")
    pg.reload();scene_ready(pg);old=wait_phase(pg,3)
    assert old["checkpoint"]["kind"]=="legacy"
    # Narrow landscape must still show both actions; the hint is scroll-safe.
    pg.set_viewport_size({"width":844,"height":390})
    legacy_failed=lose(pg)
    assert pg.locator("#retryPhase").is_visible() and pg.locator("#again").is_visible()
    assert "Начало фазы не сохранено" in pg.locator("#retryHint").inner_text()
    retry_legacy=click_phase_retry(pg,legacy_failed,"legacy");assert retry_legacy["state"]["coins"]==31
    assert not errors and not outside,(errors,outside)
    b.close()
print("PASS production Chromium: actual phase entry/defeat/reload/retry twice, distinct analytics run IDs, exact resources and opening alarm, full restart intro, explicit old-save retry, narrow landscape.")
