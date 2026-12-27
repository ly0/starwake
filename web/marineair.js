// Film the resolved maritime worlds through the flight camera. Surface
// colours, the two cloud shells, night lights and eclipses come from the
// survey. Only the cockpit/exterior camera sees this additional relief.
export const marineAir = `
float billows(vec3 p, float km){
  vec4 storm=vapour(p*.0127,km*.017);
  vec4 mid=vapour(p*.028,km*.042);
  vec4 base=vapour(p*.061,km*.098);
  vec4 top=vapour(p*.128,km*.189);
  vec4 fleck=vapour(p*.239,km*.31);
  return .95*storm.y+.75*mid.z+.64*base.x+.42*top.a+.24*fleck.y;
}

float cumulus(vec3 albedo){
  float white=min(albedo.b,min(albedo.r,albedo.g));
  float brown=clamp((albedo.r-albedo.b)*4.,0.,1.);
  return smoothstep(.19,.69,white)*(1.-brown*.79);
}

vec3 tradeWinds(vec3 source,vec3 land,vec3 n,vec3 sight,vec3 pole,float km,float mu){
  // Distinguish the pre-existing cloud banks in the chart from open water.
  // Do not emboss the near-black sea or brighten the night side.
  float banks=cumulus(land);
  float ocean=smoothstep(.07,.32,land.b-land.r)*(1.-banks);
  float day=smoothstep(-.14,.37,mu);
  source*=mix(vec3(1.),vec3(.91,.93,.96),day);
  source=mix(source,source*vec3(.61,.735,.85)+vec3(.015,.028,.047)*min(1.,source.b*3.),day*ocean);
  float silver=dot(source,vec3(.21,.71,.155));
  source=mix(source,silver*vec3(1.,1.01,1.04),day*banks*.8);
  if(cloudDeck.z>0.&&cloudDeck.w>.5){
    // Trace up to find a bank casting a shadow on the surface below.
    vec3 top=normalize(deckHit(n,toSun,cloudDeck.y));
    vec3 local=vec3(dot(top,vec3(pole.y,-pole.x,0.)),dot(top,pole),top.z);
    vec2 uv=lonlat(local)/vec2(2.*PI,PI)+vec2(spin,.5);
    float shadow=cumulus(skin(uv))*(1.-banks)*smoothstep(.0,.14,mu);
    source*=1.-vec3(.36,.28,.21)*shadow;
    // Place small billows between the two decks in kilometres. Compare
    // each column with the column a short way towards the sun.
    vec3 direct=toSun-n*mu;
    float h=.5*(cloudDeck.x+cloudDeck.y);
    vec3 p=normalize(deckHit(n,-sight,h))*rockRadius;
    vec3 seed=vec3(37.4,53.8,16.9)*spin;
    p+=wind(p*.009+seed)*38.;
    p+=wind(p*.047+seed.yzx)*5.8;
    p+=63.*seed.zxy;
    float mass=billows(p,km);
    float shade=billows(p+direct*19.,km);
    float slope=clamp(mass-shade,-.85,.85);
    float height=smoothstep(-.45,.29,mass+.47*banks-.29);
    float light=clamp(.78+.43*height+.46*slope,.48,1.48);
    float mask=(1.-smoothstep(5.,24.,km))*banks*day;
    source*=mix(vec3(1.),vec3(light)+max(1.-light,0.)*vec3(-.1,.025,.23),mask);
    float fringe=(1.-banks)*smoothstep(.25,.62,mass)*4.*banks;
    source+=max(vec3(0.),silver-source*.64)*mask*fringe;
  }
  return source;
}

// A soft shoulder before the flight bloom pass retains texture in bright
// banks. Preserve the hue on the sunward horizon.
vec3 oceanExposure(vec3 color){
  float peak=max(color.r,max(color.g,color.b));
  float high=max(0.,peak-.62);
  float shoulder=high/(1.+high*2.19);
  return color*((peak-high+shoulder)/max(.00001,peak));
}
`
