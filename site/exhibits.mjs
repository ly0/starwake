// Exercise the archived viewers through their own controls. A valid gzip
// file may still be blocked by the document policy or the viewer's loader.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {rootURL} from './catalog.mjs'
import {home} from './paths.mjs'

const base=new URL(process.argv[2]||rootURL)
assert.equal(base.pathname,home)
assert(base.href===rootURL||base.origin==='http://127.0.0.1:'+base.port)
const cases=[
  ['output/Starwake-151-3D.html','[data-version="1"]'],
  ['output/Starwake-152.html','[data-angle="side"]'],
  ['output/Starwake-153.html','[data-mode="ship"]'],
  ['docs/circuit-137-replay.html','[data-case="crime"]'],
  ['output/星潮-星港分级.html','#edge'],
  ['output/星潮-星港改型试验.html','[data-sample="9"]'],
]
const chrome=await chromium.launch({channel:'chrome',args:['--enable-gpu','--enable-unsafe-swiftshader']})
try{
  for(const [file,selector] of cases){
    const page=await chrome.newPage({
      viewport:{width:1360,height:852},reducedMotion:'reduce',serviceWorkers:'block',
    })
    const issues=[],blocks=new Set()
    page.on('pageerror',e=>issues.push(e.message))
    page.on('requestfailed',r=>issues.push(r.url().slice(0,128)))
    page.on('response',r=>{
      if(r.status()>=400)issues.push([r.status(),r.url().slice(0,128)])
      if(r.url().startsWith(new URL('blocks/',base).href))blocks.add(r.url())
    })
    await page.addInitScript(()=>{
      window.submitted=0
      document.addEventListener('click',()=>{window.beforeSwitch=window.submitted},true)
      const gl=WebGL2RenderingContext.prototype
      for(const method of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
        const draw=gl[method]
        gl[method]=function(...args){
          const value=draw.apply(this,args)
          if(this.canvas.isConnected)window.submitted+=args[method.startsWith('drawArrays')?2:1]
          return value
        }
      }
    })
    const response=await page.goto(new URL(file,base).href,{waitUntil:'domcontentloaded'})
    assert.equal(response.status(),200,file)
    await page.waitForFunction(()=>window.submitted>7000)
    await page.waitForLoadState('networkidle')
    const button=page.locator(selector)
    assert.notEqual(await button.getAttribute('aria-pressed'),'true')
    await button.click()
    await page.waitForFunction(key=>document.querySelector(key)?.getAttribute('aria-pressed')==='true'&&
      window.submitted>window.beforeSwitch,selector)
    await page.waitForLoadState('networkidle')
    assert(blocks.size>0,file)
    assert.deepEqual(issues,[],file)
    console.log(file,blocks.size,'blocks and camera switch OK')
    await page.close()
  }
  console.log('PASS',cases.length,'exhibits in Chrome',chrome.version())
}finally{
  await chrome.close()
}
