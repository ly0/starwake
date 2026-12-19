// From the project root, run node docs/verify-ballistics-160.mjs with Chrome installed.
// Everything is local. Only a temporary Go overlay and an isolated Chrome profile are used.
import {execFileSync} from 'node:child_process'
import {readFileSync as read,writeFileSync as write,mkdtempSync,rmSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'

function vectors(){
  const tmp=mkdtempSync(join(tmpdir(),'starwake-ballistics-'))
  try{
    const options=join(tmp,'overlay.json')
    const results=join(tmp,'expected.json')
    write(options,JSON.stringify({Replace:{[resolve('internal/sim/publication_check_test.go')]:resolve('docs/ballistics-benchmark-160.go.txt')}}))
    execFileSync('go',['test','-overlay',options,'-run','^TestBallisticPublication$','-count=1','./internal/sim'],{
      stdio:'inherit',env:{...process.env,SW_FORECAST:results}
    })
    return JSON.parse(read(results,'utf8'))
  }finally{
    rmSync(tmp,{recursive:true})
  }
}

const cases=vectors()
assert.equal(cases.length,45733)
const chrome=await chromium.launch({channel:'chrome',headless:true})
try{
  const p=await chrome.newPage()
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  p.on('requestfailed',req=>errors.push(req.url()))
  await p.context().setOffline(true)
  await p.goto(pathToFileURL(resolve('docs/ballistics-160.html')).href)
  const result=await p.evaluate(rows=>{
    const max=[0,0,0,0,0], types={gun:0,intercept:0,outOfRange:0}
    const all=new Set()
    for(const row of rows){
      const [weapon,ship,load,target,d,cross,axial,chance,effective,eta,angular,dps]=row
      const map=db.guns[weapon]
      all.add([weapon,ship,load].join('/'))
      solution=db.values[map.hulls[ship][map.rounds.indexOf(load)]]
      flight=solution[11]>0
      settings={r1:db.ships[ship].rim,r2:db.ships[target].rim,signature:db.ships[target].sig,lateral:cross,radial:axial}
      const g=forecast(d)
      const outputs=[g.chance,g.mult,g.time||0,flight?angular:g.angular,chargeAmount(solution)*5/solution[4]]
      const oracle=[chance,effective,eta,angular,dps]
      const diff=outputs.map((x,i)=>Math.abs(x-oracle[i]))
      if(diff.some(delta=>!Number.isFinite(delta)||delta>1e-7))throw new Error(JSON.stringify({row,outputs,settings}))
      diff.forEach((e,i)=>max[i]=Math.max(max[i],e))
      types[flight?(g.time?'intercept':'outOfRange'):'gun']++
    }
    return {checked:all.size,types,max}
  },cases)
  assert.equal(result.checked,cases.length)
  assert.ok(Object.values(result.types).every(x=>x>0))
  assert.deepEqual(errors,[])
  console.log('PASS Chrome vs sector',JSON.stringify(result))
}finally{
  await chrome.close()
}
