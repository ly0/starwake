const find = (s) => document.querySelector(s)
const chapters = [
  [0, '巨舰近场', '切换自由镜头与航迹盘'],
  [13.233, '一舰双炮', '悬停比较最佳距离与失准'],
  [24.883, '从锁定到发射', '观察锁定进度和在途距离'],
  [36.25, '来袭视角', '跟踪同一枚鱼雷至命中'],
  [41.817, '定点飞行', '两次点击设定三维航点'],
]
const timeline = [
  [0, '先转动镜头，观察泰坦「初始奇点」的舰身。'],
  [4.245, '按 Ctrl + D 打开航迹盘。点「近场」能看清巨舰相对盘面的大小。'],
  [13.233, '两门同型号的自动炮。第一门装碳化钨射弹，最佳距离 50 km。'],
  [15.874, '悬停 F2 预览另一门炮。移开后恢复原选择。'],
  [18.951, '固定选择 F2 并点「适配射程」。外缘距 45.09 km，预计命中 62.9%。'],
  [24.883, '换到装备了超大型鱼雷发射器的舰船。目标在本舰上方 28 km。'],
  [26.173, '先完成锁定。距离圈与命中预报不会替你下达攻击指令。'],
  [31.642, '鱼雷已发射。青色箭头旁的数字是弹体到目标外缘的距离。'],
  [36.25, '现在是百川的视角，来袭鱼雷用红色标注。'],
  [40.029, '本轮实射从发射到结算用时 8.6 秒。'],
  [41.817, '按住 Q，在空白处移动，选好方位和距离后点一下。'],
  [44.738, '上下移动调仰角，终点沿同一半径的圆弧移动。'],
  [47.601, '第二次单击确认。舰船调整航向并加速，关闭航迹盘仍会继续飞行。'],
]
const shots = [
  ['nearTitan-hull', '自由镜头'],
  ['nearTitan-near', '旗舰近场'],
  ['plotDuel-long', '碳化钨射弹 · 50 km'],
  ['plotDuel-short', '相位等离子射弹 · 15.63 km'],
  ['plotTorpedo-lock', '传感器锁定中'],
  ['plotTorpedo-track', '高桥 · 在途'],
  ['plotTorpedo-inbound', '百川 · 来袭'],
  ['course-direction', '选取方位'],
  ['course-tilt', '调整仰角'],
  ['course-course', '定点飞行'],
]
const decks = [
  [
    '火炮',
    '一艘目标，两种装药',
    2,
    3,
    '两门炮同时在舰上，装填不同的弹药。目标高出 28 km，外缘距 45.09 km。右图的最佳距离较短，目标落在失准范围内。命中率随运动、电子干扰和舰况改变。',
  ],
  [
    '鱼雷',
    '同一枚鱼雷，两个视角',
    5,
    6,
    '发射方看在途，受击方看来袭。两张图取自同一轮交战的不同时刻。锁定后发射，服务器用 43 个模拟步完成这次追及。每一步为 200 毫秒。',
  ],
  [
    '航向',
    '先定距离，再选仰角',
    7,
    8,
    '第一次单击后移动鼠标，距离保持不变。沿垂直圆弧找到终点，确认后开始加速。想让舰船减速可按空格。',
  ],
  [
    '泰坦',
    '近场能容下多大的船',
    0,
    1,
    '「初始奇点」舰长约 17.46 km。点近场后，镜头根据舰体大小保留观察距离。点目标可重新把选中对象纳入视野。',
  ],
]
const film = find('video')
const stamp = (t) => '0' + Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
const buttons = []
const play = (t) => {
  if (t != null) film.currentTime = t
  film.play().catch(() => {
    find('.start').hidden = false
  })
}
for (const [t, title, detail] of chapters) {
  const b = document.createElement('button')
  b.innerHTML = `<time>${stamp(t)}</time><b>${title}</b><span>${detail}</span>`
  b.onclick = () => play(t + 0.04)
  buttons.push(b)
  find('nav').append(b)
}
find('.start').onclick = () => play()
film.addEventListener('play', () => {
  find('.start').hidden = true
})
film.addEventListener('ended', () => {
  find('.start').hidden = false
})
function show() {
  const t = film.currentTime
  const index = chapters.findLastIndex((c) => c[0] <= t)
  buttons.forEach((b, i) =>
    i === index ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'),
  )
  find('#time').textContent = stamp(t)
  find('#hint').textContent = timeline.findLast((e) => e[0] <= t)[1]
  find('.progress').style.setProperty('--pos', ((100 * t) / (film.duration || 53.783)).toFixed(2) + '%')
}
for (const ev of ['timeupdate', 'seeked', 'loadedmetadata']) film.addEventListener(ev, show)
show()
const dialog = find('dialog')
let slide = 0
function view(i) {
  slide = (i + shots.length) % shots.length
  const [src, title] = shots[slide]
  find('dialog img').src = src + '.jpg'
  find('dialog img').alt = title
  find('dialog strong').textContent = String(slide + 1).padStart(2, '0') + ' / 10　' + title
  find('.original').href = src + '.jpg'
  film.pause()
  if (!dialog.open) dialog.showModal()
}
find('.close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
for (const b of document.querySelectorAll('[data-step]'))
  b.onclick = () => view(slide + Number(b.dataset.step))
document.addEventListener('keydown', (e) => {
  if (dialog.open && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    view(slide + (e.key === 'ArrowRight' ? 1 : -1))
    e.preventDefault()
  } else if (!dialog.open && !e.ctrlKey && !e.metaKey && !e.altKey && /^[1-5]$/.test(e.key))
    buttons[+e.key - 1].click()
})
function plate(i) {
  const [file, n] = shots[i]
  const a = document.createElement('button')
  a.title = n
  a.innerHTML = `<img src="${file}.jpg" width="1600" height="900" alt="${n}"><span>${n}</span>`
  a.onclick = () => view(i)
  return a
}
shots.forEach((shot, i) => find('.filmstrip').append(plate(i)))
decks.forEach(([name, title, i, j, detail], index) => {
  const b = document.createElement('button')
  b.textContent = name
  b.onclick = () => {
    for (const item of find('.switch').children) item.setAttribute('aria-pressed', String(item === b))
    find('.plates h2').textContent = title
    find('.comparison').replaceChildren(plate(i), plate(j))
    find('#detail').textContent = detail
  }
  find('.switch').append(b)
  if (index === 0) b.click()
})
