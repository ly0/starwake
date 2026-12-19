import { act, dots, esc, jump, learn, meter, note, num, pads, pair, tab, title, when } from './chartkit.js'

function echo(p, now) {
  const tick = Math.max(0, Math.min(1, (now - p.first) / 144000))
  const channel = [7, 12, 23, 34]
    .map((size, i) => {
      const slot = i * 80 + 40,
        y = 47
      const tone = i + 1 === p.stage ? '#ffe1a8' : i + 1 < p.stage ? '#48647a' : '#80a6b7'
      // The quartet is a chronology, not a report of hidden reserves.
      return `<g transform="translate(${slot},${y})" stroke="${tone}" ><path d="M-36 0h72M0-31v62" opacity=".22"/>
        <path d="M0,-24 22,0 0,24 -22,0 Z" fill="none" opacity="${i + 1 === p.stage ? '.75' : '.16'}"/>
        <path d="M-7 -2 7 -15 5 3 -7 14Z" fill="${tone}" fill-opacity=".48" transform="scale(${Math.sqrt(size / 14)})"/>
        <text x="0" y="42" stroke="none" text-anchor="middle" fill="${tone}" font-size="11">${['I', 'II', 'III', 'IV'][i]}　${(i + 1) * 10} h</text></g>`
    })
    .join('')
  return `<svg class="ct-fracture" viewBox="-3 0 326 96" role="img" aria-label="裂隙第 ${p.stage} 阶段，共四阶。发现满二十小时公开"><rect x="160" y="0" width="160" height="94" fill="#5eacc9" opacity=".06"/><path d="M0 10h320" stroke="#526883"/><path d="M0 10h${tick * 320}" stroke="#ffbb78" stroke-width="2"/><path d="M160 10v82" stroke="#86b8d2" stroke-dasharray="1 5"/>${channel}<path transform="translate(${tick * 320} 10)" d="M-4 -6H4L0 1Z" fill="#ffdb91"/></svg>`
}
function mooring(s, p, l, line, now, localActions) {
  const id = 'yard-' + line.id.toString(16)
  const own = p.linked === line.id
  const why = !line.left
    ? '已耗尽'
    : line.ready > now
      ? '正在部署'
      : !l.stock
        ? '矿体已采空'
        : line.distance > 50
          ? '距矿体超过 50 km'
          : !p.feed
            ? '舰型不能供能'
            : p.linked && !own
              ? '请先断开现有连接'
              : line.range > 5
                ? '请接近至 5 km 内'
                : ''
  return `<div class="ct-card">${title('相位锚　#' + line.id, own ? '本舰已接入' : '剩余 ' + line.left + ' 次')}
    ${pair('本舰距离', dots(line.range, 2) + ' km', line.range > 5 ? 'ct-gold' : '') + pair('与矿体间距', dots(line.distance, 2) + ' km', line.distance > 50 ? 'ct-bad' : '')}
    ${pair('汇入能量', line.powered + ' / 100') + meter(line.powered)}
    ${pads(own ? act('断开链路', 'phaseLink', { ref: line.id, value: 0 }, 'small') : act('接入供能', 'phaseLink', { ref: line.id, value: 1 }, 'primary', why), line.ready > now ? when(s, line.ready) : line.charge > now ? when(s, line.charge) : !own && why ? note(why) : '')}
    ${localActions(s, id)}
  </div>`
}
export function phaseRoom(s, r, localActions) {
  const p = r.prism,
    c = s.self.crystal
  const l = c?.first === p.first ? c : p
  const now = s.now()
  const rock = s.entities.find((e) => e.id === l.target && e.hp)
  const stable = l.stable > now,
    live = l.charging > now
  const state = stable ? '相位稳定' : live ? '连续充能' : !l.stock ? '矿体已采空' : '相位偏移'
  const turns = stable ? when(s, l.stable) : live ? when(s, l.charging) : '能量 ' + l.power + ' / 100'
  return `<div class="ct-dual ct-prism"><div>
    <div class="ct-card ct-scene"><small>${esc(r.tag)}　/　${p.visible ? '公开信标' : '探针信号'}</small>
    <h2>虹析裂隙 · ${l.stage} / 4</h2>${echo(l, now)}
    ${pair(l.stage === 4 ? '裂隙消散' : '前沿切换', when(s, l.edge))}${pair(p.visible ? '消散时间' : '信标公开', when(s, p.visible ? r.until : l.first + 72000))}
    ${note('每 10 小时切换一片矿体，后两片储量更大。到时旧坐标上的矿脉失效。')}</div>
    <div class="ct-card">
    ${title('虹析岩 · ' + l.stage, rock ? dots(rock.distance, 2) + ' km' : '')}
    ${pair(learn(7135, '剩余 ' + num(l.stock) + ' 份', 'text small'), num(l.stock * 40) + ' m³')}
    ${rock ? localActions(s, l.target, true, !!s.sensorTrack?.(l.target) && !s.sensorTrack(l.target).left) + pads(tab('siteAction', '采矿', { kind: 'mine', id: l.target }, 'primary'), tab('siteAction', '测矿仪', { kind: 'assay', id: l.target }, 'small')) : note('请检查下一次前沿时间。')}
    ${pads(jump('stead', '加工与回收', { product: 7135, yardTab: 'mill' }, 'small'), jump('wing', '无人机', {}, 'small'))}</div></div>
    <div><div class="ct-card">${title(state, turns)}
    ${meter(stable ? (l.stable - now) / 3 : live ? 100 * (1 - (l.charging - now) / 60) : l.power)}
    ${pair('采收效率', stable ? '100%' : '10%', stable ? 'ct-good' : 'ct-gold') + pair('本舰供能上限', p.feed ? p.feed + ' 点' : '不可接入')}
    ${note('凿岩鲸 35　·　远岫 50　·　焚星 100<br>在当前矿体 50 km 内投放，供能舰停在锚旁 5 km 内。同一座锚满 100 点持续 60 秒，稳定 5 分钟，切换矿体时提前结束。')}
    ${pads(jump('stead', '部署相位锚', { product: 5033, yardTab: 'deploy' }, 'small'), learn(5033, '查看行情', 'small'))}</div>
    ${(p.lines || []).map((line) => mooring(s, p, l, line, now, localActions)).join('') || note('当前没有相位锚，仍可采集。')}
    </div></div>`
}
