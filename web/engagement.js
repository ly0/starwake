// A single pinhole camera. Coordinates and bounding radii are the live
// Three scene's kilometres, with +Y up. The optical axis passes through
// the pilot. No ship, installation or effect is moved to compose a shot.
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const rad = Math.PI / 180
const focal = (height, fov) => height / (2 * Math.tan(fov * rad / 2))
const arc = a => Math.atan2(Math.sin(a), Math.cos(a))

// Reserve the actual usable part of a cockpit, including a moved overview,
// an expanded warning and the extra module rows on small screens.
export function firingWindow(w, h, panels, bare = false) {
  if (bare) return {left: w*.055, top: h*.08, right: w*.945, bottom: h*.92}
  const narrow = w < 900
  let left = narrow ? 14 : 82
  let right = w - (narrow ? 14 : 32)
  let top = Math.max(32, h*.12)
  let bottom = h*.81
  for (const p of panels) {
    if (!(p.width > 0 && p.height > 0) || p.right < 0 || p.left >= w || p.top >= h || p.bottom < 0) continue
    if (p.id === 'overview' && p.height > h*.2) {
      if (p.left > w*.53) right = Math.min(right, p.left - 22)
      if (p.right < w*.47) left = Math.max(left, p.right + 22)
    } else if (p.id === 'incident' && p.side) {
      left = Math.max(left,p.right + 15)
    } else if (p.id === 'incident' || p.id === 'drive-console') {
      if (p.top > h*.28) bottom = Math.min(bottom, p.top - 15)
    } else if (p.id === 'underfire') {
      if (p.right < w*.34) left = Math.max(left, p.right + 8)
    } else if (p.id === 'deep-card' && p.bottom > top) {
      if (p.right < w*.34 && p.height > 58) left = Math.max(left, p.right + 8)
      else if (p.bottom < h*.35) top = Math.max(top, p.bottom + 6)
    } else if (p.bottom < h*.41) {
      top = Math.max(top, p.bottom + 10)
    }
  }
  // A transient toast can run through the entire view in landscape.
  // Preserve room for the ship instead of jumping above the flight deck.
  bottom = Math.max(bottom, Math.min(h*.56, 192))
  top = Math.min(top, bottom - Math.min(h*.31, Math.max(118, bottom*.5)))
  if (right-left < w*.38) left = Math.max(12, right-w*.38)
  return {left, right, top, bottom}
}

function axes(body, yaw, pitch) {
  const {x,y,z} = body
  const across = x*Math.cos(yaw) + z*Math.sin(yaw)
  const ahead = x*Math.sin(yaw) - z*Math.cos(yaw)
  return {
    across, up:ahead*Math.sin(pitch) + y*Math.cos(pitch),
    forward:ahead*Math.cos(pitch) - y*Math.sin(pitch)
  }
}

// Distance to each inward-facing side plane must be >= the sphere radius.
// This also works for an asymmetric projection and a body behind the pilot.
export function fitFormation(bodies, window, height, pose) {
  const {yaw, pitch, fov, ox, oy} = pose
  const f = focal(height, fov)
  const l = (ox-window.left)/f, r = (window.right-ox)/f
  const t = (oy-window.top)/f, b = (window.bottom-oy)/f
  let range = .015
  for (const body of bodies) {
    const {across:x, up:y, forward:z} = axes(body, yaw, pitch)
    const radius = Math.max(body.radius, .001)
    range = Math.max(range,
      (Math.hypot(1,l)*radius - x)/l - z,
      (Math.hypot(1,r)*radius + x)/r - z,
      (Math.hypot(1,t)*radius + y)/t - z,
      (Math.hypot(1,b)*radius - y)/b - z,
      radius + .012 - z)
  }
  return range
}

const own = length => ({x:0,y:0,z:0,radius:length*.56})
export function surveyPose(view, h, length, units, heading) {
  const {left, right, top, bottom} = view
  const w = right-left, size = bottom-top
  const p = {yaw:heading, pitch:.63, ox:(left+right)/2, oy:(top+bottom)/2, fov:48}
  const edge = Math.min(32, w*.09, size*.12)
  const safe = {left:left+edge, top:top+edge, right:right-edge, bottom:bottom-edge}
  p.range = Math.max(length*3.4, fitFormation([own(length), ...units], safe, h, p))
  return p
}

// Resolve a close shot against the baked support vertices of this exact
// hull. The root matrix already includes its length, climb, roll and yaw.
// Evaluate each half-space in model coordinates without allocating vectors
// per vertex. Translation is the camera pivot and therefore cancels out.
export function fitHull(shape, view, h, length, p) {
  const f=focal(h,p.fov)
  const width=view.right-view.left, height=view.bottom-view.top
  const d=Math.min(.265*width,.79*height)
  const l=Math.min(d,p.ox-view.left-7)/f, r=Math.min(d,view.right-p.ox-7)/f
  const top=Math.min(height*.39,p.oy-view.top-7)/f, bottom=Math.min(height*.39,view.bottom-p.oy-7)/f
  if (!shape?.vertices || Math.min(l,r,top,bottom)<=0) return fitFormation([own(length)],view,h,p)
  const {vertices, matrix:m}=shape
  const sn=Math.sin(p.yaw), cs=Math.cos(p.yaw), down=Math.sin(p.pitch), level=Math.cos(p.pitch)
  let result=length*1.23
  for(let j=0;j<vertices.length;j+=3) {
    const u=vertices[j]*1e-7,v=vertices[j+1]*1e-7,w=vertices[j+2]*1e-7
    const x=m[0]*u+m[4]*v+m[8]*w, y=m[1]*u+m[5]*v+m[9]*w, z=m[2]*u+m[6]*v+m[10]*w
    const right=x*cs+z*sn, along=x*sn-z*cs
    const up=along*down+y*level, front=along*level-y*down
    result=Math.max(result,Math.max(right/r,-right/l,up/top,-up/bottom,.007)-front)
  }
  return result
}

// Read a power link from one end to the other. Keep the objective upstage
// and the pilot to one side of it so the three silhouettes are distinct.
export function linkPose(view, h, length, core, node, shape) {
  const {left,right,top,bottom}=view
  const width=right-left, height=bottom-top
  const heading=Math.atan2(core.x,-core.z)
  const delta=arc(Math.atan2(node.x,-node.z)-heading)
  const side=Math.sign(delta)||1
  const gap=Math.abs(delta)
  const rise=Math.atan2(core.y,Math.hypot(core.x,core.z))
  const heavy=core.radius>2 || length>1.8
  const narrow=width<height*1.35
  const p = heavy ? {
    fov:narrow?56:39, yaw:heading-side*.69+side*clamp((gap-1.37)*.63,0,1.09),
    pitch:clamp(.32-rise,-1.37,1.37),
    ox:left+width*(.5-side*(narrow?.17:.248)),oy:top+height*.65
  } : {
    fov:clamp(Math.atan(2*h*Math.tan(Math.min(gap,2.3)/2)/(.74*width))*2/rad,35,79),
    yaw:heading+delta*.46, pitch:clamp(.16-rise,-1.37,1.37),
    ox:(left+right)*.5, oy:top+height*.656
  }
  const rim=Math.min(22,height*.075)
  const safe={left:left+rim,right:right-rim,top:top+rim,bottom:bottom-rim}
  p.range=Math.max(fitHull(shape,view,h,length,p),fitFormation([core,node],safe,h,p))
  return p
}

// The target and the near ship are at unequal depths. In the eye/ship/target
// triangle the angular displacement from the optical axis is atan(pixel/f).
// Solve for the direction from the ship, retaining the real separation.
export function duelPose(view, h, length, other, previousYaw, approach = false, shape) {
  const {left, right, top, bottom} = view
  const width = right-left, height = bottom-top
  const {x,y,z} = other
  const flat = Math.hypot(x,z), d = Math.max(.00001, Math.hypot(flat,y))
  const portrait = width < height*1.22
  const size = Math.min(width*(portrait?.55:.42),height*.96)
  const fov = clamp(38 + (1.64-width/height)*8, 30, 60)
  const f = focal(h, fov)
  const close = Math.max(length*1.25, length*f/size)
  const azimuth = flat > .0001 ? Math.atan2(x,-z) : previousYaw
  const vertical = y/d
  // Above or below the ship longitude ceases to be a useful bearing.
  const horizon = flat/d
  const side = Math.min(1, 1.44*horizon)
  const ox = left + width*(.5 - (portrait?.145:.191)*side)
  // A contact directly below the keel has to appear below our ship, even
  // at maximum pitch. Move through a level broadside without a roll.
  const rise = 1-2*clamp((-vertical-.48)/.32,0,1)
  const oy = top + height*(.5+(portrait?.184:.126)*rise)
  const aimX = width*(portrait?.32:.406)*side
  const aimY = height*(portrait?.42:.333)*rise
  const span = Math.hypot(aimX,aimY)
  const theta = Math.atan(span/f)
  const offset = Math.min(1.19, theta + Math.asin(Math.min(.96, close*Math.sin(theta)/d)))
  const across = Math.min(horizon*.87, Math.sin(offset)*aimX/span)
  const forward = Math.cos(offset)
  const up = Math.sign(aimY)*Math.sqrt(Math.max(0, 1-forward*forward-across*across))
  const yaw = azimuth - Math.asin(across/Math.max(horizon,.0001))
  const pitch = Math.atan2(up,forward) - Math.atan2(vertical, Math.sqrt(Math.max(0,horizon*horizon-across*across)))
  const p = {yaw,pitch:clamp(pitch,-1.42,1.42),fov,ox,oy}
  const ship = fitHull(shape,view,h,length,p)
  // A shielded capital can occupy a much larger angle than our own ship.
  // Give its actual silhouette room without enlarging remote small craft.
  const extent = {left:left+6, right:right-6, top:top+6, bottom:bottom-6}
  const fit = fitFormation([other], extent, h, p)
  // A distant industrial ruin is scenery and may extend beyond the frame.
  // At the site it is still solid. The collision camera clears the eye.
  p.range = Math.max(ship, approach ? 0 : fit)
  return p
}

// Keep the camera continuous at the azimuth seam and bound its speed as
// a fast fly-by crosses the bow. Only the camera changes. Commands, weapon
// cycles and angular tracking calculations do not read this heading.
export function cameraTurn(yaw, pitch, target, dt) {
  const a=arc(target.yaw-yaw), b=target.pitch-pitch
  const t=clamp(dt,0,.12)
  const rate=Math.min(1-Math.exp(-7.5*t), 1.94*t / Math.max(.00001, Math.hypot(a,b)))
  return {yaw:yaw+a*rate,pitch:pitch+b*rate}
}
