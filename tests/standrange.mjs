// Different interfaces, same private yard. Verify the pilot gets a
// stand-off on the public surface, never a concealed dock request.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const fixture = await chartworld('citadelmenu')
const distances = [10, 20, 30, 50, 70, 100]
const menu = '.berth-menu:not([hidden])'
const context = '#context:not([hidden])'
const sky = '#sky-menu:not([hidden])'
async function flight(u, own) {
  const {p, click, wait, snapshot} = u
  const right = selector => p.locator(selector).first().click({button:'right',timeout:8500})
  const esc = () => p.keyboard.press('Escape')
  await wait(() => messages.self.docked && messages.brief.citadels?.some(c => c.name === '鹭岛'))
  const site = await p.evaluate(() => messages.brief.citadels.find(c => c.name === '鹭岛'))
  const row = '#rows [data-hop="citadel-' + site.id + '"]'
  const post = '.premise[data-site="' + site.id + '"]'
  const options = async (root, tag) => {
    await p.locator(root+' .stand-off').waitFor({state:'visible', timeout:7000})
    const q=await p.locator(root+' .stand-off button:not(.stand-plot)').evaluateAll((buttons, k)=>buttons.map(b=>{
      const r=b.getBoundingClientRect()
      return [b.getAttribute('data-'+k), Number(b.dataset.site), !b.disabled && r.left>=0 && r.right<=innerWidth+1 &&
        r.top>=0 && r.bottom<=innerHeight+1 && b.scrollWidth<=b.clientWidth+1]
    }),tag)
    assert.deepEqual(q, distances.map(n=>['stand'+n,site.id,true]))
  }
  try {
    if (own) {
      await u.open('guild')
      await u.tab('premises')
      await right(post)
      assert.equal(await p.locator(menu+' [data-berth-op=citadelWarp]').count(),0)
      assert.equal(await p.locator(menu+' .stand-off').count(),0)
      await esc()
      await u.close()
    }
    await p.keyboard.press('d')
    await wait(()=>!messages.self.docked && document.querySelector('#rows [data-hop^=citadel-]'))
    const km=own?30:100
    if(own) {
      await right(row)
      await options(context,'flyto')
      const timing=await p.locator(row).evaluate(el=>[el.children[3].textContent,document.querySelector('#subject').textContent])
      assert(timing[0].endsWith(' s') && timing[1].includes(timing[0]),JSON.stringify(timing))
      await snapshot('stand-overview')
      await esc()
      await right('#commands [data-flyto=warp]')
      await options(context,'flyto')
      await esc()
      await click('[data-filter=system]')
      await click('[data-directory="1"]')
      await right('#rows [data-address="-'+site.id+'"]')
      await options(context,'flyto')
      await esc()
      await click('[data-filter=all]')
      await p.keyboard.press('Shift+o')
      await right('.ct-ports [data-key="post-'+site.id+'"]')
      await options(menu,'berth-op')
      await esc()
      await u.close()
      await u.open('guild')
      await u.tab('premises')
      await right(post+' strong')
      await options(menu,'berth-op')
      await snapshot('stand-corp')
      await click(menu+' [data-berth-op=stand30]')
      assert(!(await p.locator('#dialog').isVisible()))
    } else {
      await p.setViewportSize({width:390,height:844})
      await click('#sky-index')
      await click('[data-sk-tab=citadels]')
      await right('[data-sk-row="'+Math.floor(site.port/4096)+'"]')
      await options(sky,'sky-op')
      await snapshot('stand-sky')
      await click(sky+' [data-sky-op=stand100]')
    }
    await wait(n=>messages.self.inbound?.stand===n,km)
    const f=await p.evaluate(()=>messages.self.inbound)
    assert(!f.order && !f.dock && Math.abs(f.gap-1000*km)<=2500)
    assert.equal(f.port.id,'yard-'+site.id.toString(16))
    await wait(()=>messages.self.action==='cross',null,80000)
    await wait(n=>document.querySelector('#banner')?.textContent.includes(n+' km'),km)
    assert.equal(await p.locator('[data-act=stayOutside]').count(),0)
    await snapshot('stand-flight-'+km)
    await wait(()=>messages.self.action!=='cross',null,80000)
    await p.waitForTimeout(2800)
    const landing=await p.evaluate(id=>{
      const a=messages.scene.entities.find(x=>x.id===messages.self.id)
      const b=messages.scene.entities.find(x=>x.id===id)
      return [messages.self.action,!!messages.self.docked,!!messages.self.dockEntry,Math.round(1000*window.testGap(a,b))]
    },f.port.id)
    assert.deepEqual(landing.slice(0,3),['idle',false,false])
    assert(Math.abs(landing[3]-f.gap)<1200, JSON.stringify([landing,f]))
    if (own) {
      await u.open('guild')
      await u.tab('premises')
      await right(post)
      assert.equal(await p.locator(menu+' .stand-off').count(),0)
      assert.equal(await p.locator(menu+' [data-berth-op=citadelDock]').innerText(),'停靠')
    }
    console.log('PASS',own?'corp':'sky','requested',km,'km exit',f.gap,'m coast',landing[3],'m')
  } catch (e) {
    console.error('stage',own,await p.evaluate(()=>[messages.self?.action,messages.self?.inbound?.stand,document.querySelector('#banner')?.textContent]))
    await snapshot('stand-issue-'+own)
    throw e
  }
}

await game(async(pilot,errors)=>{
  const [owner,member]=await Promise.all([pilot(1440,900,0),pilot(1200,780,1)])
  await Promise.all([flight(owner,true),flight(member,false)])
  assert.deepEqual(errors,[])
}, fixture)
