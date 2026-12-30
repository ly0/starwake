import { alternate, neighbour, recording, recordings } from './musiclist.js'
import { passage } from './musicroute.js'

const title = recordings[0].key
const modes = ['auto', 'album', 'classic']
const valid = (k) => modes.includes(k) || !!recording(k)
const clock = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
export const displayTime = clock
const alarms = new Set(['shieldWatch', 'plateWatch', 'frameWatch', 'cellWatch', 'alert'])
const impacts = new Set(['rupture', 'keelHit', 'plateHit', 'incoming'])

// Stream the local files. An incoming deck has to be playing before
// the audible one is faded out. Both feed the existing compressor.
export function soundtrack() {
  const choose = passage()
  const places = new Map()
  let scene = title,
    mode = localStorage['sw.score'] || 'auto'
  if (!valid(mode)) mode = 'auto'
  let target = recording(mode)?.key || title,
    offset = 0
  let ctx, out, player, loading, previous, failed, classic, changing
  let enabled = false,
    closed = false,
    audible = false
  let dangerUntil = 0,
    alertUntil = 0,
    mixLevel = -1
  const time = () => ctx?.currentTime || 0
  const available = () => !!ctx && !closed && enabled && audible
  const legacy = () => mode === 'classic' || !!failed
  function fade(deck, volume, duration) {
    const gain = deck.gain.gain
    const t = time()
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(t)
    else {
      const level = gain.value
      gain.cancelScheduledValues(t)
      gain.setValueAtTime(level, t)
    }
    gain.linearRampToValueAtTime(volume, t + duration)
  }
  function drop(deck) {
    if (!deck) return
    if (deck === player) player = null
    if (deck === loading) loading = null
    if (deck === previous) previous = null
    deck.media.onended = deck.media.onerror = null
    deck.media.pause()
    deck.source?.disconnect()
    deck.gain.disconnect()
    deck.media.removeAttribute('src')
    deck.media.load()
  }
  function retire(length) {
    drop(previous)
    if (!player) return
    previous = player
    player = null
    fade(previous, 0, length)
    previous.finish = time() + length + 0.08
  }
  function fail(deck) {
    if (deck !== loading && deck !== player) return
    stopChange()
    failed = target
    drop(loading)
    drop(player)
    drop(previous)
    classic?.(available())
    paint()
  }
  function swap(deck) {
    if (deck !== loading || !available()) return
    loading = null
    classic(false)
    const dt =
      !player || !Number.isFinite(player.media.duration)
        ? 0.85
        : Math.max(
            0.28,
            Math.min(
              scene === 'war' || scene === 'corona' ? 1.66 : 3.24,
              player.media.duration - player.media.currentTime,
            ),
          )
    retire(dt)
    player = deck
    fade(deck, 1, dt)
    paint()
  }
  function start(file) {
    const media = document.createElement('audio')
    const gain = ctx.createGain()
    gain.gain.value = 0
    gain.connect(out)
    const deck = (loading = { media, key: file, gain, theme: scene, deadline: time() + 15 })
    media.preload = 'auto'
    media.onended = () => {
      if (deck !== player || !available()) return
      drop(player)
      if (!loading && !changing) advance()
    }
    media.onerror = () => fail(deck)
    try {
      // Do not set src until the media is routed through the music fader.
      deck.source = ctx.createMediaElementSource(media)
      deck.source.connect(gain)
      media.src = new URL('./music/' + file + '.ogg', import.meta.url).href
      if (offset > 0) media.currentTime = offset
      media
        .play()
        .then(() => swap(deck))
        .catch(() => fail(deck))
    } catch {
      fail(deck)
    }
  }
  function stopChange() {
    clearTimeout(changing)
    changing = null
  }
  function sync(repeat = false) {
    stopChange()
    if (!available()) {
      if (!closed && player && player.key !== target) drop(player)
      return
    }
    if (legacy()) {
      drop(loading)
      if (player) retire(0.78)
      classic(true)
      return
    }
    if (loading?.key === target && !repeat) return
    drop(loading)
    if (!repeat && player?.key === target && !player.media.ended) {
      player.theme = scene
      if (player.media.paused) {
        const active = player
        active.media.play().catch((error) => {
          if (error.name !== 'AbortError' && available()) fail(active)
        })
      }
      return
    }
    // A rapid return to the outgoing track can reverse the mix without a
    // restart. Before a third tune plays, release the outgoing deck gently.
    if (!repeat && previous?.key === target && !previous.media.ended) {
      const kept = previous
      previous = null
      classic(false)
      retire(0.4)
      player = kept
      player.theme = scene
      fade(player, 1, 0.4)
      return
    }
    if (previous && player) {
      fade(previous, 0, 0.065)
      fade(player, 1, 0.065)
      changing = setTimeout(() => {
        changing = null
        if (!available() || legacy()) return
        drop(previous)
        sync(repeat)
      }, 85)
      return
    }
    start(target)
  }
  // Brief detours should not replay the opening bars of every long voyage.
  // Remember only the theme and playback clock, never the pilot or location.
  function remember() {
    if (mode !== 'auto' || !player || player.theme !== scene) return
    if (['corona', 'wake', 'entry', 'war'].includes(scene)) return
    const m = player.media
    const at = m.currentTime
    if (at > 2 && m.duration - at > 10) places.set(scene, { file: player.key, at, until: time() + 600 })
    else places.delete(scene)
  }
  function follow() {
    const mark = places.get(scene)
    places.delete(scene)
    if (mark && mark.until > time()) request(mark.file, false, mark.at)
    else request(scene)
  }
  function request(next, force = false, position = 0) {
    offset = position
    target = next
    failed = null
    sync(force)
    paint()
  }
  function advance() {
    const next = mode === 'auto' ? alternate(scene, target) : mode === 'album' ? neighbour(target) : mode
    request(next, next === target)
  }
  function select(value, direction = 0) {
    if (!valid(value) || closed) return
    if (value === 'auto' && mode === 'auto' && !failed) return
    remember()
    mode = direction ? 'album' : value
    localStorage['sw.score'] = mode
    if (mode === 'auto') return follow()
    const next = direction
      ? target === 'classic'
        ? title
        : neighbour(target, direction)
      : mode === 'album'
        ? title
        : mode
    request(next)
  }
  function duck() {
    if (!out || !ctx) return
    const t = time()
    const level = t < alertUntil ? 0.42 : t < dangerUntil ? 0.7 : 1
    if (level === mixLevel) return
    out.gain.setTargetAtTime(level, t, level < mixLevel ? 0.042 : 0.62)
    mixLevel = level
  }
  function tick() {
    if (!available()) return
    if (previous && time() > previous.finish) drop(previous)
    if (loading && time() > loading.deadline) fail(loading)
    if (!loading && !changing && player && !legacy()) {
      const m = player.media
      if (Number.isFinite(m.duration) && m.duration - m.currentTime < 3.35) advance()
    }
    duck()
    paint()
  }
  function read() {
    const main = legacy() ? null : player || loading
    const file = recording(main?.key || target)
    return {
      mode,
      scene,
      key: legacy() ? 'classic' : file.key,
      title: legacy() ? '远岸' : file.title,
      playing: available() && (legacy() || (!!player && !player.media.paused)),
      classic: legacy(),
      fallback: !!failed,
      loading: !!loading || !!changing,
      current: player?.media.currentTime || 0,
      duration: legacy() ? 0 : player?.media.duration || file?.seconds || 0,
      state: !audible
        ? '音乐已静音'
        : !enabled
          ? '已暂停'
          : failed
            ? '备用配乐'
            : loading || changing
              ? '接入中'
              : legacy()
                ? '合成配乐'
                : file.scene,
    }
  }
  function paint() {
    const panel = document.querySelector('[data-recordings]')
    if (!panel) return
    const r = read()
    const print = (selector, v) => {
      const e = panel.querySelector(selector)
      if (e && e.textContent !== v) e.textContent = v
    }
    print('[data-music-name]', r.title)
    print('[data-music-place]', r.state)
    print('[data-music-clock]', r.classic ? '∞' : clock(r.current) + ' / ' + clock(r.duration))
    const pick = panel.querySelector('[data-music-pick]')
    if (pick && pick.value !== mode) pick.value = mode
    const meter = panel.querySelector('[data-music-seek]')
    if (meter && !meter.matches(':active')) {
      meter.disabled = !r.playing || r.classic || r.loading
      meter.value = r.duration ? (1000 * r.current) / r.duration : 0
      meter.setAttribute('aria-valuetext', clock(r.current))
    }
  }
  function power() {
    if (available()) sync()
    else {
      stopChange()
      drop(loading)
      drop(previous)
      player?.media.pause()
      if (player && player.key !== target) drop(player)
      else if (player) fade(player, 1, 0.16)
      classic?.(false)
    }
    paint()
  }
  return {
    read,
    paint,
    select,
    tick,
    step: (direction) => select('album', direction),
    seek(value) {
      const m = player?.media
      if (
        m &&
        available() &&
        !changing &&
        !legacy() &&
        Number.isFinite(m.duration) &&
        !loading &&
        Number.isFinite(value)
      ) {
        m.currentTime = Math.min(m.duration - 0.1, Math.max(0, (value * m.duration) / 1000))
        paint()
      }
    },
    attach(context, engine) {
      if (ctx || closed) return
      ctx = context
      classic = engine.classic
      out = ctx.createGain()
      out.connect(engine.recordings)
    },
    wake(on) {
      if (enabled === on || closed) return
      enabled = on
      power()
    },
    volume(level) {
      if (audible === level > 0 || closed) return
      audible = level > 0
      power()
    },
    update(state, now, opening = false) {
      if (closed) return
      const next = choose(state, now, opening && !enabled)
      if (scene === next) return
      remember()
      scene = next
      if (mode === 'auto') follow()
    },
    cue(name) {
      if (!available() || legacy()) return
      if (alarms.has(name)) alertUntil = time() + 1.68
      else if (impacts.has(name)) dangerUntil = time() + 1.12
      else if (name === 'barrage') dangerUntil = Math.max(dangerUntil, time() + 0.44)
      else return
      duck()
    },
    dispose() {
      closed = true
      places.clear()
      stopChange()
      drop(loading)
      drop(player)
      drop(previous)
      out?.disconnect()
    },
  }
}
