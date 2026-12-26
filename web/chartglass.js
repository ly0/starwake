// The pilot's map is a separate short-lived view of the same survey as
// the air renderer. Pan and zoom change uniforms, not the survey pixels.
import { hasCloudSea } from './cloudsea.js'
import { weatherPlate, bindWeather } from './weatherplate.js'
import { basis, unitPoint } from './geodesy.js'
import { relativeAxes } from './mapframe.js'
const vertex = `#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(2.*p-1.,0.,1.);
}`
const fragment = (gas) => `#version 300 es
precision highp float;
uniform mat3 world, fromA, fromB;
uniform vec2 frame,canvasSize, apertureA,apertureB;
uniform vec3 sun;
uniform float scale,lon,lat,fade;
uniform int mode;
uniform sampler2D planet,layerA,layerB;
out vec4 colour;
const float pi=3.14159265359;
${gas ? weatherPlate : ''}
vec3 globe(vec3 normal,float facing){
  float x=length(normal.xz)>1.e-8?atan(normal.x,normal.z):0.;
  vec2 uv=vec2(.5+x/(2.*pi),.5-asin(clamp(normal.y,-1.,1.))/pi);
  // A longitude wrap is a single texel step, never the entire planet.
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  dx.x-=round(dx.x);
  dy.x-=round(dy.x);
  vec3 source=textureGrad(planet,uv,dx,dy).rgb;
  #ifdef WEATHER_MAP
  source=stormColour(normal,source);
  #endif
  float light=dot(normal,sun);
  float limb=pow(max(0.,1.-facing),3.)*(.52+.37*light);
  source*= (.51+.49*clamp(.43+light*1.86,0.,1.))*(.81+.26*facing);
  return source+vec3(80.,178.,222.)*(limb/255.)+vec3(0.,0.,6./255.);
}
vec4 inset(vec3 p,vec2 span,sampler2D field){
  if(span.x<=0.||p.z<.5)return vec4(0.);
  float r2=dot(p.xy,p.xy);
  // asin(r)/r in the vicinity of the centre, including r=0.
  float k=r2<.01?1.+r2*(1./6.+r2*(.075+r2*.044642857)):atan(sqrt(r2),p.z)/sqrt(r2);
  vec2 q=vec2(p.x,-p.y)*k/span;
  float edge=max(abs(q.x),abs(q.y));
  return vec4(texture(field,q+.5).rgb,1.-smoothstep(.47,.498,edge));
}
void main(){
  vec2 delta=(gl_FragCoord.xy/canvasSize-.5)*frame;
  if(mode==0){
    vec2 p=delta/scale;
    float gap=1.-dot(p,p);
    if(gap<0.)discard;
    float z=sqrt(gap);
    colour=vec4(globe(world*vec3(p,z),z),1.);
  }else if(mode==1){
    vec2 p=delta*pi/scale;
    p.y+=lat;
    if(abs(p.x)>pi||abs(p.y)>.5*pi)discard;
    p.x+=lon;
    colour=vec4(globe(vec3(sin(p.x)*cos(p.y),sin(p.y),cos(p.x)*cos(p.y)),1.),1.);
  }else{
    vec2 p=delta*scale;
    float angle=length(p);
    vec3 eye=vec3(p*(angle<1.e-6?1.:sin(angle)/angle),cos(angle));
    vec4 a=inset(fromA*eye,apertureA,layerA);
    vec4 b=inset(fromB*eye,apertureB,layerB);
    vec3 terrain=globe(world*eye,1.);
    terrain=mix(terrain,a.rgb,a.a);
    terrain=mix(terrain,b.rgb,b.a*(1.-a.a*(1.-fade)));
    colour=vec4(terrain,1.);
  }
}`

export function chartShaders() {
  const source = (s) => s.slice(s.indexOf('\n') + 1)
  return { vertexShader: source(vertex), fragmentShader: source(fragment(true)) }
}

export function chartGlass(chart) {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: true,
  })
  if (!gl) return
  const gas = hasCloudSea(chart)
  const program = gl.createProgram()
  for (const [kind, src] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment(gas)],
  ]) {
    const shader = gl.createShader(kind)
    gl.shaderSource(shader, src)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return
  }
  gl.useProgram(program)
  const loc = Object.fromEntries(
    Array.from({ length: gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) }, (_, i) => {
      const { name } = gl.getActiveUniform(program, i)
      return [name, gl.getUniformLocation(program, name)]
    }),
  )
  gl.uniform3fv(loc.sun, unitPoint(chart.sun))
  gl.uniform1i(loc.planet, 0)
  gl.uniform1i(loc.layerA, 1)
  gl.uniform1i(loc.layerB, 2)
  const weather = gas ? bindWeather(gl, loc, chart) : null
  const maps = new Map()
  const blank = { pixels: new Uint8Array([14, 40, 58, 255]), width: 1, height: 1 }
  function bind(unit, level) {
    level ??= blank
    gl.activeTexture(gl.TEXTURE0 + unit)
    if (maps.has(level)) {
      gl.bindTexture(gl.TEXTURE_2D, maps.get(level))
      return
    }
    const tex = gl.createTexture()
    maps.set(level, tex)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, level.point ? gl.CLAMP_TO_EDGE : gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      level.width,
      level.height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      level.pixels,
    )
    gl.generateMipmap(gl.TEXTURE_2D)
  }
  function patch(unit, view, page, axes, size) {
    bind(unit, page)
    if (!page) return gl.uniform2f(size, 0, 0)
    gl.uniformMatrix3fv(axes, false, relativeAxes(view.point, page.point))
    gl.uniform2f(size, (page.width * page.step) / view.radius, (page.height * page.step) / view.radius)
  }
  function draw(ctx, view, source, previous, current, fade) {
    if (gl.isContextLost()) return false
    const { mode, width, height, point, metres, radius, radiusPX, axis } = view
    if (canvas.width !== ctx.canvas.width || canvas.height !== ctx.canvas.height) {
      canvas.width = ctx.canvas.width
      canvas.height = ctx.canvas.height
      gl.viewport(0, 0, canvas.width, canvas.height)
    }
    const { e, n, u } = basis(point)
    gl.uniformMatrix3fv(loc.world, false, [...e, ...n, ...u])
    gl.uniform2f(loc.frame, width, height)
    gl.uniform2f(loc.canvasSize, canvas.width, canvas.height)
    gl.uniform1i(loc.mode, mode === 'globe' ? 0 : mode === 'flat' ? 1 : 2)
    gl.uniform1f(loc.scale, mode === 'globe' ? radiusPX : mode === 'flat' ? axis : metres / radius)
    gl.uniform1f(loc.lon, point[1])
    gl.uniform1f(loc.lat, view.latitude)
    gl.uniform1f(loc.fade, fade)
    weather?.update(view)
    bind(0, source)
    patch(1, view, previous, loc.fromA, loc.apertureA)
    patch(2, view, current, loc.fromB, loc.apertureB)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    ctx.drawImage(canvas, 0, 0, width, height)
    return true
  }
  function forget(page) {
    if (!maps.has(page)) return
    gl.deleteTexture(maps.get(page))
    maps.delete(page)
  }
  return {
    draw,
    forget,
    dispose() {
      for (const page of maps.keys()) forget(page)
      weather?.dispose()
      gl.deleteProgram(program)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
