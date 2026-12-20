import { icon, num, escapeHTML as esc } from './icons.js'
import { timer } from './ui.js'
import { button, go, empty, KV, notice, inset, actions, section } from './controls.js'
import { pages } from './establishment.js'
import { defenseBoard, seatOrder, changeWatch } from './sovereignty.js'

const money = (n) => num(n) + ' CR'
const stamp = (t) => new Date(t * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
const labels = [
  '联盟名录',
  '成员军团',
  '待审批',
  '已批准',
  '月费与记录',
  '外交名录',
  '设定关系',
  '创立联盟',
  '联盟简介',
  '主权防御',
]
const marks = ['敌对', '不友好', '中立', '友好', '盟友']
const mood = (n) => marks[n + 2] + '　' + (n > 0 ? '+' : '') + n * 5
const action = (label, mode, id = 0, cls = '', why = '') =>
  button('pactAct', label, { mode, id }, 'small ' + cls, why)
const jump = (kind, label = labels[kind], cls = '') =>
  button('pactJump', label, { kind }, 'small ' + cls)
const level = (s) => s.social.guild?.members[s.id] || 0
function title(crest, x) {
  return `<div class="pact-identity">${crest(x.tag)}<span><strong>${esc(x.name)}</strong><small>${x.group}　·　[${esc(x.tag)}]</small></span></div>`
}
function status(crest, a, g) {
  const paid = a.paidAt
  const banner = a.id
    ? title(crest, a)
    : `<div class="pact-identity">${crest(g?.tag || '星海')}<span><strong>${g ? esc(g.name) : '跨域联盟'}</strong><small>${g ? (a.applicant ? '办理入盟中' : '独立军团') : '请由军团团长办理入盟'}</small></span></div>`
  const facts = a.id
    ? [
        [num(a.count), '成员军团'],
        [num(a.pilots), '飞行员'],
        [esc(a.holder) || '等待推选', '执行军团'],
      ]
    : [
        [money(a.cost), '成立费'],
        [money(a.dues), '每军团月费'],
        ['24 小时', '批准后等待'],
      ]
  return (
    `<header class="pact-head">${banner}<div class="pact-facts">${facts.map(([x, l]) => `<span><small>${l}</small><b>${x}</b></span>`).join('')}</div></header>` +
    (a.id
      ? `<div class="pact-meta"><span>${esc(a.about) || '尚未发布联盟简介'}</span>${a.executive ? jump(8, '编辑简介', 'text') : ''}${button('channel', '联盟频道', { channel: 'coalition' }, 'small')}</div>` +
        (a.closing
          ? notice(
              '月费已逾期。请在 ' +
                stamp(a.closing) +
                ' 维护前补缴，剩余 ' +
                timer(a.closing, '已到期') +
                '。' +
                jump(4, '核对月费'),
              'warning',
            )
          : !paid && a.clock + 3 * 86400 >= a.due
            ? notice('月费将在 ' + timer(a.due, '到期') + ' 后到期。' + jump(4, '查看账单'), 'warning')
            : '')
      : '')
  )
}
function application(a, _g, chief) {
  if (!a.applicant) return ''
  const x = a.applicant
  const active = x.offer.effective
  return `<div class="pact-pending">${icon('mail', 19)}<div><b>${esc(x.name)} · ${active ? '已批准' : '等待审批'}</b>
 <small>${active ? stamp(active) + ' 生效　' + timer(active, '正在入盟') : '已提交 ' + stamp(x.offer.submitted)}${x.offer.note ? '　' + esc(x.offer.note) : ''}</small></div>
 ${chief ? action('撤回申请', 'withdraw', x.id, 'red') : ''}</div>`
}
function registration(s, a, chief) {
  const g = s.social.guild
  if (!g)
    return empty(
      '请先加入或注册军团',
      '签约单位为军团。团长在就任之后才可创立联盟。',
      go('guild', '军团总部', { tab: 'home' }),
      'guild',
    )
  const qualified = s.social.roll.levels[2] === 5
  const why = !chief
    ? '需要团长权限'
    : g.alliance
      ? '已经加入联盟'
      : a.applicant
        ? '先撤回入盟申请'
        : !s.self.docked
          ? '请先停靠星港'
          : !qualified
            ? '未达到技能要求'
            : g.bank < a.cost
              ? '金库资金不足'
              : ''
  return `<div class="pact-overview"><div>${section('申请资格')}
 ${KV('创立军团', esc(g.name))}
 ${KV('团长资格', chief ? '已确认' : '无权限')}
 ${KV('跨域统筹 V', go('skills', qualified ? '已达到' : '查看专业技能', { tab: 'specialty', course: 277 }, 'small text'))}
 ${KV('注册费', money(a.cost))}
 ${KV('金库余额', money(g.bank))}
 ${actions(go('guild', '军团金库', { tab: 'home' }, 'small'))}
 </div><form class="pact-register" data-form="pactFound">
 ${section('登记联盟')}
 <label>联盟名称<input name="name" required autocomplete="off" maxlength="24" placeholder="限 24 字"></label>
 <label>联盟标识<input name="tag" required autocomplete="off" maxlength="5" placeholder="1 至 5 个文字或数字"></label>
 ${notice('成立费用从本军团金库扣除。本团将担任首任执行军团。新联盟每月按参与军团数出账，初始为手动缴费。')}
 <button class="btn primary" ${why ? 'disabled' : ''}>${why || '核对登记'}</button>
 </form></div>`
}
function payment(a, g, chief) {
  const bill = a.paidAt ? '已结清' : a.closing ? '已逾期' : '待缴'
  const buttons =
    a.executive && chief
      ? actions(
          !a.paidAt
            ? action('从金库缴费', 'pay', a.cycle, 'primary', g.bank < a.amount ? '金库余额不足' : '')
            : '',
          action(
            a.auto ? '停用自动扣费' : '启用自动扣费',
            'debit',
            a.auto ? 0 : 1,
            '',
            a.closing ? '请先补缴' : '',
          ),
        )
      : ''
  return `<div class="pact-overview">
 <div>${section('第 ' + a.cycle + ' 期月费', bill)}
 <div class="pact-account">${money(a.amount)}</div>
 ${KV('本期计费', num(a.billed) + ' 团 × ' + money(a.dues))}
 ${KV('到期时间', stamp(a.due))}
 ${a.paidAt ? KV('缴费时间', stamp(a.paidAt)) + KV('支付方', esc(a.payer) || '原执行军团') : KV(a.closing ? '距解散' : '距到期', timer(a.closing || a.due, '结算中'))}
 </div>
 <div>${section('执行军团', a.auto ? '自动扣款' : '手动缴费')}
 ${KV('登记名称', esc(a.holder) || '执行席空缺')}
 ${a.executive ? KV('金库余额', money(g.bank)) : ''}
 ${KV('下期预估', money(a.count * a.dues))}
 <p>到期日按联盟成立日逐月计算。每次出账按当时的军团数计费。执行席更换会清除自动扣款授权。</p>
 ${buttons || '<small>由执行军团团长支付月费。</small>'}
 </div></div>`
}
function search(v, a) {
  return (
    `<form class="line pact-find" data-form="pactSearch">
 <input aria-label="搜索联盟事务" autocomplete="off" name="q" maxlength="30" placeholder="${a.kind === 4 ? '搜索记录' : '名称或标识'}" value="${esc(v.query || '')}">
 <button class="btn small">查找</button>${jump(a.kind, '重置', 'text')}<small>${num(a.matched)} 条</small>
 </form>` + pages(a.matched, a.offset)
  )
}
function standing(r, edit) {
  if (!edit) return `<b class="pact-grade" data-tone="${r.standing}">${mood(r.standing)}</b>`
  return `<form data-form="pactStanding" data-key="standing-${r.id}" class="pact-standing">
 <input type="hidden" name="ref" value="${r.id}">
 <select aria-label="对${esc(r.name)}的态度" name="grade">${marks.map((_, i) => `<option value="${i - 2}" ${(r.standing ?? 0) === i - 2 ? 'selected' : ''}>${mood(i - 2)}</option>`).join('')}</select>
 <button class="btn small">${r.standing == null ? '添加' : '更新'}</button>${r.standing != null ? action('移除', 'forget', r.id, 'red') : ''}</form>`
}
function directoryRow(r, a, v, g, chief) {
  const counts = num(r.count || 0) + ' 团　' + num(r.pilots || 0) + ' 人'
  return (
    `<div class="pact-copy"><b>${counts}</b><small>执行　${esc(r.holder) || '空缺'}</small><span>${esc(r.about) || '暂无简介'}</span></div>` +
    (a.id
      ? r.id === a.id
        ? jump(1, '成员军团')
        : ''
      : r.id === g?.petition
        ? '<small>已申请</small>'
        : chief
          ? button(
              'pactCompose',
              v.invitation === r.id ? '收起' : '申请加入',
              { id: r.id },
              'primary small',
            )
          : '')
  )
}
function membershipRow(r, a, g, chief) {
  const current = a.executor === r.id,
    backed = a.chosen === r.id
  return `<div class="pact-copy"><b>${current ? '执行军团　' : ''}${r.votes || 0} 票 / ${a.count} 团</b>
 <small>${num(r.pilots)} 人　支持 ${esc(r.holder) || '待声明'}</small>
 <small>加入于 ${stamp(r.since)}</small></div>
 <div class="pact-ops">${chief ? action(backed ? '本团支持' : '声明支持', 'endorse', r.id, '', backed ? '已支持' : '') : ''}
 ${chief && r.id === g.id ? action('退出联盟', 'leave', r.id, 'red') : chief && a.executive ? action('移出联盟', 'expel', r.id, 'red') : ''}</div>`
}
function offerRow(r) {
  const live = r.offer.effective
  return `<div class="pact-copy"><b>${esc(r.offer.note) || '未附申请说明'}</b>
 <small>${live ? '生效于 ' + stamp(live) + '　' + timer(live, '正在入盟') : '提交于 ' + stamp(r.offer.submitted)}</small></div>
 <div class="pact-ops">${live ? action('撤销批准', 'revoke', r.id, 'red') : action('拒绝', 'decline', r.id, 'red') + action('批准', 'accept', r.id, 'primary')}</div>`
}
function records(a, v, g, chief, crest) {
  const header =
    a.kind === 1
      ? notice(
          '执行席需要至少 ' + a.required + ' 家军团支持。每个团长代表本团表态。平票时原执行军团优先。',
        )
      : a.kind === 5 || a.kind === 6
        ? notice(
            '独立军团关系优先于联盟关系。显式中立会覆盖上级关系，移除记录后重新继承。态度标识不会改变执法规则。',
          )
        : ''
  let list = ''
  if (a.kind === 4) {
    list = (a.minutes || [])
      .map(
        (x) =>
          `<div class="pact-entry"><small>${stamp(x.at)}</small><span>${esc(x.label)}</span><b>${x.cost ? money(x.cost) : ''}</b></div>`,
      )
      .join('')
  } else {
    for (const r of a.rows || []) {
      const line =
        a.kind === 0
          ? directoryRow(r, a, v, g, chief)
          : a.kind === 1
            ? membershipRow(r, a, g, chief)
            : a.kind === 2 || a.kind === 3
              ? offerRow(r)
              : standing(r, a.executive)
      list += `<article class="pact-row" data-key="org-${r.id}" data-org="${r.id}">${title(crest, r)}${line}</article>`
      if (a.kind === 0 && v.invitation === r.id && chief && !a.id && g.petition !== r.id) {
        list += `<form data-form="pactJoin" data-key="offer-${r.id}" class="pact-join">
   <input name="note" maxlength="200" aria-label="入盟说明" placeholder="介绍本团和拟参与的活动，限 200 字" autocomplete="off"><button class="btn primary">核对申请</button></form>`
      }
    }
  }
  return header + search(v, a) + (list || '<p class="pact-empty">没有匹配的记录。</p>')
}
export function assembly(s, v, crest) {
  const a = s.social.treaty,
    g = s.social.guild,
    chief = level(s) === 3
  if (!a || s.social.origin !== 3 || a.kind !== (v.council || 0) || s.social.query !== (v.query || ''))
    return empty('正在更新联盟名录')
  const topics = a.id
    ? [0, 1, 9, ...(a.executive ? [2, 3] : []), 4, 5, ...(a.executive ? [6] : [])]
    : [0, 7]
  const order = topics
    .map((i) =>
      jump(
        i,
        labels[i] +
          (i === 2 && a.petitions ? ' ' + a.petitions : i === 3 && a.accepted ? ' ' + a.accepted : ''),
        i === a.kind ? 'primary' : 'text',
      ),
    )
    .join('')
  let body
  if (a.kind === 9 && a.id) body = defenseBoard(a, v)
  else if (a.kind === 7 && !a.id) body = registration(s, a, chief)
  else if (a.kind === 8 && a.executive)
    body = `<form data-form="pactAbout" class="pact-register">${section(labels[8])}<textarea name="about" aria-label="联盟简介" maxlength="240" rows="3" placeholder="公开展示的联盟简介，限 240 字">${esc(a.about)}</textarea><button class="btn primary">发布简介</button></form>`
  else if (!topics.includes(a.kind))
    body = empty('联盟身份已变动', '当前页面的操作权限已有变化。', jump(0, '返回联盟名录', 'primary'))
  else body = (a.kind === 4 ? payment(a, g, chief) : '') + records(a, v, g, chief, crest)
  return inset(
    `<div class="pact-board">${status(crest, a, g)}${application(a, g, chief)}<div class="pact-tabs">${order}</div>${body}</div>`,
  )
}

function turn(update, kind, query = '') {
  update({ query, council: kind, rollPage: 0, invitation: 0 })
}
function issue(ctx, mode, title, message, params, next) {
  const { s, commit, confirm, update } = ctx
  const { treaty: a, guild: g } = s.social
  const packet = { op: 'alliance', mode, ref: g.id, trade: a.id || 0, runId: a.revision || 0, ...params }
  confirm(
    title,
    message,
    () => {
      if (next != null) turn(update, next)
      commit(packet)
    },
    title,
  )
}
export function assemblyAction(op, d, ctx) {
  const { s, v, update } = ctx
  const { treaty: a, guild: g } = s.social
  const id = +d.id
  if (op === 'pactSector') return update({ sovRealm: id })
  if (op === 'pactJump') return turn(update, +d.kind)
  if (op === 'pactCompose') return update({ invitation: v.invitation === id ? 0 : id })
  if (!a || !g || op !== 'pactAct') return
  const t = (a.rows || []).find((r) => r.id === id)
  const run = (label, message, params = {}, next) =>
    issue(ctx, d.mode, label, message, { value: id, ...params }, next)
  switch (d.mode) {
    case 'capital':
    case 'rescind':
      return seatOrder(a, d.mode, id, run)
    case 'withdraw': {
      const x = a.applicant
      if (x?.id === id)
        run(
          '撤回申请',
          '撤回向「' + x.name + '」提交的申请。已有批准也将失效。',
          { trade: id, runId: x.offer.submitted, value: x.offer.effective || 0 },
          0,
        )
      break
    }
    case 'accept':
      if (t) run('批准入盟', '批准「' + t.name + '」的申请。24 小时后取得正式成员资格。', {}, 3)
      break
    case 'decline':
      if (t) run('拒绝申请', '拒绝「' + t.name + '」的申请。')
      break
    case 'revoke':
      if (t) run('撤销批准', '撤销批准后，「' + t.name + '」将不能自动入盟。')
      break
    case 'endorse':
      if (t) run('声明支持', '由本团支持「' + t.name + '」担任执行军团。支持票生效后可能立即换届。')
      break
    case 'expel':
      if (t) run('移出联盟', '「' + t.name + '」将失去成员资格和联盟频道访问权。')
      break
    case 'leave':
      run(
        '退出联盟',
        '「' +
          g.name +
          '」将退出「' +
          a.name +
          '」。' +
          (a.count === 1
            ? '这是最后一个军团，联盟会在下次维护时解散。最后一团退出将解除联盟主权并摧毁辖区中枢。'
            : '成员资格、支持票和联盟频道访问权将立即失效。辖区中枢移交联盟，原运输路线停止。'),
        {},
        0,
      )
      break
    case 'forget':
      if (t) run('移除关系', '移除对「' + t.name + '」的单独设定。')
      break
    case 'pay':
      run(
        '缴纳月费',
        '从「' + g.name + '」金库支付第 ' + a.cycle + ' 期月费 ' + money(a.amount) + '。',
        { price: a.amount },
      )
      break
    case 'debit':
      run(
        id ? '授权自动扣费' : '取消自动扣费',
        id
          ? '从本团金库自动支付到期账单。每期按当期出账军团数 × ' +
              money(a.dues) +
              ' 计算。本期应付 ' +
              money(a.amount) +
              '。换届后授权终止。'
          : '后续到期账单需手动支付。',
        { price: a.amount },
      )
      break
  }
}
export function assemblySubmit(form, ctx) {
  const { s, v, update, submitted, toast } = ctx
  const { guild: g, treaty: a } = s.social
  const f = new FormData(submitted)
  const value = (k) => String(f.get(k) || '').trim()
  if (form === 'pactSearch') return turn(update, a.kind, value('q'))
  if (!g || !a) return
  if (form === 'pactWatch') return changeWatch(ctx, issue, f, a)
  if (form === 'pactFound') {
    const note = value('name'),
      target = value('tag').toUpperCase()
    if (!note || !target) return toast('需填写名称与标识')
    return issue(
      ctx,
      'found',
      '创立联盟',
      '以「' +
        g.name +
        '」作为首任执行军团，成立 [' +
        target +
        '] ' +
        note +
        '。从金库支付 ' +
        money(a.cost) +
        '。每月另计 ' +
        money(a.dues) +
        ' / 团。',
      { note, target, price: a.cost },
      0,
    )
  }
  if (form === 'pactAbout')
    return issue(ctx, 'about', '发布简介', '新简介将向所有飞行员公开。', { note: value('about') }, 0)
  if (form === 'pactJoin') {
    const t = a.rows?.find((r) => r.id === v.invitation)
    if (t)
      issue(
        ctx,
        'apply',
        '提交申请',
        '代表「' +
          g.name +
          '」申请加入「' +
          t.name +
          '」。' +
          (a.applicant ? '将撤回此前对「' + a.applicant.name + '」的申请及已有批准。' : ''),
        { note: value('note'), trade: t.id, value: g.petition || 0 },
        0,
      )
  }
  if (form === 'pactStanding') {
    const id = +value('ref'),
      slot = +value('grade')
    const t = a.rows?.find((r) => r.id === id)
    if (t)
      issue(
        ctx,
        'standing',
        '设定关系',
        '对「' + t.name + '」设为' + mood(slot) + '，联盟成员可查看。',
        { value: id, slot },
        5,
      )
  }
}
