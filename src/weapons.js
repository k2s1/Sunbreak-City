import { Matrix4, Vector3 } from 'three'
import { TAU, clamp, damp, dist2, heading, random } from './math.js'
import { trace } from './trace.js'
import { vehicleFrame } from './first-person.js'

// Weapon space: the origin is the trigger hand, the barrel points along -z and up is +y.
// `at` and `low` place the trigger hand relative to the middle of the shoulders.
export const WEAPONS = [
  {
    name:'Coral 9',type:'Pistol',size:15,rate:.15,hold:.27,reload:1.15,damage:52,dent:7,spread:.007,range:120,
    kick:.62,climb:.013,push:4.2,loud:40,side:true,muzzle:[0,.083,-.156],
    at:[.022,.025,-.5],low:[.13,-.37,-.3],dip:-.92,cross:.34,twist:0,support:[.004,-.014,-.006]
  },
  {
    name:'Riptide',type:'SMG',size:32,rate:.074,reload:1.45,damage:26,dent:4.6,spread:.019,range:92,
    kick:.3,climb:.0062,push:3.2,loud:44,side:true,muzzle:[0,.078,-.352],
    at:[.09,-.052,-.31],low:[.13,-.3,-.23],dip:-.7,cross:.6,twist:.2,support:[0,.028,-.2],under:true
  },
  {
    name:'Breaker 12',type:'Shotgun',size:7,rate:.7,reload:2.05,damage:17,dent:4.4,spread:.05,range:52,pellets:9,
    kick:1.35,climb:.04,push:7.2,loud:56,muzzle:[0,.086,-.645],
    at:[.102,-.068,-.232],low:[.14,-.27,-.2],dip:-.62,cross:.66,twist:.34,support:[0,.034,-.315],under:true
  },
  {
    name:'Tradewind',type:'Rifle',size:30,rate:.106,reload:1.8,damage:38,dent:9,spread:.0075,range:190,
    kick:.42,climb:.0074,push:4.8,loud:58,muzzle:[0,.076,-.7],
    at:[.1,-.066,-.226],low:[.14,-.27,-.2],dip:-.62,cross:.66,twist:.34,support:[0,.03,-.31],under:true
  },
  {
    name:'Sunburst',type:'Bazooka',size:1,rate:.42,reload:1.5,range:330,rocket:true,
    kick:1.7,climb:.052,loud:62,muzzle:[0,.137,-.76],
    at:[.205,-.026,-.2],low:[.212,-.034,-.16],dip:.26,cross:.05,twist:.1,support:[0,-.004,-.2]
  },
  {
    // `hold` keeps a pressed button from emptying the pouch.
    name:'Barnacle',type:'Sticky bomb',size:5,rate:.5,hold:Infinity,reload:1.6,range:44,thrown:true,
    kick:.8,climb:.006,side:true,muzzle:[0,.06,-.03],
    at:[.13,-.09,-.36],low:[.12,-.31,-.29],dip:-.35,cross:.3,twist:0,support:[-.052,.022,-.012]
  }
]
export const BOMB = WEAPONS.findIndex(w=>w.thrown)
export const BLAST = 8.6
// How many bombs can be out at once, how fast they are thrown, and how quickly they fall.
export const MOST = 6
const THROW = 17, FALL = 15
const CHEST = 1.42, FUSE = 1.6
const start = new Vector3(), dir = new Vector3(), end = new Vector3(), line = new Vector3()
const across = new Vector3(), above = new Vector3(), up = new Vector3(0,1,0)
const mount = new Matrix4(), gap = new Vector3()

export class Arsenal {
  constructor(game) {
    this.game = game
    this.rng = random(90210)
    this.current = -1
    this.last = 0
    this.ammo = WEAPONS.map(w=>w.size)
    this.rockets = []
    this.bombs = []
    this.burning = []
    this.eye = new Vector3(0,CHEST,0)
    this.ray = new Vector3(0,0,-1)
    this.near = 0
    this.target = new Vector3()
    this.over = this.locked = null
    this.yaw = this.pitch = 0
    this.mark = null
    this.introduced = false
    // Shared with the character pose and the weapon model.
    this.hold = {id:0,ready:0,rise:0,yaw:0,pitch:0,kick:0,reload:0,matrix:new Matrix4(),
      wrists:[new Vector3(),new Vector3()],elbows:[new Vector3(),new Vector3()]}
    this.rest()
  }
  get armed() { return this.current>=0 }
  get weapon() { return WEAPONS[this.current] }
  // Half the angle that shots scatter over.
  get spread() {
    return this.weapon.spread*(1+this.bloom*.9)*(this.aiming ? .45 : 1)+(this.game.player.speed>5 ? .009 : 0)
  }
  // The way the body turns to shoot. Undefined leaves the character free to run in any direction.
  get facing() { return this.armed && (this.aiming || this.hot>0) ? this.yaw : undefined }
  rest() {
    this.cool = this.swap = this.reloading = this.queued = 0
    this.hot = this.bloom = this.recoil = 0
    this.since = 9
    this.pulled = this.aiming = false
    this.hold.kick = this.hold.rise = this.hold.ready = this.hold.reload = 0
  }
  select(index) {
    const {game} = this, weapon = WEAPONS[index]
    if (!weapon) return
    if (index===this.current) return this.holster()
    const p = game.player
    if (p.id>=0 && !weapon.side) {
      if (p.speed>9 || !p.grounded) return game.notice(`Slow down to use the ${weapon.name}`)
      game.toggleFoot()
      if (game.player.id>=0) return
    }
    if (game.player.swimming) return game.notice('Leave the water to use weapons')
    this.current = this.last = index
    this.rest()
    this.swap = .24
    this.hold.id = index
    game.crowd?.partWays()
    game.effects('draw',game.player,index)
    if (weapon.thrown && !this.taught) game.notice(`${weapon.name}  /  Click to throw, K to set it off`)
    else game.notice(this.introduced || weapon.thrown ? weapon.name : `${weapon.name}  /  Click to fire, right-click to aim`)
    this.introduced ||= !weapon.thrown
  }
  cycle(step) {
    const allowed = WEAPONS.map((w,i)=>i).filter(i=>this.game.player.id<0 || WEAPONS[i].side)
    const at = allowed.indexOf(this.armed ? this.current : this.last)
    this.select(allowed[(at+step+allowed.length)%allowed.length])
  }
  toggle() {
    if (this.armed) this.holster()
    else this.select(this.game.player.id<0 || WEAPONS[this.last].side ? this.last : 0)
  }
  holster(text) {
    if (!this.armed) return
    this.current = -1
    this.rest()
    this.game.effects('holster',this.game.player)
    if (text) this.game.notice(text)
  }
  // Whatever was thrown is taken away along with the rest.
  refill() {
    this.ammo = WEAPONS.map(w=>w.size)
    this.bombs = []
  }
  reload() {
    if (!this.armed || this.reloading>0 || this.ammo[this.current]===this.weapon.size) return
    this.reloading = this.weapon.reload
    this.game.effects('reload',this.game.player,this.current)
  }
  // The camera reports where it looks from. `near` is where the shooter stands along that line,
  // so nothing between the camera and the player can be hit.
  look(from,ray,near=0) {
    this.eye.copy(from).sub(this.game.player)
    this.ray.copy(ray)
    this.near = near
    if (this.armed) this.sight()
  }
  sight() {
    const {game,weapon,ray} = this, p = game.player
    start.copy(this.eye).add(p).addScaledVector(ray,this.near)
    const hit = trace(game,start,ray,weapon.range,{skip:p})
    this.over = hit?.kind
    this.locked = hit?.kind==='car' ? hit.obj : null
    this.target.copy(start).addScaledVector(ray,hit?.t ?? weapon.range)
    const dx = this.target.x-p.x, dz = this.target.z-p.z, flat = Math.hypot(dx,dz)
    const close = flat<1.5
    this.yaw = close ? heading(ray.x,ray.z) : heading(dx,dz)
    this.pitch = clamp(close ? Math.asin(clamp(ray.y,-1,1)) : Math.atan2(this.target.y-p.y-CHEST,flat),-1.15,1.15)
  }
  update(dt,keys) {
    const {game,hold} = this
    this.burn(dt)
    this.fly(dt)
    this.stick(dt)
    const p = game.player
    if (!this.armed) return
    if (p.swimming) return this.holster('Weapons stay dry  /  Leave the water to use them')
    const {weapon} = this, i = this.current
    for (const timer of ['cool','swap','queued','hot']) this[timer] = Math.max(0,this[timer]-dt)
    this.since += dt
    this.bloom = Math.max(0,this.bloom-dt*1.4)
    this.recoil = damp(this.recoil,0,8,dt)
    this.aiming = !!keys.aim
    const pulled = !!keys.fire
    // A click between two shots still counts once the weapon is ready again.
    if (pulled && !this.pulled) this.queued = .26
    this.pulled = pulled
    if (this.reloading>0) {
      this.reloading -= dt
      if (this.reloading<=0) this.ammo[i] = weapon.size
    } else if (!this.ammo[i] && this.cool<=0) this.reload()
    const ready = this.swap<=0 && this.cool<=0 && this.reloading<=0 && this.ammo[i]>0
    if (ready && (this.queued>0 || pulled && this.since>=(weapon.hold??weapon.rate))) this.fire()
    hold.ready = damp(hold.ready,p.id>=0 || this.aiming || this.hot>0 ? 1 : 0,this.hot>1.2 ? 34 : 11,dt)
    hold.rise = damp(hold.rise,1,15,dt)
    hold.kick = damp(hold.kick,0,13,dt)
    hold.reload = this.reloading>0 ? 1-this.reloading/weapon.reload : 0
    hold.pitch = this.pitch
    hold.yaw = this.yaw
  }
  fire() {
    const {game,weapon,hold,ray,rng} = this, p = game.player
    if (weapon.thrown && this.bombs.length>=MOST) {
      this.queued = 0
      return game.notice(`${MOST} bombs are out  /  K to set them off`)
    }
    this.sight()
    this.ammo[this.current]--
    this.cool = weapon.rate
    this.since = this.queued = 0
    this.hot = 1.5
    hold.kick = Math.min(1.8,hold.kick+weapon.kick)
    this.recoil = Math.min(.12,this.recoil+weapon.climb*(this.aiming ? .7 : 1))
    const seated = p.id>=0
    start.copy(this.eye).add(p)
    const eye = start.clone().addScaledVector(ray,this.near)
    // Third person fires from the chest. In first person the shot leaves the eye it was aimed from.
    const from = this.near>0 ? new Vector3(p.x,p.y+(seated ? 1.3 : CHEST),p.z) : eye.clone()
    if (weapon.rocket) this.launch(from,p)
    else if (weapon.thrown) this.toss(from,p)
    else {
      const wide = this.spread
      across.crossVectors(ray,up).normalize()
      above.crossVectors(across,ray)
      const ends = []
      for (let n=0;n<(weapon.pellets||1);n++) {
        const r = wide*Math.sqrt(rng()), a = rng()*TAU
        dir.copy(ray).addScaledVector(across,r*Math.cos(a)).addScaledVector(above,r*Math.sin(a)).normalize()
        ends.push(this.shoot(eye,from,p))
      }
      game.effects('gun',{x:from.x,y:from.y,z:from.z,a:this.yaw},this.current,ends)
    }
    // Holding the trigger opens the spread fully after about a second, whatever the fire rate.
    this.bloom = Math.min(1,this.bloom+weapon.rate*2.2)
    if (weapon.loud) this.alarm(p,weapon.loud,6.5)
  }
  shoot(eye,from,p) {
    const {game,weapon} = this
    let hit = trace(game,eye,dir,weapon.range,{skip:p})
    end.copy(eye).addScaledVector(dir,hit?.t ?? weapon.range)
    line.subVectors(end,from)
    const length = line.length()
    line.divideScalar(length||1)
    // The crosshair may see past a corner that the barrel can't.
    if (this.near>0 && length>.1 && line.dot(dir)>0) {
      const block = trace(game,from,line,length-.04,{skip:p})
      if (block) {
        hit = block
        end.set(hit.x,hit.y,hit.z)
      }
    }
    if (hit) this.land(hit,length)
    this.nick(eye,end)
    return {x:end.x,y:end.y,z:end.z}
  }
  // A bullet that passes through a bomb sets it off.
  nick(eye,end) {
    line.subVectors(end,eye)
    const length = line.length()
    line.divideScalar(length||1)
    for (const bomb of this.bombs) {
      gap.subVectors(bomb,eye)
      const along = gap.dot(line)
      if (along<0 || along>length+.3 || gap.addScaledVector(line,-along).length()>.15) continue
      bomb.fuse ||= .01
      this.confirm('hit')
    }
  }
  land(hit,length) {
    const {game,weapon} = this
    const fade = weapon.pellets ? clamp(1.25-length/weapon.range,.25,1) : 1
    if (hit.kind==='person') {
      const push = weapon.push*fade
      const fell = game.crowd.strike(game,hit.obj,weapon.damage*fade,{vx:dir.x*push,vz:dir.z*push,speed:push,lift:.15,topple:true})
      this.confirm(fell ? 'down' : 'hit')
      const {duty} = hit.obj
      if (fell) game.award(duty ? 'Officer down' : 'Takedown',100,duty ? .9 : .5)
      else game.report(duty ? .3 : .1)
    } else if (hit.kind==='car') {
      this.confirm('hit')
      this.dent(hit.obj,weapon.dent*fade)
    } else if (hit.kind==='prop' && hit.obj.points) {
      this.confirm('hit')
      game.break(hit.obj,{vx:dir.x*9,vz:dir.z*9},true)
      return
    }
    game.effects('impact',hit,hit.kind)
  }
  confirm(kind) {
    // One shotgun blast can wound several people. Keep the most important result on the crosshair.
    if (this.mark?.kind==='down' && kind!=='down' && this.game.time-this.mark.at<.05) return
    this.mark = {kind,at:this.game.time}
  }
  launch(from,p) {
    const {game,target,weapon} = this
    dir.subVectors(target,from)
    if (dir.lengthSq()<2) dir.copy(this.ray)
    dir.normalize()
    game.effects('launch',{x:from.x,y:from.y,z:from.z,a:this.yaw,dir:dir.clone()})
    const wall = trace(game,from,dir,.95,{skip:p})
    const rocket = {x:from.x,y:from.y,z:from.z,dir:dir.clone(),speed:24,left:weapon.range,owner:p,born:game.time,seek:this.locked}
    if (wall) return this.burst(rocket,wall)
    rocket.x += dir.x*.9
    rocket.y += dir.y*.9
    rocket.z += dir.z*.9
    this.rockets.push(rocket)
  }
  fly(dt) {
    const {game} = this
    this.rockets = this.rockets.filter(rocket=>{
      rocket.speed = Math.min(66,rocket.speed+105*dt)
      this.guide(rocket,dt)
      const step = rocket.speed*dt
      const hit = trace(game,rocket,rocket.dir,step,{skip:game.time-rocket.born<.4 ? rocket.owner : null})
      rocket.left -= step
      if (hit || rocket.left<=0) {
        this.burst(rocket,hit)
        return false
      }
      rocket.x += rocket.dir.x*step
      rocket.y += rocket.dir.y*step
      rocket.z += rocket.dir.z*step
      return true
    })
  }
  // Rockets bend gently toward the car that was in the crosshair, enough to catch one that is driving past.
  guide(rocket,dt) {
    const {seek,dir:course} = rocket
    if (!seek || seek.wreck) return
    line.set(seek.x-rocket.x,seek.y+.6-rocket.y,seek.z-rocket.z)
    const time = line.length()/rocket.speed
    line.x += seek.vx*time
    line.z += seek.vz*time
    line.normalize()
    const off = Math.acos(clamp(line.dot(course),-1,1))
    if (off>.9) rocket.seek = null
    else if (off>.001) course.lerp(line,Math.min(1,1.9*dt/off)).normalize()
  }
  // Thrown in an arc that ends where the crosshair points, as long as that is within reach.
  toss(from,p) {
    const {game,rng} = this
    dir.subVectors(this.target,from)
    const d = dir.length()
    if (d<.05) dir.copy(this.ray)
    // A throw from a moving ride leaves that much faster.
    const speed = THROW+Math.max(0,(p.vx*dir.x+p.vz*dir.z)/Math.max(d,.05)), time = clamp(d/speed,.05,1.5)
    dir.divideScalar(time).clampLength(0,speed+5)
    this.bombs.push({x:from.x,y:from.y,z:from.z,vx:dir.x,vy:dir.y+FALL*time/2,vz:dir.z,nx:0,ny:1,nz:0,turn:rng()*TAU,
      born:game.time,owner:p.id<0 ? null : p,stuck:false,host:null,spot:null,fuse:0})
    game.effects('throw',{x:from.x,y:from.y,z:from.z,a:this.yaw})
  }
  // Moves bombs in the air, carries along the ones on vehicles, and counts down the ones that were set off.
  stick(dt) {
    const {game,bombs} = this
    if (!bombs.length) return
    const p = game.player
    let rides
    this.bombs = bombs.filter(bomb=>{
      const {host} = bomb
      if (dist2(bomb,p)>260**2) return false
      if (!bomb.stuck) return this.drift(bomb,dt)
      if (host?.kind) {
        // Whatever it was stuck to is gone, so it drops.
        if (host.broken) Object.assign(bomb,{stuck:false,host:null,vx:0,vy:0,vz:0,owner:null})
      } else if (host) {
        rides ??= this.vehicles()
        if (!rides.includes(host)) return false
        this.carry(bomb)
      }
      return true
    })
    const due = this.bombs.filter(bomb=>bomb.fuse>0 && (bomb.fuse-=dt)<=0)
    this.bombs = this.bombs.filter(bomb=>!due.includes(bomb))
    for (const {x,y,z,nx,ny,nz} of due) this.explode(x+nx*.32,y+ny*.32,z+nz*.32)
  }
  drift(bomb,dt) {
    const {game} = this
    dir.set(bomb.vx,bomb.vy,bomb.vz)
    const speed = dir.length(), step = speed*dt
    dir.divideScalar(speed||1)
    const hit = speed>.01 ? trace(game,bomb,dir,step+.03,{skip:game.time-bomb.born<.4 ? bomb.owner : null}) : null
    bomb.vy -= FALL*dt
    bomb.turn += dt*7
    if (!hit) {
      bomb.x += dir.x*step
      bomb.y += dir.y*step
      bomb.z += dir.z*step
      return bomb.y>-3
    }
    if (hit.kind==='water') {
      game.effects('impact',hit,'water')
      return false
    }
    if (hit.kind==='person') {
      // It only sticks to hard things.
      const into = bomb.vx*hit.nx+bomb.vz*hit.nz
      Object.assign(bomb,{vx:(bomb.vx-2*into*hit.nx)*.22,vy:Math.min(bomb.vy,1)*.4,vz:(bomb.vz-2*into*hit.nz)*.22})
      return true
    }
    Object.assign(bomb,{x:hit.x,y:hit.y,z:hit.z,nx:hit.nx,ny:hit.ny,nz:hit.nz,stuck:true,host:hit.obj})
    if (hit.kind==='car') {
      const car = hit.obj, s = Math.sin(car.a), c = Math.cos(car.a), dx = hit.x-car.x, dz = hit.z-car.z
      bomb.spot = {at:new Vector3(dx*c+dz*s,hit.y-car.y,dz*c-dx*s),out:new Vector3(hit.nx*c+hit.nz*s,hit.ny,hit.nz*c-hit.nx*s)}
    }
    game.effects('stick',bomb,hit.kind)
    return true
  }
  carry(bomb) {
    vehicleFrame(mount,bomb.host)
    const {x,y,z} = line.copy(bomb.spot.at).applyMatrix4(mount)
    const {x:nx,y:ny,z:nz} = gap.copy(bomb.spot.out).transformDirection(mount)
    Object.assign(bomb,{x,y,z,nx,ny,nz})
  }
  // Everything that was thrown goes off, one after the other.
  detonate() {
    const {game} = this, live = this.bombs.filter(bomb=>!(bomb.fuse>0))
    if (!live.length) return game.notice(this.bombs.length ? 'Any moment now' : 'No sticky bombs out there')
    live.forEach((bomb,i)=>{bomb.fuse = .14+i*.12})
    this.taught = true
    game.effects('trigger',game.player)
  }
  burst({x,y,z},hit) {
    if (hit?.obj && hit.kind==='car' && hit.obj!==this.game.player) this.confirm('down')
    if (!hit) return this.explode(x,y,z)
    this.explode(hit.x+hit.nx*.35,hit.y+hit.ny*.35,hit.z+hit.nz*.35)
  }
  vehicles() {
    const {traffic,parked,player} = this.game
    return [...(traffic?.cars || []),...(parked ? [parked] : []),...(player.id>=0 ? [player] : [])]
  }
  dent(car,amount) {
    const {game,rng} = this
    if (car.wreck) return
    car.damage = clamp(car.damage+amount,0,100)
    car.shot = true
    if (car===game.player) return
    if (car!==game.parked) game.report(car.police ? .16 : .06)
    if (car.damage<100) return
    if (car.fuse>0) {
      car.fuse -= .22
      return
    }
    car.fuse = FUSE+rng()*.8
    this.burning.push(car)
    game.effects('fire',car,car.fuse)
    this.alarm(car,16,5)
  }
  burn(dt) {
    if (!this.burning.length) return
    const present = this.vehicles()
    this.burning = this.burning.filter(car=>!car.wreck && present.includes(car))
    for (const car of [...this.burning]) {
      if ((car.fuse-=dt)>0) continue
      const own = car===this.game.parked
      this.destroy(car)
      this.explode(car.x,car.y+.55,car.z,car)
      if (own) this.game.notice('Your ride blew up  /  V for a new one')
    }
  }
  destroy(car) {
    const {game,rng} = this
    const patrol = car.police
    if (car===game.parked) {
      game.parked = null
      game.traffic?.adopt(car)
    } else game.award(patrol ? 'Patrol car wrecked' : 'Kaboom!',patrol ? 500 : 300,patrol ? 1.1 : .75)
    Object.assign(car,{wreck:true,police:false,disabled:true,shot:false,fuse:0,damage:100,brake:false,boost:false,retire:0,
      vy:6+rng()*2.4,air:.01,rolling:rng.range(-2.4,2.4),pitching:rng.range(-1.3,1.3)})
    game.effects('fire',car,13)
  }
  explode(x,y,z,source=null) {
    const {game,rng} = this
    const p = game.player, at = {x,y,z}
    const reach = (tx,ty,tz)=>{
      line.set(tx-x,ty-y,tz-z)
      const d = line.length()
      if (d>BLAST) return 0
      // Buildings shelter whoever stands behind them.
      if (d>.5 && trace(game,at,line.divideScalar(d),d-.3,{solid:true})) return 0
      return 1-d/BLAST
    }
    const away = (thing,force)=>{
      const dx = thing.x-x, dz = thing.z-z, d = Math.hypot(dx,dz)
      return d<.01 ? [force,0] : [dx/d*force,dz/d*force]
    }
    game.effects('explode',at,BLAST)
    game.jolt = Math.max(game.jolt,clamp(1.25-Math.sqrt(dist2(p,at))/42))
    // One bomb sets off the next.
    for (const bomb of this.bombs) if (Math.hypot(bomb.x-x,bomb.y-y,bomb.z-z)<5.5) bomb.fuse ||= rng.range(.06,.18)
    game.bank?.blast(at)
    let fell = 0, officers = 0
    for (const person of game.crowd?.people || []) {
      if (person.down || dist2(person,at)>BLAST**2) continue
      const force = reach(person.x,person.y+.9,person.z)
      if (!force) continue
      const speed = 7+10*force, [vx,vz] = away(person,speed)
      if (game.crowd.strike(game,person,25+170*force,{vx,vz,speed,lift:.6+force*.7,blast:true})) {
        fell++
        if (person.duty) officers++
      }
    }
    if (fell) {
      this.confirm('down')
      game.award(fell>1 ? `Takedown ×${fell}` : 'Takedown',100*fell,.35+.15*fell+.4*officers)
    }
    for (const car of this.vehicles()) {
      if (car===source || car.wreck || dist2(car,at)>(BLAST+2)**2) continue
      const d = Math.max(.01,Math.hypot(car.x-x,car.y+.6-y,car.z-z))
      // Measure to the bodywork, not to the middle of the car.
      const near = Math.max(0,d-1.7)/d
      const force = reach(x+(car.x-x)*near,y+(car.y+.6-y)*near,z+(car.z-z)*near)
      if (!force) continue
      const [vx,vz] = away(car,force*8)
      this.dent(car,force*(car===p ? 62 : 190))
      if (car===p) {
        if (car.damage>=100) game.notice('Engine damaged  /  R to repair')
      } else if (car.fuse>0) car.fuse = Math.min(car.fuse,force>.78 ? .13 : rng.range(.2,.7))
      if (car===game.parked) continue
      car.vx += vx
      car.vz += vz
      if (car===p) continue
      car.stun = 1.4
      car.spinOut = rng.range(-2.6,2.6)*force
    }
    let points = 0
    for (const obj of game.island.solid.near(x,z,BLAST*.72)) {
      if (!obj.points || dist2(obj,at)>(BLAST*.72)**2 || Math.abs(obj.y-y)>4) continue
      const [vx,vz] = away(obj,14)
      points += obj.points
      game.break(obj,{vx,vz})
    }
    if (points) game.award('Demolition',points,.2)
    if (p.id<0) {
      const force = reach(p.x,p.y+.9,p.z)
      if (force) {
        const [vx,vz] = away(p,force*11)
        p.vx += vx
        p.vz += vz
        if (!p.swimming) {
          p.vy = 2.2+force*4.6
          p.grounded = false
        }
      }
    }
    this.alarm(at,78,9)
  }
  alarm(at,radius,seconds) {
    const {game} = this
    game.traffic?.alarm(at,radius*.8)
    if (!game.crowd?.alarm(game,at,radius,seconds)) return
    if (game.heat<.25) game.report(.25-game.heat)
    else game.offense = game.time
  }
}
