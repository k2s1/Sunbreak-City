import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PerspectiveCamera } from 'three'
import { Controls } from '../src/controls.js'
import { welcome } from '../src/launch.js'
import { Menu } from '../src/menu.js'

const link = /<a [^>]*href="https:\/\/x\.com\/k2sbhai" target="_blank"[^>]*>[^]*Built by <b>K2S<\/b>[^]*@k2sbhai[^]*<\/a>/

test('the title screen, the menus and the page itself credit the builder',async ()=>{
  assert.match(welcome({label:'Auto'},false),link)
  for (const page of ['pause','settings','guide']) assert.match(Menu.prototype.footer.call({page,started:true}),link)
  assert.match(await readFile(new URL('../src/index.html',import.meta.url),'utf8'),/<meta name="author" content="K2S \(https:\/\/x\.com\/k2sbhai\)">/)
})

test('Enter opens a selected link or button, and otherwise reaches the game',()=>{
  const view = new EventTarget(), sent = []
  globalThis.addEventListener = view.addEventListener.bind(view)
  globalThis.document = Object.assign(new EventTarget(),{documentElement:new EventTarget(),pointerLockElement:null})
  new Controls(new EventTarget(),{player:{}},new PerspectiveCamera(),code=>sent.push(code))
  const press = tag => {
    view.matches = selector => selector.split(',').includes(tag)
    const e = Object.assign(new Event('keydown',{cancelable:true}),{code:'Enter'})
    view.dispatchEvent(e)
    return e.defaultPrevented
  }
  assert.equal(press('a'),false)
  assert.equal(press('button'),false)
  assert.deepEqual(sent,[])
  assert.equal(press('h1'),true)
  assert.deepEqual(sent,['Enter'])
})
