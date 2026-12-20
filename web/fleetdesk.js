import { coolingBerth, portWarning } from './berthwatch.js'
import { esc, num, option, field, qty, number, cubic, title, note, pads, tab, go, jump, quote, item, names, pair, empty, stars, when } from './chartkit.js'
import { shipImg } from './ui.js'
import { plate } from './batchcard.js'
import { vehicleSpec, pilotingPod } from './capspec.js'
import { labelOf, fitted, unpack } from './fitdata.js'
import { at, bridge, clockText, fleetData, reach, scope, span, usefulCargo } from './shipdevices.js'
import { routeControl, supplies } from './systemcontrol.js'

const openRoster=()=>go('fleet','查看舰队',{tab:'roster'},'small')
const status=why=>why?note(esc(why),'ct-gold'):''
export const pane=(name,hint,body,k='')=>`<section class="ss-room ${k}">${title(name,hint)}${body}</section>`
export const fleetEmpty=()=>empty('正在接收服务信息','scan','需要连接当前航区')
const liveDevices=(s,b,filter)=>(b.pages.instruments?.slots||[]).flatMap((id,i)=>{
  const a=item(s,Math.abs(id))
  if(!id||!a||!filter(a))return []
  const r=at(s,i)
  return [tab('socket',plate(a)+`<span><b>${esc(a.name)}</b><small>${labelOf(i)} · ${id<0?'离线':r?.cold?'冷却中':r?.left?'运行中 · '+clockText(r.left):'待命'}</small></span>`,{cmd:'socket',i,product:a.id},'ss-entry')]
})
export function services(s,b,filter){
  const units=liveDevices(s,b,filter)
  if(units.length)return units.join('')
  const a=s.products.articles.find(x=>x.stats?.rack&&x.flight?.ships.includes(s.self.class||0)&&filter(x))
  return a?tab('equip','装配 '+esc(a.name),{id:a.id},'small'):'<small>当前舰型不具备该设备的安装条件。</small>'
}
export function provider(s,o){
  const h=vehicleSpec(s.catalog,o.hull)
  return `<div class="ss-host">${shipImg(o.hull)}<div><b>${esc(o.name)}</b><small>${esc(h?.name||'')} · ${o.near===false?esc(stars[o.system]?.name||'其他星系'):reach(o.range)}</small></div>
    ${o.near===false?'':tab('focus','选中',{id:o.pilot},'small')}</div>`
}
const escort=(s,o)=>{
  const isPortal=!!o.unit
  const until=o.permitted>s.now()
  const block=o.reason||''
  const ride=isPortal?pair('目的地',esc(o.destination||'—'))+pair('通道剩余',num(o.seconds)+' s')+
    (o.cost?pair('开桥方消耗',names(s,o.fuel)+' × '+num(o.cost)):'')+
    tab('ride','通过跳桥',{o},'primary',block):
    pair('集群容量',num(o.limit))+(until?pair('同行许可',when(s,o.permitted,'已失效'))+tab('cancelRide','撤销同行许可'):
      tab('accept','同意同行 60 秒',{o},'primary',block))
  return `<div class="ss-offer">${provider(s,o)}${ride}${status(block)}</div>`
}
export function team(s,v,b){
  const d=fleetData(s)
  if(!d)return fleetEmpty()
  const group=(d.options||[]).filter(o=>!o.unit||bridge(item(s,o.unit)))
  const route=routeControl(v,d),link=route.link
  const quote=(d.conduits||[]).find(c=>c.route===link?.id)
  const offer=quote?pair('已接受',num(quote.ready)+' / '+num(quote.limit))+
    (d.active?.length?'<p>'+d.active.map(esc).join('、')+'</p>':'')+
    pair('燃料',names(s,quote.fuel)+' × '+num(quote.cost))+
    pair('电容',num(d.destinations.charge)+'%')+
    pair('引导舰冷却',num(link.delay)+' s')+
    pair('跳跃疲劳',num(link.wear)+' s')+
    pads(tab('lead','携舰队跳跃',{o:quote,people:d.active||[]},'primary',quote.reason||''))+
    status(quote.reason===route.blocked?'':quote.reason):''
  const head=pane('集群跳跃',d.destinations.span?d.destinations.span.toFixed(2)+' ly':'随行舰',`
    <p>引导舰和同意同行的成员一起抵达信标。成员需留在 10 km 内，许可在 60 秒后失效。</p>
    ${d.conduits?.length?route.html+offer:'<small>需有可引导集群的舰船和可访问的信标。</small>'}
    ${pads(openRoster(),jump('stead','引擎与信标',{yardTab:'jumps',product:d.fuel||7112},'small'),tab('cancelRide','撤销同行',{},'small'))}`)
  const pump=d.fuel?supplies(s,v,b,item(s,d.fuel),quote?.cost||1,'pump'):''
  const bay=pane('开启跳桥','本舰留在原地',`<p>先选择目的信标，再启动通道。舰队成员靠近至 2.5 km 内后自行通过，通行燃料由开桥方支付。</p>${services(s,b,bridge)}${pump}`)
  const incoming=pane('附近的引导舰',group.length+' 项',group.map(o=>escort(s,o)).join('')||empty(s.fleet?.code?'暂无可用通道':'请先加入舰队','fleet','只显示当前航区的同舰队引导舰与开放的跳桥。')+pads(openRoster()))
  return `<div class="ss-rooms" data-key="nearby-fleet"><div>${head}</div><div>${bay}</div><div>${incoming}</div></div>`
}
const rules=[[1,'现场装配','仅使用访客自带的设备'],[4,'舰队机库','可直接存入和取走物资'],[16,'维护舱登舰','太空舱可直接取走整舰']]
function permissions(s,v,d){
  const auth=d.permissions||0,mask=d.access||0
  const available=rules.filter(([bit])=>bit&mask)
  if(!mask)return '<small>本舰没有可对外开放的机库。</small>'
  const table=available.map(([bit,label,desc])=>{
    const toggle=(flag,name)=>tab('permit',name+' · '+(flag&auth?'开':'关'),{flag,key:d.token||0,auth},'small'+(flag&auth?' selected':''),s.self.docked?'请先离港':'')
    return `<div class="ss-grant"><b>${label}</b>${pads(toggle(bit,'舰队'),toggle(bit*2,'军团'))}<small>${desc}</small></div>`
  }).join('')
  return table+note('停靠、离开航区或断线后自动关闭。请仅授权可信成员。','ct-gold')+pads(tab('permit','全部关闭',{flag:0,key:d.token||0,auth},'small',auth?'':'未开放'),jump('holds','管理本舰机库',{},'small'))
}
function visitor(s,v,b,o){
  const far=o.range>2500,pod=pilotingPod(s)
  const addr={target:o.pilot,runId:o.key}
  let html=provider(s,o)
  if(far)return html+status('请靠近至 2.5 km 内')
  if(o.permissions&3&&!pod)html+=pair('现场装配',o.workshop?'受限':'可用')+status(o.workshop)+tab('pan','更换舰载设备',{to:'rack'},'small',o.workshop||'')
  if(o.permissions&12&&!pod){
    const stock=o.stock||{}
    const goods=Array.from(new Set([...Object.keys(stock).map(Number),...usefulCargo(s,b)]))
    html+=title('共享物资','可用 '+cubic(o.free||0))
    if(goods.length){
      const key='goods'+o.pilot
      const id=goods.includes(+field(v,key))?+field(v,key):goods[0]
      const count=number(v,'move'+o.pilot)
      const data={...addr,charge:id,pulse:count}
      const own=b.cargo?.[id]||0,n=stock[id]||0
      html+=option(v,key,goods.map(k=>[k,item(s,k)?.name||'#'+k]),id,'物资')+
        pair('舰队机库 / 个人货舱',num(n)+' / '+num(own))+
        pads(qty(v,'move'+o.pilot),tab('exchange','取走',{...data,mode:'take'},'small',n<count?'机库库存不足':''),tab('exchange','存入',{...data,mode:'store'},'small',own<count?'货舱库存不足':''))
    }else html+='<small>暂无可移交的物资。</small>'
  }
  if(o.permissions&48){
    html+=title('维护舱',num(o.frames?.length||0)+' 艘')
    for(const x of o.frames||[]){
      const id=x.hull||0
      html+=`<div class="ss-host">${shipImg(id)}<div><b>${esc(vehicleSpec(s.catalog,id).name)}</b><small>${num(x.modules)} 件装备 · ${num(x.craft)} 架机</small></div>${tab('board','登舰',{...addr,mode:'board',ref:x.serial,charge:id},'small primary',pod?'':'请驾驶太空舱')}</div>`
    }
    if(!pod&&o.frames?.length)html+=note('仅可驾驶太空舱登舰。')
  }
  return '<div class="ss-offer">'+html+'</div>'
}


function cloneGuest(s,o){
  const transfer=!!o.ready
  const profile=s.brief?.career, now=s.now()
  const cooldown=profile?.institute?.cooldown||0
  const law=Math.max(s.self.law?.criminal||0,s.self.law?.weapons||0,profile?.traceUntil||0)
  const blocked=transfer&&(!s.self.docked||s.self.citadel||!pilotingPod(s))?'请在普通空间站安全离舰，切换到太空舱':
    !transfer&&(!o.near||s.self.docked||o.range>5000)?'请离港并接近至 5 km 内':
    transfer&&coolingBerth(s)?portWarning(s):
    profile?.transferUntil>now?'换乘冷却剩余 '+when(s,profile.transferUntil):
    law>now?'交战或追缉计时剩余 '+when(s,law):
    transfer&&cooldown>now?'转存冷却剩余 '+when(s,cooldown):''
  const cmd={mode:transfer?'transfer':'install',target:o.pilot,slot:o.slot||0,runId:o.key,pulse:o.ready||0}
  return `<div class="ss-offer">${provider(s,o)}${pair('已用舱位',num(o.limit||0)+' / '+num(o.capacity))}
    ${pair('本轮剩余',num(o.seconds)+' s')}${tab('clone',transfer?'转存至母舰':'登记空白克隆',{name:o.name,data:cmd},'primary',blocked)}${status(blocked)}</div>`
}
function mobileFit(s,v,b){
  if(pilotingPod(s))return ''
  const ticket=s.self.citadel||0
  const blocked=b.service?.blocked||''
  if(!ticket&&!b.service)return b.docked?go('ship','常规装配',{tab:'outfit'},'small'):'<small>请靠近维护舰或补给坞至 2.5 km 内。</small>'
  const home=unpack(s,fitted(s))
  const plans=(s.brief.career.designs||[]).filter(row=>{
    const q=unpack(s,row.code)
    return home&&q&&q.hull===home.hull&&q.core===home.core&&row.code!==fitted(s)
  })
  const list=plans.map(q=>quote(esc(q.name),'fieldFit',{aim:q.code,ticket},0,'small',blocked))
  return `${pair('整备点',esc(b.service?.title||'停靠设施'))}${status(blocked)}
    <p>只可使用随舰装备。仅列出与本舰和核心匹配的其他方案。</p>
    ${pads(...list,go('ship','模拟与保存方案',{tab:'outfit'},'small'))}`
}
export function bay(s,v,b){
  const d=fleetData(s)
  if(!d)return fleetEmpty()
  const units=(d.options||[]).filter(o=>item(s,o.unit)?.role==='cloneLine')
  const clone=span(s)[11]||0
  const active=s.self.systems?.runs?.find(r=>!r.cold&&r.left&&item(s,r.id)?.role==='cloneLine')
  const slots=(d.seats||[]).map(id=>{
    const name=s.entities.find(e=>e.id===id)?.name||id
    return `<div class="ss-oil"><b>${esc(name)}</b>${tab('clone','撤销席位',{name,data:{mode:'release',target:id,runId:active?.key||0}},'small',active?'':'请先启用移动克隆舱')}</div>`
  }).join('')
  const host=pane('本舰访问权限',d.permissions?'已开放':'已关闭',permissions(s,v,d))
  const work=pane('现场常规装配','个人装备',mobileFit(s,v,b))
  const nearest=pane('附近的维护舰',num(d.bays?.length||0)+' 艘',(d.bays||[]).map(o=>visitor(s,v,b,o)).join('')||
    empty('未发现授权的维护舰','tune','同一航区的舰队或军团成员需主动开放权限，在 10 km 内可见。')+pads(openRoster()))
  const clones=pane('移动克隆舱',clone?num(d.seats?.length||0)+' / '+num(clone):'访客',`
    ${clone?services(s,b,a=>a.role==='cloneLine')+slots:''}
    <p>同舰队成员可在 5 km 内登记空白克隆。转存从普通空间站发起，母舰要保持在线并开启克隆舱。</p>
    ${units.map(o=>cloneGuest(s,o)).join('')||'<small>暂无队友提供移动克隆服务。</small>'}
    ${pads(jump('clinic','克隆中心',{clinicTab:'body'},'small'),go('ship','换乘舰船',{tab:'fleet'},'small'))}`)
  return `<div class="ss-rooms" data-key="maintenance"><div>${host}${work}</div><div>${nearest}</div><div>${clones}</div></div>`
}
export function fleetAction(op,x,c){
  const {s,v,toast,send,confirm}=c
  const d=fleetData(s)
  if(!d)return toast('正在读取舰队信息',false)
  const here=scope(s)
  const cast=(action,data,headline='',message='',label='确认')=>{
    const apply=()=>{
      if(Object.keys(here).some(k=>scope(s)[k]!==here[k]))return toast('航区或舰体已经改变',false)
      if(send(action,{...here,...data})){
        v.lastSystems=0
        // Capsules default to the bay without setting a tab. Keep it
        // selected across boarding, even when the new hull arrives first.
        if(action==='bayUse'&&data.mode==='board')v.sysTab='bay'
        if(action==='bayUse'||action==='systemClone')v.requested=0
      }
    }
    if(!headline)return apply()
    confirm(headline,message,apply,label)
  }
  const o=x.o
  if(op==='ride')return cast('bridgeRide',{target:o.pilot,slot:o.slot||0,runId:o.key,trade:o.route,price:o.cost},
    '通过跳桥前往 '+o.destination,o.name+' 将承担通行消耗 '+item(s,o.fuel).name+' × '+num(o.cost)+'。抵达后将计入跳跃疲劳和冷却。','通过跳桥')
  if(op==='lead')return cast('commandJump',{mode:'lead',trade:o.route,ref:o.ref,pulse:o.ready,price:o.cost},
    '集群跳跃至 '+o.destination,'与 '+x.people.join('、')+' 同行，消耗 '+item(s,o.fuel).name+' × '+num(o.cost)+'。名单或费用变动会取消本次跳跃。','携舰队跳跃')
  if(op==='accept')return cast('commandJump',{mode:'accept',target:o.pilot},'同意随 '+o.name+' 跳跃','未来 60 秒内，目的信标由对方决定。只要在 10 km 内，对方就可以带你前往其他星系，可能进入危险航区。','允许同行')
  if(op==='cancelRide')return cast('commandJump',{mode:'cancel'})
  if(op==='permit'){
    const next=x.flag?x.auth^x.flag:0
    const args={runId:x.key,pulse:next}
    if(!(next&~x.auth))return cast('bayOpen',args)
    const [,service,explain]=rules.find(([bit])=>x.flag&(bit*3))
    const who=x.flag&21?'舰队':'军团'
    return cast('bayOpen',args,'向'+who+'开放'+service,who+'成员在 2.5 km 内'+explain+'。'+(x.flag>=4?'交出的资产不再属于你，无法撤回。':'')+'离开航区、停靠或断线时权限自动关闭。','开放权限')
  }
  if(op==='board')return cast('bayUse',x,'确认登舰','从维护舱接收 '+vehicleSpec(s.catalog,x.charge).name+' 及随舰装备，切换为这艘舰船。','登舰')
  if(op==='exchange'){
    const take=x.mode==='take'
    return cast('bayUse',x,take?'取走舰队机库物资':'向维护舰移交物资',item(s,x.charge).name+' × '+num(x.pulse)+(take?' 将存入你的随舰货舱。':' 将存入对方机库，其他获准的成员均可取走。'),take?'取走':'移交')
  }
  if(op==='clone'){
    const [t,m]={
      install:['登记移动克隆','将在母舰上占用一个席位和一个个人克隆名额。母舰损失或席位撤销后无法转存。'],
      transfer:['转存至母舰','当前躯体与植入体留在本站。将驾驶空白太空舱出现在母舰附近，并开始转存冷却。'],
      release:['撤销移动克隆席位','对方将无法再转存至本舰。'],
    }[x.data.mode]
    return cast('systemClone',x.data,t,x.name+' · '+m,t)
  }
}
