const basics = [
  ['WASD','Drive or walk'],['F','Exit / enter'],
  ['DRAG','Look around'],['G','First person'],
  ['6–0','Weapons'],['CLICK','Fire'],
  ['E','Talk nearby'],['M','Map & travel'],['–','Sticky bombs'],['K','Set them off']
]
const sections = [
  ['On the road','You start in a Corsa GT on Ocean Drive. Try the Crash Course on the map. Accelerate straight at the ramp for your first jump.',[
    ['Accelerate / brake, reverse','W','S'],['Turn left / right','A','D'],['Boost','SHIFT'],['Handbrake / drift','SPACE'],
    ['Hop','J'],['Horn or bell','H'],['Open garage / switch rides','V','1–5'],['Repair & reset','R']
  ]],
  ['On foot','Slow down, get out and explore Palma Beach. Walk into deep water to swim. Stand near a parked ride to get back in.',[
    ['Exit or enter a ride','F','X'],['Walk / swim','WASD','↑ ↓ ← →'],['Sprint','SHIFT'],['Jump','SPACE'],['Wave','H'],
    ['Chat on foot or stopped','E'],['Send / leave chat','ENTER','ESC']
  ]],
  ['Weapons','All six are ready from the start. The pistol, SMG and sticky bombs also work from your ride. Gunfire brings the police. Sprint to break free if an officer grabs you.',[
    ['Pistol / SMG','6','7'],['Shotgun / rifle','8','9'],['Bazooka / sticky bombs','0','–'],['Draw / put away','Z'],['Fire / throw','CLICK','ENTER'],
    ['Aim','RIGHT CLICK'],['Reload on foot','R'],['Switch on foot','Q','E','SCROLL'],['Set off the bombs','K'],['Free / catch mouse','ESC','L']
  ]],
  ['The job','Marlow left word near where you start, on the sidewalk by Ocean Drive: Harbor Trust on Sunrise Boulevard keeps its vault full. Walk in, keep the staff quiet, put a sticky bomb on the vault, fill the bag, lose the police and bring the money to Riptide Pier. No fast travel with the bag.',[
    ['Start / retry','E'],['Throw a bomb','CLICK'],['Detonate','K'],['Fill the bag','HOLD E']
  ]],
  ['Camera & city','Drag to look around. In first person you can also lock mouse look. Open the map to set a waypoint or fast travel.',[
    ['First person on / off','G'],['Cycle cameras','C'],['Mouse look / release','L','ESC'],['Look back','HOLD B'],
    ['Zoom','SCROLL'],['City map','M'],['Time / weather','T','N'],['Sound','U'],['Pause & settings','P','ESC']
  ]]
]
const playIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="M5 3a1 1 0 0 1 1.5-.85l15 9a1 1 0 0 1 0 1.7l-15 9A1 1 0 0 1 5 21Z"/></svg>'
const gearIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.3"/><path d="M9.8 2h4.4l.6 2.6 2.3 1.3 2.6-.7 2.1 3.6-1.9 2v2.5l1.9 2-2.1 3.6-2.6-.7-2.3 1.3-.6 2.5H9.8l-.6-2.5-2.3-1.3-2.6.7-2.1-3.6 1.9-2v-2.5l-1.9-2 2.1-3.6 2.6.7 2.3-1.3Z"/></svg>'
const outIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18 18 6M8 6h10v10"/></svg>'

export const credit=`<a class="credit" href="https://x.com/k2sbhai" target="_blank" rel="author noopener">
  <span>Built by <b>K2S</b></span> <span class="handle">@k2sbhai on X${outIcon}</span></a>`

export function welcome(quality,first) {
  return `<div class="title-wrap">
    <div class="title-content">
      <div class="masthead">
        <h1 class="wordmark" id="panelTitle" tabindex="-1">Sunbreak <span>City</span></h1>
        ${credit}
      </div>
      <div class="intro">
        <div class="learn"><h2>Quick guide</h2>
          <button data-cmd="guide">Full guide <span aria-hidden="true">↗</span></button>
        </div>
        <div class="basics">${basics.map(([key,label])=>`<div><kbd>${key}</kbd>${label}</div>`).join('')}</div>
        <button class="play" data-cmd="play" aria-label="Play game">${playIcon} Play game <kbd>ENTER</kbd></button>
        <button class="configure" data-cmd="settings" aria-label="Game settings">${gearIcon} Game settings <small>${quality.label} / ${first?'FPP':'Chase'}</small></button>
      </div>
    </div>
    <div class="title-place"><span>Palma Beach</span>Ocean Drive</div>
  </div>`
}

export function manual() {
  return `<div class="manual">${sections.map(([title,note,keys])=>`
    <article><h2>${title}</h2><p>${note}</p><div class="keys">
      ${keys.map(([label,...buttons])=>`<div>${label}<span>${buttons.map(key=>`<kbd>${key}</kbd>`).join('')}</span></div>`).join('')}
    </div></article>`).join('')}</div>`
}

const descriptions={
  Low:'Lighter rendering with shorter detail distance and no dynamic shadows.',
  Medium:'Balanced resolution, medium detail distance and 1K shadows.',
  High:'Sharper resolution, extended detail distance and 2K shadows.'
}
export function setup(quality,first) {
  return `<div class="preferences">
    <div class="setting-title"><h2>Graphics</h2><span>${quality.mode==='Auto'?'Auto selected':'Recommended'}: ${quality.mode==='Auto'?quality.level:quality.recommended}</span></div>
    <div role="group" aria-label="Graphics quality" class="segments">
      ${['Auto','Low','Medium','High'].map(label=>`<button data-cmd="quality:${label}" aria-pressed="${quality.mode===label}">${label}</button>`).join('')}
    </div>
    <p>${quality.mode==='Auto'?'Matches your device and lowers detail if frame rate stays low.':descriptions[quality.mode]}</p>
    <div class="setting-title"><h2>Camera</h2><span>G to switch in game</span></div>
    <div role="group" aria-label="Camera view" class="segments">
      <button data-cmd="third" aria-pressed="${!first}">Third person</button>
      <button data-cmd="first" aria-pressed="${first}">First person (FPP)</button>
    </div>
  </div>`
}

export function titleCamera(camera,p,w,h) {
  const tall=w/h<=1.04
  const distance=7.1, angle=.65
  camera.position.set(p.x-Math.sin(angle)*distance,1.63,p.z+Math.cos(angle)*distance)
  camera.lookAt(p.x,.78,p.z)
  const span=tall?Math.max(6.7,w/h*8.3):Math.max(9.6,w/h*4.25)
  camera.fov=Math.atan(span*h/(2*distance*w))*360/Math.PI
  // In portrait, keep the near bumper above the guide as the viewport narrows.
  const offset=tall?(h<590?.102:.055)*h+1.32*w/span:-.11*h
  camera.setViewOffset(w,h,tall?0:-.156*w,offset,w,h)
}
