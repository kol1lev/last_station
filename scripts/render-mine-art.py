"""Original faceted silver ore and entrance to the winter mine (only these four SVGs)."""
from pathlib import Path
DIR=Path(__file__).resolve().parents[1]/'public'/'art'
def svg(name,w,h,body):
    (DIR/(name+'.svg')).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{body}</svg>')
def pg(p,c):return f'<polygon points="{p}" fill="{c}"/>'
def ore(name,rich):
    b='<ellipse cx="30" cy="36" rx="25" ry="5" fill="#53768a" opacity=".23"/>'
    if rich:b+='<g transform="translate(60 0) scale(-1 1)">'
    b+=pg('3,29 8,19 16,11 23,4 36,3 45,10 53,15 58,28 50,35 35,38 17,36 8,34','#647785')
    b+=pg('3,29 8,19 16,11 25,15 19,25 9,32','#9aadb4')+pg('16,11 23,4 36,3 43,10 25,15','#dce5e5')
    b+=pg('25,15 43,10 53,15 42,23 27,29 19,25','#b0bdc3')+pg('53,15 58,28 50,35 42,23','#718590')
    b+=pg('9,32 19,25 27,29 35,38 17,36','#7d8b93')+pg('27,29 42,23 50,35 35,38','#576f7c')
    # Wide metallic veins: bright silver against neutral grey host stone.
    b+=pg('10,22 17,16 24,17 22,21 14,25 13,28 7,29','#e0e7e8')+pg('17,16 24,17 22,21 14,22','#f6fbf8')
    b+=pg('33,9 40,10 47,13 41,16 35,16 30,20 27,18','#758e9c')+pg('33,9 40,10 47,13 41,15 37,14 32,15','#e6eded')
    b+=pg('30,25 37,22 44,26 42,29 34,33 28,31','#d6dfe1')+pg('30,25 37,22 44,26 37,27 32,29','#f7faf8')+pg('34,33 42,29 44,26 45,31 39,34','#8298a1')
    if rich:
        b+=pg('18,6 23,1 30,3 32,8 26,13 19,11','#b9c8cf')+pg('18,6 23,1 30,3 27,7 22,9','#f7fcfb')
        b+=pg('46,19 52,19 55,23 54,29 49,30 44,26','#cfdbdc')+pg('46,19 52,19 54,23 49,24','#fff')
        b+='</g>'
    svg(name,60,42,b)
ore('ore',False);ore('ore-rich',True)
b='<ellipse cx="21" cy="17" rx="18" ry="4" fill="#7b9ea9" opacity=".23"/>'
for x,y,w in [(5,16,4),(13,12,7),(22,16,5),(28,12,7),(36,17,3)]:
    b+=pg(f'{x-w},{y} {x-w*.5},{y-w*.65} {x+w*.35},{y-w*.9} {x+w},{y} {x+w*.2},{y+w*.28}', '#768b96')+pg(f'{x-w},{y} {x-w*.5},{y-w*.65} {x+w*.35},{y-w*.9} {x},{y-w*.18}', '#d1dedf')
svg('ore-chips',42,21,b)
# Snow-capped faceted rock roof and dark portal, timber frame with metal braces.
svg('mine',150,120,'''
<ellipse cx="74" cy="106" rx="68" ry="12" fill="#587785" opacity=".25"/>
<g stroke-linejoin="round">
<path d="M7 93 12 62 22 40 42 30 49 12 71 4 94 13 105 28 128 37 142 61 145 94 129 107 34 111Z" fill="#788e9b"/>
<path d="m7 93 5-31 10-22 20-10 13 17-17 30-4 34Z" fill="#b6c5ca"/>
<path d="M22 40 42 30 49 12 71 4 87 18 74 36 55 47Z" fill="#e0e8e7"/>
<path d="M71 4 94 13 105 28 128 37 119 52 99 47 74 36 87 18Z" fill="#acbdc4"/>
<path d="m128 37 14 24 3 33-16 13-12-29 2-26Z" fill="#607b89"/>
<path d="M49 12 71 4 94 13 97 18 84 17 79 24 68 17 59 23 45 23Z" fill="#f0faf4"/>
<path d="M13 62 23 42 42 30 46 38 26 47 23 61 17 63Z" fill="#eaf5ee"/>
<path d="m18 82 16-17 7 1-2 6-20 18Z" fill="#dfe9e8"/><path d="m118 53 9-5 9 8-4 8-12-4Z" fill="#c7d5d7"/>
<path d="M42 98V66l11-24 23-8 23 12 11 24v34Z" fill="#334d5c"/>
<path d="M50 100V68l8-18 18-7 19 10 7 19v31Z" fill="#142c37"/>
<path d="M56 95V71l5-14 11-5 16 7 5 16v24Z" fill="#203845"/>
<path d="M37 99V64l7-16 10-11 23-8 24 12 13 25v37" stroke="#634c41" stroke-width="10" fill="none" stroke-linecap="square"/>
<path d="M36 99V64l7-16 10-11 23-8 24 12 13 25v37" stroke="#bb986c" stroke-width="6" fill="none" stroke-linecap="square"/>
<path d="M42 65 111 71M41 65V98m70-27v32" stroke="#4e6972" stroke-width="4" fill="none"/>
<path d="m45 53 11-12 20-7 22 11" stroke="#e2c290" stroke-width="2.3" fill="none"/>
<path d="M51 68 63 56M104 72 94 58" stroke="#8f7150" stroke-width="4" fill="none"/>
<circle cx="43" cy="65" r="2" fill="#d4e2de"/><circle cx="111" cy="71" r="2" fill="#d4e2de"/>
<path d="m76 45 7 3-1 13-7 3-6-4 1-13Z" fill="#48656c"/><path d="m73 50 7 2-1 8-6-1Z" fill="#ffe2a1"/>
<!-- small narrow track leading from the entrance -->
<path d="m67 79 19 2 13 31-38 0Z" fill="#9d8d79"/>
<g stroke="#846e5a" stroke-width="3"><path d="m66 85 23 1m-25 7 28 1m-30 7 32 1m-34 8 37 1"/></g>
<g stroke="#c0d2d6" stroke-width="2.6"><path d="M71 79 69 114M81 80 91 114"/></g><g stroke="#476370" stroke-width="1.2"><path d="M72 79 70 114M82 80 92 114"/></g>
</g>''')
