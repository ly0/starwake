import { dots, esc, num, title, pair, cubic } from './chartkit.js'
import { battery, missile, crystal, ordnance, chargeDamage, damageTypes, stockTypes, chamberTypes, volley } from './gunstock.js'

const length = metres => metres >= 1000 ? dots(metres/1000, 2)+' km' : dots(metres,1)+' m'
const pc = ratio => dots(ratio*100,1)+'%'
const factor = n => '×'+dots(n,3)
const velocity = n => dots(n,1)+' m/s'

function channels(damage) {
  const total = volley(damage)
  const bands = damage.map((v,i) => v ? `<i class="sw-ch${i}" style="flex:${v}"></i>` : '').join('')
  const read = damage.map((v,i) => `<span class="sw-ch${i}"><small>${damageTypes[i]}</small><b>${v?dots(v,1):'—'}</b></span>`).join('')
  return `<div class="sw-yield" data-volley="${dots(total,1)}">
    <div class="sw-channels" aria-hidden="true">${bands}</div><div class="sw-powers">${read}</div></div>`
}

export function roundDescription(a){
  const f = a.flight.flags
  if(f.maxVelocity) return length(f.maxVelocity*f.explosionDelay*.001)+' · '+length(f.aoeCloudSize)+' 爆炸半径'
  return '射程 '+factor(f.weaponRangeMultiplier||1)+' · 跟踪 '+factor(f.trackingSpeedMultiplier||1)
}

export function weaponSheet(a){
  if(!battery(a)&&!ordnance(a))return ''
  const f=a.flight.flags, rows=[], extra=[]
  if(ordnance(a)){
    const dmg=chargeDamage(a)
    rows.push([stockTypes[a.role],'基础伤害 '+num(volley(dmg))+' HP'])
    extra.push(channels(dmg))
    if(f.maxVelocity){
      rows.push(['最大航速',velocity(f.maxVelocity)],['飞行时间',dots(f.explosionDelay/1000,2)+' s'],
        ['爆炸半径',length(f.aoeCloudSize)],['爆炸速度',velocity(f.aoeVelocity)],
        ['伤害折减指数',dots(f.aoeDamageReductionFactor,4)])
    }else{
      rows.push(['最佳射程',factor(f.weaponRangeMultiplier||1)],['跟踪速度',factor(f.trackingSpeedMultiplier||1)])
      if(f.fallofMultiplier)rows.push(['失准距离',factor(f.fallofMultiplier)])
      if(f.capNeedBonus)rows.push(['电容消耗',(f.capNeedBonus>0?'+':'')+dots(f.capNeedBonus)+'%'])
      if(crystal(a)){
        if(f.crystalsGetDamaged){
          rows.push(['每次磨损概率',pc(f.crystalVolatilityChance)],['单次损耗',dots(100*f.crystalVolatilityDamage/(f.hp||1),3)+'%'])
        }else rows.push(['使用寿命','无磨损'])
      }
    }
  }else{
    rows.push([chamberTypes[a.role],cubic(a.stats.magazine)+' 弹仓'])
    if(f.reloadTime)rows.push(['基础装填时间',dots(f.reloadTime/1000,2)+' s'])
    if(f.damageMultiplier)rows.push(['基础伤害倍率',factor(f.damageMultiplier)])
    if(f.falloff)rows.push(['基础失准距离',length(f.falloff)])
    if(f.trackingSpeed)rows.push(['基础跟踪速度',dots(f.trackingSpeed,4)])
    if(f.damageMultiplierBonusPerCycle)rows.push(['每轮递增',pc(f.damageMultiplierBonusPerCycle)],['增幅上限',pc(f.damageMultiplierBonusMax)])
  }
  const heading=rows.shift()
  return `<section class="sw-guncard">${title(...heading)}${extra.join('')}${rows.map(v=>pair(...v)).join('')}</section>`
}

// The range plot shows only the distance term. Actual chance and expected
// damage below it are from the server's current lock and relative motion.
function rangeGraph(g, launcher, estimate) {
  const fall=g.falloff||0
  const useful=Math.max(1,g.reach+fall*2)
  const width=Math.max(useful*1.17,(estimate?.range||0)*1.08)
  const scale=x=>+(100*x/width).toFixed(3)
  const x0=scale(g.reach),x1=scale(g.reach+fall)
  const curve=launcher||!fall?`H${x0}V36H100`:
    'H'+x0+Array.from({length:48},(_,i)=>{
      const x=x0+(100-x0)*(i+1)/48
      const r=(x-x0)/(x1-x0)
      return 'L'+x.toFixed(3)+' '+(36-29*Math.pow(.5,r*r)).toFixed(3)
    }).join('')
  const mark=estimate?scale(estimate.range):0
  const name=launcher?'理论射程':'最佳射程'
  const msg=name+' '+length(g.reach)+(fall?'，失准 '+length(fall):'')+(estimate?'，目标 '+length(estimate.range):'')
  return `<div class="sw-envelope">
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="${esc(msg)}">
      <path class="sw-grad" d="M0 7H100M0 21.5H100M0 36H100M25 2V36M50 2V36M75 2V36"/>
      <path class="sw-fill" d="M0 36V7${curve}V36Z"/>
      <path class="sw-curve" d="M0 7${curve}"/>
      <path class="sw-tick" d="M${x0} 7V38${fall?'M'+x1+' 21.5V38':''}"/>
      ${estimate?`<path class="sw-crosshair" d="M${mark} 2V38M${mark-1.4} 1h2.8L${mark} 5Z"/>`:''}
    </svg>
    <div><small>0</small><span>${launcher?'静止目标':'仅距离衰减'}</span><small>${length(width)}</small></div>
    ${pair(name,length(g.reach))}${fall?pair('失准距离',length(fall)):''}</div>`
}

export function shotPlot(a,g,aim){
  if(!g?.id||!g.units)return ''
  const t=aim&&g.target, launcher=missile(a), total=volley(g.volley)
  const ord=launcher?'预计伤害应用':'预计命中率'
  const live=t?`<div class="sw-focus${!t.chance?' sw-miss':''}">
    <small>${ord}</small><strong>${pc(launcher?t.applied:t.chance)}</strong>
    <small>预计单轮</small><b>${num(Math.round(total*t.applied))} HP</b></div>`:''
  const range=t?pair('目标距离',length(t.range),'sw-contact-range'):''
  const flight=launcher?pair('飞行速度',velocity(g.velocity))+pair('最长航时',dots(g.duration,2)+' s')+
    pair('爆炸半径',length(g.blast))+pair('爆炸速度',velocity(g.expansion)):pair('跟踪速度',dots(g.tracking,4))
  const boost=g.limit?pair('持续增幅',pc(g.ramp||0)+' / '+pc(g.limit)):''
  const relative=t?pair('信号半径',length(t.signature))+(launcher?
    pair('目标航速',velocity(t.speed))+pair('预计飞行',t.chance?dots(t.time,2)+' s':'预计无法追及'):
    pair('相对角速度',dots(t.angular,6)+' rad/s')):''
  return `<section class="sw-plot" data-round="${g.id}">${title('火控解算','单轮 '+num(Math.round(total))+' HP')}
    ${channels(g.volley)}<div class="sw-rate">${pair('理论输出',dots(total*5/g.steps,1)+' HP/s')}${boost}</div>
    ${live}${rangeGraph(g,launcher,t)}${range}${relative}${flight}
    <p>基于当前状态，未扣除抗性。${launcher?'按目标当前航向与速度估算。机动会改变命中结果。':'命中与弹着质量按每轮独立判定。'}</p></section>`
}
