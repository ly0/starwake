// Sixteen service sectors around each pressure race. Leave breaks in
// the mask and use the same enamel, scratches and roughness underneath.
import * as T from 'three'

export function sectorMask() {
  const c = document.createElement('canvas')
  c.width = 2048
  c.height = 1024
  const p = c.getContext('2d')
  p.fillStyle = '#000'
  p.fillRect(0, 0, c.width, c.height)
  for (let i = 0; i < 16; i++) {
    p.save()
    p.translate((i % 4) * 512, (3 - Math.floor(i / 4)) * 256)
    p.fillStyle = '#f00'
    p.font = '900 212px sans-serif'
    p.textAlign = 'center'
    p.save()
    p.scale(0.88, 1)
    p.fillText(String(i + 1).padStart(2, '0'), 200, 204)
    p.restore()
    p.fillRect(305, 50, 5, 152)
    p.fillRect(338, 51, 109, 6)
    p.font = '700 22px sans-serif'
    p.fillText('SECTOR', 391, 91)
    p.fillStyle = '#000'
    p.fillRect(36, 121, 242, 5)
    for (const x of [123, 228]) p.fillRect(x, 30, 5, 190)
    p.fillStyle = '#0f0'
    for (let k = 0; k < 3; k++) {
      p.beginPath()
      p.moveTo(339 + 37 * k, 121)
      p.lineTo(364 + 37 * k, 121)
      p.lineTo(347 + 37 * k, 172)
      p.lineTo(322 + 37 * k, 172)
      p.fill()
    }
    p.fillStyle = '#f00'
    p.fillRect(334, 196, 114, 6)
    p.restore()
  }
  const mask = new T.CanvasTexture(c)
  mask.anisotropy = 4
  return mask
}
export const maskPaint = `
  uniform sampler2D sectorMask;
  vec2 registration(vec2 p,float number){
    vec2 chart=vec2(mod(number,4.),floor(number/4.));
    vec2 uv=(chart+clamp(p,vec2(.03),vec2(.97)))*.25;
    vec2 ink=textureGrad(sectorMask,uv,dFdx(p)*.25,dFdy(p)*.25).rg;
    vec2 size=fwidth(p);
    return ink*step(0.,number)*(1.-smoothstep(.071,.289,max(size.x,size.y)));
  }
`
