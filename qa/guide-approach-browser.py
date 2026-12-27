"""Observe the real Canvas paths while walking to the first tree. No debug game state or live account."""
import math, mimetypes, os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
dist=Path(os.getenv('STATION_DIST',Path(__file__).resolve().parents[1]/'dist'))
entry='https://kol1lev.github.io/last_station/?v=116'
probe="""(()=>{const P=CanvasRenderingContext2D.prototype,original={};
window.guideQA={samples:[]};
for(const name of ['beginPath','moveTo','lineTo','fill','stroke']){
 original[name]=P[name];P[name]=function(...args){
 const q=window.guideQA;if(name==='beginPath')this._trace=[];
 if((name==='lineTo'||name==='moveTo')&&this._trace)this._trace.push(args);
 const xy=this._trace;
 if(xy?.length>=4&&(name==='fill'||name==='stroke')){
 const color=this[name==='fill'?'fillStyle':'strokeStyle'].replaceAll(' ','');
 const mid=()=>[0,1].map(i=>(Math.min(...xy.map(v=>v[i]))+Math.max(...xy.map(v=>v[i])))/2);
 if(name==='fill'&&color.includes('255,207,132'))q.player=mid();
 if(name==='stroke'&&color.includes('255,215,117'))q.ring=mid();
 if(name==='fill'&&color.includes('255,211,108')&&q.ring&&xy.length===8)
 q.samples.push({target:q.ring,tip:xy[0],tail:[(xy[3][0]+xy[4][0])/2,(xy[3][1]+xy[4][1])/2],zoom:this.getTransform().a,player:q.player});
 }
 return original[name].apply(this,args);
 };
}})()"""
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('STATION_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
 for w,h in [(1280,800),(390,844)]:
  ctx=b.new_context(viewport={'width':w,'height':h},is_mobile=w<h,has_touch=w<h)
  p=ctx.new_page(); errors=[];p.on('pageerror',lambda err:errors.append(str(err)));p.add_init_script(probe)
  def serve(route):
   u=urlsplit(route.request.url)
   if u.netloc!='kol1lev.github.io' or not u.path.startswith('/last_station/'):return route.abort()
   f=dist/(u.path[len('/last_station/'):] or 'index.html')
   if not f.is_file():return route.fulfill(status=404)
   route.fulfill(body=f.read_bytes(),content_type=mimetypes.guess_type(f.name)[0] or 'application/octet-stream')
  p.route('**/*',serve);p.goto(entry)
  try:p.locator('#introStart').wait_for(state='visible',timeout=15000)
  except Exception:raise AssertionError((p.locator('body').inner_text()[:500],errors))
  if p.locator('#requiredTerms').is_visible():p.locator('#acceptDocs').check()
  p.locator('#introStart').click()
  p.wait_for_function('()=>guideQA.samples.length>1&&guideQA.player',timeout=30000)
  # Keyboard input, not the auto-route (which properly replaces the arrow with a dotted trail).
  p.keyboard.down('ArrowLeft');p.wait_for_function('()=>guideQA.player[0]<=1210');p.keyboard.up('ArrowLeft')
  p.keyboard.down('ArrowDown');p.wait_for_function('()=>guideQA.player[1]>=950');p.keyboard.up('ArrowDown')
  q=p.evaluate('guideQA');assert not errors,errors
  samples=[r for r in q['samples'] if r['player'] and r['target']==[1208,994]]
  assert len(samples)>=4,(w,h,len(samples),q['player'],q['ring'])
  # The rendered tip ray should hit the center of the rendered ring (including near range).
  worst=0;nearest=99999
  for r in samples:
   tip,tail,target,z=r['tip'],r['tail'],r['target'],r['zoom']
   dx,dy=tip[0]-tail[0],tip[1]-tail[1];tx,ty=target[0]-tip[0],target[1]-tip[1]
   miss=abs(tx*dy-ty*dx)/math.hypot(dx,dy)*z;worst=max(worst,miss)
   nearest=min(nearest,math.dist(r['player'],target))
   assert dx*tx+dy*ty>0,(r,'reversed')
  assert worst<.15 and nearest<100,(w,h,worst,nearest)
  print(f'PASS real {w}x{h} launch and keyboard approach: {len(samples)} frames, nearest sample {nearest:.1f} units, worst tip miss {worst:.4f}px',flush=True)
  ctx.close()
 b.close()
