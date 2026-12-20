import { icon, escapeHTML as esc } from './icons.js'
import { button, inset, empty, go } from './controls.js'
import { pages } from './establishment.js'

const roles = { '-1': '屏蔽', 0: '移除', 1: '成员', 2: '主管', 3: '管理员' }
const tariff = (n) => (n / 100).toFixed(2) + '%'
const cx = (n) => (n === -1 ? 'ban' : n > 0 ? 'permit' : '')
const dec = (key, label, params = {}, cls = '', why = '') =>
  button('gate' + key, label, params, 'small ' + cls, why)
const tab = (slot, caption, on) => dec('Tab', caption, { slot }, on ? 'here' : 'text')
const opts = (entries, selected) =>
  entries
    .map(([k, x]) => `<option value="${esc(k)}"${k == selected ? ' selected' : ''}>${esc(x)}</option>`)
    .join('')
const pill = (n) => `<em class="seal ${cx(n)}">${roles[n] || '未匹配'}</em>`
const submit = (label, cls = '') => `<button type="submit" class="btn small ${cls}">${label}</button>`
const pickProfile = (rows, id) => rows?.find((x) => x.id === id)
function folder(v, u) {
  const profile = u.slot >= 4,
    options = profile ? u.profiles : u.lists,
    title = profile ? '建筑配置' : '访问名单'
  const creating = v.gateEdit === 'new' || v.gateEdit === 'copy' || !options?.length
  const card = u.selected
  const filing = (kind, label) =>
    dec('Edit', label, { edit: kind }, v.gateEdit === kind ? 'here' : 'text')
  return `<aside class="seal-files">
  <div class="seal-top"><b>${title} · ${options?.length || 0}</b>${filing('new', '＋ 新建')}</div>
  <div class="seal-folders" data-key="files-${profile}">
  ${(options || [])
    .map(
      (
        x,
      ) => `<button type="button" class="seal-folder" data-do="gateSelect" data-id="${x.id}" aria-pressed="${card?.id === x.id}">
  ${icon(profile ? 'station' : 'guild', 18)}<span><b>${esc(x.name)}</b>
  <small>${profile ? x.count + ' 服务  ·  ' + x.uses + ' 建筑' : roles[x.rank] + '  ·  ' + x.count + ' 条'}</small></span></button>`,
    )
    .join('')}
  </div>
  ${
    creating
      ? `<form class="seal-new" data-form="gateNew"><label>${v.gateEdit === 'copy' ? '副本名称' : '新建' + title}<input aria-label="${title}名称" name="label" maxlength="36" required autocomplete="off" placeholder="限 36 字"></label>
  ${profile && v.gateEdit !== 'copy' ? '<select name="base" aria-label="初始授权"><option value="1">本团全服务</option><option value="0">空白 · 无人可用</option></select>' : ''}
  ${submit(v.gateEdit === 'copy' ? '创建副本' : '创建' + title, 'primary')}</form>`
      : ''
  }
  ${profile ? `<small>仅团长和执行官可以应用配置。私人部署物保留独立策略。</small>` : `<div class="seal-default">${icon('guild', 16)} 本军团　·　内置</div><small>内置名单按军团成员实时更新。主管与管理员才能查看自建名单。</small>`}
 </aside>`
}
function query(v, u, placeholder) {
  return `<form class="seal-find" data-form="gateSearch">
 <input type="search" aria-label="查找授权对象" name="name" maxlength="30" value="${esc(v.query || '')}" placeholder="${placeholder}" autocomplete="off">
 ${submit('查找')} ${v.query ? dec('Clear', '重置', {}, 'text') : ''}
 <small>${u.total} 条</small></form>${pages(u.total, u.from)}`
}
function log(u) {
  return (
    (u.history || [])
      .map(
        (x) =>
          `<div class="seal-event"><time>${new Date(x.at * 1000).toISOString().slice(0, 16).replace('T', ' ')}</time><span>${esc(x.actor || '系统')}</span><b>${esc(x.detail)}</b></div>`,
      )
      .join('') + pages(u.total, u.from)
  )
}
function identity(v, u) {
  const x = u.selected,
    profile = u.slot >= 4
  if (v.gateEdit === 'info') {
    return `<div class="seal-info">
 <form data-form="gateName"><input name="label" maxlength="36" required aria-label="新名称" value="${esc(x.name)}">${submit('更名')}</form>
 <form data-form="gateAbout"><textarea aria-label="说明" maxlength="180" name="description" placeholder="用途和联系办法">${esc(u.about || '')}</textarea>${submit('保存说明')}</form>
 ${dec('Delete', '删除' + (profile ? '配置' : '名单'), {}, 'red', x.uses ? '仍被引用，请先解除关联' : '')}
 ${dec('Edit', '关闭编辑', { edit: '' }, 'text')}</div>`
  }
  const editable = profile || x.rank === 3
  return `<div class="seal-title"><div><h3>${esc(x.name)}</h3>
 <small>${profile ? x.uses + ' 座建筑使用中' : roles[x.rank] + '　·　被 ' + x.uses + ' 份配置引用'}　·　第 ${x.revision} 次修订</small></div>
 ${editable ? dec('Edit', '编辑', { edit: 'info' }, 'text') : ''}${profile ? dec('Edit', '复制配置', { edit: 'copy' }, 'text') : ''}
 </div>${u.about ? `<p class="seal-note">${esc(u.about)}</p>` : ''}`
}
function person(u, r) {
  const admin = u.selected.rank === 3,
    visible = admin || r.rank < 2,
    key = r.key
  let choices = key === '*' ? [1] : r.kind === '驾驶员' && admin ? [1, 2, 3, -1] : [1, -1]
  if (r.rank) choices.push(0)
  const action = visible
    ? `<form data-form="gateRole">
 <input type="hidden" name="key" value="${esc(key)}"><select aria-label="${esc(r.name)}的身份" name="role">
 ${opts(
   choices.map((n) => [n, roles[n]]),
   r.rank || 1,
 )}
 </select>${submit(r.rank ? '修改' : '加入', r.rank ? '' : 'primary')}</form>`
    : ''
  return `<div class="seal-person" data-key="${esc(key)}">
 ${icon(key === '*' ? 'map' : r.kind === '驾驶员' ? 'skills' : 'guild', 19)}
 <span><b>${esc(r.name)}</b><small>${r.kind}${key === u.me ? '　·　本人' : ''}</small></span>
 ${r.rank ? pill(r.rank) : ''}${action}</div>`
}
function members(v, u) {
  const adding = u.slot === 2
  if (u.slot === 3) return log(u)
  let body = adding
    ? `<div class="seal-whole"><span>${icon('map', 17)}　所有人<span>　允许未单独列出的驾驶员</span></span>${dec('Everyone', '公开加入', {}, '')}</div>`
    : ''
  body += query(v, u, adding ? '查找驾驶员、军团或联盟' : '筛选名单中的对象')
  if (!u.entries?.length)
    return (
      body +
      `<p class="seal-note">${adding && !v.query ? '输入名称或组织标识，查找后选择要授予的身份。' : '没有匹配的对象。'}</p>`
    )
  return (
    body +
    u.entries.map((r) => person(u, r)).join('') +
    (!adding
      ? `<p class="seal-note">同一名单按个人、军团、联盟、所有人的顺序匹配。删除条目会恢复下一层设置。</p>`
      : '')
  )
}
function assignments(v, u) {
  const x = u.selected
  const existing = (u.sites || []).filter((s) => s.profile === x.id),
    available = (u.sites || []).filter((s) => s.profile !== x.id)
  function block(rows, remove) {
    if (!rows.length) return ''
    return `<form data-form="${remove ? 'gateDetach' : 'gateAssign'}" class="seal-batch">
 <div class="seal-top"><b>${remove ? '已应用' : '可切换'}　${rows.length}</b>${submit(remove ? '恢复独立策略' : '对所选应用配置', remove ? '' : 'primary')}</div>
 ${rows
   .map(
     (s) => `<label data-key="site-${s.id}"><input type="checkbox" name="selected" value="${s.id}">
 <span><b>${esc(s.title)}</b><small>${esc(s.location)}　·　${esc(s.model)}</small></span>
 <span>${s.profile ? esc(pickProfile(u.profiles, s.profile)?.name || '其他配置') : '独立 · ' + ({ private: '私有', corp: '军团', public: '公开' }[s.policy] || '本地')}</span></label>`,
   )
   .join('')}</form>`
  }
  return (
    query(v, u, '建筑、星系或设施类型') +
    (u.sites?.length
      ? block(existing, true) + block(available, false)
      : empty(
          '没有匹配的军团建筑',
          '可在锚定时指定此配置。',
          go('industry', '远港设施', { tab: 'estates', yardTab: 'deploy' }),
        ))
  )
}
function rateField(rate, label) {
  return `<label class="seal-rate"><input type="number" name="price" min="0" max="100" step=".01" aria-label="${esc(label)}费率" value="${(rate / 100).toFixed(2)}" required>%</label>`
}
function grantEditor(u, s) {
  const options = [{ id: 0, name: '本军团' }, ...(u.lists || [])].filter(
    (x) => !s.matches?.some((m) => m.id === x.id),
  )
  const lines = (s.matches || [])
    .map(
      (
        m,
      ) => `<div class="seal-bound" data-key="${s.key}-${m.id}"><span><b>${esc(m.name)}</b>${!m.id ? '<small>自动更新</small>' : ''}</span>
 ${s.tax ? `<form data-form="gateRate"><input type="hidden" name="id" value="${m.id}"><input type="hidden" name="key" value="${s.key}">${rateField(m.rate, m.name)}${submit('改费率')}</form>` : ''}
 ${dec('Unlink', '解除', { id: m.id, key: s.key }, 'text red')}</div>`,
    )
    .join('')
  return `<div class="seal-grants">${s.key==='gunnery'?'<p class="seal-note">授权人员可使用公共储罐中的弹药。另需授予停靠权限。</p>':''}${lines}
 ${
   options.length
     ? `<form class="seal-bound" data-form="gateGrant">
 <input type="hidden" name="key" value="${s.key}"><select name="id" aria-label="授权名单">${opts(options.map((x) => [x.id, x.name]))}</select>
 ${s.tax ? rateField(0, '授权') : ''}${submit('授权', 'primary')}</form>`
     : `<p class="seal-note">全部可管理名单均已加入。${dec('Tab', '新建名单', { slot: 1 }, 'text')}</p>`
 }
 </div>`
}
function serviceRows(v, u, test) {
  return u.services
    .map((s) => {
      const state = s.result,
        opened = v.serviceKey === s.key
      const info = test
        ? state.granted
          ? `<b class="permit">准许 ${s.tax ? ' · ' + tariff(state.basis) : ''}</b>`
          : '<b class="ban">未获准</b>'
        : s.matches?.length
          ? `${s.matches.length} 张名单${s.tax ? '　' + [...new Set(s.matches.map((m) => tariff(m.rate)))].slice(0, 2).join(' / ') : ''}`
          : '未授权'
      const reason = () =>
        (s.matches || [])
          .map(
            (m) => `<div class="seal-proof"><b>${esc(m.name)}</b>
 ${m.source ? '按 ' + esc(m.source) + ' 匹配' : ''} ${m.role ? pill(m.role) : '无授权'}
 ${s.tax && m.role > 0 ? tariff(m.rate) : ''}${state.granted && state.list === m.id ? '<strong>采用</strong>' : ''}</div>`,
          )
          .join('') || '<p class="seal-note">这项服务没有关联名单。</p>'
      return `<div data-key="line-${s.key}" class="seal-service ${opened ? 'expanded' : ''}"><button type="button" data-do="gateService" data-key="${s.key}" aria-expanded="${opened}">
 <i>${opened ? '▾' : '▸'}</i><b>${s.label}</b><span>${info}</span></button>
 ${opened ? (test ? reason() : grantEditor(u, s)) : ''}</div>`
    })
    .join('')
}
function preview(v, u) {
  let out = query(v, u, '输入驾驶员名称进行权限预览')
  if (v.query)
    out +=
      (u.entries || [])
        .map(
          (r) =>
            `<div class="seal-person"><b>${esc(r.name)}</b>${dec('Preview', '核对权限', { pilot: r.key.slice(2) }, 'primary')}</div>`,
        )
        .join('') || '<p class="seal-note">没有找到驾驶员。</p>'
  return (
    out +
    `<div class="seal-top"><b>${esc(u.preview)}　·　${u.services.filter((s) => s.result.granted).length} / ${u.services.length} 项授权</b>${dec('Preview', '查看本人', { pilot: '' }, 'text')}</div>
 <p class="seal-note">点击服务查看名单判定。多张名单中任一放行即获准，按最低适用费率收费。实际使用还要满足设备、燃料和舰型条件。</p>` +
    serviceRows(v, u, true)
  )
}
export function accessBoard(s, v) {
  const u = s.social.permits
  if (
    !u ||
    u.slot !== (v.gateSlot || 0) ||
    s.social.query !== (v.query || '') ||
    (v.gateRef && u.selected && u.selected.id !== v.gateRef)
  )
    return empty('正在更新权限档案')
  const profile = u.slot >= 4,
    x = u.selected
  const deck = profile
    ? [
        ['服务授权', 4],
        ['应用建筑', 5],
        ['权限预览', 6],
        ['操作记录', 7],
      ]
    : [
        ['名单成员', 1],
        ['添加对象', 2],
        ['操作记录', 3],
      ]
  const tabs = deck.map(([name, k]) => tab(k, name, k === (u.slot || 1))).join('')
  let body = ''
  if (!x)
    body = profile
      ? empty('新建本团的建筑配置', '可先选择本团全服务，再单独调整每项授权。')
      : empty('创建第一张访问名单', '可以为驾驶员、军团或联盟分别设置身份。名单可同时用于多处设施。')
  else if (!profile) body = members(v, u)
  else if (u.slot === 5) body = assignments(v, u)
  else if (u.slot === 6) body = preview(v, u)
  else if (u.slot === 7) body = log(u)
  else
    body =
      '<p class="seal-note">展开服务，为每张名单单独授权或定价。未授权的服务对所有人关闭，包括管理员本人。</p>' +
      serviceRows(v, u, false)
  return inset(`<div class="seal-board">
 <div class="seal-bar">${icon('guild', 24)} <b>港务权限</b>
 ${tab(1, '访问名单', !profile)}${dec('Tab', '建筑配置', { slot: 4 }, profile ? 'here' : 'text', u.canEdit ? '' : '需要军团团长或执行官权限')}
 <span></span>${button('reload', '刷新', {}, 'text small')}</div>
 <div class="seal-body">${folder(v, u)}
 <div class="seal-main">${x ? identity(v, u) + `<div class="seal-tabs">${tabs}</div>` : ''}${body}</div>
 </div></div>`)
}

function move(ctx, slot, ref = 0, extra = {}) {
  ctx.update({
    query: '',
    gateSlot: slot,
    gateRef: ref,
    rollPage: 0,
    serviceKey: '',
    gateEdit: '',
    gatePilot: '',
    ...extra,
  })
}
function confirmChange(ctx, mode, params, label, description, after) {
  const u = ctx.s.social.permits,
    card = u.selected
  const packet = {
    op: 'access',
    mode,
    trade: u.corp || 0,
    ref: card?.id || 0,
    runId: card?.revision || 0,
    ...params,
  }
  ctx.confirm(
    label,
    description,
    () => {
      if (after) after()
      ctx.commit(packet)
    },
    label,
  )
}
function confirmRole(ctx, key, role) {
  const u = ctx.s.social.permits
  const who = key === '*' ? { name: '所有人', kind: '公开' } : u.entries?.find((x) => x.key === key)
  if (!who) return ctx.toast('请重新核对名单对象')
  if (role === who.rank) return ctx.toast('请选择新的身份')
  const impact =
    role === 0
      ? '移除后按更广泛的条目重新判断。'
      : role === -1
        ? '仅屏蔽这张名单的授权，其他名单仍可能放行。'
        : role >= 2
          ? '这名驾驶员将能编辑名单并查看条目。'
          : ''
  confirmChange(
    ctx,
    'listRole',
    { target: key, slot: role },
    '修改访问名单',
    '在「' +
      u.selected.name +
      '」将' +
      who.kind +
      '「' +
      who.name +
      '」设为' +
      roles[role] +
      '。' +
      impact +
      '本名单关联 ' +
      u.selected.uses +
      ' 份配置。',
    () => move(ctx, 1, u.selected.id),
  )
}
function linkRule(ctx, key, id, rate, remove) {
  const u = ctx.s.social.permits
  const spec = u.services.find((x) => x.key === key)
  const saved = spec?.matches?.find((x) => x.id === id)
  const live = id ? pickProfile(u.lists, id) : { name: '本军团' }
  const list = live || saved
  if (!list || !spec || (!saved && remove)) return ctx.toast('请重新选择服务与名单')
  if (!Number.isInteger(rate) || rate < 0 || rate > 10000)
    return ctx.toast('请输入 0 至 100 的费率，最多两位小数')
  const cost = !remove && spec.tax ? '，费率 ' + tariff(rate) : ''
  confirmChange(
    ctx,
    remove ? 'serviceRemove' : 'serviceAdd',
    { target: key, value: id, item: live?.revision || 0, price: rate },
    remove ? '解除服务授权' : '确认服务授权',
    '「' +
      u.selected.name +
      '」的' +
      spec.label +
      '将' +
      (remove ? '移除' : '授权') +
      '「' +
      list.name +
      '」' +
      cost +
      '。立即影响 ' +
      u.selected.uses +
      ' 座建筑。' + (key==='gunnery'&&!remove?'名单中的获准驾驶员可以接管建筑武器并消耗公共弹药。':''),
  )
}
export function accessAction(op, d, ctx) {
  const { s, v, update } = ctx
  const u = s.social.permits,
    x = u?.selected
  if (!u) return
  const profile = u.slot >= 4
  if (op === 'gateTab') return move(ctx, +d.slot, +d.slot >= 4 === profile ? x?.id || 0 : 0)
  if (op === 'gateSelect') return move(ctx, profile ? 4 : 1, +d.id)
  if (op === 'gateEdit') return update({ gateEdit: d.edit })
  if (!x) return
  if (op === 'gateService') return update({ serviceKey: v.serviceKey === d.key ? '' : d.key })
  if (op === 'gatePreview') return move(ctx, 6, x.id, { gatePilot: d.pilot })
  if (op === 'gateClear') return update({ query: '', rollPage: 0 })
  if (op === 'gateEveryone') return confirmRole(ctx, '*', 1)
  if (op === 'gateUnlink') return linkRule(ctx, d.key, +d.id, 0, true)
  if (op === 'gateDelete')
    return confirmChange(
      ctx,
      profile ? 'profileDelete' : 'listDelete',
      {},
      '删除' + (profile ? '配置' : '名单'),
      '删除「' + x.name + '」及其操作记录。删除后不能恢复。',
      () => move(ctx, profile ? 4 : 1),
    )
}
export function accessSubmit(form, ctx) {
  const { s, v, submitted, toast, update } = ctx
  const u = s.social.permits
  if (!u || !submitted) return
  const f = new FormData(submitted),
    field = (k) => String(f.get(k) || '').trim(),
    x = u.selected,
    profile = u.slot >= 4
  if (form === 'gateSearch') return update({ query: field('name'), rollPage: 0 })
  if (form === 'gateNew') {
    const copy = v.gateEdit === 'copy' && x
    const note = field('label')
    if (!note) return toast('请填写名称')
    const basis = +field('base')
    const hint = copy
      ? '沿用「' + x.name + '」的服务名单和费率，建筑仍使用原配置。'
      : profile
        ? basis
          ? '仅本军团可以使用每项服务，以后可逐项修改。'
          : '所有服务关闭，请先完成授权再应用到建筑。'
        : '你将成为首位管理员。'
    return confirmChange(
      ctx,
      copy ? 'copyProfile' : profile ? 'createProfile' : 'createList',
      { note, slot: basis },
      '确认创建',
      '新建「' + note + '」。' + hint,
      () => move(ctx, profile ? 4 : 1),
    )
  }
  if (!x) return
  if (form === 'gateName' || form === 'gateAbout') {
    const title = form === 'gateName',
      note = title ? field('label') : field('description')
    return confirmChange(
      ctx,
      (profile ? 'profile' : 'list') + (title ? 'Name' : 'About'),
      { note },
      '保存更改',
      title ? '将「' + x.name + '」更名为「' + note + '」。' : '更新「' + x.name + '」的说明。',
      () => update({ gateEdit: '' }),
    )
  }
  if (form === 'gateRole') return confirmRole(ctx, field('key'), +field('role'))
  if (form === 'gateGrant' || form === 'gateRate') {
    const basis = field('price')
    if (basis && !/^\d+(?:\.\d{1,2})?$/.test(basis)) return toast('费率最多保留两位小数')
    return linkRule(ctx, field('key'), +field('id'), Math.round(100 * +basis), false)
  }
  if (form === 'gateAssign' || form === 'gateDetach') {
    const assign = form === 'gateAssign'
    const selected = f.getAll('selected').map((id) => u.sites?.find((a) => a.id === +id))
    if (!selected.length || !selected.every(Boolean)) return toast('请先选择本页建筑')
    const label = assign ? '应用配置' : '恢复独立策略'
    const names = selected
      .slice(0, 3)
      .map((x) => x.title)
      .join('、')
    const detail = assign
      ? '将采用「' + x.name + '」，未授权服务会关闭。'
      : '将恢复各自原有的访问策略、费率和访客名单。'
    return confirmChange(
      ctx,
      assign ? 'assign' : 'detach',
      { parts: selected.map((row) => [row.id, row.profile]) },
      label,
      names + (selected.length > 3 ? '等' : '') + '共 ' + selected.length + ' 座建筑' + detail,
    )
  }
}
