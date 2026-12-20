// This origin uses short-lived practice seats only. No credential from
// a live game, a shared URL or a different Chrome tab is accepted.
const plan = Number(new URL(location.href).searchParams.get('plan')) || 1
const again = performance.getEntriesByType('navigation')[0]?.type === 'reload'
const id = again ? sessionStorage.drillToken || '' : ''
history.replaceState(null, '', '/')
const status = document.querySelector('#splash p')
try {
  const response = await fetch('/arrive', {
    method:'POST', cache:'no-store', credentials:'omit',
    headers:{'Content-Type':'application/json','X-Starwake-Lobby':'open','X-Drill-Session':id}
  })
  const data = await response.json()
  if (!response.ok || !/^[a-f0-9]{64}$/.test(data.ticket)) throw Error(data.error || '本机训练暂不可用。')
  sessionStorage.drillToken = data.ticket
  const yards=document.createElement('button')
  yards.type='button'
  yards.textContent='军团演习 ↗'
  yards.addEventListener('click',()=>location.assign('/?yard=cast'))
  document.querySelector('#base header .online').replaceWith(yards)
  const roster = document.querySelector('#roster')
  const arena = document.querySelector('#arena')
  // Show a bookmarkable assignment number, even when the current tab
  // is rejoining. Only the session in this tab can resume that flight.
  function bookmark(number) {
    if (!/^(?:[1-9]|1[0-9]|2[0-6])$/.test(number)) return
    const path = '/?plan=' + number
    if (location.pathname + location.search !== path) history.replaceState(null, '', path)
  }
  const changes = new MutationObserver(() => {
    const selected = roster.querySelector('button[aria-current="true"]')
    if (selected && arena.hidden) bookmark(selected.dataset.pick)
  })
  const ready = new MutationObserver(() => {
    const choice = roster.querySelector('button[data-pick="' + plan + '"]')
    if (arena.hidden && !choice) return
    ready.disconnect()
    changes.observe(roster, {subtree:true,childList:true,attributes:true,attributeFilter:['aria-current']})
    // The existing menu owns fleet setup. Never auto-embark a flight.
    if (arena.hidden) choice.click()
    bookmark(String(plan))
  })
  ready.observe(roster, {childList:true})
  ready.observe(arena, {attributes:true,attributeFilter:['hidden']})
  await import('./bridge.js')
} catch(e) {
  status.textContent=e.message.includes('fetch') ? '演习入口暂不可用。请打开「启动作战训练.command」。' : e.message
}
