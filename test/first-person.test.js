import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, PerspectiveCamera, Vector3 } from 'three'
import { Game, makeVehicle, RIDES, STEP } from '../src/drive.js'
import { Island, DESTINATIONS, START } from '../src/island.js'
import { eyeView } from '../src/first-person.js'

const camera=()=>new PerspectiveCamera(53,16/9,.09,1600)
const direction=cam=>cam.getWorldDirection(new Vector3())
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} instead of ${b}`)
const advance=(game,seconds,keys)=>{
  for (let i=0;i<Math.round(seconds/STEP);i++) game.step(STEP,{go:1,turn:0,...keys})
}

test('walking uses the look direction, even when strafing, and look back keeps the eye in place',()=>{
  const g=new Game(new Island()), cam=camera()
  g.toggleFoot()
  const p=g.player, x=p.x, z=p.z
  const yaw=Math.PI/2
  advance(g,.4,{go:0,turn:1,view:yaw})
  near(p.x,x)
  assert.ok(p.z>z && Math.abs(p.a-yaw)>1)
  eyeView(cam,p,yaw,0,0,0)
  assert.ok(direction(cam).x>.99)
  assert.ok(cam.position.y-p.y>1.57 && cam.position.y-p.y<1.65)
  const before=cam.position.clone()
  eyeView(cam,p,yaw,Math.PI,0,0)
  assert.ok(direction(cam).x<-.99)
  assert.ok(cam.position.equals(before))
  g.jump()
  advance(g,.2,{view:yaw})
  eyeView(cam,p,yaw,0,0,0)
  assert.ok(cam.position.y>before.y+.5)
})

test('first person stays above the water when entering Laguna Pools',()=>{
  const g=new Game(new Island()), cam=camera()
  g.travel(DESTINATIONS.find(stop=>stop.name==='Laguna Pools'))
  g.toggleFoot()
  advance(g,2.5,{view:0})
  assert.ok(g.player.swimming)
  eyeView(cam,g.player,0,0,0,0)
  const overWater=cam.position.y-.125
  assert.ok(overWater>.25 && overWater<.45)
})

test('each driver faces forward from the seat, including in reverse and after a turn',()=>{
  const cam=camera()
  for (let id=0;id<RIDES.length;id++) {
    const p=makeVehicle(id,{...START,a:Math.PI/2})
    p.gear=-1
    eyeView(cam,p,p.a,0,0,0)
    assert.ok(cam.position.y>1.1 && cam.position.y<1.8)
    assert.ok(Math.abs(cam.position.x-p.x)<.35)
    if (id<2) assert.ok(cam.position.z<p.z && cam.position.z>p.z-RIDES[id].width/2)
    else near(cam.position.z,p.z)
    assert.ok(direction(cam).x>.97)
    const start=cam.position.clone()
    eyeView(cam,p,p.a,Math.PI,0,0)
    assert.ok(cam.position.equals(start))
    assert.ok(direction(cam).x<-.97)
    p.pitch=.23
    p.roll=-.33
    p.compression=-.08
    p.y=4
    p.a=-.63
    eyeView(cam,p,p.a,0,0,0)
    const lift=id<2?.52:.18
    const pivot=new Vector3(p.x,lift,p.z)
    const expected=start.sub(pivot).applyAxisAngle(new Vector3(0,1,0),Math.PI/2)
    expected.y+=p.compression
    expected.applyEuler(new Euler(p.pitch,-p.a,p.roll,'YXZ')).add(pivot)
    expected.y+=p.y
    near(cam.position.distanceTo(expected),0)
    assert.ok(direction(cam).y>0)
  }
})

test('the driver follows a ramp launch; narrow views and zoom adjust the lens, not the seat',()=>{
  const g=new Game(new Island()), cam=camera()
  g.travel(DESTINATIONS.find(stop=>stop.name==='Crash Course'))
  advance(g,3.22)
  const p=g.player
  assert.ok(!p.grounded && p.y>6)
  eyeView(cam,p,p.a,0,0,0)
  assert.ok(cam.position.y>p.y+1)
  const wide=cam.fov, at=cam.position.clone()
  cam.aspect=422/725
  eyeView(cam,p,p.a,0,0,0)
  assert.ok(cam.fov>wide)
  eyeView(cam,p,p.a,0,0,-3)
  assert.ok(cam.fov<wide && cam.position.equals(at))
})

test('looking down the sights narrows the lens and leaves the eye where it was',()=>{
  const g=new Game(new Island()), cam=camera()
  for (const foot of [false,true]) {
    if (foot) g.toggleFoot()
    const p=g.player
    eyeView(cam,p,p.a,.2,.1,0)
    const hip=cam.fov, at=cam.position.clone(), turn=cam.quaternion.clone()
    eyeView(cam,p,p.a,.2,.1,0,1)
    assert.ok(cam.fov<hip*.85 && cam.fov>40)
    assert.ok(cam.position.equals(at) && cam.quaternion.equals(turn))
  }
})
