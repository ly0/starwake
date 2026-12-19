import { icon } from './icons.js'
import { pads, roman, loc, portrait, good, timer, price, available, bar } from './ui.js'
import { button, go, pick, fly, tab, actions, recipeFor } from './controls.js'
import { nextStep } from './dossier.js'

const glyphs = ['gate', 'guard', 'scan']
const current = { archive: null, projects: false, review: false }
const hue = (id) => `style="--seal:var(--seal${id})"`
const star = (n) => icon(glyphs[n], 19)
const describe = (s, o, a) => (o.event === 'gift' ? available(s, o.goods) : a.progress)
const weight = (i) => (i === 8 ? 3 : 1)
function frame(n) {
  const i = n % 6
  return `<div class="night-sky" aria-hidden="true"><i style="background-image:url(media/${n < 6 ? 'accord' : 'daybreak'}.webp);background-position:${(i % 2) * 100}% ${Math.floor(i / 2) * 50}%"></i></div>`
}
function sponsors(s, projs) {
  const {
    brief: b,
    catalog: { accord },
  } = s
  return (
    `<div class="mandate" aria-label="代表团信任度">${accord.principals
      .map((g, n) => {
        const online = b.facilities?.[n] > s.now(),
          lead = b.mandate?.leader === n
        return `<div ${hue(n)} class="${lead ? 'leader' : ''}">${star(n)}<span>${g.short}</span><i></i><b>${b.mandate?.trust[n] || 0}</b>${online ? '<em></em>' : ''}</div>`
      })
      .join('')}</div>` +
    pick(
      icon('station', 16) + ' 星港项目 ' + icon('right', 14),
      { projects: true },
      'works-link' + (projs ? ' highlighted' : ''),
    )
  )
}
function rail(s, v, index, screen) {
  const {
      catalog: { accord: q },
      brief: b,
    } = s,
    path = b.career.accord?.path
  const nodes = q.steps
    .map((step, n) => {
      const recorded = n < index,
        active = n === index,
        source = step.choices[(path?.[n] || 0) - 1]
      return (
        (n % 3 ? '' : `<small>${roman[Math.floor(n / 3) + 1]}　${q.acts[n / 3]}</small>`) +
        pick(
          `<span>${recorded ? icon('check', 14) : pads(n + 1)}</span><strong>${recorded || active || !n ? step.title : '未接收'}</strong>${source ? `<i ${hue(source.faction)}>${star(source.faction)}</i>` : active ? icon('right', 15) : ''}`,
          { ...current, archive: recorded ? n : null },
          'night-node' + (screen === n && !v.projects ? ' viewing' : ''),
          !n || active || recorded ? '' : '等待前一段通讯',
        )
      )
    })
    .join('')
  return `<aside class="night-council"><div class="night-head">${icon('flag', 15)} 长夜公约 <small>${pads(index)} / 09</small></div><div class="night-path">${nodes}${index === 9 ? pick(icon('flag', 14) + ' 终幕', current, 'night-node' + (screen === 9 && !v.projects ? ' viewing' : '')) : ''}</div>${sponsors(s, v.projects)}</aside>`
}
function projectPanel(s, finished) {
  const id = s.scene.sector.id
  const rows = s.catalog.accord.principals
    .map((g, n) => {
      const until = s.brief.facilities?.[n] || 0,
        online = until > s.now(),
        item = s.catalog.goods[g.goods]
      const count = available(s, g.goods)
      const cause = !s.self.docked
        ? '请先停靠'
        : until - s.now() > 5400
          ? '剩余超过 90 分钟'
          : count < g.units
            ? '物资不足'
            : ''
      const view = [
        tab('offers', '快递委托'),
        go('ship', '货运保险', { tab: 'cover' }),
        go('industry', '工业台'),
      ][n]
      return `<div class="public-work" ${hue(n)}>
   <div><strong>${star(n)}${g.work}</strong><small>${g.name}</small><em class="${online ? 'gain' : ''}">${online ? timer(until, '已到期') : '待启动'}</em></div>
   <p>${g.perk}。</p>
   ${actions(view, finished ? go('market', good(g.goods) + item.name + '　' + count + ' / ' + g.units, { item: g.goods }, 'night-goods') : '', finished ? button('renew', cause || '增援 30 分钟', { id: n }, 'primary', cause) : '')}
   </div>`
    })
    .join('')
  return `<div class="night-public"><header><div><small>${loc(id)}　/　全港共享</small><h2>星港项目</h2></div>${pick('返回公约', current)}</header>
 <p>在任意星港签署提案，为签署地的所有飞行员启用或延长该项目 30 分钟，上限 2 小时。已受理的订单保留原有条款。${finished ? '使用随舰物资可继续增援。' : '完成终幕后可捐赠物资增援。'}</p>
 ${rows}
 <p>每次签署为对应代表团增加 1 点信任，最后一票增加 3 点。信任最高者决定终幕，同分时最近签署者优先。</p></div>`
}
function poster(n, step, title, desc, extra = '') {
  return `<header class="night-poster">${frame(n)}<div><small>${step}</small><h2>${title}</h2>${extra}<p>${desc}</p></div></header>`
}
function ending(s, n) {
  const g = s.catalog.accord.principals[n]
  return `<div class="night-finish" ${hue(n)}>${poster(9 + n, '终幕　/　' + g.name, g.ending, g.post)}
 <div class="ending-prize">${icon('flag', 32)}<div><small>解锁飞行员称号</small><h3>${g.title}</h3></div>
 ${go('profile', '佩戴称号', { tab: 'identity', title: 10 + n }, 'primary')}${go('ship', '查看涂装', { tab: 'paint', paint: s.catalog.paints.findIndex((p) => p.need === 10 + n) })}${pick('增援星港项目', { projects: true })}</div></div>`
}
function options(s, i, q, a) {
  const active = a?.plan || 0
  return `<div class="choose-night"><div class="night-label"><b>选择提案</b><small>签署前可改选　·　信任 +${weight(i)}</small></div>
 ${q.choices
   .map((o, j) => {
     const g = s.catalog.accord.principals[o.faction],
       agent = s.catalog.agents[o.agent],
       is = active === j + 1
     return button(
       'ballot',
       `${portrait(o.agent, agent.name)}<span><strong>${o.name}</strong><small>${agent.name}　·　${g.short}</small></span><span class="ballot-quote">${o.line}<small>${o.goal}</small></span>${icon(is ? 'check' : 'right', 15)}`,
       { id: j },
       'ballot faction-' + o.faction + (is ? ' recorded' : ''),
     )
   })
   .join('')}</div>`
}
function resolved(s, i, o, final) {
  const a = s.catalog.agents[o.agent],
    g = s.catalog.accord.principals[o.faction]
  return `<div class="night-answer" ${hue(o.faction)}><div class="night-quote">${portrait(o.agent, a.name)}<div><div><b>${a.name}</b>　<small>${g.name}　/　回信</small></div><p>${o.reply}</p></div></div>
 <div class="night-record">${icon('check', 17)} 已签署　${o.name} <span class="grow"></span>${g.short}信任 +${weight(i)}</div>
 ${actions(pick('查看星港项目', { projects: true }), pick((final ? '阅读终幕' : '继续收听') + '　' + icon('right', 14), current, 'primary next-vote'))}</div>`
}
function running(s, o, a) {
  const g = s.catalog.accord.principals[o.faction],
    agent = s.catalog.agents[o.agent]
  const n = describe(s, o, a),
    enough = n >= o.qty,
    gift = o.event === 'gift',
    blueprint = gift ? recipeFor(s, 'good', o.goods) : -1
  const step = enough
    ? s.self.docked
      ? button('ratify', '签署提案　' + icon('right', 15), {}, 'primary')
      : fly('dock', '返回星港签署', null, 'primary')
    : gift
      ? go('market', good(o.goods) + ' 查看行情', { item: o.goods }, 'primary night-goods')
      : o.event === 'convoy'
        ? tab('convoy', '前往航路护航', 'primary')
        : nextStep(s, o.event)
  return `<div class="night-active" ${hue(o.faction)}><div class="night-quote">${portrait(o.agent, agent.name)}<div><b>${agent.name}</b><small>　${g.short}　/　${o.name}</small><p>${o.line}</p></div></div>
 <div class="night-label"><b>${o.goal}</b><small class="${enough ? 'gain' : ''}">${gift ? '随舰 ' : ''}${n} / ${o.qty}</small></div>${bar(n, o.qty, enough ? 'success' : 'accent')}
 <p>签署地启动「${g.work}」 · ${g.perk}。</p>
 ${actions(pick('改选提案', { review: true }), gift && blueprint >= 0 && !enough ? go('industry', '制造', { item: blueprint }) : '', step)}</div>`
}
export function render(s, v) {
  const q = s.catalog.accord,
    b = s.brief,
    a = b.career.accord,
    m = b.mandate,
    index = m?.index || 0
  const i = v.archive != null && v.archive < index ? v.archive : index
  let body
  if (v.projects) body = projectPanel(s, index === 9)
  else if (!m) {
    const n = b.career.chapter
    body = `<div class="night-intro">${poster(1, '栖灯号　/　加密通讯', '长夜公约', '六十七年，一艘没有港籍的船，四千六百零八个睡着的人。港口收到的唯一求救声，是一群雨燕。')}
   <div><span>${icon('lock', 18)} 完成寂海航篇前三章后接收</span><small>${n} / ${q.from}</small>${tab('story', '继续寂海航篇　' + icon('right', 13), 'primary')}</div></div>`
  } else if (i === 9) body = ending(s, m.leader)
  else {
    const step = q.steps[i],
      past = i < index,
      o = step.choices[(past ? a.path[i] : a?.plan) - 1]
    const title = poster(
      i,
      `${q.acts[Math.floor(i / 3)]}　/　${pads(i + 1)}${past ? '　·　已归档' : ''}`,
      step.title,
      step.text,
    )
    body =
      title +
      (past
        ? resolved(s, i, o, index === 9)
        : !o || v.review
          ? options(s, i, step, a)
          : running(s, o, a)) +
      (past
        ? ''
        : `<footer class="night-pay">${icon('wallet', 15)}${price(step.reward)} <small>声望 +20</small><span class="grow"></span>${i === 8 ? '最终表决　·　信任 +3' : '任意星港签署'}</footer>`)
  }
  return `<div class="night">${rail(s, v, index, i)}<article class="night-page" data-key="${v.projects ? 'works' : i + (i < index ? 'past' : v.review ? 'review' : a?.plan || '-')}">${body}</article></div>`
}
export function action(op, d, { s, v, commit, confirm, update }) {
  const b = s.brief,
    m = b.mandate,
    a = b.career.accord,
    i = m?.index,
    id = Number(d.id),
    q = s.catalog.accord
  if (m == null) return
  const packet = { op: 'accord', origin: s.scene.sector.id + 1, value: i + 1, ref: a?.version || 0 }
  if (op === 'renew') {
    const g = q.principals[id]
    return confirm(
      '增援「' + g.work + '」',
      `向${loc(s.scene.sector.id)}捐赠${s.catalog.goods[g.goods].name} × ${g.units}，为本港所有飞行员延长 30 分钟服务。`,
      () => commit({ ...packet, mode: 'renew', item: id + 1 }),
      '确认捐赠',
    )
  }
  if (i === 9) return
  const step = q.steps[i],
    choice = step.choices[(a?.plan || 0) - 1]
  if (op === 'ballot') {
    const plan = () => {
      if (a?.plan !== id + 1) commit({ ...packet, mode: 'plan', item: id + 1 })
      update(current)
    }
    if (a?.progress > 0 && a.plan !== id + 1)
      return confirm('改选提案', '当前提案的进度将清零。已签署的记录不受影响。', plan, '确认改选')
    return plan()
  }
  if (op === 'ratify' && choice) {
    const g = q.principals[choice.faction]
    const charge = choice.event === 'gift' ? choice.goal + '。' : ''
    const trust = [...m.trust]
    trust[choice.faction] += weight(i)
    const winner = trust[choice.faction] === Math.max(...trust) ? choice.faction : m.leader
    const result = i === 8 ? `将迎来${q.principals[winner].name}的终幕。` : ''
    confirm(
      '签署「' + choice.name + '」',
      charge +
        `在${loc(s.scene.sector.id)}启用「${g.work}」，${g.short}信任 +${weight(i)}。${result}签署后无法改选。`,
      () => {
        v.archive = i
        commit({ ...packet, mode: 'sign', item: a.plan })
      },
      '确认签署',
    )
  }
}

export function nightTracker(s) {
  const b = s.brief,
    a = b.career.accord,
    m = b.mandate
  if (!m || m.index === 9) return ''
  const q = s.catalog.accord.steps[m.index],
    o = q.choices[(a?.plan || 0) - 1]
  const n = o && describe(s, o, a),
    ok = o && n >= o.qty
  return `<button class="${ok ? 'ready' : ''}" data-page="tasks" data-tab="accord"><div>${icon('flag', 15)} ${q.title} <em>公约 ${pads(m.index + 1)}</em></div><span>${ok ? '前往星港签署' : o?.goal || '收听通讯 · 选择提案'}${o ? `<b>${n}/${o.qty}</b>` : ''}</span>${o ? bar(n, o.qty) : ''}</button>`
}
