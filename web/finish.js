import { portName } from './galaxy.js'
import { shipModel } from './shipkeys.js'
import { hullTypes, matchingHulls } from './berthlist.js'
import { icon, num, escapeHTML as esc } from './icons.js'
import { own, shipImg } from './ui.js'
import { go, pick, cmd, fly, section, cols } from './controls.js'

function swatch(c) {
  const motifs = [
    'M0 0H19L8 32H0Z M36 0H57L46 32H26Z',
    'M0 15H64V26H0Z M32 0H42V32H32Z',
    'M9 0H33L52 16 33 32H9L26 16Z',
    'M18 0H36L22 32H4Z M49 0H54L40 32H35Z',
    'M0 0H20L48 32H0Z M31 0H39L64 28V32H60Z',
    'M13 16A19 19 0 1 0 51 16A19 19 0 1 0 13 16Z M19 16A13 13 0 1 0 45 16A13 13 0 1 0 19 16Z',
    'M0 18Q15 8 28 14T64 6V23Q45 31 31 24T0 26Z',
    'M4 10 10 1H22L28 10 22 19H10Z M29 10 35 1H47L53 10 47 19H35Z M17 30 23 21H35L41 30 35 39H23Z',
  ]
  const lines = [
    'M18 32 29 0',
    'M0 11H64',
    'M38 0 57 16 38 32',
    'M42 0 28 32',
    'M24 0 53 32',
    'M0 16H64',
    'M0 10Q15 1 28 7T64 0',
    'M50 21H61',
  ]
  return `<span class="swatch"><svg aria-hidden="true" viewBox="0 0 64 32"><path fill="${c.base}" d="M0 0H64V32H0Z"/><path fill-rule="evenodd" fill="${c.band}" d="${motifs[c.pattern]}"/><path d="${lines[c.pattern]}" stroke="${c.light}" stroke-width="2.5" fill="none"/></svg></span>`
}
// The atelier keeps one row in the preview. Page selection follows the
// hull itself, so a direct link to a capital always opens the right sheet.
function paintStrip(s, v, rows) {
  const size = 8,
    count = rows.length
  const active = Math.max(
    0,
    rows.findIndex((r) => r.i === v.item),
  )
  const first = Math.floor(active / size) * size
  const last = Math.min(first + size, count)
  const page = (step, label, disabled) => {
    const i = Math.min(count - 1, Math.max(0, active + size * step))
    return `<button type="button" class="btn small" aria-label="${label}" title="${label}" data-page-step="${step}" data-do="pick" data-changes="${esc(JSON.stringify({ item: rows[i]?.i }))}" ${disabled ? 'disabled' : ''}>${icon(step < 0 ? 'left' : 'right', 14)}</button>`
  }
  const choices = [['all', '全部舰型'], ['own', '已拥有'], ...hullTypes.slice(1)]
  const selects = choices
    .map(
      ([key, label]) =>
        `<option value="${key}" ${key === (v.hullType || 'all') ? 'selected' : ''}>${label}</option>`,
    )
    .join('')
  const head = `<div class="paint-filter">
    <label>${icon('search', 14)}<input type="search" data-ct data-hull-filter="hullText" maxlength="64" aria-label="搜索涂装舰船" placeholder="舰名、编号或船厂" value="${esc(v.hullText || '')}"></label>
    <select data-ct data-hull-filter="hullType" aria-label="筛选涂装舰型">${selects}</select>
    <div class="paint-pages">${page(-1, '上一组舰船', !first)}<small aria-live="polite">${count ? first + 1 + '–' + last : '0'} / ${count}</small>${page(1, '下一组舰船', last === count)}</div>
  </div>`
  const clear = pick('清除筛选', { hullText: '', hullType: 'all', item: s.brief.career.active }, 'small')
  if (!count) return head + `<div class="berth-empty">没有符合条件的舰船${clear}</div>`
  const cards = rows
    .slice(first, last)
    .map(
      ({ i, h, is }) =>
        `<button class="btn paint-ship${i === v.item ? ' trial' : ''}${is ? ' owned' : ''}" type="button" data-do="pick" data-changes="${esc(JSON.stringify({ item: i }))}" title="${esc(h.name + ' · ' + h.family + ' · ' + h.code)}" aria-pressed="${i === v.item}">${shipImg(i)}<span>${esc(h.name)}</span></button>`,
    )
    .join('')
  return head + `<div class="paint-lineup">${cards}</div>`
}

export function atelier(s, v) {
  const data = s.catalog.paints,
    c = s.brief.career,
    id = v.item,
    h = s.catalog.hulls[id]
  const current = c.paints?.[id] || 0,
    n = v.paint ?? current,
    coat = data[n],
    setup = v.light || 0
  const unlocked = (p) => s.brief.ribbons & (1 << p.need)
  const options = data
    .map((p, i) =>
      pick(
        `${swatch(p)}<span>${p.name}<small>${p.source}</small></span>${i === current && own(c, id) ? icon('check', 15) : unlocked(p) ? '' : icon('lock', 13)}`,
        { paint: i },
        'paint-sample' + (i === n ? ' on' : ''),
      ),
    )
    .join('')
  const shelf =
    section('涂装收藏', `<small>${data.filter(unlocked).length} / ${data.length}</small>`) +
    `<div class="shelf-track">${options}</div>`
  const rows = matchingHulls(s, v)
  const lineup = paintStrip(s, v, rows)
  if (!rows.length) return cols(shelf, `<div class="paint-studio">${lineup}</div>`, 'atelier')
  const picked = rows.find((r) => r.i === id)
  if (!picked)
    return cols(
      shelf,
      `<div class="paint-studio">${lineup}<div class="berth-empty">请重新选择舰船</div></div>`,
      'atelier',
    )
  const lights = ['晴空', '琥珀', '极夜']
    .map((tag, i) => pick(tag, { light: i }, 'small ' + (i === setup ? 'selected' : '')))
    .join('')
  const approved = unlocked(coat),
    wearing = current === n && own(c, id)
  const state = !approved
    ? '未解锁 · 预览'
    : !own(c, id)
      ? '模拟舰体'
      : wearing
        ? '已使用'
        : picked.remote
          ? '异地预览'
          : '可换装'
  const summary = `<div class="swatch-notes"><div class="paint-caption"><div><small>${h.code}　/　${coat.source}</small>
 <h3>${coat.name}</h3></div><span class="grow"></span><span class="glaze">${[coat.base, coat.band, coat.light, coat.jet].map((color) => `<i style="--tin:${color}"></i>`).join('')}</span></div>
 <p>${coat.note}</p>
 ${picked.remote ? `<p class="paint-away">${icon('station', 14)} ${esc(portName(picked.here))}　·　换装需停靠本站</p>` : ''}
 <div class="apply-paint"><small>${approved ? icon('check', 15) + ' 永久授权　·　免费换装' : '获得「' + s.brief.titles[coat.need] + '」后解锁'}</small>
 <span class="grow"></span>
 ${n !== current ? pick('恢复预览', { paint: null }, 'small') : ''}
 ${!approved ? go('profile', '解锁条件', { tab: 'medals', item: coat.need }) : !own(c, id) ? go('ship', '前往机库', { tab: 'fleet', item: id }) : picked.remote && !wearing ? go('map', '规划航线', { item: picked.here, berth: true }, 'primary') : !s.self.docked && !wearing ? fly('dock', '停靠换装', null, 'primary') : cmd(wearing ? '已使用' : '应用至' + h.name, { op: 'enamel', item: id, value: n, ref: current }, 'primary', wearing ? '当前正在使用' : '')}</div>
 </div>`
  const main = `<div class="paint-studio">
 ${lineup}
 <div class="paint-world light-${setup}" style="--tin:${coat.light}">
  <div class="paint-top"><span>${h.name}<small>${num(h.length)} m</small></span><div>${lights}</div></div>
  <div class="model-holder" data-persist data-model="${shipModel(id)}" data-fit="${s.self.fit || 0}" data-paint="${n}" data-light="${setup}" style="--portrait:url('media/hulls/${shipModel(id)}.webp')"></div>
  <div class="paint-bottom"><span>${icon('ship', 14)}　${state}</span><small class="rotate-tag">拖动旋转　/　滚轮缩放</small><small class="still-tag">静态原色预览</small></div>
 </div>${summary}
 </div>`
  return cols(shelf, main, 'atelier')
}
