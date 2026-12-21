import { wingCoach } from './wingcoach.js'
import { at, readings, remaining, clockText } from './shipdevices.js'
import { aidStops } from './aidcamera.js'
import { icon } from './icons.js'
import { kinds } from './aidlog.js'
import { forgeStops } from './forgecamera.js'
import { millDesk } from './foundrytutor.js'

const params = new URLSearchParams(location.search)
const requested = params.get('practice')
export const practicing = requested !== null
const challenge = params.get('timed') === '1'
const byId = (id) => document.getElementById(id)
const change = (el, txt) => {
  if (el.textContent !== txt) el.textContent = txt
}
const slots = { shield: 1, armor: 2, hull: 3, power: 4 }
const pad = (n) => String(n).padStart(2, '0')
const clock = (n) => Math.floor(n / 60) + '∶' + pad(n % 60)
const node = (tag, id, content) => {
  const el = document.createElement(tag)
  el.id = id
  el.innerHTML = content
  return el
}

export function clinicDesk(s, connect, release, access, openWing) {
  if (requested === 'wing') return wingCoach(s,connect,openWing)
  if (forgeStops(requested)) return millDesk(s, connect, release, access, requested, params)
  document.documentElement.classList.add('in-clinic')
  const tag = node(
    'section',
    'clinicTag',
    `<button type="button" aria-controls="aidwatch" title="显示支援监看窗 [Shift+J]">${icon('rescue', 17)}<span>演练 · 潮线救援</span><time>准备中</time></button><a title="返回演练机库" aria-label="返回演练机库" href="./clinic.html">${icon('close', 14)}</a>`,
  )
  document.body.appendChild(tag)
  const guide = node(
    'section',
    'clinicGuide',
    `<div><b>潮线救援</b><span></span><time></time><a href="./clinic.html">退出</a></div>
    <p aria-live="polite"></p><i></i>`,
  )
  const watch = byId('aidwatch')
  watch.dataset.storage = 'swExercise.'
  const pair = watch.querySelector('[data-aw=fleet]')
  pair.removeAttribute('data-aw')
  pair.dataset.act = 'pair'
  pair.title = '双舰同框 [Shift+V]'
  pair.setAttribute('aria-label', pair.title)
  pair.innerHTML = '双舰同框 ' + icon('fleet', 13)
  watch.querySelector('.aw-content').prepend(guide)
  const title = guide.querySelector('b'),
    prompt = guide.querySelector('p'),
    count = guide.querySelector('span')
  const stopwatch = guide.querySelector('time')
  const url = './clinic.html#' + (aidStops(requested) ? requested : 'FA-11') + (challenge ? '/timed' : '')
  tag.querySelector('a').href = guide.querySelector('a').href = url
  tag.querySelector('button').onclick = () => s.aidWatch.open()
  let lesson,
    started = false,
    disconnected = false,
    finished = false,
    choice
  function begin(catalog) {
    const index = catalog.hulls.findIndex((x) => x.code === requested)
    if (!aidStops(requested) || index < 180 || index > 185) return lost('演练舰型无效，请返回机库重新选择。')
    choice = { op: 'practice', mode: 's2', item: index, value: Number(challenge) }
    connect()
  }
  function lost(message) {
    if (disconnected || finished) return
    disconnected = true
    const overlay = byId('disconnected')
    overlay.hidden = false
    overlay.innerHTML = '<p></p><a class="btn" href="">重新演练</a><a class="btn">返回机库</a>'
    overlay.querySelector('p').textContent = message || '演练已关闭，训练世界已经释放。'
    overlay.querySelector('a').href = location.href
    overlay.querySelector('a:last-child').href = url
  }
  function summary(v) {
    if (finished) return
    finished = true
    const win = v.phase === 'saved'
    const result = node(
      'dialog',
      'clinicReport',
      `
      <section class="cr-lead">
        <div>${icon('rescue', 19)} 星槎救援队　/　演练报告</div>
        <h2 id="clinicResult">${win ? '护航编队脱险' : '救援时间已到'}</h2>
        <p>${win ? '雁回与飞霜都已恢复航行能力。' : '下次可同时锁定两艘友舰，优先启动在周期结束时生效的装甲和结构维修。'}</p>
      </section>
      <dl>
       <div><dt>有效支援</dt><dd>${v.completed} / ${v.total}</dd></div>
       <div><dt>恢复防护</dt><dd>${v.repaired.toLocaleString('en-US')} HP</dd></div>
       <div><dt>供电</dt><dd>${v.pulses} 次</dd></div>
       <div><dt>用时</dt><dd>${clock(v.elapsed)}</dd></div>
      </dl>
      <small>演练结果只在本页显示。舰船与燃料均由学院提供。</small>
      <footer><a href="${url}">返回机库</a><a href="/?practice=${requested}${challenge ? '&timed=1' : ''}">再试一次</a>
      ${!challenge && win ? `<a href="/?practice=${requested}&timed=1">挑战 90 秒</a>` : '<a href="/?pilots=1">选择驾驶员</a>'}</footer>`,
    )
    result.setAttribute('aria-labelledby', 'clinicResult')
    result.addEventListener('cancel', (ev) => ev.preventDefault())
    document.body.appendChild(result)
    // Keep the final pulse visible, then give the training slot back.
    // The debrief is local and remains available until the pilot leaves.
    setTimeout(() => {
      result.showModal()
      release()
    }, 1050)
  }
  function guidance(v) {
    const choices = v.tasks?.filter((x) => !x.done) || []
    let t = choices.find((x) => v.crew[x.seat].id === s.selected) || choices[0]
    if (v.phase === 'core')
      return ['启动分诊', '点下方 F1 分诊，在设备页选择「启动一轮」并确认。分诊期间本舰不能推进。']
    if (v.phase === 'saved') return ['施救完成', '两艘友舰都已康复，正在汇总支援记录。']
    if (v.phase === 'timeout' || !t) return ['演练结束', '正在汇总支援记录。']
    const patient = v.crew[t.seat]
    const slot = slots[t.kind],
      label = kinds.get(t.kind)[0],
      topic = patient.name + ' · ' + label
    const run = at(s, slot)
    const numbers = 'F' + (slot + 1)
    if (run && run.target === patient.id) {
      return [
        topic,
        (t.kind === 'armor' || t.kind === 'hull' ? '维修将在周期末结算' : '设备运转中') +
          '，剩余 ' +
          clockText(remaining(run)) +
          '。' +
          (choices.length > 1 ? '可同时支援另一艘。' : ''),
      ]
    }
    if (!s.pinned(patient.id))
      return [
        topic,
        s.acquiring(patient.id)
          ? '正在锁定，等待准星变亮。接手广播不会自动启动设备。'
          : '点「' + patient.name + '」右侧的准星锁定。也可按住 ⌘ 或 Ctrl 点击舰名。',
      ]
    if (s.selected !== patient.id)
      return [topic, '已锁定，点「' + patient.name + '」切换目标，然后点下方 ' + numbers + '。']
    if (run) return [topic, '等待 ' + numbers + ' 结束当前周期。']
    const info = readings(s)
    if (
      info?.target !== patient.id ||
      !info.locked ||
      !info.slots?.find((u) => u.slot === slot)?.service?.applied
    )
      return [topic, '已锁定，正在同步设备数据。']
    return [
      topic,
      '点击下方 ' +
        numbers +
        ' ' +
        label +
        '。' +
        (t.kind === 'armor' || t.kind === 'hull' ? '保持锁定直到本轮结束。' : '支援在周期开始时生效。'),
    ]
  }
  function refresh() {
    if (!lesson || !s.self || !s.scene || !s.fleet?.code || disconnected || finished) return
    if (!started) {
      started = true
      s.aidWatch.open()
    }
    const v = lesson
    pair.disabled = !v.crew.slice(1).some((q) => q.id === s.selected)
    const [heading, body] = guidance(v)
    const limit = v.duration ? v.duration - v.elapsed : v.elapsed
    change(title, heading)
    change(prompt, body)
    change(count, v.completed + '/' + v.total)
    change(stopwatch, clock(limit))
    change(tag.querySelector('time'), v.completed + '/' + v.total + ' · ' + clock(limit))
    guide.style.setProperty('--complete', (v.completed * 100) / v.total + '%')
    guide.classList.toggle('alarm', !!v.duration && limit <= 15)
    if (v.phase === 'saved' || v.phase === 'timeout') summary(v)
  }
  return {
    begin,
    hello: () => choice,
    lost,
    refresh,
    receive(v) {
      lesson = v
      refresh()
    },
  }
}
