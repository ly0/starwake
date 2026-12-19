// Rebuild from the same display calculations as the cockpit.
// From the project root, with esbuild 0.28.2 accessible as a dev tool
// or in ESBUILD_DIR, run node docs/fitting-139-src/generate.mjs
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
import {resolve,join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const esbuild=createRequire(import.meta.url)(process.env.ESBUILD_DIR || 'esbuild')
const dir=fileURLToPath(new URL('.',import.meta.url))
const root=process.cwd()
const output=resolve(dir,'../fitting-139.html')
const from=p=>read(join(dir,p),'utf8')
const text=p=>read(resolve(root,p),'utf8')
const catalog=JSON.parse(text('internal/sim/catalog.json'))
const {cast}=await import(pathToFileURL(join(root,'web/fitmedia.js')))
const C=Object.fromEntries('hulls skills frames modules emitters lenses hardware workshops'.split(' ').map(k=>[k,catalog[k]]))
const version=JSON.parse(text('package.json')).version
assert.equal(version,'0.140.0')
assert.equal(C.hardware.length,125)
const images={}
const media={}
for(let i=1;i<C.hardware.length;i++){
 const {model,whole,open}=cast(i)
 media[i]=model
 images[model] ||= [whole,open].map(f=>read(join(root,'web',f)).toString('base64'))
}
assert.equal(Object.keys(images).length,104)
const offlineAdapter={
 name:'offline-lab-context',
 setup(build) {
  // The bench has no active location, purchases, account or network.
  // Only the import bindings of the pure functions below are required.
  build.onLoad({filter:/\/web\/(ui|controls|galaxy)\.js$/},(x)=>{
   const name=x.path.split('/').at(-1)
   const binds={'ui.js':'has own items','controls.js':'busy','galaxy.js':'herePort role'}[name]
   const contents=binds.split(' ').map(k=>'export function '+k+'(){throw Error("Unavailable in an offline loadout")}').join('\n')
   return {contents:contents+(name==='ui.js'?'\n'+text('web/ui.js').match(/^export const roman = .*$/m)[0]:'')}
  })
 }
}
const kernel=await esbuild.build({
 stdin:{contents:`
   export {starter,pack,unpack,writeList,chooseHead,slots,rackSlots,labelOf,idOf,off,trialSeat,incompatibility} from './web/fitdata.js'
   export {speedAt,thresholdTime,glide,rangeLabel} from './web/propulsion.js'
   export {benefits} from './web/fitmedia.js'
   export {numbers,spend} from './web/fitphysics.js'
   export {fitReadiness,qualificationPaths,accessGoals} from './web/fitcourses.js'
   export {books,planLevels} from './web/education.js'
   export {foundation} from './web/coredata.js'
 `,resolveDir:root},
 write:false,plugins:[offlineAdapter],bundle:true,format:'iife',target:'es2020',charset:'utf8',
 platform:'browser',globalName:'Bench',legalComments:'none',metafile:true
})
const engine=kernel.outputFiles[0].text
assert(!/\b(fetch|XMLHttpRequest|WebSocket|localStorage|IndexedDB)\b/i.test(engine))
const photo=(n)=>'data:image/jpeg;base64,'+read(resolve(dir,'../fitting-139-'+n+'.jpg')).toString('base64')
const payload={...C,media,images,version}
const chunks={engine,style:from('bench.css'),app:from('bench.js'),data:JSON.stringify(payload).replaceAll('<','\\u003c'),study:photo('study'),family:photo('family')}
const html=from('shell.html').replace(/<!--@(\w+)-->/g,(_,key)=>{
 assert(key in chunks)
 assert(!(/<\/script/i.test(chunks[key])))
 return chunks[key]
})
assert(!html.includes('<!--@'))
if(process.argv.includes('--check'))assert(read(output).equals(Buffer.from(html)))
else if(!process.argv.includes('--test-core'))write(output,html)
console.log('UI kernel',Buffer.byteLength(engine),'bytes',Object.keys(kernel.metafile.inputs).length,'inputs',Object.keys(images).length*2,'renders')
console.log(Buffer.byteLength(html),'bytes',createHash('sha256').update(html).digest('hex'))
