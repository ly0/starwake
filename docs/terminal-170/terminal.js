'use strict'
;(() => {
  const { ports, ships, models, berths, bay, groups: familiesBySize, yards } = window.terminalDirectory
  const $ = (id) => document.getElementById(id),
    show = (id, s) => {
      $(id).textContent = s
    }
  const number = (n, d = 0) =>
    n.toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d })
  const metres = (n) => number(n, n < 10 && n % 1 ? 2 : 0) + ' m'
  const fmt = (n) => (n >= 1000 ? number(n / 1000, 2) + ' km' : metres(n))
  const modes = ['scale', 'cut', 'face']
  let ship,
    site,
    model,
    mode,
    denial = '',
    travel = 0,
    run = 0,
    token = 0,
    art = null
  const home = ports.find((a) => a[0] === 1 && a[1] === 0)
  const img = $('image'),
    c = img.getContext('2d'),
    M = new Map()
  const via = (name) => {
    if (!M.has(name)) {
      const b = new Image()
      b.src = 'terminal-170/' + name + '.webp'
      M.set(
        name,
        b.decode().then(() => b),
      )
      if (M.size > 28) M.delete(M.keys().next().value)
    }
    return M.get(name)
  }
  function element(tag, text, cls) {
    const e = document.createElement(tag)
    if (text !== undefined) e.textContent = text
    if (cls) e.className = cls
    return e
  }
  function chip(label, selected, onClick) {
    const el = element('button', label, selected ? 'picked' : '')
    el.setAttribute('aria-pressed', String(selected))
    el.onclick = onClick
    return el
  }
  function halt() {
    if (run) cancelAnimationFrame(run)
    run = 0
    show('play', travel >= 1 ? '重放' : '演示')
  }
  function schedule() {
    halt()
    if (travel >= 1) travel = 0
    const start = performance.now() - travel * 9200
    function animate(t) {
      travel = Math.max(0, Math.min(1, (t - start) / 9200))
      $('time').value = String(Math.round(travel * 1000))
      draw()
      if (travel < 1) run = requestAnimationFrame(animate)
      else halt()
    }
    show('play', '暂停')
    run = requestAnimationFrame(animate)
  }
  function switchView(next = mode, play = false) {
    mode = next
    halt()
    const id = ++token
    const base = 'p' + model.style
    const front = mode === 'face'
    const full = mode === 'scale'
    const address = site[0] === 1 && site[1] === 0 ? 'NPC' : 'NPC-' + site[0] + '-' + site[1]
    $('portal').href =
      'http://127.0.0.1:8791/showroom.html?scale=' +
      (full ? '1' : mode) +
      '#' +
      ship.code +
      '/' +
      address +
      '/ship/0/0/home'
    for (const k of modes) $(k).setAttribute('aria-pressed', String(k === mode))
    $('time').value = String(Math.round(travel * 1000))
    $('show').hidden = !full
    $('scrub').hidden = full
    show('show', denial ? '查看受限位置　→' : '查看进坞过程　→')
    show(
      'caption',
      full
        ? '全站最大跨度 / 舰长　' + number(model.span / ship.length, 2) + ' 倍'
        : front
          ? '正视净宽'
          : '位置演示 · 可拖动',
    )
    show('hint', '正在读取正投影')
    $('image').setAttribute('aria-label', site[5] + '与' + ship.name + '的' + $(mode).textContent)
    document.title = ship.code + ' · ' + site[5] + ' | 星潮舰港图鉴'
    history.replaceState(null, '', '#' + ship.code + '/' + site[0] + '/' + site[1] + '/' + mode)
    art = null
    c.clearRect(0, 0, img.width, img.height)
    Promise.all([
      via(base + (full ? '' : front ? '-face' : '-cut')),
      via('v' + ship.i + (front ? '-nose' : '')),
    ])
      .then((pair) => {
        if (id !== token) return
        art = pair
        draw()
        if (play && !matchMedia('(prefers-reduced-motion: reduce)').matches) schedule()
      })
      .catch(() => {
        if (id === token) show('hint', '图像不可用，请保留图鉴旁的 terminal-170 文件夹。')
      })
  }
  function select(v, p, view = 'scale') {
    ship = v
    site = p
    model = models[site[2]]
    travel = 0
    const [sys, way, key, sec, star, name, shelter] = p
    denial = ship.capital && shelter ? '该站没有旗舰泊位' : sec >= 0.5 ? v.high : v.low
    show('name', name.startsWith(star) ? name : star + ' · ' + name)
    show('security', sec.toFixed(1))
    $('security').classList.toggle('high', sec >= 0.5)
    show('designation', model.design + '　' + String(key + 1).padStart(2, '0') + ' / 13')
    show('system', star + '　#' + sys + ' / ' + way)
    show('ship', v.name)
    show('series', v.code + '　' + v.family)
    const sample = [
      ['XD-53', '远征无畏'],
      ['CV-11', '航母'],
      ['SC-11', '超航'],
      ['TT-11', '泰坦'],
      ['SP-01', '太空舱'],
    ]
    $('quick').replaceChildren(
      ...sample.map(([k, n]) =>
        chip(n, v.code === k, () =>
          select(
            ships.find((h) => h.code === k),
            site,
            mode,
          ),
        ),
      ),
    )
    $('decision').classList.toggle('no', !!denial)
    show('allowed', denial ? '停靠受限' : '符合本站停靠条件')
    const t = v.side < 0 ? '单侧超出 ' + metres(Math.ceil(-v.side)) : '单侧余量 ' + metres(Math.floor(v.side))
    show('reason', (denial || '舰体可以回转') + ' · ' + t)
    const dl = $('lines')
    const gap = (val) => (val < 0 ? '超出 ' + metres(Math.ceil(-val)) : metres(Math.floor(val)))
    dl.replaceChildren(
      ...[
        ['站体最大跨度', metres(model.span)],
        ['舰长', metres(v.length)],
        ['舰宽 × 舰高', metres(v.beam) + ' × ' + metres(v.height)],
        ['回转直径', metres(v.span)],
        ['坞口内径', metres(bay.bore)],
        ['泊位净深', metres(bay.depth)],
        ['居中后单侧余量', gap(v.side)],
        ['居中后首尾各余', gap(v.end)],
      ].flatMap(([a, b]) => [element('dt', a), element('dd', b)]),
    )
    const pct = (v.span / bay.bore) * 100
    $('meter').firstElementChild.style.width = Math.min(100, pct) + '%'
    $('meter').classList.toggle('warn', !v.fits)
    show('ratio', '占坞口 ' + number(pct, pct < 1 ? 2 : 1) + '%')
    show(
      'rule',
      (v.fits ? '通过净空检查' : '未通过净空检查') +
        '。居中回转时，距两侧和首尾都须留足 ' +
        metres(bay.margin).replace(' ', '\u00a0') +
        '。',
    )
    const matrix = $('matrix')
    const types = ['高安 NPC 站', '低安及零安 NPC 站', ...berths]
    const rules = [v.high ? 0 : 1, v.low ? 0 : 1, ...v.docks]
    matrix.replaceChildren(
      ...types.map((n, i) => {
        const cell = element('div')
        cell.append(
          element('span', n),
          element('em', ['不可停', '可停靠', '仅出港'][rules[i]], ['bad', '', 'only'][rules[i]]),
        )
        return cell
      }),
    )
    fillTables()
    const link = element('a', 'CCP 类型 ' + model.seed + ' ↗')
    link.href = 'https://everef.net/types/' + model.seed
    link.target = '_blank'
    link.rel = 'noreferrer'
    $('reference').replaceChildren(
      link,
      ' 的参考半径是 ' +
        metres(model.radius) +
        '。本站采用这一尺度，原创模型实测最大跨度为 ' +
        metres(model.span) +
        '。停靠距离按入口信标计算。',
    )
    switchView(view)
  }
  function read() {
    const [v, id, way, view] = location.hash.slice(1).split('/')
    select(
      ships.find((s) => s.code === v) || ships[166],
      ports.find((p) => p[0] === Number(id) && p[1] === Number(way)) || home,
      modes.includes(view) ? view : 'scale',
    )
  }
  function line(x, y, u, v, ink = '#83cfe7', width = 1, dash = []) {
    c.save()
    c.lineWidth = width
    c.strokeStyle = ink
    c.beginPath()
    c.setLineDash(dash)
    c.moveTo(x, y)
    c.lineTo(u, v)
    c.stroke()
    c.restore()
  }
  function stroke(x, y, r, ink, dash = []) {
    c.save()
    c.beginPath()
    c.strokeStyle = ink
    c.setLineDash(dash)
    c.arc(x, y, r, 0, Math.PI * 2)
    c.stroke()
    c.restore()
  }
  function word(x, y, txt, align = 'center', ink = '#c6edf3', size = 12) {
    c.save()
    c.font = '500 ' + size + 'px -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif'
    c.textAlign = align
    c.textBaseline = 'middle'
    c.lineWidth = 4
    c.strokeStyle = '#07111be6'
    c.strokeText(txt, x, y)
    c.fillStyle = ink
    c.fillText(txt, x, y)
    c.restore()
  }
  function measure(x, y, w, txt, cap = 1) {
    line(x, y, x + w, y, '#8ad5e498')
    for (const at of [x, x + w]) line(at, y - 4, at, y + 4)
    word(x + w / 2, y + 14 * cap, txt)
  }
  function background(w, h, k) {
    c.clearRect(0, 0, w, h)
    const unit = 10 ** Math.floor(Math.log10(120 / k))
    let step = unit * k * (unit * k < 27 ? 5 : unit * k < 40 ? 2 : 1)
    if (w < 480 && step > w * 0.23) step /= step > w * 0.34 ? 5 : 2
    for (let x = (w / 2) % step; x <= w; x += step) line(x, 0, x, h, '#74b8d110')
    for (let y = (h / 2) % step; y <= h; y += step) line(0, y, w, y, '#74b8d110')
    for (let i = 0; i < 400; i++) {
      const x = (((Math.sin(i * 0.306 + 7) * 843582.9) % 1) + 1) % 1
      const y = (((Math.cos(i * 0.701 + 4) * 901579.2) % 1) + 1) % 1
      c.fillStyle = i % 13 ? '#c7eeff40' : '#91d7ef88'
      c.fillRect(x * w, y * h, 0.9, 0.9)
    }
    const val = step / k
    line(w - step - 17, h - 22, w - 17, h - 22, '#7eaabd')
    for (const x of [w - step - 17, w - 17]) line(x, h - 26, x, h - 18, '#7eaabd')
    word(w - step / 2 - 17, h - 35, fmt(val), 'center', '#89a9b8', 11)
  }
  function draw() {
    if (!art) return
    const w = img.clientWidth,
      h = img.clientHeight
    if (!w || !h) return
    const d = Math.min(devicePixelRatio || 1, 2.5)
    if (img.width !== Math.round(d * w) || img.height !== Math.round(d * h)) {
      img.width = Math.round(d * w)
      img.height = Math.round(d * h)
    }
    c.setTransform(d, 0, 0, d, 0, 0)
    c.imageSmoothingEnabled = true
    c.imageSmoothingQuality = 'high'
    const [port, hull] = art,
      small = w < 560
    const paint = (b, x, y, z) => c.drawImage(b, x - z / 2, y - z / 2, z, z)
    const color = denial ? '#ffb399' : '#94e8d1'
    const side = ship.span * 1.068
    const safe = ship.span * 0.5
    if (mode === 'scale') {
      const ext = model.radius * 2 * 1.04
      const stacked = small || w / h < 1.16
      const lineUp = stacked ? Math.max(88, Math.min(119, 0.28 * h)) : 0
      const span = stacked ? Math.max(ext, side) : ext + Math.max(ext * 0.39, side)
      const k = Math.min((w - (stacked ? 30 : 60)) / span, (h - lineUp - 70) / Math.max(ext, side))
      const cx = stacked ? w * 0.5 : w * 0.5 + (span - ext) * k * 0.5 + 12,
        cy = (h - lineUp) / 2 + 7
      const vesselX = stacked ? w / 2 : cx - ext * k * 0.5 - (span - ext) * k * 0.5 - 18
      const vesselY = stacked ? h - lineUp * 0.74 : cy
      background(w, h, k)
      paint(port, cx, cy, ext * k)
      // A faint halo indicates the centre without enlarging the ship.
      if (ship.length * k < 47) {
        const size = Math.max(14, ship.length * k * 0.78)
        const halo = c.createRadialGradient(vesselX, vesselY, 0, vesselX, vesselY, size)
        halo.addColorStop(0, '#b4e1ff54')
        halo.addColorStop(1, '#86d8ec00')
        c.fillStyle = halo
        c.fillRect(vesselX - size, vesselY - size, size * 2, size * 2)
      }
      paint(hull, vesselX, vesselY, side * k)
      const frame = ext * k
      const lx = Math.min(w - 10, cx + frame * 0.36)
      word(Math.min(w - 12, cx + frame * 0.47), 22, fmt(model.span) + '　最大跨度', 'right')
      line(lx, 33, lx, cy - frame * 0.26, '#89cde562', 1, [3, 4])
      line(lx, cy - frame * 0.26, cx + frame * 0.26, cy - frame * 0.2, '#89cde562', 1, [3, 4])
      const r = ship.length * k
      if (r < 8) stroke(vesselX, vesselY, 8, color, [3, 3])
      else if (r < 45) {
        for (const dir of [-1, 1]) {
          const xx = vesselX + dir * (r / 2 + 6)
          for (const dy of [-1, 1]) line(xx, vesselY, xx + dir * 3, vesselY + dy * 4, color)
        }
      }
      const detail = Math.max(43, r * 0.49 + 13)
      const y = stacked
        ? Math.min(h - 40, vesselY + Math.max(16, ship.height * k * 0.55 + 6))
        : Math.min(h - 56, vesselY + detail)
      measure(vesselX - r / 2, y, r, metres(ship.length))
      const labelY = stacked ? vesselY - Math.max(21, ship.height * k * 0.5 + 9) : vesselY - detail
      word(vesselX, labelY, ship.code + '  ' + ship.name, 'center', color, small ? 11 : 13)
      // The inset is explicitly magnified. The isolated silhouette below
      // it and the station still share the same orthographic scale.
      const available = labelY - 50
      const area = Math.min(189, 1.5 * available, vesselX * 2 - 42)
      if (!stacked && area > 109 && r < area * 0.39) {
        const gain = Math.floor(area / (side * k))
        const inset = side * k * gain,
          tall = Math.max((inset * ship.height) / side + 26, 58)
        const x = vesselX - (area + 16) / 2,
          y = labelY - tall - 32
        if (y > 25) {
          c.fillStyle = '#0f2132bd'
          c.strokeStyle = '#3c596f'
          c.fillRect(x, y, area + 16, tall)
          c.strokeRect(x + 0.5, y + 0.5, area + 16, tall)
          paint(hull, vesselX, y + tall / 2, inset)
          line(vesselX, y + tall, vesselX, labelY - 15, '#668c9c', 1, [2, 3])
          word(vesselX, y - 12, '舰体细节　×' + number(gain), 'center', '#a0bdc9', 11)
        }
      }
      if (stacked && r < 17 && vesselX > 120 && h >= 315) {
        const box = Math.min(105, vesselX - 65)
        const gain = Math.max(1, Math.floor(Math.min(box / side, 48 / ship.height) / k))
        const mid = 14 + box / 2
        if (gain > 1) {
          paint(hull, mid, vesselY, side * k * gain)
          word(mid, vesselY - 32, '细节 ×' + number(gain), 'center', '#a0bdc9', 11)
          line(mid + box / 2, vesselY, vesselX - Math.max(16, r + 7), vesselY, '#668c9c', 1, [2, 3])
        }
      }
      show(
        'hint',
        small ? '同一比例' : r < 8 ? '细圈只标位置，舰长小于 8 像素' : '同一比例 · 图中数值取自三维模型',
      )
      return
    }
    const axial = mode === 'face'
    const start = -safe - bay.lead - 580
    const end = denial ? -safe - bay.margin : bay.depth / 2
    const x = start + (end - start) * travel * travel * (3 - 2 * travel)
    const lim = Math.max(5000, side / 2)
    const minX = Math.min(-5200, start - side / 2 - 290),
      maxX = 9450
    const k = Math.min((w - 30) / (axial ? lim * 2.05 : maxX - minX), Math.max(40, h - 105) / (lim * 2))
    const cx = axial ? w / 2 : w / 2 - ((maxX + minX) * k) / 2
    const cy = h * 0.49
    background(w, h, k)
    const sx = axial ? cx : cx + x * k
    const rim = bay.bore * k * 0.5
    paint(port, axial ? cx : cx + bay.depth * k * 0.5, cy, k * 10000)
    if (!axial) {
      line(cx, cy - lim * k - 4, cx, cy + lim * k + 6, '#bef3ffb0', 1, [6, 4])
      line(cx + bay.depth * k, cy - lim * k - 4, cx + bay.depth * k, cy + lim * k + 6, '#bef3ff78', 1, [6, 4])
      measure(cx, cy - lim * k - 7, bay.depth * k, metres(bay.depth) + ' 净深', -1)
      for (const side of [-1, 1])
        line(cx, cy + side * rim, cx + bay.depth * k, cy + side * rim, '#8af3e775', 1, [5, 5])
      word(cx, cy + lim * k + 14, '坞口')
    } else {
      stroke(cx, cy, rim, '#86e4ebc0')
      measure(cx - rim, cy - lim * k - 7, rim * 2, '内径 ' + metres(bay.bore), -1)
    }
    stroke(sx, cy, safe * k, color, [4, 4])
    paint(hull, sx, cy, side * k)
    const width = (axial ? ship.beam : ship.length) * k
    const label = (axial ? '舰宽 ' : '舰长 ') + metres(axial ? ship.beam : ship.length)
    const yy = Math.min(h - 63, cy + Math.max(13, safe * k + 9))
    if (width >= 6 && sx > 56 && sx < w - 56) measure(sx - width / 2, yy, width, label)
    else {
      stroke(sx, cy, 7, color, [3, 3])
      word(sx < 70 ? 12 : sx, yy + 8, label, sx < 70 ? 'left' : 'center', color)
    }
    show(
      'hint',
      denial
        ? small
          ? '停靠受限'
          : '停靠受限 · 舰船停在坞口外'
        : axial
          ? '沿入口轴线观察'
          : small
            ? '虚线圆为回转范围'
            : '纵向剖切 · 虚线圆为回转范围',
    )
    show(
      'location',
      denial
        ? travel === 1
          ? '门外止步'
          : '未获准入'
        : travel >= 1
          ? '停稳'
          : x < -safe
            ? '接近坞口'
            : x < safe
              ? '通过坞口'
              : '移入泊位',
    )
  }

  const places = ['高安 NPC 站', '低安及零安 NPC 站', ...berths]
  $('where').replaceChildren(...['当前 NPC 站', ...places].map((t, i) => new Option(t, String(i))))
  function cell(name, value, css) {
    const td = element('td', undefined, css)
    td.dataset.title = name
    td.append(value)
    return td
  }
  function permitted(v, k) {
    if (k === 0) return v.high ? 0 : 1
    if (k === 1) return v.low ? 0 : 1
    return v.docks[k - 2]
  }
  function grade(n, label) {
    return cell(label, ['不可停', '可停靠', '仅出港'][n], ['fail', 'pass', 'only'][n])
  }
  function lengthLabel(a, b) {
    return a === b ? metres(a) : number(a, a % 1 ? 2 : 0) + ' – ' + metres(b)
  }
  function refLink(title, url) {
    const a = element('a', title + ' ↗')
    a.href = url
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    return a
  }
  function fillTables() {
    const mode = $('which').value,
      slot = Number($('where').value)
    const target = slot ? slot - 1 : site[3] >= 0.5 ? 0 : 1
    show('target', places[target])
    let count = 0
    const seen = []
    for (const group of familiesBySize) {
      const { family, members, sde, codes } = group
      const v = ships[members[0]]
      const access = permitted(v, target)
      if (mode === 'large' && !v.capital && !/货舰/.test(family)) continue
      if (
        (mode === 'permitted' && access !== 1) ||
        (mode === 'out' && access !== 2) ||
        (mode === 'blocked' && access !== 0)
      )
        continue
      const lengths = members.map((i) => ships[i].length)
      const tr = element('tr')
      if (members.includes(ship.i)) tr.setAttribute('aria-current', 'true')
      const entry = element('button', family + '　›')
      entry.title = '用 ' + v.code + '「' + v.name + '」与本站同尺对照'
      entry.append(element('small', codes))
      entry.onclick = () => {
        select(v, site, 'scale')
        $('scale').focus({ preventScroll: true })
        $('home').scrollIntoView()
      }
      const gap = v.side >= 0 ? metres(Math.floor(v.side)) : '超出 ' + metres(Math.ceil(-v.side))
      const sdeLabel = cell('EVE 类型数', String(group.count))
      sdeLabel.title = 'SDE groupID ' + sde.join(' / ')
      tr.append(
        cell('舰型', entry),
        cell('本作型号数', String(members.length)),
        cell('本作舰长', lengthLabel(Math.min(...lengths), Math.max(...lengths))),
        cell('NPC 单侧最小余量', gap, v.fits ? '' : 'fail'),
        grade(access, places[target]),
        sdeLabel,
        cell('EVE 数据半径', lengthLabel(group.min, group.max)),
      )
      seen.push(tr)
      count += members.length
    }
    $('families').replaceChildren(...seen)
    $('none').hidden = seen.length > 0
    show('summary', seen.length + ' 组　·　' + count + ' 个本作型号')
    $('works').replaceChildren(
      ...yards.map((y) => {
        const row = element('tr')
        const link = refLink(
          y.name,
          'http://127.0.0.1:8791/showroom.html?scale=1#' + ship.code + '/' + y.variant + '/port/0/0/home',
        )
        row.append(
          cell('设施', link),
          cell('类别', refLink(berths[y.key] + ' · 3D', 'berth-197.html#' + y.variant)),
          cell('本作最大跨度', metres(y.span)),
          cell('几何半径', metres(y.radius)),
          cell('信号半径', metres(y.signature)),
          grade(ship.docks[y.key], ship.code + ' 许可'),
          cell('参考类型', refLink(String(y.type), 'https://everef.net/types/' + y.type)),
        )
        return row
      }),
    )
  }
  $('where').onchange = fillTables
  $('which').onchange = fillTables
  const portRows = ports.map((p) => ({
    o: p,
    lookup: (
      p[4] +
      ' ' +
      p[5] +
      ' ' +
      models[p[2]].design +
      ' #' +
      p[0] +
      ' ' +
      p[3].toFixed(1)
    ).toLowerCase(),
  }))
  const hullRows = ships.map((v) => ({
    o: v,
    lookup: (v.code + ' ' + v.family + ' ' + v.name).toLowerCase(),
  }))
  let vessels = false,
    slice = 0
  const filters = [
    ['全部', () => true],
    ['白鹿径', (a) => a[0] === 1],
    ['低安', (a) => a[3] < 0.5 && a[3] > 0],
    ['高安', (a) => a[3] >= 0.5],
    ['零安', (a) => a[3] <= 0],
  ]
  const families = [
    ['全部', () => true],
    ['无畏舰', (v) => v.family.includes('无畏舰')],
    ['航母', (v) => v.family.includes('航母') || v.family.includes('母舰')],
    ['泰坦', (v) => v.family === '泰坦'],
    ['旗舰辅助舰', (v) => v.family === '旗舰辅助舰'],
    ['工业旗舰', (v) => v.family === '工业旗舰'],
  ]
  function list() {
    const q = $('needle').value.trim().toLowerCase().split(/\s+/)
    const groups = vessels ? families : filters
    $('segments').replaceChildren(
      ...groups.map(([s], i) =>
        chip(s, slice === i, () => {
          slice = i
          list()
        }),
      ),
    )
    const passed = (vessels ? hullRows : portRows).filter(
      (r) =>
        groups[slice][1](r.o) &&
        q.every((x) => (!vessels && /^#\d+$/.test(x) ? r.o[0] === Number(x.slice(1)) : r.lookup.includes(x))),
    )
    const choices = $('choices')
    show(
      'count',
      number(passed.length) +
        ' 个匹配' +
        (passed.length > 100 ? '　·　显示前 100 项，可输入星系或编号缩小范围' : ''),
    )
    choices.replaceChildren(
      ...passed.slice(0, 100).map(({ o }) => {
        const option = element('button')
        const text = vessels ? o.name : o[5].startsWith(o[4]) ? o[5] : o[4] + ' · ' + o[5]
        const name = element('span', text)
        const detail = vessels ? o.code + '　' + o.family : models[o[2]].design + '　#' + o[0] + ' / ' + o[1]
        name.append(element('small', detail))
        option.append(
          name,
          element('span', vessels ? metres(o.length) : o[3].toFixed(1) + '　' + fmt(models[o[2]].span)),
        )
        option.onclick = () => {
          $('picker').close()
          select(vessels ? o : ship, vessels ? site : o, mode)
        }
        return option
      }),
    )
    choices.scrollTop = 0
  }
  function pick(shipsOnly) {
    halt()
    vessels = shipsOnly
    slice = 0
    show('what', shipsOnly ? '选择舰船' : '查找空间站')
    $('needle').placeholder = shipsOnly
      ? '舰名、舰型或编号，例如 XD-53'
      : '星系、站名或编号，例如 白鹿径 医研院'
    $('needle').value = ''
    list()
    $('picker').showModal()
    $('needle').focus()
  }
  $('needle').oninput = list
  $('needle').onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault()
      if (!e.repeat) $('choices').firstElementChild?.click()
    }
  }
  $('close').onclick = () => $('picker').close()
  $('ports').onclick = () => pick(false)
  $('vessels').onclick = () => pick(true)
  $('reset').onclick = () => select(ships[166], home)
  $('time').oninput = (e) => {
    halt()
    travel = Number(e.target.value) / 1000
    draw()
  }
  $('play').onclick = () => (run ? halt() : schedule())
  $('show').onclick = () => {
    travel = 0
    switchView('cut', true)
  }
  for (const k of modes) $(k).onclick = () => switchView(k)
  new ResizeObserver(draw).observe(img)
  document.querySelector('.brand').onclick = (e) => {
    e.preventDefault()
    $('reset').click()
    window.scrollTo(0, 0)
  }
  window.addEventListener('hashchange', () => {
    if (
      modes.includes(location.hash.split('/').at(-1)) ||
      ships.some((s) => s.code === location.hash.slice(1))
    )
      read()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) halt()
  })
  read()
})()
