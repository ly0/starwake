import { recordings } from './musiclist.js'
import { displayTime } from './soundtrack.js'
import { setSampling } from './displaybudget.js'
import { vehicleSpec } from './capspec.js'
import { lightControl, preloadControl, setLandLight, setPreload } from './flightcards.js'
import { icon, num, escapeHTML as esc } from './icons.js'
import { $, roman, pads, shipImg, portrait, items } from './ui.js'
import {
  button,
  go,
  pick,
  cmd,
  tab,
  KV,
  section,
  title,
  inset,
  notice,
  empty,
  actions,
  cols,
  row,
  listItem,
} from './controls.js'

import { honorWall, medal } from './honors.js'
import { contactTools } from './social.js'
import { savePassport, restorePassport } from './passport.js'
import { picture } from './dossier.js'
import {
  stars,
  groups,
  regions,
  edgeLength,
  gateWay,
  portList,
  stationName,
  bodyCode,
  constellationExtent,
} from './galaxy.js'
import { orbitOf, leg, orbitalAltitude, separation } from './astrometry.js'
import { nearestGate } from './pier.js'

const historyFields = [
  ['mined', '采集量'],
  ['sold', '星港供货'],
  ['produced', '工业批次'],
  ['couriers', '快递交付'],
  ['shipments', '玩家承运'],
  ['harvested', '行星提取'],
  ['convoys', '护航抵达'],
  ['jumps', '星门跃迁'],
  ['sorties', '返港次数'],
  ['scans', '成功探测'],
  ['recoveries', '解码遗迹'],
  ['defeats', '击退目标'],
  ['battles', '裂隙胜利'],
  ['assists', '支援队友'],
  ['salvages', '打捞残骸'],
  ['losses', '损失次数'],
]
const honors = [
  '完成接入',
  '采矿 400 单位',
  '击退 12 个目标',
  '完成 15 次跃迁',
  '制造 12 批产品',
  '关闭一处裂隙',
  '完成寂海航篇',
  '投射护盾 12 次',
  '交付 5 次快递',
  '完成 5 趟护航',
  '长夜公约 · 领航局',
  '长夜公约 · 救助会',
  '长夜公约 · 回声学会',
  '交付 3 份玩家运单',
  '提取 120 单位行星产物',
  '打捞 12 处残骸',
]
const keys = [
  ['Ctrl / ⌘ + K', '全域搜索。输入名称、拼音、首字母或星系编号。可组合输入「跳数≤2 空间站」'],
  ['长按或 `', '航行轮盘 · 长按太空标记、总览对象或锁定栏，拖向指令后松开。继续向外拖动或滚轮可调节本次距离。'],
  ['Q / W / E / S', '接近、环绕、保持距离、滑跃'],
  ['按住 Q · 空白处点两次', '先选方位与距离，再上下调仰角并点第二次。右键或 Esc 取消'],
  ['D', '停靠、直接离港或折航至选中星门并过门'],
  ['Shift + E', '引导离港，再按切换镜头。空格收油，接管航向'],
  ['A', '与目标交互'],
  ['0', '在本地航区切换第一人称驾驶。拖动环视，滚轮或双指缩放，Home 回正。双击空白处定向，0 或 R 回到机外。'],
  ['V', '聚焦目标'],
  ['Shift + C', '跟镜。留在本舰，跟随选中目标，拖动视角即可解除'],
  ['行动目标轮盘', '主组攻击、转火或停火在上方，锁定在下方。对受保护的主目标，朝上只选择前置目标。靠近屏幕边缘时松开再点选。'],
  ['Ctrl + D / Shift + G', '打开三维航迹盘。悬停装备查看射程、失准与命中估计'],
  ['Shift + M', '打开测矿仪。选矿、设定目标总量或按制造蓝图备料'],
  ['分号', '本星系的港口、天体和星门目录'],
  ['句号', '星系轨道、航点测距、设施检视'],
  ['逗号 / ← →', '寻星镜、切换邻近星系'],
  ['反斜杠', '切换星表视角，选中远方航点后按 V 对准'],
  ['/', '打开观测镜，R 取景，H 切换标注'],
  ['镜内 P / L / B', '切换本舰与航标、观测天体边缘、放大站体或门体'],
  ['双击目标', '自动接近'],
  ['Ctrl / Ctrl + 点击', '轻按 Ctrl 锁定选中对象。按住 Ctrl 或 ⌘ 点击多个目标，重复点不会解锁。'],
  ['Ctrl + Shift + 点击', '取消扫描或解除锁定。也可轻按 Ctrl + Shift 解除当前目标。'],
  ['L / Shift + 点击', '切换锁定状态，重复可取消或解锁'],
  ['Shift + 数字', '按通道号选目标。Shift + [ 或 ] 按肖像排列往前或往后选，不会转移正在运行的作业。'],
  ['锁定肖像', '直接拖动排序，向下拖出第二排。聚焦肖像时可用 Shift 加方向键移动。点下方武器图标只停止这一组。'],
  ['锁定栏', '拖左侧手柄或用方向键整体移动。右键手柄固定或解除，双击或按 Home 还原位置和顺序。'],
  ['本舰受击', '行动中在左侧查看最近五秒的来袭火力，单击选中对应舰船，Ctrl 点击请求锁定。'],
  ['右键', '点太空空白处打开星系速查。点行星、卫星查看轨道设施、球心距与地表高度'],
  ['Shift F10', '星系速查。左右换页，上下选目标，回车展开行星或移至指令栏，Esc 返回'],
  ['拖动 / 滚轮', '环视、缩放'],
  ['双击空白', '沿镜头指向的三维方向巡航，保留手动挡位'],
  ['Shift + 双击空白', '飞到同一高度的指定位置，提前减速'],
  ['速度外圈', '点选或拖动调速。接近、环绕、保持距离时只改限速。点中央断推'],
  ['总览速度列', '点列标题切换相对、径向、横向或角速度。星系内的远方航点仍显示用时'],
  ['− / +', '每次减小或增加 10 个百分点的推力'],
  ['Alt + A', '航速控制 · 调速、反推、停点和环绕试算'],
  ['空格 / Shift + 空格', '切断推力或取消校准，舰船滑行减速。Ctrl + 空格也可以'],
  ['Alt + F','装配窗口。独立槽位舰船使用下列功能键，旧版舰船可在空间站启用槽位'],
  ['K','技能书与训练计划。先注入，再把目标等级加入队列'],
  ['F1 – F8','独立高槽 · 点击或按键启动，交战装备再次按下单独停火'],
  ['Alt + F1 – F8','独立中槽 · 推进及护盾等'],
  ['Ctrl + F1 – F8','独立低槽 · 装甲维修等'],
  ['Shift + 槽位键','开启或停止超载 · 需热力学 I'],
  ['Shift + 拖动','合并同型装备，右键或长按可取消编组'],
  ['Ctrl + R','全部装填'],
  ['1', '主组自动接近并交战，再按停火'],
  ['2', '采矿'],
  ['3', '加速'],
  ['4', '维修'],
  ['5', '停靠或离港'],
  ['6', '发射探针'],
  ['Alt + Shift + S', '交战保护，旧版舰船用 Alt + F1'],
  ['7 – 9', '启用已安装的主动设备'],
  ['F10 / F11', '电池、纳米封胶'],
  ['M / B', '星图、市场'],
  ['Alt + N', '远距航标，方向键切换与对准'],
  ['Alt + M', '航迹簿与到访星系'],
  ['Alt + Y', '折光杯与计时成绩'],
  ['Alt + T', '双点测距与星系档案'],
  ['Alt + J', '回看最近一次航程'],
  ['Alt + P', '呼叫领航艇，选择星门或空间站同行'],
  ['Alt + L', '班轮时刻表、托运和取件'],
  ['Alt + V', '航区全景与舷窗，测量到舰船、门缘或信标的距离'],
  ['Alt + G', '星门动态、最近港与通行记录'],
  ['Alt + Z', '升降航仪与垂直进场'],
  ['Page Up / Down', '按航仪步长上升、下降'],
  ['Shift + T', '空间标尺与落点预览'],
  ['Shift + V', '本地设施与天体同框，或与选中的玩家同框'],
  ['Shift + D', '长波测向与信号对照'],
  ['Shift + J', '舰队支援 · 监看同场队友、呼叫和回应，Ctrl 或 ⌘ 点选队友锁定'],
  ['Shift + B', '保存位置或返回个人航标'],
  ['Shift + Z', '向同场队友报靶 · 在通讯区点编号查看回执和历史'],
  ['Shift + W', '朝所选航点加速，定向待命'],
  ['Alt + C / I', '货舱、整备'],
  ['Alt + Shift + C', '分离或关闭货舱窗口。停靠后拖动转移，Shift 拖动拆分，Ctrl 或 ⌘ 多选'],
  ['X / J', '扫描、任务'],
  ['O', '航路护航'],
  ['Alt+X', '随航提示与章节进度'],
  ['Alt+U', '港外试航与刹停复盘'],
  ['Alt+R', '并航仪与两舰相对航迹'],
  ['Alt+O', '编辑总览列、筛选与标记，最多保存 20 套方案'],
  ['悬停舰标','在总览左侧的舰标上稍停可看舰型和全长。点总览右端的 + 或按 Alt+O 打开舰型识别。'],
  ['分享与备份','通过总览的 + 打开。把自定义标签拖到聊天频道可预览单套方案，把 + 拖到聊天频道可预览整套。'],
  ['Alt+1 至 0', '选择前十套方案。若标签已独立，展开并置前该窗口'],
  ['右键总览标签', '管理独立窗口。拖动标签可新开或合并，Shift 拖动可联动相邻窗口'],
  ['Alt+I', '本地飞行员名单与同场状态'],
  ['Shift+K', '战斗记录与战损报告，可查看命中分层、舰体和物资去向。点标题栏双滑杆或右键战斗记录图标调整伤害提示'],
  ['Alt+K', '鲸灯搜救'],
  ['Alt+S', '舰体损管、维修进度与分层告警'],
  ['Alt+B', '黑洞观测'],
  ['[ / ]', '长夜公约、勋章陈列室'],
  ['Z / C', '拦截当前威胁、给运输舰补盾'],
  ['U / K', '工业、研习'],
  ['F / G', '舰队、军团'],
  ['N / P', '信箱、查看舰影或飞行员档案'],
  ['Y', '钱包'],
  ['Alt + W', '忠诚点 · 比较各机构的势力装备、技能、委托与本港报价'],
  ['T / R', '战术视图、重置视角'],
  ['H / Ctrl + F9', '全景 / 无按钮全景，再按返回'],
  ['Shift + H', '航程简报与全景切换'],
  ['Alt + H', '航行镜头，自动取景星门、港口与舰船'],
  ['简报方向键', '左右换航点，上看星门，下看空间站'],
  ['Esc', '关闭面板、退出隐藏'],
  ['Enter', '频道通讯'],
]
const academy = [
  [
    '起航与航向',
    1,
    '先从总览选中目标。单击“接近”或按 Q，自动飞行便会开始。按住 Q、W、E 或 S 再点击空间中的目标也能下令。按住 Q 点空白处，先定方向和距离，上下移动调节仰角，再点一次飞向该点。第二次点击前松开 Q、按 Esc 或点右键均可取消。双击星空可朝该方向巡航。金色标记是目标方向，蓝色标记是实际航迹。按住 Shift 双击空白处，舰船会在当前高度飞到指定点并逐步停稳。在总览的星系列表选一座远门，按 Shift+W 可以先定向，随后按折航前往门前。',
    '按住拖动来转动镜头，滚轮缩放。按 V 移到目标附近观察。按 Shift+C 从本舰跟镜，切换选择时会平稳转向新目标。按 Ctrl+D 或 Shift+G 看高差、作业范围和滑行停点。悬停装备可预览，点「适配射程」缩放至该装备的作用范围。按 Alt+V 看航区全景，在站外量到停靠信标的距离，在星门前量到门体外缘的距离。全景里按 5 进入舷窗，B 切换原视角，R 恢复自动取景。按 Shift+V 看设施和本地天体。选中附近的飞行员后，同一按键可以让两艘舰船同框。R 重置视角。点速度外圈或按 Alt+A 调推力。空格断推，舰船仍会滑行。按 I 选一件设备，点「动力试航」比较装配前后的滑行余程与转向。T 切换俯视。Shift+T 打开空间标尺，点「标记落点」再按住拖动可调整高度，点「飞往落点」出发。绿色航段在过门或停靠范围内，仍需按 D 下令。',
    'distance',
    '航行参数',
  ],
  [
    '第一桶星砂',
    0,
    '打开总览「资源」，选择星砂矿带，按 S 折航。抵达后选中矿脉，按 2 接近、锁定并持续开采。按 Shift+M 可以按需采集。选「定量」，填入 20，点击采集。电容充足时可以选高功率。进入 5 km 后可看作业全景。按 Alt+X 接通随航，联络人会提示目标、滑行余程和领取条件。再次按下回到任务追踪，循环委托单独结算。',
    '主线目标逐章开启。先完成第一章结算，再按 D 返回空间站结算第二章。把 20 单位星砂留在货舱，在工业台制造折光玻璃。',
    'tasks',
    '前往任务中心',
  ],
  [
    '从蓝图到车间',
    2,
    '停靠星港后，打开工业台。选中用到原矿的蓝图，设置批数后点「跟踪备料」。材料必须在随舰货舱中。如有缺料，可从港内仓库调出、前往市场购买或离港后按 Shift+M 定位矿带。备齐后返港，点货舱下方的成品名即可回到这张蓝图。',
    '下线不会中止生产。成品留在下单的星港，记得到生产队列提取。通过研习工业技能可以缩短生产时间。',
    'industry',
    '查看蓝图',
  ],
  [
    '寻找失联信号',
    3,
    '离港后按 6 发射探针。完成扫描后，遗迹和裂隙会出现在总览的信号分类中。选中遗迹按 A，保持接近直到接入。',
    '看清上面的脉冲波形，在下方选出相同的一段。解出密钥后，其他人将无法重复获取这个信标里的物品。',
    'scan',
    '分析信号',
  ],
  [
    '交战与撤离',
    5,
    '总览中的金色尖角表示对方已锁定你，红色尖角表示正在交战。姓名旁的通缉、嫌疑是公开身份。高安区巡缉舰追缉低安等者时，对方也可能仍是中立。擅自攻击受保护目标在高安区会招来执法舰，在低安区会留下嫌疑并可能遭到港区或门区哨卫还击。组队后仍要先约定演练，舰毁会损失部分货物。',
    '点左上安等，打开「治安回放」对比两艘被巡缉的船。Alt+O 可预览治安总览，左下角的盾牌可设置交战保护。右键装备可切换主组。按 1 自动接近并启动，再按停火。按 4 维修。高安主港可按 6 扫描裂隙。',
    'ship',
    '前往舰船整备',
  ],
  [
    '跨星系贸易',
    7,
    '在市场比较本地卖价和相邻星港的收购价。仓库归属于星港，跨区贸易需要将商品装进自己的舰船。',
    '限价单成交后，货品进入本地仓库，待提取资金可在任何星港提取。星港委托里的快递还需留出密封舱位和押金。',
    'market',
    '查看地区行情',
  ],
  [
    '组队与领地',
    11,
    '按 F，用相同代号加入开放舰队，或在「入队管理」组建审批制、邀请制舰队。在总览中右键飞行员就能邀请。进入「会合航标」，把保存的位置发给一名队友。接收者可以自行规划航线。打算长期同行，可以到港口注册军团或申请加入已有的军团。',
    '在低安星系部署轨道锚后，离港前往中继站。保持在 6 km 的控制区内，人数占优的一方推进进度。',
    'guild',
    '军团总部',
  ],
  [
    '裂隙会战',
    13,
    '探测并找到寂海裂隙。舰长到场后会触发三波交战，选择难度前请考虑舰船的防御、回充、支援能力和附近的参战人数。',
    '行动面板显示当前配装从静止起步的避险距离。第二波有修复体。第三波的预警球位置固定，4.2 秒后结算。点「向外全速」改变航向，3 可增压，空格收油。领取结晶需要满足贡献与距离条件。',
    'scan',
    '裂隙行动',
    { tab: 'rift' },
  ],
]
function portraitOf(k,origin) {
  return k ? portrait(k) : `<img class="pict face" src="${origin?originArt(origin-1):'media/pilot.webp'}" alt="舰长">`
}
function schoolSummary(s,c){
  if(!s.features?.enrollment)return ''
  const r=c.registry,info=s.schools?.cultures[r?.culture-1]
  const act=`<button type="button" class="btn small" data-harbor="records">${r?'出身与声望':'补登出身'}</button>`
  if(!info)return `<div class="origin-resume">${icon('player',22)}<span>${r?'正在查阅学院档案':'已有角色可登记出身，保留当前进度和资产。'}</span>${act}</div>`
  return `<div class="origin-resume">${originSeal(r.culture-1,30)}<div>${esc(info.name)}　/　${esc(info.lineages[r.lineage-1])}<small>${esc(info.schools[r.academy-1])}　·　${esc(stars[r.campus].name)}</small></div><div>${r.legacy?'登记港':'起始港'}<small>${esc(stationName(r.landing))}</small></div>${act}</div>`
}
function biography(s, v, other = false) {
  const c = s.brief.career,
    me = s.self,
    d = other
      ? s.inspect
      : {
          name: s.name,
          emblem: c.emblem,
          title: s.brief.titles[c.title],
          id: s.id,
          history: c.history,
          standing: c.standing,
          badge: s.social?.guild?.tag || '',
          livery: s.me?.livery || 0,
          class: me.class || 0,
          level: me.level,
        }
  if (!d || (other && d.id !== v.target))
    return empty(
      '正在请求公开档案',
      '只能查看当前星系内飞行员的公开资料。',
      button('reload', '重新读取'),
      'player',
    )
  const h = vehicleSpec(s.catalog, d.class),
    stats = d.history
  const summary = `<div class="bio-head">${portraitOf(d.emblem,other?d.culture:c.registry?.culture)}<div>
     <small>${d.badge ? '[' + esc(d.badge) + ']　' : ''}${esc(d.title)}</small><h3>${esc(d.name)}</h3>
     <span class="capsule-id">${esc(d.id)}</span>
     <div class="bio-level">共同体声望　<b>${num(d.standing)}</b></div></div>
     <div class="bio-hull">${shipImg(d.class)}<small>${h.name}　/　${roman[d.level]}</small>${go('ship', s.catalog.paints[d.livery || 0].name + ' ↗', { tab: 'paint', item: d.class, paint: d.livery || 0 }, 'small text')}</div></div>`
  const edit = other
    ? actions(
        s.social ? contactTools(s, d.id, d.name) : '',
        go('mail', '发送信件', { tab: 'write', target: d.id, name: d.name }, 'primary'),
      )
    : `<form class="line" data-form="rename"><input id="newName" maxlength="14" required aria-label="飞行员呼号" autocomplete="off" value="${esc(s.name)}"><button class="btn">更新呼号</button></form>`
  const display =
    section('飞行记录', other ? '公开信息' : go('settings', '设置与操作指南', {}, 'text')) +
    `<div class="bio-stats">${historyFields.map(([key, label]) => KV(label, num(stats[key]))).join('')}</div>`
  const quick = other
    ? ''
    : actions(
        tab('medals', '勋章陈列室'),
        tab('identity', '编辑身份'),
        tab('account', '备份与恢复'),
        button('guest', '新窗口 · 临时飞行员'),
      )
  return summary + inset(edit + (other?'':schoolSummary(s,c)) + display + quick + (!other&&s.features?.enrollment?charterHistory(s.id):''))
}
function identity(s, v) {
  const c = s.brief.career,
    face = v.emblem ?? c.emblem,
    rank = v.title ?? c.title
  const profile = `<div class="portraits">${Array.from({ length: 9 }, (_, n) => pick(portraitOf(n,c.registry?.culture), { emblem: n }, n === face ? 'selected' : '')).join('')}</div>`
  const medals = s.brief.titles
    .map((name, i) => {
      const ok = s.brief.ribbons & (1 << i)
      return pick(
        `${medal(i, !ok)}<span>${name}</span><small>${honors[i]}</small>${rank === i ? icon('check', 14) : ''}`,
        { title: i },
        rank === i ? 'selected' : '',
        ok ? '' : honors[i],
      )
    })
    .join('')
  return `<div class="identities">${inset(
    section('选择头像') +
      profile +
      title(esc(s.name), portraitOf(face,c.registry?.culture), '', s.brief.titles[rank]) +
      actions(cmd('保存身份', { op: 'identity', item: face, value: rank }, 'primary wide')),
  )}
  ${inset(section('荣誉称号', tab('medals', '查看进度与奖励 ↗', 'text small')) + `<div class="titles">${medals}</div>`)}</div>`
}
function account(s) {
  const temp = sessionStorage.swGuest !== undefined
  const options = actions(
    temp ? button('retain', '在此浏览器保留当前身份') : '',
    button('guest', '新窗口 · 临时飞行员'),
    '<a class="btn" href="/?pilots=' + esc(s.id) + '" target="_blank" rel="noopener" title="在新标签页打开并收藏本机入口。临时身份需先保留或导出备份。">驾驶员选择页</a>',
    localStorage.swPrevious ? button('previous', '切换至上个身份') : '',
  )
  const identity = title(
    esc(s.name),
    portraitOf(s.brief.career.emblem),
    '',
    temp ? '临时身份 · 凭证仅保留到此标签页关闭' : '常驻身份 · 凭证保存在此浏览器',
  )
  if (!crypto.subtle)
    return inset(identity + options + notice('在本机地址或 HTTPS 连接下可启用凭证备份。', 'warning'), 'paper')
  return inset(
    identity +
      options +
      section('加密备份') +
      `<p>角色进度保存在当前游戏服务器。备份文件只含加密的登录凭证，不能用来回滚进度。请妥善保管备份和口令。</p>
   <form class="line vault-export" data-form="backup"><input type="password" minlength="10" maxlength="128" required id="passphrase" placeholder="设置备份口令，至少 10 位" autocomplete="new-password" aria-label="备份口令">
    <input type="password" minlength="10" maxlength="128" required id="repeatPhrase" placeholder="再次输入口令" aria-label="重复口令" autocomplete="new-password">
    <button class="btn primary">导出凭证</button>
   </form>` +
      section('从备份恢复') +
      `<p>选择在同一服务器上导出的 .swi 文件。恢复后将重新连接，原浏览器身份会保留为上个身份。</p>
   <form class="line" data-form="restore"><input type="file" id="restoreFile" accept=".swi" required aria-label="选择备份文件">
     <input type="password" id="restorePhrase" minlength="10" maxlength="128" placeholder="输入备份口令" aria-label="恢复口令" autocomplete="off" required>
     <button class="btn">恢复身份</button>
   </form>` +
      notice('请勿把文件或口令发给他人。服务器无法找回遗忘的备份口令。', 'warning'),
    'paper',
  )
}
function player(score) {
  if(!score)return ''
  const cue = score.read()
  const option=(key,text)=>`<option value="${key}" ${cue.mode===key?'selected':''}>${text}</option>`
  const entries=recordings.map((r,n)=>option(r.key,`${String(n+1).padStart(2,"0")}　${r.title}　${displayTime(r.seconds)}`)).join("")
  return `<section data-recordings aria-label="星潮原声带">
    <div class="record-track"><i aria-hidden="true"></i><b data-music-name>${cue.title}</b>
      <span data-music-place>${cue.state}</span><small data-music-clock>${cue.classic?"∞":displayTime(cue.current)+" / "+displayTime(cue.duration)}</small></div>
    <input type="range" data-music-seek min="0" max="1000" value="${cue.duration?Math.round(1000*cue.current/cue.duration):0}" aria-label="播放进度" ${cue.classic||cue.loading||!cue.playing?'disabled':''}>
    <div class="record-select">
      ${button("previousSong","上一首")}
      <select data-music-pick aria-label="配乐播放方式或曲目">
       ${option('auto','随航　跟随环境与战况')}${option('album','原声带　顺序播放')}
       ${option('classic','远岸　原版合成配乐')}
       <optgroup label="单曲循环">${entries}</optgroup>
      </select>
      ${button("nextSong","下一首")}
    </div>
    <small>切歌后顺序播放。选择「随航」可恢复自动选曲。</small>
  </section>`
}


function preferences(s) {
  const levels = s.levels || { music: 100, effects: 100 }
  const toggle = (op, label, detail, value) =>
    `<div class="settingrow">${row('', label, detail)}${button(op, value ? '开启' : '关闭', {}, 'switch ' + (value ? 'active' : ''))}</div>`
  const slider = (label, key) => `<label class="volume"><span>${label}</span>
   <input type="range" min="0" max="100" data-volume="${key}" value="${levels[key]}"><output>${levels[key]}%</output></label>`
  return inset(
    section('画面与操控') +
      '<div class="render-check"><span>星潮 '+esc(document.querySelector('meta[name="application-version"]')?.content||'')+'</span><span id="sw-render-info">'+esc(s.renderInfo||'战术视图 · 三维渲染未启动')+'</span>'+
      '<button class="btn" data-do="refreshEdition"'+(s.nextEdition?'':' hidden')+'>刷新至 '+esc(s.nextEdition||'')+'</button></div>'+
      toggle('crisp','超采样','提高太空和地面画面的渲染分辨率，减少锯齿。增加显卡负载，开启后退出节能模式。',s.crisp)+
      toggle(
        'saver',
        '节能模式',
        '帧率限制为约 30 帧，降低画质，关闭门内投影和门轴光带，整备页使用静态预览。',
        s.saver,
      ) +
      toggle(
        'portFilm',
        '入库镜头',
        '允许停靠后播放入库镜头。拖动画面可以接管视角，停靠服务立即可用。系统减少动态效果时自动关闭。',
        s.portFilm,
      ) +
      toggle(
        'flightDust',
        '近场微尘',
        '随船体实际位移显示微尘，滑行时可据此判断方向。节能或系统减少动态效果时自动隐藏。',
        s.flightDust,
      ) +
      '<div class="settingrow cr-pref">' +
        row('', '地表预载', '默认随航速扩载。低空慢飞或悬停时，全程扩展保留 1,024 米，最大预载保留 1,408 米，地形与植被占用更多内存。飞行中按 F1 查看实际载入范围。') +
        preloadControl(s.landPreload) +
        '</div>' +
      '<div class="settingrow cr-pref">' +
        row('', '星球画质', '精细档保留更多地表像素，细化阴影与体积光。设备不支持 WebGPU 时保留 WebGL。进入登陆舰后按 F1 查看绘制尺寸。') +
        lightControl(s.landLight) +
        '</div>' +
      toggle(
        'skyPref',
        '星表视角',
        '固定星表方位。点击「本舰」可切换到航标视点，对照球心距和视直径。电影镜头保留本舰所见的天体大小。',
        s.trueSky,
      ) +
      toggle('minimal', '精简标记', '仅突出选中对象、当前目标和交战信号。', s.minimal) +
      toggle(
        'dense',
        '紧凑总览',
        '缩小行距，增加同时可见的对象数量。',
        document.body.classList.contains('dense'),
      ) +
      '<div class="settingrow cr-pref">' +
        row('', '航行轮盘', '按住总览、太空标记或锁定目标。选择关闭后仍可点「轮盘」或按反引号键。') +
        '<select id="rose-delay" aria-label="长按呼出航行轮盘">' +
        [180, 320, 520, 750, 0].map((ms) => '<option value="' + ms + '"' +
          (s.roseDelay === ms ? ' selected' : '') + '>' + (ms ? ms + ' 毫秒' : '关闭长按') + '</option>').join('') +
        '</select></div>' +
      section('音频') +
      toggle('sound', '主音频', '窗口失去可见性时自动暂停。', s.sound) +
      slider('星域配乐', 'music') +
      player(s.soundtrack) +
      slider('操作、推进与战斗', 'effects') +
      '<div class="settingrow">' + row('', '舰体告警', '按剩余比例提示护盾、装甲、结构和电容。Alt+S 打开损管。') +
        button('damageWatch', '配置告警') + '</div>' +
      actions(
        button('resetWindows', '还原窗口布局'),
        go('distance', '航行距离'),
        go('profile', '飞行员档案'),
        tab('guide', '航行学院', 'primary'),
      ),
    'paper',
  )
}
function manual() {
  return inset(
    section('驾驶舱快捷键', '按 Esc 关闭窗口') +
      `<div class="shortcut-grid">${keys.map(([key, meaning]) => KV('<kbd>' + key + '</kbd>', meaning)).join('')}</div>` +
      notice(
        '按住 Q、W、E、S 再单击目标可直接执行指令。滑跃要求目标至少相距 150 km，近处请按 Q 接近，航速达到当前上限的 75% 且与航向相差不超过 5° 时消耗 35 电容。滑跃途中无法停船。',
      ),
  )
}
// The course cards travel with the reader. Even in deep space the
// departure example has a real origin in the current solar system.
function localCourse(s) {
  const id = s.scene.sector.id,
    home = stars[id],
    hull = s.self.class ?? 0
  const berth = home.ways[orbitOf(s)]?.[5] ? orbitOf(s) : 0
  const gate = nearestGate(id, berth),
    to = stars[gate.exit],
    arrival = gateWay(to.id, id)
  const port = stationName(id, berth),
    w = home.ways[berth]
  const height = Math.round(orbitalAltitude(home, berth).altitude).toLocaleString('en-US')
  const origin = leg(id, berth, gate.way, hull),
    dock = leg(to.id, arrival, 0, hull)
  const group = groups[home.group],
    extent = constellationExtent(group)
  const far = extent.a === id ? extent.b : extent.a
  const pitch = (trip) => separation(trip.au) + '，本舰折航约需 ' + trip.time.toFixed(1) + ' 秒'
  return [
    [
      '港口和星门',
      8,
      `${home.name}有 ${portList(id).length} 座空间站和 ${home.links.length} 座星门。${port}在${w[3] ? '卫星' : '行星'} ${bodyCode(w)} 表面上方 ${height} km。离这座港最近的星门通往${to.name}。`,
      `打开这段航程，比较港区和门区。两处相隔 ${pitch(origin)}。点「设施检视」，从星门切换到出发港，比较门体和空间站的尺寸。检视不会改变航向。`,
      'map',
      '量出站门距离',
      { tab: 'orbits', system: id, way: gate.way, anchor: berth },
    ],
    [
      '过门以后',
      6,
      `${home.name}与${to.name}的主星相距 ${edgeLength(home, to).toFixed(3)} 光年。选中星门后按 D 前往。进入门前 2.5 km 才可通行，抵达时本舰离接收门约 12 km。`,
      `从接收门到${stationName(to.id)}还要飞 ${pitch(dock)}。点下方按钮预览进港航程，再选「剖面」看看高度差。`,
      'map',
      '查看对侧的进港航程',
      { tab: 'orbits', system: to.id, way: 0, anchor: arrival },
    ],
    [
      '星座有多大',
      12,
      `${home.name}属于${regions[home.region].name}的${group.name}。这个星座含 ${group.members.length} 个星系，跨度取最远两颗主星的三维直距。${stars[extent.a].name}与${stars[extent.b].name}相隔 ${extent.ly.toFixed(2)} 光年。`,
      `打开星座视图，查看哪些星系有门直接相连。两颗恒星在图上靠得很近也可能相隔多跳。试着选中${stars[far].name}，在航线巡览中按 C 查看星座和主星间距。`,
      'map',
      '查看' + group.name,
      { tab: 'planner', scope: 'group', item: id },
    ],
  ]
}
function guide(s, v) {
  const lessons = [...academy, ...localCourse(s)]
  if (s.features?.stores) {
    const m = s.self
    const hull = vehicleSpec(s.catalog, m.class || 0)
    const available = num(m.capacity - items(m))
    lessons.push([
      '泊位货梯与换货', 2,
      `${esc(hull.name)}现有 ${available} m³ 空舱。${m.docked ? '现在就能装卸。' : '航行中可以查看货舱，装卸需要先停靠。'}按 Alt+C 查看随舰货物和本港库存。点选货物，输入数量，选择「存入本港」或「装船」。拖动整组可直接转移，按住 Shift 拖动可以拆分。批量操作请先点「多选」。`,
      '按 Alt+Shift+C 分离窗口，或在市场里点「货舱同屏」。在工业台选好批数，点「按蓝图备料」调出所缺的物资。如需腾空舱位，可勾选卸下多余物资，再核对清单。配好料后要单独开工。在三维机库点「货梯」可回看本次装卸，离港或换舰后记录会清空。',
      'cargo', '查看随舰货舱', { tab: 'hold' },
    ])
  }
  const i = lessons[v.item] ? v.item : 0,
    [title, img, p1, p2, page, label, opts] = lessons[i]
  const list = lessons
    .map(([n], j) => listItem(`<span class="chap-index">${pads(j + 1)}</span>`, n, '', j === i, { item: j }))
    .join('')
  return cols(
    section('航行学院', lessons.length + ' 节') + `<div class="shelf-track">${list}</div>`,
    picture(img, `<div class="chapter-title"><small>航行学院　/　${pads(i + 1)}</small><h3>${title}</h3></div>`) +
      inset(
        `<p>${p1}</p><br><p>${p2}</p>` +
          actions(
            i ? pick('上一节', { item: i - 1 }) : '',
            i + 1 < lessons.length ? pick('下一节', { item: i + 1 }) : '',
            go(page, label, opts || {}, 'primary'),
          ),
        'reader',
      ),
  )
}
export function render(s, v) {
  switch (v.tab) {
    case 'records':
      return biography(s, v)
    case 'public':
      return biography(s, v, true)
    case 'medals':
      return honorWall(s, v)
    case 'identity':
      return identity(s, v)
    case 'account':
      return account(s)
    case 'manual':
      return manual()
    case 'preferences':
      return preferences(s)
    case 'guide':
      return guide(s, v)
  }
}

export function submit(form, { s, send, toast, confirm }) {
  if (form === 'rename') return send('rename', { name: $('#newName').value.trim() })
  if (form === 'backup') {
    const phrase = $('#passphrase').value
    if (phrase !== $('#repeatPhrase').value) return toast('两次输入的口令不同', false)
    $('#passphrase').value = ''
    $('#repeatPhrase').value = ''
    savePassport(s.id, phrase, sessionStorage.swGuest ?? activeSeat())
      .then(() => toast('加密凭证已导出', false))
      .catch(() => toast('未能导出，请检查浏览器是否允许下载', false))
  }
  if (form === 'restore') {
    const file = $('#restoreFile').files[0],
      phrase = $('#restorePhrase').value
    confirm(
      '恢复身份',
      '切换将断开当前连接并重新接入星域。',
      () => {
        $('#restorePhrase').value = ''
        restorePassport(file, phrase).catch(() => toast('无法解密，检查备份文件和口令是否匹配。', false))
      },
      '继续',
    )
  }
}
export function input(el, { s, audio }, which) {
  if (which === 'change' && el.dataset.landPreload != null) return setPreload(s, el)
  if (which === 'change' && el.dataset.landLight != null) return setLandLight(s, el)
  if (el.id === 'rose-delay' && which === 'change') {
    s.roseDelay = Number(el.value)
    localStorage.swRoseDelay = el.value
    return
  }
  if (which === 'change' && el.hasAttribute('data-music-pick')) return s.soundtrack.select(el.value)
  if (which === 'input' && el.hasAttribute('data-music-seek')) return s.soundtrack.seek(+el.value)
  const key = el.dataset.volume
  if (key && which === 'input') {
    audio.volume(key, +el.value)
    s.damageDesk?.updateSound()
    el.nextElementSibling.textContent = el.value + '%'
  }
}
import { resetPanelPositions } from './watchlayout.js'
import {activeSeat,charterHistory,emblem as originSeal,portrait as originArt} from './origins.js'
export function action(op, _d, { s, act, compact, refresh, confirm, need }) {
  if (op === 'previousSong' || op === 'nextSong') return s.soundtrack.step(op === 'previousSong' ? -1 : 1)
  if (op === 'reload') return need()
  if (op === 'refreshEdition' && s.nextEdition) {
    confirm(
      '刷新至星潮 ' + s.nextEdition,
      '页面将重新连接，未提交的输入会丢失。太空中的舰船仍会继续航行。',
      () => location.reload(),
      '刷新页面',
    )
    return
  }
  if (op === 'guest') return window.open('/?guest=1', '_blank', 'noopener')
  if (op === 'previous' || op === 'retain') {
    const secret = op === 'previous' ? localStorage.swPrevious : sessionStorage.swGuest
    if (secret)
      confirm(
        '切换常驻身份',
        '操作会重新接入游戏，并把原常驻身份保留为上个身份。',
        () => {
          sessionStorage.swPending = secret
          location.reload()
        },
        '切换',
      )
    return
  }
  if (op === 'damageWatch') return s.damageDesk?.settings()
  if (op === 'resetWindows') {
    confirm(
      '还原驾驶舱',
      '所有总览窗口和通讯窗口将恢复默认大小和位置，保留分组与筛选方案。页面会重新连接。',
      () => {
        resetPanelPositions(localStorage)
        location.reload()
      },
      '还原',
    )
    return
  }
  if (op === 'sound' || op === 'skyPref') act(op)
  if (op === 'saver' || op === 'crisp') setSampling(s, op, !s[op])
  if (['minimal', 'flightDust', 'portFilm'].includes(op)) {
    s[op] = !s[op]
    const keys = { minimal: 'swMinimal', flightDust: 'swFlightDust', portFilm: 'swPortFilm' }
    localStorage[keys[op]] = String(s[op])
  }
  if (op === 'dense') {
    const on = !document.body.classList.contains('dense')
    localStorage.swDense = String(on)
    compact(on)
  }
  refresh()
}
