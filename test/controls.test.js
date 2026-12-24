import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { Game } from '../src/drive.js'
import { Island } from '../src/island.js'
import { Arsenal } from '../src/weapons.js'
import { Controls } from '../src/controls.js'

test('a click on a weapon slot counts while Chrome is still handing the mouse over',()=>{
  const view = new EventTarget(), canvas = new EventTarget(), sent = []
  globalThis.addEventListener = view.addEventListener.bind(view)
  globalThis.document = Object.assign(new EventTarget(),{documentElement:new EventTarget(),pointerLockElement:null})
  canvas.requestPointerLock = ()=>new Promise(()=>{})
  canvas.setPointerCapture = ()=>{ throw new DOMException('Refused','InvalidStateError') }
  const g = new Game(new Island())
  g.arsenal = new Arsenal(g)
  g.toggleFoot()
  const controls = new Controls(canvas,g,new PerspectiveCamera(),code=>sent.push(code))
  controls.targets = [{x:10,y:10,w:40,h:30,code:'Digit8'}]
  g.arsenal.select(0)
  assert.ok(controls.capture() && !controls.locked)
  for (const type of ['pointerdown','mousedown','pointerup'])
    canvas.dispatchEvent(Object.assign(new Event(type),{clientX:20,clientY:20,pointerId:1,button:0}))
  assert.deepEqual(sent,['Digit8'])
  assert.equal(controls.sample().fire,false)
})
