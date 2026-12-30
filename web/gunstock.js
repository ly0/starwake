import { factorOf } from './traitmath.js'

// Shared by the market, the fitting room and the combat HUD. Only the
// server can load a chamber or resolve a shot. IDs here refer to the
// game's own products, not external catalogue numbers.
export const battery = a => a?.branch === 'xlGun' || a?.branch === 'xlRack'
export const chamberDevice = a => battery(a) || a?.branch==='bombBay' || a?.role === 'sphereBay' || a?.role === 'movingField'
export const probeDescription = q => {
  if (q?.branch !== 'sphereRound') return ''
  const { radiusM, durationMS, delayMS, velocity } = q.stats
  return '半径 ' + radiusM / 1000 + ' km · ' + (delayMS
    ? delayMS / 1000 + ' 秒后命中范围内的舰船，航速 ' + velocity + '%，持续 ' + durationMS / 1000 + ' 秒。同类刷新，不阻止跃迁。'
    : '固定在发射点，阻断跃迁 ' + durationMS / 1000 + ' 秒。反拦截免疫有效。')
}
export const ordnance = a => a?.branch === 'xlStock'
export const missile = a => a?.branch === 'xlRack'
export const crystal = a => a?.role === 'laserCell'
export const fitsCharge = (gun, round) => {
  const n = round?.flight?.family, f = gun?.flight?.flags
  if (gun?.role === 'movingField') return round?.branch === 'focusScript' && f?.chargeGroup1 === n && !!n
  if(gun?.branch==='bombBay')return round?.branch==='bombRound'&&!!n&&[f?.chargeGroup1,f?.chargeGroup2,f?.chargeGroup3].includes(n)
  if (gun?.role === 'sphereBay') return round?.branch === 'sphereRound' && (f?.chargeGroup1 === n || f?.chargeGroup2 === n) && !!n
  return battery(gun) && ordnance(round) && !!n &&
    (f?.chargeGroup1 === n || f?.chargeGroup2 === n)
}
export const capacity = (a, q) => fitsCharge(a, q) ? Math.floor(a.stats.magazine / q.volume) : 0
export const chamberTypes = {
  lasPulse:'脉冲激光', lasBeam:'集束激光', lasQuad:'反舰脉冲激光',
  gunAuto:'自动加农炮', gunArty:'重型火炮', gunQuad:'反舰自动炮',
  ionClose:'疾速炮', ionRail:'轨道炮', ionTri:'反舰疾速炮',
  tideGun:'相变增幅炮', torpXL:'超大型鱼雷', cruiseXL:'超大型巡航导弹', torpRapid:'快速鱼雷',
}
export const stockTypes = {
  laserCell:'聚焦晶体', gunRound:'射弹', ionRound:'混合弹', tidePellet:'等离子弹',
  torpedoXL:'超大型鱼雷', cruiseFish:'超大型巡航导弹', torpedo:'标准鱼雷',
}
export const damageTypes = ['电磁','热能','动能','爆炸']
export const chargeDamage = a => {
  const f = a?.flight?.flags
  return ['em','thermal','kinetic','explosive'].map(t => f?.[t+'Damage'] || 0)
}

// Attach only the owner's confirmed, matched battery receipt. The public
// effect alone carries no evidence of the load, rack or current spool.
export function batteryOptics(s, fx, r) {
  const shot = r.fire
  if (
    !shot?.group ||
    r.way !== 1 ||
    !s.id ||
    fx.source !== s.id ||
    fx.detached ||
    fx.victim !== r.peer ||
    fx.seq !== r.n ||
    fx.effect !== r.effect ||
    !fx.parts?.some((v) => v > 0) ||
    !r.hp?.some((v) => v > 0)
  )
    return
  const products = s.products?.articles
  const gun = products?.[shot.unit - 5000],
    round = products?.[shot.charge - 5000]
  if (!fitsCharge(gun, round) || !battery(gun)) return
  if (fx.effect === 'tide' && missile(gun)) {
    const values = chargeDamage(round)
    const peak = Math.max(...values)
    const channel = values.indexOf(peak)
    if (peak > 0 && channel === values.lastIndexOf(peak)) return { band: channel + 1 }
  }
  if (fx.effect === 'prism' && gun.role === 'tideGun') {
    const run = s.self?.systems?.runs?.find(
      (x) =>
        !x.reloading &&
        x.left > 0 &&
        x.id === shot.unit &&
        x.charge === shot.charge &&
        x.target === r.peer &&
        shot.group === 1 << x.slot,
    )
    const f = gun.flight.flags
    const limit = f.damageMultiplierBonusMax
    const gain = (run?.ramp || 0) * (f.damageMultiplierBonusPerCycle || 0)
    return { spool: limit > 0 ? Math.max(0, Math.min(1, gain / limit)) : 0 }
  }
  if (fx.effect === 'shard' && gun.role === 'gunArty') return { artillery: true }
  if (fx.effect === 'pulse' && gun.role === 'ionRail') return { rail: true }
}

export const volley = spread => spread.reduce((n,v)=>n+v,0)


// Costs before implant multipliers. Offline items reserve a hardpoint
// even when they draw no processing or grid resources.
export function instrumentUse(s, hull, a, ranks) {
  let { cpu=0, mw=0 } = a?.stats || {}
  if (battery(a)) {
    cpu *= 1 - .05 * (ranks?.[18] || 0)
    mw *= 1 - .02 * (ranks?.[19] || 0)
  } else if (a?.branch === 'commandHead') {
    mw *= (1 + .01 * (s.products?.systems?.wing?.[hull]?.power || 0)) * factorOf(s, hull, 'burstPower')
    cpu *= factorOf(s, hull, 'burstCPU')
  } else if (a?.role === 'armorRelay') {
    mw *= factorOf(s, hull, 'armorRelayPower')
  }
  return { cpu, mw }
}
export const chamber = (s, slot) => s.brief?.career?.magazines?.[s.self?.class || 0]?.[slot]


// The compact lane map is shared by the full-ship inspector and flight.
// Values are signed local product IDs followed by the visual effect.
export function gunMap(s, hull){
  const slots=s?.brief?.career?.equipment?.instruments?.[hull]
  if(!slots||!s.products)return ''
  const keys=[]
  for(let i=0;i<8;i++){
    const id=slots[i]
    if(!id)continue
    const tool=s.products.articles[Math.abs(id)-5000]
    if(!battery(tool))continue
    const family=tool.flight.family
    const shape=missile(tool)?3:family===53||family===1986?2:family===55?4:1
    keys.push(i+':'+id+':'+shape)
  }
  return keys.join(',')
}
