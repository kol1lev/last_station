"""Generate train construction stages from the authored finished locomotive.
No third-party artwork. Reuses exact original undercarriage and boiler geometry.
Run: python scripts/render-train-stages.py
"""
from pathlib import Path
from xml.etree import ElementTree as ET
from copy import deepcopy
DIR=Path(__file__).resolve().parents[1]/'public'/'art'
NS='http://www.w3.org/2000/svg'
ET.register_namespace('',NS)
source=ET.parse(DIR/'train.svg').getroot()
shapes=list(source[0])
def make(stage):
    r=ET.Element(f'{{{NS}}}svg',dict(source.attrib))
    g=ET.SubElement(r,f'{{{NS}}}g',dict(source[0].attrib))
    def add(*indices):
        for i in indices:g.append(deepcopy(shapes[i]))
    def art(text):
        for child in ET.fromstring(f'<g xmlns="{NS}">{text}</g>'):g.append(child)
    if stage==0:
        # Bare sleepers and work materials; no locomotive or existing hull.
        add(0)
        art('''
        <path d="M14 88 34 76 199 72 212 81 201 101 34 105Z" fill="#a7bbb8"/>
        <g stroke="#977b5d" stroke-width="4.5"><path d="M27 81l10 19m13-20 10 18m13-19 10 18m13-19 10 18m13-19 10 18m13-19 10 18m13-19 10 18m13-19 10 18"/></g>
        <path d="M22 84 202 78M31 98 211 90" stroke="#43606c" stroke-width="4" fill="none"/>
        <path d="M22 83 202 77M31 97 211 89" stroke="#d6e4e2" stroke-width="1.4" fill="none"/>
        <!-- Timber and metal stacked at the start of the worksite. -->
        <g stroke="#806345" stroke-width="1.2"><path d="M19 68 47 62 58 67 31 74Z" fill="#e3bd84"/><path d="M19 68v6l12 6 27-8v-5l-27 7z" fill="#b08855"/><path d="M22 62 50 56 61 61 33 67Z" fill="#efd0a0"/><path d="M22 62v6l11 5 28-7v-5l-28 6z" fill="#bb965f"/></g>
        <g stroke="#4f6771" stroke-width="1.1"><path d="M164 65 192 57 204 63 176 70 164 67Z" fill="#a6b8bf"/><path d="M165 60 193 52 204 58 176 65 165 63Z" fill="#d5e5e4"/><path d="M165 55 193 48 204 54 176 61 165 58Z" fill="#9fb3bc"/></g>
        <path d="M90 70 101 67 111 70 100 74Z" fill="#9b7754"/><path d="M90 70v9l10 5v-10Z" fill="#735d49"/><path d="M100 74l11-4v9l-11 5Z" fill="#b29164"/>
        ''')
    else:
        add(*range(15))
        if stage==1:
            # Bare running gear, bolsters and beam brackets without any boiler.
            art('<path d="M33 76 70 72 79 76 42 81Z" fill="#a1b7b7"/><path d="M86 75 98 73 104 76 92 80Z" fill="#819da1"/><path d="M152 72 170 70 177 73 160 78Z" fill="#819da1"/><path d="M55 78 150 74" stroke="#d4e4df" stroke-width="1.4"/>')
        elif stage==2:
            # Open boiler support frame: see through the hoops; not a whole boiler.
            art('''
            <g stroke="#486572" stroke-width="3.6" fill="none">
              <ellipse cx="102" cy="64" rx="10" ry="20"/>
              <ellipse cx="128" cy="62" rx="10" ry="20"/>
              <ellipse cx="154" cy="61" rx="10" ry="20"/>
              <ellipse cx="177" cy="59" rx="11" ry="20"/>
              <path d="M102 44 177 39 M92 63 166 58 M102 84 177 79 M111 64 188 59"/>
            </g>
            <g stroke="#b2c9c8" stroke-width="1.5" fill="none"><path d="M102 45 177 40 M93 63 166 59 M103 82 177 77"/><path d="M95 53q-4 12 1 21m25-23q-4 12 1 21m25-23q-4 12 1 21m22-23q-4 12 1 21"/></g>
            <path d="M57 79 76 77 80 79 60 83Z" fill="#78979f"/>
            ''')
        elif stage==3:
            # Cab is visibly open, with doorway framing and temporary roof beams.
            add(15,16)
            art('''
            <path d="M50 83 50 43 85 39 96 46 96 79" fill="none" stroke="#304c59" stroke-width="4.5"/>
            <path d="M55 83V46l27-3 1 40" fill="none" stroke="#819da1" stroke-width="2.3"/>
            <path d="M52 45 88 41M50 66 84 62M83 42l13 5" fill="none" stroke="#678b91" stroke-width="2.7"/>
            <path d="M52 67 81 64 83 81 53 83Z" fill="#446572"/>
            <path d="M55 69 80 67" stroke="#ef804c" stroke-width="1.6"/>
            ''')
            add(*range(29,36),41,45,46)
        else:
            # Finished cab/body cladding, but unlit windows, empty tender and
            # no final chimney, lamp, fittings, snow trim or boiler finishing.
            add(15,16,19,20,21,25,26,28)
            art('<path d="M58 45l17-2v13l-17 2z" fill="#819da1"/><path d="M67 45v12" stroke="#304c59" stroke-width="1.5"/>')
            add(29,30,32,33,34,35,41,45,46,48)
            art('<path d="M144 42 161 41 162 45 145 46Z" fill="#7b9299" stroke="#354f5a" stroke-width="1.4"/><path d="M172 47l11-1 2 3-12 2z" fill="#7b9299" stroke="#354f5a" stroke-width="1.2"/>')
    ET.ElementTree(r).write(DIR/f'train-stage-{stage}.svg',encoding='unicode',xml_declaration=False)
if __name__=='__main__':
    for s in range(5):make(s)
