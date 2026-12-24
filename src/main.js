import * as T from 'three'
import normal from '@fontsource/barlow/files/barlow-latin-600-normal.woff2'
import bold from '@fontsource/barlow/files/barlow-latin-800-normal.woff2'
import title from '@fontsource/barlow/files/barlow-latin-900-italic.woff2'
import condensed from '@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2'
import numbers from '@fontsource/barlow-condensed/files/barlow-condensed-latin-800-italic.woff2'
import { Island } from './island.js'
import { Sky } from './sky.js'
import { City } from './city.js'
import { Game, STEP } from './drive.js'
import { RideView } from './rides.js'
import { Controls } from './controls.js'
import { Traffic } from './traffic.js'
import { Crowd } from './crowd.js'
import { PeopleView } from './people.js'
import { loadCast } from './cast.js'
import castData from './assets/palma.bin'
import { Arsenal } from './weapons.js'
import { Armory } from './armory.js'
import { Effects } from './effects.js'
import { Sound } from './audio.js'
import { Charts } from './charts.js'
import { Hud } from './hud.js'
import { createMenu } from './menu.js'
import { Social } from './social.js'
import { Portrait } from './portrait.js'
import { Graphics, recommend } from './graphics.js'
import { titleCamera } from './launch.js'

const testing=new URLSearchParams(location.search).has('test')
const optionsKey='sunbreak:preferences'
function readOptions() {
  if (testing) return {}
  try { return JSON.parse(localStorage.getItem(optionsKey)) || {} }
  catch { return {} }
}

async function loadFonts() {
  const styles = [[normal,600],[bold,800],[title,900,true],[condensed,700,false,true],[numbers,800,true,true]]
  await Promise.all(styles.map(async ([src,weight,italic,slim]) => {
    const font = new FontFace(slim ? 'Condensed' : 'Barlow', `url(${src})`, {weight:String(weight),style:italic ? 'italic' : 'normal'})
    document.fonts.add(await font.load())
  }))
}

async function start() {
  const [models] = await Promise.all([loadCast(castData),loadFonts()])
  const renderer = new T.WebGLRenderer({canvas:document.getElementById('scene'), antialias:true, alpha:true, powerPreference:'high-performance'})
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const saved=readOptions()
  const quality=new Graphics(recommend(navigator,renderer.capabilities.maxTextureSize),saved.graphics)
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(53,1,.09,1600)
  const island = new Island(), game = new Game(island)
  game.traffic = new Traffic(game)
  game.crowd = new Crowd(game)
  const arsenal = game.arsenal = new Arsenal(game)
  const sky = new Sky(scene,camera), city = new City(scene,island)
  const rides = new RideView(scene,sky)
  const people = new PeopleView(scene,models), effects = new Effects(scene,island)
  const armory = new Armory(scene,camera,sky)
  const audio = new Sound()
  audio.enabled=saved.audio!==false
  game.effects = (...args)=>{
    effects.handle(...args)
    armory.handle(...args)
    audio.play(...args)
  }
  const controls = new Controls(renderer.domElement,game,camera,action)
  if (saved.first===true) controls.setFirst(true,false)
  const social = new Social(game,controls,audio)
  const portrait = new Portrait(people)
  const hud = new Hud(document.getElementById('hud'),game,controls,new Charts(island),audio)
  const menu = createMenu(game,controls,hud,quality,renderer,rides,frame,changed)
  function changed(repaint=false) {
    if (!testing) {
      try {
        localStorage.setItem(optionsKey,JSON.stringify({graphics:quality.mode,audio:audio.enabled,first:controls.firstPerson}))
      } catch {
        // Browsers may block storage for local HTML files. Settings still apply to this session.
      }
    }
    if (repaint) {
      detail()
      resize()
      previous=performance.now()
    }
  }
  function detail() {
    quality.apply(renderer,sky,city,people,rides)
    effects.quality=quality.profile
  }
  function resize(w=innerWidth||1440,h=innerHeight||900) {
    const [width,height]=quality.size(w,h,window.devicePixelRatio||1)
    quality.reset()
    renderer.setSize(width,height,false)
    camera.clearViewOffset()
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    controls.resize(w,h)
    hud.resize(w,h)
    frame(0)
  }
  addEventListener('resize',()=>resize())
  document.querySelectorAll('nav button').forEach(btn=>btn.addEventListener('click',()=>action(btn.dataset.action)))
  document.addEventListener('visibilitychange',()=>{
    audio.update(game,document.hidden || controls.paused,controls.talking)
    controls.release()
    quality.reset()
    previous=performance.now()
  })
  function action(code) {
    if (controls.talking) {
      if (code==='Escape') social.leave()
      return
    }
    if (!controls.paused && code!=='KeyU') audio.start()
    if (menu.handle(code)) return
    if (code==='Talk' || code.startsWith('Talk:')) {
      if (!social.open(Number(code.split(':')[1]))) game.notice('Walk or stop near someone to talk')
      return
    }
    if (code==='KeyE' && social.open()) return
    const ready=arsenal.armed && game.player.id<0
    if (code.startsWith('Digit')) {
      const n=Number(code[5])
      if (n>0 && n<6) game.change(n-1)
      else arsenal.select((n+4)%10)
    }
    if (code==='KeyZ') arsenal.toggle()
    if (code==='KeyQ' || code==='KeyE') {
      const step=code==='KeyE'?1:-1
      if (ready) arsenal.cycle(step)
      else game.change((game.lastRide+step+5)%5)
    }
    if (code==='KeyR') {
      if (ready) arsenal.reload()
      else game.repair()
    }
    if (code==='KeyC') {
      controls.cycle()
      changed()
    }
    if (code==='KeyL') controls.mouseLook()
    if (code==='KeyF' || code==='KeyX') game.toggleFoot()
    if (code==='KeyH') {
      if (game.player.id>=0) audio.play('horn',game.player)
      else if (!ready) game.crowd.wave(game)
    }
    if (code==='KeyJ' || code==='Space' && game.player.id<0) game.jump()
    // Browsers only hand over the mouse in response to a key or a click.
    if (/^(Digit|Key[ZQEFX]$)/.test(code)) controls.capture()
  }
  let previous = performance.now(), acc = 0
  function frame(dt) {
    if (!menu.started) {
      titleCamera(camera,game.player,hud.w,hud.h)
      sky.update({...game,hour:17.39},0)
      city.update(game,sky)
      rides.update(game,sky)
      people.update(game)
      renderer.render(scene,camera)
      return
    }
    if (controls.talking) {
      social.update(dt)
      if (rides.cockpit.root.visible) rides.update(game,sky)
      armory.update(game,controls,dt)
      portrait.render(renderer,scene,social,sky,hud.w,hud.h)
      audio.update(game,document.hidden,true)
      return
    }
    acc += controls.paused ? 0 : dt
    if (acc>=STEP) {
      const keys = controls.sample()
      while (acc>=STEP) {
        game.step(STEP,keys)
        acc -= STEP
      }
    }
    controls.update(dt)
    sky.update(game,dt)
    city.update(game,sky)
    rides.update(game,sky,controls.firstPerson)
    people.update(game,null,controls.firstPerson || controls.inside)
    armory.update(game,controls,dt)
    effects.update(game,dt,{yaw:controls.yaw,camera,night:sky.night,firstPerson:controls.firstPerson,armory})
    renderer.render(scene,camera)
    hud.draw()
    audio.update(game,controls.paused)
  }
  function tick(t) {
    if (!controls.paused && !document.hidden && innerWidth) {
      const dt=Math.max(0,(t-previous)*.001)
      if (!controls.talking && quality.sample(dt)) {
        changed(true)
        game.notice('Auto graphics: '+quality.level)
      } else frame(Math.min(dt,.09))
    }
    previous = t
    requestAnimationFrame(tick)
  }
  menu.show('title')
  detail()
  resize()
  // Weapons and effects stay hidden until they are used. Preparing their shaders now avoids a stutter at the first shot.
  renderer.compile(scene,camera)
  document.getElementById('loading').remove()
  if (testing) window.testDrive = {game,camera,controls,renderer,scene,frame,action,rides,people,effects,arsenal,armory,menu,hud,resize,audio,social,portrait,quality,sky,city}
  else requestAnimationFrame(tick)
}
start().catch(e=>{document.body.textContent=e.message;console.error(e)})
