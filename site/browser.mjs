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
  assert.match(first,/\/frames\/[a-f0-9]{64}\.jpg$/)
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
    console.log('Figure, zoom, old bookmark OK',width)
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

  await page.setViewportSize({width:390,height:840})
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
