import { theatre } from './stage.js'
import { chapter, reels, moments, span } from './course.js'
import { sound } from './sound.js'
import { gimbal } from './gimbal.js'

const $ = (id) => document.getElementById(id)
const canvas = $('battle')
const body = document.body
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const digits = (n) => String(n).padStart(2, '0')
const stamp = (t) => digits(Math.floor(t / 60)) + ':' + digits(Math.floor(t % 60))
const clamp = (t) => Math.max(0, Math.min(span, t))
function entry() {
  const fragment = location.hash.slice(1)
  const at = /^t=(\d+(?:\.\d+)?)$/.exec(fragment)
  if (at) return clamp(Number(at[1]))
  return reels.find((row) => row[1] === fragment)?.[0] ?? 0
}
function icon(id, name, label) {
  const button = $(id)
  button.querySelector('use').setAttribute('href', '#i-' + name)
  button.setAttribute('aria-label', label)
  button.title = label
}
function failure(message) {
  body.classList.add('loading')
  $('message').textContent = message
  $('reload').hidden = false
}
function player(viewer, simple) {
  const seek = $('seek'),
    menu = $('items'),
    slider = $('rail')
  let t = entry(),
    rate = 1,
    playing = false,
    current = -1,
    scheduled = 0,
    last = 0
  let modal = null,
    resume = false,
    scrubbing = false,
    afterDrag = false
  let idleTimer,
    toastTimer,
    keyboardFocus = false
  const music = sound($('score'), () => notice('配乐加载失败，请检查本机媒体文件'))
  function notice(text) {
    $('notice').textContent = text
    $('notice').hidden = false
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => ($('notice').hidden = true), 2400)
  }
  function wake() {
    clearTimeout(idleTimer)
    body.classList.remove('idle')
    if (playing && !modal && !scrubbing) idleTimer = setTimeout(() => body.classList.add('idle'), 3600)
  }
  function clean(value) {
    body.classList.toggle('clean', value)
    wake()
  }
  const camera = gimbal(
    canvas,
    (manual) => {
      $('reset').hidden = !manual
      $('tip').hidden = manual
      request()
      wake()
    },
    () => clean(!body.classList.contains('idle') && !body.classList.contains('clean')),
  )
  function display() {
    const index = chapter(t)
    if (index !== current) {
      current = index
      const [, , title, type, caption] = reels[index]
      $('number').textContent = digits(index + 1) + ' / ' + digits(reels.length)
      $('type').textContent = type
      $('chapter').textContent = title
      $('caption').textContent = caption
      $('prev').disabled = index === 0
      $('next').disabled = index === reels.length - 1
      for (const [i, button] of [...menu.children].entries()) {
        if (i === current) button.setAttribute('aria-current', 'step')
        else button.removeAttribute('aria-current')
      }
    }
    // A range rounds to the nearest step. Do not announce the final
    // tick while quarter speed is still showing the preceding frame.
    if (!scrubbing) seek.value = Math.floor(t * 100 + 1e-8) / 100
    const time = stamp(t)
    if ($('clock').textContent !== time || !seek.hasAttribute('aria-valuetext')) {
      $('clock').textContent = time
      seek.setAttribute('aria-valuetext', time + ' ' + reels[index][2])
    }
    $('elapsed').style.width = (t / span) * 100 + '%'
  }
  function request() {
    if (!scheduled) scheduled = requestAnimationFrame(frame)
  }
  function frame(now) {
    scheduled = 0
    if (playing) {
      if (last) t = clamp(t + Math.max(0, (now - last) * 0.001) * rate)
      last = now
      music.tick(t, rate)
      if (t >= span) {
        play(false)
        clean(false)
      }
    }
    viewer.draw(t, camera.orbit)
    display()
    if (playing) request()
  }
  function play(value) {
    if (value && t >= span) {
      t = 0
      camera.reset()
    }
    playing = value && !document.hidden
    last = 0
    music.sync(t, playing, rate)
    if (playing) icon('toggle', 'pause', '暂停  空格')
    else if (t >= span) icon('toggle', 'again', '重新播放  空格')
    else icon('toggle', 'play', '播放  空格')
    canvas.dataset.playing = String(playing)
    request()
    wake()
  }
  function jump(value, run = playing) {
    t = clamp(value)
    play(run && t < span)
  }
  function locate(index) {
    if (!reels[index]) return
    const [time, key] = reels[index]
    history.replaceState(null, '', '#' + key)
    camera.reset()
    jump(time)
  }
  function open(dialog) {
    if (modal) return
    modal = dialog
    resume = playing
    play(false)
    clean(false)
    dialog.showModal()
    if (dialog === $('chapters')) menu.children[current]?.focus()
  }
  for (const dialog of [$('chapters'), $('help')]) {
    dialog.querySelector('.close').onclick = () => dialog.close()
    dialog.onclick = (e) => {
      if (e.target !== dialog) return
      const rect = dialog.getBoundingClientRect()
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
        dialog.close()
    }
    dialog.onclose = () => {
      modal = null
      play(resume)
    }
  }
  for (const [i, [start, , title, type]] of reels.entries()) {
    const button = document.createElement('button')
    for (const [tag, value] of [
      ['span', digits(i + 1)],
      ['b', title],
      ['small', type],
      ['span', stamp(start)],
    ]) {
      const el = document.createElement(tag)
      el.textContent = value
      button.append(el)
    }
    button.addEventListener('click', () => {
      locate(i)
      modal.close()
    })
    menu.append(button)
    if (!i) continue
    const tick = document.createElement('i')
    tick.style.left = (start / span) * 100 + '%'
    $('track').append(tick)
  }
  $('duration').textContent = stamp(span)
  seek.max = span
  function quality() {
    $('quality').textContent = simple ? '画质　轻量　·　切换至精细' : '画质　精细　·　切换至轻量'
    canvas.dataset.quality = simple ? 'light' : 'fine'
  }
  quality()
  $('quality').onclick = () => {
    simple = !simple
    quality()
    viewer.resize(canvas.clientWidth, canvas.clientHeight, simple)
    request()
  }
  $('moment').onclick = () => {
    const time = moments[current]
    history.replaceState(null, '', '#t=' + time)
    camera.reset()
    jump(time, false)
  }
  $('reset').onclick = camera.reset
  $('browse').onclick = () => open($('chapters'))
  $('guide').onclick = () => open($('help'))
  $('toggle').onclick = () => play(!playing)
  $('prev').onclick = () => locate(current - 1)
  $('next').onclick = () => locate(current + 1)
  $('speed').onclick = () => {
    rate = rate === 1 ? 0.5 : rate === 0.5 ? 0.25 : 1
    $('speed').textContent = rate + '×'
    play(playing)
  }
  $('sound').onclick = () => {
    const on = music.toggle(t, playing, rate)
    $('sound').setAttribute('aria-pressed', String(on))
    icon('sound', on ? 'on' : 'off', on ? '静音  M' : '开启配乐与音效  M')
  }
  $('hide').onclick = () => clean(true)
  $('full').hidden = !document.fullscreenEnabled
  $('full').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      notice('此窗口无法切换全屏')
    }
  }
  document.addEventListener('fullscreenchange', () => {
    const on = document.fullscreenElement
    icon('full', on ? 'exit' : 'full', on ? '退出全屏  F' : '全屏  F')
  })

  seek.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    afterDrag = playing
    scrubbing = true
    play(false)
    seek.setPointerCapture(e.pointerId)
  })
  seek.addEventListener('lostpointercapture', () => {
    if (!scrubbing) return
    scrubbing = false
    play(afterDrag && t < span)
  })
  seek.oninput = () => jump(seek.valueAsNumber)
  slider.addEventListener('pointermove', (e) => {
    const rect = slider.getBoundingClientRect()
    const x = e.clientX - rect.left
    const value = clamp((span * x) / rect.width)
    const preview = $('preview')
    preview.hidden = false
    preview.textContent = stamp(value) + '　' + reels[chapter(value)][2]
    preview.style.left = Math.min(rect.width - 81, Math.max(81, x)) + 'px'
  })
  slider.onpointerleave = () => {
    $('preview').hidden = true
  }
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const key = e.key.toLowerCase()
    if (!['h', ' '].includes(key)) clean(false)
    if (modal) {
      if (key === 'c' || key === '?') modal.close()
      else if (/^[1-9]$/.test(key) && modal === $('chapters')) menu.children[Number(key) - 1].click()
      return
    }
    if (key === 'tab') keyboardFocus = true
    if (key === ' ' && keyboardFocus && e.target.matches('button:focus-visible')) return
    if (key === ' ' && !e.repeat) play(!playing)
    else if (key === 'arrowleft' || key === 'arrowright') jump(t + (key === 'arrowright' ? 5 : -5))
    else if (key === 'h') clean(!body.classList.contains('clean'))
    else if (/^[1-9]$/.test(key)) locate(Number(key) - 1)
    else {
      const control = { j: 'moment', c: 'browse', '?': 'guide', m: 'sound', f: 'full', r: 'reset' }[key]
      if (!control) return
      $(control).click()
    }
    e.preventDefault()
  })
  reduced.addEventListener('change', request)
  addEventListener('hashchange', () => {
    camera.reset()
    jump(entry(), !location.hash.startsWith('#t=') && !reduced.matches)
  })
  addEventListener('resize', () => {
    viewer.resize(Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight))
    request()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      resume = afterDrag = false
      play(false)
    } else wake()
  })
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    play(false)
    failure('图形设备连接已断开，请重新载入')
  })
  document.addEventListener('pointerdown', () => {
    keyboardFocus = false
  })
  document.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') wake()
  })
  document.addEventListener('focusin', wake)
  viewer.resize(canvas.clientWidth, canvas.clientHeight)
  viewer.draw(t, camera.orbit)
  display()
  body.classList.remove('loading')
  canvas.dataset.ready = 'true'
  play(!reduced.matches && !location.hash.startsWith('#t=') && t < span)
}

try {
  const simple = matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 800
  player(await theatre(canvas, simple, reduced), simple)
} catch (error) {
  console.error(error)
  failure('无法载入战场，请确认浏览器已启用 WebGL 2，并检查本机服务')
}
