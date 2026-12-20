// Local server kilometres are east, north, up. Canvas grows down the page.
// These helpers apply only to the local grid, never the orbital ephemeris.
import { faceAngles } from './spatial.js'

export const northY = (origin, north, scale) => origin - north * scale
export const gridPoint = (x, y, cx, cy, scale) => ({
  x: cx + x * scale,
  y: northY(cy, y, scale),
  focal: scale,
})
export const gridDestination = (x, y, cx, cy, scale) => [(x - cx) / scale, (cy - y) / scale]

// Heading, not velocity. A stopped or sliding vessel keeps its bow.
// In an oblique view the same bearing projects onto an ellipse.
export function bowAngle(face, tilt = 1) {
  const aim = faceAngles(face)
  if (!aim) return
  return Math.atan2(Math.sin(aim.bearing), Math.cos(aim.bearing) * tilt)
}

export function ownMark(ctx, face, tilt, masked = false, size = 1) {
  const angle = bowAngle(face, tilt)
  ctx.save()
  ctx.scale(size, size)
  ctx.fillStyle = masked ? '#68dfef21' : '#c4fdff'
  ctx.strokeStyle = masked ? '#a5f8ff' : '#041625'
  ctx.lineWidth = masked ? 1.6 : 2.5
  ctx.lineJoin = 'round'
  ctx.beginPath()
  if (angle === undefined) ctx.arc(0, 0, 7, 0, 2 * Math.PI)
  else {
    ctx.rotate(angle)
    ctx.moveTo(0, -14)
    ctx.lineTo(9.5, 10)
    ctx.lineTo(0, 6)
    ctx.lineTo(-9.5, 10)
    ctx.closePath()
  }
  ctx.stroke()
  ctx.fill()
  ctx.restore()
}
