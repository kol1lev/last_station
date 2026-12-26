"""Authored 2.5D perimeter pieces and direction variants.
Uses the existing station mesh palette, lighting and projection.
Run: python scripts/render-defense-art.py
"""
from pathlib import Path
import math, ast
source=Path(__file__).with_name('render-art.py')
tree=ast.parse(source.read_text())
wanted={'pts','shade','iso','Mesh'}
for n in tree.body:
    if isinstance(n,(ast.Import,ast.ImportFrom)) or isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id in {'DIR','gold','amber','teak','rust','blue','dark','ink','snow','pine','glaze','iron'} for t in n.targets) or isinstance(n,(ast.FunctionDef,ast.ClassDef)) and n.name in wanted:
        exec(compile(ast.Module(body=[n],type_ignores=[]),str(source),'exec'))

class Turned(Mesh):
    def __init__(self,angle=0):
        super().__init__()
        self.c,self.s=cos(angle),sin(angle)
    def turn(self,p):
        x,y,z=p
        return (x*self.c+y*self.s,y*self.c-x*self.s,z)
    def face(self,p,col,light=1):
        q=[self.turn(v) for v in p]
        super().face(q,col,light)
    def facing(self,x,y,z=0):
        u,v,w=self.turn((x,y,z))
        return .51*u+.62*v+.47*w
    def box(self,x,y,z,w,d,h,c):
        l,r=x-w/2,x+w/2;a,b=y-d/2,y+d/2;u=z+h
        for nx,ny,p in [(1,0,[(r,a,z),(r,b,z),(r,b,u),(r,a,u)]),(-1,0,[(l,a,z),(l,b,z),(l,b,u),(l,a,u)]),(0,1,[(l,b,z),(r,b,z),(r,b,u),(l,b,u)]),(0,-1,[(l,a,z),(r,a,z),(r,a,u),(l,a,u)])]:
            if self.facing(nx,ny)>0:self.face(p,c,.78+.15*self.turn((nx,ny,0))[1])
        self.face([(l,a,u),(r,a,u),(r,b,u),(l,b,u)],c,1.09)
    def cyl(self,x,y,z,r,h,c,n=12,top=None,r2=None):
        r2=r if r2 is None else r2
        a=[2*pi*(i+.5)/n for i in range(n)]
        p=[(x+r*cos(t),y+r*sin(t),z)for t in a]
        q=[(x+r2*cos(t),y+r2*sin(t),z+h)for t in a]
        for i in range(n):
            j=(i+1)%n;t=a[i]+pi/n;nx,ny=cos(t),sin(t)
            if self.facing(nx,ny)>-.06:
                X,Y,_=self.turn((nx,ny,0))
                self.face([p[i],p[j],q[j],q[i]],c,.80+.17*Y-.09*X)
        self.face(q,top or c,1.09)
    def ball(self,x,y,z,rx,ry,rz,c,n=12,nn=7):
        def v(i,j):
            a=2*pi*i/n;t=-pi/2+pi*j/nn
            return x+rx*cos(t)*cos(a),y+ry*cos(t)*sin(a),z+rz*sin(t)
        for j in range(nn):
            for i in range(n):
                a=2*pi*(i+.5)/n;t=-pi/2+pi*(j+.5)/nn
                X,Y,Z=self.turn((cos(t)*cos(a),cos(t)*sin(a),sin(t)))
                if X*.51+Y*.62+Z*.47<0:continue
                self.face([v(i,j),v(i+1,j),v(i+1,j+1),v(i,j+1)],c,.81+Y*.11-X*.13+Z*.18)
    def crystal(self,x,y,z,r,h,c):
        self.cyl(x,y,z,r,h*.35,c,5,r2=r*.85)
        self.cyl(x,y,z+h*.35,r*.85,h*.65,c,5,r2=0)
    def save(self,name,w,h):
        # Depth sort independent meshes from rear to front.
        self.faces.sort(key=lambda f:f[0])
        self.svg(name,w,h)

def person(name,coat,cap,scarf,angle,suffix):
    m=Turned(angle)
    for x in [-.22,.22]:
        m.ball(x,.09,.22,.21,.30,.19,'#304e60');m.cyl(x,0,.3,.155,.47,blue,8)
    m.ball(0,-.03,1.02,.47,.35,.55,coat);m.cyl(0,0,.66,.41,.16,shade(coat,.74),10,r2=.43)
    m.ball(0,-.35,1.10,.31,.17,.38,'#955e40')
    for x in [-.49,.49]:
        m.ball(x,.03,1.10,.17,.2,.31,coat);m.ball(x,.13,.83,.16,.18,.17,'#533f36')
    m.cyl(0,0,1.42,.36,.13,scarf,12)
    if m.facing(0,1)>0:m.box(.14,.33,1.19,.12,.06,.29,scarf)
    m.ball(0,0,1.78,.42,.39,.39,'#ebb18a')
    if m.facing(0,1)>0:
        m.ball(.06,.369,1.75,.11,.10,.085,'#d69372')
        for x in [-.14,.19]:m.ball(x,.34,1.81,.037,.033,.047,'#313e46')
    m.ball(0,0,2.01,.46,.405,.31,cap);m.cyl(0,0,1.93,.458,.115,shade(cap,.82),14)
    if name=='keeper':
        if m.facing(0,1)>0:m.box(.02,.37,1.95,.43,.16,.10,ink);m.ball(.02,.382,2.07,.10,.04,.10,'#ffd66b')
    elif name=='mechanic':
        # Steel-grey insulated coveralls, broad yellow hard hat and tool belt.
        m.cyl(0,0,1.94,.53,.07,'#e9b945',14)
        m.ball(0,0,2.12,.45,.39,.22,'#d9a72d')
        m.box(0,.11,2.26,.13,.49,.07,'#f7d66a')
        for x in [-.32,.32]:m.box(x,.25,.76,.21,.15,.24,'#8d5d3b')
        if m.facing(0,1)>0:
            m.box(0,.34,.88,.49,.08,.34,'#547d87')
            m.box(0,.40,1.10,.34,.04,.055,'#d4b869')
        # Open-ended spanner held low at the side.
        m.box(.61,.15,.72,.12,.12,.40,'#798f9b')
        m.box(.61,.14,1.09,.32,.12,.105,'#8ba8b4')
        for vx in [-.105,.105]:
            m.box(.61+vx,.14,1.19,.095,.12,.16,'#bfd3d8')
    elif name=='freight':
        # Warm ochre freight overalls, padded work cap, heavy canvas straps.
        m.box(0,-.39,.84,.60,.27,.59,'#8d6944')
        if m.facing(0,1)<.30:
            m.box(0,-.54,.86,.52,.15,.48,'#b5905b')
            m.box(0,-.62,1.23,.56,.08,.16,'#dfb67a')
            m.box(0,-.68,1.12,.12,.06,.17,'#6f6250')
            for x in [-.20,.20]:m.box(x,-.62,.90,.06,.055,.36,'#775c41')
        if m.facing(0,1)>0:
            for x in [-.27,.27]:
                m.box(x,.29,.88,.095,.09,.48,'#79593f')
                m.box(x,.35,1.15,.105,.055,.09,'#e2bc75')
            m.box(0,.36,.92,.55,.065,.09,'#79593f')
            m.box(0,.41,.92,.11,.04,.095,'#d5b779')
        m.cyl(0,0,1.94,.48,.075,'#566e76',14)
        m.ball(0,0,2.08,.40,.38,.18,'#667e82')
        if m.facing(0,1)>0:m.box(.02,.35,1.96,.41,.15,.08,'#405b67')
    elif name=='archer':
        # Wool-green winter coat, russet hood, leather quiver and a curved bow.
        if m.facing(0,1)<.30:
            m.box(-.27,-.43,.93,.25,.23,.68,'#836043')
            for aq in [-.35,-.23,-.12]:
                m.box(aq,-.44,1.45,.035,.045,.43,'#956a46')
                m.box(aq,-.44,1.83,.102,.055,.12,'#d5ded3')
        if m.facing(0,1)>0:
            m.box(0,.33,.79,.68,.10,.13,'#99744e')
            m.box(0,.39,.79,.17,.035,.15,'#d3b36b')
            m.face([(-.36,.34,1.39),(-.24,.34,1.43),(.35,.34,.84),(.23,.34,.80)],'#866347')
        # Curved wooden stave and taut pale string, held alongside the mitten.
        outer=[(.57,.48),(.78,.65),(.91,.88),(.96,1.1),(.91,1.31),(.78,1.54),(.57,1.70)]
        inner=[(.60,.53),(.73,.69),(.85,.89),(.88,1.10),(.85,1.31),(.73,1.50),(.60,1.65)]
        m.face([(x,.36,z)for x,z in outer]+[(x,.36,z)for x,z in reversed(inner)],'#644a37')
        m.face([(x,.37,z)for x,z in outer[1:-1]]+[(x-.025,.37,z)for x,z in reversed(outer[1:-1])],'#d4ab68')
        m.face([(.565,.37,.48),(.585,.37,.48),(.585,.37,1.70),(.565,.37,1.70)],'#e6e7d5')
        m.ball(.87,.36,1.10,.085,.080,.10,'#856847')
    elif name=='guard':
        if m.facing(0,1)>0:
            m.box(0,.33,.94,.58,.14,.38,'#577d88')
            m.box(0,.42,.97,.12,.05,.36,'#c6b177')
            m.box(0,.42,1.10,.34,.05,.09,'#c6b177')
        for x in [-.49,.49]:m.ball(x,.03,1.29,.23,.22,.17,'#7898a4')
        m.cyl(0,0,2.24,.20,.12,'#adcac8',8,r2=.08)
        # Insulated guard carries a broad riveted shield and a short blade.
        m.box(-.56,.18,.62,.37,.13,.62,'#285568')
        m.box(-.56,.27,.69,.28,.05,.48,'#92bbc0')
        m.box(-.56,.30,.83,.075,.055,.23,'#ddbb73')
        m.box(.58,.16,.81,.24,.13,.10,'#c3974f')
        m.box(.58,.17,.87,.11,.105,.58,'#c7e6e3')
        m.cyl(.58,.17,1.45,.07,.13,'#c7e6e3',4,r2=0)
    else:m.ball(0,-.025,2.31,.115,.115,.105,scarf)
    # Match the southern actors exactly in dimensions and foot anchor.
    m.svg(name+suffix,52,66)
def beast(angle,suffix):
    m=Turned(angle)
    for x in [-.37,.37]:
        m.ball(x,.13,.25,.37,.43,.24,'#326878',8,5)
        m.ball(x,0,.57,.24,.26,.44,'#558f9e',8,5)
    m.ball(0,0,1.0,.72,.53,.67,'#699fae',8,5)
    m.ball(0,.22,1.0,.46,.36,.42,'#b1dbe0',8,4)
    for x in [-.81,.81]:
        m.ball(x,.02,.96,.30,.35,.61,'#508b9c',8,5)
        m.ball(x,.17,.53,.34,.40,.32,'#83bdc8',8,5)
        m.crystal(x,-.10,1.27,.25,.63,'#9ed8dc')
    m.ball(0,.10,1.63,.50,.42,.40,'#4b798f',8,5)
    m.crystal(-.27,-.13,1.88,.27,.49,'#b0e2e7')
    m.crystal(.28,-.12,1.88,.28,.57,'#91cfdc')
    m.crystal(0,-.25,1.91,.29,.68,'#d0eef0')
    for x in [-.18,.18]:
        m.ball(x,.455,1.66,.09,.075,.055,'#ffd47b',8,4)
    m.box(0,.485,1.48,.22,.07,.055,'#213f4b')
    m.crystal(0,-.42,1.2,.26,.82,'#a2d8dc')
    m.save('beast'+suffix,72,68)

class ScreenFence(Turned):
    """An upright fence segment with precisely 100 px along its world axis."""
    def __init__(self,vertical):
        super().__init__(-pi/2 if vertical else 0)
        self.vertical=vertical
    def face(self,p,col,light=1):
        p=list(p)
        def project(v):
            x,y,z=v
            return (1.65*y,x+.12*y-.96*z) if self.vertical else (x+.42*y,.30*y-.96*z)
        # Sort by distance into the screen, but preserve the vertical posts.
        depth=sum((x+.12*y if self.vertical else .30*y)+z*.47 for x,y,z in p)/len(p)
        self.faces.append((depth,[project(v) for v in p],shade(col,light)))
    def save(self,name,w,h):
        self.faces.sort(key=lambda f:f[0])
        x,y=26,82 if self.vertical else 0
        if not self.vertical: x,y=56,37
        sc=100/5.5
        svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><g transform="translate({x} {y}) scale({sc})">'+self.content()+'</g></svg>'
        (DIR/(name+'.svg')).write_text(svg)
def fort(name,vertical=False,gate=False,straight=False):
    # Horizontal is a long segment with gently rising perspective; vertical
    # is the perpendicular segment with correctly offset timber depth.
    m=ScreenFence(vertical) if straight else Turned(pi/2 if vertical else 0)
    m.box(0,0,0,5.5,.62,.14,'#718c96')
    for x in [-2.42,2.42]:
        m.box(x,0,.13,.38,.60,1.52,'#496b70')
        m.box(x,0,1.64,.56,.71,.09,'#effaf4')
    for x in [i*.48 for i in range(-4,5)]:
        if gate and abs(x)<.9:continue
        m.box(x,0,.15,.39,.38,1.10,'#b99262')
        m.box(x,0,1.25,.39,.39,.07,'#ebf5ed')
    for z in [.42,.99]:
        if gate:
            for x in [-1.60,1.60]:m.box(x,.10,z,1.83,.18,.15,'#7b604c')
        else:m.box(0,.10,z,4.68,.18,.15,'#7b604c')
    if gate:
        for x in [-1.03,1.03]:
            m.box(x,0,.12,.30,.52,1.55,'#375c65')
            m.box(x,0,1.64,.44,.64,.10,'#f0f9f1')
        m.box(0,0,1.47,2.45,.31,.30,'#4d6979')
        m.box(0,0,1.77,2.55,.44,.09,'#c6e5e6')
        for x in [-.69,.69]:m.box(x,.05,.20,.10,.17,1.23,'#648894')
        for z in [.45,.81,1.17]:m.box(0,.08,z,1.91,.11,.11,'#58798a')
        m.box(0,.16,.67,.31,.10,.23,'#dbb75e')
    m.save(name,52 if vertical and straight else 112,140 if vertical and straight else 44 if straight else 66)
def tower():
    m=Turned()
    m.box(0,0,0,2.42,2.35,.22,'#7d949b');m.box(0,0,.22,2.2,2.1,.11,'#e4f5ef')
    for x in [-.79,.79]:
        for y in [-.70,.70]:
            m.box(x,y,.33,.24,.25,2.47,'#846953')
    m.box(0,0,2.6,2.08,1.96,.32,'#526d74')
    m.box(0,0,2.92,2.13,2.05,.10,'#e7f6ef')
    for x in [-.88,.88]:
        m.box(x,0,3,.18,1.95,.41,'#a57b54')
        m.box(x,0,3.41,.22,1.99,.085,'#e7f5ec')
    m.box(0,.88,3,1.76,.14,.39,'#a57b54');m.box(0,.88,3.39,1.76,.22,.09,'#f0f6ee')
    m.cyl(0,0,3.04,.37,.62,'#465f67',10);m.cyl(0,0,3.66,.43,.12,'#7296a1',10)
    m.ball(0,0,3.96,.35,.35,.32,'#ffc86b',8,5)
    m.cyl(0,0,4.19,.43,.15,'#63848c',10,r2=.05)
    m.save('tower-local',84,116)

if __name__=='__main__':
    for name,coat,cap,scarf in [
        ('keeper','#ed7133','#274e65','#ffe095'),
        ('guest','#758fb3','#8e607a','#ffe1a7'),
        ('helper','#429991','#d48a43','#ffce84'),
        ('guard','#476576','#2b5668','#e9ac55'),
        ('mechanic','#688c99','#e0ae39','#f3cd76'),
        ('archer','#587c65','#925d4a','#d6ac6a'),
        ('freight','#bc8845','#667a7e','#ead2a1')]:
        for angle,suf in [(pi,'-north'),(pi/2,'-east')]+([(0,'')] if name in ('guard','mechanic','archer','freight') else []):
            person(name,coat,cap,scarf,angle,suf)
    for angle,suf in [(0,''),(pi,'-north'),(pi/2,'-east')]:beast(angle,suf)
    for n in ['wall','gate']:
        fort(n+'-x',False,n=='gate');fort(n+'-y',True,n=='gate')
        fort(n+'-flat',False,n=='gate',True);fort(n+'-side',True,n=='gate',True)
    tower()
