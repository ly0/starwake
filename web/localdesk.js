import { canRecruit } from './muster.js'
import { coolingBerth } from './berthwatch.js'
import { icon, escapeHTML as esc, dist } from './icons.js'
import { personalLabel, personalMark } from './relations.js'
import { localStatus, warrant, patrolOn, contactPressure, attentionText } from './mandate.js'
import { night, realmName } from './reach.js'
import { arrivalOrder, byPassage, byRelay, graceTicks } from './arrivals.js'
import { updateDOM } from './controls.js'

// These two circles use independent *server* clocks. A snapshot gap or a
// tab suspended by the OS cannot make the UI grant or end protection.
const ring = (key, symbol) => `<span class="veil-ring" data-dial="${key}">
  <svg aria-hidden="true" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14"/>
  <circle cx="16" cy="16" r="14" pathLength="1" stroke-dasharray="1"/></svg>${icon(symbol, 15)}</span>`
const tip = '离门隐匿期间，呼号与临时违法标记仍然公开。点击查看详情'
const strip = `<button type="button" id="veil-open" data-veil="show" title="${tip}" aria-haspopup="dialog" aria-controls="shade-panel">
  ${ring('veil', 'veil')}<span class="veil-duration">离门保护 <b data-clock="veil"></b> 秒</span>
  <span class="veil-state">隐匿</span>
  <span class="veil-wait">${ring('gate', 'gate')}<span>返跳 <b data-clock="gate"></b> s</span></span>
  ${icon('down', 13)}</button>`
const throatStrip = strip.replace('离门保护','抵达保护').replace(tip,'虫洞抵达后最多隐匿 60 秒。点击查看详情')
const relayStrip = strip.replace('离门保护','跃桥保护').replace(tip,'离开跃桥后最多隐匿 60 秒。点击查看详情')
const handoff = `<span id="veil-handoff" title="交接完成后才能过门">${ring('gate', 'gate')}<span data-queued></span> <b data-clock="gate"></b> s</span>`
const head = (kind, name) => `<header class="veil-top">${icon(kind, 20)}
  <h2 id="veil-title">${name}</h2>
  <button type="button" data-veil="close" title="关闭 [Esc]" aria-label="关闭" autofocus>${icon('close', 17)}</button></header>`
const btn = (value, glyph, title) =>
  `<button type="button" data-veil="${value}">${icon(glyph, 16)}${title}</button>`
const names = `${head('locals', '本地飞行员')}
  <div class="veil-channel">
    <div data-channel-count></div>
    <label>${icon('search', 16)}<input type="search" maxlength="40" placeholder="呼号或编号" aria-label="筛选本地飞行员" autocomplete="off"></label>
  </div>
  <div class="veil-filters" role="group" aria-label="本地名单范围">
    <button type="button" data-scope-local="all">全星系 <b></b></button>
    <button type="button" data-scope-local="here">同场 <b></b></button>
    <button type="button" data-scope-local="guests" hidden>同站 <b></b></button>
    <button type="button" data-scope-local="marked">私人标记 <b></b></button>
  </div>
  <div class="veil-list" aria-label="本地飞行员列表"></div>
  <section id="local-reason" aria-label="标记说明" hidden>
    <button type="button" data-veil="dismiss-reason" aria-label="收起标记说明" title="收起标记说明">${icon('close', 14)}</button>
    <div data-reason-text aria-live="polite" aria-atomic="true"></div>
  </section>
  <div class="veil-foot"><span data-local-note></span>${btn('chat', 'chat', '频道')}</div>`
function shelter(s) {
  const sector = s.scene.sector
  const hole = byPassage(s)
  const place = esc(realmName(sector,sector.orbit))
  const gate = hole ? s.entities.find(e=>e.kind==='hole'&&!e.remote) : byRelay(s) ? s.entities.find(e=>e.variant===5349&&!e.remote) : currentGate(s)
  const notice = night(sector.orbit) ? '本地仅在发言后显示呼号。' : '呼号和临时违法标记仍然可见。'
  return `${head('veil', hole ? '虫洞抵达保护' : byRelay(s) ? '跃桥抵达保护' : '离门隐匿')}
    <div class="veil-site">${place}　/　${esc(gate?.name || (hole ? '虫洞已坍缩' : byRelay(s)?'接收跃桥':'接收星门'))} <b>${gate ? dist(gate.distance) : ''}</b></div>
    <div class="veil-timers">
      <div>${ring('veil', 'veil')}<span>舰船隐匿<strong><b data-clock="veil"></b> 秒</strong></span></div>
      <div>${ring('gate', 'gate')}<span>${hole ? '通道交接' : '再次过门'}<strong data-gate-status></strong></span></div>
    </div>
    <div class="veil-info">
      <p><b>${notice}</b> 他人看不见你的船，也无法测向、锁定或伤害它。</p>
      <p>航行、发起锁定或启用一般设备会显形。反拦截器与稳芯器可提前启动。查看星图、测向和保存航标会保留隐匿。</p>
      <p>${hole ? gate ? '交接 10 秒后可在 5 km 内尝试返跳。同向极化持续 5 分钟。' : '请在保护结束后发射探针，重新寻找出口。' : '过门后要等 10 秒才能再跳。可提前接近，进入 2.5 km 后会等待放行。'}</p>
    </div>
    <div class="veil-tools">${btn('local', 'locals', '本地名单')}${btn('sweep', 'scan', hole ? '定向扫描' : '长波测向')}${btn('map', 'map', '星图')}</div>
    <div class="veil-foot" data-before><span>保护结束后自动显形</span>${btn('ask', 'player', '原地显形')}</div>
    <div class="veil-foot" data-confirm hidden><span>将公开本舰位置，本次无法恢复隐匿。</span>
      ${btn('cancel', 'left', '返回')}${btn('reveal', 'player', '确认显形')}</div>`
}
function currentGate(s) {
  return s.entities.find((e) => e.kind === 'gate' && !e.remote)
}
const text = (node, value) => {
  if (node && node.textContent !== String(value)) node.textContent = value
}
function clock(root, ticks, wait, holding) {
  for (const circle of root.querySelectorAll('[data-dial]')) {
    const p = circle.dataset.dial === 'veil' ? ticks / 300 : wait / 50
    circle.style.setProperty('--left', Math.max(0, Math.min(p, 1)))
  }
  text(root.querySelector('[data-clock=veil]'), Math.ceil(ticks / 5))
  text(root.querySelector('[data-clock=gate]'), (wait / 5).toFixed(1))
  text(root.querySelector('[data-queued]'), holding ? '已进门区 · 等待' : '返跳等待')
  text(root.querySelector('[data-gate-status]'), wait ? (wait / 5).toFixed(1) + ' 秒后' : '已放行')
  root.toggleAttribute('data-unsealed', !wait)
  root.toggleAttribute('data-fading', ticks > 0 && ticks <= 25)
}

// Read only what this viewer can observe. A name alone establishes no
// location or permission, even for a pilot with an active public flag.
function explain(s, a, entity) {
  if (!a) return ''
  const guest = entity?.docked
  const rule = (entity && !guest && warrant(s, entity)) || localStatus(a)
  const badge = personalMark(s, a.id)
  const duty = entity && !guest && patrolOn(s, entity)
  if (!badge && !duty && (!rule || rule.tag === 'neutral')) return ''
  const own = a.id === s.id
  const status = own ? '本舰记录'
    : guest ? '同站访客'
    : !entity ? '仅见呼号'
    : rule?.blocked ? '不可交战'
    : rule?.open ? '可交战' : '受保护'
  const reasons = {
    criminal: '刑事标记独立计时，执法结束或回港后仍会保留。',
    suspect: '嫌疑标记在计时内公开，离开事发地点后仍会保留。',
    outlaw: '个人安等已达公开通缉线。其他人也有交战许可。',
    limited: '交战许可仅对你们双方生效。',
    fleet: '加入同一舰队不会授予交战许可。',
    guild: '加入同一军团不会授予交战许可。',
  }
  const pursuit = duty?.flag === 'marshal'
    ? rule?.open ? '巡缉舰正因个人安等追踪此人。' : '巡缉舰正因个人安等追踪此人。单凭追踪不能交战。'
    : duty?.flag === 'police' ? '联防执法舰正在处置此案，双方可能短暂同场。'
    : duty?.flag === 'sentry' ? '当地哨卫正在追踪此人。' : ''
  const visibility = own ? ''
    : guest ? '停靠期间无法交战。'
    : !entity ? '当前看不到这艘船，无法定位或锁定。'
    : rule?.blocked ? rule.blocked + '。' : ''
  const privateNote = badge ? '「私·' + badge.label + '」仅自己可见，不改变许可。' : ''
  const reason = [reasons[rule?.tag], pursuit, privateNote, visibility].filter(Boolean).join('')
  const tone = rule && rule.tag !== 'neutral' ? rule.officialTone || rule.tone : badge?.tone
  return `<div class="local-basis">
      <b>${esc(a.name)}</b><span style="color:${tone || '#b7d9f4'}">${esc(rule?.short || '私人标记')}</span>
      <strong>${status}</strong>
    </div><p>${esc(reason)}</p>`
}

const entry = (s, a, entity, reading) => {
  const own = a.id === s.id
  const active = entity && !own
  const guest = active && entity.docked && s.me?.docked
  const mark = personalLabel(s, a.id)
  const rule = (active && !guest && warrant(s, entity)) || localStatus(a)
  const pressure = active && contactPressure(s, entity)
  const duty = active && patrolOn(s, entity)
  const role = duty && ({ police:'执法舰追缉', marshal:'巡缉舰追踪', sentry:'哨卫追踪' })[duty.flag]
  const flag = rule && (rule.tag !== 'neutral' || duty || mark) && rule.short
  const label = own ? '本人' : entity ? (guest ? '同站' : '同场') : '本地'
  const detail = [role, attentionText[pressure]].filter(Boolean)
  const second = own && s.scene.reception?.[a.id] ? night(s.scene.sector.orbit) ? '隐匿中 · 已发言' : '隐匿中 · 本地可见呼号' :
    active ? [entity.docked ? '' : dist(entity.distance), ...detail].filter(Boolean).join('　') : ''
  const id = esc(a.id), name = esc(a.name)
  const markName = mark && personalMark(s, a.id)?.label
  const tags = [flag, markName && '私人标记' + markName].filter(Boolean).join('、')
  const action = guest ? 'guest' : active ? 'select' : own ? 'profile' : 'mail'
  const title = guest || own ? '查看档案 ' : active ? '在总览中选中 ' : '写信给 '
  return `<div class="veil-member" data-key="${id}" data-local-id="${id}">
    <button type="button" data-veil="${action}" title="${title}${name} · ${id}">
      <span class="veil-place" data-here="${own ? 'own' : active ? 'yes' : 'no'}">${icon(own ? 'portrait' : guest ? 'station' : active ? 'locate' : 'chat', 15)}${label}</span>
      <span class="veil-identity"><span>${name}</span>${second ? `<small data-attn="${pressure || ''}">${esc(second)}</small>` : ''}</span>
    </button>
    ${flag || mark ? `<button type="button" class="veil-basis" data-key="why" data-veil="reason" aria-controls="local-reason"
      aria-expanded="${reading}" title="查看${name}的标记说明" aria-label="查看${name}的${esc(tags)}标记说明">
      <span class="veil-tags">${flag ? `<em style="color:${rule.officialTone || rule.tone}">${esc(flag)}</em>` : ''}${mark}</span>
      ${icon('info', 13)}
    </button>` : ''}
    ${canRecruit(s,a.id) ? `<button type="button" data-veil="invite" title="邀请${name}组队" aria-label="邀请${name}组队">${icon('fleet',16)}</button>` : ''}
    ${own ? '' : `<button type="button" data-veil="mail" title="写信给${name}" aria-label="写信给${name}">${icon('mail', 16)}</button>`}
  </div>`
}

export function localDesk(s, { panel, select, send, toast }) {
  const desk=document.querySelector('#shade-panel')
  const launcher=document.querySelector('#local-open')
  const banner=document.querySelector('#banner')
  let mode='', key='', scope='all', reading=''
  const id=()=>[s.id,s.scene?.sector.id,s.scene?.sector.orbit || 0].join('/')
  let release
  const hidden=()=>s.features?.gateVeil && graceTicks(s) || 0
  const available=()=>s.features?.gateVeil && Array.isArray(s.scene?.local)
  const wait=()=>s.self?.action==='jump' ? coolingBerth(s) : s.self?.gateWait || 0
  const find=(q)=>desk.querySelector(q)
  function visible(e) {
    return e.kind==='player' && !e.remote && e.id!==s.id && (!e.docked || s.me?.docked) && e.action!=='cross' && s.me?.action!=='cross'
  }
  function roster() {
    const list=s.scene.local,delayed=night(s.scene.sector.orbit)
    const known=new Map(s.entities.filter(visible).map(e=>[e.id,e]))
    const query=find('input').value.trim().toLowerCase()
    const marked=(a)=>!!s.social?.book?.marks?.[a.id]
    const inPort=!!s.me?.docked
    find('[data-scope-local=guests]').hidden=!inPort
    if(scope==='guests' && !inPort) scope='all'
    const guests=(a)=>inPort && !!known.get(a.id)?.docked
    const here=(a)=>known.has(a.id) && !guests(a)
    const match={all:()=>true,here,guests,marked}
    const shown=list.filter(a=>match[scope](a) && (!query || a.name.toLowerCase().includes(query) || a.id.toLowerCase().includes(query)))
    // Keep the order independent of range, membership or discovery. An
    // arrival cannot shuffle adjacent buttons while a pointer is down.
    shown.sort((a,b)=>a.id===s.id?-1:b.id===s.id?1:a.name.localeCompare(b.name,'zh-CN') || a.id.localeCompare(b.id))
    for (const b of desk.querySelectorAll('[data-scope-local]')) {
      const which=b.dataset.scopeLocal
      b.setAttribute('aria-pressed',String(scope===which))
      text(b.querySelector('b'),which==='all'?list.length:list.filter(match[which]).length)
    }
    text(find('[data-channel-count]'),s.scene.sector.name+'　·　'+(delayed?'已发言 ':'')+list.length+' 人')
    const empty=delayed&&list.length===0?'暂无本地发言记录':query?'未找到匹配的飞行员':scope==='here'?'这里没有其他可见舰船':scope==='guests'?'当前没有其他同站访客':'本地还没有你标记的飞行员'
    const detail=reading && explain(s,shown.find(a=>a.id===reading),known.get(reading))
    if(!detail) reading=''
    updateDOM(find('[data-reason-text]'),detail || '')
    find('#local-reason').hidden=!detail
    updateDOM(find('.veil-list'),shown.map(a=>entry(s,a,known.get(a.id),reading===a.id)).join('')||`<p>${empty}</p>`)
    text(find('[data-local-note]'),delayed?'仅记录本次进入后听到的本地发言。离开的飞行员可能仍在名单中。':hidden()?'本舰隐匿 · 呼号与临时违法标记公开':
      inPort?'同站列出停靠在本站的其他访客。点击呼号查看档案。':'本地显示刑事与嫌疑。同场可查通缉与巡缉。')
  }
  function close() {
    if(desk.open) desk.close()
    launcher.setAttribute('aria-expanded','false')
    mode=key=reading=''
    release=undefined
    desk.replaceChildren()
  }
  function show(next) {
    if(!available() || (next==='veil' && !hidden()))return
    scope='all'
    reading=''
    key=id()
    mode=next
    release=mode==='veil' ? arrivalOrder(s) : undefined
    desk.dataset.mode=mode
    desk.innerHTML=mode==='veil'?shelter(s):names
    launcher.setAttribute('aria-expanded',String(mode==='local'))
    if(mode==='local') roster()
    else clock(desk,hidden(),wait())
    if(!desk.open) desk.showModal()
    find('[data-veil=close]').focus({preventScroll:true})
  }
  function sync() {
    launcher.hidden=!available()
    if(desk.open) {
      if(!available() || key!==id() || (mode==='veil' && !hidden()))close()
      else if(mode==='local') roster()
      else clock(desk,hidden(),wait())
    }
    if(banner.querySelector('#veil-open,#veil-handoff')) {
      clock(banner,hidden(),wait(),s.self?.action==='jump' && currentGate(s)?.distance<=2.5)
    }
  }
  function choose(op, source) {
    if(op==='close')return close()
    if(op==='local'||op==='show')return show(op==='local'?'local':'veil')
    if(!desk.open || key!==id())return close()
    if(op==='ask'||op==='cancel') {
      find('[data-confirm]').hidden=op!=='ask'
      find('[data-before]').hidden=op==='ask'
      find(op==='ask'?'[data-veil=cancel]':'[data-veil=ask]').focus()
      return
    }
    if(op==='reveal') {
      if(!hidden()||mode!=='veil'||find('[data-confirm]').hidden)return close()
      if(!release?.(send)) toast('抵达状态已变化，请重新查看',false)
      return close()
    }
    const target=source.closest('[data-local-id]')?.dataset.localId
    if(mode==='local' && (op==='reason' || op==='dismiss-reason')){
      const prior=reading
      reading=op==='reason' && target!==reading ? target : ''
      roster()
      if(op==='dismiss-reason') {
        const row=Array.from(desk.querySelectorAll('[data-local-id]')).find(b=>b.dataset.localId===prior)
        const control=row?.querySelector('.veil-basis') || find('input')
        control.focus({preventScroll:true})
      }
      return
    }
    const who=s.scene.local?.find(a=>a.id===target)
    close()
    if(op==='profile')return panel.open('profile')
    if(op==='map')return panel.open('map')
    if(op==='sweep')return byPassage(s)||night(s.scene.sector.orbit)?panel.open('scan',{tab:'direction'}):s.longwave.show()
    if(op==='chat'){
      document.querySelector('#radio [data-channel=chat]').click()
      document.querySelector('#say input').focus()
      return
    }
    if(!who)return toast('这位飞行员已离开本地',false)
    if(op==='invite')return canRecruit(s,target) ?
      panel.open('fleet',{tab:'muster',candidate:target,who:who.name,msPage:'invite'}):toast('无法邀请这名飞行员',false)
    if(op==='mail')return panel.open('mail',{tab:'write',target,name:who.name})
    if(op==='guest'){
      if(s.me?.docked && s.entities.some(e=>visible(e)&&e.docked&&e.id===target))
        return panel.open('inspect',{target})
      return toast('这位访客已离开本站',false)
    }
    if(op==='select'){
      if(s.entities.some(e=>visible(e)&&e.id===target))return select(target)
      toast('当前没有这位飞行员的舰船信号',false)
    }
  }
  desk.addEventListener('cancel', ev=>{ev.preventDefault();close()})
  desk.addEventListener('click', ev=>{
    if(ev.target===desk) {
      const {left,right,top,bottom}=desk.getBoundingClientRect()
      if(ev.clientX<left||ev.clientX>right||ev.clientY<top||ev.clientY>bottom)close()
      return
    }
    const node=ev.target.closest('button')
    if(node?.dataset.scopeLocal){
      scope=node.dataset.scopeLocal
      find('.veil-list').scrollTop=0
      return roster()
    }
    if(node?.dataset.veil)choose(node.dataset.veil,node)
  })
  desk.addEventListener('input',()=>{find('.veil-list').scrollTop=0;roster()})
  function keydown(ev) {
    if(!desk.open)return false
    if(ev.key==='Escape' && !ev.isComposing){
      ev.preventDefault()
      close()
    }
    return true
  }
  function status(content,grace) {
    if(!s.features?.gateVeil)return content
    if(grace && !content)return byPassage(s)?throatStrip:byRelay(s)?relayStrip:strip
    if(!wait()||grace)return content
    if(s.self?.action==='jump' && currentGate(s)?.distance<=2.5) {
      return handoff+'<button data-act="stop">中止</button>'
    }
    return content || handoff
  }
  return {close,sync,status,keydown,open:()=>show('local'),choose}
}
