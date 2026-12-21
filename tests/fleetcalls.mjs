// Two real clients. A broadcast, its receipt, cancellation, independent
// selection and a sensor order must result in distinct wire behaviour.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { callBook, radioTarget } from '../web/callbook.js'

function ledger() {
  const b = callBook()
  const fleet = { code:'潮汐', members:[{id:'a',name:'甲'},{id:'b',name:'乙'}] }
  const msg = { code:fleet.code, id:'a', slot:1, target:'g1', origin:1, orbit:0, kind:'guard', left:60000, ref:1 }
  assert.ok(!b.receive({...msg,code:'潮'},fleet,0))
  const first = b.receive(msg,fleet,10)
  assert.equal(first.until,60010)
  b.receive({...msg,crew:['a','b','b','outside']},fleet,170)
  assert.deepEqual(first.crew,['b'])
  assert.equal(first.until,60010)
  b.receive({...msg,target:'moved',end:'lost'},fleet,800)
  assert.equal(b.active.size,1)
  b.receive({...msg,ref:2},fleet,900)
  assert.equal(first.end,'lost')
  b.receive({...msg,end:'clear'},fleet,1200)
  b.receive(msg,fleet,1300)
  assert.deepEqual([...b.active.keys()],[2])
  const s={self:{},scene:{sector:{id:0}},entities:[{id:'g1',kind:'guard'}]}
  assert.equal(radioTarget(s,first),s.entities[0])
  s.scene.sector.orbit=17
  assert.equal(radioTarget(s,first),undefined)
  b.expire(60900)
  assert.equal(b.active.size,0)
  assert.equal(b.history[0].end,'expired')
  for (let ref=3;ref<55;ref++) b.receive({...msg,ref},fleet,ref)
  b.roster({members:[]})
  assert.equal(b.active.size,0)
  assert.equal(b.history.length,32)
  b.reset()
  assert.equal(b.history.length,0)
  console.log('PASS references, expiry, scope, history bound')
}
ledger()
const small=process.argv.includes('--small')
const dims=small?[1030,640]:[1536,900]
const sent=[[],[]]
let index=0
const prepare=async p=>{
  const trace=sent[index++]
  p.on('websocket',ws=>ws.on('framesent',({payload})=>{
    const {op,mode,target,ref}=JSON.parse(payload)
    if (!['join','ping','brief','roster'].includes(op)) trace.push({op,mode,target,ref})
  }))
}
async function enter(x,n) {
  await x.p.keyboard.press('f')
  await x.p.fill('#fleetName','白鸥巡航队')
  await x.p.locator('#fleetName').press('Enter')
  await x.wait((k)=>messages.fleet?.members.length>=k,n)
  await x.p.waitForSelector('#content [data-do=callDesk]')
  await x.close()
}
const active=x=>x.p.locator('#rows .row.active').getAttribute('data-select')
const row=id=>'#rows [data-select="'+id+'"]'
const bar=(action)=>'#fleet-bar [data-call='+action+']'
const desk='#fleet-calls '
const peek=x=>x.p.evaluate(()=>[document.querySelector('#toasts').innerText.slice(-137),
  document.querySelector('#fleet-bar').innerText,document.querySelector('#fleet-calls').innerText.slice(-200),
  messages.error?.text, messages.fleetCall?.end, messages.self?.action])
await game(async(pilot,errors)=>{
  const a=await pilot(...dims,0)
  const b=await pilot(...dims,1)
  try {
    await enter(a,1)
    await enter(b,2)
    await b.click(row('beacon'))
    await a.click(row('g1'))
    await a.p.keyboard.press('Shift+z')
    await b.wait(()=>messages.fleetCall?.target==='g1' && !document.querySelector('#fleet-bar').hidden)
    assert.equal(await active(b),'beacon')
    assert.equal(await b.p.locator(row('g1')).getAttribute('data-fleet-mark'),'B1')
    assert.equal(await b.p.locator('#locks [data-contact]').count(),0)
    const at=sent[1].length
    await b.click(bar('answer'))
    await a.wait(()=>messages.fleetCall.crew?.length===1)
    await b.wait(()=>document.querySelector('#fleet-bar [data-mode=release]'))
    assert.equal(await active(b),'beacon')
    await b.click(bar('answer'))
    await a.wait(()=>!messages.fleetCall.crew?.length)
    assert.deepEqual(sent[1].slice(at).map(v=>[v.op,v.mode]),[['fleetCall','ack'],['fleetCall','release']])
    await b.click(bar('desk'))
    await b.p.waitForSelector(desk+'article')
    await b.snapshot('incoming')
    await b.click(desk+'[data-call=past]')
    await b.p.waitForSelector(desk+'.cb-list p')
    await b.click(desk+'[data-call=live]')
    await b.p.waitForSelector(desk+'article')
    await b.click(desk+'[data-call=fold]')
    assert.equal(await b.p.locator(desk+'.cb-list').isVisible(),false)
    await b.click(desk+'[data-call=fold]')
    await b.p.waitForSelector(desk+'.cb-list')
    await b.p.keyboard.press('Escape')
    await b.p.waitForSelector('#fleet-calls',{state:'hidden'})
    await b.p.locator(bar('pick')).click({modifiers:['Control']})
    await b.p.waitForSelector('#locks [data-acquiring=g1], #locks [data-locked=g1]')
    await b.p.waitForSelector('#locks [data-locked=g1]',{timeout:24000})
    assert.equal(await active(b),'beacon')
    await b.click(bar('pick'))
    assert.equal(await active(b),'g1')
    assert.deepEqual(sent[1].slice(at).filter(v=>v.op==='lock').map(v=>v.target),['g1'])
    await a.p.locator(row('port')).click({button:'right'})
    await a.click('[data-context=broadcast]')
    await b.wait(()=>messages.fleetCall.target==='port')
    assert.equal(await active(b),'g1')
    assert.equal(await b.p.locator('#locks [data-contact=g1]').getAttribute('data-fleet-mark'),'B1')
    await b.click(bar('desk'))
    await b.p.waitForSelector(desk+'article:nth-child(2)')
    await b.snapshot('volley')
    await b.p.keyboard.press('Escape')
    // Hold the pointer across a change of the latest receipt button.
    const r=await b.p.locator(bar('answer')).boundingBox()
    await b.p.mouse.move(r.x+r.width/2,r.y+r.height/2)
    await b.p.mouse.down()
    await a.click(bar('answer'))
    await b.wait(()=>messages.fleetCall.end==='clear' && document.querySelector('#fleet-bar strong').textContent==='B1')
    await b.p.mouse.up()
    await b.p.waitForTimeout(350)
    assert.deepEqual(sent[1].slice(at).filter(v=>v.op==='fleetCall').map(v=>v.mode),['ack','release'])
    await a.click(bar('answer'))
    await b.p.waitForSelector('#fleet-bar',{state:'hidden'})
    await b.p.keyboard.press('f')
    await b.click('[data-do=callDesk]')
    await b.p.waitForSelector(desk+'article[data-over]:nth-child(2)')
    assert.equal(await b.p.locator('[data-fleet-mark]').count(),0)
    assert.equal(await b.p.locator(desk+'article [data-call=pick]:enabled').count(),0)
    await b.click(desk+'[data-call=hide]')
    assert.equal(await b.p.locator('#fleet-calls').isVisible(),false)
    assert.equal(await b.p.locator('#locks [data-locked=g1]').count(),1)
    assert.equal(sent.flat().some(v=>['attack','approach','move','unlock'].includes(v.op)),false)
    assert.deepEqual(errors,[])
    console.log('PASS two crews, two reports, receipt, release, click, sensor, pointer stability, history',dims)
  } catch(e) {
    for(const x of [a,b]) console.log(await peek(x))
    console.log('actions',sent.map(v=>v.slice(-6)))
    throw e
  }
},{states:[{X:0,Y:-0.12},{X:1,Y:0.24}],pilotNames:['九渊','流光'],prepare,serverBinary:process.env.SW_SYSTEM_SERVER})
