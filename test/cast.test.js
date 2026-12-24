import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { loadCast } from '../src/cast.js'
import { PeopleView } from '../src/people.js'
import { PLAYER } from '../src/crowd.js'

const models=await loadCast(await readFile(new URL('../src/assets/palma.bin',import.meta.url)))

test('the packed Blender cast contains sixteen human-scale meshes with valid weighted joints',()=>{
  assert.equal(models.length,16)
  for (const mesh of models) {
    const {position,normal,skinIndex,skinWeight,color}=mesh.attributes
    assert.ok(position.count>10000)
    assert.equal(mesh.index.count%3,0)
    assert.ok(mesh.index.array.every(i=>i<position.count))
    assert.ok(normal.array.some(n=>n!==0))
    assert.ok(color.array.every(n=>n>=0 && n<=1))
    mesh.computeBoundingBox()
    const height=mesh.boundingBox.max.y-mesh.boundingBox.min.y
    assert.ok(height>1.6 && height<2)
    assert.equal(new Set(skinIndex.array).size,14)
    assert.ok(skinIndex.array.every(i=>i<14))
    for(let i=0;i<position.count;i++) {
      assert.ok(Math.abs(1-skinWeight.getX(i)-skinWeight.getY(i))<1e-6)
    }
  }
})

test('pooled skinning keeps the body and hands attached in motion and reuses the same rig',()=>{
  const people=new PeopleView(new T.Scene(),models)
  const at=(actor,bone,x,y,z)=>new T.Vector3(x,y,z).applyMatrix4(actor.bones[bone])
  const states=[{}, {speed:4.2,phase:1}, {mode:'stretch'}, {wave:1}, {dance:1,phase:3.1},
    {swimming:true}, {style:PLAYER,ride:{id:3,spin:2.2,roll:-.1,pitch:.15}}]
  for (const state of states) {
    const p={x:-255,y:.08,z:1088,a:.78,style:0,scale:.98,...state}
    people.cast.begin()
    people.draw(p,1.17)
    people.cast.end()
    const [actor]=people.cast.actors
    assert.equal(actor.mesh.geometry,models[p.style])
    assert.ok(actor.bones.every(b=>b.elements.every(Number.isFinite)))
    assert.ok(at(actor,0,0,0,0).distanceTo(people.joints[0])<1e-5)
    assert.ok(at(actor,5,-.185,-.031,0).distanceTo(people.joints[8])<1e-5)
    assert.ok(at(actor,12,.095,-.822,0).distanceTo(people.joints[11])<1e-5)
  }
  assert.equal(people.cast.actors.length,1)
})
