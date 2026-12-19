import { shelterAt } from './reach.js'
import { compactSites, stationDistricts } from './stationgauge.js'
import { regions } from './galaxy.js'
// Architecture is independent of the services and of the server-side
// anchor. One design code addresses the in-world model and its radar plate.
export const silhouettes = [
  ['云街商港', '结算塔群沿航道西岸拔起，悬挑的客运长街下方设有货运廊桥。'],
  ['生命舱', '舱段分开供气，医疗设施由两组空桥相连。'],
  ['熔炉群', '矿场沿岩壁开凿，吊架跨过熔炉和矿石转运塔。'],
  ['双温室', '两组生态温室共用轴端的动力站。'],
  ['晶格阵列', '围绕主轴安装的晶格桁架。'],
  ['双台转运港', '两层长街向两侧错开，弧面白瓷外壳包围侧港。上方的连廊通往主楼群。'],
  ['天球讲堂', '星仪的经圈围绕中央观测厅。'],
  ['向阳电场', '太阳能电池翼分布在主干两端，栖居舱留在遮阳罩下。'],
  ['霜柱冰库', '多层保温罐分组供冷，背光一侧装有散热片。'],
  ['长坞', '贯通式船台分段装配，起重轨沿两侧主梁移动。'],
  ['岩脊哨港', '低安航线上的补给港。围绕塔楼群修筑了厚重的装甲层。'],
  ['风帆驿', '航路末端的停靠站。三张集能帆分摊主机的电力需求。'],
  ['引潮观测台', '靠近致密天体，使用三处分离的长基线接收阵列。'],
  ['经纬学宫', '双层星仪环环绕进港塔。外环的长刻度标出测天方位。'],
  ['巡星分院', '开口式测角环的两端设有光学接收台。'],
  ['月面炉场', '四组隔热叶片围住矿石升降机，橙色灯带标出高温区。'],
  ['远洋修造坞', '进港塔两侧伸出成对的桁架船台，起重臂沿轨道分段排列。'],
  ['分区冷库', '三层冷藏廊错开排列，散热片设在背阴一侧，转运线由绿灯标出。'],
  ['回流冶炼环', '高温金属沿圆形流道回炉，六道进料桥从转运井引出。'],
  ['日珥双炉', '两座垂直熔池之间架着输矿管，炉底的红光沿导流鳍向外散开。'],
  ['鲸肋船坞', '两排弧形肋架抱住敞开的装配航道，龙骨在贯通的底轨上合拢。'],
  ['桅港船台', '偏置的三座高桅张开悬臂，重载索道跨过露天检修泊位。'],
  ['冰冠储运站', '细长的低温塔向外倾斜，冰料经中央保温塔转运。'],
  ['尖岬要塞', '前伸的装甲岬掩护后方补给区。两侧的监听翼沿斜脊展开。'],
  ['分光镜场', '多层曲面镜将恒星光汇入热交换塔，背面的辐射板排出余热。'],
]
const forges = [2, 18, 19],
  slips = [9, 20, 21]
export function portDesign(star, way, regional) {
  const o = shelterAt(star.id, way)
  if (o) return o.hull
  // The ordinal replaces only the mesh. Gauge, services and berths
  // continue to belong to the address. See tools/yard/districts.py.
  const sites = stationDistricts[star.id] || 0
  if (way) {
    const office = star.ways[way][5]
    const mask = compactSites[star.id] || 0
    if (office === 6 && mask & 3) return mask & 1 ? 13 : 14
    if (office === 2 && mask & 4) return 15
    if (office === 3 && mask & 8) return 16
    if (office === 4 && mask & 16) return 17
    if (office === 2) return forges[sites & 3]
    if (office === 3) return slips[(sites >> 2) & 3]
    if (office === 4) return sites & 16 ? 22 : 8
    if (office === 5) return sites & 32 ? 24 : 7
    return office === 6 ? 6 : regional
  }
  if (star.id !== regions[star.region].capital) {
    if (star.star === 5 || star.star === 6) return 12
    if (star.links.length === 1) return 11
    if (star.links.length >= 4) return 5
    if (star.security < 0.5) return sites & 64 ? 23 : 10
  }
  return regional === 2 ? forges[sites >> 6] : regional
}
