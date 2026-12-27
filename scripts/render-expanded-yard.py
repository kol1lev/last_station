"""Extended original station ground; no other assets are written.
Run: python scripts/render-expanded-yard.py
"""
from math import pi,cos,sin,sqrt
from pathlib import Path
import random,html

DIR=Path(__file__).resolve().parents[1]/'public'/'art'
gold='#ffbf48'; amber='#e99437'; teak='#b67e4c'; rust='#ef743d'; blue='#396878'; dark='#254959'; ink='#203d4e'; snow='#e9ffff'; pine='#417e79'; glaze='#81bec6'; iron='#7c9ba7'
def pts(p):return ' '.join(f'{x:.2f},{y:.2f}' for x,y in p)
def shade(c,light):
 rgb=tuple(int(c.lstrip("#")[i:i+2],16) for i in (0,2,4));return '#'+''.join(f'{min(255,max(0,round(i*light))):02x}' for i in rgb)
def iso(p):x,y,z=p;return (.86*x-.72*y,.32*x+.45*y-.96*z)
class Mesh:
 def __init__(s):s.faces=[]
 def face(s,p,col,light=1):
  p=list(p);depth=sum(x*0.51+y*.62+z*.47 for x,y,z in p)/len(p)
  s.faces.append((depth,[iso(q) for q in p],shade(col,light)))
 def box(s,x,y,z,w,d,h,c):
  x0=x-w/2;x1=x+w/2;y0=y-d/2;y1=y+d/2;u=z+h
  s.face([(x1,y0,z),(x1,y1,z),(x1,y1,u),(x1,y0,u)],c,.72)
  s.face([(x0,y1,z),(x1,y1,z),(x1,y1,u),(x0,y1,u)],c,.9)
  s.face([(x0,y0,u),(x1,y0,u),(x1,y1,u),(x0,y1,u)],c,1.09)
 def cyl(s,x,y,z,r,h,c,n=12,top=None,r2=None):
  r2=r if r2 is None else r2;a=[2*pi*(i+.5)/n for i in range(n)];pts0=[(x+r*cos(a1),y+r*sin(a1),z) for a1 in a];pts1=[(x+r2*cos(a1),y+r2*sin(a1),z+h) for a1 in a]
  for i in range(n):
   j=(i+1)%n;ang=(a[i]+pi/n);nx,ny=cos(ang),sin(ang)
   if nx*.51+ny*.62>-.06:s.face([pts0[i],pts0[j],pts1[j],pts1[i]],c,.80+.17*ny-.09*nx)
  s.face(pts1,top or c,1.09)
 def ball(s,x,y,z,rx,ry,rz,c):
  n=12;nn=7
  def v(i,j):
   a=2*pi*i/n;t=-pi/2+pi*j/nn;return(x+rx*cos(t)*cos(a),y+ry*cos(t)*sin(a),z+rz*sin(t))
  for j in range(nn):
   for i in range(n):
    a=2*pi*(i+.5)/n;t=-pi/2+pi*(j+.5)/nn
    vx,vy,vz=cos(t)*cos(a),cos(t)*sin(a),sin(t)
    if vx*.51+vy*.62+vz*.47<0:continue
    s.face([v(i,j),v(i+1,j),v(i+1,j+1),v(i,j+1)],c,.81+vy*.11-vx*.13+vz*.18)
 def blockroof(s,x,y,z,w,d,h,c):
  l=x-w/2;r=x+w/2;a=y-d/2;b=y+d/2
  s.face([(r,a,z),(r,b,z),(r,y,z+h)],c,.62);s.face([(l,b,z),(r,b,z),(r,y,z+h),(l,y,z+h)],c,1.04);s.face([(l,a,z),(r,a,z),(r,y,z+h),(l,y,z+h)],c,.89)
 def content(s):
  return ''.join('<polygon points="'+pts(p)+'" fill="'+c+'" stroke="'+c+'" stroke-width=".025" stroke-linejoin="round"/>' for _,p,c in s.faces)
 def svg(s,name,w,h,shadow=.72):
  pp=[p for _,face,c in s.faces for p in face];left=min(p[0] for p in pp);right=max(p[0] for p in pp);upper=min(p[1] for p in pp);bottom=max(p[1] for p in pp);sc=min(w*.93/(right-left),h*.87/(bottom-upper));tx=w/2-(right+left)*sc/2;ty=h*.91-bottom*sc
  shadow1=f'<ellipse cx="{w*.51}" cy="{h*.86}" rx="{(right-left)*sc*.44}" ry="{w*.060}" fill="#547b99" opacity=".23"/>'
  (DIR/(name+'.svg')).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{shadow1}<g transform="translate({tx:.2f} {ty:.2f}) scale({sc:.3f})">'+s.content()+'</g></svg>')
def terrain():
 rng=random.Random(912);a=[]
 def path(d,c,extra=''):a.append(f'<path d="{d}" fill="{c}" {extra}/>')
 def poly(q,c,extra=''):a.append('<polygon points="'+pts(q)+'" fill="'+c+'" '+extra+'/>')
 def line(d,c,w,extra=''):path(d,'none',f'stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" '+extra)
 def ell(x,y,rx,ry,c,o=1):a.append(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{c}" opacity="{o}"/>')
 def tile(x,y,w,d,h,c,side):
  poly([(x-w,y),(x,y+d),(x,y+d+h),(x-w,y+h)],side);poly([(x,y+d),(x+w,y),(x+w,y+h),(x,y+d+h)],shade(side,.88));poly([(x-w,y),(x,y-d),(x+w,y),(x,y+d)],c)
 def sign(x,y):
  m=Mesh();m.box(0,0,0,.25,.23,1.15,blue);m.box(0,0,1.15,.64,.32,.73,'#3d6374');m.box(0,.18,1.27,.40,.06,.43,'#ffd17a');m.blockroof(0,0,1.89,.82,.49,.24,snow)
  a.append(f'<g transform="translate({x} {y}) scale(12)">{m.content()}</g>')
 def tree(x,y,s):
  ell(x+3*s,y+1.2*s,12*s,4.3*s,'#7998aa',.32)
  path(f'M{x-1.4*s} {y}v{-12*s}h{3*s}v{12*s}z','#697981')
  for j,(h,w) in enumerate([(29,14),(35,11),(40,8)]):
   v=y-(j*8+4)*s;top=y-h*s
   poly([(x,top),(x+w*s,v-1*s),(x+1*s,v+3*s),(x-w*s,v)],'#57887f');poly([(x,top),(x+1*s,v+3*s),(x+w*s,v-1*s)],'#427373')
   poly([(x,top-1*s),(x+w*.67*s,v-5*s),(x+3*s,v-5*s),(x+1*s,v-3*s),(x-4*s,v-4*s),(x-w*.62*s,v-3*s)],'#e8f7f5')
 # Wide, original winter basin with a small crossroads around the keeper.
 W,H=2520,1640
 # The game owns harvest coordinates. Read them from the same TypeScript
 # model used by gameplay, avoiding a second offset table in the art source.
 import json,subprocess
 from pathlib import Path
 repo=Path(__file__).resolve().parents[1]
 nodes=json.loads(subprocess.check_output([
  'node','--input-type=module','-e',
  "import {createNodes} from './src/game/harvest.ts'; import {POINTS,ARCHER_TOWER,RESOURCE_POCKETS,NEW_POCKETS,PASSENGER_EXIT,GROUND_FOUNDATIONS} from './src/game/layout.ts'; import {AlphaShift} from './src/game/alpha.ts'; import {Battle} from './src/game/battle.ts'; import {hire} from './src/game/crew.ts'; import {STRUCTURE_IDS} from './src/game/structures.ts'; const m=new AlphaShift();m.phase=3;m.battle=new Battle();m.served=30;const pads=[...m.pads];m.crew=[hire('cook'),hire('stoker')];pads.push(...m.pads);for(const id of STRUCTURE_IDS)m.battle.structures[id]=0;pads.push(...m.pads);console.log(JSON.stringify({nodes:createNodes(),points:POINTS,groundSpecs:GROUND_FOUNDATIONS,archer:ARCHER_TOWER,exit:PASSENGER_EXIT,pads,centers:Object.fromEntries(['wood','coal','scrap'].map(r=>[r,r==='scrap'?[POINTS.scrap]:[POINTS[r],...RESOURCE_POCKETS[r],...NEW_POCKETS[r]]]))}))"
 ],cwd=repo,text=True))
 groups={}
 for resource,centers in nodes['centers'].items():
  for c in centers:groups[(resource,c['x'],c['y'])]=[]
 for node in nodes['nodes']:
  k=min((k for k in groups if k[0]==node['resource']),key=lambda k:(k[1]-node['x'])**2+(k[2]-node['y'])**2)
  groups[k].append(node)
 def cross(o,a,b):return (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
 def hull(points):
  ps=sorted(set(points));lower=[];upper=[]
  for p in ps:
   while len(lower)>1 and cross(lower[-2],lower[-1],p)<=0:lower.pop()
   lower.append(p)
  for p in reversed(ps):
   while len(upper)>1 and cross(upper[-2],upper[-1],p)<=0:upper.pop()
   upper.append(p)
  return lower[:-1]+upper[:-1]
 def contains(poly,p):
  return all(cross(poly[i-1],poly[i],p)>=-1e-6 for i in range(len(poly)))
 def corners(n,pad):
  # Sprite bases, not their tall silhouettes. Give every tree/stone some
  # ground beyond its visible width, including ice-shadow and soil rim.
  down=28 if n['resource']=='wood' else 14
  return [(n['x']+dx,n['y']+dy) for dx in [-38-pad,38+pad] for dy in [-28-pad,down+pad]]
 all_biomes={}
 for k,ns in groups.items():
  if not ns:continue
  inner=hull([p for n in ns for p in corners(n,8)])
  edge=hull([p for n in ns for p in corners(n,19)])
  assert all(contains(inner,p) for n in ns for p in corners(n,0)),k
  all_biomes[k]=(inner,edge)
 def union_polygons(polys):
  """Exact external edge union for simple convex polygons, no raster mask seams."""
  from math import atan2
  def sub(a,b):return a[0]-b[0],a[1]-b[1]
  def det(a,b):return a[0]*b[1]-a[1]*b[0]
  def dot(a,b):return a[0]*b[0]+a[1]*b[1]
  edges=[(a,b)for p in polys for a,b in zip(p,p[1:]+p[:1])]
  kept=set()
  for a,b in edges:
   v=sub(b,a);vv=dot(v,v)
   if vv<1e-10:continue
   cuts=[0.,1.]
   for c,d in edges:
    u=sub(d,c);w=sub(c,a);den=det(v,u)
    if abs(den)>1e-9:
     t=det(w,u)/den;q=det(w,v)/den
     if -1e-8<=t<=1+1e-8 and -1e-8<=q<=1+1e-8:cuts.append(max(0,min(1,t)))
    elif abs(det(w,v))<1e-7:
     for q in [c,d]:
      t=dot(sub(q,a),v)/vv
      if 0<t<1:cuts.append(t)
   cuts=sorted(set(round(t,10)for t in cuts))
   for lo,hi in zip(cuts,cuts[1:]):
    if hi-lo<1e-8:continue
    t=(lo+hi)*.5;scale=.005/sqrt(vv)
    # Every input is CCW. A probe just to the right is outside that polygon;
    # if another polygon covers it this segment is internal to the union.
    outside=(a[0]+t*v[0]+v[1]*scale,a[1]+t*v[1]-v[0]*scale)
    if any(contains(p,outside)for p in polys):continue
    p=tuple(round(a[i]+lo*v[i],4)for i in (0,1));q=tuple(round(a[i]+hi*v[i],4)for i in (0,1))
    if p!=q:kept.add((p,q))
  loops=[]
  while kept:
   a,b=min(kept);kept.remove((a,b));loop=[a,b]
   while loop[-1]!=a:
    q=loop[-1];candidates=[x for p,x in kept if p==q]
    if not candidates:raise RuntimeError('open union boundary '+str(q))
    v=sub(q,loop[-2])
    # At a shared point choose the clockwise-most path to trace outer edges.
    n=min(candidates,key=lambda x:atan2(det(v,sub(x,q)),dot(v,sub(x,q))))
    kept.remove((q,n));loop.append(n)
   loop.pop()
   if len(loop)>=3:
    area=sum(det(p,q)for p,q in zip(loop,loop[1:]+loop[:1]))*.5
    if abs(area)>1e-4:loops.append(loop)
  return loops
 def point_inside(poly,p):
  # General nonconvex polygon, only used by merged contours.
  hit=False
  for a,b in zip(poly,poly[1:]+poly[:1]):
   if (a[1]>p[1])!=(b[1]>p[1]):
    if p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]:hit=not hit
  return hit
 def union_fill(polys,c,kind):
  loops=union_polygons(polys)
  # One path is an actual exterior boundary union, with even-odd hole handling.
  d=' '.join('M'+' L'.join(f'{x:.2f},{y:.2f}' for x,y in loop)+'Z'for loop in loops)
  path(d,c,f'fill-rule="evenodd" data-biome-layer="{kind}"')
  return loops
 def safe(x,y):
  # Margin keeps painted background trees, stakes and rocks out of live plots.
  return not any(any(contains(edge,(x+dx,y+dy)) for dx in [-18,0,18] for dy in [-18,0,18]) for _,edge in all_biomes.values())
 def mine_sign_clear(x,y):
  # No decorative sign or post in the mine, including its tall projected body.
  return not any(any(contains(outer,(x+dx,y+dy)) for dx in [-14,0,14] for dy in [-34,-17,0,7])
                 for (resource,_,_),(_,outer)in all_biomes.items()if resource=='scrap')
 a.append('<defs><linearGradient id="snow" x2=".8" y2="1"><stop stop-color="#b8dbea"/><stop offset=".70" stop-color="#daecdf"/><stop offset="1" stop-color="#c5e2de"/></linearGradient><pattern id="walk" width="42" height="25" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)"><rect width="42" height="25" fill="#c0cec2"/><path d="M0 0H42M0 12H42M6 0v12m22 0v12" fill="none" stroke="#9fb6ae" stroke-width="1.1"/></pattern></defs>')
 a.append(f'<rect width="{W}" height="{H}" fill="url(#snow)"/>')
 # The expanded basin has its own perimeter: a partially frozen western river,
 # a ridged snow bluff on the east, sheltered lower meadows and scattered stones.
 # These are ground details, not fake sources or impassable walls.
 # Natural snowy banks span the actual larger canvas; no embedded rectangle.
 for q in [
  [(-40,30),(100,54),(185,98),(248,164),(225,250),(75,331),(-40,390)],
  [(-35,1000),(100,1018),(185,1125),(170,1290),(305,1430),(380,1658),(-35,1658)],
  [(2060,1660),(2130,1560),(2285,1480),(2470,1450),(2560,1500),(2560,1660)],
  [(2440,-30),(2330,60),(2280,174),(2315,300),(2420,395),(2550,428),(2550,-30)],
  [(2520,618),(2425,670),(2384,782),(2394,890),(2483,982),(2540,966),(2550,618)],
 ]:
  poly(q,'#97bfce');poly([(x,y-13) for x,y in q],'#b0d4da');poly([(x,y-24) for x,y in q],'#e2f1e9')
 # A frozen meandering stream; muted blue snow banks and ice cracks.
 d="M70 -30 Q250 150 150 288 Q65 425 130 560 Q200 680 168 814 Q130 963 242 1075 Q295 1140 278 1210 Q265 1390 320 1494 Q420 1585 510 1660"
 line(d,'#98c5cf',72);line(d,'#cfe4e6',61);line(d,'#b1d6e2',47);line(d,'#d8f0ef',34,'opacity=".7"')
 for y in range(72,1560,74):
  x=150+65*sin(y*.012)+max(0,y-880)*.14
  line(f'M{x-10} {y}l10 -5 -3 -6 12 -8','#85b9cc',1.2,'opacity=".45"')
 # Each irregular source field contains its actual runtime nodes, even
 # after a later relocation for clearance. Snow edging stays outside the hull.
 def biome(resource,cx,cy,base,edge,hulls,prior):
  inner,outer=hulls
  loX,hiX=min(x for x,y in inner),max(x for x,y in inner)
  loY,hiY=min(y for x,y in inner),max(y for x,y in inner)
  centerX=(loX+hiX)/2;centerY=(loY+hiY)/2
  rx=(hiX-loX)/2;ry=(hiY-loY)/2
  for i in range(145):
   a2=i*2.39996;f=sqrt((i+.25)/145)*.97
   x=centerX+cos(a2)*rx*f;y=centerY+sin(a2)*ry*f
   if not contains(inner,(x,y)) or any(contains(p,(x,y)) for p in prior):continue
   if resource=='wood':
    line(f'M{x-3} {y+1}l-2 -4 m3 4 l4 -5','#7a9d77',1.6,'opacity=".73"')
    if i%4==0:ell(x+3,y+2,8,2.5,'#e6efe1',.68)
   elif resource=='scrap':
    poly([(x-6,y),(x+1,y-4.5),(x+5,y),(x+1,y+2)],'#e9eeee' if i%3 else '#a8b4ba')
    line(f'M{x-4} {y}l5 -3','#fafdfb',1.0)
   else:
    poly([(x-5,y),(x+1,y-3.5),(x+4,y),(x+1,y+2)],'#8aabb4' if i%3 else '#738f9f')
    if i%3==0:line(f'M{x-5} {y}l6 -3.5','#d6e6e5',1.2)
 # All snow shadows, snow rims and ground surfaces are true unions.
 # No field draws an edging over an adjacent field of the same resource.
 resource_groups={k:[(z,h)for z,h in all_biomes.items()if z[0]==k]for k in ('wood','coal','scrap')}
 merged_outer={}
 for resource,items in resource_groups.items():
  base,edge={'wood':('#aac6a7','#d1e4c9'),'coal':('#aebfc6','#d4e6e3'),'scrap':('#c4cdcf','#e5ece8')}[resource]
  union_fill([[(x,y+9)for x,y in h[1]]for _,h in items],'#9bbdc3',resource+'-shadow')
  merged_outer[resource]=union_fill([h[1]for _,h in items],edge,resource+'-outer')
  union_fill([h[0]for _,h in items],base,resource+'-inner')
  prior=[]
  for (_,cx,cy),h in items:
   biome(resource,cx,cy,base,edge,h,prior);prior.append(h[0])
 # Geometry below is shared by terrain drawing and the route planner.
 # Real stone foundations, stove apron and physical purchase tiles may never
 # lie underneath a normal road. Gate pads and platform stairs are deliberate
 # pedestrian interfaces; they are not opaque building obstacles.
 P={k:(p['x'],p['y']) for k,p in nodes['points'].items()}
 archer=(nodes['archer']['x'],nodes['archer']['y'])
 ground_specs=nodes['groundSpecs']
 def diamond(x,y,w,d):return [(x-w,y),(x,y-d),(x+w,y),(x,y+d)]
 def oval(x,y,rx,ry):return [(x+rx*cos(2*pi*i/32),y+ry*sin(2*pi*i/32))for i in range(32)]
 building_footprints=[(k,hull(diamond(P[k][0],P[k][1]+dy,w,d)+[(x,y+5)for x,y in diamond(P[k][0],P[k][1]+dy,w,d)]))for k,dy,w,d in ground_specs]
 sx,sy=P['stove'];building_footprints.append(('stove-apron',hull(oval(sx,sy-2,75,42))))
 # The three additional props use the same compact footprint as their drawn
 # original models. Elevated train platform is an intentional destination.
 for k,(x,y),w,d in [('yardCart',P['yardCart'],45,16),('siding',P['siding'],45,16),('archerTower',archer,36,15)]:
  building_footprints.append((k,hull(diamond(x,y-9,w,d))))
 platform=hull([(971,482),(1687,512),(1789,552),(1789,565),(1073,535)])
 pad_footprints=[]
 for p in nodes['pads']:
  if p['site'].startswith('fort-') or p['site']=='train':continue
  k=p['site']+':'+p['key']+(':'+p['placement'] if p.get('placement') else '')
  if any(n==k for n,_ in pad_footprints):continue
  if any(abs(sum(x for x,y in shape)/len(shape)-p['x'])<.01 and abs(sum(y for x,y in shape)/len(shape)-p['y'])<.01 for _,shape in pad_footprints):continue
  r=p['radius'];x,y=p['x'],p['y']
  pad_footprints.append((k,hull(diamond(x,y,1.3*r+2,.7*r+2))))
 static_footprints=building_footprints+pad_footprints+[('platform',platform)]
 # Visibility routing around every outer resource hull and its grounding shadow.
 # Buffer is a conservative square expansion: road outer radius + 4px clear
 # snow margin, plus 2px used by the tiny corner rounding / serialization.
 from heapq import heappush,heappop
 from functools import lru_cache
 from math import hypot
 def dist(a,b):return hypot(a[0]-b[0],a[1]-b[1])
 def strict_inside(poly,p):
  return all(cross(poly[i-1],poly[i],p)>1e-5 for i in range(len(poly)))
 def obstacle_set(w,extra=2):
  pad=w*.5+5+4+extra
  resources=[hull([(x+dx,y+dy+shift)for x,y in outer for dx in [-pad,pad]for dy in [-pad,pad]for shift in (0,9)])
          for _,outer in all_biomes.values()]
  return resources+[hull([(x+dx,y+dy)for x,y in shape for dx in [-pad,pad]for dy in [-pad,pad]])for _,shape in static_footprints]
 def point_clear(p,obs):return not any(strict_inside(q,p)for q in obs)
 def segment_clear(a,b,obs):
  # Cyrus-Beck interval clipping against convex CCW obstacles. Open interior
  # only: touching a buffered corner is allowed because real pavement is inset.
  ax,ay=a;bx,by=b
  for p in obs:
   if max(ax,bx)<min(x for x,y in p) or min(ax,bx)>max(x for x,y in p) or max(ay,by)<min(y for x,y in p) or min(ay,by)>max(y for x,y in p):continue
   lo,hi=0.,1.
   for x,y in zip(p,p[1:]+p[:1]):
    va=cross(x,y,a)-.0001;vb=cross(x,y,b)-.0001;delta=vb-va
    if abs(delta)<1e-10:
     if va<=0:lo,hi=1.,0.;break
    elif delta>0:lo=max(lo,-va/delta)
    else:hi=min(hi,-va/delta)
    if lo>=hi-1e-8:break
   if lo<hi-1e-8:return False
  return True
 @lru_cache(None)
 def routing_data(w):
  obs=obstacle_set(w)
  loops=union_polygons(obs)
  verts=sorted(set(p for loop in loops for p in loop if point_clear(p,obs)))
  @lru_cache(None)
  def clear(a,b):return segment_clear(a,b,obs)
  return obs,loops,verts,clear
 def closest_on(a,b,p):
  v=(b[0]-a[0],b[1]-a[1]);vv=v[0]**2+v[1]**2
  if vv<1e-9:return a
  t=max(0,min(1,((p[0]-a[0])*v[0]+(p[1]-a[1])*v[1])/vv))
  return tuple(round(a[i]+t*v[i],4)for i in (0,1))
 def boundary_candidates(target,origin,w):
  obs,loops,verts,clear=routing_data(w)
  # The connected expanded obstacle surrounding this resource point.
  relevant=[q for q in loops if point_inside(q,target)]
  if not relevant:relevant=loops
  cand=set()
  for loop in relevant:
   for a,b in zip(loop,loop[1:]+loop[:1]):
    cand.add(a);cand.add(closest_on(a,b,origin));cand.add(closest_on(a,b,target))
  # Prefer a boundary of the requested field itself, not a distant lobe
  # accidentally connected only by the invisible clearance buffers.
  ks=list(all_biomes)
  key=next((k for k in ks if (k[1],k[2])==target),None)
  if key is not None:
   own=obs[ks.index(key)]
   for a,b in zip(own,own[1:]+own[:1]):
    cand.add(a);cand.add(closest_on(a,b,origin));cand.add(closest_on(a,b,target))
   specific=[p for p in cand if point_clear(p,obs) and min(dist(p,closest_on(a,b,p))for a,b in zip(own,own[1:]+own[:1]))<.01]
   if specific:cand=set(specific)
  cand=[p for p in cand if point_clear(p,obs)]
  return sorted(cand,key=lambda p:dist(p,origin)+.35*dist(p,target))
 def snap_anchor(p,w):
  obs,loops,verts,clear=routing_data(w)
  if point_clear(p,obs):return p
  choices=boundary_candidates(p,p,w)
  if not choices:raise RuntimeError('No visible approach to '+str(p))
  return min(choices,key=lambda q:dist(p,q))
 def grid_route(a,goals,obs,clear):
  """Numerically robust fallback when merged convex border vertices nearly
  coincide. A small 14-unit lattice searches actual clear segments, then
  removes every redundant vertex; serialized paving is still exact geometry."""
  step=14;ends=list(goals)
  xmin=max(20,min(p[0] for p in [a]+ends)-230);xmax=min(W-20,max(p[0] for p in [a]+ends)+230)
  ymin=max(20,min(p[1] for p in [a]+ends)-230);ymax=min(H-20,max(p[1] for p in [a]+ends)+230)
  def heuristic(p):return min(dist(p,g) for g in ends)
  q0=(round(a[0]/step)*step,round(a[1]/step)*step)
  starts=[(q0[0]+i*step,q0[1]+j*step)for i in range(-2,3)for j in range(-2,3)]
  cost={a:0.};prev={};queue=[];done=set()
  for p in starts:
   if point_clear(p,obs) and clear(a,p):
    g=dist(a,p);cost[p]=g;prev[p]=a;heappush(queue,(g+heuristic(p),g,p))
  best=None
  while queue:
   _,g,p=heappop(queue)
   if p in done:continue
   done.add(p)
   candidates=[q for q in ends if dist(p,q)<step*5 and clear(p,q)]
   if candidates:
    best=min(candidates,key=lambda q:dist(p,q))
    if best!=p:prev[best]=p
    break
   for i,j in [(-1,0),(1,0),(0,-1),(0,1),(-1,-1),(-1,1),(1,-1),(1,1)]:
    n=(p[0]+i*step,p[1]+j*step);ng=g+dist(p,n)
    if n in done or ng>=cost.get(n,1e99) or not(xmin<=n[0]<=xmax and ymin<=n[1]<=ymax) or not point_clear(n,obs) or not clear(p,n):continue
    prev[n]=p;cost[n]=ng;heappush(queue,(ng+heuristic(n),ng,n))
  if best is None:return None
  out=[best]
  while out[-1]!=a:out.append(prev[out[-1]])
  seq=out[::-1];compact=[seq[0]];k=0
  while k<len(seq)-1:
   j=len(seq)-1
   while j>k+1 and not clear(seq[k],seq[j]):j-=1
   compact.append(seq[j]);k=j
  return compact
 def find_route(start,end,w,target_resource=False):
  obs,loops,verts,clear=routing_data(w)
  a=snap_anchor(start,w)
  # Resource centres are never themselves paved. Reach their enclosing union
  # at its nearest clear edge, choosing the shortest compatible approach.
  goals=set(boundary_candidates(end,a,w)[:12]) if target_resource and not point_clear(end,obs) else {snap_anchor(end,w)}
  if not goals:raise RuntimeError('no route goals '+str(end))
  direct=[p for p in goals if clear(a,p)]
  if direct:
   return [a,min(direct,key=lambda q:dist(a,q)+(.25*dist(q,end)if target_resource else 0))]
  points=sorted(set(verts+[a]+list(goals)));cost={a:0.};prev={};queue=[(0.,a)];done=set();best=None
  while queue:
   g,p=heappop(queue)
   if p in done:continue
   done.add(p)
   if p in goals:
    best=p;break
   for q in points:
    if q==p or q in done:continue
    ng=g+dist(p,q)
    if ng>=cost.get(q,1e99)-1e-7 or not clear(p,q):continue
    cost[q]=ng;prev[q]=p;heappush(queue,(ng,q))
  if best is None:
   fallback=grid_route(a,goals,obs,clear)
   if fallback:return fallback
   raise RuntimeError(f'No physical route from {start} to {end}, width {w}')
  out=[best]
  while out[-1]!=a:out.append(prev[out[-1]])
  return out[::-1]
 def chain(w,*targets):
  """A real branch path, resource targets only at final destination."""
  path=[]
  for i,(a,b) in enumerate(zip(targets,targets[1:])):
   p=find_route(a,b,w,target_resource=(i==len(targets)-2 and b in resource_targets))
   if path and p[0]!=path[-1]:raise RuntimeError(f'route branch discontinuity {a}')
   path+=p if not path else p[1:]
  return path
 resource_targets={(cx,cy)for _,cx,cy in groups}
 # Shared road branch anchors always resolve to a single point.
 cross_width=24;service_width=20;outer_width=16
 west=(1080,778);east=(1470,778);hall=(1260,753);workshop=P['workshop']
 store=P['store'];canteen=P['canteen']
 spine=chain(cross_width,hall,(1260,865),P['wood'])
 quarry=find_route(west,(860,815),cross_width,True)[::-1]
 cross_lane=quarry+chain(cross_width,west,(1260,820))[1:]
 east_link=chain(cross_width,(1383,704),(1458,730),east)
 # Short purposeful approaches, never a long detour around an entire
 # harvesting district merely to draw pavement to its back side. The open
 # snow remains freely walkable; central roads lead to actual entrances.
 workshop_lane=chain(service_width,west,workshop)
 nw=chain(outer_width,west,(1010,610),P['yardCart'])
 store_lane=chain(service_width,east,(1510,1025))
 canteen_front=(1535,655)
 canteen_lane=chain(service_width,(1458,730),canteen_front)
 mine_lane=chain(outer_width,canteen_front,P['scrap'])
 paths=[(cross_width,spine),(cross_width,cross_lane),(cross_width,east_link),
        (service_width,workshop_lane),(outer_width,nw),(service_width,store_lane),
        (service_width,canteen_lane),(outer_width,mine_lane)]
 def path_string(points,w):
  # Assert all true segments against actual outer-radius + 4px margin, then
  # emit rounded joins. Our planner used an extra 2px of buffer.
  obs=obstacle_set(w,0)
  assert all(segment_clear(a,b,obs)for a,b in zip(points,points[1:])),(w,points)
  return 'M'+' L'.join(f'{x:.2f} {y:.2f}'for x,y in points)
 # One central spine, one cross, and purposeful tree branches.
 groups={}
 for w,points in paths:
  compact=[p for i,p in enumerate(points)if i==0 or dist(p,points[i-1])>.05]
  if len(compact)>1:groups.setdefault(w,[]).append(path_string(compact,w))
 # Exact accepted-passenger route; resources are far outside this corridor.
 # The porch itself carries the first few passenger steps; paved path joins
 # immediately in front, follows the physical exit waypoints, and terminates
 # at the raised platform rather than continuing invisibly underneath it.
 passenger_points=chain(22,(1378,704),(1383,704),(1383,632),(1383,590),(1383,572))
 groups.setdefault(22,[]).append(path_string(passenger_points,22))
 # Keep non-interactive scenery out of the *actual* new road widths and
 # protected structure/pad zones, using world coordinates (not screenshots).
 road_segments=[(a,b,w*.5+5)for w,route in paths+[(22,passenger_points)]for a,b in zip(route,route[1:])]
 def decoration_clear(x,y,r=18):
  p=(x,y);rr=r+3
  # No decorative props on either visible railway ballast strip.
  if 970-rr<x<2240+rr and any(abs(y-(370+yy+(x-480)*.041))<15+rr for yy in (50,91)):return False
  if not safe(x,y):return False
  if any(point_inside(shape,p) or min(dist(p,closest_on(a,b,p))for a,b in zip(shape,shape[1:]+shape[:1]))<rr for _,shape in static_footprints):return False
  if any(dist(p,closest_on(a,b,p))<width+rr for a,b,width in road_segments):return False
  return True

 # All outer borders first, then snow edging, then a unified stone surface.
 # A whole layer uses the same colour/pattern, and transparent highlights
 # are deliberately omitted: they would double up at a T or cross junction.
 # A luminance mask subtracts the union of all resource footprints from
 # the complete road layer, including its outer border. Overlapping plots
 # remain black (no even-odd holes); a two-pixel strip of snow is preserved.
 a.append('<defs><mask id="road-exclusion-mask" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="2520" height="1640" style="mask-type:luminance"><rect width="2520" height="1640" fill="#fff"/>')
 for _,outer in all_biomes.values():
  for shape in (outer,[(x,y+9) for x,y in outer]):
   a.append('<polygon points="'+pts(shape)+'" fill="#000" stroke="#000" stroke-width="4" stroke-linejoin="round"/>')
 for k,shape in static_footprints:
  a.append('<polygon points="'+pts(shape)+'" fill="#000" stroke="#000" stroke-width="4" stroke-linejoin="round" data-layout-obstacle="'+k+'"/>')
 a.append('</mask></defs>')
 a.append('<g id="connected-road-network" mask="url(#road-exclusion-mask)">')
 for c,extra in [('#9fb8b9',10),('#e2efe5',5),('url(#walk)',0)]:
  for w in sorted(groups):
   line(' '.join(groups[w]),c,w+extra)
 a.append('</g>')
 a.append('<g transform="translate(340 240)">')
 # No decorative railings inside harvesting districts (actual fort walls are runtime objects).
 a.append('<g transform="translate(200 130)">')
 # Start at x=970 world, beyond the NW quarry's eastern rim (x947);
 # the 30px-wide ballast retains clearance while the platform starts at x971.
 railStart=430
 railRun=1700-railStart
 for yy in [50,91]:
  y0=yy+(railStart+60)*.041
  d=f'M{railStart} {y0:.1f}L1700 {yy+1760*.041:.1f}';line(d,'#95b2b7',30);line(d,'#819ca1',24);line(d,'#90aaae',18)
  for i in range(36,143):
   x=i*12;y=yy+(x+60)*.041;poly([(x-4,y-12),(x+1,y-12),(x+6,y+12),(x+1,y+12)],'#607e88')
  for v in [-7.8,7.8]:
   line(f'M{railStart} {y0+v:.1f}l{railRun} {railRun*.041:.2f}','#42616f',4.5);line(f'M{railStart} {y0+v-1:.1f}l{railRun} {railRun*.041:.2f}','#e5eeeb',1.5)
 # Raised rail platform aligned to the restored train and its two coaches.
 A=[(431,112),(1147,142),(1249,182),(533,152)]
 poly(A,'#dba573');poly([A[3],A[2],(1249,195),(533,165)],'#99674e');poly([A[0],A[3],(533,165),(431,125)],'#af8362')
 for i in range(48):
  x=433+i*14.8;y=112+(x-431)*.041;line(f'M{x} {y}l99 39','#bd9067',1.7)
 line('M533 152l716 30','#fce0a4',4)
 for x in [580,714,915,1064,1192]:
  y=152+(x-533)*.041
  for j in range(4):poly([(x-24-j*1.2,y+10+j*3.6),(x+24+j*2,y+12+j*3.6),(x+27+j*2,y+15+j*3.6),(x-22-j*1.5,y+14+j*3.6)],'#bd9975')
 # The isolated boiler apron has warm tan masonry and its own small walkway,
 # visibly distinct from the grey station platform.
 sx,sy=P['stove'][0]-540,P['stove'][1]-370
 ell(sx,sy-2,75,42,'#9eafab',.62);ell(sx,sy-6,71,38,'#ede3c8');ell(sx,sy-6,60,31,'#d7bc94')
 for i in range(10):
  q=(i+.4)*pi/5;line(f'M{sx+cos(q)*37:.1f} {sy-6+sin(q)*17:.1f}L{sx+cos(q)*60:.1f} {sy-6+sin(q)*31:.1f}','#b89c7b',1.6)
 # Loading yard, useful foundations, and later unlocked building footprints.
 grounds=[(P[k][0]-540,P[k][1]+dy-370,w,d)for k,dy,w,d in ground_specs]
 for n,(x,y,w,d) in enumerate(grounds):
  tile(x,y,w,d,5,'#edf4e5','#819fa8');tile(x,y,w-4,d-1,2,'#bbcfc7' if n not in [0,1] else '#cdc6a9','#afc2ba')
  for i in range(1,7):
   t=i/7;line(f'M{x-w+w*t:.1f} {y-d*t:.1f}l{w:.1f} {d:.1f}','#e0eee0',1)
 for x,y in [(610,406),(828,420),(720+70,503),(656,525),(875,485),(612,613),(844,544),(603,315),(874,327),(1122,368),(1037,502),(890,651),(544,727),(397,641),(327,285),(511,267),(825,211)]:
  if decoration_clear(x+540,y+370,14) and mine_sign_clear(x+540,y+370):sign(x,y)
 # Peripheral landscape details will be drawn in world coordinates.
 for x,y in [(187,445),(269,531),(282,638),(376,794),(543,568),(610,477),(827,376),(857,531),(1080,628),(1287,680),(1321,464),(1027,318),(1190,253)]:
  if decoration_clear(x+540,y+370,14):
   poly([(x-11,y),(x-7,y-8),(x+4,y-10),(x+12,y-2),(x+3,y+3)],'#9eb5bb');poly([(x-9,y-4),(x-6,y-8),(x+4,y-11),(x+10,y-5),(x,y-3)],'#eef9f0')
 a.append('</g>')
 for x,y,k in [(95,565,1.5),(63,601,1.55),(315,398,1.3),(339,423,1.1),(163,722,1.3),(120,751,1.65),(85,773,1.4),(486,1080,1.5),(541,1095,1.65),(582,1111,1.25),(857,1103,1.55),(890,1111,1.4),(1201,1114,1.52),(1260,1104,1.30),(1660,1054,1.6),(1695,1034,1.45),(1750,1008,1.55),(1732,862,1.35),(1760,556,1.42),(1734,585,1.35),(1624,296,1.5),(1668,325,1.65),(1698,344,1.25),(459,254,1.3),(501,228,1.1),(1405,255,1.3),(1436,283,1.36),(1471,254,1.08)]:
  if decoration_clear(x+340,y+240,18*k):tree(x,y,k)
 for x,y in [(279,530),(334,756),(486,931),(554,1011),(680,1056),(826,990),(1009,1085),(1324,1027),(1476,938),(1666,821),(1630,633),(1728,428),(1488,386),(1120,258),(583,367)]:
  if decoration_clear(x+340,y+240,15):
   poly([(x-13,y),(x-7,y-8),(x+4,y-10),(x+13,y-2),(x+3,y+3)],'#9eb5bb');poly([(x-10,y-4),(x-6,y-8),(x+4,y-11),(x+10,y-5),(x,y-3)],'#eef9f0')
 for x,y in [(308,605),(550,902),(803,1017),(1440,947),(1587,831),(1616,595),(1387,386),(541,337)]:
  if decoration_clear(x+340,y+240,14) and mine_sign_clear(x+340,y+240):sign(x,y)
 a.append('</g>')
 # Mine spur from the portal apron to the extraction area, visible silver rails.
 d='M1850 563 Q1854 600 1859 634 Q1866 655 1908 672'
 line(d,'#a09c90',21);line(d,'#ccd8d3',17)
 for j in range(9):
  y=576+j*9;x=1851+(y-570)*.12+max(0,y-635)*.62
  line(f'M{x-8:.1f} {y}l16 1','#987f68',2.6)
 line('M1845 563 Q1849 600 1854 634 Q1861 655 1903 672','#5c7884',3)
 line('M1855 563 Q1859 600 1864 634 Q1871 655 1913 672','#5c7884',3)
 line('M1845 562 Q1849 599 1854 633 Q1861 654 1903 671','#eef6ef',1.1)
 line('M1855 562 Q1859 599 1864 633 Q1871 654 1913 671','#eef6ef',1.1)
 # Subtle snow tracing and little groves on the new land, avoiding source pockets.
 for j in range(870):
  x=rng.randrange(W);y=rng.randrange(H);s=rng.randrange(6,23)
  line(f'M{x} {y}q{s*.45} {-s*.15} {s} {-s*.07}','#edf7ef',rng.choice([1,1.4,1.8]),'opacity=".60"')

 # Organic peripheral stands: decorative small scenery only outside gameplay pockets.
 clusters=[(450,220,7),(920,140,10),(1430,135,8),(2040,235,10),(2340,470,8),(2320,1190,10),(2180,1510,8),(1780,1510,9),(1060,1530,8),(680,1455,10),(125,835,7),(170,1450,8),(1960,375,7),(450,650,5)]
 for cx,cy,count in clusters:
  for j in range(count):
   x=cx+rng.randint(-74,74);y=cy+rng.randint(-62,62)
   if decoration_clear(x,y,20):tree(x,y,.65+rng.random()*.40)
 # Low windswept drifts in gaps with exposed, snow-dusted rocks.
 for x,y in [(110,390),(290,183),(570,290),(1090,165),(1545,240),(1850,205),(2420,550),(2345,850),(2410,1040),(2375,1465),(1630,1565),(1190,1580),(760,1530),(450,1450),(150,1100),(360,683)]:
  if decoration_clear(x,y,45):
   ell(x,y,44,11,'#9dbfc9',.33)
   poly([(x-31,y),(x-14,y-16),(x+5,y-20),(x+24,y-7),(x+32,y+1)],'#dceee9')
   poly([(x-31,y),(x-14,y-16),(x+5,y-20),(x+1,y-7),(x-8,y+2)],'#ecf7ef')
   line(f'M{x+9} {y-6}l15 6','#9fc1c8',1.4)
 # Practical wooden waymarks beside the connecting routes.
 for x,y in [(412,649),(494,1105),(626,1287),(1002,1371),(1618,1388),(1965,1162),(2220,1005),(1998,700),(1710,505)]:
  if decoration_clear(x,y,14) and mine_sign_clear(x,y):sign(x,y)
 (DIR/'yard.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">'+''.join(a)+'</svg>')
terrain()
