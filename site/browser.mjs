// Optional Chrome checks. Use the project's Playwright installation and an isolated profile.
import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {rootURL} from './catalog.mjs'
import {clips,home} from './paths.mjs'

const base=new URL(process.argv[2]||rootURL)
assert.equal(base.pathname,home)
assert(base.href===rootURL||base.origin==='http://127.0.0.1:'+base.port)
const chrome=await chromium.launch({channel:'chrome'})
try{
  const context=await chrome.newContext({locale:'zh-CN',serviceWorkers:'block'})
  const ports=[],issues=[]
  // Record the final navigation without ever contacting a player's server.
  await context.route(/^http:\/\/(?:localhost|127\.0\.0\.1):(?:8787|8791|8793)\//,async route=>{
    ports.push(route.request().url())
    await route.fulfill({contentType:'text/html',body:'<title>Test destination</title>'})
  })
  const page=await context.newPage()
  page.on('pageerror',err=>issues.push(err.message))
  page.on('response',r=>{if(r.status()>=400)issues.push([r.status(),new URL(r.url()).pathname])})
  const open=async path=>{
    const res=await page.goto(new URL(path,base).href,{waitUntil:'domcontentloaded'})
    assert.equal(res.status(),200,path)
    await page.waitForFunction(()=>document.body.innerText.length>40)
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path)
  }
  await open('web/flightline.html#PX')
  await page.waitForFunction(()=>/三维模型|舰型图模式/.test(document.querySelector('#state').textContent))
  assert.match(await page.locator('#state').textContent(),/三维模型\s+4 \/ 4/)
  await page.locator('[data-angle=bow]').click()
  await page.waitForSelector('[data-angle=bow][aria-pressed=true]')
  assert(await page.locator('#layer').evaluate(c=>c.width>0&&c.height>0&&!c.getContext('webgl2').isContextLost()))
  console.log('Four 3D hulls and bow camera OK')
  await open('')
  await page.keyboard.press('/')
  await page.fill('#query','母舰')
  await page.locator('#results a').first().waitFor()
  await page.keyboard.press('Escape')
  await page.click('.hero .primary')
  await page.waitForURL('**/read/operations-171/**')
  await page.waitForSelector('.prose')
  console.log('Home, search and first flight OK')

  await open('read/abyss/')
  const figure=page.locator('.prose img[src$="/abyss-array.avif"]').first()
  await figure.scrollIntoViewIfNeeded()
  const width=await figure.evaluate(async img=>{await img.decode();return img.naturalWidth})
  assert(width>0)
  await figure.click()
  const zoom=page.locator('#lightbox[open] img')
  assert.equal(await zoom.evaluate(async img=>{await img.decode();return img.naturalWidth}),width)
  await zoom.click()
  await page.locator('#lightbox.zoomed').waitFor()
  await page.keyboard.press('Escape')
  await zoom.waitFor({state:'detached'})

  // This tower has no literal portrait URL in the historical exhibits.
  // Exercise the catalogue's runtime image lookup through the actual search.
  await open('web/fieldbook.html')
  await page.waitForSelector('#list button')
  await page.fill('#query','5331')
  const tower=page.locator('#list button[data-id="5331"] img')
  const portrait=await tower.evaluate(async img=>{await img.decode();return img.src})
  assert.equal(portrait,new URL('web/art/mill/5331.webp',base).href)
  console.log('Facility portrait from the live catalogue OK')

  // Check both photographs through the original controls. Some old
  // simulators load the second URL only on demand, well after DOMContentLoaded.
  await open('docs/fitting-139.html')
  const photo=page.locator('#hero')
  const image=()=>photo.evaluate(async e=>{await e.decode();return e.src})
  const assembled=await image()
  assert.match(assembled,/\/web\/media\/(modules|drive|resonance)\/.+\.webp$/)
  await page.locator('#explode').click()
  const exploded=await image()
  assert.notEqual(exploded,assembled)
  await page.locator('#explode').click()
  assert.equal(await image(),assembled)
  await open('output/星潮-作战实测.html')
  const slide=()=>page.locator('img#photo').evaluate(async e=>{await e.decode();return e.src})
  const first=await slide()
  assert.match(first,/\/frames\/[a-f0-9]{64}\.avif$/)
  await page.locator('#next').click()
  await page.waitForFunction(old=>document.querySelector('img#photo').src!==old,first)
  assert.notEqual(await slide(),first)
  console.log('Fitting, exploded model and contact sheet OK')

  // The old bookmark initially receives the custom 404, not the chapter.
  const bookmark=await context.newPage()
  try{
    const old=await bookmark.goto(new URL('docs/abyss-array.jpg',base).href,{waitUntil:'commit'})
    assert.equal(old.status(),404)
    await bookmark.waitForURL(new URL('docs/abyss-array.avif',base).href)
    assert.equal(await bookmark.locator('img').evaluate(async img=>{await img.decode();return img.naturalWidth}),width)
    const original=await bookmark.goto(new URL('docs/rangeport-333/bay.jpg',base).href,{waitUntil:'commit'})
    assert.equal(original.status(),404)
    await bookmark.waitForURL(new URL('docs/rangeport-333/bay.avif',base).href)
    assert.equal(await bookmark.locator('img').evaluate(async img=>{await img.decode();return img.naturalWidth}),1512)
    const id='frames/0060e9016ca6fb09e4df8be3caaea5ea2c95180bd594df902ee92c42a1f28087'
    const slide=await bookmark.goto(new URL(id+'.jpg',base).href,{waitUntil:'commit'})
    assert.equal(slide.status(),404)
    await bookmark.waitForURL(new URL(id+'.avif',base).href)
    assert.deepEqual(await bookmark.locator('img').evaluate(async img=>{
      await img.decode()
      return [img.naturalWidth,img.naturalHeight]
    }),[1440,900])
    console.log('Figure, zoom, loose, chapter and slide bookmarks OK',width)
  }finally{await bookmark.close()}

  for(const path of ['read/welcome/','docs/helm-140.html','output/Starwake-151.html','output/Starwake-158/index.html','output/白鹿径-星门实测.html']){
    await open(path)
    const link=page.locator('a[href^="http://127.0.0.1:"]').first()
    const next=await link.evaluate(a=>a.href)
    const before=ports.length
    const dialog=page.getByRole('dialog',{name:'本机服务'})
    await link.click()
    await dialog.waitFor({timeout:4000})
    assert.equal(ports.length,before)
    assert.equal(await dialog.getByRole('link',{name:'启动指南',exact:true}).getAttribute('href'),new URL('read/welcome/',base).href)
    await dialog.getByText('返回',{exact:true}).click()
    await dialog.waitFor({state:'detached'})
    await link.click()
    const [target]=await Promise.all([
      context.waitForEvent('page',{timeout:6000}),
      dialog.getByText('已启动，继续').click()
    ])
    await target.waitForLoadState('domcontentloaded')
    assert.equal(await target.title(),'Test destination')
    assert.deepEqual(ports.slice(before),[next])
    assert.equal(await dialog.count(),0)
    await target.close()
    console.log('Local launch OK',path)
  }

  for(const width of [1440,390]){
    await page.setViewportSize({width,height:880})
    await open('read/canopy-280/')
    const pairs=page.locator('article .comparison')
    assert.equal(await pairs.count(),3)
    for(const pair of await pairs.all()){
      const area=pair.locator('.compare-frame'),images=area.locator('img')
      await area.scrollIntoViewIfNeeded()
      const sizes=await images.evaluateAll(imgs=>Promise.all(imgs.map(async img=>{
        if(!img.complete)await new Promise(resolve=>{
          img.addEventListener('load',resolve,{once:true})
          img.addEventListener('error',resolve,{once:true})
        })
        if(!img.naturalWidth)throw Error('Comparison image failed '+img.src)
        await img.decode()
        return [img.naturalWidth,img.naturalHeight]
      })))
      assert.equal(sizes.length,2)
      assert.deepEqual(sizes[1],sizes[0])
      const slider=pair.locator('input')
      await slider.focus()
      await slider.press('ArrowRight')
      assert.equal(await slider.inputValue(),'51')
      await pair.locator('button').last().click()
      assert.equal(await slider.inputValue(),'0')
      await pair.locator('button').first().click()
      assert.equal(await slider.inputValue(),'100')
      await area.scrollIntoViewIfNeeded()
      const box=await area.boundingBox()
      assert(box.width>240&&box.height>160)
      const y=box.y+box.height*.5
      await page.mouse.move(box.x+box.width*.91,y)
      await page.mouse.down()
      await page.mouse.move(box.x+box.width*.33,y,{steps:6})
      await page.mouse.up()
      assert(Math.abs(Number(await slider.inputValue())-33)<=1)
      assert(!await page.locator('#lightbox').isVisible())
      for(const [i,x]of [[0,.12],[1,.86]]){
        await page.mouse.click(box.x+box.width*x,y)
        const zoom=page.locator('#lightbox img')
        await zoom.waitFor({state:'visible',timeout:3000})
        assert.equal(await zoom.getAttribute('src'),await images.nth(i).evaluate(img=>img.src))
        await page.keyboard.press('Escape')
        await zoom.waitFor({state:'hidden'})
      }
    }
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    // Immediately reopen another image, before the first close event
    // is delivered. It must keep its URL even after the next paint.
    const quick=pairs.first().locator('img')
    await quick.evaluateAll(([left,right])=>{
      left.click()
      document.querySelector('#lightbox').close()
      right.click()
    })
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
    const enlarged=page.locator('#lightbox[open] img')
    assert.equal(await enlarged.getAttribute('src'),await quick.last().evaluate(n=>n.src))
    await page.keyboard.press('Escape')
    console.log('Matched landscape pairs, drag, zoom and keyboard OK',width)
  }
  {
    const touch=await context.newCDPSession(page)
    await touch.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2})
    const pair=page.locator('article .comparison').last()
    await pair.evaluate(n=>n.scrollIntoView({block:'center'}))
    const area=await pair.locator('.compare-frame').boundingBox()
    const send=(type,x)=>touch.send('Input.dispatchTouchEvent',{
      type,touchPoints:type==='touchEnd'?[]:[{x:area.x+x*area.width,y:area.y+area.height*.5}]
    })
    // Begin on a photo to exercise Chrome's implicit capture transfer.
    await send('touchStart',.1)
    for(let i=2;i<=8;i++)await send('touchMove',i/10)
    await send('touchEnd')
    assert(Math.abs(Number(await pair.locator('input').inputValue())-80)<=1)
    assert(!await page.locator('#lightbox').isVisible())
    await touch.send('Emulation.setTouchEmulationEnabled',{enabled:false})
    await touch.detach()
    console.log('Touch comparison OK')
  }

  await page.setViewportSize({width:390,height:840})
  await open('films/armada-512/#t=19.738')
  const chapters=page.locator('.fly-worlds [data-jump]')
  assert.equal(await chapters.count(),6)
  await page.waitForSelector('.fly-worlds [data-jump="19.738"][aria-pressed=true]')
  assert.equal(await page.locator('.fly-band a').getAttribute('href'),'http://127.0.0.1:8793/?yard=armada')
  await page.evaluate(()=>{location.hash='t=84.335'})
  await page.waitForSelector('.fly-worlds [data-jump="84.335"][aria-pressed=true]')
  assert.equal(await page.locator('.fly-worlds [aria-pressed=true]').count(),1)
  assert(await page.locator('video').evaluate(v=>v.paused&&v.preload==='none'))
  const edition=async name=>{
    const links=page.locator('.battle-editions a')
    assert.equal(await links.count(),4)
    assert(await links.evaluateAll(rows=>rows.every(a=>a.getBoundingClientRect().right<=innerWidth)))
    await page.locator(`.battle-editions a[href$="/films/${name}/"]`).click()
  }
  await edition('armada-5122-watch-4k')
  await page.waitForURL(new URL('films/armada-5122-watch-4k/',base).href)
  assert.equal(await chapters.count(),11)
  assert(await page.locator('video').evaluate(v=>v.paused&&v.preload==='none'&&v.networkState!==2))
  await page.evaluate(()=>{location.hash='t=115.884'})
  await page.waitForSelector('.watch-cuts [data-jump="115.884"][aria-pressed=true]')
  assert.equal(await page.locator('.watch-cuts [aria-pressed=true]').count(),1)
  assert(await chapters.evaluateAll(all=>all.every(el=>el.scrollWidth<=el.clientWidth+1)))
  await edition('armada-5124-bridge')
  await page.waitForURL(new URL('films/armada-5124-bridge/',base).href)
  assert.equal(await chapters.count(),6)
  await page.evaluate(()=>{location.hash='t=34.3'})
  await page.waitForSelector('.fly-worlds [data-jump="34.3"][aria-pressed=true]')
  assert(await page.locator('video').evaluate(v=>v.paused&&v.preload==='none'&&v.networkState!==2))
  await edition('armada-5128-pursuit')
  await page.waitForURL(new URL('films/armada-5128-pursuit/',base).href)
  assert.equal(await chapters.count(),6)
  await page.evaluate(()=>{location.hash='t=62'})
  await page.waitForSelector('.fly-worlds [data-jump="62"][aria-pressed=true]')
  assert(await page.locator('video').evaluate(v=>v.paused&&v.preload==='none'&&v.networkState!==2))
  await edition('armada-5136-volley')
  await page.waitForURL(new URL('films/armada-5136-volley/',base).href)
  assert.equal(await chapters.count(),6)
  await page.evaluate(()=>{location.hash='t=79.783'})
  const last='.fly-worlds [data-jump="79.783"][aria-pressed=true]'
  await page.waitForSelector(last)
  for(const mode of ['4k','hd']){
    await page.locator('button[data-quality="'+mode+'"]').click()
    const selected=page.locator('a[data-download="'+mode+'"]')
    assert.equal(await page.locator('video').getAttribute('src'),await selected.getAttribute('href'))
    assert.equal(new URL(page.url()).searchParams.get('quality'),mode==='4k'?mode:null)
    assert.equal(await page.locator(last).count(),1)
    assert(await page.locator('video').evaluate(v=>v.paused&&v.preload==='none'&&v.networkState!==2))
  }
  await edition('armada-512')
  await page.waitForURL(new URL('films/armada-512/',base).href)
  assert.equal(await chapters.count(),6)
  console.log('Five battle recordings, chapter links and opt-in 4K OK')
  const clip=Object.values(clips).sort((a,b)=>a.bytes-b.bytes)[0]
  await open('films/'+clip.file.slice(0,-4)+'/#t=1')
  const button=page.locator('.poster-play')
  const video=page.locator('video')
  assert(await video.evaluate(v=>v.paused&&v.preload==='none'))
  await button.click()
  await page.waitForFunction(()=>{const v=document.querySelector('video');return v.error||v.currentTime>=1.1&&v.readyState>=2})
  assert(await video.evaluate(v=>!v.error&&v.videoWidth>0))
  await video.evaluate(v=>{v.currentTime=v.duration-0.25})
  await button.waitFor({timeout:8000})
  assert(await video.evaluate(v=>v.ended))
  await button.click()
  await page.waitForFunction(()=>{const v=document.querySelector('video');return !v.paused&&v.currentTime>0&&v.currentTime<1})
  await video.evaluate(v=>v.pause())
  console.log('Mobile layout, video, seek and replay OK',clip.file)
  assert.deepEqual(issues,[])
  console.log('PASS',base.href,'Chrome',chrome.version())
}finally{
  await chrome.close()
}
