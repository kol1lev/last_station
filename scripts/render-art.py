"""Rebuild the original 2.5D station, scenery, people and material racks.
Uses only the standard library; all meshes, colours and shapes are authored here.
The train, coaches, beasts etc. from the previous milestone are preserved.
Run: python scripts/render-art.py from any working directory.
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
def pad(m,w,d):
 m.box(0,0,0,w,d,.23,'#749ba3');m.box(0,0,.23,w,d,.14,'#d7e9dc')
def window(m,x,y,z,w,h):
 m.box(x,y,z,w,.13,h,dark);m.box(x,y+.09,z+.10,w-.15,.06,h-.22,'#ffc65c');m.box(x,y+.15,z+.13,.07,.05,h-.24,'#a96739');m.box(x,y+.15,z+h*.54,w-.14,.04,.065,'#886345')
def bench(m,x,y,z,w=1.4):
 for dx in [-w*.35,w*.35]:m.box(x+dx,y,z,.12,.51,.42,ink)
 for v in range(3):m.box(x,y-.20+v*.17,z+.41,w,.145,.12,'#c18f58')
 m.box(x,y-.25,z+.47,w,.1,.45,'#bb8050')
def lamp(m,x,y,z=0,sz=1):
 m.cyl(x,y,z,.13*sz,.89*sz,dark,8);m.cyl(x,y,z+.89*sz,.24*sz,.37*sz,gold,8);m.cyl(x,y,z+1.26*sz,.28*sz,.15*sz,blue,8,r2=0)
def boiler(stage):
 # 0 frozen damage, 1 braced repair, 2 repaired cold, 3 lit. All four share
 # a single physical footprint and extents; the boiler body never disappears.
 m=Mesh();pad(m,3.7,3.1)
 m.box(0,0,.38,3.05,2.17,.23,'#7c6561')
 for y in [-.8,.8]:m.box(0,y,.62,2.79,.21,.14,'#957c74')
 for x in [-1.15,1.15]:m.box(x,0,.55,.23,1.86,.24,'#694f4b')
 brick=('#688895','#9b7764','#a66e54','#b27957')[stage]
 m.box(-.15,-.10,.77,2.50,1.87,1.57,brick)
 # Brass bands and masonry seams, with recognizable dark furnace mouth.
 for z in [.84,1.31,1.92,2.27]:
  m.box(-.16,.85,z,2.45,.055,.052,'#4a626a' if stage==0 else '#785747')
 for x in [-1.16,1.02]:m.box(x,.91,.88,.14,.14,1.35,'#506a74' if stage==0 else '#715245')
 m.box(-.17,.88,.97,1.67,.17,1.18,'#354b57')
 m.box(-.17,1.00,1.08,1.38,.065,.94,'#182f3b')
 m.box(-.17,1.04,2.01,1.63,.11,.11,'#a8b7b4' if stage<2 else '#bca27d')
 m.box(-.17,1.05,1.02,1.61,.18,.12,'#8a9692')
 if stage==3:
  m.box(-.17,1.04,1.14,1.31,.05,.83,'#c34a24')
  for dx,h in [(-.49,.39),(-.23,.69),(.01,.49),(.24,.81),(.46,.33)]:
   m.face([(-.17+dx-.13,1.11,1.16),(-.17+dx+.18,1.11,1.16),(-.17+dx+.05,1.11,1.16+h)],'#ffb547')
   m.face([(-.17+dx-.07,1.12,1.16),(-.17+dx+.09,1.12,1.16),(-.17+dx+.02,1.12,1.16+h*.64)],'#fff1a1')
 for x in [-.69,-.37,-.04,.28,.59]:
  m.box(x,1.14,1.11,.085,.08,.91,'#57696c' if stage==0 else '#57423a')
 m.box(.69,1.15,1.44,.22,.11,.10,'#d4b27d')
 # Pressure gauge, cast lid, silver flange and chimney.
 m.cyl(-.15,-.12,2.34,1.05,.18,'#4d6979',12)
 m.cyl(-.15,-.12,2.52,.95,.42,brick,12,r2=.61)
 m.cyl(-.2,-.14,2.94,.36,.15,'#93aaba',10)
 if stage<2:
  height=.21 if stage==0 else .72
  m.cyl(-.2,-.14,3.09,.33,height,'#64818b',10)
  m.cyl(-.2,-.14,3.09+height,.27,.035,'#233e50',10)
 else:
  m.cyl(-.2,-.14,3.09,.33,1.24,'#507080',10)
  for z in [3.16,3.69,4.24]: m.cyl(-.20,-.14,z,.40,.13,'#99b6b7',10)
  m.cyl(-.20,-.14,4.35,.31,.035,'#233a4a',10)
 # Side controls and vertical pressure pipes.
 for x in [1.09,1.41]:
  m.cyl(x,-.44,.72,.145,1.75,'#68949e' if stage==0 else '#b37d61',8)
  m.cyl(x,-.44,2.42,.19,.12,'#a6babe',8)
 m.ball(.91,.88,2.53,.33,.105,.33,'#f7e1a2')
 m.box(.92,1.005,2.43,.065,.04,.19,'#334b58')
 m.box(.96,1.018,2.52,.12,.04,.045,'#334b58')
 if stage==0:
  # Cracked icy enamel and detached tubular flue beside the wreckage.
  for a,b,c in [((-.95,1.15,2.16),(-.77,1.15,1.77),(-1.05,1.15,1.46)),((.89,1.13,1.96),(.59,1.13,1.67),(.93,1.13,1.32))]:
   m.face([a,b,c,(c[0]+.055,c[1],c[2]+.10),(b[0]+.055,b[1],b[2]),(a[0]+.045,a[1],a[2])],'#263f51')
  for x,y,z,w,d,h in [(-.93,.72,2.31,.72,.43,.12),(.48,-.83,2.35,.83,.37,.13),(-1.12,.96,.77,.57,.36,.12)]:
   m.box(x,y,z,w,d,h,'#d7f2f6')
  for x0,x1,y,z,r in [(.42,1.70,.97,.76,.25)]:
   n=10
   def ring(x):return [(x,y+r*cos(2*pi*i/n),z+r*sin(2*pi*i/n)) for i in range(n)]
   a=ring(x0);b=ring(x1)
   for i in range(n):
    k=(i+1)%n
    if cos(2*pi*(i+.5)/n)*.62+sin(2*pi*(i+.5)/n)*.47>-.05:m.face([a[i],b[i],b[k],a[k]],'#6c8997',.85+.15*sin(2*pi*i/n))
   m.face(b,'#405c70');m.face([(x1+.01,y+.74*r*cos(2*pi*i/n),z+.74*r*sin(2*pi*i/n)) for i in range(n)],'#243d4e')
  m.box(-1.22,-.82,.64,.46,.41,.12,'#d1e8eb')
 elif stage==1:
  # Actual wooden bracing and a repaired half flue.
  for x in [-1.28,1.18]:m.box(x,.89,.66,.21,.20,1.84,teak)
  m.box(-.15,.92,2.08,2.75,.18,.22,'#d4a161')
  for j in range(2):m.box(.72,.90+j*.21,.66,.95,.15,.18,'#ba8453')
  m.box(-1.0,-.67,2.32,.62,.33,.12,'#afdae0')
 # Stable projected extents make wood/metal repair visually continuous.
 m.faces.append((0,[(-3.0,-5.02)],'#000'));m.faces.append((0,[(3.0,1.72)],'#000'))
 m.svg(['stove-base','stove-frame','stove-cold','stove'][stage],132,126)
def hall():
 m=Mesh();pad(m,7.65,5.05)
 # Front sheltered passenger platform and a full station back building.
 for i in range(12):m.box(-3.43+i*.625,.15,.39,.60,4.56,.09,'#cc9b66' if i%3 else '#dfb480')
 m.box(0,-1.24,.49,7.10,1.80,2.53,'#d7a266')
 m.box(0,-.32,.52,7.11,.10,.22,'#a87b55')
 for x in [-3.34,-1.80,1.80,3.34]:m.box(x,-.24,.57,.17,.13,2.4,'#845f4a')
 for x in [-2.48,2.48]:window(m,x,-.21,1.07,1.39,1.10)
 # Broad unmistakable double entrance and glass fanlight.
 m.box(0,-.23,.50,1.79,.18,2.08,'#3a5c69')
 m.box(0,-.107,.57,1.45,.08,1.72,'#cda166')
 for x in [-.37,.37]:
  m.box(x,-.028,1.25,.57,.07,.76,'#6d9ca5')
  m.box(x,.03,1.30,.05,.035,.65,'#d9efe8')
  m.box(x,.08,.93,.09,.045,.09,'#f2cc86')
 m.box(0,.04,.58,.055,.08,1.65,'#6d5748')
 m.box(0,-.05,2.38,1.86,.13,.22,'#f0d196')
 # Gabled snowy roof prominent beyond the entrance.
 m.blockroof(0,-1.20,3.04,7.53,2.52,1.02,'#376979')
 m.blockroof(0,-1.25,3.17,7.38,2.27,.95,'#e3f4ef')
 m.box(0,.08,3.00,7.46,.30,.20,'#315f75')
 # Centre clock tower with oversized golden dial, visible even at small scale.
 m.box(0,-.71,3.15,1.68,1.36,1.53,'#c18053')
 m.blockroof(0,-.70,4.68,1.98,1.68,.62,'#386b7d')
 m.blockroof(0,-.70,4.79,1.90,1.60,.54,snow)
 m.ball(0,.006,3.91,.64,.095,.64,'#29495a')
 m.ball(0,.08,3.91,.57,.105,.57,'#ffdb82')
 for i in range(12):
  th=2*pi*i/12;x=.43*sin(th);z=3.91+.43*cos(th)
  m.box(x,.21,z,.060,.035,.065,'#775444')
 m.box(0,.225,3.91,.07,.045,.36,ink);m.box(.16,.238,3.88,.34,.045,.06,ink)
 # Two rows of seats and canopy legs remain open to reveal passenger function.
 for x in [-2.0,1.9]:bench(m,x,1.05,.51,1.73)
 for x in [-2.0,1.9]:bench(m,x,1.96,.51,1.67)
 for x in [-3.49,3.49]:
  m.box(x,2.17,.48,.23,.23,1.78,blue);lamp(m,x,2.17,2.20,.57)
 m.box(-3.15,-.05,.50,.95,.73,.93,'#614f43');m.box(-3.15,-.05,1.43,1.10,.83,.16,'#f0bc7c')
 m.svg('hall',196,151)
def workshop():
 m=Mesh();pad(m,5.1,3.8)
 m.box(0,-1.15,.45,4.53,.27,2.40,'#77979d')
 m.box(-2.15,-.19,.45,.25,2.00,2.40,'#66808b')
 m.box(0,-1.16,2.88,4.70,1.4,.24,'#426e83');m.blockroof(0,-1.35,3.12,4.9,1.70,.73,'#487c93');m.blockroof(0,-1.35,3.23,4.8,1.54,.63,snow)
 # Open-front workbench, vice, pegboard tools, satchel, metal worktable.
 m.box(0,-.49,.53,4.08,.74,.33,'#bd8756')
 for x in [-1.62,1.62]:m.box(x,-.41,.45,.22,.20,.94,'#5b6d74')
 m.box(0,-.44,1.25,4.15,.95,.18,'#eba86a')
 m.box(-1.4,-.40,1.39,.60,.44,.35,'#376d8c');m.box(-1.4,-.26,1.73,.78,.31,.11,'#9bbdc4');m.box(-1.4,-.10,1.65,.09,.19,.10,'#eaad63')
 m.box(.15,-.98,1.53,2.7,.095,1.10,'#425e70')
 for x in [-.85,-.27,.31,.89]:m.box(x,-.88,1.66,.09,.08,.67,'#c1ad8c')
 # Large, real hammer and wrench shapes hang on the wall.
 m.box(-.86,-.79,2.18,.48,.11,.18,'#b0c9c9');m.box(-.86,-.79,1.74,.10,.11,.50,'#d5a062')
 m.box(.27,-.79,1.74,.12,.10,.59,'#c9e1e1')
 m.box(.27,-.79,2.31,.46,.10,.18,'#c9e1e1')
 m.box(.27,-.66,2.31,.19,.035,.17,'#425e70')
 for x in [.84,1.12,1.40]:
  m.box(x,.13,1.45,.09,.57,.085,'#bcc8c6')
 m.box(1.69,.78,.46,.73,.56,.73,'#bb824d');m.box(1.69,.78,1.19,.78,.61,.11,'#e7b67e')
 # Bright awning and distinctive workshop blue post.
 for x in [-2.28,2.28]:m.box(x,1.34,.48,.20,.21,2.18,'#406b81')
 m.box(0,1.30,2.68,4.85,.28,.22,'#7097aa')
 m.svg('workshop',164,128)
def storehouse():
 m=Mesh();pad(m,5.40,3.82)
 m.box(0,-1.16,.45,4.76,.30,2.40,'#ab845b')
 m.box(-2.22,-.28,.45,.29,1.86,2.40,'#8a7056')
 m.blockroof(0,-1.07,2.92,5.16,1.88,.71,'#6a7064');m.blockroof(0,-1.11,3.04,5.08,1.72,.63,snow)
 # Warehouse bays stocked with visually different materials.
 for x in [-2.18,-.72,.72,2.18]:
  m.box(x,-.77,.46,.15,.18,2.38,'#795a46')
 for z in [.52,1.36,2.22]:m.box(0,-.63,z,4.45,1.03,.17,'#b98e61')
 for j in range(4):m.box(-1.46,-.48,.69+j*.13,1.19,.63,.11,'#d5a064')
 for j in range(2):m.box(-1.46,-.40,1.56+j*.11,1.17,.58,.095,'#9cc0c7')
 for j in range(4):
  for k in range(2):m.ball(-.35+j*.23,-.58+k*.28,.83,.15,.16,.16,'#344d61')
 m.box(-.02,-.28,.69,1.13,.70,.37,'#62717b')
 for x in [.97,1.65]:m.box(x,-.40,.69,.59,.70,.77,'#c79565');m.box(x,-.40,1.46,.63,.74,.095,'#d9b079')
 for x in [.96,1.65]:m.box(x,-.40,1.57,.52,.62,.54,'#786654')
 # Pallet stacks of beams at the visible front.
 for j in range(3):
  for y in [.53,.80,1.07]:m.box(-1.34,y,.55+j*.16,1.41,.22,.14,'#db9f59')
 for j in range(3):m.box(.43,.93,.58+j*.13,1.15,.62,.10,'#8fb7c4')
 for x in [-2.4,2.4]:m.box(x,1.42,.47,.22,.23,2.25,'#9a7652')
 m.box(0,1.42,2.74,4.99,.29,.19,'#bd986c')
 m.svg('store',164,128)
def canteen():
 m=Mesh();pad(m,5.40,3.95)
 m.box(0,-1.20,.45,4.84,.27,2.28,'#e0a16b')
 m.blockroof(0,-1.12,2.80,5.17,1.93,.75,'#bc6248');m.blockroof(0,-1.15,2.90,5.05,1.74,.66,snow)
 # Visible service counter and oversized cooking vessel.
 m.box(-1.21,-.37,.46,2.15,.92,.81,'#9e6549');m.box(-1.21,-.37,1.27,2.29,1.02,.17,'#f0c18a')
 m.cyl(-1.25,-.42,1.44,.64,.52,'#526c78',12);m.cyl(-1.25,-.42,1.97,.67,.10,'#91b5b9',12)
 m.cyl(-1.25,-.42,2.07,.18,.10,'#354d5b',8)
 for x in [-1.98,-.52]:m.box(x,-.42,1.66,.21,.15,.13,'#4b6870')
 # Warm orange stove chimney beside the kitchen.
 m.box(.42,-.63,.47,.72,.65,.98,'#a15f48');m.box(.42,-.26,.62,.54,.085,.61,'#623d31');m.box(.42,-.17,.71,.39,.046,.36,'#ffbc5e')
 m.cyl(.42,-.63,1.47,.15,1.17,'#596d73',8)
 # Dining tables with distinct plates, eating benches and bowls.
 for x,y in [(.83,.99),(1.89,.33)]:
  m.cyl(x,y,.46,.10,.56,'#7f5741',8);m.cyl(x,y,1.03,.54,.14,'#cb9158',12)
  m.cyl(x-.15,y-.10,1.18,.18,.035,'#f3e6b6',10);m.cyl(x+.14,y+.10,1.18,.14,.065,'#f7eac7',10)
  m.cyl(x-.15,y-.10,1.23,.10,.065,'#de9b51',8)
  bench(m,x,y+.68,.46,.93)
 for x in [-2.36,2.36]:m.box(x,1.55,.46,.20,.22,2.04,'#a95e47')
 # Striped canopy fascia is readable from all distances.
 for j in range(10):m.box(-2.22+j*.49,1.54,2.54,.48,.33,.32,'#c35f44' if j%2 else '#f7e3ad')
 m.svg('canteen',164,128)
def defense():
 m=Mesh();pad(m,5.0,3.9)
 for x in [-2.0,2.0]:
  m.box(x,-1.02,.45,.90,.96,2.50,'#648698')
  for dx in [-.36,.32]:m.box(x+dx,-.98,2.97,.29,.94,.35,'#a8d0d1')
  m.box(x,-.60,2.76,1.09,.21,.16,'#a5c4c6')
 for x in [-1.29,-.99,.99,1.29]:m.box(x,-.77,.46,.28,.42,1.77,'#9c7756')
 m.box(0,-.31,.45,1.79,.25,1.48,'#4e6676')
 for j in range(6):m.box(-.70+j*.28,-.15,.46,.24,.12,1.45,'#876c52')
 m.box(0,-.06,1.41,1.87,.15,.17,'#78939c');m.box(0,-.06,.83,1.87,.15,.12,'#78939c')
 for x in [-1.27,1.27]:
  m.face([(x-.38,.1,1.60),(x+.38,.1,1.60),(x+.35,.1,.99),(x,.1,.70),(x-.35,.1,.99)],'#c2d8dd')
  m.face([(x-.26,.12,1.50),(x+.26,.12,1.50),(x+.23,.12,1.02),(x,.12,.83),(x-.23,.12,1.02)],'#467b9a')
  m.box(x,.15,1.00,.075,.054,.44,'#d6eddf');m.box(x,.15,1.20,.38,.06,.075,'#d6eddf')
 m.svg('defense',164,128)
def person(name,coat,cap,scarf):
 m=Mesh()
 for x in [-.22,.22]:m.ball(x,.09,.22,.21,.30,.19,'#304e60');m.cyl(x,0,.3,.155,.47,blue,8)
 m.ball(0,-.03,1.02,.47,.35,.55,coat);m.cyl(0,0,.66,.41,.16,shade(coat,.74),10,r2=.43);m.ball(0,-.35,1.10,.31,.17,.38,'#955e40')
 for x in [-.49,.49]:
  m.ball(x,.03,1.10,.17,.2,.31,coat);m.ball(x,.13,.83,.16,.18,.17,'#533f36')
 m.cyl(0,.0,1.42,.36,.13,scarf,12);m.box(.14,.33,1.19,.12,.06,.29,scarf)
 m.ball(0,0,1.78,.42,.39,.39,'#ebb18a');m.ball(.06,.369,1.75,.11,.10,.085,'#d69372')
 for x in [-.14,.19]:m.ball(x,.34,1.81,.037,.033,.047,'#313e46')
 m.ball(0,0,2.01,.46,.405,.31,cap);m.cyl(0,0,1.93,.458,.115,shade(cap,.82),14)
 if name=='keeper':
  m.box(.02,.37,1.95,.43,.16,.10,ink);m.ball(.02,.382,2.07,.10,.04,.10,'#ffd66b')
 else:m.ball(0,-.025,2.31,.115,.115,.105,scarf)
 m.svg(name,52,66)
def resources():
 for n in ['wood','scrap','coal']:
  m=Mesh();pad(m,3.7,2.85)
  for y in [-.75,.72]:m.box(0,y,.4,3.47,.25,.19,'#7b655d')
  if n=='wood':
   for j in range(4):
    for i in range(4-(1 if j==3 else 0)):
     m.box(-.1+(i%2)*.05,-.72+i*.46,.58+j*.23,2.93 if j<3 else 2.64,.39,.21,['#cf985f','#e2ac70','#bc8154'][(i+j)%3])
  elif n=='scrap':
   for j in range(3):
    for i in range(3):
     y=-.7+i*.66;z=.6+j*.39;m.box(-.1,y,z,2.95,.47,.1,iron);m.box(-.1,y,z+.10,2.93,.11,.18,blue);m.box(-.1,y,z+.28,2.95,.47,.1,'#91acb2')
  else:
   for y in [-1,1]:m.box(0,y,.60,3.2,.20,.53,'#64828c')
   for layer in range(2):
    for j in range(3-layer):
     for i in range(4-layer):
      m.ball(-1.08+i*.72+layer*.25,-.59+j*.61+layer*.2,.85+layer*.42,.45,.41,.4,['#314b60','#456277','#385367'][(i+j)%3])
  m.svg(n,112,104)
for stage in range(4):boiler(stage)
hall();workshop();storehouse();canteen();defense();person('keeper','#ed7133','#274e65','#ffe095');person('guest','#758fb3','#8e607a','#ffe1a7');person('helper','#429991','#d48a43','#ffce84');resources()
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
 W,H=1840,1160
 a.append('<defs><linearGradient id="snow" x2=".8" y2="1"><stop stop-color="#b8dbea"/><stop offset=".70" stop-color="#daecdf"/><stop offset="1" stop-color="#c5e2de"/></linearGradient><pattern id="walk" width="42" height="25" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)"><rect width="42" height="25" fill="#c0cec2"/><path d="M0 0H42M0 12H42M6 0v12m22 0v12" fill="none" stroke="#9fb6ae" stroke-width="1.1"/></pattern></defs>')
 a.append(f'<rect width="{W}" height="{H}" fill="url(#snow)"/>')
 # The expanded basin has its own perimeter: a partially frozen western river,
 # a ridged snow bluff on the east, sheltered lower meadows and scattered stones.
 # These are ground details, not fake sources or impassable walls.
 for q in [[(-25,90),(85,112),(137,191),(168,299),(88,368),(-20,410)],[(0,830),(93,835),(164,897),(196,975),(245,1044),(337,1160),(0,1160)],[(1510,1160),(1590,1038),(1711,985),(1840,953),(1870,1182)],[(1824,247),(1772,278),(1748,376),(1758,453),(1827,498),(1870,525),(1870,220)],[(1710,729),(1810,670),(1850,680),(1850,857),(1787,844),(1741,804)]]:
  poly(q,'#91b8cc');poly([(x,y-15) for x,y in q],'#b0d4da');poly([(x,y-26) for x,y in q],'#e2f1e9')
 # Frozen bends show through the snow; a narrow causeway crosses the stream.
 d="M85 280 Q182 350 162 498 Q143 645 244 760 Q299 849 236 964 Q213 1020 318 1158"
 line(d,'#98c5cf',86);line(d,'#cfe4e6',72);line(d,'#b1d6e2',56);line(d,'#d8f0ef',39,'opacity=".7"')
 for y in range(380,1050,61):
  x=154 if y<650 else 236+18*sin(y*.012)
  line(f'M{x-17} {y}l14 -9 -3 -7 12 -8','#85b9cc',1.2,'opacity=".68"')
 # Covered-over perimeter tracks, narrow routes and snowed-out side paths.
 outer_paths=[
 'M405 190 Q382 285 410 350 Q313 412 270 526 Q277 588 260 640 Q291 720 434 776 Q555 870 665 795',
 'M665 795 Q576 890 480 950 Q586 1040 732 1017 Q907 1062 1250 825',
 'M1250 825 Q1340 915 1390 980 Q1541 1012 1638 781 Q1645 703 1450 695',
 'M1280 290 Q1392 340 1474 532 Q1531 626 1450 695'
 ]
 for d in outer_paths:
  line(d,'#aec7c6',29);line(d,'#e2efe5',25);line(d,'url(#walk)',19)
 for x,y,w in [(280,496,32),(356,691,27),(514,924,29),(1335,965,27),(1608,906,26),(1580,582,29)]:
  # Wood handrail/stake at turns, with cross-slats.
  line(f'M{x-w} {y+3}l{w*2} 0','#788b7e',4)
  for t in range(-w,w+1,10):
   poly([(x+t-3,y+5),(x+t-3,y-11),(x+t,y-13),(x+t+3,y-10),(x+t+3,y+5)],'#b69a76')
   line(f'M{x+t-2} {y-10}l4 -2','#f2f6ec',2)
 # Snow scuffs and isolated crystalline caps.
 for j in range(510):
  x=rng.randrange(W);y=rng.randrange(H);s=rng.randrange(6,22);line(f'M{x} {y}q{s*.45} {-s*.15} {s} {-s*.07}','#edf7ef',rng.choice([1,1.4,1.8]),'opacity=".68"')
 a.append('<g transform="translate(200 130)">')
 for yy in [50,91]:
  d=f'M390 {yy+450*.041:.1f}L1700 {yy+1760*.041:.1f}';line(d,'#95b2b7',30);line(d,'#819ca1',24);line(d,'#90aaae',18)
  for i in range(33,143):
   x=i*12;y=yy+(x+60)*.041;poly([(x-4,y-12),(x+1,y-12),(x+6,y+12),(x+1,y+12)],'#607e88')
  for v in [-7.8,7.8]:
   line(f'M390 {yy+v+450*.041:.1f}l1310 {1310*.041:.2f}','#42616f',4.5);line(f'M390 {yy+v-1+450*.041:.1f}l1310 {1310*.041:.2f}','#e5eeeb',1.5)
 # Raised rail platform aligned to the restored train and its two coaches.
 A=[(431,112),(1147,142),(1249,182),(533,152)]
 poly(A,'#dba573');poly([A[3],A[2],(1249,195),(533,165)],'#99674e');poly([A[0],A[3],(533,165),(431,125)],'#af8362')
 for i in range(48):
  x=433+i*14.8;y=112+(x-431)*.041;line(f'M{x} {y}l99 39','#bd9067',1.7)
 line('M533 152l716 30','#fce0a4',4)
 for x in [580,714,915,1064,1192]:
  y=152+(x-533)*.041
  for j in range(4):poly([(x-24-j*1.2,y+10+j*3.6),(x+24+j*2,y+12+j*3.6),(x+27+j*2,y+15+j*3.6),(x-22-j*1.5,y+14+j*3.6)],'#bd9975')
 # A visible central cross gives the opening intuitive geography. Outer roads
 # branch naturally and remain distinct from the four task districts.
 paths=[
 'M707 770 Q701 669 717 614 L720 452 Q726 380 720 322 Q711 250 715 181',
 'M475 445 Q518 421 704 450 Q810 441 855 410 Q921 429 1010 445',
 'M720 452 Q805 441 855 410 Q823 371 804 353 Q765 329 720 322',
 'M475 445 Q400 420 350 328 Q286 255 210 220',
 'M430 180 Q476 244 534 269 Q622 313 720 322',
 'M720 322 Q864 281 1015 245 Q1060 213 1080 160',
 'M475 445 Q443 540 465 665 Q504 731 635 757 Q719 784 790 772 Q986 767 1050 695',
 'M1010 445 Q1171 487 1250 565 Q1200 644 1050 695',
 'M1010 445 Q1058 341 1015 245',
 'M735 451 Q805 481 889 558 Q990 625 1050 695'
 ]
 for i,d in enumerate(paths):
  w=38 if i<2 else 28
  line(d,'#9fb8b9',w+8);line(d,'#e0f1e7',w+3);line(d,'url(#walk)',w-3);line(d,'#d5ded1',w*.44,'opacity=".48"')
 # Worn, rounded paving around the central heater and hall.
 ell(720,450,73,31,'#a2bbb8',.8);ell(720,447,68,28,'#edeee0');ell(720,447,61,23,'#becbc0')
 for i in range(10):
  q=(i+.4)*pi/5;line(f'M{720+cos(q)*28:.1f} {447+sin(q)*11:.1f}L{720+cos(q)*61:.1f} {447+sin(q)*23:.1f}','#a7bcb0',1.0)
 # The isolated boiler apron has warm tan masonry and its own small walkway,
 # visibly distinct from the grey station platform.
 ell(855,408,83,42,'#9eafab',.62);ell(855,404,79,38,'#ede3c8');ell(855,404,68,31,'#d7bc94')
 for i in range(10):
  q=(i+.4)*pi/5;line(f'M{855+cos(q)*37:.1f} {404+sin(q)*17:.1f}L{855+cos(q)*68:.1f} {404+sin(q)*31:.1f}','#b89c7b',1.6)
 # Resource coves. Their irregular shapes and interior tufts are all baked;
 # collectible trees/rocks are separate runtime sprites.
 def biome(cx,cy,rx,ry,base,edge,forest):
  ang=[1,.91,1.02,.93,.97,.94,1.04,.91,.96,.90,1.05,.97,1.02,.94,1.05,.95]
  def shell(r,dy):return [(cx+cos(i*pi/8)*rx*r*v,cy+sin(i*pi/8)*ry*r*v+dy) for i,v in enumerate(ang)]
  poly(shell(1,9),'#9bbdc3');poly(shell(1,0),edge);poly(shell(.92,-1),base)
  for i in range(95):
   a2=i*2.39996;f=sqrt((i+.25)/95)*.90;x=cx+cos(a2)*rx*f;y=cy+sin(a2)*ry*f
   if forest:
    line(f'M{x-3} {y+1}l-2 -4 m3 4 l4 -5','#7a9d77',1.6,'opacity=".73"')
    if i%4==0:ell(x+3,y+2,8,2.5,'#e6efe1',.68)
   else:
    poly([(x-5,y),(x+1,y-3.5),(x+4,y),(x+1,y+2)],'#8aabb4' if i%3 else '#738f9f')
    if i%3==0:line(f'M{x-5} {y}l6 -3.5','#d6e6e5',1.2)
 biome(720,630,159,147,'#aac6a7','#d1e4c9',True)
 biome(475,446,155,128,'#aebfc6','#d4e6e3',False)
 # Real harvesting districts outside the central square.
 for cx,cy,forest in [(280,820,True),(1190,850,True),(60,510,False),(205,60,False)]:
  biome(cx,cy,135,99,'#aac6a7' if forest else '#aebfc6','#d1e4c9' if forest else '#d4e6e3',forest)
 # Loading yard, useful foundations, and later unlocked building footprints.
 grounds=[(1010,425,91,35),(855,396,70,30),(720,305,107,40),(465,650,76,30),(1050,680,82,35),(1015,224,80,30),(1250,548,82,29)]
 for n,(x,y,w,d) in enumerate(grounds):
  tile(x,y,w,d,5,'#edf4e5','#819fa8');tile(x,y,w-4,d-1,2,'#bbcfc7' if n not in [1,2] else '#cdc6a9','#afc2ba')
  for i in range(1,7):
   t=i/7;line(f'M{x-w+w*t:.1f} {y-d*t:.1f}l{w:.1f} {d:.1f}','#e0eee0',1)
 def fence(x,y,count,dx,dy):
  for k in range(count-1):
   xx=x+k*dx;yy=y+k*dy;line(f'M{xx} {yy-8}l{dx} {dy}','#837c70',4)
  for k in range(count):
   xx=x+k*dx;yy=y+k*dy;poly([(xx-3,yy),(xx-3,yy-17),(xx,yy-20),(xx+4,yy-17),(xx+4,yy)],'#999d8c');line(f'M{xx-2} {yy-16}l2 -2 2 .5','#f6fff5',2.5)
 fence(575,298,5,10,4.1);fence(856,300,6,10,3.1);fence(1065,414,6,10,4);fence(306,540,6,10,-4);fence(860,767,6,10,-4.1);fence(1162,531,6,9,3.1)
 for x,y in [(610,406),(828,420),(720+70,503),(656,525),(875,485),(612,613),(844,544),(603,315),(874,327),(1122,368),(1037,502),(890,651),(544,727),(397,641),(327,285),(511,267),(825,211),(1194,596),(1290,485)]:sign(x,y)
 # Peripheral landscape details will be drawn in world coordinates.
 for x,y in [(187,445),(269,531),(282,638),(376,794),(543,568),(610,477),(827,376),(857,531),(1080,628),(1287,680),(1321,464),(1027,318),(1190,253)]:
  poly([(x-11,y),(x-7,y-8),(x+4,y-10),(x+12,y-2),(x+3,y+3)],'#9eb5bb');poly([(x-9,y-4),(x-6,y-8),(x+4,y-11),(x+10,y-5),(x,y-3)],'#eef9f0')
 a.append('</g>')
 for x,y,k in [(95,565,1.5),(63,601,1.55),(315,398,1.3),(339,423,1.1),(163,722,1.3),(120,751,1.65),(85,773,1.4),(486,1080,1.5),(541,1095,1.65),(582,1111,1.25),(857,1103,1.55),(890,1111,1.4),(1201,1114,1.52),(1260,1104,1.30),(1660,1054,1.6),(1695,1034,1.45),(1750,1008,1.55),(1732,862,1.35),(1760,556,1.42),(1734,585,1.35),(1624,296,1.5),(1668,325,1.65),(1698,344,1.25),(459,254,1.3),(501,228,1.1),(1405,255,1.3),(1436,283,1.36),(1471,254,1.08)]:
  tree(x,y,k)
 for x,y in [(279,530),(334,756),(486,931),(554,1011),(680,1056),(826,990),(1009,1085),(1324,1027),(1476,938),(1666,821),(1630,633),(1728,428),(1488,386),(1120,258),(583,367)]:
  poly([(x-13,y),(x-7,y-8),(x+4,y-10),(x+13,y-2),(x+3,y+3)],'#9eb5bb');poly([(x-10,y-4),(x-6,y-8),(x+4,y-11),(x+10,y-5),(x,y-3)],'#eef9f0')
 for x,y in [(308,605),(550,902),(803,1017),(1440,947),(1587,831),(1616,595),(1387,386),(541,337)]:sign(x,y)
 (DIR/'yard.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">'+''.join(a)+'</svg>')
terrain()
def rack(n):
 m=Mesh();pad(m,3.8,2.9)
 for j in range(6):m.box(-1.48+j*.60,.05,.40,.55,2.48,.13,'#c19768')
 for x in [-1.52,1.52]:
  m.box(x,-.92,.52,.14,.14,1.24,'#607f8d')
 if n=='wood':
  m.box(-.28,-1.05,1.05,2.95,.54,.19,'#357d83');m.box(-.92,-1.05,.54,.18,.30,.53,blue)
  m.ball(-.30,-1.10,1.34,.39,.09,.4,'#9ab2b5');m.ball(-.30,-1.0,1.34,.13,.1,.13,iron)
 elif n=='coal':
  m.box(-.76,-1.04,1.15,1.6,.62,.35,blue);m.box(-.76,-1.05,1.51,2,.78,.39,'#548793');m.box(-.76,-1.06,1.89,2.17,.87,.12,'#bad4cf')
  m.box(-.76,-.64,1.19,.61,.11,.39,'#293e4e')
 else:
  # Tubes, sheet offcuts, steel I-beams and coiled cable beside the rack.
  m.box(0,-.80,.63,3.23,.32,.17,'#708e9c')
  for x in [-1.10,.52]:
   m.box(x,-.68,.80,.95,.39,.11,'#b4cbd0')
   m.box(x,-.67,.91,.10,.37,.44,'#617f91')
   m.box(x,-.67,1.35,.96,.39,.12,'#a0bfca')
  for x in [-1.16,-.52,.10]:
   m.cyl(x,-.89,.70,.25,.74,'#77919f',12)
   m.cyl(x,-.89,1.45,.19,.03,'#2f5267',12)
  for j in range(3):
   m.box(.93,-.54,.71+j*.11,.95,.83,.07,'#a1bdc6')
  m.cyl(1.12,-.95,1.06,.51,.38,'#8faeb6',15)
  for j in range(4):m.cyl(1.12,-.95,1.08+j*.087,.53,.052,'#667f8c',15)
  m.cyl(1.12,-.95,1.46,.36,.035,'#2f4d5d',15)
  m.box(-.4,-1.16,1.33,1.68,.16,.18,'#b7c9c6')
 m.svg(n,112,104)
for n in ['coal','wood','scrap']:rack(n)
# Non-interactive landmarks give the station scale and break long runs of blank snow.
m=Mesh()
for x in [-.83,.83]:
 for y in [-.78,.78]:
  m.box(x,y,0,.47,.47,.20,'#819aa3');m.box(x,y,.20,.24,.23,2.22,'#806953')
for z in [.62,1.55,2.3]:m.box(0,0,z,2.12,1.94,.15,'#917657')
m.cyl(0,0,2.41,1.32,1.60,'#c06c46',16)
for z in [2.55,3.18,3.8]:m.cyl(0,0,z,1.36,.115,'#517386',16)
m.cyl(0,0,4.00,1.47,.48,blue,16,r2=.14);m.cyl(0,0,4.11,1.40,.43,snow,16,r2=.10)
for x in [.1,.57]:m.box(x,1.27,.13,.06,.08,3.63,ink)
for z in [.25,.55,.85,1.15,1.45,1.75,2.05,2.35,2.65,2.95,3.25,3.55]:m.box(.335,1.29,z,.47,.08,.055,iron)
m.svg('water-tower',90,132)
m=Mesh();bench(m,0,0,0,1.9)
m.box(1.48,-.14,.1,.54,.40,.68,'#547780');m.box(1.48,-.14,.75,.62,.46,.09,blue)
m.svg('platform-bench',76,47)
m=Mesh()
for x in [-.73,.78]:
 for y in [-.45,.45]:m.ball(x,y,.14,.18,.11,.2,ink)
m.box(0,0,.3,2.3,1.1,.15,'#9f7452')
for x,y,w,d,h,c in [(-.47,.0,.9,.78,.53,'#cf754b'),(.53,-.12,.9,.58,.76,'#72888e'),(-.33,.03,.65,.52,.35,'#dba45d')]:
 z=.45 if w==.9 else .99;m.box(x,y,z,w,d,h,c);m.box(x-.17,y,z+h-.01,.08,d+.03,.04,'#f2ca92');m.box(x+.16,y,z+h-.01,.07,d+.03,.04,'#f2ca92')
m.box(1.05,-.36,.36,.09,.12,1.1,blue);m.box(1.05,.35,.36,.09,.12,1.1,blue);m.box(1.05,0,1.44,.13,.8,.12,blue)
m.svg('baggage',62,51)
m=Mesh();pad(m,4.2,2.87)
for x in [-1.71,1.7]:
 for y in [-1.16,1.16]:
  m.box(x,y,.38,.19,.19,.66,'#926c4e');m.box(x,y,1.04,.20,.2,.10,'#e1bd7a')
m.box(0,-1.14,.77,3.5,.15,.17,'#cf995d')
for j in range(4):m.box(-.35,-.29+(j%2)*.24,.37+j//2*.14,1.7,.24,.13,'#aa7d57')
m.box(.7,-.4,.37,.71,.63,.52,'#7b939f');m.box(.72,-.4,.90,.76,.68,.1,snow)
m.svg('worksite',145,87)

# Playable alpine forestry and shale quarry. Their silhouettes and cut / exhausted
# states are authored as small original vector sprites in the yard's faceted style.
def sprite(name,w,h,body):
 (DIR/(name+'.svg')).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{body}</svg>')
def pg(p,c):return f'<polygon points="{p}" fill="{c}"/>'
def pth(d,c,sw):return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"/>'
def tree(name,alt=False):
 # Four alternating, layered boughs rather than a single triangular icon.
 b='<ellipse cx="34" cy="82" rx="24" ry="6" fill="#587e8c" opacity=".22"/>'
 b+=pg('28,57 38,54 41,79 36,83 28,82 25,79','#805237')+pg('28,62 33,60 33,81 28,80','#c3844a')+pg('30,65 32,63 31,74 29,78','#e8ae69')
 b+=pg('25,79 29,77 35,81 42,78 47,81 39,86 27,86 23,84','#d3e9e7')
 for i,(cx,cy,r,h) in enumerate([(33,72,30,31),(32,58,25,28),(31,44,20,25),(33,30,15,22)]):
  if alt:cx+=(-2 if i%2 else 2);cy-=i*.5
  c=('#1c565e','#256b68','#368778','#47958a')[i]
  def pt(a,b):return f'{cx+a*r:.1f},{cy+b*h:.1f}'
  def poly(uv,color):return pg(' '.join(pt(x,y) for x,y in uv),color)
  b+=poly([(-.03,-1.2),(-.56,-.48),(-.46,-.48),(-1,-.02),(-.83,.06),(-.63,.01),(-.59,.12),(-.13,.23),(.1,.14),(.28,.2),(.69,.10),(.73,.02),(.96,.07),(1,-.04),(.53,-.51),(.59,-.50)],c)
  b+=poly([(-.02,-1.19),(-.05,-.05),(-.18,.20),(.10,.12),(.27,.17),(.66,.07),(.69,-.02),(.98,.02),(.53,-.51),(.59,-.50)],shade(c,.80))
  b+=poly([(-.03,-1.2),(-.60,-.46),(-.39,-.53),(-.78,-.20),(-.53,-.22),(-.45,-.27),(-.31,-.24),(-.03,-.42),(.15,-.31),(.29,-.35),(.54,-.17),(.68,-.14),(.43,-.52),(.51,-.50)],'#abd4cd' if i<2 else '#d4e8dc')
  b+=poly([(-.03,-1.20),(-.49,-.54),(-.29,-.61),(-.48,-.41),(-.25,-.47),(-.03,-.64),(.09,-.51),(.24,-.52),(.41,-.39)],'#e2f4e7' if i<3 else '#f4fcf1')
 b+=pg('32,3 28,12 32,10 35,13','#f2fff2')
 sprite(name,67,92,b)
tree('fir');tree('spruce',True)
b='<ellipse cx="19" cy="25" rx="16" ry="4.2" fill="#52788b" opacity=".2"/>'
b+=pg('9,8 25,6 28,18 34,22 31,24 25,23 22,26 12,25 8,24 4,25 3,22 8,18','#83593f')
b+=pg('9,8 16,9 15,22 10,23 6,24 11,19','#b27949')+pg('10,7 17,4 25,6 28,9 20,13 12,12 8,10','#f5c583')+pg('12,8 17,6 23,7 25,9 19,11 14,10','#b28153')+pg('14,8 18,7 22,8 19,10 15,9','#e4b178')
sprite('stump',38,29,b)
def rock(name,alt):
 b='<ellipse cx="30" cy="36" rx="25" ry="5.2" fill="#53768a" opacity=".24"/>'
 if alt:b+='<g transform="translate(60 0) scale(-1 1)">'
 b+=pg('4,28 9,16 18,10 24,3 36,3 47,10 54,18 58,28 52,34 38,38 20,36 9,35','#344c62')
 b+=pg('4,28 9,16 18,10 26,14 20,24 9,30','#607e90')+pg('9,30 20,24 27,28 21,36 9,35','#3c5a72')+pg('18,10 24,3 36,3 41,9 26,14','#a8c2c5')
 b+=pg('26,14 41,9 47,10 51,16 42,22 27,28 20,24','#49667c')+pg('47,10 54,18 58,28 52,34 48,25 42,22 50,16','#2a4055')+pg('27,28 42,22 48,25 44,32 38,38 21,36','#293f53')
 b+=pg('17,10 24,3 35,2 41,6 39,8 34,7 34,9 26,9 23,12','#e2f3ee')+pg('8,17 16,12 20,13 17,15 12,16 9,19','#bcdbdd')
 b+=pth('M 35 11 l -4 6 1 3 -9 7 1 4','#233c52',1.4)+pth('M 32 18 l 6 0 2 -2','#728da0',1)
 b+=pg('34,22 40,18 44,18 45,21 41,25 36,25','#1c3043')+pg('34,22 40,18 44,18 42,20 38,21','#91a5b9')+pg('13,28 16,24 20,23 21,26 18,29','#223b4e')
 if alt:b+='</g>'
 sprite(name,60,42,b)
rock('shale',False);rock('slate',True)
b='<ellipse cx="21" cy="17" rx="18" ry="4" fill="#7b9ea9" opacity=".23"/>'
for x,y,w in [(5,16,4),(13,12,7),(22,16,5),(28,12,7),(36,17,3)]:
 b+=pg(f'{x-w},{y} {x-w*.5},{y-w*.65} {x+w*.35},{y-w*.9} {x+w},{y} {x+w*.2},{y+w*.28}', '#415c6f')+pg(f'{x-w},{y} {x-w*.5},{y-w*.65} {x+w*.35},{y-w*.9} {x},{y-w*.18}', '#8aa8b2')
sprite('shale-chips',42,21,b)
