const $=id=>document.getElementById(id)
const text=(id,t)=>{$(id).textContent=t}
const fragment=location.hash.slice(1)
if(/^[a-f0-9]{64}$/.test(fragment))sessionStorage.bayTicket=fragment
if(fragment)history.replaceState(null,'',location.pathname)
const token=sessionStorage.bayTicket
let catalog=[],choice,active,frame,busy=false,about=null,ended=false,ready=0,expiry,lastSeen,heartbeat=false,remember=null
const km=d=>(d/1000).toFixed(2)
const modes=['原站型','现役','巡星分院']
function button(id,label,pressed,onClick){
  const b=document.createElement('button')
  b.type='button'
  b.dataset.choose=id
  b.textContent=label
  b.setAttribute('aria-pressed',String(pressed))
  b.onclick=onClick
  return b
}
function group(id,values,render){
  const focus=document.activeElement?.closest('#'+id+' button')?.dataset.choose
  $(id).replaceChildren(...values.map(render))
  if(focus)$(id).querySelector('[data-choose="'+focus+'"]')?.focus({preventScroll:true})
}
async function call(path,payload={},wait=30000){
  const body=JSON.stringify({id:active?.id||null,...payload})
  const res=await fetch('/'+path,{method:'POST',cache:'no-store',body,signal:AbortSignal.timeout(wait),
    headers:{'Content-Type':'application/json','X-Drill-Session':token}})
  const data=await res.json()
  if(!res.ok)throw Error(data.error||'未收到本机回应。')
  return data
}
function select(orbit,index,view){
  const pool=catalog.filter(c=>c.orbit===orbit)
  const pick=pool.filter(c=>c.index===index)
  choice=pick.find(c=>c.view===view)||pick[0]||pool[0]
  const c=choice
  const ports=catalog.filter(v=>!v.index&&v.view==='drift')
  group('ports',ports,p=>button(p.orbit,p.site,c.orbit===p.orbit,()=>select(p.orbit,1,c.view)))
  group('sizes',pool.filter(v=>v.view==='drift'),item=>{
    const b=button(item.index,modes[item.index],item.index===c.index,()=>select(c.orbit,item.index,c.view))
    const n=document.createElement('b'),bar=document.createElement('progress')
    n.textContent=km(item.span)+' km'
    bar.max=c.baseline
    bar.value=item.span
    bar.setAttribute('aria-hidden','true')
    b.append(n,bar)
    return b
  })
  group('views',pool.filter(v=>v.index===c.index),item=>button(item.view,item.caption,item.view===c.view,()=>select(c.orbit,c.index,item.view)))
  $('view').src='/views/'+c.image
  $('view').alt=c.name+' '+modes[c.index]+'，外侧试飞画面'
  text('portname',c.name)
  text('distance',modes[c.index]+'　'+km(c.span)+' km')
  text('span',km(c.span)+' km')
  text('ratio',(c.span/1518).toFixed(2)+' 倍')
  text('comp',c.index?'比原站短 '+km(c.baseline-c.span)+' km（'+((1-c.span/c.baseline)*100).toFixed(1)+'%），坞口不变。':'原站型仅供对照。切到「现役」可查看试玩服当前的站体。')
  text('detail',c.flight?'从学宫外开始，打开首战窗口。同配装实测约 '+Math.round(c.flight.land)+' 秒抵达，'+Math.round(c.flight.finish)+' 秒完成。':
    c.view==='dock'?'点「引导离港」，沿 3.8 km 灯带加速、巡航和减速。港内另有「直接离港」。':
    '起点距引航点 '+c.range.toFixed(2)+' km。'+(c.view==='mouth'?'从入口上方观察，试飞后可直接下达停靠指令。':'起飞时收起仪表，原地换站体可保留视角。'))
}
async function ask(title,body,accept){
  text('title',title)
  text('details',body)
  text('accept',accept||'知道了')
  $('cancel').hidden=!accept
  return new Promise(resolve=>{
    const dlg=$('sheet')
    dlg.returnValue=''
    dlg.onclose=()=>{
      resolve(dlg.returnValue==='ok')
      if(frame)frame.focus()
    }
    $('cancel').onclick=()=>dlg.close('back')
    $('accept').onclick=()=>dlg.close('ok')
    dlg.showModal()
  })
}
function loading(c){
  $('pending').hidden=false
  $('restore').hidden=true
  text('loading',c?'正在准备'+c.site+'　'+km(c.span)+' km　/　'+c.caption:'正在关闭临时航区…')
}
function problem(reason){
  clearTimeout(expiry)
  $('pending').hidden=false
  text('loading',reason)
  $('restore').hidden=false
  text('restore','恢复试飞入口')
}
function clearFrame(){
  clearTimeout(expiry)
  ready=0
  about=null
  frame?.remove()
  frame=null
}
function lobby(){
  $('arena').hidden=true
  $('bar').hidden=$('hangar').hidden=false
  $('boot').hidden=$('pending').hidden=true
  select(choice?.orbit??6,choice?.index??1,choice?.view??'drift')
}
function open(a){
  clearFrame()
  active=a
  const c=choice=catalog.find(v=>v.id===a.plan)
  if(!c||!/^http:\/\/127\.0\.0\.1:\d+$/.test(a.origin))throw Error('无效的临时入口。')
  const port=Number(new URL(a.origin).port)
  if(port===8787||port===8791||port<1024||a.origin===location.origin)throw Error('无法创建独立试飞窗口。')
  loading(c)
  $('bar').hidden=$('hangar').hidden=$('boot').hidden=true
  $('arena').hidden=false
  text('place',c.site+' · '+c.caption)
  group('choices',catalog.filter(k=>k.orbit===c.orbit&&k.view===c.view),item=>{
    const b=button(item.index,km(item.span)+' km',item.index===c.index,()=>switchTo(item))
    b.title=modes[item.index]+'　'+km(item.span)+' km　重新从'+c.caption+'出发'
    b.disabled=item.index===c.index
    return b
  })
  frame=document.createElement('iframe')
  frame.title='曙光星港独立试飞'
  frame.allow='autoplay; fullscreen'
  frame.referrerPolicy='no-referrer'
  frame.src=a.origin+'/training.html'
  $('field').replaceChildren(frame)
  lastSeen=Date.now()
  expiry=setTimeout(()=>problem('暂未收到游戏画面。请确认 Chrome 已开启图形加速，然后恢复入口。'),55000)
}
async function switchTo(c){
  if(busy||ended)return
  if(active&&about&&(about.award||about.wave||!about.home||about.speed>1||about.docked!==(choice.view==='dock')||(choice.range&&!about.fixed))){
    if(!await ask('重新开始试飞','这会结束当前临时航程并清空战斗进度。共享服里的角色与资产不受影响。',c?'重新开始':'返回选站'))return
  }
  remember=c&&choice&&c.view===choice.view&&c.orbit===choice.orbit&&c.index!==choice.index&&about?.fixed?about.pose:null
  busy=true
  loading(c)
  clearFrame()
  try{
    const next=await call('course',{plan:c?.id||0})
    active=next.active
    if(active)open(active)
    else lobby()
  }catch(e){problem('无法开始试飞。'+e.message)}
  finally{busy=false}
}
function send(order){
  if(!active||!frame||busy)return
  frame.contentWindow.postMessage({type:'bay-order',seat:active.id,order},active.origin)
  frame.focus()
}
function update(m){
  if(m.failure){problem(m.failure);return}
  if(!m.online){
    text('readout','等待试飞舱重新连接…')
    return
  }
  lastSeen=Date.now()
  about=m
  if(m.span!==choice.span){problem('无法确认本次站体尺寸。');return}
  if(!ready){
    clearTimeout(expiry)
    ready=Date.now()
    const a=active
    if(remember&&m.fixed){
      frame.contentWindow.postMessage({type:'bay-order',seat:a.id,order:'retain',pose:remember},a.origin)
    }
    remember=null
    setTimeout(()=>{
      if(a!==active||!frame)return
      $('pending').hidden=true
      frame.focus()
    },['dock','sortie'].includes(choice.view)?100:1120)
  }
  text('hud',m.quiet?'显示仪表':'收起仪表')
  $('resetView').disabled=!m.home||m.docked||choice.view==='dock'||choice.view==='sortie'
  text('berth',m.docked?'引导离港':m.action==='castoff'?'离港镜头':m.action==='dock'?'进港镜头':'停靠')
  $('berth').disabled=!m.home||(m.action==='dock'&&!m.arrival)||(m.action==='castoff'&&!m.departure)
  const size=m.home?choice.site+'　'+km(m.span)+' km　':''
  const status=m.docked?'机库内':(m.meters===null?'':'距引航点 '+km(m.meters)+' km　')+Math.round(m.speed||0)+' m/s'
  text('readout',size+status)
  const phase={push:'正在加速',run:'沿灯带巡航',brake:'正在减速'}[m.departure]
  text('notice',phase?'引导离港　·　'+phase+'　·　空格中止':m.action==='dock'?'正在停靠　·　可从港侧观察进港':m.award?'临时结算　+'+m.award.toLocaleString('en-US')+' CR　+'+m.lp+' LP':
    m.wave?'首战　'+m.stage+'　'+m.wave+' / 2 波':m.docked?'点「引导离港」观察航行，或在港内点「直接离港」':m.pose?'原位对照　·　切换尺寸保留镜头角度和缩放':'独立试飞　·　切换站体会放回出发点')
}
addEventListener('message',e=>{
  if(!active||!frame||e.source!==frame.contentWindow||e.origin!==active.origin)return
  if(e.data?.type==='flight-ready')frame.contentWindow.postMessage({type:'flight-seat',key:active.pass},active.origin)
  if(e.data?.type==='bay-view'&&e.data.seat===active.id)update(e.data)
})
$('go').onclick=()=>switchTo(choice)
$('back').onclick=()=>switchTo(null)
$('restart').onclick=()=>switchTo(choice)
for(const k of ['hud','resetView','berth','mission'])$(k).onclick=()=>send(k)
$('info').onclick=()=>ask('曙光星港试飞',choice.name+'　'+modes[choice.index]+' '+km(choice.span)+' km\nPX-32 残阳快帆　全长 1,518 m\n\n拖动旋转，滚轮缩放。按 H 切换仪表。「机位复原」只调整镜头。在出发点静止时，切换尺寸可保留镜头方向与缩放。每次换场会重置临时世界。点「重飞」回到初始机位和船位。\n\n停靠时由舰船实际接近星港。「引导离港」会沿灯带行驶 3.8 km，途中可在驾驶界面按空格中止。下方距离量到引航点，游戏总览采用自己的距离口径。\n\n点「首战」选跃迁落点，清除两波巡游艇。临时角色可尝试其他行动。更换站体或退出不会改变试玩服存档。\n\n常规服在这里使用 '+km(choice.baseline)+' km 的站体。试飞版按四种用途统一替换对应型号，未模拟全星图混合分布。')
$('full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await $('arena').requestFullscreen()}
  catch{await ask('全屏','请用 Chrome 的全屏功能。')}
  frame?.focus()
}
document.addEventListener('fullscreenchange',()=>{
  $('full').title=document.fullscreenElement?'退出全屏':'全屏'
  $('full').setAttribute('aria-label',$('full').title)
})
$('done').onclick=$('exit').onclick=async()=>{
  if(ended||busy)return
  if(active&&!await ask('结束试飞','关闭后清除本次临时进度。再次双击启动器即可重开。','结束试飞'))return
  busy=true
  loading(null)
  clearFrame()
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    await call('finish')
    ended=true
    active=null
    sessionStorage.removeItem('bayTicket')
    $('bar').hidden=$('hangar').hidden=$('arena').hidden=$('pending').hidden=true
    $('boot').hidden=false
    text('boot','本次试飞已结束。可以关闭此标签页。')
  }catch{problem('无法连接试飞服务。可在启动终端按 Control + C 结束。')}
  finally{busy=false}
}
$('restore').onclick=()=>location.reload()
async function initial(){
  if(!token){text('boot','请双击「启动曙光星港试飞.command」进入本机航区。');return}
  try{
    const status=await call('session')
    catalog=status.catalog
    if(status.active)open(status.active)
    else lobby()
  }catch(e){
    text('boot','本次试飞入口已关闭或连接失败。请重新打开启动器。')
    return
  }
  setInterval(async()=>{
    if(ended||busy||heartbeat)return
    heartbeat=true
    try{
      await call('sync',{},7500)
      if(active&&ready&&Date.now()-lastSeen>35000&&!document.hidden)problem('试飞画面暂停。请恢复本次入口。')
    }catch{if(!ended&&!busy)problem('试飞舱连接已中断。如已关闭终端，请重新打开启动器。')}
    finally{heartbeat=false}
  },8000)
}
initial()

