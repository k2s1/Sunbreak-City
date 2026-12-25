import { Shape } from './geometry.js'

const coral=0xff5946, teal=0x12b3aa, cream=0xf6e7c8, gold=0xffb531, pink=0xff4a7d, steel=0x8f9bad
const ink=0x161c2b, slate=0x2b3448, bore=0x05070c
const sides=[-1,1]

// A chamfered bar along the barrel. Sections run from front to back as [z, half width, bottom, top, bevel].
function bar(s,c,sections) {
  const rings=sections.map(([z,w,low,top,b=.005])=>[
    [-w+b,low],[w-b,low],[w,low+b],[w,top-b],[w-b,top],[-w+b,top],[-w,top-b],[-w,low+b]
  ].map(([x,y])=>[x,y,z]))
  for (let i=1;i<rings.length;i++) for (let j=0;j<8;j++) {
    const k=(j+1)%8
    s.face(c,rings[i-1][j],rings[i-1][k],rings[i][k],rings[i][j])
  }
  const front=rings[0].slice().reverse(), back=rings.at(-1)
  for (const cap of [front,back]) for (let j=2;j<8;j++) s.face(c,cap[0],cap[j-1],cap[j])
}
const tube=(s,c,y,front,back,r,top=r,n=16)=>s.cyl(c,0,y,(front+back)/2,r,back-front,top,n,-Math.PI/2)
function path(s,c,points,r) {
  for (let i=1;i<points.length;i++) s.rod(c,points[i-1],points[i],r,r,6)
}
function handle(s,main,panel,base) {
  s.box(main,0,-.004,.014,.028,.116,.046,-.17)
  for (const side of sides) {
    s.box(panel,side*.0145,-.006,.014,.004,.082,.034,-.17)
    for (let i=0;i<4;i++) s.box(main,side*.0165,.02-i*.017,.0105+i*.003,.0025,.004,.031,-.17)
  }
  s.box(base,0,-.063,.024,.031,.011,.052,-.17)
}
function trigger(s,front=-.062) {
  path(s,ink,[[0,.043,front],[0,.013,front+.004],[0,.004,front+.022],[0,.007,-.012]],.0036)
  path(s,gold,[[0,.043,-.034],[0,.028,-.037],[0,.016,-.031]],.0034)
}

function pistol(s,lit) {
  bar(s,coral,[[-.154,.0125,.069,.097],[-.147,.0158,.064,.101,.006],[.056,.0158,.064,.101,.006],[.064,.0135,.067,.096]])
  bar(s,slate,[[-.128,.0128,.041,.065],[-.05,.0135,.038,.065],[.05,.0135,.038,.065],[.064,.012,.05,.065]])
  s.box(ink,0,.0385,-.095,.018,.008,.05)
  s.box(ink,.0151,.09,-.026,.003,.013,.044)
  s.box(gold,.0156,.088,-.026,.0024,.006,.034)
  for (const side of sides) {
    for (let i=0;i<5;i++) s.box(0xc93c30,side*.0156,.082,.026+i*.0065,.0025,.026,.0026,-.16)
    s.box(cream,side*.0156,.075,-.088,.002,.0032,.086)
    s.box(teal,side*.0156,.0695,-.088,.002,.0026,.086)
    s.box(ink,side*.0074,.1055,.05,.0055,.009,.009)
    lit.box(0xb9ffe9,side*.0074,.1065,.0549,.0024,.0024,.001)
  }
  s.box(ink,0,.106,-.139,.0036,.0095,.009)
  lit.box(0xffd873,0,.1075,-.1342,.0024,.0032,.001)
  tube(s,steel,.083,-.159,-.13,.0084)
  tube(s,bore,.083,-.1602,-.15,.0056)
  s.box(ink,0,.076,.064,.012,.021,.009,.3)
  handle(s,slate,teal,ink)
  trigger(s)
}
function submachine(s,lit) {
  bar(s,teal,[[-.205,.017,.05,.103],[-.19,.0205,.045,.108,.007],[.1,.0205,.045,.108,.007],[.122,.017,.052,.1]])
  bar(s,ink,[[-.305,.0145,.022,.058],[-.292,.0185,.012,.064,.007],[-.125,.0185,.012,.064,.007],[-.11,.016,.03,.06]])
  bar(s,slate,[[-.3,.0135,.064,.094],[-.2,.0135,.064,.094]])
  for (let i=0;i<4;i++) for (const side of sides) s.box(bore,side*.0132,.08,-.285+i*.022,.004,.011,.011)
  tube(s,steel,.078,-.345,-.29,.0115)
  tube(s,coral,.078,-.356,-.334,.0165)
  tube(s,bore,.078,-.3572,-.34,.0085)
  s.box(ink,0,.012,-.093,.026,.05,.044,.1)
  for (let i=0;i<4;i++) s.box(i%2 ? slate : ink,0,-.026-i*.026,-.0985-i*.0055,.0225,.028,.036,.2)
  s.box(coral,0,-.128,-.1195,.027,.012,.043,.2)
  s.box(ink,0,.112,-.06,.018,.009,.2)
  for (let i=0;i<9;i++) s.box(slate,0,.1175,-.145+i*.021,.02,.0045,.01)
  for (const side of sides) {
    s.box(cream,side*.0204,.094,-.045,.0024,.005,.225)
    s.box(pink,side*.0204,.0865,-.045,.0024,.004,.225)
    path(s,slate,[[side*.013,.089,.118],[side*.013,.083,.248]],.0052)
    s.box(ink,side*.0115,.134,-.048,.0035,.03,.026)
  }
  s.box(ink,0,.121,-.048,.027,.006,.032)
  s.box(ink,0,.1505,-.048,.0265,.004,.026)
  lit.box(0x7dffea,0,.1352,-.047,.0026,.0026,.001)
  s.box(bore,.0203,.078,-.052,.003,.015,.05)
  s.rod(steel,[-.018,.095,-.125],[-.039,.097,-.125],.0048)
  bar(s,ink,[[.243,.017,-.006,.098,.007],[.262,.019,-.012,.103,.008],[.272,.016,-.008,.099,.007]])
  handle(s,ink,slate,ink)
  trigger(s)
}
function shotgun(s,lit) {
  bar(s,cream,[[-.212,.0155,.05,.1],[-.196,.0195,.041,.108,.008],[.055,.0195,.041,.108,.008],[.09,.016,.045,.1]])
  tube(s,slate,.086,-.645,-.2,.0132)
  tube(s,ink,.086,-.648,-.612,.0158)
  tube(s,bore,.086,-.6495,-.63,.0096)
  tube(s,steel,.054,-.583,-.2,.0125)
  tube(s,coral,.054,-.597,-.572,.0148)
  for (const z of [-.56,-.21]) bar(s,ink,[[z-.008,.0165,.039,.101],[z+.008,.0165,.039,.101]])
  bar(s,coral,[[-.405,.02,.032,.072,.008],[-.392,.0245,.024,.077,.011],[-.242,.0245,.024,.077,.011],[-.23,.02,.032,.072,.008]])
  for (let i=0;i<6;i++) bar(s,0xd64436,[[-.383+i*.0235,.0258,.023,.0615,.011],[-.375+i*.0235,.0258,.023,.0615,.011]])
  for (const side of sides) {
    s.box(teal,side*.0196,.0515,-.06,.0026,.009,.215)
    s.box(gold,side*.0196,.063,-.06,.0026,.0036,.215)
  }
  s.box(ink,.0194,.086,-.06,.003,.02,.066)
  for (let i=0;i<4;i++) {
    s.cyl(coral,-.027,.081,-.132+i*.033,.0095,.036,.0095,10)
    s.cyl(gold,-.027,.061,-.132+i*.033,.0099,.0095,.0099,10)
  }
  s.box(ink,-.0215,.073,-.082,.006,.018,.142)
  bar(s,coral,[[.078,.0155,.042,.1],[.118,.0145,.024,.0945],[.182,.0165,-.004,.088],[.249,.0185,-.034,.082,.008]])
  bar(s,ink,[[.249,.019,-.036,.084,.008],[.269,.0175,-.033,.08,.008]])
  for (const side of sides) s.box(gold,side*.0177,.039,.207,.0022,.009,.044,.1)
  lit.oval(0xffd049,0,.1035,-.634,.0085,.0095,.0085)
  s.box(ink,0,.1145,.04,.004,.01,.012)
  s.torus(ink,0,.1225,.04,.0092,.0021,0,0,0,18,6)
  handle(s,ink,coral,ink)
  trigger(s)
}
function rifle(s,lit) {
  bar(s,slate,[[-.468,.017,.044,.096],[-.452,.0212,.03,.1,.008],[-.158,.0212,.03,.1,.008],[-.144,.019,.036,.1]])
  for (let i=0;i<6;i++) for (const side of sides) s.box(bore,side*.0208,.078,-.43+i*.047,.0035,.011,.032)
  bar(s,cream,[[-.158,.0185,.04,.103],[-.146,.0212,.034,.108,.007],[.07,.0212,.034,.108,.007],[.098,.0175,.045,.103]])
  for (const side of sides) {
    s.box(teal,side*.0213,.0505,-.034,.0024,.014,.204)
    s.box(coral,side*.0213,.0625,-.034,.0024,.0046,.204)
    s.box(teal,side*.0213,.042,-.3,.0024,.011,.26)
  }
  tube(s,steel,.076,-.672,-.46,.0094)
  tube(s,ink,.076,-.704,-.652,.0142)
  for (const z of [-.688,-.671]) tube(s,steel,.076,z-.0025,z+.0025,.0152)
  tube(s,bore,.076,-.7055,-.69,.0072)
  s.box(ink,0,.106,-.554,.004,.03,.013)
  s.box(ink,0,.0905,-.554,.022,.024,.02)
  for (let i=0;i<4;i++) s.box(i%2 ? 0xd64436 : coral,0,.02-i*.029,-.09-i*i*.0042,.0235,.031,.05,.09+i*.055)
  s.box(ink,0,-.088,-.136,.028,.013,.056,.3)
  s.box(ink,0,.1105,-.12,.016,.008,.42)
  for (let i=0;i<17;i++) s.box(slate,0,.1155,-.315+i*.0235,.0195,.0045,.0115)
  s.box(ink,0,.122,-.052,.028,.011,.046)
  s.torus(ink,0,.1512,-.052,.0232,.0038,0,0,0,28,8)
  s.torus(teal,0,.1512,-.0575,.0232,.0024,0,0,0,28,6)
  lit.box(0xff5a3c,0,.1512,-.0505,.0026,.0026,.001)
  s.box(bore,.0208,.086,-.03,.003,.017,.052)
  s.rod(steel,[.018,.098,-.085],[.04,.099,-.085],.0046)
  bar(s,ink,[[.09,.0145,.062,.097],[.17,.0145,.062,.097]])
  bar(s,cream,[[.13,.0135,.046,.1],[.162,.0175,.0,.103,.007],[.248,.0185,-.028,.103,.008]])
  bar(s,ink,[[.248,.019,-.03,.105,.008],[.268,.0175,-.027,.101,.008]])
  for (const side of sides) s.box(coral,side*.0181,.044,.202,.0022,.01,.066,.22)
  handle(s,ink,teal,ink)
  trigger(s)
}
function bazooka(s,lit) {
  tube(s,cream,.137,-.7,.4,.0515,.0515,28)
  const sunset=[[-.665,gold],[-.622,0xff9a3c],[-.579,0xff7244],[-.536,pink],[-.493,0xc83a8c]]
  for (const [z,c] of sunset) tube(s,c,.137,z,z+.036,.0528,.0528,28)
  tube(s,ink,.137,-.732,-.69,.058,.058,28)
  tube(s,bore,.137,-.7335,-.72,.0475,.0475,28)
  tube(s,teal,.137,-.35,-.31,.0545,.0545,28)
  tube(s,ink,.137,.015,.055,.0545,.0545,28)
  // The rear cone opens backward.
  s.cyl(ink,0,.137,.448,.078,.1,.053,28,-Math.PI/2)
  tube(s,bore,.137,.49,.4995,.069,.069,28)
  tube(s,teal,.137,.385,.402,.056,.056,28)
  for (const [z,h] of [[.012,.06],[-.2,.066]]) s.box(ink,0,.075,z,.034,h,.06)
  handle(s,ink,teal,ink)
  s.box(slate,0,-.004,-.2,.03,.112,.04,.06)
  s.box(ink,0,-.062,-.2035,.034,.012,.046,.06)
  for (let i=0;i<4;i++) for (const side of sides) s.box(ink,side*.0155,.024-i*.018,-.199-i*.001,.0025,.005,.034,.06)
  trigger(s,-.058)
  bar(s,slate,[[.095,.026,.062,.09,.01],[.115,.034,.05,.09,.012],[.225,.034,.05,.09,.012],[.245,.026,.062,.09,.01]])
  // An open frame to aim through. The ticks leave the middle free for the target.
  s.box(ink,0,.191,-.1,.026,.014,.07)
  s.box(slate,0,.2,-.1,.066,.007,.05)
  s.box(coral,0,.2565,-.1,.066,.007,.05)
  for (const side of sides) {
    s.box(slate,side*.0298,.228,-.1,.0064,.05,.05)
    lit.box(0x9dfff0,side*.0165,.228,-.1,.013,.0016,.001)
    lit.box(0x9dfff0,0,.228+side*.0155,-.1,.0016,.013,.001)
  }
  for (const side of sides) {
    s.box(ink,side*.0505,.137,-.12,.006,.014,.17)
    s.box(gold,side*.0525,.137,.14,.003,.024,.024,Math.PI/4)
    s.box(cream,side*.0535,.137,.14,.003,.012,.012,Math.PI/4)
  }
}
function round(s) {
  s.cyl(coral,0,0,-.05,.0475,.1,.0475,24,-Math.PI/2)
  s.cyl(coral,0,0,-.15,.0475,.1,.017,24,-Math.PI/2)
  s.cyl(gold,0,0,-.107,.0482,.016,.0482,24,-Math.PI/2)
  s.oval(cream,0,0,-.2,.034,.034,.03,0,0,0,14)
}
function missile(s) {
  round(s)
  s.cyl(cream,0,0,.14,.036,.28,.036,18,-Math.PI/2)
  s.cyl(teal,0,0,.055,.0372,.03,.0372,18,-Math.PI/2)
  s.cyl(ink,0,0,.29,.037,.04,.026,16,-Math.PI/2)
  for (let i=0;i<4;i++) {
    const a=Math.PI*(i/2+.25)
    s.box(teal,Math.cos(a)*.062,Math.sin(a)*.062,.235,.072,.005,.085,0,0,a)
  }
}
function charge(s,lit) {
  // A squat charge with a grip on top and a blinking diode.
  s.cyl(slate,0,.02,-.02,.052,.05,.045,18,-Math.PI/2)
  s.cyl(ink,0,.02,.005,.04,.016,.04,18,-Math.PI/2)
  s.torus(coral,0,.02,-.043,.052,.007,Math.PI/2,0,0,18,6)
  for (const side of sides) {
    s.box(ink,side*.032,.055,-.02,.012,.018,.05)
    s.box(ink,side*.016,.069,-.02,.02,.011,.05)
  }
  s.box(gold,0,.032,.012,.024,.018,.008)
  lit.box(0xff3b30,0,.047,.017,.008,.008,.004)
  for (let i=0;i<4;i++) {
    const a=i*Math.PI/2+.4
    s.box(ink,Math.cos(a)*.05,.02,-.02+Math.sin(a)*.05,.012,.03,.012,a)
  }
}
const make=draw=>{
  const s=new Shape()
  draw(s)
  return s
}
let built
// `lit` holds the few sight markings that glow in the dark.
export const armsShapes=()=>built??={
  weapons:[pistol,submachine,shotgun,rifle,bazooka,charge].map(draw=>{
    const body=new Shape(), lit=new Shape()
    draw(body,lit)
    return {body,lit}
  }),
  round:make(round),missile:make(missile)
}

// Side view of a weapon in one flat colour, used by the weapon strip. Long guns are drawn taller than they are to stay readable.
export function silhouette(index,w,h,colour) {
  const {weapons,round}=armsShapes()
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  const g=canvas.getContext('2d')
  const parts=[[weapons[index].body,0,0],...(index===4 ? [[round,.137,-.72]] : [])]
  let left=1,right=-1,low=1,high=-1
  for (const [s,y,z] of parts) for (let i=0;i<s.positions.length;i+=3) {
    left=Math.min(left,s.positions[i+2]+z)
    right=Math.max(right,s.positions[i+2]+z)
    low=Math.min(low,s.positions[i+1]+y)
    high=Math.max(high,s.positions[i+1]+y)
  }
  const k=Math.min((w-2)/(right-left),(h-2)/(high-low)), tall=Math.min(k*1.5,(h-2)/(high-low))
  g.translate(w/2-(left+right)/2*k,h/2+(low+high)/2*tall)
  g.fillStyle=g.strokeStyle=colour
  g.lineWidth=.8
  g.lineJoin='round'
  for (const [s,y,z] of parts) for (let i=0;i<s.indices.length;i+=3) {
    g.beginPath()
    for (let j=0;j<3;j++) {
      const v=s.indices[i+j]*3
      g.lineTo((s.positions[v+2]+z)*k,-(s.positions[v+1]+y)*tall)
    }
    g.closePath()
    g.fill()
    g.stroke()
  }
  return canvas
}
