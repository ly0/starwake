// Rendering is independent of the CSS-pixel camera, HUD and hit boxes.
// Keep the offscreen allocation bounded on HiDPI and ultrawide displays.
export function renderScale(width, height, ratio, saver, crisp) {
  const dpr = Number.isFinite(ratio) && ratio > 0 ? ratio : 1
  const wanted = saver
    ? Math.min(dpr, 1)
    : crisp
      ? Math.min(3, 1.5 * Math.max(1, dpr))
      : Math.min(dpr, 2)
  const area = crisp && !saver ? 12582912 : 8847360
  return Math.min(
    wanted,
    8192 / Math.max(width, height, 1),
    Math.sqrt(area / Math.max(1, width * height)),
  )
}

// Allocate the surface colour, depth, water and lighting passes together.
// The screen ratio never enters steering, camera projection or HUD picks.
// Keep room for multisample resolves and the second (WebGPU) image.
export function groundScale(w, h, ratio, mode, saver, crisp, limit = 8192) {
  const dpr = Number.isFinite(ratio) && ratio > 0 ? ratio : 1
  const boosted = crisp && !saver
  const economical = saver || mode === 'compat'
  // In the explicit high profile, leave room for a native 4K image
  // before enlarging it for fine rails and cable runs. The default,
  // compatibility and saver profiles keep their existing budgets.
  const fine = mode === 'high'
  const ordinary = fine ? 3840 * 2160 : 3840000
  const sampling = fine ? 12582912 : 7077888
  const area = boosted ? sampling : economical ? 2700000 : ordinary
  const wanted = boosted
    ? Math.min(3, Math.max(1, dpr) * 1.5)
    : Math.min(dpr, saver ? 1 : mode === 'compat' ? 1.66 : 2)
  return Math.min(wanted, Math.min(8192, limit) / Math.max(w, h, 1), Math.sqrt(area / Math.max(1, w * h)))
}

// Both views share these two mutually exclusive choices.
export function setSampling(s, key, enabled) {
  const storage = { saver: 'swSaver', crisp: 'swSupersample' }
  if (enabled) {
    const other = key === 'crisp' ? 'saver' : 'crisp'
    s[other] = false
    localStorage[storage[other]] = 'false'
  }
  s[key] = enabled
  localStorage[storage[key]] = String(enabled)
}

export function renderReport(canvas, mode, subject, focus) {
  const details = subject?.userData
  const name = focus === 'citadel' ? '城塞' : focus === 'inspect' ? '目标' : '本舰'
  let state = '读取模型中'
  if (details?.cast === -1 || details?.modelState === 'failed')
    state = '临时外形 · 模型加载失败，请刷新'
  else if (details?.cast > 0) state = details.fortressVisible?.() === false ? '远景外形' : '精细模型'
  else if (details?.detailed?.()) state = '精细模型'
  else if (details?.modelState === 'ready') state = details.detailed ? '远景外形' : '精细模型'
  else if (!subject || (!details?.detail && focus !== 'citadel')) state = '场景视图'
  const u = details?.siegeTravel?.()
  const key = details?.industrial ? 'kilns' : details?.medical ? 'projectors' : 'radiators'
  for (const name of ['projectors', 'radiators', 'kilns']) {
    if (name !== key || !Number.isFinite(u)) {
      if (canvas.dataset[name]) delete canvas.dataset[name]
      continue
    }
    const percent = Math.round(u * 100)
    state += (details?.industrial ? ' · 工业核心 ' : details?.medical ? ' · 分诊阵列 ' : ' · 热翼 ') + percent + '%'
    const reading = focus + '/' + percent
    if (canvas.dataset[name] !== reading) canvas.dataset[name] = reading
  }
  return 'WebGL 2　' + canvas.width + ' × ' + canvas.height + '　' + mode + '　' + name + ' · ' + state
}

export function reportDisplay(s, info) {
  if (s.renderInfo === info) return
  s.renderInfo = info
  const line = document.getElementById('sw-render-info')
  if (line) line.textContent = info
}
