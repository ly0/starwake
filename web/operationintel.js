// The sheet is private. Never infer an enemy fit from nearby players and
// never substitute this projection for the server's hit/receipt calculation.
import {tab,esc} from './chartkit.js'

const types=['电磁','热能','动能','爆炸']
const bands=['护盾','装甲','结构']
const pct=value=>(Math.round(value*10)/10).toFixed(1).replace(/\.0$/,'')+'%'
const mean=(weights,row)=>weights.reduce((n,w,i)=>n+w*row[i],0)/100
const strip=(a)=>`<span class="oe-mix">${a.map((n,i)=>n?`<i class="oe-${i}" style="width:${n}%"></i>`:'').join('')}</span>`
const row=(name,values,leaders=false)=>`<div class="oe-row"><span>${name}</span>${values.map((n,i)=>`<b class="oe-${i}${leaders&&n===Math.min(...values)?' low':''}">${pct(n)}</b>`).join('')}</div>`

export function intelligence(s,b,r,expanded) {
  const enemy=r.opponent
  if (!enemy) return ''
  const {incoming,resistance,effect}=enemy
  const quiet=!incoming.some(n=>n)
  const primary=Math.max(...incoming)
  const lead=primary===25?'全频':types[incoming.indexOf(primary)]
  const hole=Math.min(...resistance)
  const weak=resistance.every(n=>n===hole)?'均衡':types[resistance.indexOf(hole)]+'弱点'
  const subtitle=quiet?'无主动武装':lead+'火力 · '+weak
  const label=`<strong>${esc(enemy.name)}</strong><span>${subtitle}</span>${strip(incoming)}<small>${expanded?'收起':'交战情报'} ${expanded?'▴':'▾'}</small>`
  const button=tab('opIntel',label,{},'oe-toggle')
  if (!expanded) return `<section class="oe-intel">${button}</section>`
  const armed=b.protection?.[0].some(n=>n>0)
  const hull=s.catalog?.hulls[b.hull]
  const mode=armed?b.phases[b.head]:null
  const current=s.catalog?.emitters?.[b.head]
  const estimate=mode&&current?`<div class="oe-projection">主谐振器　${esc(current.name)}　${strip(mode)} <b>${pct(100-mean(mode,resistance))}</b></div>`:''
  const defense=armed&&!quiet?`<div class="oe-rule"><b>${esc(hull?.name||'本舰')} · 当前抗性</b><span>装备加成已计入</span></div>
    ${b.protection.map((mix,i)=>row(bands[i],mix.map(n=>100*(1-n)))).join('')}
    <div class="oe-actual">${b.protection.map((mix,i)=>`<span>${bands[i]} <b>${pct(100*mean(incoming,mix))}</b></span>`).join('')}</div>
    <p>以上为该敌群命中时，各层单独承受的伤害比例。数值越低越好。未计临时屏障与神经增益。</p>`:''
  return `<section class="oe-intel oe-open">${button}<div class="oe-table">
    <div class="oe-row oe-key"><span>伤害类型</span>${types.map((t,i)=>`<b class="oe-${i}"><i></i>${t}</b>`).join('')}</div>
    ${quiet?'':row('敌方火力',incoming)}
    ${row('敌方抗性',resistance,true)}
    ${quiet?'<p>海关授权仅适用于已查明的走私船。先完成查验，避免误伤平民。</p>':
        effect&&r.grade>1?`<p>敌方重型护卫舰和领航舰可施加${esc(effect)}。</p>`:''}
    ${estimate}
    ${estimate?'<p>主谐振器命中后穿过敌方抗性的比例。未计射程、跟踪或增幅。重炮、导弹和无人机按实际弹药与机型分别结算。</p>':''}
    ${defense}
  </div></section>`
}
