import { crewWarning } from './berthwatch.js'
import {tab,go,icon,esc,stars,remaining,empty} from './chartkit.js'

const roles=['火力','维修','供电','破译','采掘','运输','打捞']
const wants={guard:2,charge:3,hack:4,haul:6,mine:5,recover:5,drives:7,balance:3,inspect:1}
const publicPlan=r=>r.family!=='agent'&&r.rule!=='duel'
const regionName=star=>esc(stars[star]?.name||'未知星系')
const group=(a,b,k)=>tab('opPick',a,{plan:b.id,family:b.family},k)
const local=(c)=>c.s.rally?.star===c.s.scene.sector.id ? c.s.rally:null
const stage=(v,b)=>b.rows.find(x=>x.id===v.rallyPlan&&publicPlan(x))||b.rows.find(x=>x.family==='rescue'&&!x.need)||b.rows.find(publicPlan)
const duty=(slot)=>roles[slot-1]||'未分配'
const offered=ad=>ad?.records?.find(x=>x.aboard)
export function seekRally(s,r) {
  return s.features?.rally&&publicPlan(r)?tab('rallyOpen','寻找舰队',{plan:r.id},'or-find'):''
}

export function readRallies(c) {
  if(!c.s.features?.rally)return
  c.v.rallyAt=performance.now()
  c.send('rally',{mode:'list'})
}
export function takeRallies(c,m) {
  const v=c.v
  if (m.done!=='list'){
    v.rallyBusy=0
    const ok={apply:'已申请入队，按 F 查看审批结果',post:'招募已发布，30 分钟内有效',join:'已入队，出发前请核对星系和舰队频道',role:'分工已更新',close:'招募已撤下，队伍保留'}
    v.problem=m.message||''
    if(ok[m.done]){
      v.receipt={time:performance.now(),text:ok[m.done]}
      v.rallyDraft=false
      v.rallyChoose=false
    }
  }
  c.refresh()
}

function roleButtons(field,selected) {
  return roles.map((name,j)=>tab('rallySelect',name,{key:field,value:j+1},j+1===selected?'on':'')).join('')
}
export function actionRally(cmd,x,c) {
  const {s,v}=c
  if(cmd==='rallyOpen') {
    Object.assign(v,{opFamily:'rally',rallyPlan:x.plan||12,rallyChoose:false,rallyDraft:false,rallyNeed:0,problem:'',receipt:null})
    readRallies(c)
    return c.refresh()
  }
  if(cmd==='rallyRefresh')return readRallies(c)
  if(cmd==='rallyToggle') {
    if (x.list) v.rallyChoose=!v.rallyChoose
    else {v.rallyDraft=!v.rallyDraft;v.rallyChoose=false}
    return c.refresh()
  }
  if(cmd==='rallySelect'){
    if(x.key==='plan'){v.rallyPlan=x.value;v.rallyChoose=false;v.rallyNeed=0}
    if(x.key==='role')v.rallyRole=x.value
    if(x.key==='need')v.rallyNeed=x.value
    return c.refresh()
  }
  if(cmd!=='rallySend'||v.rallyBusy)return
  const list=local(c)
  if(!list)return readRallies(c)
  const ad=list.records.find(a=>a.id===x.ref)
  const r=v.board.rows.find(a=>a.id===(ad?.plan||x.plan))
  if(!r||x.mode!=='post'&&!ad)return readRallies(c)
  const payload={mode:x.mode,origin:list.star+1,slot:v.rallyRole||ad?.role||1,value:r.id,item:ad?.star??list.star,lane:v.rallyNeed||wants[r.rule]||1,ref:ad?.id||0}
  if (x.mode==='post' && s.muster?.code && s.muster.code===s.fleet?.code) payload.runId=s.muster.stamp
  const dispatch=()=>{
    if(v.rallyBusy)return
    v.problem=''
    v.rallyBusy=performance.now()
    c.send('rally',payload)
    c.refresh()
  }
  if(x.mode==='role'||x.mode==='close')return dispatch()
  const share='首次组队或入队需交接 10 秒。入队后队员可见彼此位置，舰队享有队友的残骸取货权限。'
  if(x.mode==='apply'){
    return c.confirm('申请加入舰队',`向 ${ad.name} 申请担任「${r.name}」的${duty(payload.slot)}，在${stars[ad.star].name}集合。批准后请在两分钟内按 F 确认入队。${share}`,dispatch,'发送申请')
  }
  if(x.mode==='join'){
    return c.confirm('加入公开舰队',`加入 ${ad.name} 的「${r.name}」队伍，担任${duty(payload.slot)}。集合处为${stars[ad.star].name}。${share}`,dispatch,'确认入队')
  }
  if(x.mode==='post'){
    const access=s.muster?.policy==='review'?'提出申请，审批后由本人确认入队':'直接入队'
    const terms=s.fleet?.code?'现有舰队保持原有席位。':'你将组建开放舰队。'
    return c.confirm('发布招募',`在${stars[list.star].name}集结，行动「${r.name}」，招募${duty(payload.lane)}。${terms}五跳内的驾驶员可看到呼号、集合星系和岗位人数并${access}。${share}`,dispatch,'发布招募')
  }
}

function card(x,s,b,v,l,now,photo){
  const r=b.rows[x.plan-1]
  if(!r)return ''
  const leg=x.jumps===0?'本星系':x.jumps>0?x.jumps+' 跳':'五跳以外'
  const meter=x.roles.map((n,i)=>n?`<span>${roles[i]} <b>${n}</b></span>`:'').join('')
  const info=x.star===b.star?group('查看行动',r,''):go('map','规划航线',{tab:'planner',item:x.star})
  const ready=x.until>now
  const capacity=x.limit||l.limit
  const reason=v.rallyBusy?'处理中':!ready?'已过期':s.fleet?.code?'已有舰队':x.count>=capacity?'已满':l.barred||crewWarning(s)
  const button=(mode,title,style='',why='')=>tab('rallySend',title,{mode,ref:x.id},style,why||v.rallyBusy&&'处理中')
  const controls=x.aboard?go('fleet','舰队窗口')+(x.mine?button('close','撤下招募','or-down'):''):
    x.applied && !s.fleet?.code ? go('fleet','查看邀请与申请',{tab:'muster'},'op-primary'):
    button(x.review?'apply':'join',reason||'以'+duty(v.rallyRole||1)+(x.review?'申请':'加入'),'op-primary',reason)
  return `<article class="or-card ${x.aboard?'aboard':''}" data-key="rally-${x.id}">
   <div class="or-art"><img alt="" src="${photo(r.id)}"><span>${x.count} / ${capacity} 人</span></div>
   <div class="or-call"><small>${x.mine?'我发布的':x.aboard?'当前舰队':'招募'+duty(x.need)}　·　${regionName(x.star)}　${leg}</small><h3>${esc(r.name)}</h3>
    <p>${esc(x.name)}　·　${x.review?'需审批　·　':''}剩余 ${remaining(x.until-now)}</p><div class="or-meter">${meter}${x.role?'　我负责'+duty(x.role):''}</div></div>
   <div class="or-act">${controls}${info}</div>
  </article>`
}

export function rallyDesk(s,b,v,now,photo){
  const l=s.rally
  if(!l||l.star!==b.star)return `<div class="op-wide">${empty(l?.star===-1?'请先返回常规星系':'正在接收招募','fleet')}${tab('rallyRefresh','刷新')}</div>`
  const my=offered(l)
  const role=v.rallyRole||my?.role||1
  const r=stage(v,b)
  const groupBlocked=s.features?.muster && s.fleet?.code
    ? s.muster?.code!==s.fleet.code||s.muster.chiefId!==s.id||s.muster.policy==='invite'
    : s.fleet?.members?.length>1
  const picker=v.rallyChoose?`<div class="or-picker">${b.rows.filter(publicPlan).map(x=>tab('rallySelect',esc(x.name),{key:'plan',value:x.id},r.id===x.id?'on':x.need?'unavailable':'')).join('')}</div>`:''
  const disabled=l.barred||r.need||(!s.fleet?.code&&crewWarning(s))||v.rallyBusy&&'处理中'
  const draft=!my&&v.rallyDraft&&!groupBlocked?`<section class="or-draft">
   <div class="or-flex"><small>招募行动</small>${tab('rallyToggle',esc(r.name)+'　▾',{list:true},'or-plan')}
     <span>${regionName(b.star)}　·　${r.team>1?'推荐 '+r.team+' 人':'可单人'}</span></div>
   ${picker}
   <div class="or-flex"><small>需要岗位</small>${roleButtons('need',v.rallyNeed||wants[r.rule]||1)}</div>
   <div class="or-flex or-post"><p>${esc(disabled||(s.muster?.policy==='review'?'接受入队申请':'开放入队')+' 30 分钟。撤下招募不会解散队伍。')}</p>
    ${tab('rallySend','确认发布',{mode:'post',plan:r.id},'op-primary',disabled)}</div></section>`:''
  const change=my&&role!==my.role?tab('rallySend','更新岗位',{mode:'role',ref:my.id},'op-primary',v.rallyBusy?'处理中':''):''
  const recruit=my?'':groupBlocked?go('fleet','管理舰队'):tab('rallyToggle',v.rallyDraft?'收起招募表':'发布招募',{},v.rallyDraft?'':'op-primary')
  return `<section class="op-wide or-lobby">
    <div class="op-wide-title"><h2>舰队招募</h2><span>可达五跳内　${l.records.length}</span>${tab('rallyRefresh',icon('scan',15)+' 刷新') }${recruit}</div>
    <div class="or-flex or-intro"><small>我的岗位</small>${roleButtons('role',role)}${change}</div>
    ${draft}
    <div class="or-cards">${l.records.map(x=>card(x,s,b,v,l,now,photo)).join('')||(!draft?empty(groupBlocked?'当前舰队未公开招募':'五跳内暂无公开招募','fleet',groupBlocked?'开放或审批制舰队的队长可以发布招募。':'可以先选岗位，再发布一条招募。'):'' )}</div>
    <p class="op-rules">每队最多 ${l.limit} 人，具体名额由队长设置。较大的行动允许多队共同参加。岗位用于协商分工，结算看作战、后勤或作业贡献。入队后请在舰队频道约定出发时间。临时编队在下线后自动退出。</p>
  </section>`
}
