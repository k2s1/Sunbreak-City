import * as T from 'three'
import { color, Instances, mesh, pose, Shape } from './geometry.js'
import { softDot, texture } from './art.js'
import { RIDES } from './drive.js'
import { vehicleFrame } from './first-person.js'
import { Cockpit } from './cockpit.js'
import { profiles } from './graphics.js'
import { TAU, clamp } from './math.js'

const sides = [-1,1]
const black = 0x161923, rubber = 0x17181d, chrome = 0xcbdbde, dark = 0x292c38
const white = 0xffffff, glass = 0x172c3e, red = 0xff1e16
const soot = 0x1b1a1d, ash = 0x37332f

function shell(shape, c, sections) {
  const loops = sections.map(([z,w,low,top,bevel = .08, inset = .1]) => {
    const side = [
      [w*.81,low,z], [w*.974,low+bevel,z], [w,top-bevel,z],
      [w-inset,top-bevel*.24,z], [w-inset-.08,top,z]
    ]
    return [...side.map(([x,y,z])=>[-x,y,z]), ...side.reverse()]
  })
  for (let i=1; i<loops.length; i++) {
    const a = loops[i-1], b = loops[i]
    for (let j=0; j<a.length; j++) {
      const k = (j+1)%a.length
      shape.face(c,a[j],b[j],b[k],a[k])
    }
  }
  for (const side of sides) {
    const loop = side === 1 ? loops.at(-1).slice().reverse() : loops[0]
    for (let j = 2; j<loop.length; j++) shape.face(c,loop[0],loop[j-1],loop[j])
  }
}
function coupe({paint,trim,windows,tail,beam}) {
  shell(paint,white,[
    [-2.32,.83,.17,.48,.091,.095],[-2.18,.986,.154,.61,.095,.14],
    [-1.63,1.023,.17,.798,.109,.206],[-1.28,1.014,.18,.825,.133,.175],
    [-.66,.963,.18,.822,.131,.203],[.41,.987,.185,.883,.141,.169],
    [1.11,1.064,.184,.987,.11,.162],[1.62,1.076,.175,1.011,.14,.182],
    [2.14,1.046,.19,.965,.08,.13],[2.31,.973,.23,.913,.07,.084]
  ])
  shell(windows,glass,[
    [-1.177,.856,.774,.824,.033,.083],[-.352,.817,.80,1.321,.117,.139],
    [.04,.83,.828,1.36,.142,.155],[.574,.837,.86,1.331,.151,.151],
    [1.387,.811,.89,.994,.052,.08],[1.77,.81,.959,1.025,.025,.09]
  ])
  shell(paint,white,[[-.391,.628,1.289,1.335,.016,.035],[.04,.681,1.337,1.396,.021,.07],
    [.526,.663,1.311,1.371,.019,.047],[.68,.627,1.27,1.322,.016,.04]])
  shell(trim,black,[[-2.361,.859,.124,.22,.028,.067],[-2.18,1,.115,.219,.026,.07],
    [-1.8,.968,.14,.219,.026,.07],[1.91,.995,.117,.23,.031,.05],[2.31,1,.128,.29,.032,.08]])
  trim.box(black,0,.715,2.302,1.97,.269,.067)
  trim.box(0x242532,0,.39,2.317,1.55,.267,.06)
  trim.box(black,0,.87,2.313,1.918,.041,.052)
  tail.box(red,0,.78,2.347,1.90,.034,.029)
  trim.box(0x151823,0,.392,-2.288,1.7,.285,.118)
  trim.box(0x181b23,0,.99,1.55,1.094,.056,1.047)
  for (let k=0; k<7; k++) trim.box(0x3d414c,0,1.106-.02*k,1.168+k*.116,1.057,.046,.076,-.24)
  for (const s of sides) {
    paint.rod(white,[s*.854,.789,-1.14],[s*.623,1.321,-.357],.053,.042,8)
    paint.rod(white,[s*.637,1.324,.45],[s*.831,.948,1.644],.098,.167,8)
    trim.rod(black,[s*.829,.883,-.62],[s*1.022,.944,-.593],.027,.048)
    paint.oval(white,s*1.065,.964,-.628,.249,.145,.236)
    windows.oval(0x3c586b,s*1.071,.967,-.528,.219,.098,.058)
    trim.box(black,s*.995,.202,-.126,.089,.097,1.944)
    trim.box(dark,s*.989,.754,.106,.026,.051,.23)
    trim.face(0x101920,[s*1.02,.265,.66],[s*1.024,.751,.69],[s*.992,.658,.211],[s*.99,.34,.48])
    paint.rod(white,[s*1.021,.237,.88],[s*1.021,.829,.75],.038)
    trim.box(black,s*.702,.555,-2.145,.413,.037,.46,-.336,0,0)
    beam.box(0xfff8df,s*.727,.573,-2.176,.32,.049,.31,-.347)
    beam.box(0xebfbff,s*.77,.55,-2.278,.156,.04,.192,-.28)
    trim.box(0x0f1118,s*.736,.36,-2.301,.32,.228,.072)
    for (let i=0;i<3;i++) trim.box(0x373945,s*.727,.287+.053*i,-2.344,.25,.026,.057)
    for (let i=0;i<4;i++) trim.box(0x10141a,s*.787,.817+i*.006,-1.62+i*.082,.203,.022,.039,0,0,-s*.047)
    trim.box(0x181920,s*.707,.712,2.336,.521,.179,.051)
    tail.box(0xff3124,s*.716,.744,2.367,.49,.064,.033)
    tail.box(0xff1515,s*.877,.678,2.372,.154,.05,.038)
    tail.box(0xff3925,s*.587,.681,2.37,.249,.033,.039)
    for (let i=0;i<5;i++) trim.box(0x080a13,s*.502,.57+.031*i,2.349,.399,.017,.034)
    trim.box(rubber,s*.837,.431,2.321,.27,.19,.048)
    trim.cyl(chrome,s*.763,.316,2.343,.115,.177,.117,16,Math.PI/2)
    trim.cyl(0x060912,s*.763,.316,2.372,.086,.148,.094,16,Math.PI/2)
    trim.box(black,s*.498,1.051,2.088,.047,.282,.097,-.33)
    trim.box(black,s*.959,1.131,2.132,.048,.158,.309,.13)
    const stripe = [[-2.29,.519],[-2.18,.616],[-1.63,.804],[-1.284,.831],[-1.172,.832]]
    const roof = [[-.387,1.342],[.04,1.403],[.526,1.378],[.678,1.329]]
    for (const panels of [stripe,roof]) for (let i=1;i<panels.length;i++) {
      const [z0,y0]=panels[i-1], [z1,y1]=panels[i]
      trim.face(0x242736,[s*.098,y0,z0],[s*.098,y1,z1],[s*.239,y1,z1],[s*.239,y0,z0])
    }
  }
  trim.box(0x20222a,0,1.177,2.131,1.96,.065,.265,-.105)
  for (let k=-3;k<=3;k++) trim.box(0x0a0d12,k*.145,.174,2.26,.047,.205,.297,-.27)
  for (let i=-2;i<=2;i++) trim.box(chrome,i*.061,.709,2.363,.028,.06,.017,0,0,-.32)
  trim.box(chrome,0,.535,2.364,.555,.201,.03)
  trim.box(0x151621,0,.537,2.388,.525,.18,.036)
}

function suv({paint,trim,windows,tail,beam}) {
  shell(paint,white,[[-2.47,.944,.32,1.002],[-2.28,1.075,.266,1.096],[-1.01,1.077,.25,1.163],
    [1.811,1.098,.245,1.165],[2.42,1.021,.261,1.103]])
  shell(windows,glass,[[-1.15,.97,1.02,1.15],[-.564,.955,1.064,1.844,.144,.073],
    [1.92,.933,1.06,1.877,.15,.108],[2.347,.944,1.025,1.759,.125,.082]])
  shell(paint,white,[[-.644,.806,1.77,1.854,.041],[-.334,.884,1.831,1.917,.04],
    [2.005,.861,1.828,1.939,.045],[2.396,.844,1.746,1.846,.041]])
  trim.box(black,0,.339,-2.39,2.11,.319,.302)
  trim.box(black,0,.34,2.396,2.127,.317,.21)
  trim.box(chrome,0,.215,2.46,.87,.115,.144)
  trim.box(dark,0,.728,-2.476,1.142,.449,.07)
  for (let i=-4;i<=4;i++) trim.box(chrome,i*.121,.77,-2.522,.043,.358,.02)
  for (const s of sides) {
    for (const z of [-.59,.36,1.43,2.199]) paint.rod(white,[s*.976,1.1,z],[s*.844,1.843,z+.026],.069)
    trim.box(black,s*1.064,.275,0,.152,.117,2.34)
    trim.box(black,s*.692,1.951,.887,.067,.114,2.655)
    trim.box(chrome,s*1.071,1.215,-.79,.26,.144,.21)
    tail.box(red,s*.816,.827,2.441,.249,.487,.058)
    tail.box(0xffafa1,s*.819,.967,2.471,.265,.06,.047)
    beam.box(white,s*.757,.838,-2.465,.291,.221,.087)
    for (const j of [-1,1]) {
      trim.torus(black,s*1.035,.451,1.51*j,.521,.088,0,Math.PI/2,0,20)
      trim.box(chrome,s*1.089,1.055,j*.511,.024,.049,.239)
    }
  }
  trim.box(black,0,.808,2.416,.73,.318,.05)
  trim.box(chrome,0,.662,2.461,.59,.23,.043)
  trim.box(black,0,1.233,2.384,.77,.056,.049,0,0,-.097)
}

function cycle({paint,trim,windows,beam,tail},id) {
  const ride = RIDES[id], r = ride.wheel, l = ride.axle/2, bike = id===3
  const front = [0,r,-l], rear = [0,r,l]
  const neck = [0,.927,-l+.164]
  for (const s of sides) {
    const x = s*(bike?.046:.104)
    trim.rod(chrome,[x,r,-l],[x,.985,-l+.213],bike?.015:.038)
    trim.rod(dark,[x,r,l],[x,r+.041,0],bike?.021:.066)
    if (bike) paint.rod(white,[x,r,l],[0,.85,.2],.016)
  }
  trim.rod(black,[-.374,1.046,-l+.239],[.374,1.046,-l+.239],.027)
  for (const s of sides) trim.box(rubber,.311*s,1.046,-l+.239,.166,.074,.064)
  if (bike) {
    paint.rod(white,[0,.325,.02],[0,.95,.195],.031)
    paint.rod(white,[0,.325,.02],neck,.038)
    paint.rod(white,[0,.797,.145],neck,.028)
    trim.rod(chrome,neck,[0,1.047,-l+.239],.032)
    trim.oval(rubber,0,.967,.219,.199,.093,.386)
    trim.torus(black,0,.336,.026,.116,.016,0,Math.PI/2,0,12)
    trim.box(black,0,.49,.552,.149,.097,.119)
    tail.box(red,0,.864,.251,.126,.056,.051)
  } else if (id===2) {
    trim.oval(black,0,.49,.12,.544,.615,.976)
    paint.oval(white,0,.752,-.212,.616,.632,.89)
    paint.oval(white,0,.48,-.117,.48,.377,.882)
    paint.oval(white,0,.924,.685,.407,.198,.661,.14)
    trim.oval(black,0,.868,.291,.394,.164,.741)
    trim.box(dark,0,.271,0,.48,.179,.729)
    paint.oval(white,0,1.001,-.714,.527,.424,.458)
    windows.oval(glass,0,1.19,-.654,.415,.371,.206,.55)
    beam.oval(white,0,.988,-.912,.403,.139,.099)
    tail.oval(red,0,.939,1.007,.295,.101,.09)
    for (const s of sides) {
      trim.cyl(chrome,.236*s,.452,.664,.072,.69,.092,9,1.28)
      trim.cyl(black,.236*s,.547,.989,.068,.039,.068,9,1.28)
    }
  } else {
    paint.oval(white,0,.574,.406,.594,.547,1.041)
    paint.box(white,0,.297,-.102,.536,.139,.801)
    paint.oval(white,0,.658,-.47,.532,.96,.27,.16)
    trim.oval(black,0,.864,.365,.467,.173,.897)
    trim.cyl(chrome,0,1.048,-.545,.154,.245,.147,14,Math.PI/2)
    beam.cyl(white,0,1.048,-.68,.121,.067,.118,13,Math.PI/2)
    tail.box(red,0,.717,.895,.278,.142,.086)
    for (const s of sides) {
      trim.rod(chrome,[s*.27,1.04,-.424],[s*.382,1.284,-.494],.014)
      trim.oval(black,s*.382,1.284,-.494,.153,.138,.067)
    }
  }
}
function wheel(id) {
  const s = new Shape(), r = RIDES[id].wheel
  const w = [.299,.354,.197,.053,.137][id]
  const tube = [ .072,.103,.084,.025,.065 ][id]
  s.torus(rubber,0,0,0,r-tube,tube,0,Math.PI/2,0,24)
  if (id<2) {
    s.cyl(rubber,0,0,0,r,w*.74,r,24,0,0,Math.PI/2)
    for (const sign of sides) {
      s.cyl(0x20232b,sign*w*.39,0,0,r*.948,w*.23,r*.939,24,0,0,Math.PI/2)
      s.cyl(0x535661,sign*w*.49,0,0,r*.607,.021,r*.607,20,0,0,Math.PI/2)
      s.torus(0xb6bac2,sign*w*.516,0,0,r*.715,.017,0,Math.PI/2)
      for (let j=0; j<7; j++) {
        const a = TAU*j/7
        s.rod(0x252732,[sign*w*.553,0,0],[sign*w*.54,Math.cos(a)*r*.701,Math.sin(a)*r*.701],.037,.021,5)
        s.rod(0x949aad,[sign*w*.584,0,0],[sign*w*.58,Math.cos(a)*r*.68,Math.sin(a)*r*.68],.012,.009,4)
      }
      s.cyl(0x111823,sign*w*.58,0,0,.063,.031,.063,10,0,0,Math.PI/2)
    }
  } else {
    const radius = r-tube*1.81
    s.torus(chrome,0,0,0,radius,.014,0,Math.PI/2,0,20)
    for (let n=0; n<(id===3?10:5); n++) {
      s.box(id===3?chrome:dark,0,0,0,.026,id===3?.006:.033,2*radius,n*Math.PI/(id===3?10:5))
    }
    s.cyl(dark,0,0,0,.058,w*1.56,.058,8,0,0,Math.PI/2)
  }
  return s
}
// The side of a patrol car with its front doors open: a dark cabin, and what is left of the white panels.
function cabin() {
  const s = new Shape(), shade = 0x0b0d14, seat = 0x2c303d
  for (const side of sides) {
    const wall = (c,out,points)=>s.face(c,...points.map(([x,y,z])=>[side*(x+out),y,z]))
    wall(shade,0,[[1.114,.37,-.61],[1.114,1.09,-.61],[1.114,1.09,.34],[1.114,.37,.34]])
    wall(shade,0,[[1.114,1.09,-.61],[1.0,1.17,-.6],[1.0,1.17,.34],[1.114,1.09,.34]])
    wall(shade,0,[[1.0,1.17,-.52],[.965,1.79,-.42],[.965,1.79,.34],[1.0,1.17,.34]])
    wall(seat,.004,[[1.114,.56,-.27],[1.114,.75,-.3],[1.114,.75,.18],[1.114,.56,.2]])
    wall(seat,.004,[[1.114,.7,.04],[1.114,1.09,.13],[1.114,1.09,.31],[1.114,.7,.24]])
    wall(seat,.004,[[1.0,1.17,.14],[.972,1.63,.2],[.972,1.63,.32],[1.0,1.17,.32]])
    s.box(white,side*1.098,.771,-.73,.027,.526,.18)
    s.box(white,side*1.098,.771,.59,.027,.526,.46)
  }
  return s
}
// One front door, with its hinge at the origin.
function leaf(side) {
  const s = new Shape()
  s.box(0x172641,-.026*side,.72,.475,.052,.74,.94)
  s.box(white,.01*side,.771,.475,.027,.526,.93)
  s.box(dark,-.058*side,.72,.475,.02,.6,.84)
  s.box(black,-.085*side,.86,.52,.07,.055,.42)
  s.box(chrome,.03*side,.985,.8,.024,.04,.15)
  const post = [[-.03,1.07,.03],[-.13,1.74,.34],[-.13,1.76,.92],[-.03,1.07,.93]].map(([x,y,z])=>[x*side,y,z])
  for (let i=1;i<4;i++) s.rod(0x172641,post[i-1],post[i],.028,.028,6)
  s.face(glass,...post)
  return s
}
const partNames = ['paint','trim','windows','tail','beam']
const matrix = new T.Matrix4(), world = new T.Matrix4(), chassis = new T.Matrix4()

export class RideView {
  constructor(scene, sky) {
    this.quality=profiles.High
    const bank = this.bank = new Instances(scene)
    const envMap = sky.env
    const body = new T.MeshStandardMaterial({vertexColors:true,envMap,envMapIntensity:.68,metalness:.38,roughness:.236,side:T.DoubleSide})
    const matte = new T.MeshPhongMaterial({vertexColors:true,shininess:28,specular:0x232738,side:T.DoubleSide})
    const tint = new T.MeshStandardMaterial({vertexColors:true,envMap,envMapIntensity:.59,metalness:.69,roughness:.139,side:T.DoubleSide})
    const light = new T.MeshBasicMaterial({vertexColors:true})
    this.materials = {paint:body,trim:matte,windows:tint,tail:light,beam:light}
    for (let i=0;i<5;i++) {
      const parts = Object.fromEntries(partNames.map(key=>[key,new Shape()]))
      if (i===0) coupe(parts)
      else if (i===1) suv(parts)
      else cycle(parts,i)
      for (const [name,s] of Object.entries(parts)) {
        if (s.indices.length) bank.define(i+name,s,this.materials[name])
      }
      bank.define('wheel'+i,wheel(i),matte)
    }
    bank.define('bar',new Shape().box(0x22283b,0,0,0,1.284,.092,.326),matte)
    bank.define('flash',new T.BoxGeometry(.53,.154,.291),new T.MeshBasicMaterial(),false)
    bank.define('door',new Shape().box(white,0,0,0,.027,.526,1.64),matte)
    bank.define('cabin',cabin(),matte)
    for (const side of sides) bank.define('leaf'+side,leaf(side),matte)
    const dot = softDot()
    bank.define('aura',new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
      map:dot,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide
    }),false,false)
    bank.define('shadow',new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:dot,transparent:true,depthWrite:false,color:0x120e22,opacity:.79}),false,false)
    const plate = texture(256,96,(g)=>{
      g.fillStyle = '#141b2e'
      g.fillRect(0,0,256,96)
      g.font = '700 21px Condensed, sans-serif'
      g.textAlign = 'center'
      g.fillStyle = '#ffb740'
      g.fillText('S U N B R E A K',128,22)
      g.font = '700 68px Condensed, sans-serif'
      g.fillStyle = '#fffae5'
      g.fillText('C O A S T',128,82,224)
    },false)
    bank.define('plate',new T.PlaneGeometry(.519,.184),new T.MeshBasicMaterial({map:plate}),false)
    this.active = new T.Group()
    scene.add(this.active)
    this.cockpit = new Cockpit(scene,this.materials)
    this.headlight = new T.SpotLight(0xfff1d9,0,39,.574,.43,1.1)
    scene.add(this.headlight,this.headlight.target)
    this.lastId = -1
  }
  setPlayer(p) {
    if (this.lastId !== p.id) {
      this.lastId = p.id
      for (const part of this.active.children) {
        part.geometry.dispose()
        part.material.dispose()
      }
      this.active.clear()
      this.lastDamage = -1
      for (const key of partNames) {
        const type = this.bank.types.get(p.id+key)
        if (!type) continue
        const m = mesh(this.active,type.geometry.clone(),type.material.clone())
        m.userData.source = type.geometry.attributes.position
        m.name = key
      }
    }
    this.active.getObjectByName('paint').material.color.copy(color(p.paint))
    if (this.lastDamage !== p.damage) {
      this.lastDamage = p.damage
      for (const item of this.active.children) {
        const pos = item.geometry.attributes.position, src = item.userData.source
        for (let i=0;i<pos.count;i++) {
          const x=src.getX(i),y=src.getY(i),z=src.getZ(i)
          const d = clamp(Math.abs(z)/RIDES[p.id].length*2-.559)*p.damage*.01
          pos.setXYZ(i,x+Math.cos(z*9+y*12)*.17*d,y+Math.sin(x*17+z*11)*.29*d,z-z*.369*d)
        }
        pos.needsUpdate = true
      }
    }
    this.active.matrixAutoUpdate = false
    this.active.matrix.copy(chassis)
    this.active.matrixWorldNeedsUpdate = true
    const rear = this.active.getObjectByName('tail')
    if (rear) rear.material.color.setScalar(p.brake ? 2.9 : .9)
  }
  draw(p, night, time, active = false) {
    const { id, x,y,z,a,spin,steer,wreck } = p
    if (id<0) return
    const ride = RIDES[id]
    const bank = this.bank
    vehicleFrame(world,p)
    chassis.multiplyMatrices(world,pose(0,p.compression,0))
    if (active) {
      this.setPlayer(p)
      if (!this.active.visible) return
    } else for (const key of partNames) {
      if (bank.types.has(id+key)) bank.put(id+key,chassis,key==='paint' ? wreck ? soot : p.paint : wreck ? ash : white)
    }
    const local = (...args) => matrix.multiplyMatrices(chassis,pose(...args))
    for (const dir of sides) {
      for (const side of id>=2 ? [0] : sides) {
        const wheelPose = pose(side*(ride.width*.5-.083),ride.wheel,dir*ride.axle*.5,spin,dir<0?-steer*.39:0)
        bank.put('wheel'+id,matrix.multiplyMatrices(world,wheelPose),wreck ? ash : white)
      }
    }
    if (!p.air) bank.put('shadow',pose(x,y+.035,z,-Math.PI/2,-a,0,ride.width*1.68,ride.length*1.41,1))
    if (id<2 && !wreck) {
      if (active && p.damage < 10) bank.put('plate',local(0,id===0?.537:.662,id===0?2.409:2.486))
      for (const s of sides) {
        if (p.brake || night>.32) bank.put('aura',local(.76*s,id===1?.81:.743,id===1?2.48:2.39,0,0,0,.98,.41,1),p.brake?0xff1a04:0x991104)
        if (night>.31) bank.put('aura',local(.74*s,id===1?.817:.573,-ride.length*.514,0,0,0,1.45,.96,1),0xffead1)
        if (p.boost && id===0) bank.put('aura',local(.76*s,.32,2.45,0,0,0,.64,.62,1),0x0accff)
      }
    }
    if (p.police) {
      const h = id===1 ? 1.99 : 1.45
      bank.put('bar',local(0,h,0))
      for (const s of sides) {
        const flash = !p.calm && ((time*8|0)%2===0 ? s>0 : s<0)
        const c = s>0 ? 0xff2016 : 0x148aff
        bank.put('flash',local(s*.305,h+.096,0),flash ? c : 0x263343)
        if (flash) {
          bank.put('aura',local(s*.305,h+.2,.2,0,0,0,3,1.7,1),c)
          bank.put('aura',local(s*.305,h+.2,-.2,0,0,0,2.5,1.6,1),c)
        }
        if (p.open>.01) bank.put('leaf'+s,local(s*1.09,0,-.62,0,s*1.18*p.open),white)
        else bank.put('door',local(s*1.098,.771,0),white)
      }
      if (p.open>.01) bank.put('cabin',chassis,white)
    }
  }
  update(game,sky,firstPerson=false) {
    const { player:p,time,arsenal } = game
    const { night } = sky
    this.materials.paint.envMapIntensity = 1.13 - .93*night
    this.materials.windows.envMapIntensity = .94 - .83*night
    this.active.visible = p.id>=0 && (!firstPerson || p.id>=2)
    for (const m of this.active.children) if (m.material.envMap) m.material.envMapIntensity = this.materials[m.name].envMapIntensity
    this.bank.begin()
    this.draw(p,night,time,true)
    this.cockpit.update(p,this.active.matrix,firstPerson,arsenal?.armed)
    if (game.parked) this.draw(game.parked,night,time)
    if (game.traffic) for (const car of game.traffic.cars) {
      if (Math.hypot(p.x-car.x,p.z-car.z)<this.quality.cars) this.draw(car,night,time)
    }
    this.bank.end()
    const lamp = this.headlight
    lamp.visible = p.id>=0 && (night>.09 || game.rain>.55)
    if (lamp.visible) {
      const dx = Math.sin(p.a), dz = -Math.cos(p.a)
      lamp.position.set(p.x+dx*2.58,p.y+1.23,p.z+dz*2.58)
      lamp.target.position.set(p.x+dx*16,p.y,p.z+dz*16)
      lamp.intensity = 54*night + game.rain*15
    }
  }
}
