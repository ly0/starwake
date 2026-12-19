'use strict'
// Project recorded 3D coordinates (metres). Symbols, beam width and label
// displacement are schematic. Never offset the actual positions to split a fleet.
const Scope = (() => {
  const tau = 2 * Math.PI
  const friendly = '#76e4fd', hostile = '#ff8c84', neutral = '#f2cc88'
  const operations = ['cargo','clear','crate','ore','bank','drive','relay']
  const support = ['supply','link','salvage','scan']
  const clamp = (v,a,b) => Math.max(a, Math.min(v,b))
  const color = r => r==='pilot' || r==='ally' ? friendly : operations.includes(r) ? neutral : hostile
  const roles = {pilot:'我方',ally:'友方',node:'节点',core:'主目标',anchor:'母体',captain:'指挥',sapper:'破袭',medic:'维修',
    drain:'中和',snare:'牵制',light:'巡游',heavy:'护卫',rare:'稀有',runner:'运输',relay:'信号',crate:'转运',
    bank:'储能',drive:'记录仪',charger:'中继',wanted:'通缉',clear:'放行',cargo:'待检',ore:'矿壳'}
  const label = a => roles[a.Role] || '目标'
  const drawOrder = ['core','ally','pilot','bank','relay','node','wanted','captain','charger','sapper','anchor','drive','runner','rare']
  function priority(a) {
    const x = drawOrder.indexOf(a.Role)
    return x<0 ? drawOrder.length : x
  }
  function actorName(t,a) {
    if (!a) return '已离场'
    // A cargo vessel's clearance only becomes public after the scan.
    const name = t.Actors[a.ID]?.Name || label(a)
    return a.Role==='cargo' ? '待查货船 · '+name.slice(-2) : name
  }
  function load(t) {
    t.radius = (4.1 + .6 * Math.min(3,t.Plan.grade))*1000
    t.Bursts ||= []
    let n=0, size=4500
    for (const f of t.Frames) {
      f.contacts = new Map(f.Actors.map(a=>[a.ID,a]))
      while (n<t.Bursts.length && t.Bursts[n].At<=f.Time) n++
      f.nEvents = n
      for (const a of f.Actors) size = Math.max(size, Math.hypot(...a.XYZ))
    }
    t.span = Math.ceil(size/1000)*1000
    return t
  }

  function create(canvas,choose,redraw) {
    const c=canvas.getContext('2d')
    const compactFace='11px ui-monospace,Menlo,monospace'
    const face='12px -apple-system,"PingFang SC","Microsoft Yahei",sans-serif'
    const camera={zoom:1,x:0,y:0,tilted:true,tags:true,physical:false}
    let width=0,height=0,scale=1,drag=null,hit=[],pxRatio=1,hover='',rot=0,flat=1,up=0
    const cos=Math.cos,sin=Math.sin
    const stars=Array.from({length:495},(_,i)=>{
      // Background only. No contact markers or weapon events generated here.
      const frac=v=>v-Math.floor(v)
      return [frac(9871*sin(i*7.28)),frac(4590*sin(i*2.4)),.25+frac(i*.782)*.85]
    })
    function point([x,y,z=0]) {
      return [width*.5+camera.x+scale*(x*cos(rot)-y*sin(rot)),
        height*.51+camera.y-scale*((x*sin(rot)+y*cos(rot))*flat+z*up)]
    }
    function segment(from,to,stroke,lineWidth=1) {
      c.beginPath()
      c.moveTo(...from)
      c.lineTo(...to)
      c.lineWidth=lineWidth
      c.strokeStyle=stroke
      c.stroke()
    }
    function path(points,stroke,fill,w=1) {
      c.beginPath()
      for (const [x,y] of points) c.lineTo(x,y)
      c.closePath()
      if(fill){c.fillStyle=fill;c.fill()}
      if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke()}
    }
    function glow(x,y,r,col,a=.25) {
      const gradient=c.createRadialGradient(x,y,0,x,y,r)
      gradient.addColorStop(0,col)
      gradient.addColorStop(1,col+'00')
      c.save()
      c.globalAlpha*=a
      c.fillStyle=gradient
      c.fillRect(x-r,y-r,2*r,2*r)
      c.restore()
    }
    function ring(center,r,tilt,stroke,fill='',lineWidth=1) {
      c.beginPath()
      c.ellipse(...center,r,r*tilt,0,0,tau)
      if(fill){c.fillStyle=fill;c.fill()}
      c.lineWidth=lineWidth
      c.strokeStyle=stroke
      c.stroke()
    }
    function boundaries(t) {
      for (const [x,y,s] of stars) {
        c.fillStyle='rgba(170,204,254,'+(s*.43)+')'
        c.fillRect(x*width,y*height,s,s)
      }
      const zero=point([0,0]), R=t.span*1.48
      const step=[500,1000,2000,5000,10000].find(x=>x*scale>=46)||15000
      const rmax=Math.min(52000,Math.max(R*1.28,Math.ceil(Math.hypot(width,height)/scale)))
      for(let i=0;i<24;i++){
        const a=i*tau/24
        segment(zero,point([rmax*cos(a),rmax*sin(a)]),i%6===0?'#82abc741':'#739cba19')
      }
      c.save()
      c.font=compactFace
      c.fillStyle='#7394ab'
      c.textAlign='center'
      for (let r=step;r<rmax;r+=step){
        const s=r*scale
        ring(zero,s,flat,(r/step)%2?'#85bcdc36':'#85bcdc21')
        if(zero[0]+s<width-20&&zero[0]+s>25)c.fillText(r/1000+' km',zero[0]+s,zero[1]-6)
      }
      ring(zero,5,flat,'#72a7c58c')
      c.restore()
      const origin=[19,height-24],length=step*scale
      if(width>405){
        const end=[length+19,origin[1]]
        segment(origin,end,'#7fa6bccc')
        segment([19,origin[1]-4],origin,'#7fa6bccc')
        segment([end[0],end[1]-4],end,'#7fa6bccc')
        c.fillStyle='#90aabe'
        c.fillText(step/1000+' km',19,height-30)
      }
    }
    function trail(t,i,a,p) {
      const old=t.Frames[Math.max(0,i-35)].contacts.get(a.ID)
      if (!old||Math.hypot(...a.XYZ.map((v,k)=>old.XYZ[k]-v))*scale<1.8) return
      const [x,y]=point(old.XYZ), [x2,y2]=p
      const ink=color(a.Role),grad=c.createLinearGradient(x,y,x2,y2)
      grad.addColorStop(0,ink+'00')
      grad.addColorStop(1,ink+'d0')
      c.beginPath()
      c.moveTo(x2,y2)
      for(let j=i-2;j>=Math.max(0,i-35);j-=2){
        const oa=t.Frames[j].contacts.get(a.ID)
        if(!oa)break
        c.lineTo(...point(oa.XYZ))
      }
      c.strokeStyle=grad
      c.lineWidth=a.Role==='pilot'?1.7:1.2
      c.stroke()
    }
    function flashes(t,f) {
      let used=0
      for(let i=f.nEvents-1;i>=0 && used<120;i--){
        const b=t.Bursts[i], age=f.Time-b.At
        if(age>5)break
        used++
        const frame=t.Frames[b.At]
        const a=frame.contacts.get(b.Source)||t.Frames[b.At-1]?.contacts.get(b.Source)
        const p=point(b.Where)
        const from=a&&point(a.XYZ)
        c.save()
        c.globalAlpha=(6-age)/6
        const col=b.Effect==='echo'?'#b1c5f2':b.Effect==='null'?'#bf91ff':support.includes(b.Effect)?'#b2f5b4':color(a?.Role)
        if(b.Effect==='shatter'){
          glow(...p,25,'#ffb478',.9)
          ring(p,5+age*4,1,'#ffc184ee')
          for(let j=0;j<10;j++){
            const v=j*tau*.1
            segment([p[0]+(age+1)*cos(v)*2,p[1]+(age+1)*sin(v)*2],
              [p[0]+((age+2)*4+j%3*4)*cos(v),p[1]+((age+2)*4+j%3*4)*sin(v)],'#ffe2b3')
          }
        } else if(b.Effect==='nova'){
          ring(p,scale*t.radius,flat,'#ff956c','#ff612522',1.5)
          glow(...p,Math.max(32,scale*t.radius),'#ff783b',.55)
        } else if(from) {
          if(support.includes(b.Effect)||b.Effect==='echo') c.setLineDash([5,4])
          segment(from,p,col+'22',6)
          segment(from,p,col+'55',2.8)
          segment(from,p,col,1.1)
          glow(...p,12,col,.7)
        }
        c.restore()
      }
    }
    function marker(a,x,y,selected,members) {
      const col=color(a.Role), fast=a.Role==='pilot', primary=a.Role==='core'||a.Role==='ally'
      const k=primary?10:fast?7:6
      c.save()
      c.translate(x,y)
      glow(0,0,selected?43:primary?37:21,col,selected?.33:.2)
      if (a.Protected && a.Role==='core') {
        ring([0,0],18,1,'#ffbe8666','#ff8c8406')
        c.setLineDash([3,4]);ring([0,0],22,1,'#ffbe86b0');c.setLineDash([])
      }
      const fill=col+'42'
      if (fast) path([[0,-8],[6,6],[0,3],[-6,6]],col,col+'ba',1.5)
      else if(a.Role==='core') {
        path([[-k,-5],[0,-11],[k,-5],[k,5],[0,11],[-k,5]],col,fill,1.8)
        path([[0,-5],[4,0],[0,5],[-4,0]],null,col)
      } else if (['node','bank','relay','crate'].includes(a.Role)) {
        path([[-k,-k],[k,-k],[k,k],[-k,k]],col,'#10151a',1.4)
        path([[0,-4],[4,0],[0,4],[-4,0]],null,col+'c4')
      } else if(a.Role==='ally'||operations.includes(a.Role)){
        path([[0,-k],[k,0],[0,k],[-k,0]],col,fill,1.4)
        segment([-3,0],[3,0],col,1.4)
        if(a.Role==='ally')segment([0,-3],[0,3],col,1.4)
      } else path([[-k,-k*.88],[0,-k*.32],[k,-k*.88],[0,k]],col,col+'68',1.6)
      if(selected) {
        const d=primary?25:15
        for(const x of [-1,1])for(const y of [-1,1]){
          segment([x*d,y*d],[x*(d-5),y*d],'#f1fcff',1.6)
          segment([x*d,y*d],[x*d,y*(d-5)],'#f1fcff',1.6)
        }
      }
      if(members>1) {
        const s='×'+members
        c.font=compactFace;c.lineWidth=3;c.strokeStyle='#0b1523';c.strokeText(s,8,-8)
        c.fillStyle=col;c.fillText(s,8,-8)
      }
      c.restore()
    }
    function annotate(t,f,p,taken) {
      const {a,x,y,members,selected}=p
      if((!camera.tags&&!selected)||x<-10||x>width+10||y<26||y>height-17)return
      const col=color(a.Role),small=width<510
      c.font=face
      const title=members.length>1 && !selected?'我方舰队':actorName(t,a)
      const short = a.Role==='pilot'&&members.length===1?'舰 '+title.slice(0,2):a.Role==='cargo'?'待检 '+title.slice(-2):title.replace(/^.+ · /,'')
      const text=(!selected&&small&&a.Role!=='pilot'?label(a):short).slice(0,16)
      const long=selected?title.slice(0,20):text
      const w=Math.ceil(c.measureText(long).width)+14,h=23
      const dx=x<width/2?1:-1
      for(const d of [0,30,-30,56,-56,79,-79])for(const side of [dx,-dx]){
        const x0=Math.round(x+(side===1?29:-29-w)),y0=Math.round(y-10+d)
        if(x0<7||x0+w>width-7||y0<43||y0+h>height-33)continue
        const blocked=taken.some(b=>x0+w+5>b.x&&x0<b.x+b.w+5&&y0+h+2>b.y&&y0<b.y+b.h+2)
        if(blocked)continue
        segment([x+side*9,y],[side===1?x0:x0+w,y0+10],col+'7a')
        c.fillStyle=selected?'#122430ed':'#0a1720db'
        c.fillRect(x0,y0,w,h)
        if(selected){c.strokeStyle=col+'88';c.lineWidth=1;c.strokeRect(x0+.5,y0+.5,w,h)}
        c.fillStyle=col;c.fillText(long,x0+7,y0+15)
        const stats=t.Actors[a.ID]
        if(stats.HP>0){
          c.fillStyle='#203441'
          c.fillRect(x0,y0+h-1,w,2)
          c.fillStyle=col
          c.fillRect(x0,y0+h-1,w*clamp(a.HP/stats.HP,0,1),2)
        }
        const r={x:x0,y:y0,w,h,group:p}
        taken.push(r)
        hit.push(r)
        return
      }
    }
    function draw(t,i,focus) {
      if(!t||!canvas.clientWidth || !canvas.clientHeight)return
      pxRatio=clamp(window.devicePixelRatio||1,1,3)
      width=canvas.clientWidth
      height=canvas.clientHeight
      const w=Math.round(width*pxRatio),h=Math.round(height*pxRatio)
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      c.setTransform(pxRatio,0,0,pxRatio,0,0)
      c.clearRect(0,0,width,height)
      c.font=compactFace
      rot=camera.tilted?-.49:0
      flat=camera.tilted?.63:1
      up=camera.tilted?.777:0
      scale=camera.zoom*Math.min(width*.44,(height-53)*.44/flat)/t.span
      boundaries(t)
      const f=t.Frames[i]
      hit=[]
      if(f.Pulse>0){
        const p=point(f.Blast)
        ring(p,t.radius*scale,flat,'#ff8d63','#e6532725',1.4)
        ring(p,t.radius*scale*Math.min(1,f.Pulse/24),flat,'#ffb86688')
        segment([p[0]-7,p[1]],[p[0]+7,p[1]],'#ff9467')
        segment([p[0],p[1]-7],[p[0],p[1]+7],'#ff9467')
      }
      const markers=[]
      for(const a of [...f.Actors].sort((a,b)=>Number(b.ID===focus)-Number(a.ID===focus)||priority(a)-priority(b))){
        const [x,y]=point(a.XYZ)
        const selected=a.ID===focus
        if(camera.tilted&&Math.abs(a.XYZ[2])*scale>4){
          const ground=point([a.XYZ[0],a.XYZ[1],0])
          segment([x,y],ground,color(a.Role)+'59')
          ring(ground,3,flat,color(a.Role)+'6f')
        }
        if(camera.physical){
          const radius=t.Actors[a.ID].Rim
          if(radius>0){
            const col=color(a.Role)
            ring([x,y],radius*scale,1,col+(selected?'cf':'87'),col+(selected?'29':'12'),selected?1.5:1)
          }
        }
        trail(t,i,a,[x,y])
        const close=a.Role==='pilot'&&markers.find(m=>m.a.Role==='pilot'&&Math.hypot(m.x-x,m.y-y)<14)
        if(close){close.members.push(a);continue}
        markers.push({a,x,y,members:[a],selected})
      }
      flashes(t,f)
      const taken=[]
      for(const p of [...markers].reverse()){
        const {a,x,y,members,selected}=p
        marker(a,x,y,selected||a.ID===hover,members.length)
        const r={x:x-12,y:y-12,w:24,h:24,group:p}
        hit.push(r)
        taken.push(r)
      }
      for(const p of markers)annotate(t,f,p,taken)
    }
    function target(e) {
      const box=canvas.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top
      return hit.findLast(b=>x>=b.x&&y>=b.y&&x<=b.x+b.w&&y<=b.y+b.h)?.group
    }
    function zoom(mult,x=width*.5,y=height*.51){
      const old=camera.zoom
      camera.zoom=clamp(old*mult,.48,6)
      const factor=camera.zoom/old
      camera.x=(camera.x+width*.5-x)*factor-width*.5+x
      camera.y=(camera.y+height*.51-y)*factor-height*.51+y
      redraw()
    }
    function fit(){
      Object.assign(camera,{zoom:1,x:0,y:0})
      hover=''
      redraw()
    }
    canvas.addEventListener('wheel',e=>{
      if(Math.abs(e.deltaY)<1)return
      e.preventDefault()
      const b=canvas.getBoundingClientRect()
      zoom(Math.exp(-clamp(e.deltaY,-70,70)*.004),e.clientX-b.left,e.clientY-b.top)
    },{passive:false})
    canvas.onpointerdown=e=>{
      if(e.button!==0)return
      drag={x:e.clientX,y:e.clientY,dx:camera.x,dy:camera.y,id:e.pointerId}
      canvas.setPointerCapture(e.pointerId)
    }
    canvas.onpointermove=e=>{
      if(drag?.id===e.pointerId) {
        if(Math.hypot(drag.x-e.clientX,drag.y-e.clientY)>4)drag.moved=true
        if(drag.moved){
          canvas.style.cursor='grabbing'
          camera.x=drag.dx+e.clientX-drag.x
          camera.y=drag.dy+e.clientY-drag.y
          redraw()
        }
      } else {
        const group=target(e)
        canvas.style.cursor=group?'pointer':'grab'
        if((group?.a.ID||'')!==hover){hover=group?.a.ID||'';redraw()}
      }
    }
    canvas.onpointerup=e=>{
      if(drag?.id!==e.pointerId)return
      const group=target(e)
      if(!drag.moved&&group)choose(group.members[group.selected&&group.members.length>1?1:0].ID)
      canvas.style.cursor=group?'pointer':'grab'
      drag=null
    }
    canvas.onpointercancel=()=>{drag=null}
    canvas.onpointerleave=()=>{if(hover){hover='';redraw()}}
    new ResizeObserver(redraw).observe(canvas)
    return {draw,zoom,fit,camera}
  }
  return {create,load,actorName,color,label,priority}
})()

