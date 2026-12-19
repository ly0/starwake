import { groundTracks } from './groundtrack.js'

// Real anchor normals, shared with the optical survey. Only habitable
// surfaces under a port or lift carry large population centres. A gate
// without a port gets a survey point but no fictitious city underneath.
export function setNightways(u, field, q) {
  const sites =
    u.cloudDeck.value.z > 0 ? groundTracks(q.host ?? field.id, q.way, field.historical) : []
  let n = 0
  for (const p of sites) {
    if (p.kind === 'gate') continue
    const light = u.harbourLights.value[n++]
    light.set(...p.normal, p.kind === 'lift' ? 2 : 1)
  }
  u.colonies.value = n
}

export const nightShader = `
uniform float colonies;
uniform vec4 harbourLights[3];

float intervalLight(float value,float lineWidth,float km){
  float s=max(.01,km*.54);
  return (1.-smoothstep(max(0.,lineWidth-s),lineWidth+s,abs(value)))*min(1.,lineWidth*1.8/s);
}
float ribbon(float d,float scaleKm,float width,float km){
  float spacing=scaleKm*fract(d/scaleKm+.5)-scaleKm*.5;
  return mix(intervalLight(spacing,width,km),min(1.,2.*width/scaleKm),smoothstep(.23,.92,km/scaleKm));
}
float lampCore(float r,float width,float km) {
  float var0=width*width;
  float variance=var0+km*km*.18;
  return exp(-.75*r*r/variance)*var0/variance;
}

// Local tangent plane in km. Port avenues, orbital lift tracks and
// floating breakwaters share one datum at all viewing distances.
vec3 settlement(vec3 n,vec4 datum,float km,float evening){
  vec3 up=datum.xyz;
  if(dot(n,up)<.94)return vec3(0.);
  vec3 east=normalize(cross(up,abs(up.y)<.96?vec3(0.,1.,0.):vec3(1.,0.,0.)));
  vec3 north=cross(east,up);
  vec2 p=vec2(dot(n,east),dot(n,north))*rockRadius;
  bool lift=datum.w>1.5;
  float area=lift?.65:1.;
  float t=spin*5.7+up.z+datum.w;
  p=mat2(cos(t),sin(t),-sin(t),cos(t))*p/area;
  km/=area;
  float radius=length(p);
  if(radius>650.)return vec3(0.);
  vec3 seed=vec3(22.7,13.3,37.1)*spin;
  vec4 basin=vapour(vec3(p*.0051,4.)+seed,km*.0051);
  vec4 quarter=vapour(vec3(p*.027,11.)+seed.zxy,km*.027);
  vec4 blocks=vapour(vec3(p*.168,7.)+seed,km*.168);
  vec4 estate=vapour(vec3(p*.59,23.)+seed.zyx,km*.59);
  vec4 blockLight=vapour(vec3(p*1.71,14.)+seed,km*1.71);
  float shift=smoothstep(5.,128.,radius);
  vec2 d=p+shift*(basin.xy*111.+quarter.zw*16.);
  float r=length(d);
  float a=atan(d.x,d.y+.0001);
  // Tidal inlet, forks, islands and dry docks. Do not stamp a geometric
  // grid on the entire planet, or let the runways drift with the camera.
  float meander=8.4*sin(.057*d.y+.71)+14.*sin(.026*d.y-.39);
  float inlet=d.x+.21*d.y-meander-13.+blocks.y*3.6+quarter.w*9.+estate.w*1.3;
  float channel=abs(inlet)-max(2.7,7.+quarter.x*8.+d.y*.056);
  float forkLine=d.y-.61*d.x+14.+6.8*sin(.094*d.x)+quarter.y*8.+blocks.z*2.;
  float fork=abs(forkLine)-max(.9,2.-.055*d.x);
  float coast=min(channel,fork);
  float wet=smoothstep(-1.3-km,1.3+km,coast);
  float shore=intervalLight(coast-1.1,.43,km);
  float dock=lampCore(length((p-vec2(9.,-24.))*vec2(1.37,.68)),19.,km);
  float oldTown=lampCore(length((d-vec2(-19.,11.))*vec2(.95,.69)),48.,km);
  float pier=lampCore(length(d-vec2(83.,49.)),30.,km);
  float depot=lampCore(length(d-vec2(-42.,117.)),41.,km);
  float satellite=lampCore(length(d-vec2(-164.,-54.)),38.,km);
  float harbour=lampCore(length(d-vec2(48.,-89.)),27.,km);
  float light=1.05*oldTown+.92*pier+.72*depot+.81*satellite+.93*harbour;
  float reserve=quarter.x*.7+blocks.x*.8+estate.x*.63+blockLight.z*.52;
  float density=clamp(.44+reserve*1.55+light*.42,0.,1.);
  // Different districts use different streets and illumination.
  vec2 bent=p+vec2(2.4*quarter.z+.37*blocks.y,1.6*quarter.x+.12*blocks.z);
  vec2 grid=mat2(.8,-.6,.6,.8)*bent;
  vec2 gridB=mat2(.947,.32,-.32,.947)*bent;
  float zone=smoothstep(-3.,3.,forkLine);
  grid=mix(grid,gridB,zone);
  float streets=ribbon(grid.x,4.9,.093,km)+ribbon(grid.y,3.42,.074,km);
  streets+=.7*(ribbon(grid.x,1.071,.035,km)+ribbon(grid.y,.81,.024,km));
  float arterial=intervalLight(abs(r-81.-8.*sin(a*3.))-1.56,.25,km);
  float ring=intervalLight(r-36.-4.*cos(2.*a)+blocks.x,.19,km);
  float spokes=intervalLight(sin(a*5.+.19+sin(a*2.+r*.061)*.35)*r/4.7,.24,km);
  float trunks=intervalLight(.82*d.x+.55*d.y+14.+sin(.087*d.y)*3.,.32,km);
  trunks+=intervalLight(d.y-.19*d.x-34.+4.*cos(.071*d.x),.29,km);
  float rural=smoothstep(.132,.37,basin.w*.78+quarter.w*.91+blocks.x*.54);
  float route=intervalLight(basin.x+quarter.z*.28,.007,km*.006);
  float belt=arterial*.37+ring*.61+spokes*.66+trunks*.94;
  belt*=clamp(.42+quarter.z+blocks.w+.34*light,.075,1.1)*(1.-smoothstep(72.,212.,r));
  float lights=max(0.,.56+1.5*estate.z+1.55*blockLight.w+1.23*blocks.y);
  float terrace=max(0.,.6+.54*blocks.y+.91*estate.y+1.79*blockLight.x);
  float windows=wet*density*light*(.19+.74*streets+.37*lights)*terrace;
  float bloom=(.125+.17*density)*light+.046*lampCore(r,148.,km);
  float debris=wet*rural*(.22*lights+.57*route+.23*streets);
  debris*=1.-smoothstep(185.,481.,r);
  float harbourEdge=(.8*shore+.22*wet*density*lights)*light;
  // Cold docking lanes. Only the narrow orbital foundations are circular.
  float core=lampCore(radius,1.3,km)*1.5;
  float lane=intervalLight(radius-6.4,.16,km)*(.84+.69*cos(13.*a));
  float foundation=lift ? intervalLight(p.x,.32,km)*(1.-smoothstep(2.,57.,radius)) : 0.;
  vec3 hot=vec3(1.,.478,.149);
  vec3 cool=vec3(.54,.83,1.);
  vec3 luminous=hot*(bloom+windows+debris)+vec3(1.,.8,.43)*belt*(.74+estate.y+blockLight.x);
  luminous+=cool*(core+lane+foundation+harbourEdge+.6*dock*(.1+lights*streets));
  luminous+=mix(cool,hot,zone)*lights*windows*.47;
  return luminous*(1.-evening)+evening*(cool*.11*(core+lane+foundation)+hot*.038*belt);
}

// Sparse secondary towns. No screen-space coordinates or changing seed.
vec3 nightways(vec3 n,vec3 albedo,float km,float evening){
  if(colonies<.5||cloudDeck.w<=0.)return vec3(0.);
  vec3 city=vec3(0.);
  for(int i=0;i<3;i++){
    if(float(i)>=colonies)break;
    city+=settlement(n,harbourLights[i],km,evening);
  }
  if(evening<.999){
    vec3 q=n*rockRadius;
    vec3 seed=vec3(19.7,12.13,48.7)*spin;
    vec4 basin=vapour(q*.00188+seed,km*.00188);
    vec4 valley=vapour(q*.0076+seed.xzy+basin.yzw*.91,km*.0091);
    vec4 roads=vapour(q*.033+seed.zxy,km*.033);
    float density=.59*basin.z+.62*valley.x+.4*roads.y;
    float ice=smoothstep(.56,.9,min(albedo.r,albedo.b));
    float water=smoothstep(.098,.31,albedo.b-albedo.r);
    float land=(1.-ice)*(1.-water);
    float light=smoothstep(.15,.46,density)*land;
    float line=intervalLight(dot(valley.xy,vec2(.71,.83)),.023,km*.0076);
    float group=smoothstep(.39,.62,density);
    float lanes=(.084+.62*line)*light;
    float towns=(1.+.8*roads.z)*group*land;
    city+=(1.-evening)*(vec3(1.,.465,.181)*lanes+vec3(.97,.74,.43)*towns);
  }
  return city*(1.-smoothstep(.009,.038,aa));
}
`
