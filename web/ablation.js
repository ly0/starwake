import * as T from 'three'

// One draw per contact. The first quad lies in the tangent plane of the armour.
// The others are ribbons extruded along individual hot fragments and vents,
// with a different initial speed, direction and cooling time per fragment.
const count = 64
function ribbons() {
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute(
    'serial',
    new T.InstancedBufferAttribute(
      Float32Array.from({ length: count }, (_, i) => i),
      1,
    ),
  )
  g.instanceCount = count
  return g
}
const shape = ribbons(),
  z = new T.Vector3(0, 0, 1)
const vertexShader = `
  attribute float serial;
  uniform float time,seed,core,mend,hush;
  varying vec2 uv0;
  varying vec3 data;
  float hash(float f){return fract(sin(f*14.5534+42.93)*4201.619);}
  void main(){
    uv0=position.xy;
    vec4 clip;
    float g=serial+seed*137.;
    float r=hash(g);
    if(serial<.5){
      data=vec3(-1.,time,r);
      float scale=.53+core*.24;
      clip=modelViewMatrix*vec4(position.xy*scale,.021,1.);
    }else{
      float theta=2.39996323*serial + 2.*seed;
      float spread=hash(g+3.6);
      float plume=step(44.,serial);
      float cycle=.35+.64*r;
      float age=time-.067*hash(g-.38);
      if(plume>.5 && core>.5 && mend<.5){
        age=mod(max(.0,time-.27*spread),cycle);
      }else if(mend>.5){
        age=.78-age;
      }
      float span=age/cycle;
      float hot=core>.5&&plume>.5 ? 1.-smoothstep(.35,3.7,time) : 1.;
      float visibility=step(0.,span)*(1.-smoothstep(.16,1.,span))*hot*(1.-hush);
      if(visibility<.001){
        gl_Position=vec4(-2.,-2.,-2.,1.);
        data=vec3(0.);
        return;
      }
      float width=mix(1.,.21,plume);
      vec3 dir=normalize(vec3(vec2(cos(theta),sin(theta))*width*(.36+spread),.097+hash(g+.22)*1.35));
      float speed=(.45+2.45*hash(g+8.91))*(.78+.34*core);
      if(mend>.5)speed*=.47;
      vec3 head=dir*(.018+speed*age);
      float trail=mix(.024+.115*spread,.15+.18*spread,plume);
      vec3 tail=dir*max(.002,length(head)-trail);
      vec4 a=modelViewMatrix*vec4(tail,1.);
      vec4 b=modelViewMatrix*vec4(head,1.);
      clip=mix(a,b,.5+.5*position.x);
      vec3 across=normalize(cross(normalize(-b.xyz),b.xyz-a.xyz)+vec3(.0000001));
      float radius=length(modelViewMatrix[0].xyz)*mix(.009+.014*r,.016+.034*spread,plume);
      clip.xyz+=across*position.y*max(radius,.00096*abs(clip.z));
      data=vec3(visibility,span,plume);
    }
    gl_Position=projectionMatrix*clip;
  }`
const fragmentShader = `
  uniform float time,seed,core,mend,hush;
  varying vec2 uv0;
  varying vec3 data;
  float rnd(vec2 p){return fract(sin(dot(p,vec2(17.89,73.17)))*9521.4);}
  float noise(vec2 p){
    vec2 a=floor(p),u=fract(p);u=u*u*(3.-2.*u);
    return mix(mix(rnd(a),rnd(a+vec2(1,0)),u.x),mix(rnd(a+vec2(0,1)),rnd(a+vec2(1)),u.x),u.y);
  }
  void main(){
    vec3 white=vec3(1.,.9,.60);
    vec3 amber=mix(vec3(1.,.39,.041),vec3(1.,.063,.008),core);
    if(mend>.5){amber=vec3(.08,1.,.52);white=vec3(.77,1.,1.);}
    vec3 color;
    float level;
    if(data.x<0.){
      float d=length(uv0);
      float n=noise(uv0*7.+seed*17.)*.7+.3*noise(uv0*23.);
      float age=time*(1.-.66*core);
      float pool=max(.0,d+(n-.5)*.3);
      float wave=abs(pool+.04-time*1.23);
      float cut=sin(atan(uv0.y,uv0.x)*11.+n*3.72+seed*70.);
      float fissure=smoothstep(.86,.97,cut)*exp(-3.1*d);
      float flash=exp(-age*8.-4.7*pool);
      float glow=exp(-pool*6.1-age*1.47);
      level=glow*min(1.8,2.8*n)+flash*2.3+fissure*exp(-2.4*age);
      level+=.52*exp(-31.*wave-time*3.9);
      if(mend>.5)level+=.6*(1.-smoothstep(.0,.049,abs(d-(.89-time))))*exp(-1.5*time);
      color=mix(amber,white,smoothstep(.31,.87,flash+.23*glow));
      level*=1.-smoothstep(.53,.96,d);
    }else{
      float blade=pow(1.-min(1.,abs(uv0.y)),2.);
      level=blade*(.85+.69*clamp(uv0.x,-1.,1.))*data.x*(1.67-.52*data.z);
      color=mix(amber,white,clamp(.7-.94*data.y+.22*uv0.x,.0,1.));
    }
    gl_FragColor=vec4(color,level*mix(1.,.36,hush));
  }`

export function breaches(scene) {
  const boxes = []
  let next = 0
  function start() {
    for (const m of boxes) m.visible = false
    next = 0
  }
  function show(b, at, axis, radius, time, calm) {
    const through = !!b.parts?.[2] && b.effect !== 'link'
    if (next >= (calm ? 5 : 15) || time < 0 || time > (through && !calm ? 3.74 : 0.91)) return
    if (!boxes[next]) {
      const shader = new T.ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
        uniforms: {
          time: { value: 0 },
          core: { value: 0 },
          seed: { value: 0 },
          mend: { value: 0 },
          hush: { value: 0 },
        },
      })
      const patch = new T.Mesh(shape, shader)
      patch.frustumCulled = false
      patch.renderOrder = 6
      patch.name = 'Plating contact'
      scene.add(patch)
      boxes.push(patch)
    }
    const mesh = boxes[next++]
    mesh.visible = true
    const u = mesh.material.uniforms
    u.time.value = time
    u.core.value = Number(through)
    u.mend.value = Number(b.effect === 'link')
    u.hush.value = Number(!!calm)
    u.seed.value = (b.seq % 79) / 79
    mesh.quaternion.setFromUnitVectors(z, axis)
    mesh.position.copy(at)
    mesh.scale.setScalar(
      Math.min(0.84, Math.max(0.004, radius * (0.176 + 0.044 * Math.log2(1 + (b.amount || 1))))),
    )
  }
  return { start, show }
}
