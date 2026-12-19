(()=>{
const q=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s))
const kind=document.body.dataset.log, isPort=kind==='landing', tape=tapes[kind]
const video=q('video'), play=q('#play')
const descriptions=isPort?[
 '已选站外 30 km。服务端确定的退出点距城塞外缘 31,591 m，没有停靠申请。',
 '首个本地观测点距外缘 31,585 m。太阳熔炉正以 30 m/s 向城塞滑行。',
 '推力已收回。飞船凭惯性向前滑行，速度逐渐下降，驾驶员随时可以接管。',
 '距外缘仍有 31 km 以上。接下来可自由操舵，需要入港时选中城塞按 D。'
]:[
 '寒露开启感应增强和微型推进，速度上限与本舰信号半径随之上升。',
 '星弦对寒露建立锁定。此时干扰尚未生效，首轮费用会在锁定完成后扣除。',
 '近距扰频切断微型推进。缠绕降低速度上限，感应抑制同时缩短锁定距离。',
 '星弦没有续转模块。首轮扰频与缠绕已结束，寒露可重新折航。感应抑制仍在。',
 '持续 10 秒的感应抑制结束，锁定距离恢复到 84.50 km。感应增强仍在运行。'
]
const time=t=>Math.max(0,t).toFixed(2).padStart(5,'0')
const controls=q('#moments')
const start=()=>video.play().catch(()=>{play.textContent='点击画面播放'})
tape.keys.forEach(([name,t],n)=>{
 const b=document.createElement('button')
 b.innerHTML='<span>'+time(t)+'</span>'+name
 b.onclick=()=>{video.pause();video.currentTime=t;refresh()}
 b.dataset.moment=n;b.setAttribute('aria-label','跳到 '+name+'，'+time(t)+' 秒')
 controls.appendChild(b)
})
const marks=all('[data-moment]'),values=all('.telemetry b')
const num=n=>Number(n).toLocaleString('zh-CN')
let prev=-1, stage=-1
function refresh(){
 const t=video.currentTime
 q('#time').textContent=time(t)+' s'
 const idx=Math.max(0,tape.samples.findLastIndex(row=>row[0]<=t))
 const [,frames,a,b,c]=tape.samples[idx]
 const step=isPort?frames<0?0:frames<20?1:frames<50?2:3:frames< -19?-1:frames< -9?0:frames<0?1:frames<25?2:frames<50?3:4
 if(step!==stage||!q('#phase').textContent){
   stage=step
   q('#phase').textContent=step<0?'接敌前':tape.keys[step][0]
   q('#read').textContent=step<0?'两艘护卫舰保持 5 km 间距。这段录像只跟踪第二艘船接收到的电子战效果。':descriptions[step]
   marks.forEach((btn,i)=>btn.setAttribute('aria-current',String(i===stage)))
 }
 if(idx===prev)return
 prev=idx
 const row=isPort?[a==null?'预计 31,591 m':num(a)+' m',b==null?'折航减速':num(b)+' m/s','无']:[a?num(a)+' m/s':'—',b?(b/1000).toFixed(2)+' km':'—',c+' 点']
 row.forEach((s,i)=>values[i].textContent=s)
}
play.onclick=()=>{if(video.paused){if(video.ended)video.currentTime=0;start()}else video.pause()}
for(const event of ['loadedmetadata','timeupdate','seeking','seeked','play','pause','ended']){
 video.addEventListener(event,()=>{
   play.textContent=video.ended?'重新播放':video.paused?video.currentTime>0?'继续播放':'播放实录':'暂停实录'
   refresh()
 })
}
refresh()
const model=q('.object'), dataRoot=new URL('Starwake-156/',location.href)
let view
try{view=window.starwakeView?.(model)}catch{}
function inspect(id){
 model.querySelector('img').src=new URL('still/'+id+'.webp',dataRoot).href
 view?.change(id)
}
if(!view)q('.rotation').hidden=true
if(isPort){
 const diagram=q('.globe')
 new ResizeObserver(([measure])=>{
   const {width,height}=measure.contentRect
   if(width>0&&height>0) diagram.style.width=Math.min(width*.98,height*1.273,510)+'px'
 }).observe(q('.glass'))
 const input=q('#distance')
 function change(value){
   input.value=value
   const n=Number(input.value)
   q('#km').innerHTML=n+' <i>km</i>'
   q('#band').textContent=(n-2.5)+' – '+(n+2.5)+' km'
   q('#marker').setAttribute('transform','translate('+(150+n)+' 0)')
   q('#marker text').textContent=n+' km'
   input.setAttribute('aria-valuetext',n+' 公里')
   q('#protect').textContent=n-2.5-1.68<=10?'滑行时可能进入 10 km 系留范围。停稳后还需查看实际系留状态。':'按这组参数，滑行后仍在系留范围外。想获得保护，需继续接近并核对权限。'
   all('[data-km]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.km===n)))
 }
 all('[data-km]').forEach(b=>b.onclick=()=>change(b.dataset.km))
 input.oninput=()=>change(input.value)
 change(30)
 inspect(5334)
}else{
 let role='shackle',tier=3
 const names=['标准 I','改进 II','势力']
 function choose(k,n){
   role=k;tier=n
   const f=roles.find(x=>x.role===role)
   const a=catalog.find(x=>x.tier===tier&&x.role===role),m=a.stats
   const inv=q('.inventory')
   inv.style.setProperty('--tone',f.color)
   inv.dataset.article=a.id
   q('.partid').textContent=f.name+'　 /　 #'+a.id
   q('#item').textContent=a.name
   q('.part-info').textContent=a.metric+'　 ·　 '+m.cycle/1000+' 秒 / 轮'
   q('#benefit').textContent=f.help
   const items=[['最佳距离',m.reach?m.reach/1000+' km'+(m.falloff?' ＋ '+m.falloff/1000+' km 失准':''):'仅限本舰'],['装配需求',m.cpu+' tf　 /　 '+m.mw+' MW'],['每轮电容',m.draw+' GJ'],['参考单价',num(a.price)+' CR']]
   q('#stats').replaceChildren(...items.map(([p,value])=>{
      const x=document.createElement('div')
      const l=document.createElement('dt'),y=document.createElement('dd')
      l.textContent=p;y.textContent=value;x.append(l,y);return x
   }))
   q('.qualification').textContent='技能　'+a.skill
   all('[data-family]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.family===k)))
   all('[data-tier]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.tier===n)))
   inspect(a.id)
 }
 roles.forEach(f=>{
   const b=document.createElement('button')
   b.dataset.family=f.role
   b.innerHTML=f.icon+f.name
   b.style.setProperty('--tint',f.color)
   b.onclick=()=>choose(f.role,tier)
   q('#families').append(b)
 })
 names.forEach((v,i)=>{
   const b=document.createElement('button')
   b.dataset.tier=i+1;b.textContent=v;b.onclick=()=>choose(role,i+1);q('#grades').append(b)
 })
 choose(role,tier)
}
const dialog=q('#light')
let slide=0
const slides=all('[data-full]')
function open(i){
 slide=(i+slides.length)%slides.length
 const el=slides[slide]
 q('dialog img').src=el.querySelector('img').src
 q('dialog img').alt=q('dialog strong').textContent=el.querySelector('b').textContent
 if(!dialog.open)dialog.showModal()
}
slides.forEach((el,i)=>el.onclick=()=>open(i))
dialog.addEventListener('click',e=>{if(e.target===dialog||e.target===q('dialog img'))dialog.close()})
dialog.addEventListener('keydown',e=>{
 if(['ArrowLeft','ArrowRight'].includes(e.key)){
  e.preventDefault();open(slide+(e.key==='ArrowLeft'?-1:1))
 }
})
})()
