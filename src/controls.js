import { Quaternion, Vector3 } from 'three'
import { angle, clamp, damp, mix } from './math.js'
import { eyeView } from './first-person.js'
import { trace } from './trace.js'
import { ceilingAt } from './bank.js'

const keyNames = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',
  'Space','ShiftLeft','ShiftRight','KeyB','KeyC','KeyE','KeyF','KeyH','KeyJ','KeyM','KeyP','KeyR','KeyT','KeyV','KeyN',
  'KeyU','Escape','Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0',
  'KeyQ','KeyX','KeyZ','KeyG','KeyL','KeyK','Minus','Enter'])
const pivot = new Vector3(), forward = new Vector3(), right = new Vector3(), back = new Vector3(), spot = new Vector3()
const ray = new Vector3(), chest = new Vector3(), facing = new Quaternion()
// How far past `edge` a position lies, from -1 at one border of the window to 1 at the other.
const beyond = (at,size,edge)=>{
  const k = at/size*2-1
  return Math.sign(k)*clamp((Math.abs(k)-edge)/(1-edge))
}

export class Controls {
  constructor(canvas, game, camera, action) {
    this.game = game
    this.camera = camera
    this.action = action
    this.canvas = canvas
    this.keys = new Set()
    this.mode = 0
    this.chase = 0
    this.zoom = 0
    this.look = 0
    this.tilt = 0
    this.orbit = 0
    this.drag = null
    this.paused = false
    this.talking = false
    this.pressed = null
    this.targets = []
    this.nearby = []
    // `aim` eases from the hip (0) to the sights (1) and `shoulder` from the chase camera to the aiming camera.
    // `lean` is the angle between the middle of the view and the crosshair.
    this.trigger = this.tapped = this.sights = this.left = this.pending = this.armedBefore = false
    this.aim = this.shoulder = this.back = 0
    this.reticle = {x:0,y:0}
    this.lean = [0,0]
    this.inside = false
    this.level = null
    this.cursor = null
    this.moved = this.asking = this.caught = this.borrowed = this.announce = false
    this.asked = this.misses = this.scrolled = this.scrolledAt = 0
    this.reset(true)
    game.resetView = snap => this.reset(snap)
    addEventListener('keydown',e=>{
      if (this.talking) {
        if (e.code==='Escape' && !e.isComposing) {
          e.preventDefault()
          if (!e.repeat) action(e.code)
        }
        return
      }
      if (e.altKey || e.metaKey || e.ctrlKey || !keyNames.has(e.code)) return
      if (e.code==='Escape' && this.locked) {
        this.release()
        return
      }
      if (this.paused && e.code.startsWith('Arrow')) return
      if ((e.code==='Space'||e.code==='Enter') && e.target.matches?.('button,a')) return
      e.preventDefault()
      if (e.repeat) return
      this.keys.add(e.code)
      if (e.code==='Enter' && this.armed) this.tapped = true
      action(e.code)
    })
    addEventListener('keyup',e=>this.keys.delete(e.code))
    addEventListener('blur',()=>this.release())
    document.addEventListener('mousemove',e=>{
      if (this.locked && !this.paused && !this.talking) this.pan(e.movementX,e.movementY)
    })
    document.addEventListener('pointerlockchange',()=>{
      this.asking = this.pending = false
      if (!this.locked) {
        this.borrowed = false
        this.unhand()
        return
      }
      this.caught = true
      this.misses = 0
      if (!this.wanted) this.release()
      else if (this.announce) game.notice('Mouse look  /  Esc to release')
    })
    document.addEventListener('pointerlockerror',()=>this.refused())
    canvas.addEventListener('pointerdown',e=>{
      if (this.paused || this.talking || this.locked) return
      const target = this.at(e.clientX,e.clientY)
      // Chrome refuses this while it is still handing the mouse over for aiming. The click itself still counts.
      try { canvas.setPointerCapture(e.pointerId) } catch {}
      if (target) {
        this.pressed = target.code
        return
      }
      if (this.armed) return
      this.drag = [e.clientX,e.clientY]
      action('Unlock')
    })
    canvas.addEventListener('pointermove',e=>{
      if (this.paused || this.talking || this.locked) return
      this.cursor = [e.clientX,e.clientY]
      this.moved = true
      if (!this.drag) {
        const target = this.at(e.clientX,e.clientY)
        canvas.title = target?.title || ''
        this.hover = target?.code
        return
      }
      const dx = e.clientX-this.drag[0], dy = e.clientY-this.drag[1]
      this.drag = [e.clientX,e.clientY]
      this.pan(dx,dy)
    })
    canvas.addEventListener('pointerup',e=>{
      if (this.pressed && this.at(e.clientX,e.clientY)?.code===this.pressed) action(this.pressed)
      this.pressed = null
      this.drag = null
    })
    canvas.addEventListener('pointercancel',()=>this.release())
    document.documentElement.addEventListener('mouseleave',()=>{this.moved = false})
    // Pointer events only report the first button of a chord, and aiming holds one button while pressing another.
    canvas.addEventListener('mousedown',e=>{
      if (this.paused || this.talking || !this.armed || this.pressed) return
      if (!this.locked) {
        if (!this.sights && this.at(e.clientX,e.clientY)) return
        this.cursor = [e.clientX,e.clientY]
      }
      if (e.button===2) {
        this.sights = true
        if (!this.capture() && !this.locked && game.player.id>=0) this.drag = this.cursor
      } else if (e.button===0) {
        this.left = true
        action('Unlock')
        if (this.capture()) this.pending = true
        else this.trigger = this.tapped = true
      }
    })
    addEventListener('mouseup',e=>{
      if (e.button===2) {
        this.sights = false
        if (this.armed) this.drag = null
      } else if (e.button===0) this.left = this.trigger = false
    })
    canvas.addEventListener('wheel',e=>{
      if (this.paused || this.talking) return
      if (this.armed) return this.scroll(e)
      this.zoom = clamp(this.zoom+e.deltaY*.003,this.firstPerson?-3:-1.55,this.firstPerson?2:6)
    },{passive:true})
    canvas.addEventListener('contextmenu',e=>e.preventDefault())
  }
  get firstPerson() { return this.mode===3 }
  get armed() { return !!this.game.arsenal?.armed }
  get locked() { return document.pointerLockElement===this.canvas }
  // Views that turn with the mouse. A driver in third person aims with the cursor instead.
  get wanted() { return !this.paused && !this.talking && (this.firstPerson || this.armed && this.game.player.id<0) }
  // Some browsers and embedded pages never hand over the pointer. The cursor aims there.
  get cursorOnly() { return !this.canvas.requestPointerLock || this.misses>1 && !this.caught }
  at(x,y) {
    return this.targets.find(t=>x>=t.x && x<=t.x+t.w && y>=t.y && y<=t.y+t.h)
  }
  resize(w,h) {
    this.w = w
    this.h = h
  }
  pan(dx,dy) {
    const fine = this.armed && this.locked ? (this.sights ? .0016 : .0026) : 0
    this.swing(dx*(fine||.0054),dy*(fine||.0035))
  }
  swing(yaw,pitch) {
    const foot=this.game.player.id<0
    if (foot) this.heading=angle(this.heading+yaw)
    else this.look=angle(this.look+yaw)
    const limit=this.firstPerson ? foot?1.26:.8 : foot && this.armed ? 1.1 : 0
    this.tilt=limit ? clamp(this.tilt+pitch,-limit,limit) : clamp(this.tilt+pitch,-.24,.48)
    this.level=null
    this.orbit=1.14
  }
  // One swipe or notch changes one weapon, however long a trackpad keeps scrolling afterwards.
  // Mouse wheels on a Mac report fractional steps of only a few pixels, so just whole-pixel swipes need a minimum length.
  scroll(e) {
    if (e.timeStamp-this.scrolledAt>130) this.scrolled = 0
    this.scrolledAt = e.timeStamp
    const enough = e.deltaMode || !Number.isInteger(e.deltaY) ? 0 : 40
    if (this.scrolled===Infinity) return
    this.scrolled += e.deltaY
    if (!e.deltaY || Math.abs(this.scrolled)<=enough) return
    this.game.arsenal.cycle(Math.sign(this.scrolled))
    this.scrolled = Infinity
  }
  mouseLook() {
    if (!this.firstPerson && !this.wanted) return this.game.notice('Press G for first person')
    if (this.locked) return this.release()
    this.pressed=this.drag=null
    this.request(true)
  }
  // Takes the pointer for aiming. Returns true while the browser is deciding.
  capture() {
    if (!this.armed || !this.wanted || this.locked || this.cursorOnly) return false
    if (!this.asking) {
      this.borrowed = true
      this.request(false)
    }
    return this.asking
  }
  request(announce) {
    this.announce = announce
    this.asking = true
    this.asked = performance.now()
    try { this.canvas.requestPointerLock()?.catch?.(()=>this.refused()) }
    catch { this.refused() }
  }
  refused() {
    if (!this.asking) return
    this.asking = this.borrowed = false
    this.misses++
    if (this.announce) this.game.notice(this.armed ? 'Move the mouse to aim' : 'Drag to look around')
    // The click that asked for the pointer still counts as a shot.
    if (this.pending) {
      this.tapped = true
      this.trigger = this.left
    }
    this.pending = false
  }
  unhand() {
    this.drag = null
    this.trigger = this.tapped = this.sights = this.left = this.pending = this.moved = false
  }
  release() {
    if (this.locked) document.exitPointerLock()
    this.keys.clear()
    this.pressed = null
    this.unhand()
  }
  reset(snap) {
    const p = this.game.player
    if (snap || this.firstPerson) {
      this.heading = p.a
      this.y = p.y
      this.fov = 53
      this.distance = 0
      this.look = this.tilt = 0
      this.level = null
    }
    if (snap) this.shoulder = 0
    this.orbit = 0
  }
  sample() {
    const k = this.keys
    const fire = this.trigger || this.tapped || k.has('Enter')
    this.tapped = false
    return {
      go:Number(k.has('KeyW')||k.has('ArrowUp'))-Number(k.has('KeyS')||k.has('ArrowDown')),
      turn:Number(k.has('KeyD')||k.has('ArrowRight'))-Number(k.has('KeyA')||k.has('ArrowLeft')),
      hand:k.has('Space'),boost:k.has('ShiftLeft')||k.has('ShiftRight'),view:this.heading,fire,aim:this.sights,
      use:k.has('KeyE')
    }
  }
  setFirst(first,announce=true) {
    if (first!==this.firstPerson) this.switchView(first?3:this.chase,announce)
  }
  cycle() {
    this.switchView((this.mode+1)%4,true)
  }
  switchView(mode,announce) {
    this.mode=mode
    if (!this.firstPerson) this.chase=mode
    if (this.locked && !this.wanted) document.exitPointerLock()
    this.distance=this.orbit=this.shoulder=0
    this.zoom = this.look = this.tilt = 0
    this.level=null
    this.fov=53
    this.capture()
    if (announce) this.game.notice(['Chase camera','Wide camera','Close camera',this.armed ? 'First person' : 'First person  /  Drag or L to look'][this.mode])
  }
  avoid(x,z,sx,sz,requested) {
    let distance = requested
    for (const obj of this.game.island.solid.near(x,z,requested,this.nearby)) {
      // The camera looks over counters and tables.
      if (obj.kind==='ramp' || obj.h<1.6 || !obj.w && obj.kind !== 'guard' && obj.kind !== 'kiosk') continue
      const w = (obj.w || obj.radius*2) * .5 + .3
      const d = (obj.d || obj.radius*2) * .5 + .3
      const tx = (obj.x-x)/(sx||.00001), tz = (obj.z-z)/(sz||.00001)
      const hx = w/Math.abs(sx||.00001), hz = d/Math.abs(sz||.00001)
      const near = Math.max(tx-hx,tz-hz), far = Math.min(tx+hx,tz+hz)
      if (near<far && near>0 && near<distance) distance = Math.max(.31,near-.15)
    }
    return distance
  }
  // How far the camera can move from a point before it gets too close to a wall.
  room(from,dir,reach) {
    const hit = trace(this.game,from,dir,reach+.7,{solid:true})
    if (!hit) return reach
    return clamp(hit.t-.2/Math.max(.3,Math.abs(dir.x*hit.nx+dir.y*hit.ny+dir.z*hit.nz)),0,reach)
  }
  update(dt) {
    const {player:p,arsenal} = this.game
    const foot = p.id===-1, {armed} = this
    if (this.asking && performance.now()-this.asked>700) this.refused()
    if (armed!==this.armedBefore) this.equip(armed,foot)
    this.aim = damp(this.aim,armed && this.sights && !(arsenal.reloading>0) ? 1 : 0,15,dt)
    this.orbit -= dt
    this.point(dt,armed,foot)
    if (!this.drag && !this.locked && this.orbit<=0) {
      this.look = damp(this.look,0,4.3,dt)
      if (!foot) this.tilt = damp(this.tilt,0,4.3,dt)
    }
    if (this.level!==null) {
      this.tilt = damp(this.tilt,this.level,10,dt)
      if (Math.abs(this.tilt-this.level)<.002) this.level = null
    }
    this.inside = false
    if (this.firstPerson) this.throughEyes(p,foot,armed)
    else {
      this.follow(dt,p,foot)
      this.shoulder = damp(this.shoulder,armed && foot ? 1 : 0,9,dt)
      if (this.shoulder<.002) this.shoulder = this.back = 0
      else this.overShoulder(dt,p)
    }
    if (armed) this.sightline(p,foot)
  }
  // Drawing and holstering hand the mouse and the camera angle over.
  equip(armed,foot) {
    this.armedBefore = armed
    this.drag = null
    if (!armed) {
      if (this.locked && (this.borrowed || !this.firstPerson)) document.exitPointerLock()
      this.unhand()
    }
    if (!this.firstPerson && foot) this.level = armed ? .04 : 0
  }
  // Places the crosshair: in the middle while the mouse is captured, otherwise under the cursor.
  point(dt,armed,foot) {
    const {w,h,cursor,canvas} = this, free = !this.locked && !this.asking && cursor
    const target = free && this.at(...cursor)
    if (free && !this.drag) this.hover = target?.code
    else if (!free) this.hover = undefined
    const style = target ? 'pointer' : armed ? 'none' : ''
    if (canvas.style.cursor!==style) canvas.style.cursor = style
    if (!armed) return
    const turning = foot || this.firstPerson
    // Drivers in third person start above their own ride.
    this.reticle.x = free ? cursor[0] : w/2
    this.reticle.y = free ? cursor[1] : h*(turning ? .5 : .4)
    if (free && turning && this.moved && !target) {
      const yaw = beyond(cursor[0],w,.62)*2.6*dt, pitch = beyond(cursor[1],h,.7)*1.4*dt
      if (yaw || pitch) this.swing(yaw,pitch)
    }
  }
  throughEyes(p,foot,armed) {
    const {camera,game} = this
    if (!foot) this.heading=p.a
    const look=this.look+(this.keys.has('KeyB')?Math.PI:0)
    this.yaw=this.heading+look
    this.y=p.y
    eyeView(camera,p,this.heading,look,this.tilt-(armed ? game.arsenal.recoil : 0),this.zoom,this.aim)
    if (armed) camera.rotateZ(Math.sin(game.time*72)*game.jolt*.022)
  }
  follow(dt,p,foot) {
    const {jolt} = this.game
    const bike = p.id>1
    if (!foot) this.heading += angle(p.a-this.heading)*(1-Math.exp(-(p.drift?4.8:8.3)*dt))
    const yaw = this.heading+this.look+(this.keys.has('KeyB') ? Math.PI : 0)+(foot ? 0 : .078*clamp(1-p.speed/10))
    this.yaw = yaw
    const widen = clamp((1.53-this.camera.aspect)*.62,0,.73)
    const distance = Math.max(foot ? 2.3 : bike ? 4.1 : 6.22,((foot ? 4.08 : bike ? 5.78 : 7.98)+[0,2.32,-1.38][this.mode]+this.zoom)*(1+widen)+p.speed*.012)
    const sx = -Math.sin(yaw), sz = Math.cos(yaw)
    const target = this.avoid(p.x,p.z,sx,sz,distance)
    this.distance = this.distance ? Math.min(target,damp(this.distance,target,6,dt)) : target
    const d = this.distance
    const cut = clamp(1-d/distance)
    const y0 = foot ? 1.14 : bike ? .99 : 1.08
    const height = (foot ? 1.19 : bike ? 1.98 : p.id===1 ? 2.56 : 2.15)+[0,1.89,-.64][this.mode]
    this.y = damp(this.y,p.y,13,dt)
    // The aiming camera looks much further up and down than the chase camera may move.
    const tilt = clamp(this.tilt,-.24,.48)
    const x = p.x+sx*d, z = p.z+sz*d
    const roof = Math.min(ceilingAt(p.x,p.z),ceilingAt(x,z))-.35
    const y = Math.min(roof,Math.max(this.game.island.ground(x,z)+.52,this.y+y0+height+tilt*d+cut*.47))
    const pitch = Math.atan2(y-this.y-y0,d)-(foot ? .093 : .078)
    const camera = this.camera
    camera.position.set(x,y+Math.sin(this.game.time*83)*jolt*.18,z)
    camera.rotation.set(-pitch,-yaw,clamp(p.roll*.059,-.023,.023)+Math.sin(this.game.time*72)*jolt*.024,'YXZ')
    this.fov = damp(this.fov,(foot ? 57 : 53)+clamp(p.speed*.186,0,11)+(p.boost?6:0),5.3,dt)
    camera.fov = this.fov*(foot ? 1 : 1-.18*this.aim)
    camera.updateProjectionMatrix()
  }
  // Aiming camera beside the player's right shoulder, blended with the chase camera while a weapon comes out.
  overShoulder(dt,p) {
    const {camera,game,yaw,aim,shoulder} = this, {island,arsenal,jolt,time} = game
    const widen = clamp((1.53-camera.aspect)*.62,0,.73)
    const pitch = arsenal.recoil-this.tilt-.03
    forward.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch))
    right.set(Math.cos(yaw),0,Math.sin(yaw))
    pivot.set(p.x,this.y+1.5,p.z)
    pivot.addScaledVector(right,this.room(pivot,right,mix(.56,.46,aim)*(1-widen*.35)))
    pivot.y += .16
    let reach = this.room(pivot,back.copy(forward).negate(),(2.75+[0,1.3,-.7][this.mode])*(1-.42*aim))
    // Looking up lowers the camera. It moves closer instead of sinking into the ground.
    if (forward.y>0) for (let i=0;i<2;i++) {
      const floor = island.ground(pivot.x+back.x*reach,pivot.z+back.z*reach)+.35
      reach = Math.min(reach,Math.max(0,(pivot.y-floor)/forward.y))
    }
    this.back = this.back ? Math.min(reach,damp(this.back,reach,8,dt)) : reach
    spot.copy(pivot).addScaledVector(back,this.back)
    this.inside = shoulder>.5 && spot.distanceTo(chest.set(p.x,p.y+1.55,p.z))<.62
    spot.y += Math.sin(time*83)*jolt*.14
    camera.position.lerp(spot,shoulder)
    facing.copy(camera.quaternion)
    camera.rotation.set(pitch,-yaw,Math.sin(time*72)*jolt*.024,'YXZ')
    camera.quaternion.slerp(facing,1-shoulder)
    camera.fov = mix(camera.fov,mix(57+clamp(p.speed*.186,0,4),45,aim)*(1+widen*.28),shoulder)
    camera.updateProjectionMatrix()
  }
  // Tells the weapons what the crosshair points at.
  sightline(p,foot) {
    const {camera,reticle,lean} = this, half = Math.tan(camera.fov*Math.PI/360)
    const x = (reticle.x/this.w*2-1)*half*camera.aspect, y = (1-reticle.y/this.h*2)*half
    lean[0] = Math.atan(x)
    lean[1] = Math.atan(y)
    camera.updateMatrixWorld()
    ray.set(x,y,-1).normalize().applyQuaternion(camera.quaternion)
    const ahead = chest.set(p.x,p.y+(foot ? 1.42 : 1.3),p.z).sub(camera.position).dot(ray)+.25
    this.game.arsenal.look(camera.position,ray,this.firstPerson ? 0 : Math.max(.01,ahead))
  }
}
