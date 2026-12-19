import { credit, empty, esc, go, icon, modify, remaining, stars, tab } from './chartkit.js'

const access = id => stars[id].security >= .5 ? 'high' : stars[id].security > 0 ? 'low' : 'outer'
const rating = id => `<span class="op-reg-class ${access(id)}">${stars[id].security.toFixed(1)}</span>`
const keyOf = r => r.star+'/'+r.plan
const localName = id => esc(stars[id].name)
const filters = [
  ['opExtent',5,[[1,'1 跳'],[3,'3 跳'],[5,'5 跳']]],
  ['opBands','all',[['all','全域'],['high','高安'],['low','低安'],['outer','零安']]],
  ['opFocus','all',[['all','全部'],['live','进行中'],['fleet','舰队'],['premium','加酬']]],
]
function label(x) {
  if(x.personal) return '我的行动'
  if(x.fleet) return '队友行动'
  if(x.live) return x.started?'正在交战':'舰队集结'
  return '限时加酬'
}
function link(b,x){
  if(!x.jumps) return `<div class="op-here">${icon('flag',15)}位于本星系，可从详情跃迁</div>`
  if(x.restricted) return `<div class="op-no-route">当前舰型在五跳内没有可用路线。作战及工业旗舰不能进入高安星系。</div>`
  const path=[b.star,...x.route]
  const low=x.route.filter(n=>access(n)!=='high').length
  return `<div class="op-steps"><small>星门航线 <b>${x.jumps} 跳</b><span>${low?'途经 '+low+' 个低安或零安星系':'后续全程高安'}</span></small>
    <ol>${path.map((n,i)=>`<li><i class="${access(n)}"></i>${rating(n)}${localName(n)}<em>${i===0?'出发':i===x.jumps?'目的地':i}</em></li>`).join('')}</ol></div>`
}
function showTrace(b,x,v,clock,photo){
  const a=b.rows[x.plan-1]
  const live=x.live
  const role=a.family==='agent'&&!x.personal
  const text=role?'护航队员按贡献资格均分三分之一基础奖励。':a.family==='agent'?'委托人在受理星系的港内交付。':a.family==='front'?'战役胜利后结算暂存忠诚点。':'实际到账与有效参战人数有关。'
  const nav=x.jumps===0?
    tab('opPick','打开行动详情',{family:a.family,plan:a.id},'op-primary'):
    go('map',x.restricted?'查看星图':'规划至 '+localName(x.star),{tab:'planner',item:x.star},x.restricted?'':'op-primary')
  return `<article class="op-report" data-key="region-${keyOf(x)}">
    <div class="op-report-cover">
      <img alt="" src="${photo(x.plan)}">
      ${modify('‹ 返回战况',{opReport:false},'op-report-return')}
      <small>${rating(x.star)} ${localName(x.star)}　·　${label(x)}</small>
      <h2>${esc(a.name)}</h2>
    </div>
    <div class="op-report-in">
      <div class="op-reg-timer"><span>${!live?'加酬受理剩余':x.started?'行动时限':'集结剩余'}　<b>${remaining(x.until-clock)}</b></span>
      <span>${x.started?'第 '+(x.wave||0)+' / '+a.waves+' 波　敌舰 '+(x.units||0):'推荐 '+a.team+' 人'}</span></div>
      <p>${esc(a.objective)}</p>
      ${link(b,x)}
      <div class="op-report-pay"><span>${role?'护航奖池':'行动报酬'}　<b>${credit(role?Math.floor(a.pay/3):a.pay+(x.premium||0))}</b></span><span>${x.premium?'含加酬 '+credit(x.premium):Math.floor(role?a.lp/3:a.lp)+' LP'}</span></div>
      <small>${text}${x.jumps?'航线按最少跳数预览，实际规划还取决于避让设置。抵达后打开「作战行动」核对现场。':''}</small>
    </div><footer>${go('fleet','舰队')}${nav}</footer>
  </article>`
}
export function region(s,b,v,clock,photo){
  const page=b.nearby
  if(!page) return `<section class="op-wide">${empty('正在接收附近星系的通报','scan')}</section>`
  if(!page.systems) return `<section class="op-wide">${empty('此处无法接收星门网络的战况','map','返回普通星系后重试')}</section>`
  const reset={opReport:false,opTrace:''}
  const filterbar=filters.map(([name,initial,items])=>`<div>${items.map(([k,t])=>
    modify(t,{...reset,[name]:k},(v[name]??initial)===k?'chosen':'')).join('')}</div>`).join('')
  const rows=page.calls.filter(x=>x.until>clock&&x.jumps<=(v.opExtent||5)&&(!v.opBands||v.opBands==='all'||access(x.star)===v.opBands)&&(!v.opFocus||v.opFocus==='all'||x[v.opFocus]))
  const focused=rows.find(x=>keyOf(x)===v.opTrace)
  const current=focused||rows[0]
  const lost=!!v.opTrace&&!focused
  function row(x){
    const a=b.rows[x.plan-1]
    const range=x.restricted?'航线受限':x.jumps?x.jumps+' 跳':'本星系'
    return modify(`<span class="op-reg-range ${x.restricted?'off':''}">${range}</span>
      <span><strong>${esc(a.name.split(' · ').at(-1))}</strong><small>${rating(x.star)} ${localName(x.star)}</small></span>
      <span class="op-reg-right"><b>${label(x)}</b><small>${x.premium&&!x.live?'+'+credit(x.premium):remaining(x.until-clock)}</small></span>`,
      {opTrace:keyOf(x),opReport:true},'op-reg-row '+(x===current?'on ':'')+(x.fleet||x.personal?'fleet':x.live?'live':'premium'))
  }
  const restore=modify('重置筛选',{...reset,opBands:'all',opExtent:5,opFocus:'all'})
  return `<section class="op-wide op-near ${v.opReport&&focused?'show-report':''}">
    <div class="op-reg-title"><h2>附近战况</h2><span>${localName(b.star)}　/　五跳内 ${page.systems} 个星系</span>
    <small>${page.match>page.calls.length?'优先显示前 '+page.calls.length+' 条 · ':''}筛选后 ${rows.length} 条</small></div>
    <div class="op-filter" aria-label="战况筛选">${filterbar}</div>
    ${lost?'<div class="op-reg-expired">先前的信号已经结束或失去访问资格，请重选。</div>':''}
    ${current?`<div class="op-reg-body">
      <div class="op-reg-list" data-key="calls-${v.opExtent}-${v.opBands}-${v.opFocus}">${rows.map(row).join('')}</div>
      ${lost?`<div class="op-missing">${empty('选择另一项行动','map')}</div>`:showTrace(b,current,v,clock,photo)}
    </div>`:`<div class="op-missing">${empty('暂时没有符合条件的行动','scan','已有行动与每小时更新的加酬信号会显示在此。')}${restore}${tab('opTab','查看本地清剿',{family:'alert'},'op-primary')}</div>`}
  </section>`
}

