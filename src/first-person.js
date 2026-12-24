import { Matrix4 } from 'three'
import { pose } from './geometry.js'
import { clamp } from './math.js'

export const seats=[
  [-.325,1.205,.14],[-.355,1.585,.12],[0,1.51,.19],[0,1.65,.28],[0,1.59,.25]
]
const mount=new Matrix4()

// Camera and body must rotate about the same suspension pivot on ramps and in turns.
export function vehicleFrame(out,p) {
  const lift=p.id<2?.52:.18
  return out.copy(pose(p.x,p.y+lift,p.z,p.pitch,-p.a,p.roll)).multiply(pose(0,-lift,0))
}

export function eyeView(camera,p,heading,look,tilt,zoom,aim=0) {
  const foot=p.id<0,cycle=p.id>1
  const speed=clamp(p.speed/(foot?8:55))
  if (foot) {
    const bob=p.grounded && !p.swimming ? Math.cos(p.walk*2)*.028*speed : 0
    const height=p.swimming?1.075:1.612
    camera.position.set(p.x,p.y+height+bob,p.z)
    camera.rotation.set(-.055-tilt,-heading-look,0,'YXZ')
  } else {
    const [x,y,z]=seats[p.id]
    vehicleFrame(mount,p)
    camera.position.set(x,y+p.compression,z).applyMatrix4(mount)
    camera.quaternion.setFromRotationMatrix(mount)
    camera.rotateY(-look)
    camera.rotateX(-(cycle?.201:.074)-tilt)
  }
  const widen=clamp(1.3-camera.aspect)*19
  camera.fov=clamp((foot?73:cycle?80:71)+widen+speed*5+(p.boost?4:0)+zoom*5,55,104)*(1-(foot?.28:.18)*aim)
  camera.updateProjectionMatrix()
}
