import {tracks,orders,hint} from './instructions.js'

const $=id=>document.getElementById(id)
const secret=location.hash.slice(1)
if (/^[a-f0-9]{64}$/.test(secret)) sessionStorage.drillToken=secret
history.replaceState(null,'','/')
const token=sessionStorage.drillToken
const local=t=>t.toLocaleString('zh-CN')
const number=i=>String(i).padStart(2,'0')
const level=n=>['','Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ'][n]
function node(tag,text,cls){
  const e=document.createElement(tag)
  if(text!=null)e.textContent=text
  if(cls)e.className=cls
  return e
}
function line(text){return node('span',text)}
function showError(text){
  $('problem').querySelector('span').textContent=text
  $('problem').hidden=false
}
$('dismiss').onclick=()=>{$('problem').hidden=true}
async function api(route,args={}){
  const response=await fetch('/'+route,{method:'POST',credentials:'omit',
    cache:'no-store',headers:{'Content-Type':'application/json','X-Drill-Session':token||''},
    body:JSON.stringify(args),signal:AbortSignal.timeout(route==='course'?50000:10000)})
  const result=await response.json()
  if(!response.ok)throw Error(result.error||'演习服连接已中断。')
  return result
}
let catalog=[], current=1, family='', active=null, frame=null
let pilot=null, team={seats:[]}, order='cover', changing=false, syncing=false, errors=0, first=true, resumed=false
const chosen=()=>catalog[current-1]
function summary(){
  const {plan,ships,place,star}=chosen()
  const [name,mission,advice]=orders[plan.id]
  const art=$('image')
  art.src='/cover/'+plan.id
  art.alt=plan.name+' · 行动示意'
  $('name').textContent=plan.name
  $('track').textContent=tracks[plan.family][0]
  $('index').textContent='OP '+number(plan.id)
  $('sector').textContent=place
  $('security').textContent=star===17?'0.6':'0.2'
  $('security').classList.toggle('high',star===17)
  $('tags').replaceChildren(...['难度 '+level(plan.grade),plan.team+' 艘',plan.minutes+' 分钟', '至多 '+plan.waves+' 波'].map(line))
  $('story').textContent=plan.story
  $('post').textContent='你的职责 · '+name
  $('mission').textContent=mission
  $('action').textContent=advice
  $('count').textContent=plan.team>1?'1 + '+(plan.team-1):'单人'
  const rows=[]
  const own=ships[0]
  function vessel(ship,description,owner){
    const el=node('div',null,'seats')
    el.append(node('b',ship.name+' · '+ship.family,owner?'human':''),line(description))
    rows.push(el)
  }
  vessel(own,'你驾驶',true)
  const classes=new Set(ships.slice(1).map(s=>s.i))
  for(const c of classes){
    const v=ships.slice(1).filter(s=>s.i===c)
    vessel(v[0],'僚舰 × '+v.length,false)
  }
  $('ships').replaceChildren(...rows)
  const label=plan.family==='front'&&plan.id>18?'从第 '+(plan.id-17)+' 阶段开始，已预置前置进度。':
    plan.family==='agent'?'请在站内受理，完成后返回交付。':''
  $('extra').textContent=label+(plan.team===1?'已备好舰船、技能及装备。':'加入临时编队。你负责离港和跃迁，僚舰在接到坐标后跟进。')+
    (plan.team>12?'分为 12 艘与 4 艘两队。':'')+
    (own.i===156&&plan.team>1?'可让僚舰待命，等全部抵达再下令。':'')
  $('notice').textContent='基础报酬　'+local(plan.pay)+' CR　·　'+plan.lp+' LP'
  $('brief').scrollTop=0
  for (const b of $('roster').querySelectorAll('button')) {
    if(+b.dataset.pick===current)b.setAttribute('aria-current','true')
    else b.removeAttribute('aria-current')
  }
}
function alignRoster() {
  if ($('base').hidden) return
  const roster=$('roster'), selected=roster.querySelector('button[aria-current=true]')
  if(!selected)return
  const view=roster.getBoundingClientRect(), r=selected.getBoundingClientRect()
  if (r.left<view.left||r.right>view.right) roster.scrollLeft+=r.left-view.left-6
  if (r.top<view.top) roster.scrollTop+=r.top-view.top
  if (r.bottom>view.bottom) roster.scrollTop+=r.bottom-view.bottom
}
addEventListener('resize',()=>requestAnimationFrame(alignRoster))
function paint(){
  const raw=$('search').value.trim().toLowerCase()
  const list=catalog.filter(({plan:p,ships,place})=>(!family||family===p.family)&&
    (!raw||[p.name,place,number(p.id),p.rule,...orders[p.id],
      ...ships.flatMap(s=>[s.name,s.code,s.family])].some(k=>k.toLowerCase().includes(raw))))
  for(const btn of $('tracks').children)btn.setAttribute('aria-pressed',String(btn.dataset.track===family))
  $('total').textContent=number(list.length)+' / '+number(catalog.length)
  const roster=$('roster')
  roster.replaceChildren()
  $('embark').disabled=!list.length
  if (!list.length){
    roster.append(node('p','没有匹配的行动，换个名称或清空搜索。'))
    return
  }
  if (!list.some(x=>x.plan.id===current))current=list[0].plan.id
  for (const {plan:p} of list){
    const b=node('button')
    b.dataset.pick=p.id
    const a=node('img')
    a.src='/cover/'+p.id
    a.alt=''
    a.loading='lazy'
    const text=node('div')
    text.append(node('b',p.name),node('small',orders[p.id][0]+'　·　'+(p.team>1?(p.team-1)+' 艘僚舰':'单人')))
    b.append(a,text,node('em',number(p.id)))
    b.onclick=()=>{current=p.id;summary();alignRoster()}
    roster.append(b)
  }
  summary()
  roster.scrollTop=roster.scrollLeft=0
  requestAnimationFrame(alignRoster)
}
function showDirectory(){
  $('base').hidden=false
  $('arena').hidden=true
  document.title='舰队演习 · 星潮'
  paint()
}
function configure(){
  for(const k of ['',...Object.keys(tracks)]) {
    const key=node('button',k?tracks[k][0]:'全部行动')
    key.dataset.track=k
    key.onclick=()=>{family=k;$('search').value='';paint()}
    $('tracks').append(key)
  }
  $('search').oninput=paint
}
function emit(type) {
  if (!frame||!active)return
  frame.contentWindow.postMessage({type:'flight-'+type},active.origin)
  frame.focus()
}
function render(){
  if(!active)return
  const card=chosen(), n=card.plan.team-1, ready=pilot?.online
  const landed=team.seats.filter(c=>c.arrived).length
  const attached=team.seats.filter(c=>c.group).length
  const joined=ready && pilot.group && (n===0||attached===n)
  $('indicator').hidden=!!ready
  $('indicator').textContent=errors>=3?'演习室连接中断，请核对启动窗口':'正在接入驾驶舱…'
  $('show').disabled=!ready
  $('hint').textContent=hint(card,pilot)
  $('hint').title=$('hint').textContent
  $('rejoin').hidden=!ready||pilot.group
  $('flock').hidden=n===0
  $('modes').hidden=n===0
  $('crewops').hidden=n===0
  const missed=team.seats.filter(c=>c.status==='未赶上').length
  const caption=pilot?.ref?'僚舰抵达 '+landed:'僚舰编组 '+attached
  const formation=missed?'错过战斗 '+missed+' 艘':caption+' / '+n
  if ($('flock').textContent!==formation) $('flock').textContent=formation
  $('flock').classList.toggle('together',!missed&&n>0&&landed===n)
  $('flock').title=pilot?.settled?'有 '+landed+' 艘僚舰在结束前抵达。':pilot?.ref?
    (n===landed?'所有僚舰均已到场。':'还有 '+(n-landed)+' 艘僚舰尚未到场。可在分工页查看状态。'):'这里仅统计僚舰，不含主舰。'
  for(const el of $('modes').children){
    el.setAttribute('aria-pressed',String(el.dataset.order===order))
    el.disabled=!ready
  }
  if (first && joined) {
    first=false
    const resumeBrief=resumed && pilot.departed && pilot.action==='idle' && !pilot.here &&
      !pilot.outcome && !pilot.settled && pilot.hull!==214 && pilot.ticket!==2
    if ((!pilot.ref && !pilot.departed)||resumeBrief) emit('show')
    else emit('return')
  }
  if (!$('book').open) return
  $('hintfull').textContent=hint(card,pilot)+(n?'　'+$('flock').title:'')
  $('points').textContent='主舰贡献　'+local(pilot?.points||0)+(pilot?.pending?'　·　'+pilot.pending:'')+
    (pilot?.outcome?'　·　'+(card.plan.id===22 && pilot.cash && !pilot.remaining?'母舰覆灭，战役 LP 已领取':pilot.outcome):'')
  if (n) {
    const rows=team.seats.map(c=>{
      const row=node('div')
      if(c.status==='未赶上'||c.status==='太空舱')row.className='lagging'
      row.append(line('舰 '+number(c.seat)),line(c.role),line(c.status),line(c.points+' 贡献'))
      return row
    })
    $('wingdata').replaceChildren(...rows)
  }
}
function takeSeat(session,rejoin=false) {
  resumed=rejoin
  active=session
  current=active.plan
  first=true
  errors=0
  team={seats:[]}
  pilot=null
  order=session.order||'cover'
  const {plan,ships,place}=chosen()
  const instructions=orders[current]
  $('loc').textContent=tracks[plan.family][0]+'　·　'+place+'　/　'+ships[0].name+' '+ships[0].code
  $('case').textContent=plan.name+'　/　'+instructions[0]
  $('task').textContent=instructions[1]+instructions[2]
  $('battle').textContent=plan.name
  $('base').hidden=true
  $('arena').hidden=false
  frame=node('iframe')
  frame.src=active.origin+'/training.html'
  frame.title='驾驶舱 · '+plan.name
  frame.allow='fullscreen; autoplay'
  $('space').replaceChildren(frame)
  document.title='演习 · '+plan.name+' · 星潮'
  render()
}
async function update(){
  if (syncing || changing || !token) return
  syncing=true
  const selected=active
  try{
    const reply=await api('sync',{id:selected?.id||null,pilot,order})
    if (selected!==active) return
    errors=0
    if (selected){
      team=reply
      if (team.error) showError(team.error)
      render()
    }
  } catch(e) {
    if (changing||selected!==active) return
    errors++
    if (errors===3) {
      showError(e.message.includes('fetch')?'本机演习室已断开。请通过启动器重新进入。':e.message)
      if ($('indicator')) $('indicator').hidden=false
    }
  } finally {syncing=false}
}
function clearSeat(){
  active=null
  pilot=null
  frame?.remove()
  frame=null
  $('space').replaceChildren()
}
async function course(plan) {
  if(changing)return
  changing=true
  const old=active?.id||null
  $('problem').hidden=true
  $('confirm').close()
  $('book').close()
  $('loadTitle').textContent=plan?'正在调度舰队':'正在撤收舰队'
  $('loadNote').textContent=plan?catalog[plan-1].plan.name+' · 临时演习舱':'本场角色与报酬将一并清空'
  $('busy').showModal()
  clearSeat()
  try{
    const next=await api('course',{plan,id:old})
    if(next.active)takeSeat(next.active)
    else showDirectory()
  } catch(e) {
    showError(e.message)
    try{
      const {active:remaining}=await api('session')
      if (remaining)takeSeat(remaining,true)
      else showDirectory()
    }catch {showDirectory()}
  } finally {
    $('busy').close()
    changing=false
    update()
  }
}
addEventListener('message',e=>{
  if(!active||!frame||e.source!==frame.contentWindow||e.origin!==active.origin)return
  if(e.data?.type==='flight-ready') {
    frame.contentWindow.postMessage({type:'flight-seat',key:active.pass},active.origin)
  }
  if(e.data?.type==='flight-pilot') {
    pilot=e.data.view
    render()
  }
})
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>(document.getElementById(b.dataset.close)).close()
for(const b of $('modes').children)b.onclick=()=>{order=b.dataset.order;render();update();emit('return')}
for(const box of ['book','confirm']) $(box).onclose=()=>{if(!changing)emit('return')}
$('busy').oncancel=e=>e.preventDefault()
$('rejoin').onclick=()=>{emit('group');$('book').close()}
$('embark').onclick=()=>course(current)
$('show').onclick=()=>emit('show')
$('details').onclick=()=>{$('book').showModal();render()}
$('guide').onclick=()=>{$('book').close();emit('show')}
$('back').onclick=()=>$('confirm').showModal()
$('again').onclick=()=>course(current)
$('leave').onclick=()=>course(0)
$('off').onclick=async()=>{
  if (active||changing)return
  changing=true
  try{
    await api('finish',{id:null})
    sessionStorage.removeItem('drillToken')
    $('base').hidden=true
    $('splash').hidden=false
    $('splash').querySelector('p').textContent='演习已结束，可以关闭此标签页。'
  }catch(e){showError(e.message);changing=false}
}
async function start(){
  try {
    if (!token) throw Error('请双击「启动白鹿径舰队演习.command」，从新打开的 Chrome 标签页进入。')
    const data=await api('session')
    catalog=data.catalog
    configure()
    $('splash').hidden=true
    if (data.active)takeSeat(data.active,true)
    else showDirectory()
    setInterval(()=>{if(active)update()},640)
    setInterval(()=>{if(!active)update()},25000)
  }catch(e){
    $('splash').querySelector('p').textContent=e.message.includes('fetch')?'演习室已关闭，请重新启动。':e.message
  }
}
start()
