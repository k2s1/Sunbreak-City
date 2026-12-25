import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { WEAPONS } from './weapons.js'
import { clamp } from './math.js'

const UPPER = .264, LOWER = .243
// Where the forearm meets a closed hand, in the hand's own space.
const wrist = new Vector3(0,.03,.066)
export const grips = WEAPONS.map(({support,under})=>{
  const right = new Matrix4().makeRotationZ(-Math.PI/2)
  const left = under
    ? new Matrix4().makeBasis(new Vector3(0,0,-1),new Vector3(0,-1,0),new Vector3(-1,0,0))
    : new Matrix4().makeRotationZ(Math.PI/2)
  left.setPosition(...support)
  return {left,right,wrists:[left,right].map(hand=>wrist.clone().applyMatrix4(hand))}
})

const aimed = new Quaternion(), lowered = new Quaternion(), twist = new Quaternion()
const at = new Vector3(), low = new Vector3(), one = new Vector3(1,1,1), angles = new Euler()
// Weapon placement relative to the middle of the shoulders, in the character's own space.
export function holdFrame(hold,yaw,out) {
  const weapon = WEAPONS[hold.id]
  const {ready,rise,pitch,kick,reload} = hold
  angles.set(pitch+kick*.1,-yaw,0,'YXZ')
  aimed.setFromEuler(angles)
  at.fromArray(weapon.at).applyQuaternion(aimed)
  // Guns push back. A throw carries the hand forward.
  at.addScaledVector(low.set(0,0,1).applyQuaternion(aimed),kick*(weapon.thrown ? -.2 : .035))
  lowered.setFromEuler(angles.set(weapon.dip,weapon.cross,0,'YXZ'))
  at.lerp(low.fromArray(weapon.low),1-ready)
  aimed.slerp(lowered,1-ready)
  const busy = Math.sin(Math.PI*clamp(reload))
  at.y -= .06*busy+.28*(1-rise)
  aimed.multiply(twist.setFromEuler(angles.set(.3*busy-.9*(1-rise),0,.42*busy)))
  return out.compose(at,aimed,one)
}

const along = new Vector3(), side = new Vector3()
// Two-bone reach from joints[shoulder] to joints[shoulder+2]. The elbow bends toward `pole`.
export function bendArm(joints,shoulder,pole) {
  const from = joints[shoulder], elbow = joints[shoulder+1], to = joints[shoulder+2]
  const d = Math.max(.02,along.subVectors(to,from).length())
  along.divideScalar(d)
  const reach = d>UPPER+LOWER ? UPPER*d/(UPPER+LOWER) : (d*d+UPPER*UPPER-LOWER*LOWER)/(2*d)
  const out = Math.sqrt(Math.max(0,UPPER*UPPER-reach*reach))
  side.copy(pole).addScaledVector(along,-side.copy(pole).dot(along)).normalize()
  elbow.copy(from).addScaledVector(along,clamp(reach,-UPPER,d)).addScaledVector(side,d>UPPER+LOWER ? 0 : out)
}

const frame = new Matrix4(), shoulders = new Matrix4()
const poles = [new Vector3(-.5,-1,.05),new Vector3(.62,-1,.12)]
// Moves both arms of a standing skeleton onto the weapon. Joints are still in the character's own space.
export function takeAim(joints,hold,chest,yaw,step) {
  shoulders.makeTranslation(chest.x,chest.y,chest.z)
  frame.multiplyMatrices(shoulders,holdFrame(hold,yaw,shoulders2))
  frame.elements[13] += Math.abs(step)*.012*(1-hold.ready)
  hold.matrix.copy(frame)
  const {wrists} = grips[hold.id]
  const busy = Math.sin(Math.PI*clamp(hold.reload*1.15))
  for (const i of [0,1]) {
    const shoulder = i ? 12 : 6, hand = joints[shoulder+2]
    hand.copy(wrists[i]).applyMatrix4(frame)
    // The support hand fetches a fresh magazine from the belt.
    if (!i && hold.reload>0) hand.lerp(low.set(-.14,chest.y-.44,-.1),busy)
    bendArm(joints,shoulder,poles[i])
  }
}
const shoulders2 = new Matrix4()

// One-handed aim from a moving ride. The other hand stays on the bars.
export function reachOut(joints,hold,yaw) {
  const shoulder = joints[12], hand = joints[14]
  aimed.setFromEuler(angles.set(hold.pitch+hold.kick*.12,-yaw,0,'YXZ'))
  at.set(0,.02,-.47+hold.kick*.04).applyQuaternion(aimed).add(shoulder)
  hold.matrix.compose(at,aimed,one)
  hand.copy(grips[hold.id].wrists[1]).applyMatrix4(hold.matrix)
  bendArm(joints,12,poles[1])
}
