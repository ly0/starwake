'use strict'
;(()=>{
const $=id=>document.getElementById(id)
const catalog=JSON.parse($('catalog').textContent)
$('catalog').remove()
const {images,media,hardware,skills,hulls,workshops,frames}=catalog
const {slots,pack,unpack,writeList,starter,chooseHead,idOf,off,labelOf,rackSlots,trialSeat,incompatibility,benefits,qualificationPaths,planLevels,numbers,books,spend,speedAt,glide,rangeLabel}=Bench
const zero=skills.map(()=>0), maxed=skills.map(()=>5)
const s={catalog,self:{level:1,docked:false,energy:100},brief:{career:{ranks:zero}}}
const format=(x,d=2)=>x.toLocaleString('en-US',{maximumFractionDigits:d})
const cr=x=>format(x,0)+' CR'
const roman='0 I II III IV V'.split(' ')
const duration=t=>[t>=3600?Math.floor(t/3600)+'时':'',t>=60?Math.floor(t%3600/60)+'分':'',t%60||!t?t%60+'秒':''].filter(Boolean).join(' ')
const tone=(q)=>q?'warn':'pass'
const families=['加力燃烧器','附甲板','护盾扩展','测绘阵列','采集器','惯性稳定器','反应堆','信号放大器']
const ids=hardware.map((_,i)=>i).slice(1)
const seriesOf=id=>id>=77?Math.floor((id-77)/6):-1
const source=(id)=>[21,27,32,33].includes(id)?'随舰配发':hardware[id].corp?'忠诚商店':!hardware[id].cost?'制造或挂单':'供应处'
const company=g=>workshops[g.corp-1]?.name||''
const requirement=g=>g.requires?skills[g.requires[0]].name+' '+roman[g.requires[1]]:'基础可用'
const option=(i,name)=>`<option value="${i}">${name}</option>`
const fitUI=$('fit'),pick=$('destination'),search=$('query'),filter=$('rack')
const state={plan:starter(s),family:0,item:77,exploded:false,seat:-1,course:0,profile:'path'}
const history=[]
const blobURLs=new Map()
function picture(id,exploded=false){
 const key=media[id]*2+ +exploded
 if(!blobURLs.has(key)){
   const raw=atob(images[media[id]][+exploded])
   const bytes=Uint8Array.from(raw,x=>x.charCodeAt(0))
   blobURLs.set(key,URL.createObjectURL(new Blob([bytes],{type:'image/webp'})))
 }
 return blobURLs.get(key)
}
const icon=id=>`<img loading="lazy" alt="" width="40" height="40" src="${picture(id)}">`
let noticeTimer
function note(text){
 const p=$('notice')
 p.hidden=false
 p.textContent=text
 clearTimeout(noticeTimer)
 noticeTimer=setTimeout(()=>p.hidden=true,3300)
}
function report(plan){
 const paths=qualificationPaths(s,plan).map(goals=>{
  const {jobs,lacks,total}=planLevels(s,goals)
  const ranks=zero.slice()
  for(const j of jobs)ranks[j.i]=j.rank
  const fee=lacks.reduce((value,i)=>value+books(s,i).direct,0)
  return {jobs,lacks,ranks,total,fee}
 })
 const route=paths[state.course]||paths[0]
 const ranks=state.profile==='max'?maxed:state.profile==='start'?zero:route?.ranks||zero
 return {paths,route,ranks,stat:numbers(s,plan,undefined,ranks)}
}
function mount(plan,id,idx,offline=false){
 const v={...plan,slots:plan.slots.slice()}
 v.slots[idx]=id+(offline?128:0)
 return chooseHead(v)
}
function update(plan,back=false){
 if(!unpack(s,pack(plan)))return note('请核对舰型和槽位。')
 if(!back&&pack(plan)!==pack(state.plan)){
  history.push(pack(state.plan))
  if(history.length>48)history.shift()
 }
 state.plan=plan
 state.course=0
 state.seat=-1
 render()
}
function family(i){
 state.family=i
 search.value=''
 filter.value='-1'
 state.seat=-1
 state.item=i===-1?1:77+6*i
 $('choices').scrollTop=0
 render()
}
function select(id,index=-1){
 state.item=id
 state.seat=index
 if(index!==-1){
  state.family=seriesOf(id)
  search.value=''
  filter.value='-1'
 }
 render()
 if(index!==-1)$('family').scrollIntoView({block:'start'})
}
function renderChoices(){
 const term=search.value.trim().toLowerCase()
 const n=+filter.value
 const scoped=term||n>=0?-1:state.family
 $('series').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.i===scoped)))
 const choices=ids.filter(id=>{
   const g=hardware[id]
   if(n>=0&&g.position!==n)return false
   if(scoped>=0&&seriesOf(id)!==scoped)return false
   return !term||[g.name,g.category,company(g),requirement(g),slots[g.position],source(id)].join(' ').toLowerCase().includes(term)
 })
 $('count').textContent=choices.length+' 件'
 $('sectionName').textContent=term?'查找结果':scoped<0?'装备目录':families[scoped]+' · 衍生型'
 if(choices.length&&!choices.includes(state.item)){
   state.item=choices[0]
   state.seat=-1
 }
 const parent=$('choices')
 if(parent.dataset.group!==choices.join(',')){
  parent.dataset.group=choices.join(',')
  parent.innerHTML=choices.map(i=>{
    const g=hardware[i]
    return `<button class="row" data-do="show" data-i="${i}" aria-pressed="false"><span>${icon(i)}<span>${g.name}<small>${g.corp?company(g):slots[g.position]+'　'+(g.cost?cr(g.cost):source(i))}</small></span></span><span>${g.requires?roman[g.requires[1]]:'–'}</span><span>${g.cpu}</span><span>${g.pg}</span></button>`
  }).join('')||'<div class="empty">没有匹配的型号。当前仍展示上次查看的装备。<br><button data-do="all">查看全部</button></div>'
  parent.scrollTop=0
 }
 parent.querySelectorAll('button[data-i]').forEach(b=>{
   const selected=+b.dataset.i===state.item
   b.setAttribute('aria-pressed',String(selected))
   if(selected){
    const pos=b.getBoundingClientRect(),box=parent.getBoundingClientRect()
    if(pos.top<box.top||pos.bottom>box.bottom)parent.scrollTop+=pos.top-box.top-10
   }
 })
}
function renderModel(ranks){
 const id=state.item,g=hardware[id],skill=requirement(g)
 const unit=spend(g,ranks)
 const price=g.corp?format(g.lp)+' LP + '+cr(g.cost):g.cost?cr(g.cost):source(id)
 const label=company(g)||g.category
 const phase=state.exploded?'拆解':'组装'
 $('hero').src=picture(id,state.exploded)
 $('hero').alt=g.name+' · '+phase+'视图'
 $('model').setAttribute('aria-pressed',String(state.exploded))
 $('tag').textContent=slots[g.position]+'　/　'+g.volume+' m³'
 $('explode').textContent=state.exploded?'组装视图':'拆解视图'
 $('legend').innerHTML=`<span>${String(id).padStart(3,'0')}　·　${label}</span><h2>${g.name}</h2>`
 let effects=benefits(s,id,ranks)
 if(g.energy)effects.push('电容 '+g.energy+' GJ / 次')
 if(g.calibration)effects.push('校准值 '+g.calibration)
 if(g.mount)effects.push(g.mount==='turret'?'炮台挂点 × 1':'发射器挂点 × 1')
 if(g.limit)effects.push('同系列最多 '+g.limit+' 件')
 if(!effects.length)effects.push(g.category)
 $('detail').innerHTML=`<div class="price"><b>${price}</b><span>${skill}</span></div><div class="chips">${effects.slice(0,5).map(x=>'<span>'+x+'</span>').join('')}</div>
 <div class="capacity">${g.position===3?['','小','中','大'][g.size]+'型改装件　·　实舰拆除会损毁':g.position===4?'无人机舱 15 m³　/　带宽 15 Mbit/s':'启用占用　'+format(unit.cpu)+' tf　·　'+format(unit.pg)+' MW'}</div>`
}
function switchModel(){
 state.exploded=!state.exploded
 renderModel(candidate.ranks)
}

function curves(d0,d1,pulse){
 const speed=d=>Array.from({length:61},(_,i)=>speedAt(d,i/5,pulse?6:0))
 const a=speed(d0),b=speed(d1)
 const top=Math.max(1,...a,...b,d0.cruise,d1.cruise)
 const path=x=>x.map((v,i)=>(i?'L':'M')+(i*5+5)+','+(75-v*66/top).toFixed(2)).join('')
 const peak=6*5
 return `<div class="plot">
 <svg viewBox="0 0 310 82" role="img" aria-label="12 秒起步速度对比，虚线为原方案，实线为试装">
 <defs><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#76dfea" stop-opacity=".32"/><stop offset="1" stop-color="#76dfea" stop-opacity=".02"/></linearGradient></defs>
 <path d="M5 8H305M5 31H305M5 53H305M5 75H305M5 7V76M80 7V76M155 7V76M230 7V76M305 7V76" stroke="#355365" opacity=".55"/>
 <path d="${path(b)} L305,75 H5 Z" fill="url(#sea)"/>
 <path d="${path(a)}" fill="none" stroke="#ebc287" stroke-dasharray="5,4" stroke-width="2.5"/>
 <path d="${path(b)}" fill="none" stroke="#6ee2ed" stroke-width="1.8"/>
 <circle fill="#98f5ff" cx="155" cy="${75-b[peak]*66/top}" r="3"/>
 </svg><div><span>0 s</span><b>${pulse?'增压':'巡航'} 6 s　${format(b[peak],0)} m/s</b><span>12 s</span></div></div>`
}
let candidate,current
function preview(){
 const plan=state.plan,g=hardware[state.item]
 const {indices,where}=trialSeat(s,plan,state.item,state.seat)
 const reason=incompatibility(s,plan.hull,state.item)
 state.seat=where
 pick.innerHTML=indices.map(i=>option(i,labelOf(i)+'　'+(plan.slots[i]?hardware[idOf(plan.slots[i])].name:'空'))).join('')
 pick.value=String(where)
 const row=reason?plan:mount(plan,state.item,where)
 const forecast=report(row)
 const b=forecast.stat
 const a=numbers(s,plan,undefined,forecast.ranks)
 candidate={...forecast,plan:row,where,reason}
 const mode=g.active==='boost'
 const cash=(x,y)=>format(x)+' / '+format(y)
 const lines=[
  ['CPU · tf',x=>cash(x.usedCPU,x.cpu)],['栅格 · MW',x=>cash(x.usedPG,x.pg)],
  [g.position===3?'校准值':'质量 · t',x=>g.position===3?cash(x.calibration,frames[plan.hull].calibration):format(x.drive.mass/1000)],
  ['对齐时间',x=>x.align.toFixed(1)+' s'],
  ...(mode?[['增压质量 · t',x=>format(x.drive.hotMass/1000)],['增压极速',x=>format(x.drive.peak)+' m/s']]:
    [['断推滑行',x=>rangeLabel(glide(x.drive).metres)],
    g.effect?.armor||g.series===5?['装甲',x=>format(x.hull)+' HP']:
    g.shieldExt?['护盾',x=>format(x.shield)+' HP']:
    g.active==='mine'?['采矿产量',x=>format(x.mine)+' m³']:
    g.active==='emitter'?['每秒伤害',x=>format(x.dps)]:
    g.effect?.hold||g.effect?.holdPct?['货舱',x=>format(x.hold)+' m³']:
    ['分辨率',x=>format(x.receiver.resolution)+' mm']])
 ]
 $('preview').innerHTML=reason?'<p class="incompatible warn">'+reason+'</p>':curves(a.drive,b.drive,mode)+
  lines.map(([label,read])=>`<div class="reading"><span>${label}</span><span>${read(a)}</span><b class="${read(a)===read(b)?'same':''}">${read(b)}</b></div>`).join('')
 const same=plan.slots[where]===state.item
 fitUI.disabled=!!reason||same
 fitUI.textContent=same?'已装入':plan.slots[where]?'替换此槽':'加入方案'
 $('park').disabled=!!reason||g.position>2||plan.slots[where]===(128+state.item)
 pick.disabled=!!reason
 const issue=reason||b.issues[0]?.text
 const extra=forecast.route&&state.profile==='path'?'　·　需训练 '+duration(forecast.route.total):''
 $('explain').className=tone(issue)
 $('explain').textContent=issue||'可启用'+extra
 renderModel(forecast.ranks)
}
function racks(){
 const plan=state.plan,f=frames[plan.hull],stats=current.stat
 $('shipname').textContent=hulls[plan.hull].name+'　·　'+Bench.foundation[plan.core][0]
 const fields=[['CPU',stats.usedCPU,stats.cpu,'tf'],['能量栅格',stats.usedPG,stats.pg,'MW'],['炮台挂点',stats.turrets,f.turrets,''],['发射器挂点',stats.launchers,f.launchers,''],['校准值',stats.calibration,f.calibration,'']]
 $('shipStats').innerHTML=fields.map(([key,n,max,unit])=>`<div class="gauge ${n>max?'excess':''}"><div>${key} <b>${format(n)} / ${format(max)} ${unit}</b></div><span><i style="width:${Math.min(100,100*n/Math.max(1,max))}%"></i></span></div>`).join('')
 $('racks').innerHTML=slots.map((name,r)=>{
  const indices=rackSlots(f,r)
  const flags=new Set(stats.issues.map(x=>x.i))
  const cell=i=>{
   const raw=plan.slots[i],id=idOf(raw),g=hardware[id]
   const prefix=labelOf(i)+'　'
   const label=raw?(off(raw)?'停用 · ':'')+g.name:'空'
   return `<div class="socket ${flags.has(i)?'fault':''} ${off(raw)?'parked':''}"><button data-do="seat" data-i="${i}" title="${prefix+label}"><span class="no">${i===27?'D':i%8+1}</span>${raw?icon(id):'<span class="vacant">＋</span>'}<span>${label}</span></button>
   ${raw&&i<24?`<button class="power" data-do="switch" data-i="${i}" aria-label="${prefix+(off(raw)?'启用':'停用')}" title="${off(raw)?'启用':'停用'}">⏻</button>`:''}
   ${raw?`<button class="remove" data-do="remove" data-i="${i}" aria-label="卸下${prefix+g.name}" title="卸下">×</button>`:''}</div>`
  }
  return `<div class="rackrow"><div>${name}<small>${indices.filter(i=>plan.slots[i]).length} / ${indices.length}</small></div><div>${indices.map(cell).join('')}</div></div>`
 }).join('')
 const warning=[...new Set(stats.issues.map(x=>x.text))]
 $('flags').innerHTML=warning.length?'<span class="warn">暂不能全数启用　'+warning.join('　·　')+'</span>':'<span class="pass">满足当前技能基准</span>　点空槽选装。点 ⏻ 切换启用状态，点 × 卸下。停用仍占槽位和挂点，附甲板仍计质量。'
 $('undo').disabled=!history.length
}
function training(){
 const q=current.route
 const view=current.paths.map((course,i)=>`<button data-do="course" data-i="${i}" aria-pressed="${course===q}"><b>${current.paths.length===1?'建议训练':i?'书费较低':'用时较短'}</b><span>${duration(course.total)}　·　${cr(course.fee)}</span></button>`).join('')
 const jobs=q?.jobs.map(j=>`<div class="billrow"><span>${j.name} ${roman[j.rank]}</span><small>${duration(j.duration)}</small></div>`).join('')
 const advice=!q&&numbers(s,state.plan,undefined,zero).issues.length?'即使全部 V 仍不能启用。请检查挂点、校准值、资源和同系列件数。':'起始技能即可启用这份方案。'
 $('courses').innerHTML=q?`<div class="routes">${view}</div>${jobs}<div class="smallnote">按 7 项已注入的基础技能、其余按远程书价估算。需购 ${q.lacks.length} 本。先注入才能训练，拆除队列中的技能会保留已学进度。</div>`:'<div class="advice">'+advice+'</div><p>按 K 打开技能。点击勘探方案，可以比较两条训练路线。</p>'
}
function bill(){
 const counts=new Map()
 for(const n of state.plan.slots) if(n) counts.set(idOf(n),(counts.get(idOf(n))||0)+1)
 let sum=0,qty=0,volume=0,rare=false
 const corps=new Map()
 const rows=[]
 for(const [id,n] of counts){
  const g=hardware[id]
  if([21,27,32,33].includes(id))continue
  sum+=g.cost*n
  if(g.corp)corps.set(g.corp,(corps.get(g.corp)||0)+n*g.lp)
  if(!g.cost)rare=true
  qty+=n
  volume+=n*g.volume
  rows.push(`<div class="billrow"><span>${g.name} × ${n}</span><small>${g.cost?cr(n*g.cost):source(id)}</small></div>`)
 }
 const lp=Array.from(corps,([id,n])=>'<div class="billrow"><span>'+workshops[id-1].name+'</span><b class="lp">'+format(n)+' LP</b></div>').join('')
 $('bill').innerHTML=`<div class="subtotal"><span>${qty} 件　·　包装 ${format(volume)} m³</span><b>${cr(sum)}</b></div>${lp+rows.join('')}
 <div class="smallnote">${rare?'制造品未计价。':''}按供应处和忠诚商店计算，起始配发件免费。不含船体、阵列升级、书费和其他玩家的报价。实际交割请核对市场清单。</div>`
}

function render(){
 $('ship').value=String(state.plan.hull)
 $('skills').value=state.profile
 renderChoices()
 current=report(state.plan)
 preview()
 racks()
 training()
 bill()
 $('code').value=pack(state.plan)
 $('words').value=writeList(s,state.plan,'星潮图鉴')
 $('importNote').textContent=''
}
function locate(i){
 const id=idOf(state.plan.slots[i])
 if(id)return select(id,i)
 const kind=i===27?4:Math.floor(i/8)
 filter.value=String(kind)
 search.value=''
 state.item=ids.find(k=>hardware[k].position===kind&&!incompatibility(s,state.plan.hull,k))
 state.seat=i
 render()
 $('family').scrollIntoView({block:'start'})
}
function apply(parked){
 if(candidate.reason||parked&&hardware[state.item].position>=3)return
 const idx=candidate.where
 const newPlan=parked?mount(state.plan,state.item,idx,true):candidate.plan
 const label=labelOf(idx)+'　'+hardware[state.item].name
 update(newPlan)
 note(label+(parked?'　·　停用装入':'　·　已加入方案'))
}
function preset(){
 state.item=42
 state.family=2
 state.profile='path'
 filter.value='-1'
 search.value=''
 const p=starter(s)
 p.slots[2]=30
 p.slots[9]=42
 update(p)
 $('training').scrollIntoView()
}
async function copy(name){
 const field=$(name),value=field.value
 try{
  await navigator.clipboard.writeText(value)
  note(name==='code'?'已复制方案码。进入游戏按 Alt+F。':'已复制装配清单。')
 }catch{
  field.focus()
  field.select()
  note('已选中，请按系统的复制快捷键或长按复制。')
 }
}
function load(){
 const v=unpack(s,$('from').value.trim())
 if(!v){
  $('importNote').textContent='方案码无效，请复制完整的 SW2 码。当前方案已保留。'
  return
 }
 update(v)
 $('from').value=''
 $('loadout').scrollIntoView()
 note('已载入 '+hulls[v.hull].name+' 的装配')
}
$('series').innerHTML=[...families,'全部装备'].map((f,i)=>`<button data-do="series" data-i="${i===8?-1:i}">${f}</button>`).join('')
$('ship').innerHTML=hulls.map((h,i)=>option(i,h.name)).join('')
filter.innerHTML=option(-1,'所有槽位')+slots.map((f,i)=>option(i,f)).join('')
$('ship').onchange=e=>{update(starter(s,+e.target.value));note('已载入新舰体的原装方案，点撤销可返回上一艘。')}
$('skills').onchange=e=>{state.profile=e.target.value;render()}
pick.onchange=()=>{state.seat=+pick.value;preview()}
search.oninput=filter.onchange=()=>{state.seat=-1;renderChoices();preview()}
$('model').onclick=switchModel
$('from').onkeydown=e=>{if(e.key==='Enter')load()}
$('code').onfocus=e=>e.target.select()
const popup=$('zoom')
popup.addEventListener('click',e=>{if(e.target===popup)popup.close()})
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-do]')
 if(!b||b.disabled)return
 const i=Number(b.dataset.i)
 const t=state.plan
 switch(b.dataset.do){
 case 'series':return family(i)
 case 'all':return family(-1)
 case 'show':return select(i)
 case 'explode':return switchModel()
 case 'fit':return apply(false)
 case 'park':return apply(true)
 case 'seat':return locate(i)
 case 'switch':
  if(i>=24||!t.slots[i])return
  return update(mount(t,idOf(t.slots[i]),i,!off(t.slots[i])))
 case 'remove':return update(mount(t,0,i))
 case 'course':
  state.course=i
  state.profile='path'
  render()
  $('courses').querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
  return
 case 'undo':if(history.length)update(unpack(s,history.pop()),true);return
 case 'reset':return update(starter(s,t.hull))
 case 'copy':return copy('code')
 case 'listcopy':return copy('words')
 case 'load':return load()
 case 'preset':return preset()
 case 'image':
  $('enlarged').src=b.querySelector('img').src
  $('enlarged').alt=b.querySelector('img').alt
  popup.showModal()
  return
 case 'dismiss':return popup.close()
 }
})
render()
})()
