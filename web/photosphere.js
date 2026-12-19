// Ray-sphere photosphere + three banks of projected prominences. In the
// outer corona, temperature and the solar wind vary with magnetic longitude.
// The flare envelope follows the server's phase, independently of frame rate.
export const photosphere = `
    uniform sampler2D solarMap;
    uniform float solarEnergy,place;
    float filament(vec2 arc,float disperse,float drift) {
      float t=clock*.027;
      float distort=texture2D(solarMap,vec2(arc.x*.12+t*.03,arc.y-.22*t)).g;
      float loop=mod(arc.x+disperse+pi,2.*pi)-pi;
      float along=loop+.051*sin(arc.y*13.+t)+.065*arc.y;
      float lift=arc.y+.014+distort*.017;
      float d=length(vec2(along*1.18,lift));
      float target=drift*(.97+.053*sin(t*2.+disperse))+distort*.016;
      float r=abs(d-target);
      float sparks=texture2D(solarMap,vec2(d*4.+clock*.003,atan(lift,along)*.22+.03*t)).g;
      return (.15*exp(-r*25.)+.54*exp(-r*135.)+.32*exp(-r*418.))*(.51+sparks);
    }
    vec3 corona(vec3 d,vec3 col){
      float a=dot(d,sun);
      if(a<.08)return col;
      float size=solarSize;
      vec3 across=d*a-sun;
      float r=length(across)/size;
      vec3 right=normalize(cross(sun,vec3(0.,1.,0.)));
      vec3 up=cross(right,sun);
      float lon=atan(dot(across,up),dot(across,right));
      float t=.003*clock;
      vec3 amber=vec3(1.,.397,.123);
      vec3 iceWhite=vec3(1.,.851,.534);
      float edge=abs(r-1.);
      if(r<1.){
        vec3 n=normalize(across/size-d*sqrt(max(0.,1.-r*r)));
        vec2 uv=vec2(atan(n.x,n.z)/(2.*pi),asin(clamp(n.y,-1.,1.))/pi)+vec2(.443+t*.39,.5);
        vec3 flux=texture2D(solarMap,uv).rgb;
        float granules=texture2D(solarMap,vec2(uv.x*2.31-t*.38,uv.y*1.47-.198)).g;
        float limb=pow(clamp(1.-r*r,0.,1.),.33);
        col=(.663+.439*limb)*flux*vec3(1.02,1.065,.91);
        col+=iceWhite*(.093+.14*granules+.53*pow(flux.g,2.2))+.11*limb*vec3(1.,.64,.31);
      }else{
        vec2 uv=vec2(lon/pi+.29*t,clamp(edge*.38+.11+.023*sin(lon*14.+t*13.),.01,.94));
        vec3 flow=texture2D(solarMap,uv).rgb;
        float line=texture2D(solarMap,vec2(uv.x*4.,.35+.045*edge-.013*t)).g;
        float plume=pow(.3+.65*line,2.)*exp(-edge*(3.7+flow.g*9.));
        col+=amber*(.067+.17*flow.g)*exp(-edge*2.18)+flow*plume*.59;
        if(edge<.32){
          vec2 p=vec2(lon,edge);
          float flame=filament(p,.58,.133)+filament(p,.58,.107)*.46+filament(p,2.54,.22)+filament(p,-.36,.10)+filament(p,-2.41,.19);
          col+=mix(amber,iceWhite,clamp(flame*.63,0.,1.))*flame*(1.+solarEnergy*.42)*(1.-smoothstep(.26,.32,edge));
        }
      }
      col+=vec3(1.,.617,.24)*(.153*exp(-edge*17.)+.27*exp(-edge*74.)+.7*exp(-edge*377.));
      col+=solarEnergy*iceWhite*(.20*exp(-edge*1.77)+.32*exp(-edge*11.));
      return col;
    }
`
