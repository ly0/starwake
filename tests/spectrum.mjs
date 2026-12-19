// Two WebSocket peers and actual inventory / wallet records. The
// walkthrough supplies ships, trained operators and a mutual combat right.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'

const mounted = async a => (await a.peek()).pages.instruments.slots.slice(8,11)
const openRadio = async a => {
  await a.open('ship')
  await a.tab('outfit')
  await a.click('[data-do="ftElectronic"]')
  await a.wait(()=>document.querySelectorAll('.ew-workbench .ew-picker').length===10)
}
const data = async name => ({...await chartworld(name),pilotNames:['星弦','寒露']})

async function bench(pilot, errors) {
  const [a,b] = await Promise.all([charter(pilot),charter(pilot,1,1100,784)])
  const {p, click, wait, stable} = a
  try {
    await openRadio(a)
    assert.deepEqual(await mounted(a),[7345,7347,7353])
    await click('.ew-workbench .ct-kitseat')
    await wait(()=>document.querySelector('.ew-grades .selected')?.textContent.includes('势力'))
    await stable('bank')
    for(const width of [975,767,390,320,1440]){
      await p.setViewportSize({width,height:880})
      await stable('bench-'+width)
    }
    const products = new Set()
    for(let i=0; i<10; i++){
      await p.locator('.ew-selector .ew-picker').nth(i).click()
      await wait(k=>document.querySelectorAll('.ew-selector .ew-picker')[k]?.classList.contains('chosen'),i)
      const ids=await p.locator('.ew-grades [data-meta]').evaluateAll(rows=>rows.map(b=>JSON.parse(b.dataset.meta).product))
      assert.equal(ids.length,3)
      ids.forEach(id=>products.add(id))
    }
    assert.deepEqual([...products].sort((a,b)=>a-b),Array.from({length:30},(_,i)=>7340+i))
    await click('.ew-picker:has-text("感应抑制")')
    await click('.ew-grades button:has-text("标准 I")')
    await wait(()=>!!document.querySelector('.ew-grades .selected')?.textContent.includes('标准 I'))
    const old = (await a.peek()).balance
    const q = await a.quote('rackMount','购买并替换')
    assert(!q.blocked && q.charge>0,JSON.stringify(q))
    await stable('confirm')
    const result = await a.sign('rackMount')
    assert.deepEqual(await mounted(a),[7352,7347,7353])
    assert.equal(result.balance,old-q.charge)
    assert.equal(result.stock[7345],1)
    await a.trade('rackOff')
    assert.equal((await mounted(a))[0],-7352)
    await a.trade('rackOn')
    assert.equal((await mounted(a))[0],7352)
    await a.trade('rackLeave')
    assert.equal((await mounted(a))[0],0)
    assert.equal((await a.peek()).stock[7352],1)
    await a.trade('rackMount','从机库')
    assert.equal((await mounted(a))[0],7352)
    await a.close()
    for (const player of [a,b]) {
      await player.shortcut('market','r')
      await player.input('match',7345)
      await player.click('.ct-lot[data-id="7345"]')
      await player.wait(()=>messages.workshop?.item===7345&&!!document.querySelector('.ct-orders'))
    }
    const price=178456
    await a.input('units',1)
    await a.input('unitPrice',price)
    await a.trade('ask')
    await a.wait(()=>messages.workshop?.open?.some(o=>o.units===1))
    await b.hit('refresh')
    await b.wait(n=>messages.workshop?.orders?.some(o=>o.price===n&&!o.mine),price)
    await b.stable('orderbook')
    const balance=(await b.peek()).balance
    await b.input('units',1)
    const take=await b.quote('takeAsk')
    assert(!take.blocked&&take.charge===price)
    const bought=await b.sign('takeAsk')
    assert.equal(bought.stock[7345],1)
    assert.equal(bought.balance,balance-price)
    await a.hit('refresh')
    await a.wait(n=>messages.workshop?.proceeds===n&&!messages.workshop.open?.length,price)
    await b.close()
    await openRadio(b)
    await b.click('.ew-workbench .ct-kitseat')
    await b.click('.ew-picker:has-text("近距扰频")')
    await b.click('.ew-grades button:has-text("势力")')
    await b.trade('rackMount','从机库')
    assert.deepEqual(await mounted(b),[7345,7365,7349])
    assert.equal((await b.peek()).stock[7368],1)
    await b.close()
    await b.p.keyboard.press('d')
    await b.wait(()=>!messages.self.docked&&!!document.querySelector('[data-flight="8"][data-gear-type=shackle]'))
    assert.deepEqual(errors,[])
    console.log('PASS bench, 30 products, quote, offline, remount, market transfer and fitted departure')
  }catch(e){
    console.error('bench',errors.slice(-3),await p.evaluate(()=>[messages.workshop?.request?.page,messages.workshop?.item,messages.workshop?.message,document.querySelector('.ct-gearbank')?.innerText.slice(-260)]))
    await Promise.all([a.snapshot('bench-issue'),b.snapshot('order-issue')])
    throw e
  }
}

async function flight(pilot, errors) {
  const [a,b]=await Promise.all([charter(pilot),charter(pilot,1,1280,800)])
  const {p,click,wait}=a
  const q=b.p
  const waves=c=>c.read(()=>messages.self.waves)
  const run=async(c,slot,op)=>{
    await c.p.locator('[data-flight="'+slot+'"]').click({button:'right'})
    await c.click('[data-circuit='+op+']')
  }
  try {
    const [one,two]=await Promise.all([a.read(()=>messages.self.id),b.read(()=>messages.self.id)])
    const row='#rows [data-select="'+two+'"]'
    await p.locator(row).waitFor()
    await b.wait(()=>!!document.querySelector('[data-gear-type=surge]'))
    await b.click('[data-gear-type=resolve]')
    await b.click('[data-gear-type=surge]')
    await b.wait(()=>messages.self.waves?.boost)
    const hot=await waves(b)
    assert(hot.signature>38&&hot.speed>2200&&hot.resolution===897)
    await click(row)
    await click('[data-flight="8"]')
    await wait(()=>messages.self.waves?.out?.[0]?.state==='acquire')
    await wait(()=>document.querySelector('#locks [data-stop-group="8"][data-state="pending"]'))
    assert(!(await waves(b)).held)
    await p.keyboard.press('Alt+F2')
    await run(a,10,'oneWave')
    await b.wait(()=>messages.self.waves?.count===3&&messages.self.waves.held)
    const x=await waves(b)
    assert.equal(x.core||0,0)
    assert.equal(x.points,3)
    assert.equal(x.speed,880)
    assert.equal(x.range,57460)
    assert.equal(x.resolution,610)
    assert.equal(x.signature,38)
    assert(x.scram&&!x.boost)
    assert.deepEqual((await waves(a)).out.map(r=>[r.slot,!!r.repeat]),[[8,true],[9,true],[10,false]])
    await q.bringToFront()
    await b.click('#ew-summary')
    await b.wait(()=>document.querySelectorAll('#ew-report [data-source]').length===3)
    await b.click('#ew-report [data-source="'+one+'"]')
    await b.wait(()=>document.querySelector('#ew-report [data-source][aria-pressed=true]'))
    const jammer = q.locator('#ew-report [data-source="'+one+'"]').first()
    await jammer.click({modifiers:['Control']})
    await b.wait(id=>messages.self.sensors?.tracks.some(t=>t.id===id),one)
    await jammer.click({modifiers:['Control','Shift']})
    await b.wait(id=>!messages.self.sensors?.tracks.some(t=>t.id===id),one)
    await b.snapshot('tackle')
    for(const [width,height] of [[901,740],[730,630],[667,375],[320,615],[390,844]]) {
      await q.setViewportSize({width,height})
      // A Chrome viewport resize and the matchMedia change handler can
      // arrive in different frames. Measure the requested, painted HUD.
      await b.wait(([w,h])=>innerWidth===w && innerHeight===h &&
        document.querySelector('#ew-report')?.clientWidth>0 &&
        (w>=900 || document.querySelector('#mission')?.classList.contains('collapsed')),[width,height],3000)
      const clashes=await b.read(()=>{
        const label=['#mission','#jurisdiction','#toasts','#ew-summary','#ew-report','.viewtools']
        const seen=label.map(n=>[n,document.querySelector(n)?.getBoundingClientRect()]).filter(([,r])=>r?.width&&r.height)
        const errs=[]
        for(const [i,[k,r]] of seen.entries()){
          if(k.startsWith('#ew-') && (r.left<0||r.top<0||r.right>innerWidth+0.5||r.bottom>innerHeight+0.5))errs.push(k)
          for(const [v,s] of seen.slice(i+1)) {
            if(s.left<r.right-.5&&s.right>r.left+.5&&s.top<r.bottom-.5&&s.bottom>r.top+.5)errs.push(k+' / '+v)
          }
        }
        return errs
      })
      assert.deepEqual(clashes,[],'overlap at '+width+': '+clashes)
    }
    await b.snapshot('receiver-narrow')
    await p.bringToFront()
    await a.snapshot('fields')
    await click('#locks [data-stop-group="8"]')
    await p.keyboard.press('Alt+F2')
    await wait(()=>!messages.self.waves?.out?.some(r=>r.repeat))
    await b.wait(()=>!messages.self.waves?.held&&!messages.self.waves?.count,null,18000)
    await wait(()=>!messages.self.waves?.out?.length)
    assert.equal((await waves(b)).speed,2200)
    assert.equal((await waves(b)).range,84500)
    assert.equal(await q.locator('#ew-report [data-source]').count(),0)
    assert.deepEqual(errors,[])
    console.log('PASS dual pilot channels, delayed lock, single shot, core, drive, web, dampening, source selection and release')
  } catch(e) {
    console.error('combat',errors.slice(-3),await waves(a),await waves(b))
    await Promise.all([a.snapshot('attack-issue'),b.snapshot('response-issue')])
    throw e
  }
}

if(!process.argv.includes('--flight')) await game(bench,await data('spectrumDock'))
if(!process.argv.includes('--bench')) await game(flight,await data('spectrum'))

