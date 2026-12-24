import test from 'node:test'
import assert from 'node:assert/strict'
import { Graphics, recommend } from '../src/graphics.js'

test('device hints choose a starting level, with a conservative fallback for missing data',()=>{
  assert.equal(recommend({hardwareConcurrency:4},16384),'Low')
  assert.equal(recommend({hardwareConcurrency:12,deviceMemory:4},16384),'Low')
  assert.equal(recommend({hardwareConcurrency:8},4096),'Low')
  assert.equal(recommend({},16384),'Medium')
  assert.equal(recommend({hardwareConcurrency:6,deviceMemory:8},8192),'Medium')
  assert.equal(recommend({hardwareConcurrency:10},16384),'High')
  assert.equal(new Graphics('Medium','stale setting').label,'Auto · Medium')
})

test('each graphics tier limits retina resolution and total pixels in both orientations',()=>{
  const graphics=new Graphics('Medium')
  for (const [mode,dpr,max] of [['Low',1,820000],['Medium',1.33,1540000],['High',1.75,2510000]]) {
    graphics.select(mode)
    assert.deepEqual(graphics.size(400,600,2),[400*dpr,600*dpr])
    assert.deepEqual(graphics.size(400,600,1),[400,600])
    for (const [w,h] of [[3840,2160],[2160,3840]]) {
      const [x,y]=graphics.size(w,h,2)
      assert.ok(x*y<=max && x*y>max*.99)
      assert.ok(Math.abs(x/y-w/h)<.003)
    }
  }
})

test('only Auto drops detail after sustained slow play, not startup, a hitch or a pause',()=>{
  const graphics=new Graphics('High')
  const feed=(fps,seconds)=>{
    let changes=0
    for (let i=0;i<fps*seconds;i++) if (graphics.sample(1/fps)) changes++
    return changes
  }
  assert.equal(feed(8,2),0)
  assert.equal(graphics.sample(2.5),false)
  assert.equal(feed(64,3),0)
  assert.equal(feed(16,2),0)
  graphics.reset()
  assert.equal(feed(16,5),0)
  assert.equal(feed(16,1),1)
  assert.equal(graphics.label,'Auto · Medium')
  assert.equal(feed(40,8),0)
  assert.equal(feed(16,6),1)
  assert.equal(graphics.label,'Auto · Low')
  assert.equal(feed(64,20),0)
  graphics.select('Auto')
  assert.equal(graphics.level,'High')
  for (const mode of ['Low','Medium','High']) {
    graphics.select(mode)
    assert.equal(feed(4,30),0)
    assert.equal(graphics.label,mode)
  }
})
