import {
  esc,
  num,
  tab,
  title,
  note,
  pair,
  icon,
  field,
  input,
  form,
  when,
  stamp,
  option,
  pads,
  modify,
  empty,
  go,
  stars,
  jump,
} from './chartkit.js'
import { realmName, realmOf, isolated, reachKind, reachClass, railRoute } from './reach.js'
import { markFields, markWay, canSlipTo } from './mooring.js'
import { orbitOf, underway, leg, separation, bearingName } from './astrometry.js'
import { range3 } from './spatial.js'
import { grade } from './ui.js'

const levels = ['无权限', '查看', '使用', '管理', '管理员']
const terms = [
  [0, '永久'],
  [10800, '3 小时'],
  [172800, '2 天'],
]
const doneText = {
  create: '文件夹已建立',
  delete: '文件夹已删除',
  grant: '访问清单已更新',
  here: '已记录本舰位置',
  wreck: '已保存回收位置',
  favourite: '快捷航标已导入',
  copy: '航标已复制',
  connect: '已连接',
  disconnect: '已断开连接',
  offline: '已停用',
  online: '已启用',
  remove: '航标已移除',
  keep: '已取消过期时间',
  section: '子文件夹已创建',
  flatten: '子文件夹已撤销，航标已移入根目录',
  edit: '航标已更新',
  rename: '文件夹已改名',
  relabel: '子文件夹已改名',
}
const list = (b) => b.folders || []
const selected = (b) => list(b).find((f) => f.id === b.selected)
const entries = (b) => b.entries || []
const chosen = (v, b) =>
  v.bookPane === 'edit'
    ? entries(b).find((e) => e.ref === v.editRef)
    : entries(b).find((e) => e.ref === v.pinRef) || entries(b)[0]
const titleOf = (b, id) => esc(b.calls?.[id] || id)
const system = (m) => realmName(stars[m.id], markWay(m))
const local = (s, m) => realmOf(s.scene.sector.id, orbitOf(s)) === realmOf(m.id, markWay(m))
const quick = (s) => s.brief?.career?.markers || []
const isWriter = (s, f, e) => f.level >= 3 || (f.level === 2 && s.id === e?.author)
const sectors = (b) => [[0, '根目录'], ...(b.sections || []).map((h) => [h.id, h.name])]
const noteText = (v, k, init = '') => String(field(v, k, init)).trim()
const op = (label, mode, args = {}, cls = 'small', reason = '') =>
  tab('location', label, { mode, ...args }, cls, reason)

let serial = 0
function signature(s) {
  return [s.id, s.scene.sector.id, orbitOf(s)].join('/')
}
function ask(c, mode = '', args = {}, extra = {}) {
  const { s, v } = c
  const seq = (serial = (serial + 1) >>> 0)
  const pins = {
    folder: v.directory || 0,
    revision: selected(v.board || {})?.rev || 0,
    seq,
    query: v.pinQuery || '',
    sub: v.pinSub || 0,
    local: !!v.pinLocal,
    page: v.indexPage || 0,
    ...args,
  }
  v.requested = performance.now()
  v.folderStamp = signature(s)
  v.folderSeq = seq
  if (mode) {
    if (!c.send('locations', { mode, ...extra, pins })) {
      v.problem = '尚未连接星域'
      return
    }
    v.folderBusy = v.requested
  } else s.request('locations', { pins })
}
export function need(c) {
  if (!c.v.folderBusy) ask(c)
}
export function poll(c) {
  const { s, v } = c
  const age = performance.now() - (v.requested || 0)
  if (v.folderBusy && age > 7000) {
    v.folderBusy = 0
    v.problem = '回复超时，请核对航标库'
  }
  if (!v.folderBusy && (age > 1800 || v.folderStamp !== signature(s))) ask(c)
  c.refresh()
}
export function receive(c, m) {
  if (m.type !== 'locations' || m.seq !== c.v.folderSeq) return
  const { v } = c
  const vanished = v.directory && v.directory !== m.selected && !m.done && !m.problem
  if (vanished) {
    v.bookPane = 'list'
    v.pinRef = 0
    v.pinSub = 0
    v.indexPage = 0
    v.fields = {}
    v.pinQuery = ''
    v.problem = '文件夹已移除，请重新选择保存位置'
  }
  v.board = m
  v.directory = m.selected
  v.indexPage = m.page
  v.folderBusy = 0
  if (m.problem) v.problem = m.problem
  if (m.done) {
    if (m.done === 'favourite' || m.done === 'here' || m.done === 'wreck') {
      delete v.importIndex
      delete v.wreckMark
    }
    v.problem = ''
    v.receipt = { text: doneText[m.done] || '已保存', time: performance.now() }
    v.fields = {}
    if (
      m.done !== 'grant' &&
      m.done !== 'section' &&
      m.done !== 'flatten' &&
      m.done !== 'relabel' &&
      m.done !== 'rename'
    ) {
      v.bookPane = (m.done === 'create' || m.done === 'connect') && v.importIndex != null ? 'new' : 'list'
      v.pinRef = m.last || 0
    }
    if (m.last || ['create', 'connect', 'disconnect', 'delete', 'flatten'].includes(m.done)) {
      const filtered = v.pinQuery || v.pinSub || v.pinLocal || v.indexPage
      v.pinQuery = ''
      v.pinSub = 0
      v.pinLocal = false
      v.indexPage = 0
      if (filtered && !m.reset) ask(c)
    }
  }
  c.refresh()
}
function shelf(v, b) {
  const slots = (shared) =>
    list(b)
      .filter((f) => !!f.shared === shared)
      .map((f) =>
        tab(
          'folderSelect',
          `<i class="${f.live && f.level ? 'ct-diode' : ''}"></i><span>${esc(f.name || '访问已撤销')}<small>${levels[f.level]} · #${f.id}</small></span><b>${num(f.count)}</b>`,
          { folder: f.id },
          'ct-folio' + (b.selected === f.id ? ' selected' : ''),
        ),
      )
      .join('')
  return `<aside class="ct-books" data-key="shelves">
 ${title('个人', b.personal + ' / 5 已启用')}
 ${slots(false) || note('尚无个人文件夹')}
 ${title('共享', b.shared + ' / 3 已启用')}
 ${slots(true) || note('连接后显示共享航标')}
 ${pads(modify('新建', { bookPane: 'create', fields: {} }, 'small'), modify('连接', { bookPane: 'join', fields: {} }, 'small'))}
 ${note('已创建 ' + b.owned + ' / 30　·　连接 ' + b.linked + ' / 30')}
 </aside>`
}
function launch(v, b, join) {
  return `<div class="ct-card ct-bookmake">${title(join ? '连接共享文件夹' : '创建航标文件夹')}
 ${
   join
     ? form('文件夹编号', input(v, 'connectCode', '', '例如 #129', 'maxlength="22"')) +
       note('向创建者取得编号，并请对方授予你或所在军团访问权限。')
     : form('名称', input(v, 'folderTitle', '', '例如　北岸出口', 'maxlength="32"')) +
       form(
         '类型',
         option(
           v,
           'folderKind',
           [
             [0, '个人 · 3,000 条'],
             [1, '共享 · 500 条'],
           ],
           0,
           '文件夹类型',
         ),
       ) +
       form('默认时限', option(v, 'life', terms, 0, '默认时限'))
 }
 ${pads(op(join ? '连接共享文件夹' : '创建文件夹', join ? 'connect' : 'create', {}, 'primary'), b.selected ? modify('取消', { bookPane: 'list' }, 'small') : '')}
 ${note('启用后可直接导航。共享航标在新增后 2 分钟完成同步，期限由保存时选择的设置决定。')}
 </div>`
}

function pinList(s, v, b, f, e) {
  const query = input(v, 'addressQuery', v.pinQuery || '', '搜名称、星系、作者或说明', 'maxlength="64"')
  const tree = option(v, 'branchPick', [[0, '全部子目录'], ...sectors(b).slice(1)], v.pinSub || 0, '子文件夹')
  const range = modify(
    v.pinLocal ? '仅本星系' : '全星域',
    { pinLocal: !v.pinLocal, indexPage: 0, request: true },
    'small ' + (v.pinLocal ? 'primary' : ''),
  )
  const items = entries(b)
    .map((o) => {
      const m = o.point,
        near = local(s, m),
        k = reachClass(m.id, markWay(m)),
        subtitle = k ? 'C' + k : grade(stars[m.id].security)
      const delay = f.shared && o.at + 120 > s.now()
      return tab(
        'locationPick',
        `<span><b>${esc(m.name)}</b><small>${subtitle}　${esc(system(m))}${near ? '　· 本地' : ''}</small></span><span><strong>${titleOf(b, o.author)}</strong><small class="${delay ? 'ct-gold' : ''}">${delay ? '同步 ' + when(s, o.at + 120) : o.until ? when(s, o.until, '已过期') : '永久'}</small></span>`,
        { ref: o.ref },
        'ct-entry' + (o.ref === e?.ref ? ' selected' : ''),
      )
    })
    .join('')
  return `<div class="ct-addresses">
 <div class="ct-find">${query}${op('搜索', 'search')}${tree}${range}</div>
 <div class="ct-index">${title('航标　/　星系', '创建人　/　有效期')}</div>
 <div class="ct-scrollmarks" data-key="rows-${f.id}-${b.page}-${v.pinSub || 0}">
 ${items || empty('这里没有航标', 'flag', '保存本舰坐标、导入快捷航标，或调整筛选条件。')}</div>
 <div class="ct-pages"><small>${b.total} 条　${b.page + 1} / ${b.pages}</small>
 ${modify('上一页', { indexPage: b.page - 1, request: true }, 'small', b.page ? '' : '已在首页')}
 ${modify('下一页', { indexPage: b.page + 1, request: true }, 'small', b.page + 1 < b.pages ? '' : '已在末页')}</div>
 </div>`
}

const pane = (label, bookPane, cls = 'small') => modify(label, { bookPane, fields: {} }, cls)
function details(s, v, b, f, e) {
  if (!e)
    return `<div class="ct-card">${title('航标详情', '未选中')}${note(f.level >= 2 ? '选中一条航标查看坐标、使用条件和导航。' : '已连接。可以查看创建人共享的航标。')}</div>`
  const m = e.point,
    way = markWay(m),
    near = local(s, m),
    same = near && orbitOf(s) === way
  const line = same && s.me ? range3(m, s.me) : 0
  const distance = !near
    ? '异地'
    : same
      ? num(Math.round(line * 1000)) + ' m'
      : separation(leg(m.id, orbitOf(s), way, s.self.class || 0).au)
  const cooling = f.shared && e.at + 120 > s.now()
  const wait = cooling ? '同步 ' + when(s, e.at + 120) : ''
  const inactive = (e.until && e.until <= s.now() ? '航标已过期' : '') || wait
  const rail = near ? railRoute(orbitOf(s), way) : ''
  const why =
    inactive ||
    (rail === 'rail' ? '请用加速轨道前往下一层，或先向外跃迁' : '') ||
    (s.self.docked ? '请先离港' : underway(s) ? '航行中' : '')
  const crossing = isolated(way) || isolated(orbitOf(s))
  const ready = near
    ? op(
        same
          ? canSlipTo(s, m)
            ? '定点滑跃'
            : '接近坐标'
          : rail === 'rail'
            ? '需经加速轨道'
            : rail === 'entrance'
              ? '跃迁至入口'
              : '跃迁至航标',
        'fly',
        { ref: e.ref },
        'primary',
        why,
      )
    : crossing
      ? jump('soundchart', '核对虫洞通行记录', { chartMode: 'chain' }, 'small')
      : go('map', '规划星门航线', { tab: 'planner', item: m.id }, 'small')
  const copies = list(b)
    .filter((k) => k.id !== f.id && k.live && k.level >= 2)
    .map((k) => [k.id, k.name])
  const write = isWriter(s, f, e)
  return `<div class="ct-card ct-bookdetail" data-place="${e.ref}">
 ${title(esc(m.name), f.shared ? '共享' : '个人')}
 <div class="ct-landmark"><div>${icon('location', 28)}<span>${esc(bearingName(s, way, m.id))}</span></div>
 <small>${[m.x, m.y, m.z || 0].map((n, i) => 'XYZ'[i] + ' ' + n.toFixed(2)).join('　')} km</small>
 ${pads(
   rail === 'entrance' && !s.self.docked
     ? option(
         v,
         'railGap',
         [0, 10, 20, 30, 50, 70, 100].map((n) => [n, '入口落距 ' + n + ' km']),
         0,
         '死亡空间入口落距',
       )
     : '',
   ready,
   s.self.docked && near ? tab('castoff', '离港', {}, 'small') : '',
 )}</div>
 ${pair('距离', distance)}
 ${pair('创建人', titleOf(b, e.author))}
 ${pair('保存时间', stamp(e.at))}
 ${pair('到期', e.until ? when(s, e.until, '已过期') : '永久')}
 ${pair('子文件夹', esc((b.sections || []).find((k) => k.id === e.group)?.name || '根目录'))}
 ${e.description ? note(esc(e.description)) : ''}
 ${cooling ? note('共享同步中，' + wait.slice(3) + ' 后可跃迁。', 'caution') : ''}
 ${rail === 'rail' ? note('同一死亡空间内不能跨层跃迁。请经加速轨道前进，或先跃迁到外部再返回入口。', 'caution') : rail ? note('落距以首层加速轨道为准。到达入口后，请逐层通行。') : reachKind(way) === 9 ? note('航标只保存坐标，无法保证虫洞仍在。') : ''}
 ${write ? pads(modify('编辑', { bookPane: 'edit', editRef: e.ref, editVersion: f.rev, fields: {} }, 'small'), e.until ? op('永久保留', 'keep', { ref: e.ref }) : '', op('删除', 'remove', { ref: e.ref }, 'small warning')) : ''}
 ${f.level >= 2 && copies.length ? `<div class="ct-copy">${option(v, 'copyFolder', copies, copies[0][0], '复制目标文件夹')}${op('复制到', 'copy', { ref: e.ref }, 'small', inactive)}</div>` : ''}
 </div>`
}
function editor(s, v, b, f, e) {
  const editing = v.bookPane === 'edit'
  if (editing && (!e || f.rev !== v.editVersion))
    return note('航标库有更新。请在列表中重新选择航标再编辑。', 'caution') + pads(pane('返回列表', 'list'))
  const marks = quick(s)
  const saved = editing ? e.point : null
  const ix = +field(v, 'pickQuick', v.importIndex ?? -1)
  const group = +field(v, 'destination', editing ? e.group || 0 : v.pinSub || 0)
  const defaults = group ? (b.sections || []).find((h) => h.id === group)?.default : b.default
  const wreck = !editing && ix === -2 ? v.wreckMark : null
  const defaultName = editing ? saved.name : wreck?.name || marks[ix]?.name || bearingName(s)
  const blocked = editing
    ? ''
    : wreck &&
        (s.self.docked ||
          wreck.origin !== s.scene.sector.id + 1 ||
          wreck.item !== orbitOf(s) ||
          !s.entities.some((e) => e.id === wreck.target))
      ? '残骸或货柜已离开本航区'
      : ix >= 0
        ? !marks[ix]
          ? '快捷航标已变更'
          : ''
        : s.self.docked
          ? '请先出港'
          : reachKind(orbitOf(s)) === 11
            ? '深渊中不能保存'
            : underway(s)
              ? '航行中'
              : ''
  const modes = [
    ...(v.wreckMark ? [[-2, '回收点 · ' + v.wreckMark.name]] : []),
    [-1, '本舰当前位置'],
    ...marks.map((x, i) => [i, '快捷航标 · ' + x.name]),
  ]
  return `<div class="ct-card ct-bookedit">
 ${title(editing ? '编辑航标' : '保存航标', esc(f.name))}
 ${!editing ? form('坐标来源', option(v, 'pickQuick', modes, v.importIndex ?? -1, '坐标来源')) : ''}
 ${form('名称', input(v, 'placeLabel', defaultName.slice(0, 32), '地点名称', 'maxlength="32"'))}
 ${form('说明', input(v, 'placeNote', editing ? e.description || '' : '', '例如　低安出口、仅限小型舰', 'maxlength="96"'))}
 ${form('归档位置', option(v, 'destination', sectors(b), group, '归档位置'))}
 ${!editing ? form('到期', option(v, 'expires', terms, defaults || 0, '到期时间')) : ''}
 ${note(blocked, 'caution')}
 ${wreck ? note('保存所选目标的固定坐标。航标不会延长残骸或货柜的存在时间。') : ''}
 ${f.shared ? note('此文件夹的读者都可见。新增航标同步 2 分钟后可用于跃迁。', 'caution') : ''}
 ${pads(op(editing ? '保存更改' : '保存航标', editing ? 'edit' : wreck ? 'wreck' : ix >= 0 ? 'favourite' : 'here', editing ? { ref: e.ref } : {}, 'primary', blocked), pane('取消', 'list'))}
 </div>`
}
function settings(s, v, b, f) {
  const owner = s.id === f.owner
  const acl = `<div class="ct-card">
 ${title('访问清单', '共享文件夹 #' + f.id)}
 ${form(
   '对象',
   option(
     v,
     'grantType',
     [
       [0, '指定飞行员'],
       [1, '军团'],
     ],
     0,
     '授权对象',
   ),
 )}
 ${+field(v, 'grantType') ? form('军团编号', input(v, 'corpId', String(b.guild || ''), '军团编号')) : form('飞行员编号', input(v, 'userId', '', '粘贴对方的 ID', 'maxlength="76"'))}
 ${form(
   '权限',
   option(
     v,
     'rank',
     levels.slice(1).map((name, i) => [i + 1, name]),
     1,
     '权限等级',
   ),
 )}
 ${note(['', '可以查看并跃迁。', '可以新增和复制航标，也可编辑、移除自己保存的航标。', '还可整理子文件夹、编辑和移除他人保存的航标。', '还可修改访问清单和文件夹名称，或删除整个文件夹。'][+field(v, 'rank', 1)])}
 ${pads(op('授予权限', 'grant', {}, 'primary'))}
 ${pair('创建人', titleOf(b, f.owner))}
 ${(b.granted || []).map((k) => `<div class="ct-grantee"><span>${esc(k.name)}<small>${k.guild ? '军团 #' + k.guild : esc(k.user)}</small></span><b>${levels[k.level]}</b>${op('撤销', 'revoke', { user: k.user, guild: k.guild })}</div>`).join('')}
 </div>`
  const sections =
    f.level >= 3 && f.live
      ? `<div class="ct-card">
 ${title('子文件夹', '继承本文件夹权限')}
 ${form('名称', input(v, 'sectionName', '', '子文件夹名', 'maxlength="32"'))}
 ${pads(op('添加子文件夹', 'section'))}
 ${(b.sections || []).map((g) => `<div class="ct-grantee"><span>${esc(g.name)}</span>${op('改名', 'relabel', { group: g.id })}${op('撤销', 'flatten', { group: g.id })}</div>`).join('')}
 ${note('输入新名称再点击改名。撤销子文件夹时，航标保留在根目录。')}
 </div>`
      : ''
  return `<div class="ct-dual"><div><div class="ct-card">
 ${title('文件夹设置', levels[f.level])}
 ${pair('编号', '#' + f.id)}${pair('创建人', titleOf(b, f.owner))}
 ${f.level >= 4 ? form('名称', input(v, 'bookName', f.name, '文件夹名称', 'maxlength="32"')) + pads(op('重命名', 'rename'), op('删除文件夹', 'delete', {}, 'warning small')) : ''}
 ${pads(op(f.live ? '停用' : '启用', f.live ? 'offline' : 'online'), !owner ? op('断开连接', 'disconnect') : '')}
 ${f.shared ? note('获得授权的飞行员可在航标库内输入编号 #' + f.id + ' 连接。停用后不会显示文件夹内的坐标。') : ''}
 </div>${sections}</div>
 ${f.shared && f.level >= 4 ? acl : ''}</div>`
}

function pages(s, v, b, f) {
  if (v.bookPane === 'join' || !f || v.bookPane === 'create') return launch(v, b, v.bookPane === 'join')
  if (!f.level)
    return `<div class="ct-card">${title('无法读取此文件夹', '#' + f.id)}${note('访问已撤销或军团关系已改变。')}${pads(op('断开连接', 'disconnect'))}</div>`
  const e = chosen(v, b)
  const newSpot = f.live && f.level >= 2
  const tools = `<header class="ct-shelfbar"><div><strong>${esc(f.name)}　<small>#${f.id}</small></strong><small>${f.shared ? '共享' : '个人'}　${num(f.count)} / ${f.shared ? '500' : '3,000'}　·　本地 ${num(f.local)}</small></div>
 <span>${pane('列表', 'list')}${newSpot ? pane('保存位置', 'new', 'primary small') : ''}${pane('设置', 'settings')}</span></header>`
  if (v.bookPane === 'settings') return tools + settings(s, v, b, f)
  if (!f.live)
    return (
      tools +
      `<div class="ct-card">${title('文件夹已停用')}${note('启用后即可查看航标。')}${pads(op('启用文件夹', 'online', {}, 'primary'))}</div>`
    )
  const edit = newSpot && (v.bookPane === 'new' || (v.bookPane === 'edit' && isWriter(s, f, e)))
  return (
    tools +
    `<div class="ct-bookbody${edit ? ' composing' : ''}">${pinList(s, v, b, f, e)}${edit ? editor(s, v, b, f, e) : details(s, v, b, f, e)}</div>`
  )
}
export function render(s, v, b) {
  return `<div class="ct-top"><div><strong>航标库</strong><small>本舰编号　${esc(s.id)}</small></div>
 ${go('map', '快捷航标', { tab: 'bookmarks' }, 'small')}${jump('soundchart', '虫洞航图', {}, 'small')}${jump('survey', '探针扫描', {}, 'small')}
 ${tab('refresh', '刷新', {}, 'small')}</div>
 <div class="ct-library">${shelf(v, b)}<main>${pages(s, v, b, selected(b))}</main></div>`
}
export function change(k, el, c, kind) {
  const { v } = c
  if (k === 'pickQuick') delete v.fields.placeLabel
  if (k === 'destination') delete v.fields.expires
  if (k === 'branchPick') {
    v.pinSub = +el.value
    v.indexPage = 0
    if (kind !== 'input') need(c)
  }
}
const parseId = (n) => {
  const id = String(n).trim().replace(/^#/, '')
  return /^\d+$/.test(id) && Number.isSafeInteger(+id) ? +id : 0
}
export function action(key, x, c) {
  const { s, v, refresh } = c,
    b = v.board,
    f = selected(b)
  if (v.folderBusy) return
  if (key === 'folderSelect') {
    Object.assign(v, {
      directory: x.folder,
      indexPage: 0,
      pinQuery: '',
      pinSub: 0,
      pinRef: 0,
      bookPane: 'list',
      fields: {},
    })
    return need(c)
  }
  if (key === 'locationPick') {
    v.pinRef = x.ref
    v.bookPane = 'list'
    if (v.fields) delete v.fields.copyFolder
    refresh()
    if (innerWidth < 850) document.querySelector('.ct-bookdetail')?.scrollIntoView({ block: 'nearest' })
    return
  }
  if (key !== 'location') return
  let { mode, ref, group } = x
  const args = { ref, group }
  let extra = {}
  const e = chosen(v, b)
  if (mode === 'edit' && (!e || e.ref !== ref || f.rev !== v.editVersion)) return
  if (mode === 'search') {
    v.pinQuery = noteText(v, 'addressQuery')
    v.indexPage = 0
    v.pinSub = +field(v, 'branchPick', v.pinSub || 0)
    return need(c)
  }
  if (mode === 'fly') {
    if (!e || e.ref !== ref || !f) return
    const m = e.point
    const rail = railRoute(orbitOf(s), markWay(m))
    if (rail === 'rail') return
    c.route.interrupt()
    const slip = canSlipTo(s, m)
    if (slip) s.pinSlip = { ...m }
    if (
      c.send(slip ? 'slipMark' : 'returnMark', {
        ...markFields(m, 0, orbitOf(s)),
        ...(rail === 'entrance' ? { rangeKm: +field(v, 'railGap', 0) } : {}),
        pins: { folder: f.id, ref },
      })
    )
      c.close()
    return
  }
  if (mode === 'connect') args.folder = parseId(field(v, 'connectCode'))
  if (mode === 'create')
    Object.assign(args, {
      name: noteText(v, 'folderTitle'),
      shared: !!+field(v, 'folderKind'),
      ttl: +field(v, 'life'),
    })
  if (mode === 'rename') args.name = noteText(v, 'bookName', f.name)
  if (mode === 'section' || mode === 'relabel') args.name = noteText(v, 'sectionName')
  if (mode === 'delete') args.name = f.name
  if (mode === 'grant' || mode === 'revoke') {
    if (mode === 'revoke') {
      Object.assign(args, { guild: !!x.guild, ref: x.guild, owner: x.user, level: 0 })
      mode = 'grant'
    } else {
      const guild = !!+field(v, 'grantType')
      Object.assign(args, {
        guild,
        level: +field(v, 'rank', 1),
        owner: guild ? '' : noteText(v, 'userId'),
        ref: guild ? parseId(field(v, 'corpId', b.guild)) : 0,
      })
    }
  }
  if (mode === 'copy') {
    const to = list(b).find((k) => k.id !== f.id && k.live && k.level >= 2)
    const dest = list(b).find((k) => k.id === +field(v, 'copyFolder', to?.id))
    if (!dest || e?.ref !== ref) return
    Object.assign(args, {
      from: f.id,
      folder: dest.id,
      revision: dest.rev,
      ttl: e.until ? e.until - e.at : 0,
    })
  }
  if (['here', 'favourite', 'edit', 'wreck'].includes(mode)) {
    const group = +field(v, 'destination', mode === 'edit' ? e?.group || 0 : v.pinSub || 0)
    const defaults = group ? (b.sections || []).find((h) => h.id === group)?.default : b.default
    const i = +field(v, 'pickQuick', v.importIndex ?? -1)
    const m = mode === 'wreck' ? v.wreckMark : quick(s)[i]
    Object.assign(args, {
      group,
      name: noteText(
        v,
        'placeLabel',
        mode === 'edit' ? e?.point.name : (m?.name || bearingName(s)).slice(0, 32),
      ),
      memo: noteText(v, 'placeNote', mode === 'edit' ? e?.description || '' : ''),
      ttl: +field(v, 'expires', defaults || 0),
    })
    if (mode === 'favourite') {
      if (!m) return
      extra = markFields(m, i, orbitOf(s))
    } else if (mode === 'wreck') {
      if (!m || i !== -2) return
      extra = { origin: m.origin, item: m.item, target: m.target }
    } else if (mode === 'here') extra = { origin: s.scene.sector.id + 1, item: orbitOf(s) }
  }
  const warn = {
    delete: '将删除文件夹内的所有航标，已连接的飞行员也会失去访问权。',
    remove: '删除后无法撤销，正在执行的航行不受影响。',
    flatten: '子文件夹内的航标会保留在根目录。',
    revoke: '从本项授权中移除该成员，其他权限来源不受影响。',
    disconnect: '再次连接需要文件夹编号与权限。',
  }[x.mode]
  const run = () => {
    ask(c, mode, { folder: f?.id || 0, revision: f?.rev || 0, ...args }, extra)
    refresh()
  }
  if (warn) return c.confirm('确认操作 · ' + f.name, warn, run, '确认')
  run()
}
