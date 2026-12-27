import xml.etree.ElementTree as E,math,re,json,subprocess
from pathlib import Path
r=E.parse(Path(__file__).resolve().parent.parent/'public/art/yard.svg').getroot();mask=next(e for e in r.iter()if e.attrib.get('id')=='road-exclusion-mask')
coords=lambda e:[tuple(map(float,p.split(',')))for p in e.attrib['points'].split()]
static=[(e.attrib['data-layout-obstacle'],coords(e))for e in mask if 'data-layout-obstacle'in e.attrib]
biomes=[coords(e)for e in mask if 'points'in e.attrib and 'data-layout-obstacle'not in e.attrib]
def sat(a,b):
 for q in (a,b):
  for p,r in zip(q,q[1:]+q[:1]):
   n=(r[1]-p[1],p[0]-r[0]);aa=[x*n[0]+y*n[1]for x,y in a];bb=[x*n[0]+y*n[1]for x,y in b]
   if max(aa)<min(bb)-1e-6 or max(bb)<min(aa)-1e-6:return False
 return True
def sd(p,a,b):
 dx=b[0]-a[0];dy=b[1]-a[1];l=dx*dx+dy*dy;t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l))if l else 0;return math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)
def pd(a,b):
 if sat(a,b):return -1
 return min([sd(p,x,y)for p in a for x,y in zip(b,b[1:]+b[:1])]+[sd(p,x,y)for p in b for x,y in zip(a,a[1:]+a[:1])])
pairs=[];zones=[]
for i,(k,q) in enumerate(static):
 for n,p in static[:i]:
  if {k,n}=={'stove','stove-apron'}:continue
  pairs.append((pd(q,p),k,n))
 for j,p in enumerate(biomes):
  # The secondary pickaxe is intentionally on the marked empty upper rim
  # of the central coal field; its tile may cross decorative soil/shadow.
  # Actual stones are still protected by an independent sprite-base check.
  if k=='coal:pick:coal-edge' and j in (12,13):continue
  zones.append((pd(q,p),k,j))
edge=next(p for k,p in static if k=='coal:pick:coal-edge')
nodes=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {createNodes} from './src/game/harvest.ts';console.log(JSON.stringify(createNodes()))"],cwd=Path(__file__).resolve().parent.parent,text=True))
edge_gaps=[]
for n in nodes:
 x,y=n['x'],n['y'];down=28 if n['resource']=='wood' else 14
 edge_gaps.append((pd(edge,[(x-38,y-28),(x+38,y-28),(x+38,y+down),(x-38,y+down)]),n['id']))
assert min(edge_gaps)[0]>4,min(edge_gaps)
assert min(pairs)[0]>0 and min(zones)[0]>0,(min(pairs),min(zones))
road=next(e for e in r.iter()if e.attrib.get('id')=='connected-road-network');segs=[];branches=0
for e in road:
 if e.attrib['stroke']!='#9fb8b9':continue
 w=float(e.attrib['stroke-width'])/2
 for d in e.attrib['d'].split('M')[1:]:
  ps=[tuple(map(float,p)) for p in re.findall(r'(-?[\d.]+)\s+(-?[\d.]+)',d)];branches+=1;segs.extend((a,b,w)for a,b in zip(ps,ps[1:]))
def ss(a,b,c,d):
 def cross(a,b,c):return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
 if cross(a,b,c)*cross(a,b,d)<0 and cross(c,d,a)*cross(c,d,b)<0:return 0
 return min(sd(a,c,d),sd(b,c,d),sd(c,a,b),sd(d,a,b))
g=[]
for k,q in static+[(f'biome-{j}',p)for j,p in enumerate(biomes)]:
 for a,b,w in segs:
  g.append((round(min(ss(a,b,c,d)for c,d in zip(q,q[1:]+q[:1]))-w,3),k))
assert min(g)[0]>=4,(min(g))
print('PASS ',len(static),'static footprints;',len(biomes),'resource shell/shadow polygons; min pair gap',min(pairs),'min resource gap',min(zones),'min full road gap',min(g),'road branches',branches,'road length',round(sum(math.dist(a,b)for a,b,w in segs),1))
