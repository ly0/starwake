// Data tests don't depend on Chrome, WebGL or wall-clock playback speed.
import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type:'json' }
import { approachAt, approachProjection, profileChart } from '../web/portplot.js'
import { portHistory, visitsLink } from '../web/portbook.js'
import { travelLog } from '../web/travel.js'
import { portAt } from '../web/galaxy.js'

const path = [
  [0, 1000, 53, 1400, 50, 30, 35900, -115],
  [1, 999, 52, 1399, 50, 30, 100, -114],
]
const from = 0, to = 170242144
const r = {
  path, at: 1770000000000, kind:'auto', system:1, hull:152, model:5334, gap:1000, speed:53, ticks:1,
  from, to, name:'白鹿天垒', citadel:true, align:292, warp:293,
}
const s = { catalog, features:{portbook:true}, portbook:{serial:2,entries:[r]} }
const view = q=>portHistory({...s,portbook:{...s.portbook,entries:[q]}},{})
assert.equal(visitsLink({}),'')
assert.match(visitsLink(s),/到港记录/)
const inside=view(r)
assert.match(inside,/已在停靠圈内/)
assert.match(inside,/0\.2 s/)
assert.match(inside,/117\.2 s/)
assert.match(inside,/太阳熔炉/)
assert.match(inside,/1,000 m/)
const outside=view({...r,outside:true})
assert.doesNotMatch(outside,/已在停靠圈内/)
assert.match(outside,/略超 1 km/)
for(const kind of ['requested','withdraw','coast','passenger']){
  const html=view({...r,kind,name:'<img onerror="alert(1)">',origin:'<script>',path:null,ticks:kind==='passenger'?38:0,boarded:215})
  assert.doesNotMatch(html,/<img onerror|<script>|visit-stage|获准时距离/)
  if(kind==='passenger'){
    assert.match(html,/7\.6 s/)
    assert.match(html,/太空舱/)
  }
}
assert.deepEqual(approachAt(path,-5),path[0])
assert.deepEqual(approachAt(path,1),path.at(-1))
assert.deepEqual(approachAt(path,10),path.at(-1))
assert.deepEqual(approachAt(path,.5),[.5,999.5,52.5,1399.5,50,30,36000,-114.5])
assert.equal(approachAt([[0,1,1,0,0,0,100],[1,1,1,1,1,1,35900]],.5)[6],0)
for(const samples of [
  path, [path[0],[1,...path[0].slice(1)]],
  [path[0],[1,1000,8,1000,-25,999,35890,12],[3,1000,12,1100,45,700,22,0]],
  [path[0],[1,1000,8,1000,-25,999,35890,12],[5,...path[0].slice(1)]],
]){
  const result=profileChart({path:samples,ticks:samples.at(-1)[0]})
  assert.equal(result.ticks[0],0)
  assert.equal(result.ticks.at(-1),100)
  assert.doesNotMatch(JSON.stringify(result),/NaN|Infinity/)
  const map=approachProjection(samples)
  for(const p of samples){
    assert.deepEqual(approachAt(samples,p[0]),p)
    const [x,y]=map.project(p)
    assert(x>=27&&x<=393&&y>=28&&y<=136)
  }
}
// A dynamic site is never a moved gate. Inspect both endpoints, including
// a pre-history capsule trip, with and without current site access.
for(const known of [true,false])for(const reverse of [false,true]){
  const a=portAt(1,0),b=portAt(1,to)
  const row={at:r.at,from:reverse?b:a,to:reverse?a:b,hull:214,au:2.4,currentGate:true,currentHub:true}
  const state={catalog,scene:{sector:{id:1,orbit:0}},self:{docked:true},features:s.features,
    brief:{citadels:known?[{port:b,name:'测试<&城塞'}]:[],career:{travel:{seen:[1],first:[],legs:[row]}}}}
  const html=travelLog(state,{})
  assert.match(html,/归鸟/)
  assert.doesNotMatch(html,/测试<&城塞|当时高度|NaN|undefined/)
  if(known)assert.match(html,/测试&lt;&amp;城塞/)
  const prior=portHistory(state,{})
  assert.match(prior,/最近航段/)
  assert.doesNotMatch(prior,/visit-stage|获准时距离/)
  if(known)assert.match(prior,/测试&lt;&amp;城塞/)
}
console.log('Port book interpolation, ring threshold, projected tracks, station names and older capsule legs passed.')

