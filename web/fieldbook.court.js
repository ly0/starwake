import { districtSignal } from './fieldbook.signal.js'

// These are legible examples in the public field guide. The in-space
// material only sees the local sector's published chain.
const examples = [
  ['claim', '中立接管', (n) => ({ status: '接管中', active: 1, done: n, need: 100 })],
  ['tuning', '校准', () => ({ status: '正在校准', tuning: 1, need: 100 })],
  ['halt', '对峙', (n) => ({ status: '多方对峙', active: 2, factions: 2, done: n, need: 100 })],
  ['erase', '清除进度', (n) => ({ status: '清除对方进度', active: 1, done: n, need: 100 })],
  [
    'open',
    '攻方接入',
    (n) => ({ status: '攻方接入', active: 1, war: { phase: 'assault', attack: 1, bias: 100 * n } }),
  ],
  [
    'guard',
    '守方接入',
    (n) => ({ status: '守方接入', active: 1, war: { phase: 'assault', guard: 1, bias: -100 * n } }),
  ],
  ['fortified', '中枢强化', () => ({ status: '中枢强化', war: { phase: 'hardened' } })],
  ['score', '星座争夺', (n) => ({ status: '星座争夺', war: { phase: 'battle', score: n } })],
  ['safe', '窗口关闭', () => ({ status: '等待防御窗口', war: { phase: 'closed' } })],
  ['build', '锚定中', () => ({ status: '锚定中', until: 1 })],
  ['neutral', '中立待接管', () => ({ status: '中立待接管', need: 100 })],
]
export function signalDesk(target, publish) {
  const box = document.createElement('section')
  box.className = 'district-study'
  box.setAttribute('aria-label', '辖区信标演示')
  box.innerHTML = `<label for="watch-mode">信标演示</label>
  <select id="watch-mode" aria-label="演示状态"></select>
  <div class="district-meter" aria-hidden="true"></div>
  <label for="watch-amount">控制进度</label>
  <div class="district-set"><input id="watch-amount" type="range" min="0" max="100" value="60"><output for="watch-amount"></output></div>
  <p aria-live="polite"></p>`
  target.prepend(box)
  const dial = box.querySelector('input'),
    set = box.querySelector('select'),
    out = box.querySelector('output'),
    track = box.querySelector('.district-meter')
  const label = box.querySelector('label[for=watch-amount]')
  for (const [id, name] of examples) set.add(new Option(name, id))
  function draw() {
    const n = +dial.value
    const [id, , make] = examples[set.selectedIndex]
    const c = make(n)
    const tip = districtSignal(c)
    out.textContent = n + '%'
    const show = ['claim', 'erase', 'open', 'guard', 'score'].includes(id)
    label.hidden = dial.parentElement.hidden = !show
    label.textContent =
      id === 'score' ? '守方控制' : id === 'guard' ? '守方进度' : id === 'open' ? '攻方进度' : '接管进度'
    box.querySelector('p').textContent = tip.key + '　' + tip.hint
    track.dataset.sample = id
    track.style.setProperty('--point', n + '%')
    track.style.setProperty('--gain', n / 2 + '%')
    publish(c)
  }
  set.value = 'score'
  dial.oninput = set.onchange = draw
  draw()
}
