import { vehicleSpec, pilotingPod } from './capspec.js'
import { icon, num, escapeHTML as esc } from './icons.js'
import { beacons, ribbons, payment, lightPlan, hasPassed } from './lightplan.js'

export const km = (m) => (m / 1000).toFixed(m > 99999 ? 1 : 2) + ' km'
export const dist = (m) =>
  Math.abs(m) >= 1000
    ? (m / 1000).toFixed(2) + ' km'
    : Math.abs(m) >= 10
      ? Math.round(m) + ' m'
      : m.toFixed(1) + ' m'
const sign = (m, d = 1) => (Math.abs(m) < 0.0005 ? '' : m > 0 ? '+' : '−') + Math.abs(m).toFixed(d)
export const lightButton = (op, label, cls = '', hint = '') =>
  `<button type="button" class="${cls}" data-lamp="${op}"${hint ? ' title="' + esc(hint) + '" aria-label="' + esc(hint) + '"' : ''}>${label}</button>`
const lamp = (i) => '0' + (i + 1)
const limit = (g) => (g.max ? num(g.min) + '–' + num(g.max) + ' m/s' : '≥ ' + num(g.min) + ' m/s')
const inscription = [
  ['全推力通过蓝灯，估计滑行距离。', '看下方的预计停点，接近金线时按空格断推。'],
  ['先以全推力通过第一道灯。', '通过后约 1 秒降到 45%，让速度在第二道灯前落入指定范围。'],
  ['起步时自动启动六秒增压。', '增压结束仍有余速。看预计停点，决定什么时候断推。'],
]
export function lightIntro(s, index) {
  if (pilotingPod(s)) return '<article class="lc-start"><h1>港外试航</h1><p>请换乘一艘舰船再参加试航。</p></article>'
  const d = s.brief.stats.drive,
    plan = lightPlan(d, index)
  const book = s.brief.career.lightsBook || []
  const selected = book[index]
  const costs = plan.cost ? `消耗 ${num(plan.cost)} 能量` : '常规推力'
  const h = vehicleSpec(s.catalog, s.self.class || 0)
  const budget = h.line
    ? Math.max(1050, Math.ceil((16200 / h.speed + 14 * h.drive.mass * h.drive.inertia * 1e-6) / 0.2))
    : 1050
  const reward = payment[index]
  const data = plan.gates.filter((g) => g.mark)
  const tape = data
    .map((g, i) => [lamp(i) + ' 号灯', km(g.mark), limit(g)])
    .concat([['停船线', km(plan.target), '0 m/s']])
  return `<article class="lc-start">
 <div class="lc-club"><span>星港引航局</span><em></em>操舰考核</div>
 <h1>港外试航</h1>
 <div role="group" class="lc-lessons" aria-label="试航科目">${beacons.map((name, i) => `<button type="button" data-lamp="course${i}" aria-pressed="${i === index}"><span>${lamp(i)}</span> ${name}${book[i]?.steps ? ' ✓' : ''}</button>`).join('')}</div>
 <div class="lc-text"><b>${inscription[index][0]}</b> ${inscription[index][1]}</div>
 <div class="lc-table">${tape.map(([a, b, c]) => `<div><span>${a}</span><b>${b}</b><strong>${c}</strong></div>`).join('')}</div>
 <div class="lc-pay"><span>按停点偏差授标</span> <strong>最高 ${num(reward)} CR</strong></div>
 <div class="lc-badges">${[
   [3, 140],
   [2, 460],
   [1, 1100],
 ]
   .map(([idx, m]) => `<span class="lc-band${idx}"><b>${ribbons[idx]}</b> ±${num(m)} m</span>`)
   .join('')}</div>
 <p class="lc-record">${selected?.steps ? '最佳　' + esc(s.catalog.hulls[selected.hull].name) + '　' + sign(selected.mm / 1000, 2) + ' m　·　' + (selected.steps / 5).toFixed(1) + ' s' : '成绩以实船停稳为准。每科只补发更高档的差额。'}</p>
 <div class="lc-startbar">${lightButton('go', '全推力出发', 'lc-gold')}<span><strong>${costs}</strong><small data-ll="ready">在当前船位起步</small></span></div>
 <footer>限时 ${Math.floor(budget / 5)} 秒。转向或收油后再推进将取消成绩。预计超出 2.2 km 时自动断推。周围舰船照常活动。</footer>
 </article>`
}

export function lightFlight(r) {
  const gates = r.gates.filter((g) => g.mark)
  const lamps = gates
    .map(
      (g, i) => `<div class="lc-lamp" data-lamp-check="${i}">
 <i>${lamp(i)}</i><span>${limit(g)}<small>${km(g.mark)}</small></span>
 <b data-ll="through${i}">等待</b></div>`,
    )
    .join('')
  return `<aside class="lc-lamps">${lamps}</aside>
 <section class="lc-title">
 <span>${beacons[r.index]}　/　${km(r.target)}</span><b data-ll="instruction"></b><small data-ll="explain"></small></section>
 <section class="lc-helm">
 <div class="lc-firstrow">
   <div><span>实速　m/s</span><b data-ll="speed"></b></div>
   <div><span data-ll="ETA"></span><b data-ll="seconds"></b></div>
   <div><span data-ll="projection">现在断推 · 偏差</span><b data-ll="error"></b></div>
 </div>
 <div class="lc-ruler"><canvas aria-label="航程尺。船位用青色，停点预测用白色，目的地用金色。"></canvas></div>
 <div class="lc-legend">
 <span><i></i>已飞 <b data-ll="over"></b></span><span><i></i>预计停点 <b data-ll="predicted"></b></span><span><i></i>停船线 <b>${km(r.target)}</b></span>
 </div>
 <div class="lc-steps">
 <b data-ll="power"></b>
 ${[25, 45, 75, 100].map((n) => lightButton('trim' + n, n + '%', '', '设置 ' + n + '% 推力')).join('')}
 ${lightButton('cut', '收油 <kbd>空格</kbd>', 'lc-cut lc-gold')}
 </div>
 </section>`
}

export function lightDebrief(r, personal) {
  const valid = r.stage === 'finish'
  const err = r.at / 1000 - r.target
  const v = (label, val) => `<div><span>${label}</span><b>${val}</b></div>`
  const info = r.gates
    .map((g, i) => {
      if (!g.mark) return ''
      const s = r.through?.[i]
      return `<p><span>${lamp(i)} 号灯 · ${limit(g)}</span><strong class="${hasPassed(g, s) ? 'lc-ok' : 'lc-miss'}">${s ? num(s) + ' m/s' : '未通过'}</strong></p>`
    })
    .join('')
  const last = r.prev || personal
  const note = valid ? (err < 0 ? '还差 ' : '超过 ') + dist(Math.abs(err)) : '本轮未计分'
  return `<section class="lc-debrief">
 <div class="lc-debrief-top">
 <span>${beacons[r.index]}　·　${esc(r.note || '结束')}</span><strong class="lc-band${r.medal || 0}">${valid ? ribbons[r.medal || 0] : '试航中止'}</strong>
 </div>
 <div class="lc-score"><b>${valid ? sign(err, 2) + ' m' : '—'}</b><span>${r.reward ? '+' + num(r.reward) + ' CR' : note}</span></div>
 <div class="lc-facts">
 ${v('断推位置', r.cut ? km(r.cutAt / 1000) : '—')}${v('断推速度', r.cut ? num(r.cutSpeed) + ' m/s' : '—')}${v('滑行距离', r.cut ? dist((r.at - r.cutAt) / 1000) : '—')}${v('滑行时长', r.cut ? ((r.steps - r.cut) / 5).toFixed(1) + ' s' : '—')}
 </div>
 <div class="lc-finish-lines">${info}</div>
 <p class="lc-remedy">${valid ? '目标 ' + km(r.target) + '　·　实际 ' + km(r.at / 1000) + '　·　' + (r.steps / 5).toFixed(1) + ' s' : '回到驾驶舱查看当前指令。'}
 ${last?.steps && !r.better ? '　最佳 ' + sign(last.mm * 0.001, 2) + ' m' : ''}</p>
 <div class="lc-again">${lightButton('back', '选择科目')}${valid && r.cut ? lightButton('trace', '航速记录') : ''}${lightButton('again', '再飞一次', 'lc-gold')}</div>
 </section>`
}

export function lightShell() {
  return `<header>
 <div>${icon('boost', 24)}<div><b data-ll="departure"></b><span data-ll="ship"></span></div></div>
 <section role="group" class="lc-camera" aria-label="观察视角">
 ${lightButton('lens-track', '跟随')}${lightButton('lens-flank', '侧视')}${lightButton('lens-free', '自由')}
 </section>
 <div>${lightButton('quiet', icon('focus', 16), '', '净景 [H]')}${lightButton('exit', '返回 <kbd>Esc</kbd>')}</div>
 </header>
 <div class="lc-pilot" data-ll="content"></div>
 <aside class="lc-energy" aria-label="舰船状态"><span data-ll="energy"></span><span data-ll="shield"></span><span data-ll="hull"></span></aside>
 <div class="lc-system" data-ll="system" role="status" aria-live="polite"></div>`
}
