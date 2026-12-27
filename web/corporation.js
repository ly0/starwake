import { harborLabel } from './berthspec.js'
import { enroll, staffing, rosterTools, pages } from './establishment.js'
import {accessAction,accessBoard,accessSubmit} from './access.js'
import { assembly, assemblyAction, assemblySubmit } from './assembly.js'
import { icon, num, escapeHTML as esc } from './icons.js'
import { citadel, sizeName } from './citadel.js'
import { $, loc, price, clock, day, bar, timer, at, skillLabel, cargo } from './ui.js'
import {
  button,
  go,
  cmd,
  fly,
  tab,
  KV,
  section,
  inset,
  notice,
  empty,
  amount,
  field,
  actions,
  row,
  funding,
  port,
  recipeFor,
} from './controls.js'

export const ranks = ['', '成员', '执行官', '团长']
const projects = [
  ['矿场协作', 'mine', '全体成员每轮采集 +1 单位'],
  ['会战悬赏', 'breach', '全体成员裂隙报酬 +8%'],
  ['领地中继', 'relay', '争夺占优时每次控制进度 +1'],
]
const rank = (s) => s.social.guild?.members[s.id] || 0
const admin = (s) => rank(s) >= 2
const pack = (s, mode, other = {}) => ({ op: 'guild', mode, ref: s.social.guild?.id || 0, ...other })
const course = (id) => go('map', at(id) + icon('right', 13), { item: id }, 'text')
const credit = (n) => num(n) + ' CR'

export function crest(tag) {
  // A stable geometric ensign derived from the actual charter name.
  let k = 127
  for (const ch of tag) k = (Math.imul(33, k) + ch.codePointAt(0)) >>> 0
  const badges = [
    'M11 13h42L32 50zM21 19l11 19 11-19-11 6Z',
    'M11 15l21 13 21-13-12 22-9 12-9-12ZM23 40h18L32 57Z',
    'M32 7l19 24-19 23-19-23Zm0 12-9 12 9 11 9-11Z',
    'M14 9l9 11v21l9 10 9-10V20l9-11v32L32 57 14 41ZM27 12h10v24l-5 6-5-6Z',
    'M32 6 53 44 32 34 11 44ZM19 45l13-6 13 6-13 11Z',
  ]
  const tint = ['#90dfed', '#f6be73', '#c2b8ff', '#95d8ba', '#f3947f', '#d1ddec'][Math.floor(k / 7) % 6]
  return `<svg viewBox="0 0 64 64" width="57" height="57" class="crest" style="color:${tint}" aria-hidden="true">
   <path d="M5 9 32 2 59 9V36L32 62 5 36Z" stroke="currentColor" fill="currentColor" fill-opacity=".08" stroke-opacity=".45"/>
   <path fill-rule="evenodd" fill="currentColor" d="${badges[k % badges.length]}"/>
   <path d="M6 13v9m52-9v9M28 59l4 3 4-3" fill="none" stroke="currentColor" stroke-width="2"/></svg>`
}
function start(s) {
  const pending = s.social.book?.applied
  const can = !s.social.roll?.levels[0] ? '需组织管理 I' : funding(s, 12000)
  return `<div class="charter-new"><div class="guild-hero">${crest('星潮')}<div><h3>在星海中建立据点</h3><p>军团网络　/　星际合作与共同投资</p></div></div>
  ${inset(
    section('加入军团', tab('browse', '查找军团 ' + icon('right', 15), 'primary')) +
      (pending
        ? notice('加入申请待处理。' + cmd('撤回申请', { op: 'guild', mode: 'retract' }, 'small'))
        : `<p>可以申请加入军团，也可以将当前星港登记为总部。军团拥有独立频道、项目、金库与领地。</p>`) +
      section('登记新军团', price(12000)) +
      enroll(s.social.roll) +
      `<form data-form="create" class="line guild-form">
    <label>军团名称<input id="guildName" required maxlength="18" placeholder="1–18 个字符" autocomplete="off"></label>
    <label>军团标识<input id="guildTag" required maxlength="5" placeholder="1–5 个文字或数字" autocomplete="off"></label>
    <button class="btn primary" ${can ? 'disabled' : ''}>${can || '注册军团'}</button>
   </form>` +
      port(s, '注册需在星港内进行') +
      notice(
        '总部将设在 ' +
          at(s.scene.sector.id) +
          '。注册后成为团长，可任命执行官、审批加入申请与发起集体项目。',
        '',
        'flag',
      ),
    'paper',
  )}</div>`
}
function banner(s) {
  const g = s.social.guild
  return `<div class="guild-hero">${crest(g.tag)}
  <div><small>[${esc(g.tag)}]　/　${ranks[rank(s)]}</small><h3>${esc(g.name)}</h3><p>${esc(g.about) || '尚未发布军团公告'}</p></div>
  ${button('channel', icon('chat', 16) + ' 军团频道', { channel: 'union' }, 'small')}</div>`
}
const postDetails = (x, label = '查看设施', cls = 'small') =>
  button('go', label, {
    go: 'industry', site: x.id, options: JSON.stringify({ tab: 'estates', focusPost: x.id, yardTab: 'home' })
  }, cls)
const locationOf = (x) =>
  x.realm < 4096 ? course(x.realm) : '<span class="rating low">未知</span> ' + esc(x.system)

function properties(s) {
  if (!s.social.guild) return start(s)
  const here = s.scene.sector.id
  const list = [...(s.social.premises || [])]
  list.sort((a, b) =>
    Number(b.realm === here) - Number(a.realm === here) || Number(!!b.xl) - Number(!!a.xl) ||
    a.realm - b.realm || a.id - b.id)
  const status = { corp: '本军团', private: '仅限授权', public: '公开使用' }
  const sites = list.map((x) => {
    const left = Math.ceil((x.powerUntil - s.now()) / 3600)
    const local = x.realm === here
    const rename = admin(s) && citadel(s, x.id)?.owner
      ? `<button type="button" class="btn small text rename-berth" data-rename-berth="${x.id}" aria-label="改名 · ${esc(x.name)}">${icon('rename', 14)}改名</button>`
      : ''
    const fee=x.policy==='profile'?'按服务分别计费':'服务费率 ' + x.fee + '%'
    const energy = left > 0
      ? '<span title="按当前服务耗量估算，供能至 ' + day(x.powerUntil) + ' ' + clock(x.powerUntil) + '"' +
        (left <= 24 ? ' class="gold"' : '') + '>燃料约 ' + (left < 48 ? left + ' 小时' : Math.floor(left/24) + ' 天') + '</span>'
      : ''
    return `<section class="premise" data-key="premise-${x.id}" data-site="${x.id}">
      <img width="54" height="54" loading="lazy" src="/art/mill/${x.art || x.item}.webp" alt="">
      <div><strong>${esc(x.name)}</strong>${rename}<small>${x.size || x.xl ? sizeName(x.size) + ' · ' : ''}${esc(x.model)}</small></div>
      <div>${locationOf(x)}<small>${local ? '本星系' : x.realm < 4096 ? '异地' : '未知空间'}</small></div>
      <div><span class="${x.phase === '正常运行' ? 'gain' : 'gold'}">${esc(x.phase)}</span>
        <small>${energy || fee}</small></div>
      <div>${x.allowed ? esc(x.policy==='profile'?(x.caption||'军团配置'):status[x.policy]||x.policy) : '未获准'}<small>${energy ? fee : admin(s) ? '可管理' : '成员'}</small></div>
      ${postDetails(x, '查看设施', local ? 'small primary' : 'small')}
    </section>`
  }).join('')
  return banner(s) + inset(
    section('名下建筑 · ' + list.length, button('reload', icon('reset', 14) + ' 刷新', {}, 'text')) +
    (sites || empty('暂无军团建筑', '团长和执行官可在远港设施中部署建筑。', go('industry', '远港设施', {tab:'estates'}), 'habitat')) +
    (list.length ? notice('业主分成进入军团金库。个人仓库和委托货款归各自的驾驶员。', '', 'guild') : '') +
    actions(tab('home','军团金库和记录','text small'), go('industry', '安全转移', {tab:'estates',yardTab:'safety'}, 'small')))
}

function home(s) {
  const g = s.social.guild
  if (!g) return start(s)
  const team = s.social.roll,
    here = s.scene.sector.id
  const online = team.online
  const sites = s.social.sites?.filter((z) => z.owner === g.id) || []
  const premises = s.social.premises || []
  const landing = premises.filter((x) => (x.size || x.xl) && x.allowed)
    .sort((a, b) => Number(b.realm === here) - Number(a.realm === here) || (b.size || 4) - (a.size || 4))[0]
  const info = `<div class="guild-ledger">
    ${section('组织档案')}${KV('已登记成员', tab('roles',num(team.total) + ' / ' + num(team.limit),'text small'))}${KV('当前在线', online + ' 人')}${KV('军团积分', num(g.points))}
    ${KV('总部', course(g.home))}${KV('集结点', course(g.rally))}${KV('中继控制', sites.length + ' 座')}
    ${admin(s) ? actions(cmd('在此星系集结', pack(s, 'rally', { value: here }), 'small', here === g.rally ? '当前集结点' : '')) : ''}
    ${section('联盟',tab('alliance',s.social.treaty?.id ? esc(s.social.treaty.name) : g.petition ? '申请进度' : '联盟名录','text small'))}
    ${section('军团建筑', tab('premises', premises.length + ' 座 ' + icon('right', 13), 'text small'))}
    ${landing ? KV(harborLabel(landing), postDetails(landing, esc(landing.name), 'text small')) : ''}
    ${section('金库', price(g.bank))}
    <div class="line bank-line">${field('金额', amount('fundQty', 1000, 1e12, '金库金额'))}</div>
    ${actions(rank(s) === 3 ? button('withdraw', '提取', {}, 'small', funding(s)) : '', button('donate', '捐赠', {}, 'primary small', funding(s)))}
    ${port(s, '金库服务需停靠')}
 </div>`
  const prog = projects
    .map(([label, glyph, hint], i) => {
      const n = g.projects[i],
        cost = 20000 * (n + 1)
      const why =
        n === 3
          ? '已满级'
          : !admin(s)
            ? '需要执行官'
            : !s.self.docked
              ? '请先停靠'
              : g.bank < cost
                ? '金库不足'
                : ''
      return `<div class="project">${row(icon(glyph, 22), label + '　' + skillLabel(n, 3), hint)}
   ${button('project', n === 3 ? '已满级' : price(cost), { item: i, cost }, 'small', why)}</div>`
    })
    .join('')
  const record = (g.records || [])
    .slice()
    .reverse()
    .map(
      (e) =>
        `<div class="logrow"><time>${day(e.at)}　${clock(e.at)}</time><span>${esc(e.label)}</span><b class="${e.delta > 0 ? 'gain' : 'loss'}">${e.delta ? (e.delta > 0 ? '+' : '') + num(e.delta) : ''}</b></div>`,
    )
    .join('')
  return (
    banner(s) +
    `<div class="guild-grid">${info}${inset(section('军团项目', '每级加成') + prog + section('军团记录', '最近 40 条') + record)}</div>`
  )
}
function browse(s, v) {
  const net = s.social,
    list = net.directory || [],
    applied = net.book.applied
  const options = list
    .map((g) => {
      const have = g.id === applied,
        own = net.guild?.id === g.id
      const act = own
        ? tab('home', '我的军团', 'text')
        : net.guild
          ? ''
          : have
            ? cmd('撤回申请', { op: 'guild', mode: 'retract' }, 'small')
            : cmd(
                '申请加入',
                { op: 'guild', mode: 'apply', ref: g.id },
                'primary small',
                g.members >= g.seats ? '编制已满' : '',
              )
      return `<div class="charter-listing">${row(crest(g.tag), '[' + esc(g.tag) + '] ' + esc(g.name), esc(g.about) || '总部 · ' + loc(g.home))}<div>${num(g.members)} / ${num(g.seats)}<small>成员</small></div>
    <div>${num(g.points)}<small>积分</small></div><div>${g.owns}<small>中继</small></div>${act}</div>`
    })
    .join('')
  return inset(
    section('军团名录', button('reload', icon('reset', 14) + ' 刷新', {}, 'text')) +
      `<form class="line" data-form="lookup"><input id="searchPeople" maxlength="30" value="${esc(v.query || '')}" placeholder="按军团名称或标识查找" aria-label="查找军团"><button class="btn primary">搜索</button></form>` +
      (applied ? notice('当前已有加入申请。申请其他军团将自动撤回此前的申请。', 'warning') : '') +
      pages(net.count, net.offset) +
      (options ||
        empty(
          '没有匹配的军团',
          v.query ? '可尝试搜索名称的一部分。' : '从所在星港发起新的军团登记。',
          tab('home', '军团总部'),
          'guild',
        )),
  )
}
function manage(s, v) {
  const { guild: g, lookup: who } = s.social
  if (!g) return start(s)
  const power = rank(s)
  const applications = (g.applications || [])
    .map(
      (id) => `<div class="recruit">${row(icon('player'), esc(who[id].name), esc(id))}
   ${cmd('拒绝', pack(s, 'decline', { target: id }), 'small')}${cmd('通过', pack(s, 'approve', { target: id }), 'primary small')}</div>`,
    )
    .join('')
  const roll = s.social.roll
  const list = roll.rows
    .map((id) => {
      const u = who[id],
        role = g.members[id],
        target = esc(id)
      return `<div class="recruit" data-key="${target}">
    ${row(icon('player', 18), esc(u.name) + (id === s.id ? ' · 我' : ''), ranks[role] + '　' + (u.active ? (u.location >= 0 ? loc(u.location) : '在线') : '离线'))}
    ${id === s.id ? '' : go('mail', icon('mail', 14) + ' 写信', { tab: 'write', target: id, name: u.name }, 'text small')}
    ${
      id !== s.id && power === 3
        ? button(
            'changeRank',
            role === 2 ? '降为成员' : '任执行官',
            { id, value: role === 2 ? 1 : 2 },
            'small',
          ) + button('changeRank', '移交团长', { id, value: 3 }, 'small')
        : ''
    }
    ${role < power ? button('kick', '移除', { id }, 'red small') : ''}</div>`
    })
    .join('')
  return inset(
    staffing(roll, power===3) + (admin(s)
      ? section('公告') +
        `<form class="line" data-form="about"><input aria-label="军团公告" maxlength="120" placeholder="发布团内公告" id="charterText" value="${esc(g.about)}"><button class="btn primary">发布公告</button></form>` +
        section('入团申请', (g.applications?.length || 0) + ' / 30') +
        (applications || '<p>暂无待处理申请</p>')
      : '') +
      rosterTools(v,roll) +
      (list || '<p>没有符合筛选条件的成员。</p>') +
      actions(button('leaveGuild', power === 3 ? '解散军团' : '退出军团', {}, 'red')),
  )
}
function zone(s) {
  const g = s.social.guild,
    z = s.scene.zone,
    a = s.scene.sector,
    now = s.now()
  const owned = g && g.id === z?.owner
  const why = !g
    ? '需先加入军团'
    : !admin(s)
      ? '需要执行官权限'
      : a.security >= 0.5
        ? '仅限低安星系'
        : !s.self.docked
          ? '请先停靠'
          : z?.contender
            ? '正在争夺'
            : owned
              ? '已控制'
              : z?.safe > now
                ? '保护期内'
                : !cargo(s, 17)
                  ? '缺少轨道锚'
                  : g.bank < 10000
                    ? '金库资金不足'
                    : ''
  const claim = button('deploy', why || '部署轨道锚', { id: a.id }, 'warm', why)
  const active = z?.contender
    ? `<div class="challenge">${KV('争夺军团', esc(z.attacker))}${KV('进攻 / 防守', z.attack + ' / ' + z.defend)}
   ${KV('控制进度 ' + z.control + '%', timer(z.until, '争夺结束'))}${bar(z.control, 100, 'accent')}</div>`
    : ''
  const sites = (s.social.sites || [])
    .map(
      (f) => `<div class="territory-row">${course(f.sector)}<span>${esc(f.name) || '无归属'}</span>
   <span>${f.nexus ? '辖区中枢' : f.contender ? esc(f.attacker) + '　' + f.control + '%' : f.safe > now ? timer(f.safe, '可争夺') : '可争夺'}</span></div>`,
    )
    .join('')
  if (a.security === 0 && (!z || z.nexus) && a.id < 4096) {
    const site = s.entities.find(e=>e.variant===5129 && e.chain)
    const brief = site?.chain?.status || (z?.nexus?'由辖区中枢维持':'无主零安 · 查看本地设施')
    return inset(
      section('主权领地　/　'+loc(a.id),go('map','领地星图',{tab:'atlas'},'text')) +
      `<div class="border-box">${row(icon('habitat',37),esc(z?.name||site?.name||'无主权归属'),esc(brief))}</div>` +
      notice(z?.nexus?'中枢登记在接管军团名下。联盟防御窗口、设施供能和人力运输分别在联盟与远港设施管理。':
        '先在远港设施核对本星系的中枢。若尚无中枢，由联盟内符合资格的军团投放。完成锚定后，任何联盟成员均可出舰接管。','','guild')+
      actions(go('industry','远港设施',{tab:'estates',yardTab:'home',...(z?.nexus?{focusPost:z.nexus}:{})},'primary'),
        z?.nexus?tab('alliance','联盟防御'):go('industry','锚定许可',{tab:'estates',yardTab:'anchorage',product:5129}),
        go('ship','主权接管链',{tab:'shipSystems',product:8112}))+
      section('军团领地与全域争夺',button('reload','刷新',{},'text'))+
      (sites||'<p>当前没有相关辖区。</p>'),
    )
  }
  return inset(
    section('中继站　/　' + loc(a.id), go('map', '领地星图', { tab: 'atlas' }, 'text')) +
      `<div class="border-box">${row(icon('relay', 37), z?.name ? esc(z.name) : '无归属', z?.safe > now ? '保护期 ' + timer(z.safe, '已结束') : a.security >= 0.5 ? '高安星系 · 由巡防队维持秩序' : '低安星系 · 中继控制区半径 6 km')}
     ${z && !s.self.docked ? fly('approach', '前往中继', 'relay', 'primary') : z && s.self.docked ? fly('undock', '离港', null, 'primary') : ''}</div>` +
      active +
      notice(
        '低安星港部署消耗随舰轨道锚 1 枚与金库 10,000 CR。五分钟内，进攻方在中继周围 6 km 的人数占优会推进控制，防守方占优则进度回退。达到 100% 后，获得一小时保护和本星系每轮采集 +3。',
        '',
        'guild',
      ) +
      actions(
        go('industry', '轨道锚制造', { item: recipeFor(s, 'good', 17) }),
        owned && rank(s) === 3 ? button('release', '放弃中继', { id: a.id }, 'red') : claim,
      ) +
      section('军团领地与全域争夺', button('reload', '刷新', {}, 'text')) +
      (sites || '<p>目前没有相关中继活动。</p>'),
  )
}
export function corporation(s, v) {
  if (v.tab === 'access') return accessBoard(s,v)
  if (v.tab === 'alliance') return assembly(s,v,crest)
  return { home, premises: properties, browse, frontier: zone, roles: manage }[v.tab](s, v)
}

export function guildAction(op, d, { s, v, update, confirm, commit, toast }) {
  if (op.startsWith('gate')) return accessAction(op,d,{s,v,update,confirm,commit,toast})
  if (op.startsWith('pact')) return assemblyAction(op,d,{s,v,update,confirm,commit,toast})
  if (op==='rollPage') return update({query:v.query||'',rollPage:+d.index})
  if (op==='allRanks') return update({query:'',rolerank:0,presence:0,rollPage:0})
  const g = s.social.guild
  if (!g) return
  const risky = (title, txt, mode, fields = {}, submit) => {
    const packet =
      mode === 'release' || mode === 'deploy'
        ? { op: 'claimZone', mode, ref: g.id, value: +d.id }
        : pack(s, mode, fields)
    confirm(title, txt, () => commit(packet), submit)
  }
  if (op==='expandRanks') return risky('登记军团编制','名额从 '+num(+d.limit)+' 扩充至 '+num(+d.target)+'，不会扣除金库资金。','establishment',{price:+d.limit,value:+d.target},'登记')
  const name = s.social.lookup[d.id]?.name
  if (op === 'leaveGuild') {
    if (rank(s) === 3 && (g.alliance || g.petition)) return toast('先退出联盟或撤回申请，再解散军团。')
    if (rank(s) === 3 && (s.social.roll.total > 1 || g.bank > 0))
      return toast('请移交团长，或先清空金库和其他成员。')
    if (rank(s) === 3 && s.social.premises?.length) return toast('请先回收军团名下的建筑。')
    risky(rank(s) === 3 ? '解散军团' : '退出军团', '你将离开「' + g.name + '」。' +
      (rank(s) === 3 ? '名下的行星登陆站将转为中立托管。' : ''), 'leave')
  }
  if (op === 'kick') risky('移除成员', '确定移除 ' + name + ' ？', 'kick', { target: d.id })
  if (op === 'changeRank')
    risky(
      '任命' + ranks[+d.value],
      '确定将 ' + name + ' 设为' + ranks[+d.value] + '？' + (+d.value === 3 ? '你将失去团长权限。' : ''),
      'rank',
      { target: d.id, value: +d.value },
    )
  if (op === 'project')
    risky(
      '升级项目',
      projects[+d.item][0] + ' 将消耗金库 ' + credit(+d.cost) + '。',
      'project',
      { item: +d.item, price: +d.cost },
      '投资',
    )
  if (op === 'deploy')
    risky(
      '发起中继争夺',
      '在 ' + loc(+d.id) + ' 部署，消耗金库 10,000 CR 与 1 枚轨道锚。部署后立即开始倒计时。',
      'deploy',
      {},
      '部署',
    )
  if (op === 'release')
    risky('放弃中继', '放弃 ' + loc(+d.id) + ' 的控制权，失去本地资源增益。', 'release')
  if (op === 'donate' || op === 'withdraw') {
    const el = $('#fundQty')
    if (!el.value || !el.checkValidity()) return toast('请输入正整数金额')
    const n = Number(el.value)
    risky('确认金库操作', (op === 'donate' ? '向军团捐赠 ' : '从金库提取 ') + credit(n) + '？', op, {
      value: n,
    })
  }
}
export function guildSubmit(form, { s, v, commit, confirm, update, toast, submitted }) {
  if (form?.startsWith('gate')) return accessSubmit(form,{s,v,commit,confirm,update,toast,submitted})
  if (form?.startsWith('pact')) return assemblySubmit(form,{s,v,commit,confirm,update,toast,submitted})
  if (form==='roll') {
    const data = new FormData($('#content form[data-form=roll]'))
    return update({query:data.get('call').trim(),rolerank:+data.get('rank'),presence:+data.get('presence'),rollPage:0})
  }
  if (form === 'create') {
    const note = $('#guildName').value.trim(),
      target = $('#guildTag').value.trim()
    confirm(
      '注册军团',
      '以「' + note + '」登记，标识为 ' + target + '，支付 12,000 CR。',
      () => commit({ op: 'guild', mode: 'create', target, note }),
      '注册',
    )
  }
  if (form === 'about') commit(pack(s, 'about', { note: $('#charterText').value.trim() }))
}
