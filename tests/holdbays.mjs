import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'

async function go(a,id) {
  await a.open('cargo')
  await a.tab('specialCargo')
  await a.wait(i=>messages.workshop?.holds?.hull===i && document.querySelector('.sb-panel'),id)
}
async function sizes(a,name) {
  for (const [width,height] of [[1440,900],[990,692],[390,844],[1440,900]]) {
    await a.p.setViewportSize({width,height})
    await a.p.waitForTimeout(160)
    await a.stable(name+'-'+width)
    assert.deepEqual(await a.p.locator('.sb-row,.sb-panel .sb-tabs button').evaluateAll(nodes=>nodes.filter(el=>el.clientWidth+3<el.scrollWidth).map(el=>[el.className,el.clientWidth,el.scrollWidth])),[])
  }
}
async function step(name,id,callback){
  if(process.env.SW_HOLD && name!==process.env.SW_HOLD)return
  await game(async(pilot,errors)=>{
    const a=await charter(pilot)
    await go(a,id)
    await callback(a)
    assert.deepEqual(errors,[])
    console.log('PASS',name)
  },await chartworld(name))
}
await step('deckShip',212,async a=>{
  const b=await a.peek()
  assert(b.holds.candidates.includes(208))
  const j=b.holds.candidates.indexOf(208)
  const q=await a.quote('yardShipIn',j)
  assert(!q.blocked&&q.warning)
  await a.stable('packing')
  await a.sign('yardShipIn')
  await a.wait(()=>messages.workshop.holds.frames?.[0]?.hull===208)
  await sizes(a,'carried')
  const v=await a.trade('yardShipOut')
  assert(v.holds.candidates.includes(208)&&!v.holds.taken)
  await a.trade('yardShipIn',v.holds.candidates.indexOf(208))
  await a.close()
  await a.click('#services [data-act=undock]')
  await a.wait(()=>!messages.self.docked)
  await go(a,212)
  const p=await a.quote('yardLaunchShip')
  assert(!p.blocked&&p.warning.includes('开走'))
  await a.stable('launch')
  await a.sign('yardLaunchShip')
  await a.wait(()=>!messages.workshop.holds.frames?.length)
})
await step('deckPlant',213,async a=>{
  await a.set('基础设施舱')
  await sizes(a,'infrastructure')
  const moved=await a.trade('yardKitIn')
  assert(moved.holds.plant[5341]===1&&!moved.stock?.[5341])
  const done=await a.trade('yardKitOut')
  assert(done.stock[5341]===1&&!done.holds.plant)
})
await step('deckMine',150,async a=>{
  await a.set('矿物舱')
  await sizes(a,'minerals')
  const moved=await a.trade('yardOreOut')
  assert.equal(moved.holds.portOre[0],85000)
  await a.input('lot-3-station-0',158)
  const ore=await a.trade('yardOreIn')
  assert.equal(ore.holds.ore[0],158)
  assert.equal(ore.holds.portOre[0],85000-158)
  const v=await a.trade('yardKitIn')
  assert(v.holds.mining)
  await a.trade('yardKitOut')
  await a.set('随舰货舱')
  const done=await a.trade('yardOreOut')
  assert.equal(done.holds.loose[0],158)
  assert(!done.holds.ore[0])
})

