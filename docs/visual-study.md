# 《星潮》画面与操作调研

## 门体、行星和空间站的画面尺度

[CCP 的三维星表说明](https://developers.eveonline.com/docs/guides/map-data/)给出了星系和星系内物体坐标的使用方法。用[公开静态数据](https://developers.eveonline.com/docs/services/static-data/)分别归类每个门端的去向，可以看到同星座的门端常靠近行星，跨星座、跨星域的门端更多在深空。[33 组测距对照](distances.html#gate-internal-to-planet-km)使用统计量。星潮的航线、港口和天体位置由自己的星表编译器产生。

[从墨玉要塞 III 看北极坞门](feeder-after.jpg)，镜头中的行星直径约 37.55°。[回到生态园看外景](feeder-origin.jpg)，背景换成 IV 号行星。在同一坐标系里，直径数公里的门体到港区相隔约 12 亿公里。正常视场的站外画面不再绘制远方的实体门。导航目标用名称、方向和实际距离表示。

## 从实际画面得到的判断

| 查看的画面 | 画面里能看到的线索 | 星潮中的实现 |
| --- | --- | --- |
| [Steam 港区实机图](https://cdn.akamai.steamstatic.com/steam/apps/8500/ss_e0001aaff5799016d5e339589cd63e0921b3bf3f.1920x1080.jpg)和[航行实机图](https://cdn.cloudflare.steamstatic.com/steam/apps/8500/ss_0276b26a56c611eefd4de0f4ae1e4afddf6f0a4c.jpg) | 大块逆光剪影在中央留有航向空间，操控信息集中在四周 | 竖向入口、右侧目标与总览、底部仪表和模块、左下本地频道。舰船位于光轴下方，远处目标的标记由空间位置投影 |
| [空间站近景](https://images.ctfassets.net/1gqwxa4vbed9/6CuLAtqZujP9vXcYKfMB4W/f01ee84a0e912bd1d2216539cc192262/Gallente_screenshot.png)和[舰队集结图](https://cdn.mos.cms.futurecdn.net/c6SZq8ExCnzzbAv5zGvgB9.png) | 构件伸出画面，层间有遮蔽，密集小灯和飞行编队为巨构提供比例参照 | 岚港塔群、环状泊位和支架，立面窗格，自遮蔽和交通尾迹。进入港口时使用同一个空间站模型，改变观察距离 |
| [玩家舰队图](https://global.discourse-cdn.com/eveonline/original/3X/c/1/c13ae0fd9ced6032ac9125561fdd5b5283ce1267.jpeg) | 大行星的边缘高光和近处暗部形成深度，远处小船保留轮廓 | 从相机逆投影得到像素视线，求行星和卫星表面的交点，叠加大气边缘、明暗交界线、星环和高光扩散 |

这些是对构图和可见细节的判断。单张截图不能给出原作模型面数、真实碰撞体、着色器源码、物理频率或服务器分区方式。链接图片只用于观察。游戏中没有包含这些图片、原作模型或图标。

## 可查证的机制与本项目的选择

- [CCP 的 V5++ 材质日志](https://www.eveonline.com/news/view/the-many-additions-of-v5plusplus)介绍了基础色、粗糙度与材料区分。《星潮》用 Blender 求值倒角和局部遮蔽，用 Three.js 为主舰组合顶点涂色、粗糙度、凹凸与自发光。巡光者有 69,654 个三角形，独立渲染使用 5 次绘制调用。见[建模源文件](../tools/ship/Courier.blend)和[重建步骤](../tools/ship/README.md)。
- [CCP 的 Photon 窗口说明](https://support.eveonline.com/hc/en-us/articles/7264100568220-User-Interface-Tips-and-Tricks)介绍了紧凑模式和双击窗口标题折叠。[玩家总览操作手册](https://wiki.eveuniversity.org/Overview)和[键位表](https://wiki.eveuniversity.org/Keyboard_controls)说明了 Ctrl 点选、双击接近和按键配合点选。《星潮》保留这些操作路径，并给总览和频道窗口增加独立布局保存。Shift 双击标题恢复默认布局。键位和各动作的具体规则见[舰长手册](gameplay.md)。
- [CCP 的星系内曲速说明](https://support.eveonline.com/hc/en-us/articles/115004925685-System-Travel-Warping)说明航向与速度对启动曲速的影响。《星潮》使用独立规则，距离至少 150 km，先[定向加速](propulsion.md)，启动消耗 35 能量，飞行 3.4 秒，终点距目标 2 km。服务端沿三维轨迹推进，客户端按阶段调整视野、镜头和尾焰。星门跳跃负责更换星系。
- [CCP 的服务器开发日志](https://www.eveonline.com/news/view/paint-your-ship-red-and-make-it-faster)明确把 1 Hz 限定在物理仿真，其他交互有单独处理路径。《星潮》的世界进程每秒推进 5 步，客户端仅平滑两次状态之间的移动。NPC 决策、伤害、死亡、悬赏和滑跃位置由 Go 服务端计算。在线密度影响常规快照频率，详见[同步协议](protocol.md)和[压测记录](tcp.md)。

## 在本机复查

以下保留早期版本的开发对比。用同一条航线看[起飞视角](cockpit.webp)、[舰身细节](close.webp)、[目标观察](observe.webp)、[滑跃](tunnel.webp)和[近港视角](city.webp)。[实机演示](https://ly0.github.io/starwake/films/flight/)保留了视角的连续变化。首版画面在[旧驾驶舱](cockpit-v1.webp)。

当前版本请看[从港口出发，再折航到门](https://ly0.github.io/starwake/films/orbits/)。主星的光年距离、行星轨道的 AU、进入门区后的公里数见[实测表](scale.md)。

港区运输编队用于表现尺度，不能作为战斗或交易目标。总览列出的巡防官、掠袭者和商旅才是服务端实体。本地航区内可在三维空间中升降，距离按可交互的信标计算，巨构的视觉中心可以高于或偏离信标。客户端没有按舰壳网格计算碰撞。游戏有 4,096 个相连星系，同一套基础几何按星系改变行星位置、天气纹理朝向、色调和星环。

## 初版航线存档

早期版本中，同一艘船在曙光[采矿](mining.webp)后即可[滑跃到门前](stargate.webp)，再到[带环的边境星系](other.webp)。这组旧图保留了原有镜头尺度。现版已分离星港和门区，近场滑跃无法跨越这段距离。
