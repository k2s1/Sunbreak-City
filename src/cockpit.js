import * as T from 'three'
import { texture } from './art.js'
import { RIDES } from './drive.js'
import { seats } from './first-person.js'
import { mesh, pose, Shape, span } from './geometry.js'

const sides=[-1,1], black=0x101622, leather=0x212839, silver=0xa9b5c3, skin=0xc78057, mint=0x50e7ca
const wrist=new T.Vector3()

function instrument(parent,trim,material,y,z,width,tilt) {
  const height=width*5/16
  trim.box(black,0,y+Math.sin(tilt)*.025,z-Math.cos(tilt)*.025,width+.036,height+.032,.048,tilt)
  const screen=mesh(parent,new T.PlaneGeometry(width,height),material,false,false)
  screen.position.set(0,y,z)
  screen.rotation.x=tilt
}

export function glove(side) {
  const s=new Shape()
  s.oval(leather,0,.026,.021,.104,.078,.103)
  s.oval(black,0,.052,.026,.081,.034,.052)
  s.box(mint,0,.068,.026,.05,.004,.009)
  for (let i=0;i<4;i++) {
    const x=(i-1.5)*.022
    s.rod(leather,[x,.049,.014],[x,.038,-.026],.014,.012)
    s.rod(skin,[x,.039,-.024],[x,-.004,-.041],.011,.009)
  }
  s.oval(skin,-side*.043,.007,.017,.039,.04,.071,.12)
  return s.geometry()
}
export function forearm() {
  const s=new Shape()
  s.cyl(skin,0,0,0,.057,1,.033,14)
  s.oval(skin,0,-.5,0,.114,.38,.114,0,0,0,14)
  s.cyl(black,0,.354,0,.041,.15,.038,14)
  s.cyl(mint,0,.362,0,.041,.023,.041,14)
  return s.geometry()
}

function steering(group,materials,arms,gloves) {
  const s=new Shape()
  s.torus(black,0,0,0,.172,.021,0,0,0,48,10)
  s.torus(0x485469,0,0,.013,.159,.004,0,0,0,48)
  s.cyl(0xffad2f,0,.172,0,.022,.023,.022,14,0,0,Math.PI/2)
  s.cyl(leather,0,0,0,.066,.078,.069,20,Math.PI/2)
  s.cyl(black,0,0,.041,.045,.011,.045,20,Math.PI/2)
  for (const side of sides) {
    s.rod(leather,[0,-.013,0],[side*.162,.014,0],.044,.025,10)
    s.rod(silver,[side*.068,.008,.023],[side*.14,.021,.017],.007,.005)
    s.rod(leather,[0,0,0],[side*.059,-.153,0],.027,.016)
  }
  s.add(gloves.get(-1),0xffffff,pose(-.171,.019,0,0,0,Math.PI/2))
  for (let i=-1;i<=1;i++) s.box([0xffcc50,0xff8850,0xff467e][i+1],i*.015,0,.048,.009,.034,.004,0,0,-.34)
  const wheel=mesh(group,s,materials.trim,false,false)
  wheel.position.set(0,-.36,-.482)
  wheel.rotation.x=-.31
  const hand=mesh(wheel,gloves.get(1),materials.trim,false,false)
  hand.position.set(.171,.019,0)
  hand.rotation.z=-Math.PI/2
  const sleeves=sides.map(side=>{
    const arm=mesh(group,arms,materials.trim,false,false)
    arm.matrixAutoUpdate=false
    return {arm,elbow:new T.Vector3(side*.26,-.485,-.04),side}
  })
  const turn=steer=>{
    wheel.rotation.z=-steer*.84
    wheel.updateMatrix()
    for (const {arm,elbow,side} of sleeves) {
      wrist.set(side*.19,.019,.056).applyMatrix4(wheel.matrix)
      arm.matrix.copy(span(elbow,wrist))
      arm.matrixWorldNeedsUpdate=true
    }
  }
  return {turn,right:[hand,sleeves[1].arm]}
}

function cabin(id,parts) {
  const {materials,screen}=parts
  const group=new T.Group(), trim=new Shape(), paint=new Shape(), glass=new Shape()
  // Interior dimensions are relative to the driver's eyes, not the car's center.
  group.position.fromArray(seats[id])
  const suv=id===1, cx=-seats[id][0], edge=suv?.985:.92
  const ceiling=suv?.364:.30, dash=suv?0x364352:0x272f43
  const pitch=suv?-.053:-.094, hood=suv?-.445:-.407
  paint.box(0xffffff,cx,hood-.06,-1.77,edge*2,.12,1.36,pitch)
  if (suv) paint.box(0xffffff,cx,hood,-1.77,1.25,.053,1.28,pitch)
  trim.box(black,cx,ceiling,.29,edge*2,.095,1.52)
  trim.box(dash,cx,-.694,-.958,edge*2,.68,.535)
  trim.box(black,cx,-.367,-.958,edge*2,.061,.54)
  trim.box(black,cx,-.766,1.13,edge*2,.92,.36)
  trim.box(black,cx,-1,0,edge*2,.11,2.1)
  trim.box(leather,cx,-.77,-.26,.341,.46,.99)
  trim.cyl(black,0,-.428,-.602,.063,.289,.063,12,1.16)
  for (const side of sides) {
    const x=cx+side*edge
    if (!suv) {
      trim.box(0x222634,cx+.168*side,hood+.003,-1.77,.144,.005,1.36,pitch)
      for (let i=0;i<4;i++) trim.box(black,cx+side*.75,hood+.03-i*.008,-1.534-i*.08,.183,.017,.035,pitch)
    }
    trim.rod(black,[x,-.357,-1.184],[x-side*.102,ceiling,-.422],.059,.047,10)
    trim.rod(leather,[x,-.342,.98],[x-side*.058,ceiling,.675],.129,.097,10)
    trim.box(leather,x,-.691,0,.115,.735,2.34)
    trim.box(silver,x-side*.062,-.415,-.02,.012,.019,1.46)
    trim.box(black,x-side*.092,-.555,0,.167,.071,.58)
    trim.rod(black,[x,-.346,-.816],[x+side*.153,-.229,-.814],.031,.05)
    paint.oval(0xffffff,x+side*.161,-.216,-.823,.26,.147,.112,0,-side*.54,0,24)
    trim.oval(black,x+side*.141,-.216,-.786,.241,.132,.062,0,-side*.54,0,24)
    glass.oval(0xb8d9ef,x+side*.123,-.216,-.758,.214,.11,.024,0,-side*.54,0,24)
    for (const offset of [.135,.731]) {
      const vx=cx+side*offset
      trim.box(black,vx,-.471,-.682,.202,.105,.043)
      for (let i=0;i<4;i++) trim.box(0x748297,vx,-.434-i*.024,-.655,.184,.007,.014)
    }
  }
  paint.box(0xffffff,cx,-.549,-.68,edge*2,.023,.038)
  trim.box(silver,cx,-.57,-.679,edge*2,.008,.035)
  instrument(group,trim,screen,-.328,-.639,.222,-.476)
  mesh(group,trim,materials.trim,false,false)
  mesh(group,glass,materials.windows,false,false)
  const body=mesh(group,paint,materials.paint.clone(),false,false)
  return {group,body,...steering(group,materials,parts.arms,parts.gloves)}
}

function handlebars(id,{materials,screen,arms,gloves}) {
  const group=new T.Group(), trim=new Shape(), glass=new Shape(), right=new Shape()
  const z=.239-RIDES[id].axle/2
  for (const side of sides) {
    const x=side*.311, hand=side>0 ? right : trim
    hand.add(gloves.get(side),0xffffff,pose(x,1.046,z))
    hand.add(arms,0xffffff,span(new T.Vector3(side*.36,1.157,z+.39),new T.Vector3(x,1.069,z+.056)))
    trim.rod(silver,[side*.208,1.046,z],[side*.233,1.049,z-.093],.015,.011)
    trim.rod(silver,[side*.233,1.049,z-.093],[side*.369,1.048,z-.077],.009,.007)
    trim.box(leather,side*.212,1.057,z,.055,.076,.075)
    trim.box(side>0?0xf35041:mint,side*.211,1.095,z,.032,.012,.03)
    if (id===4) glass.oval(0xb8d9ef,side*.375,1.289,-.46,.126,.11,.016,0,-side*.29,0,18)
  }
  trim.box(black,0,1.08,z,.069,.091,.059)
  instrument(group,trim,screen,id===3?1.109:1.144,z+.041,id===3?.149:.209,-.65)
  mesh(group,trim,materials.trim,false,false)
  if (id===4) mesh(group,glass,materials.windows,false,false)
  return {group,right:[mesh(group,right,materials.trim,false,false)]}
}

export class Cockpit {
  constructor(scene,materials) {
    this.materials=materials
    this.root=new T.Group()
    this.root.matrixAutoUpdate=false
    this.root.visible=false
    scene.add(this.root)
    this.models=new Map()
  }
  display(p) {
    const speed=Math.round(p.speed*3.6), bars=Math.round(p.rpm*32)
    if (speed===this.speed && bars===this.bars && this.gear===p.gear) return
    this.speed=speed
    this.bars=bars
    this.gear=p.gear
    const g=this.screen.map.image.getContext('2d')
    g.fillStyle='#071322'
    g.fillRect(0,0,512,160)
    for (let i=0;i<32;i++) {
      g.fillStyle=i>=bars?'#1e3a52':i>26?'#ff5a52':'#5cfde0'
      g.fillRect(17+i*15,13,11,19)
    }
    g.fillStyle='#fff'
    g.textAlign='right'
    g.font='italic 800 139px Condensed'
    g.fillText(String(speed).padStart(3,'0'),266,142)
    g.font='italic 900 38px Barlow'
    g.fillStyle='#57fce1'
    g.fillText('KM/H',380,135)
    g.fillStyle='#ffb535'
    g.fillRect(410,54,82,82)
    g.fillStyle='#081731'
    g.textAlign='center'
    g.font='italic 900 62px Barlow'
    g.fillText(p.gear===-1?'R':p.gear||'N',451,117)
    this.screen.map.needsUpdate=true
  }
  update(p,chassis,firstPerson,armed) {
    this.root.visible=firstPerson && p.id>=0
    if (!this.root.visible) return
    if (!this.screen) {
      this.gloves=new Map(sides.map(side=>[side,glove(side)]))
      this.arms=forearm()
      this.screen=new T.MeshBasicMaterial({map:texture(512,160,()=>{},false)})
    }
    if (!this.models.has(p.id)) this.models.set(p.id,p.id<2?cabin(p.id,this):handlebars(p.id,this))
    const model=this.models.get(p.id)
    if (this.root.children[0]!==model.group) {
      this.root.clear()
      this.root.add(model.group)
    }
    // An armed driver steers with the left hand.
    for (const part of model.right) part.visible=!armed
    this.root.matrix.copy(chassis)
    this.root.matrixWorldNeedsUpdate=true
    if (model.body) {
      model.body.material.color.setHex(p.paint)
      model.body.material.envMapIntensity=this.materials.paint.envMapIntensity
      model.turn(p.steer)
    }
    this.display(p)
  }
}
