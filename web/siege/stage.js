import { singularity } from './singularity.js'
import * as T from 'three'
import { V, altar, portBreak, towerBreak } from './course.js'
import { portExposure } from '../portflash.js'
import { eclipse } from './eclipse.js'
import { arm } from './artillery.js'
import { alloys } from './cladding.js'
import { facilities } from './collapse.js'
import { flotilla } from './ships.js'
import { choreography } from './volley.js'
import { dolly } from './lenses.js'
import { optics } from '../optics.js'
import { broadside } from '../broadside.js'
import { fleetShadows } from '../fleetshadow.js'
import { orbitalFragments } from '../ejecta.js'
import { gasField } from '../astralfog.js'
import { breakLight } from '../breaklight.js'

export async function theatre(canvas, simple, reduced) {
  const renderer = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance', antialias: false })
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(46, 1, 0.014, 1900)
  const core = singularity()
  const glass = optics(renderer, scene, core)
  const shadow = fleetShadows(renderer, scene)
  const rocks = orbitalFragments(scene)
  const guns = broadside(scene)
  const breakup = breakLight(scene, canvas)
  const [sun, maps, fleet] = await Promise.all([eclipse(scene), alloys(), flotilla(scene)])
  const { ships } = fleet
  arm(ships)
  const complexes = facilities(scene, maps, ships)
  const flare = portExposure(canvas)
  const portHit = complexes.cut.aim(portBreak)
  const firstLoss = Math.min(...Array.from(ships.values(), (ship) => ship.death))
  const { play, followMissile } = choreography(guns, breakup, ships, core, complexes)
  let quality,
    previous = -1
  const planet = V()
  function resize(w, h, lightweight = simple) {
    simple = lightweight
    camera.aspect = w / h
    const scale = Math.min(
      simple ? 1.5 : 2,
      devicePixelRatio,
      Math.sqrt((simple ? 1220000 : 5200000) / (w * h)),
    )
    renderer.setPixelRatio(scale)
    renderer.setSize(w, h, false)
    quality = !simple && renderer.extensions.has('EXT_color_buffer_float')
    glass.resize(true, true)
  }
  function draw(t, orbit) {
    // The first torn hull introduces the plating, ejecta and spall programs.
    // Submit them in the real lighting pass behind the loading screen, then
    // replace the frame synchronously before starting the clock or sound.
    if (previous < 0 && quality && Number.isFinite(firstLoss)) render(firstLoss + 0.09)
    return render(t, orbit)
  }
  function render(t, orbit) {
    const cut = dolly(camera, t, orbit, followMissile)
    if (t < previous || t - previous > 0.36) guns.start(null, t)
    previous = t
    core.update(camera, t)
    complexes.update(t, renderer, camera, quality)
    fleet.pose(t, camera, simple)
    guns.start(camera, t, 'siege')
    play(t, camera, canvas.height, simple, sun.primary.position)
    planet.subVectors(sun.world, camera.position).normalize()
    const focus = quality ? [t < 77 ? 0 : 116, t < 77 ? 0 : 9, 0] : null
    const lightMap = shadow.render(camera, focus, sun.primary, planet, ships, null, 1.05)
    rocks(quality ? [0, 0, 0] : null, sun.primary, t, gasField(), true)
    glass.dust(t >= 114.58 ? null : focus, sun.primary, lightMap, gasField())
    // Shorter focus pulls on the chase lens. The stellar backdrop
    // stays deep in wide shots of the two falling structures.
    const opening = cut === 2 ? 0.0038 : t >= 114.58 ? 0.00084 : camera.focus < 28 ? 0.00208 : 0.00124
    glass.focus(camera.focus, quality ? opening : 0)
    glass.draw(scene, camera, sun.source)
    const wall = t >= towerBreak
    const point = wall ? altar : portHit
    const age = t - (wall ? towerBreak : portBreak)
    const visible = !reduced.matches && !document.hidden && flare.inSight(camera, point, wall ? 76 : 8)
    flare.expose(renderer, camera, age, visible ? point : null)
    return cut
  }
  return { resize, draw }
}
