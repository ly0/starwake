// Walls and galleries share their pitch. The front of the glass is
// behind the surveyed pier face. Even the outer lamp guards stay inside.
import * as T from 'three'
import { pinSeat } from './pinseat.js'
import { modelRequest } from './modelrequest.js'
import { unpackCastings } from './castingstock.js'

export const galleryLimit = { gallery: 72 }
// Reserve just one copy of the shared geometry in the service draw.
// A slow gallery request must not delay the other deck fittings.
export const gallerySize = { vertices: 9820, indices: 14496 }
const face = 4.66
const post = 0.698
const steps = [4, 10, 16]
export function workFloor(width, depth) {
  const span = width * 0.45,
    units = Math.round(span / 8.41)
  const stride = (3 * span) / units
  const start = span / units - span * 0.5
  return { span, post, stride, start, glass: depth * 0.5 - face }
}

// A cooling shoe straddles two flat window bays. Project the edge
// of the reveal into the neighbouring shoe's axes at its half angle.
// Reserve the outside of the chord for the obstruction light housing.
export function collarSeats(radius, count) {
  const angle = Math.PI / count
  const width = 2 * radius * angle * 0.464
  const rim = Math.sqrt(radius * radius - (width * 0.5 + 0.77) ** 2) - 0.381
  const glass = rim - 2.48
  const gap = (glass - 5) * Math.sin(angle) - (width * 0.5 + 1.12) * Math.cos(angle)
  return { width, rim, glass, shoe: gap / 56.53 }
}

export function walkSeats(plan) {
  const gallery = []
  for (const {
    kind,
    center,
    size: [w, h, d],
    turn = 0,
    lean = 0,
  } of plan.parts) {
    if (kind !== 'silo') continue
    const { stride, start, glass } = workFloor(w, d)
    const base = new T.Matrix4().makeRotationFromEuler(new T.Euler(0, turn, lean, 'YZX'))
    base.setPosition(...center)
    const scale = (stride - post - 0.02) / 24.228
    for (const hand of [-1, 1]) {
      const faceFrame = base.clone().multiply(new T.Matrix4().makeRotationY(hand < 0 ? Math.PI : 0))
      for (const level of steps)
        for (let group = 0; group < 6; group++) {
          const x = start + stride * (group + 0.5)
          const y = h / 2 - 347 + (level * 104) / 22
          const pos = new T.Matrix4().makeScale(scale, 1, 1).setPosition(x, y, glass)
          gallery.push(pos.premultiply(faceFrame))
        }
    }
  }
  return { gallery }
}

// The cable camera follows a moving car. Here we slide past the window
// wall on the outside of the same pier. All dimensions are local metres.
// Hold the current shot when the player takes over or disables motion.
export function pierCamera(plan, station = 'window') {
  let pier
  for (const part of plan?.parts || []) {
    if (part.kind === 'silo' && part.center[0] > 0 && (!pier || part.center[2] > pier.center[2])) pier = part
  }
  if (!pier) return null
  const {
    center,
    size: [w, h, d],
    turn = 0,
    lean = 0,
  } = pier
  const { glass } = workFloor(w, d)
  const origin = new T.Matrix4()
    .makeRotationFromEuler(new T.Euler(0, turn, lean, 'YZX'))
    .setPosition(...center)
  const deck = station === 'deck'
  const track = station !== 'window' && pinTrack(origin, w, h, d, deck)
  if (!track) origin.multiply(new T.Matrix4().makeTranslation(0, h / 2 - 295, glass))
  let since, held
  return (port, frame, eye, aim, time, quiet, manual, entry) => {
    if (entry || time < since || since === undefined) {
      since = time
      held = undefined
    }
    const seconds = time - since
    if ((quiet || manual) && held === undefined) held = seconds
    const u = 0.5 - 0.5 * Math.cos(((held ?? seconds) * Math.PI) / (deck ? 26 : track ? 43 : 29))
    frame.multiplyMatrices(port, origin)
    if (track) return track(eye, aim, u)
    const pull = u * u * (3 - 2 * u)
    const yaw = -0.593 + 1.746 * pull
    const reach = 9.24 + 7.1 * pull
    eye.set(22.86 - 66.2 * u, -2.85 + 17.7 * u * u, reach)
    aim.set(eye.x + reach * Math.tan(yaw), eye.y + 0.349 + 0.618 * pull, 0)
  }
}

// Survey a single fitting. Start wide enough to see its carrier, rise
// along the numbered covers and follow a piston down to the catwalks.
// All six stations are outside the port collision envelope. The frame
// uses the actual west mounting face of this pier, including its recess.
function pinTrack(origin, w, h, d, deck) {
  const { drop, recess, thick, scale } = pinSeat('silo', w, d)
  origin.multiply(new T.Matrix4().makeRotationY(-Math.PI / 2).setPosition(-w / 2 + recess, h / 2 - drop, 0))
  const curve = (rows) =>
    new T.CatmullRomCurve3(
      rows.map(([x, y, z]) => new T.Vector3(x * scale, y * scale, z * thick)),
      false,
      'centripetal',
    )
  // The eye always stays outside the cage. The first stop looks along
  // the inspection lane. Rise past the hoops before looking back over
  // the opening towards the deck and the sea beneath the bridge.
  const path = curve(
    deck
      ? [
          [-35.63, -63.41, 25.91],
          [-32.5, -62.64, 28.64],
          [-30.15, -60.96, 29.54],
          [-28.78, -58.68, 29.78],
          [-25.62, -55.88, 29.6],
          [-23.39, -53.16, 28.58],
          [-23.97, -51.42, 29.13],
        ]
      : [
          [-97, 36, 228],
          [-82, 51, 111],
          [-42, 53, 54],
          [-29, 16, 51],
          [-45, -40, 71],
          [-38, -58, 43],
        ],
  )
  const sight = curve(
    deck
      ? [
          [-28.58, -65.23, 21.21],
          [-26.86, -64.81, 23.32],
          [-26.71, -62.11, 24.13],
          [-27.19, -58.96, 23.92],
          [-27.61, -56.57, 23.62],
          [-28.45, -56.79, 22.98],
          [-27.23, -58.2, 24.32],
        ]
      : [
          [-3, 0, 18],
          [-17, 21, 18],
          [-18, 43, 19],
          [-8, 11, 19],
          [-20, -39, 19],
          [-26, -60, 21],
        ],
  )
  return (eye, aim, u) => {
    // Use arc length around the cage. The rises and traverses have
    // different lengths, but the camera need not speed up between hoops.
    const t = deck ? path.getUtoTmapping(u) : u
    path.getPoint(t, eye)
    sight.getPoint(t, aim)
  }
}

export function readWalk(data) {
  const stock = unpackCastings(data, galleryLimit)
  const { pos, index } = stock.get('gallery')
  if (pos.length !== gallerySize.vertices * 3 || index.length !== gallerySize.indices)
    throw Error('Service gallery exceeds its reservation')
  for (let i = 0; i < pos.length; i += 3) {
    if (
      Math.abs(pos[i]) > 12.115 ||
      pos[i + 1] < -1.321 ||
      pos[i + 1] > 1.83 ||
      pos[i + 2] < -0.084 ||
      pos[i + 2] > face - 0.48
    )
      throw Error('Service gallery exceeds its seat')
  }
  return stock
}

let batch
export function walkOrder() {
  batch ??= modelRequest(new URL('./media/shiftwalk.bin', import.meta.url), async (r) =>
    readWalk(await r.arrayBuffer()),
  ).catch((err) => {
    batch = undefined
    throw err
  })
  return batch
}
