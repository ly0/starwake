// Vehicle and crate stencilling, in drawing coordinates. The same mask
// receives grime, joints and reflected light as the outer coat of paint.
import * as T from 'three'

export function loadingSlips() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 768
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  for (const [i, [id, type, line]] of [
    ['14', 'TUG', '天衡  /  TRANSFER'],
    ['09', 'TUG', '天衡  /  TRANSFER'],
    ['LN₂', 'N  07', '低温  /  0.8 MPa'],
    ['84', 'LS 02', '优先  /  OUTBOUND'],
    ['23', 'WS 06', '转运  /  BONDED'],
    ['61', 'WS 17', '设备  /  MACHINE'],
    ['57', 'CS 04', '转运  /  INBOUND'],
    ['12', 'LS 30', '设备  /  AFT RACK'],
  ].entries()) {
    ctx.save()
    ctx.translate((i % 2) * 512, (3 - Math.floor(i / 2)) * 192)
    ctx.fillStyle = '#f00'
    ctx.textAlign = 'center'
    ctx.font = '900 159px sans-serif'
    ctx.fillText(id, 140, 153, 212)
    ctx.fillRect(258, 24, 5, 143)
    ctx.font = '800 55px sans-serif'
    ctx.fillText(type, 378, 78, 180)
    ctx.font = '600 23px sans-serif'
    ctx.fillText(line, 380, 115, 192)
    ctx.fillStyle = '#0f0'
    if (i < 3) {
      for (let j = 0; j < 5; j++) {
        ctx.save()
        ctx.translate(295 + 38 * j, 134)
        ctx.transform(1, 0, -0.45, 1, 0, 0)
        ctx.fillRect(0, 0, 21, 33)
        ctx.restore()
      }
    } else {
      for (let j = 287; j < 471; j += 6) ctx.fillRect(j, 130, 1 + ((7 * i + j * j) % 5), 31)
    }
    ctx.restore()
  }
  const ink = new T.CanvasTexture(canvas)
  ink.name = 'Lift / tare and transit markings'
  ink.anisotropy = 4
  return ink
}

export const bayPaint = `
  uniform sampler2D swPool, swTransit, swBrushed;
  uniform vec3 swRollers;
  uniform float swLit;

  float bayBox(vec2 v,vec2 halfSize,float blur){
    vec2 a=1.-smoothstep(halfSize-blur,halfSize+blur,abs(v));
    return a.x*a.y;
  }
  float mark(vec2 local,vec2 size,float id,out float stripe){
    vec2 point=local/size+.5;
    vec2 centre=vec2(mod(id,2.),floor(id/2.));
    vec2 uv=vec2(.5,.25);
    vec2 ink=textureGrad(swTransit,(centre+clamp(point,.02,.98))*uv,dFdx(point)*uv,dFdy(point)*uv).rg;
    float fade=1.-smoothstep(.05,.32,length(fwidth(point)));
    stripe=ink.g*fade;
    return ink.r*fade;
  }

  // Trace through the glass to successive layers inside the half-cab.
  // Frame, seals, grab handles, blades and mirrors are actual castings.
  vec3 throughCab(vec3 p,vec3 eye,float pixel,float side){
    vec2 uv=p.xy-vec2(4.206,-8.32);
    vec2 slope=eye.xy/max(.23,eye.z);
    vec2 q=uv-slope*3.81;
    float pane=bayBox(q,vec2(2.1,.85),.059+pixel)*(1.-bayBox(q,vec2(.113,1.),.052+pixel));
    vec3 colour=mix(vec3(.003,.006,.008),vec3(.036,.063,.086),pane);
    float glare=bayBox(q-vec2(-.47,.39),vec2(2.,.056),.035+pixel);
    colour+=glare*pane*vec3(.36,.248,.167);
    vec2 r=uv-slope*1.59;
    float seat=bayBox(r-vec2(-.64,-.68),vec2(.45,.61),pixel+.067);
    seat=max(seat,bayBox(r-vec2(-.61,.095),vec2(.31,.191),.057+pixel));
    colour=mix(colour,vec3(.009,.011,.013),seat);
    vec2 d=uv-slope*.918;
    float dash=bayBox(d-vec2(1.349,-.72),vec2(.746,.51),.041+pixel);
    colour=mix(colour,vec3(.007,.012,.014),dash);
    float k=bayBox(d-vec2(1.12,-.374),vec2(.387,.044),.009+pixel);
    float tick=step(.22,fract(d.x*8.7));
    colour+=vec3(1.,.462,.089)*k*mix(tick,.78,smoothstep(.001,.067,pixel));
    colour+=vec3(.18,.61,.89)*bayBox(d-vec2(.941,-.549),vec2(.248,.039),.009+pixel);
    colour+=vec3(.863,.48,.16)*bayBox(uv-slope*.63-vec2(.361,.71),vec2(.519,.048),.019+pixel);
    colour*=mix(.641,1.12,side);
    return colour;
  }

  // Intersection with the broad underside of a real work light. Blur the
  // footprint in proportion to path length and microsurface roughness.
  float canopy(vec3 p,vec3 r,vec3 source,vec2 halfSize,float blur){
    float t=(source.y-p.y)/max(.0001,r.y);
    vec2 d=abs(p.xz+max(t,0.)*r.xz-source.xz)-halfSize;
    float w=.073+max(t,0.)*blur;
    vec2 q=max(d,0.)/w;
    return smoothstep(.01,.146,r.y)*smoothstep(0.,.25,t)*
           min(1.,halfSize.y/w)*min(1.,halfSize.x/w)/pow(1.+dot(q,q),2.);
  }
  struct Bay {
    vec3 glow;
    float occlusion;
    float relief;
    float rough;
    float metal;
  };

  Bay finishBay(vec3 a,vec3 n,vec3 v,vec4 measurement,float gear,float luminous,vec3 colour,
                vec2 sheet,vec3 wear,inout vec3 paint){
    Bay result=Bay(vec3(0.),1.,0.,.46,.41);
    float stop=step(196.,a.x);
    float middle=171.+50.*stop;
    vec3 p=a-vec3(middle-4.3,0.,51.1);
    float pixel=max(.0008,max(length(dFdx(a)),length(dFdy(a))));
    float crisp=1.-smoothstep(.058,.214,pixel);
    float shortRange=1.-smoothstep(.366,1.88,pixel);
    float light=swLit*shortRange;
    vec2 dp=max(abs(dFdx(measurement.xy)),abs(dFdy(measurement.xy)))*2048.;
    vec4 at=gear>.5?measurement:textureLod(swPool,measurement.xy,clamp(log2(max(1.,max(dp.x,dp.y))),0.,1.));
    vec3 lightPower=max(vec3(0.),(at.gba*255.-1.)/254.);
    lightPower*=lightPower;
    vec3 spill=vec3(.448,.773,1.)*lightPower.x*33.+vec3(1.,.714,.437)*lightPower.y*28.
              +vec3(1.,.251,.041)*lightPower.z*38.;
    float occ=.104+.927*smoothstep(.045,.915,at.r);
    result.occlusion=mix(1.,occ,light);
    float chips=smoothstep(.03,.19,wear.y);
    float film=clamp(1.+wear.x*.91-.131*wear.y,.54,1.24);
    bool vehicle=abs(p.x)<8.99&&abs(p.z)<4.21&&p.y>-13.199&&p.y<-4.23;
    bool crate=a.z>30.1&&a.z<40.28&&p.x>9.54&&p.x<26.34&&a.y< -4.18;
    bool floorPlate=abs(a.y+13.2)<.035&&n.y>.982&&a.z>23.&&a.z<63.;
    vec3 reflection=reflect(-v,n);
    vec3 self=vec3(0.);
    float clear=0.;
    if(vehicle||crate||gear>.5){
      paint=mix(paint,colour*film,shortRange*.846);
      result.relief=wear.z*.021;
      result.rough=.414+wear.y*.136-.408*wear.z;
      result.metal=.428+.86*wear.z;
    }
    // The plate scans on the surrounding lock run across tens of metres.
    // The same cut carries much finer dragged paint and dust against ribs.
    vec2 small=sheet*.453+shutter.x*9.381;
    vec2 runOff=sheet*vec2(.83,.072)+shutter.y*5.131;
    float grains=sheetLight(textureGrad(swScuff,small,dFdx(small),dFdy(small)).rgb)-.539;
    float soot=sheetLight(textureGrad(swScuff,runOff,dFdx(runOff),dFdy(runOff)).rgb)-.539;
    float grit=clamp(4.1*grains+1.86*soot,-.52,.418)*crisp*swWorn.x;
    // Brushed nickel picks up faint dark swirls around the rolled
    // shoulder. Abrasion on the sill follows the wheel tracks instead.
    vec2 laid=sheet*vec2(.15,.213)+shutter.xy*6.1;
    if(floorPlate)laid=a.xz*vec2(.077,.357);
    if(vehicle&&p.x<.26&&p.y>-10.331&&stop>.5){
      laid=vec2(atan(p.y+9.,p.z)*.63662,p.x*.366);
    }
    vec3 dust=(textureGrad(swBrushed,laid,dFdx(laid),dFdy(laid)).rgb-vec3(.383,.366,.347))*swRollers.x;
    vec2 relief=mat2(.149,.174,-.174,.149)*sheet+shutter.yx*3.71;
    float pitted=sheetLight(textureGrad(swBrushed,relief,dFdx(relief),dFdy(relief)).rgb)-.367;
    float grain=clamp(4.46*sheetLight(dust)+1.6*swRollers.x*pitted,-.72,.663)*shortRange;
    grain*=vehicle?.788:floorPlate?.854:crate?.639:.481;
    float front=smoothstep(.809,.976,n.z);
    if(vehicle&&luminous<.5){
      float axle=p.x< -4.5?-6.:p.x<1.?-3.:5.;
      vec2 rim=p.xy-vec2(axle,-12.02);
      float radius=length(rim);
      if(radius<1.192&&abs(p.z)>2.426&&radius>.864){
        float angle=atan(rim.y,rim.x);
        float tread=abs(fract(angle*6.36596+.362*abs(p.z-2.97))-.5);
        float groove=smoothstep(.307,.454,tread)*(1.-smoothstep(.019,.091,pixel));
        float lip=1.-smoothstep(.007,.02+pixel,abs(radius-1.019));
        paint=vec3(.016,.017,.018)*film*(.827+.331*lip-.54*groove);
        result.relief+=.011*lip-.028*groove;
        result.metal=.033;
        result.rough=.734;
      }
      if(front>.3&&a.z>53.507&&a.z<53.535&&p.y>-9.266&&p.y<-7.42&&p.x>2.108&&p.x<6.511){
        paint=vec3(.008,.014,.019);
        self=throughCab(p,v,pixel,stop);
        clear=1.;
        result.metal=.178;
        result.rough=.19;
      }
      if(p.x>1.94&&p.x<6.194&&p.y>-10.67&&p.y<-9.431&&a.z>53.531&&front>.5){
        vec2 door=p.xy-vec2(5.258,-10.032);
        float stripe;
        float digits=mark(door,vec2(1.659,.833),1.-stop,stripe);
        float legible=1.-.46*chips;
        paint=mix(paint,vec3(.683,.669,.56),digits*legible);
        paint=mix(paint,vec3(.785,.427,.128),stripe*legible);
        result.metal=.272;
      }
      if(p.x<.24&&p.y>-10.46&&p.y<-7.42&&stop>.5){
        float r=length(vec2(p.y+9.,p.z));
        if(r>1.311&&r<1.444){
          vec3 smoothN=normalize(vec3(0.,p.y+9.,p.z));
          n=normalize(mix(n,smoothN,smoothstep(.876,.994,dot(n,smoothN))));
          reflection=reflect(-v,n);
          float end=1.-smoothstep(.122,.141+pixel,min(abs(p.x+6.786),abs(p.x+.697)));
          paint=mix(paint,vec3(.324,.101,.049)*film,end);
          result.metal=.721;
          result.rough=.306+.184*wear.y;
        }
        if(abs(a.z-52.561)<.013&&front>.9){
          float stripe;
          float data=mark(p.xy-vec2(-4.039,-8.825),vec2(1.518,.644),2.,stripe);
          paint=mix(paint,vec3(.008,.016,.026),data+stripe*.686);
        }
      }
      if(stop<.5&&abs(a.z-53.476)<.02&&front>.91){
        float stripe;
        float tag=mark(p.xy-vec2(p.x< -3.365?-5.34:-1.43,-9.245),vec2(1.3,.674),4.+step(-3.365,p.x),stripe);
        paint=mix(paint,vec3(.02,.028,.043),tag+stripe);
      }
    }
    if(crate){
      float column=floor((p.x-9.465)/5.67);
      float row=step(-8.73,p.y);
      vec2 c=p.xy-vec2(12.3+column*5.67,-11.+4.54*row);
      float rib=bayBox(vec2(fract(c.x*2.11)-.5,c.y),vec2(.265,1.491),.052+pixel);
      if(abs(a.z-39.7)<.02&&front>.82){
        paint*=.741+.62*rib;
        result.relief+=.049*rib;
      }
      if(abs(a.z-39.871)<.021&&front>.9){
        float stripe;
        float label=mark(c-vec2(-.7,.6),vec2(2.039,.872),3.+mod(column+3.*row+4.*stop,5.),stripe);
        paint=mix(paint,vec3(.012,.015,.019),label+.835*stripe);
      }
      if(abs(a.z-39.838)<.016&&front>.9&&c.x>.31){
        vec2 t=c-vec2(1.01,.596);
        float crossMark=1.-smoothstep(.025,.048+pixel,abs(abs(t.x)+abs(t.y)-.333));
        paint=mix(paint,vec3(.591,.432,.235),crossMark);
      }
    }
    // Side ribs break up the long cargo boxes. Leave the latch plate clear.
    if(crate&&abs(n.x)>.921){
      float groove=abs(fract((a.z-35.)*1.69)-.5);
      float flute=(1.-smoothstep(.078,.157+pixel,groove))*crisp;
      float rail=1.-smoothstep(.055,.117+pixel,min(abs(a.z-31.1),abs(a.z-38.8)));
      paint*=.917+.323*rail-.48*flute;
      result.relief+=.028*rail-.03*flute;
    }
    if(floorPlate){
      vec2 grid=vec2(a.x/4.52,(a.z-51.1)/2.046);
      vec2 slot=abs(fract(grid+.5)-.5)*vec2(4.52,2.046);
      float seam=1.-smoothstep(.008,.025+pixel,min(slot.x,slot.y));
      float wheel=abs(abs(p.z)-2.547);
      float rubbed=1.-smoothstep(.298,.859+.436*wear.x,wheel);
      float line=1.-smoothstep(.059,.107+pixel,abs(abs(p.z)-4.119));
      float paintBreak=step(.244,fract((p.x+1.43)*.157));
      paint*=1.-.251*rubbed-.428*seam*crisp;
      paint=mix(paint,vec3(.721,.517,.222),line*paintBreak*crisp*film*.649);
      result.metal=.531;
      result.rough=.466+.156*wear.y-.152*rubbed;
      result.relief=wear.z*.006-.004*seam*crisp;
      // Sub-texel contact at the tread is sharper than the broad cast
      // shadow of the deck. Track the same three axles on both tugs.
      float track=min(abs(p.x-5.),min(abs(p.x+3.),abs(p.x+6.)));
      float gap=length(max(vec2(track,wheel)-vec2(.248,.469),vec2(0.)));
      float contact=mix(.114,1.,smoothstep(.006,.273+pixel,gap));
      result.occlusion*=contact;
      spill*=contact;
    }
    if(clear<.5&&luminous<.5){
      float edge=abs(n.y);
      float scale=vehicle?.891:crate?.865:floorPlate?.532:.496;
      float stain=(.58-.43*edge)*grit*scale;
      float flake=smoothstep(.142,.371,abs(grit))*(1.-edge*.53);
      float heel=vehicle?smoothstep(9.7,12.61,-p.y):0.;
      float cracked=clamp(flake*.237+chips*.073+.043*heel,.0,.37);
      float fade=vehicle?.859:floorPlate?.506:.637;
      paint*=max(.16,1.+stain+grit*.45+grain*fade);
      paint+=max(vec3(0.),dust)*.049*shortRange;
      paint=mix(paint,vec3(.083,.072,.06)*(1.+.62*grit),cracked);
      result.rough+=.187*cracked-.184*grit;
      result.relief+=.0013*grit+.0035*grain;
      result.rough-=grain*.135;
    }
    float strength=.036+.316*result.metal+.209*clear;
    float slick=.033+.741*result.rough*result.rough;
    float shine=canopy(p,reflection,vec3(4.3,2.44,-.1),vec2(9.4,2.56),slick);
    float high=canopy(p,reflection,vec3(4.3,3.91,-21.5),vec2(14.,2.07),slick);
    float rim=pow(1.-clamp(dot(v,n),0.,1.),4.);
    vec3 glint=(shine*vec3(.992,.684,.405)+high*vec3(.521,.742,.96))*(strength+.73*rim);
    float acceptance=smoothstep(0.,.015,lightPower.y+.22*lightPower.x);
    vec3 coat=mix(paint+.005,.151*sqrt(max(vec3(0.),paint)),result.metal*.694);
    vec3 bounce=spill*coat;
    vec3 exitLight=vec3(.083,.134,.202)*smoothstep(.041,.816,reflection.z)*(.49+rim);
    vec3 gleam=glint*(.066+.934*acceptance)+exitLight*strength*occ;
    result.glow=(bounce/(1.+bounce*.719)*(1.-clear)+gleam)*light+self*shortRange;
    // The inner glazing is a series of light boxes behind the actual
    // desks. Vary blinds and illuminated partitions in parallax.
    if(a.y>14.6&&a.y<19.66&&a.z<40.57&&front>.72&&luminous>.5){
      vec2 back=a.xy-vec2(147.,17.3)-v.xy/max(.28,v.z)*2.36;
      vec2 unit=vec2(fract(back.x/3.648+.5)-.5,back.y);
      float line=1.-smoothstep(.023,.044+pixel*.151,abs(unit.x));
      float stripe=1.-smoothstep(.062,.136+pixel,abs(back.y-.62));
      float blind=step(.389,fract(back.y*4.93))*step(.31,back.y)*crisp;
      float mullion=max(line,stripe);
      paint*=1.-mullion*.74;
      result.occlusion=clamp(.397+.281*step(.86,back.y)-.179*blind-.334*mullion,.041,.914);
    }
    return result;
  }
`
