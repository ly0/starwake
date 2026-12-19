import {
  esc,
  num,
  stars,
  title,
  pads,
  pair,
  note,
  tab,
  field,
  form,
  input,
  qty,
  quote,
  go,
  empty,
  stat,
} from './chartkit.js'

const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + num(Math.abs(n))
const roles = { local: '仅本地', export: '输出', transit: '中转', import: '输入' }
const manual = {
  local: '只使用本星系的吊港与调配设备。切回本地会终止当前收发或中转服务。',
  export: '指定一个接收星系。对方接纳后，从吊港人力中优先划拨配额。调配设备增加的人力始终留在本地。',
  import: '选择至多三个来源。只有向本星系输出的中枢才会送来人力。接纳后，重新连通的线路会自动恢复。',
  transit: '允许同盟的人力沿本星系的常设星门通过。过境人力不占用本地资源，也不能分配给本地设备。',
}
const near = (y, id) => y.workforce?.nodes?.find((row) => row.id === id)
const area = (id) => esc(stars[id]?.name || '未知星系')
const home = (node) =>
  go(
    'map',
    area(node.realm) + ' · 在星图查看',
    { theme: 'workforce', item: node.realm, destination: node.realm, scope: 'workforce' },
    'small',
  )
const route = (ids) =>
  `<div class="labor-route">${ids.map((id, i) => `<span class="${i === 0 ? 'export' : i === ids.length - 1 ? 'import' : 'transit'}">${area(id)}</span>`).join('<em>›</em>')}</div>`
const pathOf = (peer, mode) => (mode === 'export' ? peer?.via : peer?.via?.slice().reverse())
function channel(y, e) {
  const from = near(y, e.from),
    to = near(y, e.to)
  const road = e.path?.length
    ? route(e.path)
    : `<div class="labor-route"><span>${esc(from?.name)}</span><em>⇢</em><span>${esc(to?.name)}</span></div>`
  return `<div class="labor-transfer" data-flow="${e.sent}" data-channel="${e.from}">
   <div>${road}${note(esc(e.why || ''), 'caution')}</div>
   <div><b class="${e.sent ? 'ct-good' : 'ct-gold'}">${num(e.sent)}</b> / ${num(e.amount)}<small>${e.path?.length ? e.path.length - 1 + ' 跳' : '待连接'}</small></div>
   </div>`
}
function pickPeer(node, want, peers) {
  const chosen = peers.includes(node.id)
  const canSet = want === 'import' || want === 'export'
  const hint =
    want === 'import' && node.offered
      ? '拟送 ' + num(node.offered)
      : want === 'export' && node.accepts
        ? '已接纳本地'
        : '吊港 ' + num(node.local)
  const detail = !node.available
    ? '暂停服务'
    : node.via?.length
      ? node.via.length - 1 + ' 跳'
      : '暂无通路'
  const disabled = want === 'import' && peers.length >= 3 && !chosen
  const meta = esc(JSON.stringify({ id: node.id }))
  const figure = `<div class="labor-sigil ${node.mode}">${roles[node.mode]}</div>
  <div><strong>${esc(node.name)}</strong><small>${esc(node.tag)} · ${detail}</small></div>
  <div class="labor-offer">${hint}<small>${canSet ? (chosen ? '已选择' : disabled ? '已达三处' : '选择') : '实送 ' + num(node.out || node.in || node.passing)}</small></div>`
  return canSet
    ? `<button type="button" class="labor-peer" aria-pressed="${chosen}" data-peer="${node.id}" data-key="staff-${node.id}" data-do="ct" data-cmd="crewPeer" data-meta="${meta}" ${disabled ? 'disabled' : ''}>${figure}</button>`
    : `<div class="labor-peer">${figure}</div>`
}
function crewState(v, y) {
  const x = y.settings
  const current = x.transport || { mode: 'local' }
  const draft = v.crewDraft?.site === x.id ? v.crewDraft : null
  return {
    mode: draft?.mode || current.mode,
    peers: draft?.peers || current.peers || [],
    current,
  }
}
export function clearDraft(v) {
  delete v.crewDraft
  if (v.fields) {
    delete v.fields.crewQuota
    delete v.fields.crewSearch
  }
}
export function crewAction(cmd, x, c) {
  const { v } = c
  const y = v.board?.pages?.stead
  if (!y?.settings || !y.workforce) return
  const { mode, peers, current } = crewState(v, y)
  const site = y.settings.id
  switch (cmd) {
    case 'crewMode':
      if (!roles[x.k]) return
      clearDraft(v)
      v.crewDraft = { mode: x.k, site, peers: x.k === current.mode ? current.peers || [] : [] }
      break
    case 'crewPeer':
      if (!near(y, x.id) || site === x.id) return
      if (!['import', 'export'].includes(mode)) return
      if (mode === 'import' && !peers.includes(x.id) && peers.length >= 3) return
      v.crewDraft = {
        site,
        mode,
        peers: peers.includes(x.id)
          ? peers.filter((id) => id !== x.id)
          : mode === 'export'
            ? [x.id]
            : peers.concat(x.id),
      }
      break
    case 'crewFill':
      v.fields ??= {}
      v.fields.crewQuota = x.n
      break
    case 'crewBrowse':
      break
    case 'crewRevert':
      clearDraft(v)
      break
    default:
      return
  }
  c.refresh()
  if (cmd === 'crewPeer') {
    const pane = document.querySelector('.labor-editor')
    if (pane && pane.nextElementSibling.offsetTop > pane.offsetTop + 50) {
      pane.scrollIntoView({ block: 'start' })
    }
  }
  if (cmd === 'crewBrowse') document.querySelector('.labor-list')?.scrollIntoView({ block: 'start' })
}
export function workforce(s, v, b, y, d, why) {
  const set = y.workforce
  if (!set) return note('正在读取联盟中枢与星门通路。')
  const node = near(y, d.id)
  if (set.why || !node)
    return `<div class="ct-pad"><div class="ct-card">${title('联盟人力运输', '主权中枢')}${note(esc(set.why || '请检查中枢归属。'), 'caution')}${pads(go('guild', '联盟议事厅', { tab: 'alliance' }), go('map', '查看领地', { theme: 'activity' }))}</div></div>`
  const f = y.budget
  const { mode, peers, current } = crewState(v, y)
  const selected = peers.map((id) => near(y, id))
  const active = (set.lines || []).filter(
    (e) => e.from === d.id || e.to === d.id || e.path?.includes(d.realm),
  )
  const left = Math.min(f.local, Math.max(0, f.labor + f.outgoing - f.jobs - f.incoming))
  const def = current.amount || Math.min(f.local, left)
  const amount = mode === 'export' ? Number(field(v, 'crewQuota', def)) : 0
  const diff =
    mode !== current.mode ||
    amount !== (current.amount || 0) ||
    [...peers].sort((a, b) => a - b).join(',') !== (current.peers || []).join(',')
  const block =
    why ||
    (!node.available
      ? '中枢暂不可用'
      : selected.some((p) => !p)
        ? '原中枢已失效，请重选'
        : mode === 'export' && peers.length !== 1
          ? '请选择一座接收中枢'
          : mode === 'export' && (!Number.isSafeInteger(amount) || amount <= 0 || amount > node.local)
            ? '请指定不超过吊港人力的正整数'
            : !diff
              ? '调配设置没有变化'
              : '')
  const query = String(field(v, 'crewSearch', ''))
    .toLowerCase()
    .trim()
  const candidates = set.nodes.filter(
    (m) =>
      m.id !== d.id &&
      (!query || m.name.toLowerCase().includes(query) || m.tag.toLowerCase().includes(query)),
  )
  const priority = (n) =>
    peers.includes(n.id)
      ? 4
      : (mode === 'import' && n.offered) || (mode === 'export' && n.accepts)
        ? 3
        : n.via
          ? 2
          : 1
  candidates.sort(
    (a, b) =>
      priority(b) - priority(a) ||
      (a.via?.length || 9999) - (b.via?.length || 9999) ||
      a.realm - b.realm,
  )
  const paths = selected.filter(Boolean).map((m) => {
    const legs = pathOf(m, mode)
    let issue = ''
    if (!legs?.length) issue = '通路中断，检查沿线星系的中转许可'
    else if (mode === 'export' && !m.accepts) issue = '等待对方把本地列入输入来源'
    else if (mode === 'import' && !m.offered) issue = '等待来源指定本星系'
    return `<div class="labor-proposal">${legs ? route(legs) : esc(m.name)}${note(issue, 'caution')}</div>`
  })
  const canPick = ['import', 'export'].includes(mode)
  return `<div class="labor" data-site="${d.id}" data-labor-mode="${node.mode}">
 <div class="labor-banner"><b>${esc(set.alliance)} <small>· ${set.nodes.length} 座中枢</small></b>
 <span class="labor-current ${node.mode}">${esc(node.name)} · ${roles[node.mode]}</span>${home(node)}</div>
 <div class="labor-balances">
 ${stat('吊港人力', num(node.local))}${stat('调配增量', signed(f.labor - node.local - node.in + node.out))}${stat('实际输入', signed(node.in), 'import')}${stat('实际输出', signed(-node.out), 'export')}${stat('过境人力', num(node.passing), 'transit')}${stat('本地可用', num(f.labor))}</div>
 <div class="dispatch-grid">
 <div class="ct-card labor-editor">
 ${title('运输设置', diff ? '尚未提交' : '已经生效')}
 <div class="labor-modes">${Object.entries(roles)
   .map(([k, label]) => tab('crewMode', label, { k }, k === mode ? 'selected' : ''))
   .join('')}</div>
 ${note(manual[mode])}
 ${mode === 'export' ? pads(form('输出配额', qty(v, 'crewQuota', def, node.local, 1, '输出配额')), tab('crewFill', '空余 ' + num(left), { n: left }, 'small', !left ? '无空余人力' : ''), tab('crewFill', '全部 ' + num(node.local), { n: node.local }, 'small', !node.local ? '没有吊港人力' : '')) : ''}
 ${canPick ? pair(mode === 'import' ? '输入来源' : '接收中枢', peers.length + ' / ' + (mode === 'export' ? 1 : 3)) : ''}
 ${canPick ? tab('crewBrowse', mode === 'import' ? '选择来源' : '选择接收中枢', {}, 'small labor-jump') : ''}
 ${paths.join('')}
 ${pads(quote('确认调配', 'yardWorkforce', { mode, count: amount, path: peers, ticket: d.id }, 5129, 'primary', block), tab('crewRevert', '撤销编辑', {}, '', !diff ? '没有改动' : ''), tab('postTab', '查看供能', { k: 'rack' }, 'small'))}
 ${note(esc(diff ? block : why), 'caution')}
 ${title('当前线路', active.length + ' 条')}
 ${active.map((e) => channel(y, e)).join('') || note('当前没有已登记的输出线路。双方分别指定对端，中间各站启用中转后即可输送。')}
 </div>
 <div class="ct-card labor-list">
 ${title(canPick ? (mode === 'export' ? '选择接收中枢' : '选择输出来源') : '联盟中枢', candidates.length + ' 处')}
 ${input(v, 'crewSearch', '', '搜索星系或军团代号', 'maxlength="38"')}
 ${candidates.map((m) => pickPeer(m, mode, peers)).join('') || empty(query ? '无匹配星系' : '联盟还没有另一座可用中枢', 'habitat')}
 </div>
 </div></div>`
}
