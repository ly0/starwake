// Opening a bookmark must never create a character, send a token in a
// URL, or take over an active session. Only an explicit choice connects.
import { escapeHTML as esc, icon } from './icons.js'
import { restorePassport } from './passport.js'

export function pilotPicker(records, switchPilot, portrait, query) {
  const target = /^u[a-f0-9]{16}$/.test(query) ? query : ''
  const old = localStorage.swPilot
  const current = records.find(r=>r.id===target)
  document.title = (current ? current.name+' · ' : '')+'选择驾驶员 · 星潮'
  const patrol = new URLSearchParams(location.search).get('pve') === 'patrol'
  const bookmark = /Mac/.test(navigator.platform) ? '⌘ D' : 'Ctrl + D'
  const page = document.createElement('dialog')
  page.id='origins'
  page.setAttribute('aria-labelledby','pick-title')
  function card(r) {
    const last=r.token===old, focus=r===current
    const date = Number.isFinite(r.time) ? new Date(r.time).toLocaleDateString('zh-CN') : ''
    const tag = focus?'指定驾驶员':last?'最近使用':date
    return `<button type="button" class="pp-pilot ${focus?'pp-target':''}" data-pilot="${esc(r.id)}">
       ${r.culture?`<img src="${portrait(r.culture-1)}" alt="">`:icon('player',42)}
       <span><strong>${esc(r.name)}</strong><small>${esc(r.id)}</small></span>
       <em>${esc(tag)}</em>${icon('arrow',18)}</button>`
  }
  const list = (current ? [current,...records.filter(x=>x!==current)] : records).map(card).join('')
  const missing = target&&!current
  const legacy = old&&!records.some(r=>r.token===old)
  page.innerHTML=`<div class="pp-shell">
    <div class="og-logo"><img src="/logo.svg" alt="">STARWAKE</div>
    <section class="pp-registry">
      <small class="pp-host">本机身份库　 /　 ${esc(location.host)}</small>
      <h1 id="pick-title">${patrol ? '选择驾驶员 · 作战行动' : '选择驾驶员'}</h1>
      <p>这里显示当前 Chrome 个人资料在此服务器保存的驾驶员。${patrol?'选择后打开「失联的巡灯艇」。舰船会保持当前状态。':current?'按 <kbd>'+bookmark+'</kbd> 收藏本页，下次选择「指定驾驶员」即可继续。':'选中驾驶员后才会连接服务器，继续原来的存档。'}</p>
      ${missing?`<p class="pp-warn">当前列表没有 ${esc(target)}。请切回原来的 Chrome 个人资料并核对端口，或导入该角色的备份。</p>`:''}
      <div class="pp-list">${list}
        ${legacy?'<button type="button" class="pp-legacy">连接此浏览器上次保存的身份</button>':''}
        ${!list&&!legacy&&!missing?'<p class="pp-warn">此处没有已保存的驾驶员。如果刚关掉临时窗口，可在原 Chrome 中按 ⌘ ⇧ T 恢复标签页。</p>':''}
      </div>
      <details class="pp-restore" ${!list||missing?'open':''}><summary>从加密备份恢复</summary>
        <p>选择在同一服务器导出的 .swi 文件，输入导出时设置的口令。备份只在本机解密。</p>
        <form><input aria-label="加密身份文件" type="file" accept=".swi" required>
        <label>备份口令<input type="password" autocomplete="off" minlength="10" maxlength="128" required></label>
        <button type="submit">恢复并进入</button></form>
        <p role="alert" hidden></p>
      </details>
      <footer><small>驾驶员 ID 无法单独用于登录。</small><a href="/foundry.html" target="_blank" rel="noopener noreferrer">工业演练 ↗</a><a href="/clinic.html" target="_blank" rel="noopener noreferrer">救援演练 ↗</a><a href="/showroom.html" target="_blank" rel="noopener noreferrer">舰港展厅 · 免登录 ↗</a><a href="/?enroll=1">创建新驾驶员</a></footer>
    </section>
  </div>`
  page.addEventListener('cancel',ev=>ev.preventDefault())
  page.addEventListener('keydown',ev=>ev.stopPropagation())
  page.addEventListener('click',ev=>{
    ev.stopPropagation()
    const b=ev.target.closest('button[data-pilot]')
    if(b)switchPilot(b.dataset.pilot)
    else if(ev.target.closest('.pp-legacy') && old) {
      sessionStorage.swPending=old
      location.replace(location.pathname + (patrol ? '?pve=patrol' : ''))
    }
  })
  page.querySelector('form').addEventListener('submit',async ev=>{
    ev.preventDefault()
    ev.stopPropagation()
    const button=page.querySelector('[type="submit"]')
    if(button.disabled)return
    const pass=page.querySelector('[type="password"]')
    const issue=page.querySelector('[role="alert"]')
    button.disabled=true
    issue.hidden=true
    try {
      const phrase=pass.value
      pass.value=''
      await restorePassport(page.querySelector('[type="file"]').files[0],phrase)
    }catch {
      issue.textContent='未能解密。请核对 .swi 文件和备份口令。'
      issue.hidden=false
      button.disabled=false
      pass.focus()
    }
  })
  document.body.append(page)
  page.showModal()
}

// The original tab remains authoritative. No takeover, implicit sign-in,
// extra credential storage or polling while this dialog is open.
export function occupiedPicker(name, text, retry, choose) {
  const host = document.getElementById('disconnected')
  const dialog = document.createElement('dialog')
  const keys = /Mac/.test(navigator.platform) ? '⌘ ⇧ A' : 'Ctrl + Shift + A'
  document.title = '等待登录 · 星潮'
  dialog.className = 'pp-inuse'
  dialog.setAttribute('aria-labelledby', 'pp-busy-title')
  dialog.setAttribute('aria-describedby', 'pp-busy-find pp-busy-retry')
  dialog.innerHTML = `
    <header><span>星潮　/　驾驶员</span><span>${esc(location.host)}</span></header>
    <h2 id="pp-busy-title">${esc(text)}</h2>
    <p id="pp-busy-find">在 Chrome 按 <kbd>${keys}</kbd>，搜索 <strong>${esc(name || '星潮')}</strong>，点开原来的标签页。</p>
    <p id="pp-busy-retry">如果刚刚关掉了原窗口，稍等几秒再重新连接。</p>
    <footer><button type="button" data-act="reconnect">重新连接</button>
      <button type="button" data-busy-pilots>选择其他驾驶员</button></footer>`
  dialog.addEventListener('cancel', (ev) => ev.preventDefault())
  dialog.addEventListener('keydown', (ev) => ev.stopPropagation())
  dialog.addEventListener('click', (ev) => {
    ev.stopPropagation()
    const button = ev.target.closest('button')
    if (!button || !dialog.open) return
    dialog.close()
    host.textContent = '正在连接…'
    if (button.hasAttribute('data-busy-pilots')) choose()
    else retry()
  })
  host.replaceChildren(dialog)
  host.hidden = false
  dialog.showModal()
}
