import * as T from 'three'
import { RIDES } from './drive.js'
import { looks } from './bodies.js'
import { DESTINATIONS, START } from './island.js'
import { copied } from './light.js'
import { dist2 } from './math.js'
import { credit, manual, setup, welcome } from './launch.js'

const pages = {KeyP:'pause',KeyV:'garage',KeyM:'map'}
const headings={map:'City map',garage:'Choose your ride',pause:'Paused',settings:'Game settings',guide:'How to play'}
const hours = [[8,'Morning'],[14.63,'Afternoon'],[17.62,'Sunset'],[22,'Night']]
const weather = ['Auto','Clear','Rain']
const next = (list,item)=>list[(list.indexOf(item)+1)%list.length]

function photos(picture,rides) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(34,1.68,.01,25)
  const sky = new T.HemisphereLight(0xffffff,0xb6d7ed,1.5)
  const sun = new T.DirectionalLight(0xfff1dc,3.6)
  sun.position.set(3,5,-3)
  scene.add(sky,sun)
  picture.follow(scene)
  return RIDES.map((ride,i)=>{
    const group = new T.Group()
    scene.add(group)
    const add=(key)=>{
      const {geometry,material}=rides.bank.types.get(key)
      const item = new T.Mesh(geometry,copied(material))
      group.add(item)
      return item
    }
    for (const name of ['paint','windows','trim','beam','tail']) {
      if (!rides.bank.types.has(i+name)) continue
      const part=add(i+name)
      if (name==='paint') part.material.color.setHex(ride.paint)
    }
    for (const dir of [-1,1]) for (const side of i>1 ? [0] : [-1,1]) {
      const wheel=add('wheel'+i)
      wheel.position.set((looks[i]?.track??0)*side,ride.wheel,ride.axle*.5*dir)
      if (side<0) wheel.rotation.y=Math.PI
    }
    if (i<2) camera.position.set(4.51,2.61,-3.39).multiplyScalar(i===1 ? 1.17:1.05)
    else camera.position.set(2.63,1.39,-1.237)
    camera.lookAt(0,i===1?.968:i===0?.75:.578,0)
    const img=picture.shot(scene,camera,420,250)
    scene.remove(group)
    for (const item of group.children) item.material.dispose()
    return img
  })
}

export class Menu {
  constructor(game, controls, hud, quality, previews, changed) {
    this.game=game
    this.controls=controls
    this.hud=hud
    this.quality=quality
    this.previews=previews
    this.changed=changed
    this.started=false
    this.page=''
    this.chosen=DESTINATIONS[2]
    const panel = this.panel=document.getElementById('panel')
    panel.addEventListener('cancel',e=>{e.preventDefault();this.handle('Escape')})
    panel.addEventListener('click',e=>{
      const btn=e.target.closest('button')
      if (!btn) {
        if (e.target===panel && !panel.matches(':hover')) this.handle('Escape')
        return
      }
      const {cmd,ride,place}=btn.dataset
      if (ride!==undefined) return this.select(Number(ride))
      if (place!==undefined) {
        this.chosen=DESTINATIONS[Number(place)]
        this.updateMap()
      } else this.handle(cmd)
    })
    // A clicked link would keep the focus, and Enter would open it again instead of starting the game.
    panel.addEventListener('mousedown',e=>{if(e.target.closest('a'))e.preventDefault()})
    addEventListener('resize',()=>{if(this.page==='map')this.updateMap()})
  }
  select(id) {
    this.game.change(id)
    this.hide()
  }
  handle(code) {
    const {game,hud} = this
    if (code==='guide' || code==='settings') {
      this.show(code)
      return true
    }
    if (code==='back' || code==='Escape' && ['settings','guide'].includes(this.page)) {
      this.show(this.started?'pause':'title')
      return true
    }
    if (!this.started) {
      if (code==='play' || code==='Enter' && this.page==='title') {
        this.started=true
        this.hide()
        hud.audio.start()
        this.changed(true)
        return true
      }
      if (this.page!=='settings') return true
      if (!['first','third','KeyU','KeyN','KeyT','clock','KeyG'].includes(code) && !code.startsWith('quality:')) return true
    }
    const configuring=this.page==='pause' || this.page==='settings'
    if (code==='Escape') code=this.page ? 'resume':'KeyP'
    if (code==='resume' || this.page && pages[code]===this.page) {
      this.hide()
    } else if (pages[code]) this.show(pages[code])
    else if (code==='KeyU') {
      if (this.started) hud.audio.toggle()
      else hud.audio.enabled=!hud.audio.enabled
      this.changed()
      if (configuring) this.settings()
    } else if (code==='KeyT') {
      const current = this.timeIndex()
      const [h,title] = hours[(current+1)%hours.length]
      game.hour=h
      if (configuring) this.settings()
      else game.notice(title)
    } else if (code==='KeyN') {
      game.weather=next(weather,game.weather)
      if (configuring) this.settings()
      else game.notice('Weather: '+game.weather)
    } else if (code==='clock') {
      game.clock=!game.clock
      this.settings()
    } else if (code.startsWith('quality:')) {
      this.quality.select(code.slice(8))
      this.changed(true)
      this.settings()
    } else if (code==='first' || code==='third' || code==='KeyG' && (!this.page || configuring)) {
      this.controls.setFirst(code==='KeyG'?!this.controls.firstPerson:code==='first',!configuring)
      this.changed()
      if (configuring) this.settings()
    } else if (code==='home') {
      if (game.job?.carrying) {
        this.hide()
        game.notice('Not with the money on board  /  Drive there yourself')
      } else {
        game.travel(START,'Ocean Drive')
        this.hide()
      }
    } else if (code==='travel') {
      if (game.job?.carrying) {
        this.hide()
        game.notice('No fast travel with the money  /  Lose the police and drive')
      } else {
        game.travel(this.chosen,this.chosen.name)
        this.hide()
      }
    } else if (code==='mark') {
      game.waypoint=game.waypoint===this.chosen ? null : this.chosen
      this.hide()
    } else if (this.page==='garage' && /^Digit[1-5]$/.test(code)) this.select(Number(code[5])-1)
    else return !!this.page
    return true
  }
  timeIndex() {
    const h=this.game.hour
    return h<5 || h>18.6 ? 3 : h<11.8 ? 0 : h<16.8 ? 1 : 2
  }
  show(page) {
    const {panel,controls,hud}=this
    this.page=page
    panel.dataset.page=page
    controls.paused=true
    controls.release()
    hud.audio.update(this.game,true)
    const sub=page==='guide' || page==='settings'
    panel.innerHTML=page==='title' ? welcome(this.quality,controls.firstPerson) :
      `<div class="panel-head"><div><div class="eyebrow">SUNBREAK CITY &nbsp; / &nbsp; FREE ROAM</div>
      <h1 id="panelTitle">${headings[page]}</h1></div>
      <button class="close" aria-label="${sub?'Back':'Resume'}" data-cmd="${sub?'back':'resume'}">×</button></div><section></section>`
    if (!panel.open) panel.showModal()
    if (page==='pause' || page==='settings') this.settings()
    if (page==='guide') panel.querySelector('section').innerHTML=`${manual()}${this.footer()}`
    if (page==='map') this.map()
    if (page==='garage') this.garage()
    panel.querySelector(page==='title'?'#panelTitle':'.close').focus({preventScroll:true})
    panel.scrollTop=0
  }
  hide() {
    if (!this.started) return
    this.panel.close()
    this.controls.release()
    this.controls.paused=false
    this.page=''
    document.activeElement?.blur()
    this.controls.capture()
  }
  footer() {
    const pause=this.page==='pause'
    return `<footer><div class="actions">
      ${pause?'<button data-cmd="guide">Full guide</button><button data-cmd="KeyM">City map</button><button data-cmd="KeyV">Vehicles</button>':'<button data-cmd="back">Back</button>'}
      </div>${credit}<button class="primary" data-cmd="${this.started?'resume':'play'}">${this.started?'Resume':'Play game'}</button></footer>`
  }
  settings() {
    const {game,hud}=this
    const options=[
      ['KeyT','Time  ·  T',hours[this.timeIndex()][1]],['KeyN','Weather  ·  N',game.weather],
      ['clock','Day / night cycle',game.clock?'Running':'Frozen'],
      ['KeyU','Sound  ·  U',hud.audio.enabled?'On':'Off']
    ]
    if (this.started) options.push(['home','Return to start','Ocean Drive'])
    const focus=document.activeElement?.dataset.cmd
    this.panel.querySelector('section').innerHTML=`
      ${setup(this.quality,this.controls.firstPerson)}
      <div class="options">${options.map(([cmd,label,val])=>`<button data-cmd="${cmd}"><small>${label}</small><b>${val}</b></button>`).join('')}</div>
      ${this.footer()}`
    if (focus) this.panel.querySelector(`[data-cmd="${focus}"]`)?.focus({preventScroll:true})
  }
  garage() {
    this.pictures ??= this.previews()
    this.panel.querySelector('section').innerHTML=`
      <div class="cards">${RIDES.map((r,i)=>{
        const on=i===this.game.player.id
        return `<button data-ride="${i}" class="ride${on?' on':''}"><span class="key">${i+1}</span>${on?'<span class="flag">CURRENT</span>':''}
          <img draggable="false" src="${this.pictures[i]}" alt=""><strong>${r.name}</strong><small>${r.type}</small>
          <span class="spec">${Math.round(r.max*3.6)} KM/H</span></button>`
      }).join('')}</div>
      <footer><p class="hint"><kbd>1–5</kbd> Switch instantly, even while driving.</p><button data-cmd="resume">Back to game</button></footer>`
  }
  map() {
    this.chosen=this.game.waypoint || this.chosen
    this.panel.querySelector('section').innerHTML=`
      <div class="map-grid"><canvas id="atlas" aria-label="Island map. Click to choose a destination."></canvas>
      <div class="locations">${DESTINATIONS.map((l,i)=>`<button class="location" data-place="${i}"><span class="key">${i+1}</span>${l.name}</button>`).join('')}</div></div>
      <footer><div class="map-label"><span id="target"></span><span class="distance"></span></div>
      <div class="actions"><button data-cmd="mark">Set waypoint</button><button class="primary" data-cmd="travel">Fast travel</button></div></footer>`
    this.panel.querySelector('#atlas').addEventListener('click',e=>{
      this.chosen=this.hud.charts.pick(e.offsetX,e.offsetY)
      this.updateMap()
    })
    this.updateMap()
  }
  updateMap() {
    const {panel,chosen,game}=this
    panel.querySelectorAll('.location').forEach((el,i)=>el.classList.toggle('on',chosen===DESTINATIONS[i]))
    panel.querySelector('#target').textContent=chosen.name
    const distance=Math.round(Math.sqrt(dist2(game.player,chosen)))
    panel.querySelector('.distance').textContent=(distance<1000?distance+' m':(distance/1000).toFixed(2)+' km')+' away'
    panel.querySelector('[data-cmd="mark"]').textContent=game.waypoint===chosen?'Clear waypoint':'Set waypoint'
    this.hud.charts.drawFull(panel.querySelector('canvas'),game,chosen)
  }
}
export function createMenu(game,controls,hud,quality,picture,rides,render,changed) {
  return new Menu(game,controls,hud,quality,()=>{
    const pictures=photos(picture,rides)
    render(0)
    return pictures
  },changed)
}
