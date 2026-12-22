import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import {gridBasis} from '../web/heightfield.js'
import {plantingFrame} from '../web/planting.js'
import {Crust} from '../web/crust.js'
import {floorSampler,vergeCache,vergeSize} from '../web/stand.js'
import {groundTilt} from '../web/rubble.js'
import { grassTuft,grassCell,settleGrass } from '../web/meadow.js'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

// Project every fan horizontally. Even from directly overhead the foot
// and tip must not coincide. Three rays must surround the same point.
let fans = 0,
  lowest = Infinity,
  angles = 0
for (const lush of [false, true]) {
  for (let n = 0; n < 128; n++) {
    const seed = 3393825144 + n * 457171
    const g = grassTuft(seed, lush),
      twin = grassTuft(seed, lush)
    const { position: p, tussock: root, normal, uv } = g.attributes
    assert.equal(root.count, (lush ? 10 : 7) * 12)
    assert.equal(g.index.count, p.count * 1.5)
    assert.ok(g.index.array.every((i) => i < p.count))
    for (const key in g.attributes) {
      const a = g.attributes[key]
      assert.equal(a.count, p.count)
      assert.ok(a.array.every(Number.isFinite))
      assert.deepEqual(a.array, twin.attributes[key].array)
    }
    assert.ok(uv.array.every((x) => x > 0 && x < 1))
    const point = (i) => new Vector3().fromBufferAttribute(p, i)
    const middle = (i) => point(i).lerp(point(i + 1), 0.5)
    for (let j = 0; j < p.count; j += 12) {
      const heel = new Vector3(root.getX(j), 0, root.getY(j))
      const rays = []
      for (let k = j; k < j + 12; k++) {
        assert.equal(root.getX(k), heel.x)
        assert.equal(root.getY(k), heel.z)
        assert.ok(Math.abs(new Vector3().fromBufferAttribute(normal, k).length() - 1) < 1e-6)
      }
      for (let k = j; k < j + 12; k += 4) {
        const a = middle(k),
          b = middle(k + 2)
        assert.ok(a.y < -0.1 && b.y > 0.4)
        a.y = b.y = 0
        assert.ok(a.distanceTo(heel) < 0.017)
        const left = point(k + 2).sub(point(k)),
          right = point(k + 3).sub(point(k + 1))
        assert.ok(left.distanceTo(right) < 1e-6)
        const outward = b.clone().sub(a)
        const area = outward.cross(point(k + 1).sub(point(k))).length()
        assert.ok(area > 0.029)
        lowest = Math.min(lowest, area)
        rays.push(b.clone().sub(heel).normalize())
        // The footprint moves straight to its own root at both LOD limits.
        for (const fade of [0, 0.125, 0.281, 0.51, 0.88, 1]) {
          assert.ok(a.clone().lerp(heel, fade).distanceTo(heel) < 0.017)
        }
        fans++
      }
      for (let m = 0; m < 3; m++) {
        assert.ok(rays[m].dot(rays[(m + 1) % 3]) < 0)
        angles++
      }
    }
    g.dispose()
    twin.dispose()
  }
}
console.log({ fans, lowest, angles })

// Recompute the ground independently of the packed worker grid,
// including both sides of the slope diagonal and the neighbour ring.
for (const [course,spots] of [['cameraProof',[[0,-64,128],[0,-128,256],[1,0,0]]],
 ['cameraProof/coral',[[2,1536,-896],[2,1152,320],[1,-640,-256]]]]){
 const {chart}=await chartworld(course)
 const c=new Crust(chart)
 const g=grassTuft(c.seed,c.terrain===7)
 const count=g.attributes.tussock.count/12
 let roots=0,across=0,high=0,old=0,peak=0,slip=0
 for(const [site,ux,uz] of spots){
    const origin=chart.sites[site].at
    const foot=floorSampler(c,gridBasis(origin),false)
    const place=plantingFrame(c.R,origin)
    const cache=vergeCache(c,origin,1,true)
    const frame=cache.update(ux,uz,true)
    for (const tile of frame.cells){
       const data=tile.instances,n=data.length/6
       if(n===0)continue
       assert.equal(tile.loose.length,35**2)
       const geo=grassCell(g,n)
       const matrix=new Float32Array(n*16)
       for(let j=0;j<n;j++){
         const i=6*j,tall=data[i+4]
         place(matrix,j,data[i]+tile.x,data[i+1],data[i+2]+tile.z,data[i+3],.59+.62*tall,tall*(.71+.173*data[i+5]),.63+.624*tall,tile)
         groundTilt(matrix,j,tile.inclines)
       }
       settleGrass(tile,matrix,n,c.R,geo,vergeSize)
       const {tussock,footA,footB,footC}=geo.attributes
       const grooves=[footA.array,footB.array,footC.array]
       for(let j=0;j<n;j++){
         const m=16*j
         for(let k=0;k<count;k++){
           const x=tussock.getX(k*12),z=tussock.getY(k*12)
           const h=grooves[k>>2][4*j+(k&3)]
           const rx=matrix[m+12]+x*matrix[m]+z*matrix[m+8]+h*matrix[m+4]
           const y=matrix[m+13]+x*matrix[m+1]+z*matrix[m+9]+h*matrix[m+5]
           const rz=matrix[m+14]+x*matrix[m+2]+z*matrix[m+10]+h*matrix[m+6]
           const px=(tile.x+rx)*c.R/(c.R+y),pz=(tile.z+rz)*c.R/(c.R+y)
           const terrain=foot.at(px,pz,2)
           assert.ok(Number.isFinite(terrain)&&Number.isFinite(h))
           const delta=terrain-y
           peak=Math.max(peak,Math.abs(delta-.0025))
           const before=-.0025-h*matrix[m+5]
           high+=Number(before>.02)
           old=Math.max(old,before)
           if(Math.max(Math.abs(px-tile.x),Math.abs(pz-tile.z))>vergeSize/2)across++
           for(const step of [0,.21,.54,1]){
             // Both edges of each fan converge on the same root.
             const a=k*12
             const s=(g.attributes.position.getX(a)+g.attributes.position.getX(a+1))*.5
             const t=(g.attributes.position.getZ(a)+g.attributes.position.getZ(a+1))*.5
             slip=Math.max(slip,Math.abs(step*(s-x)),Math.abs(step*(t-z)))
           }
           roots++
         }
       }
       geo.dispose()
    }
 }
 g.dispose()
 console.log({course,roots,across,peak,slip,high,old})
 assert.ok(roots>25000&&across>10)
 assert.ok(peak<.000625&&slip<.000001)
}

if (!process.argv.includes('--data')) {
  for (const id of ['cameraProof', 'cameraProof/coral']) {
    const { chart, routes } = await chartworld(id)
    await game(
      async (pilot, errors) => {
        const { p } = await pilot(1216, 806, 0)
        const pass = 'high'
        const stats = await p.evaluate(grassCover, { chart, state: routes[0][0], pass })
        console.log(id, stats)
        if (process.argv.includes('--require-device')) assert.equal(stats.mode, 'high')
        assert.ok(stats.cells > 0 && stats.instances > 200)
        assert.ok(stats.changed > 615)
        assert.ok(stats.repeated < stats.changed * 0.1)
        assert.deepEqual(errors, [])
      },
      { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
    )
  }
}
async function grassCover({ chart, state, pass }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const view = await landscape(canvas, chart, undefined, 'auto')
  try {
    const island = chart.terrain === 0
    const at = island
      ? offsetPoint(chart.sites[2].at, 1498, 891, chart.radius)
      : offsetPoint(chart.sites[0].at, -31, -80, chart.radius)
    Object.assign(state, {
      at,
      height: view.c.level(at) + 16,
      skids: 16 - 6.627,
      groundSpeed: 0,
      speed: 0,
      vs: 0,
      yaw: ((island ? 43 : 201) * Math.PI) / 180,
      pitch: 0,
      bank: 0,
      throttle: 0,
      thrust: 0,
    })
    view.resize(884, 504, 1)
    await view.prepare(state, 'max')
    view.lens(true)
    view.drag(0, 0.355)
    const draw = (t = 2710) =>
      view.render(state, t, {
        cut: true,
        force: true,
        quality: pass === 'high' ? 'high' : 'basic',
        preload: 'max',
        weather: { seconds: t, preset: 'clear' },
      })
    for (let i = 0; i < 480; i++) {
      const ok = draw(2708 + Math.min(i, 90) * 0.02)
      await new Promise(requestAnimationFrame)
      const mode = view.lightStatus()
      if (ok !== false && i >= 3 && (pass !== 'high' || mode === 'high' || mode === 'unavailable')) break
    }
    draw()
    const mode = view.lightStatus()
    const source = mode === 'high' ? document.querySelector('.da-uplight') : canvas
    const output = document.createElement('canvas')
    output.width = 384
    output.height = 216
    const ctx = output.getContext('2d', { willReadFrequently: true })
    const image = () => {
      ctx.drawImage(source, 0, 0, 384, 216)
      return ctx.getImageData(0, 0, 384, 216).data
    }
    const base = image()
    function compare() {
      const next = image()
      let changed = 0
      for (let i = 0; i < base.length; i += 4) {
        if (
          Math.abs(base[i] - next[i]) +
            Math.abs(base[i + 1] - next[i + 1]) +
            Math.abs(base[i + 2] - next[i + 2]) >
          48
        )
          changed++
      }
      return changed
    }

    const active = new Set()
    let instances = 0
    view.scene.traverse((obj) => {
      if (!obj.geometry?.attributes.tussock || !obj.isInstancedMesh || !obj.visible || !obj.count) return
      if (obj.geometry.attributes.tussock.count !== (island ? 84 : 120)) throw Error('grass fan count')
      instances += obj.count
      active.add(obj)
    })
    for (const obj of active) obj.material.visible = false
    draw()
    const changed = compare()
    for (const obj of active) obj.material.visible = true
    draw()
    const repeated = compare()
    if (view.gl.getContext().getError()) throw Error('tussock renderer')
    return { mode, cells: active.size, instances, changed, repeated }
  } finally {
    view.dispose()
    canvas.remove()
  }
}
