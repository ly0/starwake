import {
  esc,
  num,
  go,
  portName,
  when,
  pair,
  title,
  note,
  pads,
  quote,
  modify,
  stars,
  empty,
} from './chartkit.js'
import { atShelter, portRating, systemOf, gridOf, portRegion } from './galaxy.js'
import { grade, own } from './ui.js'
import { installation } from './installation.js'
import { portDesign } from './dockplans.js'

const mark = (port, tag = '定位') => go('map', tag, { item: port, berth: true }, 'small')
function station(s, port) {
  const star = stars[systemOf(port)],
    way = gridOf(port)
  const design = portDesign(star, way, installation(star, way, s.catalog).variant)
  return `<div class="ct-medport"><img src="media/plan/port${design}.webp" alt="">
 <div><small>医疗母港　/　${esc(portRegion(port))}</small>
 <b>${grade(portRating(port))} ${esc(portName(port))}</b>
 ${pads(mark(port, '星图定位'), modify('备用克隆', { clinicTab: 'body' }, 'small'))}</div></div>`
}
function destination(port, mode, label, disabled = '') {
  return `<div class="ct-ward-station" data-registry="${mode}">
 <div>${grade(portRating(port))} ${esc(portName(port))}</div>
 ${pads(quote(label, 'ward', { mode, port }, 0, disabled ? 'small' : 'small primary', disabled), mark(port))}
 </div>`
}
export function clinicWard(s, v, b) {
  const w = b.pages.ward
  if (!w) return empty('正在读取医疗档案', 'player')
  const { home, school, office, cooldown } = w
  const issued = (w.fleet || []).map((i) => esc(s.catalog.hulls[i].name))
  const same = (k) => (k === home ? '已是母港' : '')
  const f = b.pages.academic.file,
    impl = f.implants.filter(Boolean).length
  const owned = [...(w.kept || [])]
    .sort((a, b) => Number(b.serial === v.locker) - Number(a.serial === v.locker))
    .map((o) => {
      const local = b.docked && o.port === b.port
      const hull = o.hull || 0,
        c = s.brief?.career,
        has = c && own(c, hull)
      const remote = (c?.berths?.[hull] || 0) - 1
      const reason = !local ? '请前往原站' : has && remote >= 0 && remote !== b.port ? '同型舰在异地' : ''
      return `<div class="ct-card" data-saved-starter="${o.serial}">
   ${title(esc(s.catalog.hulls[hull].name) + '　#' + o.serial, local ? '本站' : '已封存')}
   ${pair('保管站', esc(portName(o.port)))}
   ${pair('已装配件', num(o.modules) + ' 件')}${pair('机库内机体', num(o.craft) + ' 架')}
   ${pads(mark(o.port), quote(has ? '换回封存舰' : '提取封存舰', 'reclaimStarter', { ticket: o.serial, link: w.version }, 0, 'small primary', reason))}
  </div>`
    })
    .join('')
  return `<div class="ct-dual ct-ward">
  <div>
   ${owned}
   <div class="ct-card" data-ward-home="${home}">${station(s, home)}
    ${pair('母港待命', issued.join('、') || '可领取民用初始舰')}
    ${pair('当前躯体', impl + ' 枚植入体', impl ? 'ct-gold' : '')}
    ${atShelter(home) ? note('沉舟海没有星门，返程需探针扫描或备用克隆。', 'caution') : ''}
   </div>
   <div class="ct-card">${title('复苏条件', '克隆损失')}
   ${note('舰船被击毁后，你将驾驶太空舱留在原地。立即跃迁到安全地点，或选择空间站停靠。')}
   ${note('太空舱被击毁后在医疗母港复苏。失去当前植入体和普通增效剂，保留技能、学习加速剂和备用克隆。深渊覆灭会同时摧毁舰船与太空舱。')}
   ${pair('医疗复苏记录', (s.brief.career.podDeaths || 0)+' 次')}
   ${pads(modify('检查植入体', { clinicTab: 'slots' }, 'small'), go('ship', '查看机库', { tab: 'fleet' }, 'small'))}</div>
  </div>
  <div><div class="ct-card">
   ${title('更改母港', '登记免费')}
   ${note('只更改克隆复苏地点。舰船、货物和备用克隆保留在原地。')}
   ${title('当前停靠站', '本地')}
   ${b.docked ? destination(b.port, 'here', '登记本站', same(b.port)) : note('请在空间站内办理本地登记。')}
   ${title('最初登记站', '随时可恢复')}
   ${destination(school, 'campus', '恢复学院母港', same(school))}
   ${title('军团总部', '远程')}
   ${office >= 0 ? destination(office, 'guild', '远程登记', same(office) || (office === school ? '可直接恢复学院母港' : office === b.port ? '可直接登记本站' : cooldown > s.now() ? '远程登记冷却中' : '')) : note('加入军团后可远程登记总部办公室。')}
   ${pair('下次远程登记', when(s, cooldown, '就绪'))}
   ${note('军团远程登记间隔 365 天。登记本站、恢复学院母港与备用克隆转存独立计时。')}
  </div></div>
 </div>`
}
