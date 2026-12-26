"""Original archer, raised watchtower, and span-sized upright fence tiles."""
from pathlib import Path
import runpy,math
env=runpy.run_path(str(Path(__file__).with_name('render-defense-art.py')))
Turned,ScreenFence,DIR=env['Turned'],env['ScreenFence'],env['DIR']
person=env['person']
from xml.etree import ElementTree as E
def tower(base=False):
    m=Turned()
    m.box(0,0,0,2.60,2.30,.23,'#7c9297')
    m.box(0,0,.23,2.38,2.12,.12,'#dceee8')
    for x in [-.88,.88]:
        for y in [-.77,.77]:
            m.box(x,y,.35,.42,.41,.23,'#829da0')
            m.box(x,y,.58,.23,.23,.43 if base else 2.61,'#85664d')
    if base:
        m.box(-.38,.28,.39,1.38,.25,.16,'#b48b55')
        m.box(-.32,.55,.39,1.38,.24,.16,'#ca9d62')
        m.box(-.35,.35,.57,1.33,.21,.14,'#b48b55')
        m.box(.69,-.30,.4,.46,.50,.46,'#77939c')
        m.box(.69,-.30,.86,.49,.53,.06,'#b9cdca')
    else:
        # Four braced upright posts, snow-topped open platform, parapet.
        for z in [1.15,2.62]:
            m.box(0,.79,z,1.95,.18,.15,'#88684c')
            m.box(0,-.79,z,1.95,.18,.15,'#88684c')
        for x in [-.88,.88]:
            m.box(x,0,1.15,.18,1.75,.15,'#795d49')
            m.box(x,0,2.62,.18,1.75,.15,'#795d49')
        for x in [-.96,-.77]:
            m.box(x,.95,.46,.11,.11,2.78,'#b18a58')
        for z in [ .80,1.16,1.52,1.88,2.24,2.60,2.96]:
            m.box(-.86,.95,z,.31,.13,.07,'#cfad76')
        m.box(0,0,2.96,2.50,2.25,.26,'#5d7780')
        m.box(0,0,3.22,2.39,2.12,.10,'#e9f6ed')
        m.box(0,0,3.33,2.06,1.80,.07,'#cdb18a')
        # side and rear parapets, front crenellations leave the archer visible.
        for x in [-1.10,1.10]:
            m.box(x,0,3.32,.18,2.15,.58,'#957653')
            m.box(x,0,3.90,.28,2.19,.09,'#e8f3ec')
        m.box(0,-1.01,3.35,2.12,.18,.55,'#9a7852')
        m.box(0,-1.01,3.90,2.12,.28,.09,'#e9f5ed')
        for x in [-.76,.76]:
            m.box(x,.99,3.36,.54,.18,.37,'#96744f')
            m.box(x,.99,3.73,.59,.25,.085,'#eef8ef')
        # Flag makes an occupied lookout visually legible.
        m.box(1.02,-.95,3.90,.10,.10,.55,'#465e66')
        m.face([(1.02,-.94,4.43),(.27,-.94,4.36),(.47,-.94,4.10),(1.02,-.94,4.14)],'#699380')
        m.face([(1.02,-.93,4.43),(.76,-.93,4.40),(.76,-.93,4.13),(1.02,-.93,4.14)],'#d7bf88')
    old=E.parse(DIR/'water-tower.svg').getroot()
    tr=old[1].attrib['transform'];shadow='<ellipse '+' '.join(f'{k}="{v}"'for k,v in old[0].attrib.items())+'/>'
    name='archer-tower-base' if base else 'archerTower'
    (DIR/(name+'.svg')).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="90" height="132" viewBox="0 0 90 132">{shadow}<g transform="{tr}">'+m.content()+'</g></svg>')
class SizedFence(ScreenFence):
    def __init__(self,vertical,span):
        super().__init__(vertical);self.span=span
    def write(self,name):
        self.faces.sort(key=lambda f:f[0])
        w,h=(52,self.span+40)if self.vertical else(self.span+12,44)
        cx,cy=(26,self.span/2+32)if self.vertical else(w/2,37)
        f=f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><g transform="translate({cx} {cy}) scale({100/5.5})">'+self.content()+'</g></svg>'
        (DIR/(name+'.svg')).write_text(f)
def fence(span,vertical,gate):
    m=SizedFence(vertical,span)
    # Pixel dimensions of posts, stone and rails never depend on segment length.
    length=span*5.5/100
    m.box(0,0,0,length,.62,.14,'#718c96')
    pole=length/2-.28
    supports=[-pole,pole] if gate else [-pole+(2*pole)*j/max(1,math.ceil(span/72)) for j in range(max(1,math.ceil(span/72))+1)]
    for x in supports:
        m.box(x,0,.13,.38,.60,1.52,'#496b70')
        m.box(x,0,1.64,.56,.71,.09,'#effaf4')
    avail=max(.25,length-.78); count=max(2,round(avail/.48))
    pitch=avail/count
    gatehalf=min(1.03,length*.27)
    for i in range(count):
        x=(i-(count-1)/2)*pitch
        if gate and abs(x)<gatehalf-.13:continue
        m.box(x,0,.15,pitch*.84,.38,1.10,'#b99262')
        m.box(x,0,1.25,pitch*.84,.39,.07,'#ebf5ed')
    for z in [.42,.99]:
        if gate:
            half=(length*.5-gatehalf-.08); 
            if half>0:
                for x in [-(gatehalf+half*.5),gatehalf+half*.5]:m.box(x,.10,z,half,.18,.15,'#7b604c')
        else:m.box(0,.10,z,max(.8,length-.54),.18,.15,'#7b604c')
    if gate:
        for x in [-gatehalf,gatehalf]:
            m.box(x,0,.12,.30,.52,1.55,'#375c65')
            m.box(x,0,1.64,.44,.64,.10,'#f0f9f1')
        m.box(0,0,1.47,2*gatehalf+.4,.31,.30,'#4d6979')
        m.box(0,0,1.77,2*gatehalf+.50,.44,.09,'#c6e5e6')
        for x in [-gatehalf*.67,gatehalf*.67]:m.box(x,.05,.20,.10,.17,1.23,'#648894')
        for z in [.45,.81,1.17]:m.box(0,.08,z,2*gatehalf-.15,.11,.11,'#58798a')
        m.box(0,.16,.67,.31,.10,.23,'#dbb75e')
    m.write(f'{"gate" if gate else "wall"}-{"side" if vertical else "flat"}-{span}')
if __name__=='__main__':
    for angle,suf in [(0,''),(math.pi,'-north'),(math.pi/2,'-east')]:person('archer','#587c65','#925d4a','#d6ac6a',angle,suf)
    tower();tower(True)
    for span in [48,44,85,140,170]:fence(span,False,False)
    for span in [105,49,210]:fence(span,True,False)
    fence(80,False,True);fence(76,True,True)
