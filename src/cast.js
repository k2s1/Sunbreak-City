import * as T from 'three'
import { clamp, mod } from './math.js'

export async function loadCast(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  const data = new DataView(await new Response(stream).arrayBuffer())
  if (data.getUint32(0,false)!==0x50414c31) throw new Error('Invalid Palma cast')
  const linear = Float32Array.from({length:256},(_,i)=>new T.Color().setScalar(i/255).convertSRGBToLinear().r)
  let at = 8
  return Array.from({length:data.getUint32(4,true)},()=>{
    const size = data.getUint32(at,true), count = data.getUint32(at+4,true)
    at += 8
    const pos = new Float32Array(size*3), normals = new Int8Array(size*3), colors = new Float32Array(size*3)
    const bones = new Uint8Array(size*4), weights = new Uint8Array(size*4)
    for (let i=0;i<size;i++,at+=16) {
      for (let k=0;k<3;k++) {
        pos[3*i+k] = data.getInt16(at+k*2,true)/16384
        normals[3*i+k] = data.getInt8(at+6+k)
        colors[3*i+k] = linear[data.getUint8(at+9+k)]
      }
      bones[4*i] = data.getUint8(at+12)
      bones[4*i+1] = data.getUint8(at+13)
      weights[4*i+1] = data.getUint8(at+14)
      weights[4*i] = 255-weights[4*i+1]
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position',new T.BufferAttribute(pos,3))
    geometry.setAttribute('normal',new T.BufferAttribute(normals,3,true))
    geometry.setAttribute('color',new T.BufferAttribute(colors,3))
    geometry.setAttribute('skinIndex',new T.BufferAttribute(bones,4))
    geometry.setAttribute('skinWeight',new T.BufferAttribute(weights,4,true))
    geometry.setIndex(new T.BufferAttribute(new Uint16Array(data.buffer,at,count),1))
    at += 2*count
    return geometry
  })
}

const down = new T.Vector3(0,-1,0), dir = new T.Vector3(), size = new T.Vector3()
const inverse = new T.Quaternion(), turn = new T.Quaternion(), angles = new T.Euler()
const local = new T.Matrix4(), tmp = new T.Matrix4()

function segment(out,body,scale,a,b,x,y,length) {
  const height = dir.subVectors(b,a).length()
  dir.normalize().applyQuaternion(inverse)
  turn.setFromUnitVectors(down,dir)
  out.copy(body).setPosition(a).multiply(tmp.makeRotationFromQuaternion(turn))
    .scale(size.set(1,height/(scale*length),1)).multiply(tmp.makeTranslation(-x,-y,0))
}

function pose(bones,person,joints,body,time) {
  const {scale,style,phase=0,face={},swimming,ride,lean=0,grip=0} = person
  const t = (person.down ? person.fell : time)+phase+style*.71
  const look = swimming ? .71 : ride ? .36 : 0
  const tilt = .033*Math.sin(t*1.45)*(1-lean)+(face.tilt||0)
  const yaw = .063*Math.sin(t*.88)*(1-lean)+(face.turn||0)
  const nod = .019*Math.sin(t*2.7)*(1-lean)+look+(face.nod||0)
  bones[0].copy(body)
  const head = bones[1].copy(body).multiply(tmp.makeTranslation(0,.55,-.046*lean))
    .multiply(tmp.makeRotationFromEuler(angles.set(nod,yaw,tilt,'YXZ'))).multiply(tmp.makeTranslation(0,-.55,0))
  const blink = Math.max(face.blink||0,clamp(1-Math.abs(mod(t,3.9)-1.2)*12))
  bones[2].copy(head).multiply(tmp.makeTranslation(0,.699,0)).scale(size.set(1,1-.945*blink,1))
    .multiply(tmp.makeTranslation(0,-.699,0))
  bones[3].copy(head).multiply(tmp.makeTranslation(0,-.006*(face.speak||0),0))
  inverse.setFromRotationMatrix(local.extractRotation(body)).invert()
  for (const side of [-1,1]) {
    const i = side<0 ? 4 : 9, j = side<0 ? 3 : 9
    const arm = .185*side, leg = .095*side
    segment(bones[i],body,scale,joints[j+3],joints[j+4],arm,.476,.264)
    // Hands on a weapon are drawn with it, gloves and all. Fold the character's own forearm away into the elbow.
    if (grip>(side<0 ? 1 : 0)) bones[i+1].makeScale(0,0,0).setPosition(joints[j+4])
    else segment(bones[i+1],body,scale,joints[j+4],joints[j+5],arm,.212,.243)
    segment(bones[i+2],body,scale,joints[j],joints[j+1],leg,0,.416)
    segment(bones[i+3],body,scale,joints[j+1],joints[j+2],leg,-.416,.406)
    bones[i+4].copy(body).setPosition(joints[j+2]).multiply(tmp.makeTranslation(-leg,.822,0))
  }
}

export class CastView {
  constructor(scene,models) {
    this.scene = scene
    this.models = models
    this.material = new T.MeshStandardMaterial({vertexColors:true,roughness:.66})
    this.material.defines.CITY_SKIN = ''
    this.actors = []
  }
  create() {
    const mesh = new T.SkinnedMesh(this.models[0],this.material)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.layers.enable(2)
    mesh.boundingSphere = new T.Sphere()
    // The game supplies absolute poses, including during tumbles. Keep the bones
    // outside the scene graph so its world-matrix pass can't reset those poses.
    const rig = new T.Skeleton(Array.from({length:14},()=>new T.Bone()))
    mesh.bind(rig,new T.Matrix4())
    this.scene.add(mesh)
    return {mesh,bones:rig.bones.map(b=>b.matrixWorld)}
  }
  begin() {
    this.count=0
  }
  draw(person,joints,body,time) {
    const {mesh,bones} = this.actors[this.count++] ??= this.create()
    mesh.geometry = this.models[person.style]
    mesh.boundingSphere.set(joints[0],1.46*person.scale)
    mesh.visible = true
    pose(bones,person,joints,body,time)
  }
  end() {
    for (let i=this.count;i<this.actors.length;i++) this.actors[i].mesh.visible = false
  }
}
