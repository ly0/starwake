import { escapeHTML as esc, icon } from './icons.js'
import { courses, volume, metre, academyHref, practiceHref } from './millcourse.js'

const tagLine = {
  core: '开启工业核心',
  ore: '启动矿石压缩机',
  feed: '启用第二台压缩机',
  pack: '压缩本舰货单',
  wait: '等待队友结算',
  saved: '三舰作业结束',
}
const money = (n) => n.toLocaleString('zh-CN')
function guide(s, lesson) {
  const d = lesson.foundry
  const phase = lesson.phase
  const active = (id) => s.products.articles[id - 5000]
  const name = (k) => esc((k < 5000 ? s.catalog.goods[k] : active(k)).name)
  const host = lesson.crew[d.platform]
  const hint = {
    core: '在工业核心下点「启动一轮」。本轮消耗 ' + money(d.perCycle) + ' 份重水。推进将锁定，仍会惯性滑行。',
    ore: '在矿石压缩机下点「启动一轮」。队友会提交自己的矿石，不用转交货物。',
    feed: '启动「' + name(d.unit[2]) + '」，让编队同时处理两类原料。',
    pack: '切到「批量压缩」，选「矿物舱」和「选择可用原料」，核对体积后点「批量压缩」确认。',
    wait: '本舰货单已完成。保持设备运转，等待队友交单。',
    saved: '所有货单均已核销。成品留在各自的矿物舱内。',
  }[phase]
  const people = lesson.crew
    .map((q, i) => {
      const loads = d.orders.filter((x) => x.seat === i)
      const done = loads.every((x) => x.units === x.packed)
      const state = loads.length ? (done ? '已完成' : i === 0 ? '本舰货单' : '等待结算') : '提供服务'
      return `<section data-seat="${i}" data-settled="${done}"><h4>${esc(q.name)}<small>${state}</small></h4>
     <div>${esc(s.catalog.hulls[q.hull].name)} · ${i === d.platform ? '工业平台' : '距平台 ' + metre(d.distance[i])}</div>
     ${loads.map((x) => `<p>${name(x.item)}<b>${money(x.packed)} / ${money(x.units)}</b></p>`).join('')}</section>`
    })
    .join('')
  return `<section id="millTutor" class="ss-room" data-phase="${phase}">
   <header>熔潮工场 <span>${lesson.completed} / ${lesson.total}</span></header>
   <h3>${tagLine[phase]}</h3>
   <p aria-live="polite">${hint}</p>
   <div class="mc-stages">${d.unit.map((id, i) => `<span data-on="${d.active[i]}" title="${name(id)}">${['核心', '矿石', courses.find((f) => f.role === active(id).role)?.label || '副机'][i]}</span>`).join('')}</div>
   <div class="mc-network"><b>${esc(host.name)} · ${metre(d.range)}</b>　<span>余 ${money(d.fuel)} 份重水</span></div>
   ${people}
   <footer>编队节省 <b>${volume(d.saved)}</b></footer>
 </section>`
}

export function millDesk(s, connect, release, access, code, params) {
  const miner = params.get('seat') === 'miner'
  const feed = courses.find((x) => x.key === (params.get('feed') || 'gas'))
  const url = academyHref(code, miner, feed?.key || 'gas')
  document.documentElement.classList.add('in-clinic', 'in-mill')
  const tag = document.createElement('section')
  tag.id = 'clinicTag'
  tag.innerHTML = `<button type="button" aria-keyshortcuts="Shift+F" title="打开采矿与压缩 [Shift+F]">${icon('quarry', 17)}<span>打开作业台</span><time>准备中</time></button><a aria-label="返回演练机库" href="${url}">${icon('close', 14)}</a>`
  const button = tag.querySelector('button')
  button.disabled = true
  button.onclick = access
  document.body.appendChild(tag)
  let lesson,
    choice,
    offline = false,
    finished = false
  function lost(reason) {
    if (offline || finished) return
    offline = true
    const overlay = document.getElementById('disconnected')
    overlay.hidden = false
    overlay.innerHTML = `<p></p><a class="btn" href="">重新演练</a><a class="btn" href="${url}">返回机库</a>`
    overlay.querySelector('p').textContent = reason || '本次演练已结束。关闭后不会保留演练货物。'
    overlay.querySelector('a').href = location.href
  }
  function begin(catalog) {
    const hull = catalog.hulls.findIndex((x) => x.code === code)
    if (hull < 150 || hull > 155 || !feed) return lost('请选择有效的工业舰和原料')
    choice = { op: 'practice', mode: 's2', item: hull, value: miner ? 1 : 0, charge: feed.feed }
    connect()
  }
  function summary() {
    finished = true
    const d = lesson.foundry
    const mine = d.orders.filter((o) => o.seat === 0)
    const units = (lines) => money(lines.reduce((a, x) => a + x.packed, 0)) + ' 份'
    const result = document.createElement('dialog')
    result.id = 'clinicReport'
    result.setAttribute('aria-labelledby', 'clinicResult')
    result.innerHTML = `<section class="cr-lead">
    <div>${icon('quarry', 19)} 熔潮工场　/　演练报告</div>
    <h2 id="clinicResult">编队货单全部完成</h2>
    <p>${miner ? '你使用了队友的工业平台。' : '两艘驳船已使用你的压缩机。'}压缩品均留在原船，未转交原料。</p>
   </section>
   <dl>
    <div><dt>本舰加工</dt><dd>${units(mine)}</dd></div>
    <div><dt>本舰节省</dt><dd>${volume(mine.reduce((a, x) => a + x.litres, 0))}</dd></div>
    <div><dt>编队合计</dt><dd>${units(d.orders)}</dd></div>
    <div><dt>编队节省</dt><dd data-total="${d.saved}">${volume(d.saved)}</dd></div>
   </dl>
   <small>${code} · 服务半径 ${metre(d.range)}。演练舱位已释放。</small>
   <footer><a href="${url}">返回机库</a><a href="${practiceHref(code, miner, feed.key)}">再试一次</a>
   <a href="${practiceHref(code, !miner, feed.key)}">${miner ? '驾驶工业舰' : '驾驶驳船'} →</a></footer>`
    document.body.appendChild(result)
    result.addEventListener('cancel', (e) => e.preventDefault())
    setTimeout(() => {
      result.showModal()
      release()
    }, 1050)
  }
  function refresh() {
    if (offline || finished || !lesson || !s.me || !s.self || !s.fleet?.code) return
    button.disabled = false
    const n = lesson.completed + ' / ' + lesson.total
    const time = tag.querySelector('time')
    if (time.textContent !== n) time.textContent = n
    const msg = '作业台 · ' + tagLine[lesson.phase]
    const label = button.querySelector('span')
    if (label.textContent !== msg) label.textContent = msg
    if (lesson.phase === 'saved') summary()
  }
  return {
    begin,
    hello: () => choice,
    lost,
    refresh,
    guide: () => (lesson && s.products ? guide(s, lesson) : ''),
    receive(v) {
      if (!v.foundry) return lost('当前试玩服不支持工业演练')
      lesson = v
      refresh()
    },
  }
}
