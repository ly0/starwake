import { coolingBerth, portWarning } from './berthwatch.js'
import { vehicleFrame, vehicleSpec } from './capspec.js'
import {recoveryDesk,retainRecovery,recoverySelection} from './recovery.js'
import { arrivalOrder, graceTicks } from './arrivals.js'
import { moonLabs, moonCopy, lunarGlass } from './moonlabs.js'
import { drawClouds, gasSummary } from './dewglass.js'
import { labDesk } from './labdesk.js'
import { phaseRoom } from './phaseledger.js'
import { watchDesk } from './watchscan.js'
import { skyCaption } from './fieldnotes.js'
import {
  esc,
  num,
  dots,
  icon,
  go,
  portName,
  stars,
  title,
  tab,
  chooser,
  modify,
  pads,
  stat,
  meter,
  pair,
  note,
  empty,
  remaining,
  when,
  act,
  quote,
  jump,
  learn,
  item,
  names,
  pickItem,
  option,
  rowItems,
  field,
} from './chartkit.js'
import { instruments } from './sciencerack.js'
import {
  anchorScan,
  planetList,
  buildFrame,
  defaults,
  frameEdit,
  rememberFrame,
  resetArray,
  responseList,
} from './arrayframe.js'
import { atMeter, usingArray, feedDesk, signalTitle } from './probefeed.js'
import { signalMap } from './signalplot.js'
import { realmOf, reachKind, boundaryGap } from './reach.js'
import { orbitOf, separation, underway } from './astrometry.js'
const spans = [0.25, 0.5, 1, 2, 4, 8, 16, 32]
export function selectedProbe(s, v, q) {
  const stock = rowItems(q.payload)
    .map(([id, n]) => ({ a: item(s, id), n }))
    .filter((x) => x.a?.stats?.impulse > 0)
  const choice = stock.find((x) => x.a.id === v.probeId) || stock.find((x) => x.a.id === q.probe) || stock[0]
  const base = choice?.a.stats.spread || 250
  return { ...choice, n:usingArray(q,choice?.a,choice?.n||0),stock, ranges: base === 250 ? spans : spans.map((r) => r * 2) }
}
const icons = {
  舰船: 'ship',
  无人机: 'drone',
  设施: 'habitat',
  矿群: 'quarry',
  云气: 'cloud',
  限时数据: 'archive',
  数据: 'archive',
  遗迹: 'echo',
  秘库: 'archive',
  虫洞: 'hole',
  深渊余迹: 'lensHole',
  战斗: 'rail',
  战斗异常: 'raider',
}
const weather = [
  '电暴 · 回充加快',
  '霜雾 · 扫描分辨率提高',
  '星火 · 船体加固',
  '暗潮 · 航速提高，射程降低',
  '引力 · 护盾强化',
]
const tags = {
  ore: '矿群',
  gas: '气云',
  data: '数据',
  relic: '遗迹',
  anomaly: '战斗异常',
  deadspace: '死亡空间',
  abyss: '深渊',
  vault: '秘库',
  covert: '限时研究',
  laboratory: '生化实验场',
}
const measures = ['X', 'Y', 'Z']
const danger = '三层共用 20 分钟。超时或覆灭会损失当前舰船、在船货物、植入体与普通增效剂。'
const place = (q) =>
  q.realm >= 4096 ? '虫洞空间　C' + q.class : ['高安', '低安', '零安'][q.class - 7] + '星系'
function alignment(s, v, q) {
  const { ranges, n = 0 } = selectedProbe(s, v, q)
  const slot = Number(v.span ?? Math.max(0, ranges.indexOf((q.radius || 32000) / 1000))),
    mode = v.arrayMode || 'focus'
  return {
    slot,
    ranges,
    worlds: planetList(s, q),
    radius: ranges[slot] * 1000,
    mode,
    layout: buildFrame(v, n, mode, slot),
    point: v.center || q.origin || [0, 0, 0],
  }
}
export function exitPath(s) {
  const start = s.scene.sector.id,
    region = new Set(s.schools?.systems || [])
  if (!region.has(start)) return null
  let waves = [[start]]
  const remaining = new Set(region)
  remaining.delete(start)
  while (waves.length) {
    const following = [],
      out = []
    for (const route of waves) {
      for (const dest of stars[route.at(-1)].links) {
        if (!region.has(dest)) {
          if (stars[dest].security >= 0.5) out.push([...route, dest])
        } else if (remaining.delete(dest)) following.push([...route, dest])
      }
    }
    if (out.length)
      return out.sort((a, b) => stars[b.at(-1)].security - stars[a.at(-1)].security || a.at(-1) - b.at(-1))[0]
    waves = following
  }
}
const secondary = (s, v, q) => (q.room || q.hole ? 'local' : v.signalPane || 'scan')
const scannerOK = (q) => q.powered && q.array >= 4
function optics(s, b) {
  const id = b.pages?.instruments?.slots?.find((k) => k > 0 && item(s, k)?.role === 'shade')
  const a = item(s, id)
  if (!a || b.docked) return ''
  const x = s.self?.optics || {},
    hide = !!x.device,
    now = s.now() * 1000
  const text = hide
    ? x.steady > now
      ? '稳定保护 ' + remaining(Math.min(a.stats.grace, Math.ceil((x.steady - now) / 1000)))
      : '稳定保护已结束'
    : x.calibrate > now
      ? '感应器重校 ' + remaining(Math.ceil((x.calibrate - now) / 1000))
      : x.ready > now
        ? '启动冷却 ' + remaining(Math.ceil((x.ready - now) / 1000))
        : a.stats.concealed
          ? '允许隐身跃迁'
          : '隐身时无法跃迁'
  return pads(
    act(
      hide ? '解除光隐' : '启动光隐',
      'shade',
      { value: hide ? 0 : 1 },
      'small',
      graceTicks(s) ? '请先解除抵达保护' : x.ready > now ? '装置冷却中' : '',
    ),
    note(esc(a.name) + '　' + text + '　保持 2 km 间隔'),
  )
}
function arrivalTools(s, q) {
  const ticks = graceTicks(s)
  if (!ticks) return ''
  const help = q.hole
    ? '可记录返程航标和定向扫描。移动会显形。'
    : '可定向扫描。显形后才能发射探针。'
  return `<div class="ct-arrival"><strong>${icon('veil',17)} 抵达保护　${Math.ceil(ticks/5)} 秒</strong><span>${help}</span>
    ${jump('beam','定向扫描',{},'small')}${tab('revealHold','原地显形',{},'small')}</div>`
}
function toolbox(s, v, q, b) {
  const ok = scannerOK(q),
    home = b.docked,
    kit = pickItem(s, 'kit', 'scanner')
  const exit = b.protected ? exitPath(s) : null
  const strip = home
    ? pads(
        !ok ? quote('购齐勘探套装', 'supplyScan', {}, 0, 'primary') : '',
        modify('装配仪器', { signalPane: 'gear' }),
        learn(kit.id, '探测设备'),
        tab('castoff', '离港', {}, ok ? 'primary' : ''),
      )
    : !ok
      ? pads(
          go('cargo', '查看货舱', { tab: 'reserves' }),
          modify('装配仪器', { signalPane: 'gear' }),
          learn(kit.id, '探测设备'),
        )
      : ''
  return `<div class="ct-card ct-array"><div class="ct-stats">${stat('探针阵列', q.array + ' / 8', q.array < 4 ? 'ct-bad' : 'ct-good')}${stat('探测强度', q.powered ? q.impulse : '未装船')}${stat('可折航', (q.rows || []).filter((n) => n.known && !n.local).length + ' 处')}</div>
  ${!ok ? note('高槽上线勘探仪，货舱携带至少 4 枚同型探针。一键整备优先使用库存，尝试将分析仪装入中槽。', 'caution') : home ? note('阵列就绪。离港后可以扫描和跃迁。') : ''}${strip}
  ${exit ? `<div class="ct-escape">归航学区内只开放基础异常与资料站。前往学区外可发现虫洞和死亡空间。${tab('outer', '前往 ' + esc(stars[exit.at(-1)].name) + ' · ' + (exit.length - 1) + ' 跳', { exit }, 'small')}</div>` : ''}</div>`
}
function arrayCard(plan, v) {
  if (!v.custom || !plan.layout.length) return ''
  const ix = plan.layout[v.antenna] ? +v.antenna : 0,
    elem = plan.layout[ix]
  return `<div class="ct-lattice">
 <div class="ct-panelrow">
 ${option(
   {},
   'receiverIndex',
   plan.layout.map((x, i) => [i, '探针 ' + (i + 1)]),
   ix,
   '选中探针',
 )}
 ${option(
   {},
   'receiverSpan',
   plan.ranges.map((x, i) => [i, x + ' AU']),
   elem[3],
   '单枚扫描半径',
 )}
 ${tab('presetArray', '恢复标准阵型', { mode: plan.mode }, 'small')}
 </div>
 <div class="ct-element">${measures.map((m, j) => `<label>${m} <input type="range" min="-2000" max="2000" step="1" value="${elem[j]}" data-ct="receiver${j}" data-key="receiver${j}" aria-label="探针偏移 ${m}"><b>${((elem[j] * plan.radius) / 1e6).toFixed(3)} AU</b></label>`).join('')}</div>
 <small>拖动旋转，右键平移。按住 Shift 拖动单枚探针，Ctrl 调整间距。滚轮切换量程，Shift 滚轮只改选中探针。</small>
 </div>`
}
function planView(s, v, q, b) {
  const plan = alignment(s, v, q),
    radius = plan.radius / 1000,
    lock = q.ready > 0 || !!q.feed?.queued
  const { a, stock, n, ranges } = selectedProbe(s, v, q)
  const invalid =
    a?.role === 'tracker' && !q.can?.includes('deep')
      ? '需要远场探测阵'
      : !a || n < 4
        ? '需携带 4 枚同型探针'
        : ''
  const block = graceTicks(s) ? '抵达保护 · ' + Math.ceil(graceTicks(s)/5) + ' 秒'
    : s.self?.optics?.device && (!(q.expires > s.now()) || q.probe !== a?.id) ? '光隐中无法发射新探针' : ''
  const unavailable =
    block || invalid || lock
      ? block || invalid || '分析中'
      : s.self.docked
        ? '请先离港'
        : !scannerOK(q)
          ? '勘探套装不完整'
          : underway(s)
            ? '正在航行'
            : ''
  const work={node: a?.id || 0, path: plan.layout.flat(), slot: plan.slot, mode: plan.mode, x: plan.point[0], y: plan.point[1], z: plan.point[2] }
  const coords = plan.point
    .map((m, i) => `<span>${measures[i]} <b>${(m / 1000).toFixed(3)}</b></span>`)
    .join('')
  return `<div class="ct-probe">
  <div class="ct-plot">
   <canvas id="ct-sky" title="点击信号将阵列居中，点击空白处移动原点，滚轮调整半径" aria-label="三维信号分布图"></canvas>
   <div class="ct-tools">${chooser(v.projection || 'tilt', { tilt: '倾斜', top: '俯视', side: '侧视' }, 'projection')}
   ${modify(v.zoom === 'array' ? '全星系' : '放大阵列', { zoom: v.zoom === 'array' ? 'all' : 'array', shift: null }, 'small')}</div>
   <div class="ct-bodies">${option({}, 'anchorAt', [[0, '行星附近布阵'], ...plan.worlds.map((x) => [x.id, '行星 ' + x.name + ' · ' + dots(x.distance, 2) + ' AU'])], 0, '移至行星附近')}</div>
   <div class="ct-axis">${coords}<small>AU</small></div>
  </div>
  <div class="ct-panelrow">
    <div class="ct-segments">${['spread', 'focus'].map((m) => tab('presetArray', m === 'spread' ? '散布' : '聚焦', { mode: m }, m === plan.mode ? 'selected' : '')).join('')}</div>
    ${
      stock.length > 1
        ? option(
            { ...v, fields: {} },
            'probe',
            stock.map((x) => [x.a.id, x.a.name + ' ×' + x.n]),
            a?.id,
            '装填探针',
          )
        : a
          ? `<small>${esc(a.name)}</small>`
          : ''
    }
    <div class="ct-steps">${ranges.map((r, i) => modify(String(r), { span: i }, i === plan.slot ? 'selected' : '')).join('')}<span>AU</span></div>
  </div>
  <div class="ct-panelrow">
    ${tab('resetArray', '复位阵列', {}, 'small')}
    ${plan.layout.length ? modify(v.custom ? '收起微调' : '微调探针', { custom: !v.custom }, v.custom ? 'small selected' : 'small') : ''}
    ${act(q.feed?.queued?'取消待发':'收回', 'recall', {}, 'small', s.self.docked ? '当前停靠' : q.expires?'':'没有在外探针')}
    <span class="ct-grow"></span>
    ${act(signalTitle(q,atMeter(q),radius,block), 'pulse', { work }, 'primary', unavailable)}
  </div>
  ${feedDesk(s,v,q,a,work,unavailable)}
  ${arrayCard(plan, v)}
  ${q.expires && !q.feed ? `<div class='ct-panelrow'><small>探针剩余时间　${remaining(q.expires - s.now())}</small>${jump('beam', '定向扫描', {}, 'small')}</div>` : ''}
  ${q.ready ? meter((1 - (q.ready - s.now()) / Math.max(1, v.duration || 9)) * 100) : ''}
  ${toolbox(s, v, q, b)}
 </div>`
}
function riskNote(type) {
  if(type==='archive') return note('非警戒遗址 · 没有驻守舰队，其他玩家仍可进入。')
  if(type==='lab') return note('武装实验场 · 两波警戒舰。请携带档案或双频分析仪，解封四处货舱。这里没有可采集的气云。','alert')
  if(type==='guard') return note('警戒地点 · 可能有多波守卫。需到现场核实进度，提前保存返程航标。','alert')
  if(type==='delayed') return note('资源警戒 · 首次启动跃迁后约 15–20 分钟有一波守卫抵达。已有访客时可能提前遇到。','caution')
  return ''
}
function listView(s, v, q) {
  const rows = responseList(q, v)
  rows.sort(
    (a, b) =>
      Number(!!b.local) - Number(!!a.local) ||
      Number(!!a.public) - Number(!!b.public) ||
      b.percent - a.percent ||
      a.code.localeCompare(b.code),
  )
  const chosen = rows.find((r) => r.code === v.sig) || rows.find((r) => !r.known) || rows[0]
  const range = field(v, 'landing', '0')
  const isTrace = selectedProbe(s, v, q).a?.role === 'tracker' || q.rows?.some((r) => r.snapshot)
  const controls = chosen
    ? pads(
        chosen.known
          ? chosen.local
            ? chosen.snapshot
              ? tab('shut', '查看航区', {}, 'small')
              : modify('当前位置', { signalPane: 'local' })
            : option(
                v,
                'landing',
                [0, 10, 20, 30, 50, 70, 100].map((n) => [n, n + ' km']),
                0,
                '落点距离',
              )
          : tab(
              'fix',
              '对准并缩圈',
              { code: chosen.code },
              'primary',
              chosen.percent ? '' : '请先扫描全星系',
            ),
        chosen.known && !chosen.local
          ? act(
              '跃迁至信号',
              'warp',
              { target: chosen.code, rangeKm: +range },
              'primary',
              s.self.docked ? '请先离港' : underway(s) ? '航程尚未结束' : '',
            )
          : '',
        chosen.percent ? tab('center', '阵列居中', { code: chosen.code }, 'small') : '',
      )
    : ''
  return `<div class="ct-results">
  <div class="ct-panelrow"><strong>信号　${rows.length}</strong>${chooser(v.list || 'all', { all: '全部', lost: '待分析', known: '已定位', ...(isTrace ? { mobile: '远场' } : {}) }, 'list')}</div>
  <div class="ct-heads"><span>识别码</span><span>信号组与名称</span><span>扫描精度</span></div>
  <div class="ct-observations">
  ${
    rows
      .map((r) => {
        const strength = r.percent / 100,
          cat = r.group || '未知',
          tone = r.known ? 'ct-good' : r.percent >= 7500 ? 'ct-gold' : 'ct-bad'
        return `<button class="ct-hit ${r.code === chosen.code ? 'current' : ''}" data-signal="${r.code}" data-do="ct" data-cmd="hit" data-meta="${esc(JSON.stringify({ code: r.code }))}" data-key="${r.code}" aria-pressed="${r.code === chosen.code}">
     <span class="ct-code ${r.snapshot ? 'ct-clue' : ''}">${icon(icons[cat] || 'scan', 16)}${esc(r.code)}</span>
     <span class="${r.danger==='guard'||r.danger==='lab'?'ct-threat':r.danger==='delayed'?'ct-alerted':''}">${esc(r.title || cat)}<small>${r.entrance ? '加速门入口' : r.local ? '当前位置' : r.known ? cat + ' · ' + separation(r.distance || 0) : esc(r.form || '未分析')}</small></span>
     <span class="${tone}">${dots(strength)}%${meter(strength)}</span></button>`
      })
      .join('') || empty('此筛选下没有信号', 'scan')
  }
  </div>
  <div class="ct-observe">${chosen ? title(esc(chosen.code) + '　' + esc(chosen.title || chosen.group || '未知信号'), (chosen.hits ? chosen.hits + ' 枚探针 · ' : '') + (chosen.known ? '可定位' : chosen.percent ? chosen.form : '未扫描')) : ''}
   ${controls}
   ${riskNote(chosen?.danger) || (chosen?.snapshot ? note(chosen.entrance ? '目标位于封闭区域。跃迁将抵达加速门入口，不能跳过门禁。' : chosen.known ? '远场探针只记录取样时的坐标。目标可能已经离开，重新分析会替换本次回波。' : '逐步缩小阵列。远场回波只在本轮有效，目标离开扫描范围后会丢失。') : chosen?.group === '边卫委托' ? note('公开委托。巡洋舰及以下可经加速轨道进入，现场补给由先取者获得。', 'caution') : chosen?.group === '限时数据' ? note('高风险信号。守卫抵达后，仅剩 30 秒撤离。容器解析失败会引发 10 km 范围冲击。', 'alert') : note(chosen?.known ? '跃迁落点可选 0 至 100 km。穿越虫洞前保存航标，留意寿命、极化和质量限制。' : '先扫全星系，再对准信号缩圈。外行星附近可单独布阵，精度达到 100% 才能跃迁。'))}
  </div>
 </div>`
}
const labelOf = {
  clear: '已连通',
  edge: '探索',
  wall: '屏障',
  drain: '损耗',
  hush: '抑制',
  restore: '重构',
  sealed: '未知',
  patch: '修复',
  guard: '缓冲',
  lens: '折半',
  wave: '脉冲',
  core: '核心',
}
const padText = {
  guard: '抵消接下来两次反击',
  patch: '连续三步恢复完整性',
  lens: '使目标剩余完整性减半',
  wave: '连续三步削减目标 20 点完整性',
}
function puzzle(s, v, r) {
  const d = r.decode
  const slot = v.aid || 0
  const arm = d.belt[slot - 1]
  const pointing = ['lens', 'wave'].includes(arm?.kind)
  const utility = r.watch ? 'assistPost' : 'utility'
  const key = { ref: r.id, target: r.object, value: d.rev, ...(r.watch ? {runId: r.watch.run} : {}) }
  const tools = d.belt
    .map((o, i) => {
      const label = `<em>${i + 1}</em>${labelOf[o.kind] || '空槽'}${o.kind === 'patch' ? ' +' + o.value : ''}`
      if (!o.kind) return modify(label, {}, 'ct-tool', '从棋盘收集工具')
      if (o.kind === 'guard' || o.kind === 'patch')
        return act(label, utility, { ...key, lane: i + 1 }, 'ct-tool live')
      return modify(
        label,
        { aid: i + 1 === slot ? 0 : i + 1 },
        'ct-tool live' + (i + 1 === slot ? ' selected' : ''),
      )
    })
    .join('')
  const supplement = d.ticks.filter(Boolean)
  const seen = new Set(d.board.map((x) => x.kind))
  return `<div class="ct-card ct-cipher">${title(r.watch ? '建筑信号解析' : '封存介质　0' + (d.index + 1), '第 ' + d.rev + ' 步')}
  <div class="ct-stats">${stat('完整性', d.coherence + ' / ' + d.max, d.coherence < 25 ? 'ct-bad' : 'ct-good')}${stat('强度', d.strength, seen.has('hush') ? 'ct-bad' : '')}${stat('缓冲', d.buffer)}${stat('持续恢复', supplement.length ? '+' + d.ticks[0] + ' × ' + supplement.length : '—')}</div>
  ${meter((d.coherence * 100) / d.max)}
  <div class="ct-hex">${Array.from(
    { length: 6 },
    (_, y) =>
      `<div>${d.board
        .slice(6 * y, 6 * y + 6)
        .map((cell, x) => {
          const i = y * 6 + x,
            k = cell.kind,
            n = cell.value
          const label = labelOf[k]
          if (!k)
            return d.blocked[i] ? '<span class="ct-blocked" title="先解除相邻屏障">×</span>' : '<span></span>'
          if (k === 'clear') return `<span class="ct-plain">${n || '·'}</span>`
          const defense = d.counters[i],
            burn = d.pulse[i]
          const target = pointing && defense > 0
          const dot = defense ? ' / ' + defense : ''
          return act(
            k === 'edge'
              ? '＋'
              : `<small>${label}${burn ? ' · ' + burn : ''}</small><b>${n || '？'}${dot}</b>`,
            target ? utility : r.watch ? 'readPost' : 'open',
            { ...key, slot: i, lane: target ? slot : 0 },
            'ct-cell ct-' + k + (target ? ' ct-aim' : ''),
            pointing && !target ? '请指定屏障或核心' : '',
          )
        })
        .join('')}</div>`,
  ).join('')}</div>
  <div class="ct-belt">${tools}</div>
  ${
    pointing
      ? note(padText[arm.kind] + '，选择发光目标或再次点选工具取消。', 'caution')
      : note(
          d.belt
            .filter((o) => o.kind)
            .map((o) => labelOf[o.kind] + ' · ' + padText[o.kind])
            .join('　'),
        )
  }
  ${seen.has('hush') ? note('抑制节点降低 15 点强度。', 'alert') : ''}
  ${seen.has('restore') ? note('重构节点每步修复另一处防卫单元 20 点。', 'alert') : ''}
  ${note('数字是距最近核心、工具或未知舱的步数，5 表示至少五步。防卫单元显示完整性 / 反击。点击相邻节点探索，击破核心完成解析。')}
  ${pads(r.watch ? act('断开连接', 'releasePost', key, 'small', '', '断开后将清除本次棋盘，已归档的记录不受影响。') : act('放弃解析', 'abort', key, 'small', '', '放弃会消耗一次解析机会。若已是最后一次，介质将永久损坏。'))}
 </div>`
}
function watchSteps(r) {
 const progress=r.next?0:Math.ceil(100*r.remaining/Math.max(1,r.size))
 const status=r.next ? (r.wave?'增援':'集结')+' '+(r.next/5).toFixed(1)+' s' : '剩余 '+r.remaining+' / '+r.size+' 艘'
 const segment=(n)=>{
  const done=n<r.wave||n===r.wave && r.next
  const current=n===r.wave&&!r.next
  return `<span class="${done?'clear':current?'live':''}"><small>第 ${n} 波</small>${meter(done?100:current?100-progress:0)}</span>`
 }
 return title('警戒进度',status)+`<div class="ct-claims">${Array.from({length:r.waves},(_,i)=>segment(i+1)).join('')}</div>`
}
function localActions(s, id, lock = false, locked = false) {
  const obj = s.entities.find((e) => e.id === id)
  if (!obj) return ''
  const target = (kind, label, why = '') => tab('siteAction', label, { id, kind }, 'small', why)
  return pads(
    tab('focus', '选中', { id }, s.selected === id ? 'small selected' : 'small'),
    tab('pilot', '跟随镜头', { id, kind: 'focusTarget' }, 'small'),
    target('approach', '接近'),
    target('stop', '停船'),
    lock ? target('lock', locked ? '已锁定' : '锁定目标', locked ? '已锁定' : '') : '',
  )
}
function gateInfo(s, q) {
  const h = q.hole,
    e = s.entities.find((x) => x.kind === 'hole')
  const gap = e?.distance ?? Math.hypot(s.me.x, s.me.y, s.me.z || 0)
  const polar = when(s, h.lock, '无极化')
  const wait = coolingBerth(s)
  const outside = gap > 5.01 || (gap > 4.99 && !(h.inRange ?? gap <=5))
  const centre = h.centerM > 0 ? dots(h.centerM/1000,2) + ' km' : ''
  const halt =
    wait ? portWarning(s) : s.self?.optics?.device ? '请先解除光隐' : outside ? '需要进入 5 km · 点击接近会解除隐匿' : h.lock > s.now() ? '极化尚未消散' : h.ship > h.size ? '舰船质量超限' : ''
  return `<div class="ct-dual"><div><div class="ct-card ct-scene ct-hole"><small>${h.return ? '返向通道' : '自然通道'}　/　${esc(h.code)}</small><h2>${esc(h.to)}</h2>
  <p>${esc(q.name)}　·　距虫洞 ${dots(gap, 3)} km</p>
  ${localActions(s, e?.id)}
  ${pads(act('记录返程航标', 'save', { note: q.name + ' · ' + h.code + ' 返程' }), act('穿越虫洞', 'through', { ref: h.id }, 'primary', halt, '通道会消耗剩余质量，可能在通过后坍塌。请确认返回坐标以及可用的探针和勘探仪。'))}
  ${note(halt, 'caution')}</div>
  <div class="ct-card">${title('返航与失联')}${note('交接需 10 秒。两端分别计算 5 分钟极化，反向通行不受来向极化影响。离开前请标记出口。')}
  ${pads(go('map', '个人航标', { tab: 'bookmarks' }),jump('directory','航标库',{bookPane:'new'},'small'), modify('扫描其他出口', { signalPane: 'scan' }, 'small'))}</div></div>
  <div class="ct-card">${title('通道读数', '实时观测')}
  ${!h.return ? note('首次穿越会使另一端可被扫描。寿命后段也可能自行显露。') : ''}
    ${pair('寿命', esc(h.life))}${pair('剩余质量', esc(h.mass))}${pair('单舰质量上限', num(h.size) + ' kg')}
    ${pair('当前整舰', num(h.ship) + ' kg', h.ship > h.size ? 'ct-bad' : '')}${meter((100 * h.ship) / h.size)}
    ${centre ? pair('预计对侧中心落距',centre) + note('实际落距最低 2.5 km。偏差随通道消耗从 ±2 km 扩大到 ±5 km。落在 5 km 外需接近后才能返跳。') : ''}
    ${pair('极化', polar, h.lock > s.now() ? 'ct-gold' : 'ct-good')}
    ${pair('探针', q.array + ' / 8', scannerOK(q) ? 'ct-good' : 'ct-bad')}
    ${note(scannerOK(q) ? '推进增压和外置货架会改变整舰质量。' : '没有完备的探测设备。入口消失后可能无法自行找到出口。', scannerOK(q) ? '' : 'alert')}
  </div></div>`
}
function atmosphere(s, r) {
  const note = [
    '',
    '护盾增量和循环时间 −40%',
    '信号半径 ×4',
    '航速上限 ×4 · 惯性系数减半',
    '跟踪能力',
    '无人机持续受损',
  ]
  const list = r.local || []
  if (!list.length) return ''
  return `<div class="ct-card">${title('环境影响', '以场源为中心')}
   ${list
     .map((w) => {
       const bonus = w.mode === 4 ? ' +' + (w.radius === 15 ? 80 : 60) + '%' : ''
       return `<div class="ct-wind ${w.inside ? 'ct-active' : ''}">
        ${icon(w.mode >= 4 ? 'pylon' : 'billow', 18)}
        <span><b>${esc(w.name)} · ${w.radius} km</b><small>${note[w.mode]}${bonus}</small></span>
        <span class="ct-bound">${w.inside ? '场内' : '距边缘'}<br>${dots(Math.abs(w.gap - w.radius), 1)} km</span>
        ${tab('focus', '选中', { id: w.id }, 'small')}
       </div>`
     })
     .join('')}
 </div>`
}
function holds(s, r) {
  return (r.boxes || [])
    .map((o) => {
      const action = o.hp
        ? tab('siteAction', '开启外壳', { id: o.id, kind: 'attack' }, 'small')
        : act(
            o.taken ? '回收残体' : '回收物资',
            o.taken ? 'reclaim' : 'loot',
            { ref: r.id, slot: o.node, target: o.id },
            'small primary',
            o.gap > 2.5 ? '需要接近至 2.5 km 内' : '',
          )
      return `<div class="ct-cache">
      <div>${icon(o.hp ? 'coffer' : 'remnant', 19)}<b>${esc(o.name)}</b><span>${dots(o.gap, 2)} km</span></div>
      <small>${o.hp ? '外壳　' + o.hp + ' / 300' : o.taken ? '已取走 · 可回收残体' : '物资待收取'}${!o.taken && !o.hp && o.gap > 2.5 ? '　·　靠近至 2.5 km' : ''}</small>
      ${pads(tab('focus', '选中', { id: o.id }, 'small'), tab('siteAction', '接近', { id: o.id, kind: 'approach' }, 'small'), action)}
      </div>`
    })
    .join('')
}
function sealedNodes(s, r) {
  const capacity = r.linkKm || 0
  const help = !capacity ? '缺少对应分析仪' : `分析仪 ${capacity} km　/　取货 2.5 km`
  const cells = (r.vaults || [])
    .map((o) => {
      const tooFar = o.gap > (o.open ? 2.5 : capacity)
      const fail = !r.open
        ? '先解除警戒'
        : o.busy
          ? '另一位舰长正在解析'
          : !capacity && !o.open
            ? help
            : tooFar
              ? '请接近该节点'
              : !o.locked && !o.open
                ? '请先锁定'
                : ''
      const label = o.open ? '提取物资' : '解析 ' + String(o.index + 1).padStart(2, '0')
      const button = act(
        label,
        o.open ? 'collect' : 'decode',
        { ref: r.id, slot: o.index, target: o.id },
        fail ? 'small' : 'primary',
        fail,
      )
      const fields = o.open
        ? rowItems(o.contents)
            .map(([k, n]) => names(s, k) + ' × ' + num(n))
            .join('　') + (o.print?'　制剂蓝图 · '+names(s,o.print.item)+' · '+num(o.print.runs)+' 次 / 1 m³':'')
        : o.busy
          ? '其他舰长正在解析'
          : (o.locked ? '已锁定　' : '') + ('剩余 ' + o.tries + ' 次尝试')
      return `<div data-cache="${o.index}" class="ct-cache ct-vault ${o.id === s.selected ? 'current' : ''} ${o.open ? 'unsealed' : ''}">
    <div>${icon('archive', 18)}${esc(o.name)}<span>${dots(o.gap, 2)} km</span></div>
    <small>${fields}</small>
    ${pads(tab('focus', '选中', { id: o.id }, 'small'), tab('siteAction', '接近', { id: o.id, kind: 'approach' }, 'small'), !o.locked && !o.open ? tab('siteAction', '锁定目标', { id: o.id, kind: 'lock' }, 'small') : '', button)}
   </div>`
    })
    .join('')
  return (
    title('封存节点', help) +
    (cells || note('此处所有介质均已取走或损坏。')) +
    note('节点独立锁定。失去锁定、离开范围或开始跃迁都会消耗一次机会。解封后物资留在现场，其他舰长也能取走。')
  )
}
function hazard(s, r) {
  const f = r.flare
  if (!f) return ''
  const left = f.deadline ? Math.max(0, f.deadline - s.now()) : 0
  const pin = s.entities.find((x) => x.id === f.pin)
  return `<div class="ct-card ct-covert ${f.deadline ? 'warning' : ''}">
  ${title(f.deadline ? (left ? '收容队已抵达' : '研究舱坍缩') : '正在监听守卫信号', '危险等级 ' + f.threat + ' / 4')}
  ${pair('自毁计时', f.deadline ? remaining(left) : r.caches ? '尚未收到警报' : '现场已清空', f.deadline ? 'ct-bad' : 'ct-gold')}
  ${f.deadline ? meter((left * 100) / 30) : ''}
  ${pair('解封　' + f.seals + ' / 4', '已取 ' + f.taken + '　损毁 ' + f.lost)}
  ${pin ? note('牵引哨正在阻止跃迁，驶离 24 km 或清除牵引哨。', 'alert') + pads(tab('pilot', '选择牵引哨', { id: pin.id }, 'small'), tab('siteAction', '锁定哨舰', { id: pin.id, kind: 'lock' }, 'small')) : ''}
  ${note('每舱只有一次机会。失败时当前舱坍缩，警报响起 30 秒后其余舱一同坍缩。保持 ' + f.diameter / 2 + ' km 以上距离。', 'alert')}
 </div>`
}
function roomView(s, v, q) {
  if (q.hole) return gateInfo(s, q)
  const r = q.room
  if (!r) return empty('当前位置无活动站点', 'scan', '在信号列表中选取目标，再跃迁到 100% 的坐标。')
  if (r.kind === 'phase' && r.prism) return phaseRoom(s, r, localActions)
  const tunnel = r.kind === 'deadspace',
    abyss = r.kind === 'abyss'
  const crates = !!r.vaults?.length
  const canLock = r.kind === 'gas'
  const chosen = r.vaults?.find((x) => x.id === s.selected) || r.vaults?.find((x) => x.id === r.object)
  const gate = abyss || (tunnel && r.stage < r.rooms)
  const range = abyss ? 5 : 100
  const pass = r.access
  const check = pass && !pass.held ? (pass.source ? '请先拾取本层补给中的通行码' : '货舱缺少监察通行码') : ''
  const warning = pass?.burns ? '激活会从货舱消耗一枚监察通行码。激活后取消跃迁也不会退还。' : ''
  const labels = pass
    ? pair(
        learn(pass.item, names(s, pass.item), 'small text'),
        (pass.burns ? '激活消耗 1 枚' : '仅查验') + ' · 持有 ' + num(pass.held),
        'ct-gold',
      ) +
      note(
        !pass.held && pass.source
          ? '通行码在本层的补给中，拾取后方可通行。'
          : pass.held
            ? warning
            : '可从前哨异常的补给中拾取，或在市场购买。',
      )
    : ''
  const cargo =
    r.spoils && r.parcel
      ? `<div class="ct-parcel">${
          title('现场补给', '全体共享一份　·　'+dots(Math.hypot(s.me.x,s.me.y,s.me.z||0),3)+' km') +
          rowItems(r.parcel)
            .map(([id, n]) => pair(learn(id, names(s, id), 'small text'), '× ' + num(n)))
            .join('')
        }</div>`
      : ''
  const prompt = !r.open ? '需清除警戒群' : Math.hypot(s.me.x,s.me.y,s.me.z||0)>5 ? '需接近至 5 km 内' : ''
  const lock = !r.open
    ? '需清除警戒群'
    : r.gap > 1.5
      ? '请接近至 1.5 km 内'
      : !r.locked
        ? '请锁定目标'
        : !r.collectors?.length
          ? '请在高槽上线采集器'
          : ''
  const gap = Math.hypot(s.me.x, s.me.y, s.me.z || 0)
  const steps = Array.from(
    { length: r.rooms },
    (_, i) => `<span class="${i < r.stage - 1 ? 'done' : i === r.stage - 1 ? 'here' : ''}">${i + 1}</span>`,
  ).join('')
  const hostile = s.entities.filter((e) => ['warden', 'raider', 'pirate'].includes(e.kind))
  const actions = pads(
    gate
      ? act(
          abyss && r.stage === 3 ? '启动返航门' : abyss ? '进入下一层' : '启动加速轨道',
          abyss && r.stage === 3 ? 'exit' : 'step',
          { ref: r.id, value: pass?.burns ? pass.item : 0 },
          'primary',
          !r.open ? '尚有警戒群' : gap > range ? '请接近至 ' + range + ' km 内' : check,
          warning,
        )
      : '',
    r.spoils&&gap>5?tab('supplyApproach','接近补给',{id:r.id}):'',
    r.spoils ? act('拾取补给', 'loot', { ref: r.id }, 'primary', prompt) : '',
    r.kind === 'gas' && r.ore && !r.clouds?.length
      ? act(r.drift ? '停止采集' : '开始采集', 'gas', { ref: r.id }, 'primary', r.drift ? '' : lock)
      : '',
    q.recovery?modify('回收残骸 · '+q.recovery.entries.length,{signalPane:'recovery'},'primary'):'',
    !abyss ? act('记录航标', 'save', { note: r.title + ' · ' + r.stage }) : '',
  )
  const progress = !r.open && s.scene.rift?.waves && !abyss
     ? `<div class="ct-card ct-landstatus">${watchSteps(s.scene.rift)}${r.objective ? note(esc(s.scene.rift.wave===4?'清除末波警戒，取回封存资料':r.objective)) : ''}</div>`
     : ''
  const profile=r.reef?`<div class="ct-landform"><img width="660" height="460" alt="" src="/art/soundings/${7605+r.reef}.webp"></div>`:''
  const main = `<div>${hazard(s, r)}<div class="ct-card ct-scene ${abyss ? 'ct-abyss' : tunnel ? 'ct-gates' : 'ct-field'}">
  ${profile}<small>${tags[r.kind]}　 /　${esc(r.tag)}</small><h2>${esc(r.title)}</h2>
  ${tunnel || abyss ? `<div class="ct-corridor">${tunnel ? '<span>入</span>' : ''}${steps}</div>` : ''}
  ${pair(tunnel || abyss ? (r.stage ? '第 ' + r.stage + ' 层' : '入口区') : '现场状态', r.flare ? (r.empty ? '已关闭' : '研究舱开放') : r.caution ? '暂未发现警戒群' : r.open ? '警戒解除' : '警戒中', r.open ? 'ct-good' : 'ct-bad')}
  ${r.clouds?.length ? pair('采集距离上限','1.5 km') : pair(chosen ? esc(chosen.name) : '设施距离', dots(chosen?.gap ?? gap, 3) + ' km')}
  ${r.lab ? labDesk(s,r,chosen) : ''}${labels}${r.clouds?.length?'':localActions(s, chosen?.id || r.object, canLock, r.locked)}${actions}${cargo}
  ${crates && !r.decode ? note('从封存节点列表选择一个目标，接近并锁定后启动分析仪。') : ''}
  ${r.caution ? note('此处可能已有舰船到访，警戒群随时可能抵达。请留意定向扫描并提前准备撤离。', 'caution') : ''}
  ${r.clouds?.length?gasSummary(r):r.kind === 'gas' ? note((r.drift ? '正在采集 · ' + r.drift + ' 秒' : '接近气云至 1.5 km 内并锁定目标') + '　/　剩余 ' + num(r.ore)) + (r.collectors || []).map((c) => pair('高槽 ' + (c.slot + 1) + ' · ' + names(s, c.item), c.seconds ? c.seconds + ' 秒' : '待机', c.seconds ? 'ct-good' : '')).join('') : ''}
  ${r.kind === 'ore' ? note('从总览选择附近矿脉，然后按 2 开采。') : ''}
  </div>${progress}
  <div class="ct-card">
   ${pair(abyss ? '共享时限' : '信号消散', when(s, r.until), abyss ? 'ct-bad' : 'ct-gold')}
   ${abyss ? pair('天气', weather[r.weather]) + pair('边界距离', dots(boundaryGap(r, s.me)) + ' km', boundaryGap(r, s.me) <= 8 ? 'ct-bad' : 'ct-good') + meter(100 - (100 * boundaryGap(r, s.me)) / 65) + note('距出场门 5 km 内才可通过。超出半径 65 km 的边界后会持续受损。', 'alert') : ''}
   ${tunnel ? note('舰体等级上限 ' + gradeSize(r.maxClass) + '，100 km 内使用加速轨道。内部不能直接跃迁至其他房间。') : ''}
  </div>${abyss ? atmosphere(s, r) : ''}</div>`
  const rows = crates ? sealedNodes(s, r) : ''
  const next = `<div class="ct-card">${r.lab && !r.open ? '' : rows}${abyss ? title('储藏舱与提取节点') + holds(s, r) + note('储藏舱需单独击破。回收物资为全队共享的一份，离开本层后不能返回。') : ''}
   ${title(r.ward?.banner ? esc(r.ward.banner) : '警戒与设施', hostile.length + ' 个目标')}
   ${r.ward ? note(esc(r.ward.detail)) : ''}
   ${hostile.map((e) => `<div class="ct-foe">${icon(e.kind, 21)}<span>${esc(e.name)}<small>${dots(e.distance, 1)} km</small></span>${tab('siteAction', '锁定', { id: e.id, kind: 'lock' }, 'small')}${tab('pilot', '选择目标', { id: e.id }, 'small')}</div>`).join('') || note(r.flare ? '保持警觉，守卫可能随时抵达。' : !r.open ? '正在侦测新一批警戒舰。' : '已脱离警戒，请检查可用设施和货舱空间。')}
   ${r.lab && !r.open ? rows : ''}
   ${pads(jump('wing', '机群指令'), jump('cargo', '随舰物资'), !abyss ? modify('其他信号', { signalPane: 'scan' }) : '')}
   ${!abyss ? note('普通星系可通过星图或空间站服务返航。进入虫洞后请查阅航标或扫描新出口。') : note(danger, 'alert')}
 </div>`
  return `<div class="ct-dual">${main}${r.clouds?.length?'<div>'+drawClouds(s,r,localActions)+next+'</div>':r.decode ? puzzle(s, v, r) : next}</div>`
}
const gradeSize = (n) => ['', '小型', '中型', '大型', '旗舰级'][n] || '—'

function deepLine(s, v, q) {
  const lines = s.products.articles.filter((a) => a.branch === 'filament')
  const on = lines.find((a) => q.payload?.[a.id] >= q.seats)
  const route = +field(v, 'lineId', on?.id || lines[0].id)
  const f = lines.find((k) => k.id === route) || lines[0]
  const count = q.payload?.[f.id] || 0,
    tier = f.stats.grade
  const requires = q.seats > 1 && !s.fleet?.code
  const reason =
    q.clearance ||
    (requires
      ? '请先创建或加入舰队，即使单人出发也需要舰队'
      : tier > q.limit
        ? '此地只允许 T0 深渊'
        : count < q.seats
          ? '请将 ' + q.seats + ' 根同型号引线装进货舱'
          : '')
  const cards = (q.traces || [])
    .map(
      (x) => `<div class="ct-card">${title(esc(x.name), when(s, x.until))}
  ${pair('发起人', esc(x.host))}${pair('距离', dots(x.gap) + ' km')}${pair('空余席位', x.seats + ' / ' + x.size)}
  ${pads(tab('traceMove', '接近余迹', { id: x.id }, 'small'), act('加入舰队远征', 'joinAbyss', { ref: x.id, work: { mode: 'accept' } }, 'primary', q.clearance || (x.gap > 5 ? '距离过远' : x.size !== q.seats ? '舰型不匹配' : !x.seats ? '已满' : ''), danger))}
 </div>`,
    )
    .join('')
  return `<div class="ct-dual">
 <div><div class="ct-card ct-scene ct-abyss"><small>深渊航行　 /　3 层　·　20 分钟</small><h2>深渊引线</h2>
 ${pair('当前舰型', esc(vehicleSpec(s.catalog, s.self.class || 0).name))}
 ${pair('编队容量', q.seats ? q.seats + ' 艘同级舰' : '无通行资质')}
 ${pair('入口等级', q.limit ? 'T0 至 T' + q.limit : '仅 T0')}
 ${option(
   v,
   'lineId',
   lines.map((a) => [a.id, 'T' + a.stats.grade + '　' + a.name + '　× ' + (q.payload?.[a.id] || 0)]),
   f.id,
   '深渊引线',
 )}
 ${note(weather[f.stats.weather])}${note(reason, 'caution')}
 ${tier >= q.flagAt ? note('此处激活会触发嫌疑标记。', 'alert') : ''}
 ${pads(learn(f.id, '购买引线'), jump('cargo', '装船'), requires ? go('fleet', '创建舰队') : '', act(q.seats ? '激活 ' + q.seats + ' 根引线' : '当前舰型不能进入', 'abyss', { work: { node: f.id, mode: 'accept' } }, 'primary', reason, danger + ' 将消耗 ' + q.seats + ' 根' + f.name + '。'))}
 </div>${note(danger, 'alert')}<div class="ct-card">${pair('复苏地点',esc(portName(q.ward)))}${pads(jump('clinic','医疗母港',{clinicTab:'ward'},'small'),jump('clinic','查看植入体',{},'small'))}</div></div>
 <div>${cards || empty('附近没有深渊余迹', 'lensHole', '队友激活后，其他成员在 5 km 内通过同一余迹进入。')}
 <div class="ct-card">${title('入口条件')}<p>离开空间站、星门和移动基地所在区域。护卫舰需 3 根同型引线，驱逐舰需 2 根。两者均须组队，单船也可自行创建舰队。符合条件的巡洋舰单独进入，消耗 1 根。战术驱逐舰可进入，战略巡洋舰不可进入。入口保留在原处，返航时注意周围舰船。</p>
 ${pads(go('map', '查找行星', { tab: 'orbits' }), go('fleet', '查看舰队'), modify('回到探测', { signalPane: 'scan' }))}</div></div></div>`
}
function routeCard(s, v, q, paths) {
  const t = paths.find((x) => x.ref === v.clue) || paths.find((x) => x.jumps > 0) || paths[0]
  if (!t) return ''
  const starsInLine = t.route?.map((i) => stars[i]) || []
  const st = vehicleFrame(s.catalog, s.self.class || 0)
  const limit = st.size > t.size
  const name = esc(vehicleSpec(s.catalog, s.self.class || 0).name)
  const titleText = esc(stars[t.sector].name)
  const strip = starsInLine
    .map((x, i) => {
      const state = x.security >= 0.5 ? 'high' : x.security > 0 ? 'low' : 'null'
      const key = i === 0 ? '当前位置' : i === t.jumps ? '目的地' : '第 ' + i + ' 跳'
      return `<div class="ct-stop ${state}">
    <i></i><span>${key}</span><b>${esc(x.name)}</b><em>${x.security.toFixed(1)}</em></div>`
    })
    .join('')
  return `<div class="ct-card ct-clue-map">
 ${title('航路预览', esc(t.code))}<div class="ct-clue-leaf"><small>${esc(t.name)}　·　${t.jumps < 0 ? '航道未连接' : t.jumps + ' 跳'}</small><strong>${titleText}</strong></div>
 ${strip ? ' <div class="ct-stops">' + strip + '</div>' : note('返回常规航区后可预览星门路径。')}
 ${pair(name + ' · ' + gradeSize(st.size), limit ? '舰体超限' : '可通行', limit ? 'ct-bad' : 'ct-good')}
 ${t.from ? pair('线索来源', esc(t.from)) : ''}
 ${t.jumps > 0 ? note('以跳数最少为先，跳数相同时优先避开低安。星图将采用你的导航偏好。') : ''}
 ${limit ? pads(go('ship', '切换舰船', { tab: 'fleet' })) : ''}
 </div>`
}
function pathRow(s, q, t) {
  const here = t.sector === q.realm
  const route = t.jumps < 0 ? '先返回常规航区' : here ? '本地' : t.jumps + ' 跳'
  const guard = t.low < 0.5 && t.jumps > 0
  const progress = Array.from(
    { length: t.parts },
    (_, i) =>
      '<i class="' + (i + 1 < t.stage || t.ready ? 'used' : i + 1 === t.stage ? 'next' : '') + '"></i>',
  ).join('')
  const present = q.room?.id === t.ref
  return `<div class="ct-track">
 <div class="ct-track-head"><span>${esc(t.name)}</span><small>${when(s, t.until, '已失效')}</small></div>
 <div class="ct-track-lane">${progress}<b>${t.stage} / ${t.parts}</b></div>
 ${pair(esc(stars[t.sector]?.name) + ' · ' + route, '安等 ' + Number(t.security).toFixed(1), t.security < 0.5 ? 'ct-bad' : 'ct-good')}
 ${pair(esc(t.code), gradeSize(t.size) + '及以下 · 强度 ' + t.tier)}
 
 ${note(esc(t.goal))}
 ${guard ? note('最短航程需经过安等 ' + Number(t.low).toFixed(1) + ' 的星系。出发前请在星图检查航线。', 'alert') : ''}
 ${pads(modify('预览航程', { clue: t.ref }, 'small'), present ? modify('查看现场', { signalPane: 'local' }, 'primary') : here ? act('跃迁至线索', 'journal', { ref: t.ref }, 'primary', s.self.docked ? '请先离港' : '') : t.jumps < 0 ? jump('soundchart', '查找出口', {}, 'small') : go('map', '规划航线', { item: t.sector }, 'primary'))}
 </div>`
}
function orders(s, v, q) {
  const paths = q.paths || []
  return `<div class="ct-dual"><div class="ct-card">${title('远征线索', paths.length + ' 条')}
 ${paths.map((t) => pathRow(s, q, t)).join('') || empty('暂无追踪坐标', 'relay', '清理战斗异常、未评级区或回收主权勘探站的最后一批资料，都有机会获得线索。')}
 ${note('每站保留 24 小时。未评级线索最长 4 站，可能提前中断。日志坐标仅本人可见，现场舰船仍可被发现。')}
 </div><div>${routeCard(s, v, q, paths)}<div class="ct-card">${title('随舰勘探物资')}
 ${
   rowItems(q.payload)
     .map(([id, n]) => pair(learn(id, names(s, id), 'text small'), '× ' + num(n)))
     .join('') || empty('货舱内没有勘探器材', 'cargo')
 }
 ${pads(jump('cargo', '物资管理'), jump('market', '勘探市场', { group: 'rift' }))}
 </div></div></div>`
}
export function render(s, v, b) {
  const q = s.survey,
    site = orbitOf(s)
  if (!q || q.realm !== realmOf(s.scene.sector.id, site) || q.site !== site)
    return empty('读取本地信号', 'scan')
  const locked = reachKind(q.site) === 11
  const list = {
    scan: '探针阵列',
    gear: '勘探装配',
    local: '现场',
    ...(q.recovery||v.signalPane==='recovery'?{recovery:'残骸 '+(q.recovery?.entries.length||0)}:{}),
    abyss: '深渊',
    trail: '远征',
    moon: '卫星勘探',
    intel: q.recon?.active ? '建筑侦察 · 解析中' : '建筑侦察',
  }
  const view = locked ? 'local' : v.signalPane || (q.recon?.active ? 'intel' : secondary(s, v, q))
  const text = locked
    ? '隔离航区　·　禁止对外跃迁'
    : q.realm >= 4096
      ? skyCaption(q)
      : b.protected
        ? '归航学区'
        : place(q)
  return `<div class="ct-top"><div><strong>${esc(q.name)}</strong><small>${!locked && q.realm >= 4096 ? place(q) + '　' : ''}${text}</small></div>
  ${locked ? '' : chooser(view, list, 'signalPane')}${!locked && (q.realm >= 4096 || q.passages?.length) ? jump('soundchart', '虫洞航图', {}, 'small') : ''}${!locked&&q.realm===6694?jump('soundchart','深空港',{chartMode:'harbor'},'small primary'):''}${tab('refresh', icon('scan', 17) + ' 刷新', {}, 'small')}
 </div>${arrivalTools(s,q)}${optics(s, b)}${q.status ? note(esc(q.status), 'alert') : ''}
 ${view === 'intel' ? watchDesk(s, v, q, puzzle) : view === 'recovery'?recoveryDesk(s,v,q):view === 'moon' ? moonLabs(s, v, q, b) : view === 'gear' ? instruments(s, v, b) : view === 'local' ? roomView(s, v, q) : view === 'abyss' ? deepLine(s, v, q) : view === 'trail' ? orders(s, v, q) : `<div class="ct-probes">${planView(s, v, q, b)}${listView(s, v, q)}</div>`}`
}
export function change(key, el, c) {
  if (key === 'anchorAt') {
    const plan = alignment(c.s, c.v, c.s.survey)
    anchorScan(c.v, plan, plan.worlds[+el.value - 1])
    el.value = '0'
    return
  }
  if (key === 'receiverIndex') {
    c.v.antenna = Number(el.value)
    return
  }
  if (key.startsWith('receiver')) {
    frameEdit(
      c.v,
      alignment(c.s, c.v, c.s.survey),
      key === 'receiverSpan' ? 'range' : +key.at(-1),
      Number(el.value),
      c.refresh,
    )
    return true
  }
  if (key === 'instrument') c.v.product = +el.value
  if (key === 'probe') {
    defaults(c.v)
    c.v.probeId = +el.value
    if (c.v.list === 'mobile') c.v.list = 'all'
    c.v.span = 7
    c.v.zoom = 'all'
  }
}
export function action(cmd, x, c) {
  const { s, v, refresh, route } = c
  const q = s.survey
  if (!q || q.site !== orbitOf(s)) return c.need()
  if (cmd === 'revealHold') {
    const unveil = arrivalOrder(s)
    if (!unveil) return refresh()
    return c.confirm('解除抵达保护', '显形后，附近舰船可以发现并锁定你。本舰将继续停船，交接时间和极化不变。', () => {
      if (!unveil(c.send)) c.need()
    }, '确认显形')
  }
  if (cmd === 'moonCopy') return moonCopy(c)
  if (cmd === 'presetArray') {
    resetArray(v, x.mode)
    return refresh()
  }
  if (cmd === 'resetArray') {
    defaults(v)
    resetArray(v, 'focus')
    v.center = [0, 0, 0]
    v.span = 7
    v.zoom = 'all'
    v.sig = ''
    return refresh()
  }
  if (cmd === 'shut') {
    c.close()
    return
  }
  if(cmd==='supplyApproach'){
   if(!q.room?.spoils||q.room.id!==x.id)return c.need()
   route.interrupt()
   c.send('move',{origin:s.scene.sector.id+1,item:q.site,x:0,y:0,z:0})
   return
  }
  if(cmd==='pickHulk'){
   if(!q.recovery?.entries.some(e=>e.target===x.id))return c.need()
   recoverySelection(v,q.recovery,x.id)
   c.select(x.id)
   return refresh()
  }
  if (cmd === 'siteAction') {
    c.select(x.id)
    if (s.selected === x.id) c.act(x.kind)
    return
  }
  if (cmd === 'outer') {
    if (!x.exit || x.exit[0] !== s.scene.sector.id) return c.need()
    c.close()
    return route.start(x.exit.slice(1), true, null)
  }
  if (cmd === 'traceMove') {
    const a = q.traces?.find((a) => a.id === x.id)
    if (!a) return
    const [x1, y, z] = a.point
    route.interrupt()
    c.send('move', { origin: s.scene.sector.id + 1, item: q.site, x: x1, y, z })
    c.close()
    return
  }
  const r = q.rows?.find((r) => r.code === x.code)
  if (!r) return
  if (cmd === 'hit' || cmd === 'center' || cmd === 'fix') {
    v.sig = r.code
    if (r.percent) v.center = r.point
    if (cmd === 'fix') {
      const p = alignment(s, v, q)
      v.span = Math.max(0, p.slot - 1)
      v.arrayMode = 'focus'
      v.zoom = 'array'
      v.shift = null
    }
    refresh()
  }
}
export function receive(c, m) {
  if (m.type !== 'survey') return
  atMeter(m)
  const { s, v } = c
  if (v.atRealm !== m.realm) {
    defaults(v)
    v.hasGeometry = false
    v.atRealm = m.realm
    v.atSite = -1
    v.center = null
    v.span = 7
    v.zoom = 'all'
    v.sig = ''
    v.list = 'all'
  }
  if (v.atSite !== m.site) {
    v.atSite = m.site
    if (v.signalPane==='intel' || !v.atSiteWasSet && (v.fromOperations && v.signalPane || m.recovery && v.signalPane==='recovery')) {
      // Preserve the explicit destination from the operation desk or
      // overview, even when the current grid has no wreck to select.
    } else if (m.room || m.hole) {
      if (!v.signalPane || v.atSiteWasSet) v.signalPane = 'local'
    } else if (m.recovery) v.signalPane='recovery'
    else if (['local','recovery'].includes(v.signalPane)) v.signalPane = 'scan'
    v.atSiteWasSet = true
  }
  retainRecovery(s,v,m)
  if (!v.hasGeometry && m.geometry?.length && s.products) {
    const { ranges } = selectedProbe(s, v, m),
      slot = ranges.indexOf(m.radius / 1000)
    if (slot >= 0) {
      v.arrayMode = m.focused ? 'focus' : 'spread'
      v.span = slot
      rememberFrame(v, m.geometry, slot)
      v.hasGeometry = true
    }
  }
  if (v.seekCode && m.rows?.length) {
    const row = m.rows.find((r) => r.public && r.code === v.seekCode)
    if (row) {
      v.sig = row.code
      v.center = row.point
      v.list = 'all'
      v.signalPane = 'scan'
    }
    v.seekCode = null
  }
  if(m.done==='chargeProbes' && !m.expires) v.probeId=m.feed?.item
  if (m.done === 'pulse' || m.done === 'launchProbes') {
    v.duration = m.ready ? m.ready - m.time : 0
    v.hasGeometry = true
  }
  if (m.done === 'recall') {
    defaults(v)
    v.hasGeometry = false
    v.center = null
    v.span = 7
    v.zoom = 'all'
  }
  if (['utility','decode','surveyPost','assistPost'].includes(m.done) || (!m.room?.decode && !m.recon?.active)) v.aid = 0
  if (['surveyPost','readPost','assistPost'].includes(m.done)) {
    v.signalPane = 'intel'
    v.intelRecord = ''
  }
  if (m.done === 'moonClear') {
    v.sampleStatus = ''
    v.sampleFile = ''
  }
  if (m.done === 'warp') v.signalPane = 'scan'
}
export function after(c) {
  const { s, v } = c
  lunarGlass(s, document.getElementById('ct-lunarium'))
  const canvas = document.getElementById('ct-sky')
  if (canvas && s.survey?.site === orbitOf(s)) signalMap(canvas, c, s.survey, alignment(s, v, s.survey))
}
