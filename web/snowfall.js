import { powderField } from './snowpack.js'
// The same moving world lattice as the rain. Each crystal tumbles at
// a different rate in the crosswind. Its flutter is relative to its own
// falling centre and stays continuous through a turn or a change of lens.
export const flakeVertex = `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 drop;
uniform mat3 globalFrame;
uniform vec4 shell, shutter, flurry;
uniform vec3 drift,daylight;
uniform float baseLight,starTime;
varying vec3 ice;
varying vec3 optics;
void main(){
  vec3 p=transpose(globalFrame)*((fract(drop.xyz-drift+.5)-.5)*shell.x);
  float speed=.71+1.4*drop.x;
  float clock=starTime*speed+128.*drop.z;
  vec3 sway=vec3(sin(clock),.35*cos(.67*clock),cos(clock*.87+drop.x*7.));
  p+=sway*(.061+.28*drop.y);
  vec3 eye=mat3(viewMatrix)*p;
  float range=length(eye);
  float fade=smoothstep(shell.y,shell.z,range)*(1.-smoothstep(.34,.45,range/shell.x));
  float strength=fade*smoothstep(drop.w*.58,drop.w*.58+.38,flurry.z);
  if(eye.z>-.45 || strength<.001) {
    gl_Position=vec4(-3.,0.,0.,1.);
    ice=optics=vec3(0.);
    return;
  }
  vec3 relative=mat3(viewMatrix)*shutter.xyz;
  vec2 trail=relative.xy-relative.z*eye.xy/eye.z;
  float driftLength=length(trail);
  vec2 along=driftLength>.0001 ? trail/driftLength : vec2(0.,1.);
  vec2 across=vec2(-along.y,along.x);
  float pixel=max(.000001,-eye.z*shutter.w/projectionMatrix[1][1]);
  float flake=fract(drop.x*37.2+drop.y*21.21);
  float tilt=.53+.47*abs(cos(clock*.639+22.*drop.z));
  float r=(.0055+.0124*flake*flake)*tilt;
  float radius=max(1.13*pixel,r);
  float span=min(.143+range*.008,driftLength*.00178);
  float extend=min(.74,span/(radius+span));
  float feather=clamp(1.53*r/pixel,.22,1.);
  float scatter=pow(max(0.,dot(daylight,p/range)),8.);
  float light=(.47+.39*tilt+.155*scatter)*(.34+.66*baseLight);
  float alpha=shell.w*strength*light*feather*(1.-.64*extend);
  ice=vec3(position.xy,alpha);
  optics=vec3(clock*.81,extend,clamp((radius/pixel-1.85)*.17,0.,1.));
  eye.xy+=across*position.x*radius+along*position.y*(radius+span);
  gl_Position=projectionMatrix*vec4(eye,1.);
  #include <logdepthbuf_vertex>
}
`
export const flakeFragment = `
#include <logdepthbuf_pars_fragment>
varying vec3 ice,optics;
uniform vec3 mist;
void main(){
  #include <logdepthbuf_fragment>
  vec2 p=ice.xy;
  p.y=sign(p.y)*max(0.,abs(p.y)-optics.y)/(1.-optics.y);
  float radius=length(p);
  float brightness=1.-smoothstep(.1,1.,radius);
  float crystal=optics.z*(1.-smoothstep(.0,.44,optics.y));
  if(crystal>.007){
    // Fold the angular distance into one of six arms. Blend with a
    // soft point before the branches fall below a pixel.
    float angle=atan(p.y,p.x+.00001)+optics.x;
    float a=mod(angle+.523599,1.047198)-.523599;
    vec2 spoke=radius*vec2(cos(a),abs(sin(a)));
    float spine=1.-smoothstep(.058,.139,spoke.y);
    float twig=min(abs(spoke.x-spoke.y-.384),abs(spoke.x-spoke.y-.591));
    float side=(1.-smoothstep(.048,.126,twig))*(1.-smoothstep(.12,.239,spoke.y));
    float body=max(spine,side)*(1.-smoothstep(.69,1.,radius));
    brightness=mix(brightness,body,crystal*.83);
  }
  vec3 tint=mix(vec3(.886,.938,1.),mist,.19);
  gl_FragColor=vec4(tint,ice.z*brightness);
}
`

// Deposit on the exposed surface, never on the empty part of a foliage
// card. Read the actual view-space vertex, including the trunk's wind and
// instance transform, so a camera orbit cannot move the snow line.
export function frost(shader, flurry, kind) {
  if (!flurry) return
  shader.uniforms.flurry = flurry
  shader.uniforms.mantleMap = flurry.mantleMap
  shader.uniforms.adhesion = flurry.adhesion
  shader.vertexShader =
    powderField +
    'varying float mantle;\n' +
    shader.vertexShader.replace(
      '#include <logdepthbuf_vertex>',
      `
    #include <logdepthbuf_vertex>
    float relativeSnowLine=flurry.w+dot(viewMatrix[1].xyz,mvPosition.xyz);
    mantle=0.;
    if(relativeSnowLine>-131.){
      vec2 point=(mvPosition.xyz*mat3(viewMatrix)+cameraPosition).xz;
      mantle=accretion(point)*smoothstep(-131.,103.,relativeSnowLine);
    }
  `,
    )
  const hold = {
    conifer: `
      float arms=smoothstep(.014,.143,instancePoint.y);
      float bark=1.-smoothstep(.021,.147,length(instancePoint.xz));
      float support=arms*mix(1.-.74*bark,1.,smoothstep(.27,.57,instancePoint.y));
      float rib=.5+.5*sin(instancePoint.y*51.+sin(instancePoint.x*28.)+instancePoint.z*7.);
      float needles=step(.5,max(vMapUv.x,vMapUv.y));
      float growth=mantle*max(.34*needles,support)*(.216+.307*abs(slope)+.171*rib);`,
    skyline: `
      float growth=mantle*(.117+.22*smoothstep(.002,.18,diffuseColor.g));`,
    grass: `
      float growth=mantle*(.216+.294*abs(slope));`,
    brush: `
      float growth=mantle*(.225+.59*abs(slope));`,
    hangar: `
      float growth=mantle*smoothstep(.37,.987,slope)*(.893+.109*fine)*(1.-glazing)*bayExposure;`,
    deck: `
      // Leave the recessed light strips, yellow lane paint and the
      // heated central disk legible during an emergency approach.
      vec2 strip=abs(plateAt);
      float reach=length(plateAt);
      float edge=smoothstep(18.9,32.6,reach);
      float guide=smoothstep(.21,.63,abs(min(strip.x,strip.y)-3.96));
      float tar=1.-smoothstep(.064,.29,max(diffuseColor.r,diffuseColor.b));
      vec2 bank=texture2D(driftMap,plateAt*vec2(.047,.111)).rb;
      float fleck=texture2D(driftMap,plateAt*.368).r;
      float drift=smoothstep(.235,.686,bank.x*.56+bank.y*.22+fleck*.22);
      float growth=mantle*tar*edge*guide*(.16+.77*drift);`,
    mineral: `
      float growth=mantle*smoothstep(.24,.97,slope)*.89;`,
  }[kind]
  if (!hold) throw Error('Missing frost surface')
  shader.fragmentShader =
    'varying float mantle;\n' +
    shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `
    #include <normal_fragment_maps>
    if(mantle>.001){
      float slope=dot(normal,viewMatrix[1].xyz);
      ${hold}
      float blanket=growth*smoothstep(.047,.399,growth);
      vec3 flakes=vec3(.452,.527,.627)*(.764+.238*smoothstep(.003,.22,diffuseColor.g));
      diffuseColor.rgb=mix(diffuseColor.rgb,flakes,blanket);
      #ifdef STANDARD
        roughnessFactor=mix(roughnessFactor,.846,blanket);
        metalnessFactor*=1.-blanket;
      #endif
    }
  `,
    )
}
