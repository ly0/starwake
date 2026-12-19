// The published offer is larger than this pilot's receipt. A foreign
// receipt, stale mission and spectator must never inherit anyone's pay.
import assert from 'node:assert/strict'
import { isResultNotice, represented, resultFor, outcomeCard, reportLine } from '../web/debrief.js'
const q = { id: 461, plan: 3, family: 'alert', outcome: '行动完成 · 主目标已摧毁' }
const receipt = { id: q.id, plan: q.plan, income: 12345, lp: 17, status: '行动结算', points: 190 }
const current = { id: q.id, settled: true, receipt, personal: { duties: 32, logistics: 204 } }
const base = { operations: { rows: [{ id: 3, office: '环港重工', pay: 24800, lp: 24 }] } }
const summary = (status, field = q) => resultFor({ ...base, operationStatus: status }, field)
const card = (status, field = q, seconds = 56) =>
  outcomeCard({ ...base, operationStatus: status }, field, seconds, '', '')
const notice = '行动结算 · +12345 CR · 环港重工 +17 LP'
const display = summary(current)
assert.equal(display.type, 'paid')
const html = card(current)
for (const value of ['+12,345 CR', '+17 LP', '贡献 <em>190', '作业 <em>32', '后勤 <em>204', '环港重工'])
  assert(html.includes(value), value)
assert(!html.includes('24,800'))
assert(represented(q, display, q.outcome))
assert(represented(q, display, notice))
assert(represented(q, resultFor({ operationStatus: current }, q), notice))
assert(isResultNotice(q.outcome) && isResultNotice(notice))
for (const difference of [
  '行动结算 · +12345 CR',
  notice.replace('17', '70'),
  notice.replace('12345', '12346'),
  notice.replace('环港', '别处'),
  notice + ' · 额外回收',
]) {
  assert(!represented(q, display, difference), difference)
}
for (const text of [
  '警报 · 敌方脉冲将在 4.8 秒后引爆，驶离标记区',
  '追加回收 · 潮汐结晶 × 1',
  '安保交付 · +7875 CR',
  '主炮将在 5 秒后开火',
  '入侵战役结算',
  '外接节点已全部断开 · 可攻击主目标',
  '已加入舰队',
]) {
  assert(!isResultNotice(text), text)
  assert(!represented(q, display, text))
}
for (const status of [
  null,
  { ...current, id: 462 },
  { ...current, settled: false },
  { ...current, receipt: { ...receipt, id: 462 } },
  { ...current, receipt: { ...receipt, plan: 7 } },
]) {
  assert.equal(summary(status).type, 'pending')
  assert(!represented(q, summary(status), notice))
  assert(!card(status).includes(' CR'))
}
const guest = { id: q.id, settled: true, pending: '未参与本次结算' }
assert.equal(summary(guest).type, 'absent')
assert(!card(guest).includes(' CR'))
const lockdown = { ...current, receipt: { ...receipt, income: 0, lp: 0, status: '等待返港交付' } }
assert.equal(summary(lockdown).type, 'deliver')
assert(!card(lockdown).includes(' CR'))
assert(card(lockdown).includes('Shift + Y'))
const front = { ...q, family: 'front', outcome: '母舰覆灭 · 前往星座战役领取暂存 LP' }
const held = { ...current, receipt: { ...receipt, status: '星座战役' } }
assert(card(held, front).includes('战役暂存 17 LP'))
assert(card(held, front).includes('「星座入侵」'))
assert(represented(front, summary(held, front), '星座战役 · +12345 CR · 战役暂存 17 LP'))
assert(!card(held, front).includes('环港重工'))
assert(!represented(front, summary(held, front), notice))
const lost = { ...q, outcome: '行动失败 · 护送目标已损失' }
const failure = { ...current, receipt: { ...receipt, income: 0, lp: 0, status: lost.outcome } }
assert.equal(card(failure, lost).match(/行动失败/g)?.length, 1)
assert(!card(failure, lost).includes(' CR'))
assert(isResultNotice(lost.outcome))
assert(!card(failure, lost, NaN).includes('NaN'))
assert(card(failure, lost, 67).includes('width:100.00%'))
const unsafe = { ...current, receipt: { ...receipt, status: '<img src=bad>' } }
assert(!reportLine({ operationStatus: unsafe }, q).includes('<img'))
assert(!card(unsafe).includes('<img'))
console.log(
  'PASS payment, contribution, no participant, campaign escrow, mission hand-in, loss, late status, separate hazards',
)
