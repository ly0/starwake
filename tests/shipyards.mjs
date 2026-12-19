import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'
import index from '../internal/sim/territory.json' with { type: 'json' }

const key = i => index.articles.find(a => a.stats?.body===i && a.role==='keel').id
const look = async (a,id) => {
  await a.input('match',id)
  await a.click('.ct-lot[data-id="'+id+'"]')
  await a.wait(id => messages.workshop.item===id && !!messages.workshop.shipyard,id)
}
const sizes = async (a,name) => {
  for (const [width,height] of [[1440,900],[990,692],[390,844],[1440,900]]) {
    await a.p.setViewportSize({width,height})
    await a.p.waitForTimeout(190)
    await a.stable(name+'-'+width)
  }
}

await game(async(pilot,errors)=>{
  const a=await charter(pilot)
  await a.shortcut('market','r')
  const id=key(136)
  await look(a,id)
  await a.set('建造整舰')
  await a.wait(id=>document.querySelector('.sw-work-order')?.dataset.job===String(id),id)
  await sizes(a,'station')
  const m=(await a.peek()).shipyard
  const q=await a.quote('keelStart')
  assert(!q.blocked && q.charge===m.fee && q.changes[id]===-1)
  await a.stable('order')
  await a.sign('keelStart')
  await a.wait(id=>!messages.workshop.stock?.[id],id)
  await look(a,key(192))
  assert.equal(await a.qFor('keelStart').count(),0)
  await a.stable('super')
  assert.deepEqual(errors,[])
  console.log('PASS NPC freighter, wallet preview, queue and no supercapital contract')
},await chartworld('keelShop'))

await game(async(pilot,errors)=>{
  const a=await charter(pilot)
  await a.shortcut('stead','o')
  const id=key(172)
  const target=await a.p.evaluate(()=>messages.self.citadel)
  await a.wait(()=>!!messages.workshop?.pages.stead?.current)
  if((await a.peek()).pages.stead.current.id!==target)await a.pick('chooseYard',target)
  await a.hit('postTab','工业')
  await a.input('makeFind',id)
  await a.pick('make:select',id)
  await a.wait(()=>messages.workshop.pages.stead.plan?.hull===172)
  const m=(await a.peek()).pages.stead.plan
  assert(m.launchOnly&&!m.why)
  await a.set('委托主站驳运')
  await sizes(a,'carrier')
  let q=await a.quote('yardBuild')
  assert(!q.blocked && q.warning.includes('不能返回') && q.charge>m.fee && q.vault[id]===-1 && q.port===1)
  await a.stable('confirmation')
  await a.sign('yardBuild')
  await a.wait(id=>messages.workshop?.pages.stead?.jobs?.some(j=>j.product===id),id)
  await a.stable('queue')
  assert.deepEqual(errors,[])
  console.log('PASS carrier plan, vault first, itemized barge quote, one-way handoff and queue')
},await chartworld('keelYard'))

