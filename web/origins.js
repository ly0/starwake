import { icon, escapeHTML as esc } from './icons.js'
import { occupiedPicker, pilotPicker } from './pilotpicker.js'
import { stars, stationName } from './galaxy.js'

const colors = ['#f6c585', '#ff9272', '#79e4c0', '#93ccff']
const arms = [
  'M26 2 30 17 44 25 30 31 26 50 22 31 8 25 22 17ZM26 13V37M7 16Q1 32 18 42M45 16Q51 32 34 42M12 10 19 15M40 10 33 15',
  'M2 11 24 27 23 36 7 23ZM50 11 28 27 29 36 45 23ZM26 4 30 16 26 23 22 16ZM11 32 26 42 41 32 26 49Z',
  'M26 46C12 41 5 27 6 11 18 15 23 26 26 38 29 26 34 15 46 11 47 27 40 41 26 46ZM26 5Q15 15 26 25 37 15 26 5ZM13 22 21 36M39 22 31 36',
  'M8 12 26 3 44 12V31L26 48 8 31ZM14 17V28L22 36V21H30V36L38 28V17L26 11ZM26 23V42',
]
export const emblem = (i, n = 32) =>
  `<svg width="${n}" height="${n}" viewBox="0 0 52 52" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="${arms[i] || arms[0]}"/></svg>`
export const portrait = (i) =>
  'art/origins/' + (['lumen', 'drift', 'verdant', 'axiom'][i] || 'lumen') + '.webp'
let book
export const enrollment = () =>
  (book ??= fetch('/enrollment.json')
    .then((r) => {
      if (!r.ok) throw Error('学区星表载入失败')
      return r.json()
    })
    .catch((e) => {
      book = null
      throw e
    }))
const query = new URLSearchParams(location.search)
const guest = () => sessionStorage.swGuest !== undefined
const byPilot = 'swCharter.'
const remembered = () => {
  const out = []
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (!key?.startsWith(byPilot)) continue
    try {
      const item = JSON.parse(localStorage.getItem(key))
      if (
        item?.id &&
        key === byPilot + item.id &&
        typeof item.token === 'string' &&
        item.token &&
        typeof item.name === 'string'
      )
        out.push(item)
    } catch {}
  }
  return out.sort((a, b) => b.time - a.time)
}
// A rejected duplicate login must keep the explicitly selected seat on
// retry, even if a different tab has since changed the local default.
export function occupiedPilot(ticket, text, retry) {
  const record = remembered().find((row) => row.token === ticket)
  occupiedPicker(record?.name, text, retry, () => {
    delete sessionStorage.swPending
    location.replace('/?pilots=1')
  })
}
export function switchPilot(id) {
  const row = remembered().find((e) => e.id === id)
  if (!row) return
  sessionStorage.swPending = row.token
  location.replace(location.pathname + (query.get('pve') === 'patrol' ? '?pve=patrol' : ''))
}
export function charterHistory(id, full = true) {
  const rows = remembered()
  const other = rows.filter((f) => f.id !== id)
  return `<div class="origin-switch">${other.map((f) => `<button type="button" data-charter="${esc(f.id)}" title="切换至 ${esc(f.name)}">${f.culture ? emblem(f.culture - 1, 18) : icon('player', 17)}${esc(f.name)}</button>`).join('')}${full ? `<button type="button" data-charter="new">${icon('locals', 17)}创建新飞行员</button>` : ''}</div>`
}
let bound = '',
  submission = null,
  frame = null
// A Chrome tab can be restored after another tab changed the default pilot.
// Keep a public ID in sessionStorage. Resolving it still requires the local
// record on this exact origin. Guest tickets never enter this index.
function tabSeat(){
  const id=sessionStorage.swSeatID
  if(!id)return ''
  try{
    const row=JSON.parse(localStorage.getItem(byPilot+id))
    return row?.id===id&&typeof row.token==='string'?row.token:''
  }catch{return ''}
}
export function entryToken() {
  return submission
    ? ''
    : (sessionStorage.swPending ?? sessionStorage.swGuest ?? (bound || tabSeat() || localStorage.swPilot || ''))
}
export function admission() {
  return submission || {}
}
export const isCreating = () => !!submission
export const activeSeat = () => bound
export function rememberPilot(m, registry) {
  if (guest() || !m.id || !m.name) return
  const key = byPilot + m.id
  try {
    const row = JSON.parse(localStorage.getItem(key) || '{}')
    const token = m.token || row.token || bound
    if (!token) return
    localStorage.setItem(
      key,
      JSON.stringify({
        id: m.id,
        name: m.name,
        token,
        time: Date.now(),
        culture: registry?.culture || row.culture || 0,
      }),
    )
  } catch {}
}
export function admitted(m) {
  if (!guest()) {
    bound = m.token
    sessionStorage.swSeatID=m.id
    rememberPilot(m, submission?.enrollment)
  }
  submission = null
  if (frame) {
    frame.close()
    frame.remove()
    frame = null
  }
  if (query.has('enroll') || query.has('quick')) history.replaceState(null, '', location.pathname)
}
export function admissionError(what) {
  if (!frame) return false
  submission = null
  frame.querySelector('.og-enter').disabled = false
  frame.querySelector('.og-enter').textContent = '创建并进入'
  frame.querySelector('.og-error').textContent = what
  return true
}
export function handleBirth(ev) {
  const el = ev.target.closest?.('button[data-charter]')
  if (!el) return false
  ev.preventDefault()
  if (el.dataset.charter === 'new') location.assign('/?enroll=1')
  else switchPilot(el.dataset.charter)
  return true
}
const numeral = ['—', 'I', 'II', 'III', 'IV', 'V']
export function rankList(c, skills) {
  return c.ranks
    .map(
      (rank, i) =>
        `<div title="${esc(skills[i].effect)}"><span>${esc(skills[i].name)}</span><b>${numeral[rank]}</b><i style="--og-r:${20 * rank}%"></i></div>`,
    )
    .join('')
}
export async function startAdmission(catalog, connect) {
  if(query.has('pilots')) return pilotPicker(remembered(), switchPilot, portrait, query.get('pilots'))
  if (
    sessionStorage.swPending !== undefined ||
    (entryToken() && query.get('enroll') !== '1') ||
    query.get('quick') === '1' ||
    guest()
  )
    return connect()
  const root = document.createElement('dialog')
  frame = root
  root.id = 'origins'
  root.setAttribute('aria-labelledby', 'og-title')
  root.innerHTML = '<div class="og-opening">载入飞行员档案…</div>'
  document.body.append(root)
  root.addEventListener('cancel', (ev) => {
    ev.preventDefault()
    root.querySelector('.og-back')?.click()
  })
  root.addEventListener('keydown', (e) => e.stopPropagation())
  root.addEventListener('click', (e) => {
    e.stopPropagation()
    handleBirth(e)
  })
  root.showModal()
  let chart, docs
  try {
    ;[chart, docs] = await Promise.all([enrollment(), catalog])
  } catch {
    root.innerHTML = '<div class="og-opening">星表暂不可用　<button type="button">重新载入</button></div>'
    root.querySelector('button').onclick = () => location.reload()
    return
  }
  const existing = !!entryToken(),
    choices = chart.cultures
  let culture = 0,
    lineage = 0,
    academy = 0
  const history = charterHistory('', false)
  root.innerHTML = `<div class="og-shell">
    <div class="og-top"><div class="og-logo"><img src="/logo.svg" alt="">STARWAKE</div>
    <div class="og-track"><span>01　选择出身</span><i></i><span>02　登记档案</span></div>
    <div class="og-session">${existing ? '<a href="/">返回原角色</a>' : '<a href="/?pilots=1">已有驾驶员 · 恢复</a>'}</div></div>
    <div class="og-stage">
      <div class="og-say"><div class="og-kicker">PILOT REGISTRY　 /　01</div><h1 id="og-title">选择你的出身</h1></div>
      <div class="og-faces" role="group" aria-label="出身">${choices
        .map(
          (
            c,
            i,
          ) => `<button type="button" style="--culture:${colors[i]}" data-faction="${i}" aria-pressed="${!i}">
        <img src="${portrait(i)}" alt="" fetchpriority="high"><span class="og-face"><span>${emblem(i, 39)}</span><small>${c.tag}</small><strong>${esc(c.name)}</strong><em>${esc(c.trait)}</em></span><span class="og-check">✓</span>
      </button>`,
        )
        .join('')}</div>
      <div class="og-story" aria-live="polite"></div>
      <div class="og-bottom"><p>所有出身均可研习全部技能，驾驶所有舰型。</p><button type="button" class="og-next">登记档案 ${icon('right', 19)}</button></div>
      ${existing ? history : ''}
    </div>
    <form class="og-register" hidden>
      <div class="og-profile"></div>
      <div class="og-form">
        <div class="og-say"><div class="og-kicker">PILOT REGISTRY　 /　02</div><h2>登记飞行员档案</h2></div>
        <div class="og-field"><span>家系</span><div class="og-line"></div></div>
        <div class="og-field"><span>毕业学院</span><div class="og-school"></div></div>
        <div class="og-info"></div>
        <div class="og-notes"></div>
        <details class="og-ranks"><summary>初始技能</summary><div></div></details>
        <label class="og-name"><span>飞行员呼号</span><input name="callsign" maxlength="14" autocomplete="off" placeholder="输入呼号或留空随机分配"></label>
        <div class="og-error" role="alert"></div>
        <div class="og-submit"><button class="og-back" type="button">‹　重新选择</button><button class="og-enter" type="submit">创建并进入 ${icon('right', 19)}</button></div>
      </div>
    </form>
    <div class="og-base"><span>星潮　 /　航行事务署</span><span>${existing ? '将保留当前飞行员和资产' : '档案凭证保存在当前浏览器，请及时备份'}</span></div>
    </div>`
  const el = (q) => root.querySelector(q)
  const stage = el('.og-stage'),
    form = el('.og-register'),
    back = el('.og-back'),
    next = el('.og-next')
  function showStory() {
    root.style.setProperty('--culture', colors[culture])
    const c = choices[culture]
    root
      .querySelectorAll('[data-faction]')
      .forEach((b) => b.setAttribute('aria-pressed', +b.dataset.faction === culture))
    el('.og-story').innerHTML =
      `<div class="og-anchor">${icon('planet', 23)}<div><small>故乡</small>${esc(stars[c.home].name)}</div></div><p>${esc(c.story)}</p>`
  }
  function update() {
    const c = choices[culture]
    root
      .querySelectorAll('[data-blood]')
      .forEach((b) => b.setAttribute('aria-pressed', +b.dataset.blood === lineage))
    root
      .querySelectorAll('[data-school]')
      .forEach((b) => b.setAttribute('aria-pressed', +b.dataset.school === academy))
    el('.og-info').innerHTML =
      `<span>学院驻地</span><b>${esc(stationName(c.ports[academy]))}</b><span>首次停靠</span><b>${chart.name} · 高安 12 座母港择一</b><span>初始声望</span><b>无往来　/　安等 0.00</b>`
  }
  function fillForm() {
    const c = choices[culture]
    el('.og-profile').innerHTML =
      `<img src="${portrait(culture)}" alt=""><div>${emblem(culture, 54)}<small>${c.tag}</small><strong>${esc(c.name)}</strong><p>${esc(c.story)}</p></div>`
    el('.og-line').innerHTML = c.lineages
      .map((n, i) => `<button type="button" data-blood="${i}">${esc(n)}</button>`)
      .join('')
    el('.og-school').innerHTML = c.schools
      .map(
        (n, i) =>
          `<button type="button" data-school="${i}"><small>${chart.studies[i]}</small>${esc(n)}</button>`,
      )
      .join('')
    el('.og-notes').textContent = '巡光者 · 民用配置　 /　28,500 CR　 /　5,000 可用 SP'
    el('.og-ranks summary').textContent =
      '基础技能　' + c.ranks.filter((n) => n > 0).length + ' 项已学会　·　另有专业技能'
    el('.og-ranks > div').innerHTML = rankList(c, docs.skills)
    update()
  }
  root.addEventListener('click', (ev) => {
    if (submission) return
    const b = ev.target.closest('button')
    if (!b) return
    if (b.dataset.faction != null) {
      if (culture !== +b.dataset.faction) {
        lineage = 0
        academy = 0
      }
      culture = +b.dataset.faction
      showStory()
    } else if (b === next) {
      fillForm()
      root.dataset.step = '2'
      form.hidden = false
      stage.hidden = true
      root.scrollTop = 0
      el('[data-blood][aria-pressed=true]').focus({ preventScroll: true })
    } else if (b === back) {
      root.dataset.step = '1'
      form.hidden = true
      stage.hidden = false
      root.scrollTop = 0
      el('[data-faction][aria-pressed=true]').focus({ preventScroll: true })
    } else if (b.dataset.blood != null) {
      lineage = +b.dataset.blood
      update()
    } else if (b.dataset.school != null) {
      academy = +b.dataset.school
      update()
    }
  })
  form.onsubmit = (e) => {
    e.preventDefault()
    if (submission || form.hidden) return
    const name = form.elements.callsign.value.trim()
    if (name && (!/^[\p{L}\p{Nd} _-]+$/u.test(name) || [...name].length > 14)) {
      el('.og-error').textContent = '限 1 至 14 个汉字、字母、数字、空格、短横线或下划线'
      return
    }
    el('.og-error').textContent = ''
    el('.og-enter').disabled = true
    el('.og-enter').textContent = '正在登记…'
    submission = { name, enrollment: { culture: culture + 1, lineage: lineage + 1, academy: academy + 1 } }
    connect()
  }
  showStory()
}
