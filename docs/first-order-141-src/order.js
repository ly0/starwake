'use strict'
const $ = (k) => document.getElementById(k)
const { chapters, products, hulls, goods, captions } = JSON.parse($('data').textContent)
const names = Object.values(products)
const list = (n, m = 1) => Array.from({ length: n }, (_, i) => i + m)
const pretty = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
const label = (n) => String(n).padStart(2, '0')
const clock = (n) => label(Math.floor(n / 60)) + ':' + label(Math.floor(n % 60))
const options = (id, items, val, desc = String, key = (x) => x) => {
  const el = $(id)
  el.replaceChildren(...items.map((o) => new Option(desc(o), key(o))))
  if (val != null) el.value = val
}
const sec = (n) => (n < 60 ? n + ' 秒' : Math.floor(n / 60) + ' 分 ' + (n % 60) + ' 秒')
const grades = ['0 级', 'I', 'II', 'III', 'IV', 'V']
const movie = $('movie')
const track = movie.querySelector('track')
const subtitles = URL.createObjectURL(new Blob([captions], { type: 'text/vtt' }))
track.src = subtitles
window.addEventListener('pagehide', (e) => {
  if (!e.persisted) URL.revokeObjectURL(subtitles)
})
let current = -1
chapters.forEach(([start, short], i) => {
  const b = document.createElement('button')
  b.innerHTML = `<time>${clock(start)}</time><strong>${short}</strong>`
  b.addEventListener('click', () => {
    movie.currentTime = start
    follow()
    movie.play().catch(() => {
      $('hint').textContent = '浏览器未能播放视频，请点「下载 MP4」用本机播放器打开。'
    })
  })
  $('cuts').append(b)
})
function follow() {
  const n = Math.max(
    0,
    chapters.findLastIndex(([start]) => start <= movie.currentTime + 0.005),
  )
  if (n === current) return
  current = n
  Array.from($('cuts').children).forEach((button, i) => button.setAttribute('aria-current', String(i === n)))
  $('now').textContent = chapters[n][1]
  $('hint').textContent = chapters[n][2]
}
movie.addEventListener('timeupdate', follow)
movie.addEventListener('seeked', follow)
movie.addEventListener('loadedmetadata', () => {
  $('length').textContent = clock(movie.duration)
})
follow()
const gauges = [
  'CPU 余量',
  '栅格余量',
  '静态质量',
  '推进质量',
  '对齐时间',
  '巡航速度',
  '加力峰值',
  '货舱容量',
]
const units = ['tf', 'MW', 't', 't', 's', 'm/s', 'm/s', 'm³']
let gear,
  unfolded = false,
  materials = []
function draw() {
  const v = gear.fit[+$('ship').value][+$('grade').value]
  $('mount').textContent = hulls[+$('ship').value] + (v.label ? '　/　' + v.label : '')
  $('where').textContent = v.prev || '无兼容槽位'
  $('readouts').hidden = !v.after
  $('readouts').innerHTML = (v.after || [])
    .map((n, i) => {
      const prev = v.before[i]
      const color = n === prev ? '' : n > prev !== [2, 3, 4].includes(i) ? 'ok' : 'warn'
      return `<div><span>${gauges[i]}</span><small>${n === prev ? '保持' : pretty(prev) + ' →'}</small><b class="${color}">${pretty(n)}</b> <em>${units[i]}</em></div>`
    })
    .join('')
  $('condition').textContent = v.warning || '符合装舰技能和装配资源要求'
  $('condition').className = v.warning ? 'warn' : 'ok'
}
function display() {
  $('model').src = '../web/' + (unfolded ? gear.art.open : gear.art.whole)
  $('model').alt = gear.name + (unfolded ? '拆解图' : '成品图')
  $('caption').textContent = unfolded ? '复原' : '拆解'
  $('inspect').setAttribute('aria-pressed', String(unfolded))
}
function desc(p) {
  const r = p.plan
  const runs = '一份副本可制造 ' + r.runs + ' 件。'
  const basis = products[r.base]?.name
  const base = basis ? '每件另需 ' + basis + ' 一件。' : ''
  if (r.source === 'original') return '原件可反复使用，购买费用 ' + pretty(r.price) + ' CR。每批最多 25 件。'
  if (r.source === 'loyalty')
    return p.corp + ' 的副本兑换价为 ' + r.lp + ' LP 和 ' + pretty(r.price) + ' CR。' + runs + base
  if (r.source === 'adaptation')
    return '改良消耗 ' + basis + ' 副本一次和 2 份残骸零件，工位费 120 CR。' + runs + base
  return (
    '发明消耗 ' +
    basis +
    ' 副本一次和 1 份光子回路，工位费 450 CR。成功得到 ME 2% 和 TE 4% 的副本。' +
    runs +
    base
  )
}
function loadGear(id) {
  gear = products[id]
  const g = gear,
    r = g.plan
  $('gear').value = id
  $('tag').textContent = g.slot + ' · ' + g.category
  $('code').textContent = 'Nº ' + String(id).padStart(3, '0')
  $('title').textContent = g.name
  $('volume').textContent =
    '装箱 ' + g.volume + ' m³　·　' + (g.cal ? '校准 ' + g.cal : 'CPU ' + g.cc + ' tf　/　' + g.pg + ' MW')
  display()
  const specs = [
    ['装舰技能', g.train],
    ['制造技能', r.skill ? '装配工艺 ' + grades[r.skill] : '无额外要求'],
    [g.corp ? g.corp + ' 成品' : '供应处成品', (g.corp ? g.lp + ' LP + ' : '') + pretty(g.price) + ' CR'],
  ]
  $('specs').innerHTML = specs.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')
  $('siblings').hidden = g.variants.length <= 1
  $('siblings').innerHTML = g.variants
    .map((n) => {
      const p = products[n],
        variant = p.corp
          ? p.name.split(' · ')[0]
          : p.plan.source === 'original'
            ? p.edition === 'one'
              ? '基础 I'
              : p.name
            : p.plan.source === 'invention'
              ? '科技 II'
              : p.name.split('型')[0] + '型'
      return `<button data-id="${n}" title="${p.name}" aria-label="${p.name}" aria-current="${n === g.id}"><img src="../web/${p.art.whole}" alt="">${variant}</button>`
    })
    .join('')
  document
    .querySelectorAll('#shortcuts button')
    .forEach((b) => b.setAttribute('aria-current', String(+b.dataset.id === g.id)))
  draw()
  $('costTitle').textContent = g.name + '　·　买还是造'
  $('source').textContent = desc(g)
  const max = r.runs || 25
  const fixed = r.source !== 'original',
    advanced = r.source === 'invention'
  options('batch', list(max), Math.min(max, +$('batch').value || 2), (n) => n + ' 件')
  options('me', fixed ? [advanced ? 2 : 0] : list(11, 0), null, (n) => n + '%')
  options('te', fixed ? [advanced ? 4 : 0] : list(11, 0).map((n) => n * 2), null, (n) => n + '%')
  $('me').disabled = $('te').disabled = fixed
  options('maker', list(6 - r.skill, r.skill), r.skill, (n) => (n ? grades[n] : '0 级'))
  materials = r.lines.map(([k, u]) => ({ ...goods[k], per: u }))
  if (r.base)
    materials.push({ name: products[r.base].name, price: products[r.base].price, stock: Infinity, per: 1 })
  resetBill()
}
function resetBill() {
  $('peer').value = ''
  $('lots').value = '1'
  $('lines').innerHTML = materials
    .map(
      (m, i) => `<div class="grid"><span>${m.name}</span><span id="need${i}"></span>
 <input aria-label="${m.name}库存" type="number" min="0" max="1000000" value="0" inputmode="numeric" id="owned${i}" required>
 <input aria-label="${m.name}单价" type="number" min="1" max="1000000" value="${m.price}" inputmode="numeric" id="price${i}" required>
 <b id="pay${i}"></b></div>`,
    )
    .join('')
  bill()
}
function bill() {
  const r = gear.plan,
    n = +$('batch').value,
    me = +$('me').value,
    te = +$('te').value,
    rank = +$('maker').value
  const fee = r.fee * n
  const seconds = Math.ceil((r.seconds * n * (100 - te) * (100 - rank * 7)) / 10000)
  $('fee').innerHTML = `<span>工位费　${pretty(fee)} CR</span><span>制造工时　${sec(seconds)}</span>`
  let cash = fee,
    full = fee,
    invalid = false
  const lack = []
  for (const [i, m] of materials.entries()) {
    const units = Math.max(n, Math.ceil((n * m.per * (100 - me)) / 100))
    $('need' + i).textContent = units
    const store = $('owned' + i),
      rate = $('price' + i)
    if (!store.validity.valid || !rate.validity.valid) {
      invalid = true
      $('pay' + i).textContent = '—'
      continue
    }
    const missing = Math.max(0, units - store.valueAsNumber)
    const debit = missing * rate.valueAsNumber
    if (units > m.stock) lack.push(m.name)
    $('pay' + i).textContent = pretty(debit)
    cash += debit
    full += units * rate.valueAsNumber
  }
  if (invalid || !$('peer').validity.valid) {
    $('book').textContent = '请检查标出的数量或单价。可用 0 到 1,000,000 的整数填写库存，单价从 1 CR 起。'
    $('bars').replaceChildren()
    $('extra').textContent = ''
    $('take').textContent = '等待有效输入'
    return
  }
  const peer = $('peer').valueAsNumber,
    limit = +$('lots').value
  const isPeer = !!peer && (gear.corp || peer <= gear.price)
  const fromPeer = isPeer ? Math.min(limit, n) : 0
  const fromStation = gear.corp ? 0 : n - fromPeer
  const short = n - fromPeer - fromStation
  const total = fromPeer * (peer || 0) + fromStation * gear.price
  const parts = []
  if (fromPeer) parts.push('玩家 ' + fromPeer + ' 件 × ' + pretty(peer))
  if (fromStation) parts.push('供应处 ' + fromStation + ' 件 × ' + pretty(gear.price))
  if (short) parts.push('现货缺 ' + short + ' 件')
  $('book').textContent = parts.join('　+　') + (peer && !isPeer ? '。供应处单价更低。' : '')
  const max = Math.max(cash, full, total)
  $('bars').innerHTML = [
    ['制造现付', cash],
    ['重购材料并制造', full],
    ['成品直购', short ? null : total],
  ]
    .map(
      ([name, value]) =>
        `<div class="stat"><div>${name}<b>${value == null ? '缺货' : pretty(value)}</b></div><span><i style="width:${(100 * value) / max}%"></i></span></div>`,
    )
    .join('')
  $('take').textContent = short
    ? '现货不足整批'
    : full === total
      ? '两种成本相同'
      : (total < full ? '直购' : '制造') + '可省 ' + pretty(Math.abs(total - full)) + ' CR'
  $('take').className = short ? 'gold' : 'ok'
  const remarks = []
  if (cash < full) remarks.push('已动用库存价值 ' + pretty(full - cash) + ' CR。')
  remarks.push('仅比较整批成品与材料重购加工位费。')
  if (lack.length) remarks.push(lack.join('、') + '超出样本站供应量，差额仅作参考。')
  if (gear.corp)
    remarks.push('成品也可另用 ' + pretty(n * gear.lp) + ' LP 和 ' + pretty(n * gear.price) + ' CR 兑换。')
  if (r.source === 'original' && !me && !te)
    remarks.push('第一次买原件并自造，本批现金支出 ' + pretty(cash + r.price) + ' CR。')
  $('extra').textContent = remarks.join('')
}
function filter(jump) {
  const text = $('search').value.toLowerCase().trim()
  const rows = names.filter(
    (p) =>
      !text ||
      [p.name, p.slot, p.category, p.corp, p.train, String(p.id).padStart(3, '0')].some((t) =>
        t.toLowerCase().includes(text),
      ),
  )
  const keep = rows.some((p) => p.id === gear?.id)
  const id = jump ?? (keep ? gear.id : rows[0]?.id)
  $('matches').textContent = '装备　' + rows.length + ' / ' + names.length
  $('notFound').hidden = !!rows.length
  $('gear').disabled = !rows.length
  options(
    'gear',
    rows,
    id,
    (p) => p.name,
    (p) => p.id,
  )
  if (id && (!keep || id !== gear?.id)) loadGear(id)
}
function jump(id) {
  $('search').value = ''
  filter(id)
}
for (const k of ['shortcuts', 'siblings']) {
  $(k).addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (b) jump(+b.dataset.id)
  })
}
$('search').oninput = () => filter()
$('clear').onclick = () => jump(gear.id)
$('gear').onchange = () => loadGear(+$('gear').value)
$('ship').onchange = $('grade').onchange = draw
$('inspect').onclick = () => {
  unfolded = !unfolded
  display()
}
for (const key of ['batch', 'maker', 'me', 'te', 'lots']) $(key).onchange = bill
$('peer').oninput = bill
$('lines').addEventListener('input', bill)
$('owned').onclick = () => {
  materials.forEach((m, i) => {
    $('owned' + i).value = $('need' + i).textContent
  })
  bill()
}
$('defaults').onclick = resetBill
$('example').onclick = () => {
  jump(77)
  $('batch').value = 2
  loadGear(77)
  $('owned').click()
  $('peer').value = '1800'
  $('lots').value = '1'
  bill()
}
options(
  'ship',
  hulls.map((_, i) => i),
  0,
  (i) => hulls[i],
)
options('lots', list(25), 1, (n) => n + ' 件')
jump(77)
