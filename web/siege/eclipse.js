// The battle occupies kilometres. Keep the planetary limb in the same
// reference frame so the terminator and the star move behind the towers.
import * as T from 'three'
import { sunBearing } from './course.js'
import { gasField } from '../astralfog.js'

const vertex = `
  varying vec3 gaze;
  void main(){
    vec2 v=(position.xy+projectionMatrix[2].xy)/vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
    gaze=vec3(v,-1.)*mat3(viewMatrix);
    gl_Position=vec4(position.xy,.5,1.);
  }`
const fragment = `
  varying vec3 gaze;
  uniform vec3 key,world;
  uniform highp sampler3D mist;
  uniform sampler2D strands,continents;
  float grain(vec3 p){return texture(mist,p).r-.5;}
  vec2 mapBody(vec3 p){
    return vec2(fract(atan(p.z,p.x)*.159155+.5),.5-asin(clamp(p.y,-1.,1.))*.31831);
  }
  vec3 band(vec3 p){
    // Two hemispheres share the same exposure, blended in their overlap.
    vec2 st=p.xy*vec2(.44,.47);
    vec3 a=texture(strands,.5+st).rgb;
    vec3 b=texture(strands,.5-st.yx).rgb;
    return mix(a,b,smoothstep(-.27,.27,p.z));
  }
  vec3 sky(vec3 p){
    vec3 r=vec3(.895*p.x-.446*p.y,.446*p.x+.895*p.y,p.z);
    float dust=grain(r*1.5)+.55*grain(r*3.6)+.28*grain(r*8.9);
    vec3 bank=band(r);
    float hot=max(0.,dot(p,key));
    vec3 light=vec3(.009,.019,.038)+bank*vec3(.38,.34,.44);
    light*=.066+.294*smoothstep(-.74,.41,dust);
    float w=abs(.13+p.y-.28*p.z-.39*p.x+.037*dust);
    float backlight=exp2(-w*16.)*(.38+.62*smoothstep(-.49,.67,dust));
    light+=vec3(.39,.155,.051)*pow(hot,8.)*backlight*max(.13,.45+dust);
    float seam=abs(dot(r,vec3(.403,.893,-.126))+.07*dust);
    light+=vec3(.012,.019,.038)*exp2(-seam*10.)*(.48+dust);
    return light;
  }
  float starfield(vec3 p){
    // Blend unresolved stars back to the local sky at long focal lengths.
    vec3 q=p*206.;
    vec3 g=floor(q);
    vec3 h=fract(g*vec3(.317,.267,.132));
    h+=dot(h,h.yxz+19.23);
    vec3 st=fract((h.xxy+h.yzz)*h.zyx);
    float d=length(fract(q)-(.11+.78*st));
    float width=clamp(.42*length(fwidth(q)),.051,.27);
    return exp2(-d*d/(width*width))*smoothstep(.85,1.,st.y)*(.011+.16*st.x*st.x);
  }
  vec3 globe(vec3 n,vec3 ray,float mu){
    // The first swatch is the ocean world's weather. Break up its large
    // cyclones in the local tangent plane and shade the detached high deck.
    float macro=grain(n*2.);
    float tide=grain(n*10.+macro*.07);
    float ripple=grain(n*49.+tide*.041);
    float curl=grain(n*101.+ripple*.03);
    vec2 uv=mapBody(normalize(n+vec3(tide,curl,macro)*.009));
    vec2 swatch=vec2(.002,.502)+uv*vec2(.246,.496);
    vec3 albedo=texture(continents,swatch).rgb;
    float layer=albedo.r*.68+albedo.g*.32+.19*tide+.092*ripple+.041*curl;
    float top=texture(continents,swatch+.001*key.xz).r;
    float shadow=mix(1.,.46,smoothstep(.0,.34,top-layer));
    vec3 deep=vec3(.008,.036,.071);
    float cloudy=smoothstep(.042,.42,layer);
    vec3 sea=mix(deep,vec3(.46,.63,.81),cloudy)*shadow;
    float sun=dot(n,key);
    vec3 day=mix(vec3(1.4,.42,.113),vec3(1.3,1.28,1.19),smoothstep(-.12,.45,sun));
    float sheen=pow(max(0.,dot(reflect(ray,n),key)),47.);
    sea+=sheen*vec3(.68,.63,.52)*(1.-cloudy);
    float haze=pow(1.-max(.0,mu),3.);
    vec3 lit=sea*day*max(0.,sun+.041);
    float city=smoothstep(.27,.48,ripple+curl*.46)*smoothstep(.12,.42,tide+macro);
    lit+=vec3(.46,.213,.068)*city*(1.-cloudy)*smoothstep(.03,.25,-sun);
    lit+=vec3(.004,.011,.021)*(.44+.57*layer);
    float deck=smoothstep(.17,.61,.29+.46*macro+.29*tide+.18*ripple+.11*curl+.48*layer);
    lit+=vec3(.081,.172,.27)*(.19+.81*haze)*deck*deck*(.22+.78*max(0.,dot(ray,key)));
    lit+=vec3(.025,.093,.22)*haze*(.31+smoothstep(-.3,.3,sun));
    return lit;
  }
  void main(){
    vec3 d=normalize(gaze);
    vec3 dest=world-cameraPosition;
    float along=dot(dest,d);
    float b=length(dest-along*d);
    float margin=b-5340.;
    float hot=max(0.,dot(d,key));
    float distanceToSun=length(d-key);
    vec3 starlight=vec3(1.,.625,.294);
    vec3 c=sky(d)+starfield(d);
    c+=starlight*(9.6*(1.-smoothstep(.007,.009,distanceToSun))+.00038/(.00032+distanceToSun*distanceToSun));
    if(along>0.){
      if(margin<0.){
        float span=sqrt(max(0.,5340.*5340.-b*b));
        vec3 n=normalize((along-span)*d-dest);
        c=globe(n,d,span/5340.);
      }
      float sunset=pow(hot,26.);
      vec3 dusk=mix(vec3(.039,.217,.537),starlight*2.1,sunset);
      float haze=exp2(-abs(margin)*.015);
      float limb=exp2(-abs(margin)*.102);
      c+=dusk*(.52*haze+2.2*limb)*(.16+.84*hot);
      c+=starlight*(.019+.81*haze)*pow(hot,137.);
    }
    gl_FragColor=vec4(max(c,vec3(.0003)),1.);
    #include <colorspace_fragment>
  }`

export async function eclipse(scene) {
  const loader = new T.TextureLoader()
  const [strands, continents] = await Promise.all(
    ['vela', 'planetchart'].map(async (name) => {
      const map = await loader.loadAsync(new URL('../media/' + name + '.webp', import.meta.url).href)
      map.colorSpace = T.SRGBColorSpace
      return map
    }),
  )
  const world = new T.Vector3(1950, -5600, -2340)
  const key = sunBearing
  const screen = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: {
        world: { value: world },
        key: { value: key },
        strands: { value: strands },
        continents: { value: continents },
        mist: { value: gasField() },
      },
    }),
  )
  screen.renderOrder = -1000
  screen.frustumCulled = false
  const primary = new T.DirectionalLight(0xffe1ab, 3.17)
  const rim = new T.DirectionalLight(0x8bc9ff, 0.79)
  const fill = new T.HemisphereLight(0xc6dcff, 0x568ec2, 0.36)
  primary.position.copy(key)
  rim.position.set(-0.39, 0.29, 0.83)
  scene.add(screen, primary, rim, fill)
  return {
    primary,
    world,
    source: { light: { tint: 0xffd698, half: 0.0082, spectral: 2 }, normal: key, gain: 1.33 },
  }
}
