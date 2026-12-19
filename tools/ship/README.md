# 舰船模型

用 Blender 打开 [Courier.blend](Courier.blend) 可编辑舰体。场景内有 10 个网格对象、可调的倒角修改器、材质、三盏灯和一台相机。按 F12 可用 Cycles 查看模型。[预览图](Courier.png) 来自该文件的半尺寸渲染。游戏中的尾焰、涂层磨损、动态识别色和光晕由浏览器绘制。

## 重新生成

游戏运行时直接加载 `web/media/keel.bin`，不需要安装 Blender。开发时使用 Node.js、项目依赖与 Blender 5.2.2，从仓库根目录执行以下命令。

```sh
node tools/ship/export.mjs
```

脚本优先查找 macOS 默认安装路径，然后查找 PATH 中的 `blender`，也可通过环境变量 `BLENDER` 指定可执行文件。生成器从 `web/ship.js` 读取基础舰体，调用独立的 Blender 后台进程创建网格、求值倒角、烘焙近距离遮蔽并导出。不会读取或更新个人偏好。

**无参数运行会覆盖 Courier.blend 和 keel.bin。** 手工编辑前请将模型另存为副本。更改 `web/ship.js` 基础网格后应重新生成，以保持顶点顺序一致。

## 导出手工编辑的副本

在 Blender 中将副本保存为 `/tmp/edited.blend`，再从项目根目录执行。

```sh
node tools/ship/export.mjs --from=/tmp/edited.blend --out=/tmp/custom.bin
```

两个参数需同时给出。脚本在后台读取已保存的场景，重新烘焙遮蔽，成功后只替换指定的 `.bin`。它不保存输入场景，也不读取 Blender 中尚未保存的编辑。确认结果后，将输出复制到 `web/media/keel.bin` 并刷新游戏即可使用。

- 保留 `01  Pressure hull` 与 `02  Running lights` 的原名、几何形状、顶点顺序、位置和颜色。游戏从 JavaScript 提供这两组网格，校验不符会停止导出。
- 可编辑其他网格、移动或缩放组件、调整倒角，也可新增网格。名称以数字 `10` 和空格开头的网格导出为自发光面，其余为实体。相机和 Blender 灯光仅用于预览。
- 导出使用当前场景各网格在保存帧的世界坐标和视口修改器结果，包含隐藏网格。每轴坐标需在 ±5.748 Blender 单位内。使用默认 Principled BSDF 的纯色，发光强度大于零时发光面取发光色。贴图、复杂节点、动画和实例不会打包。

## 浏览器资源

`web/keel.js` 异步加载精细结构和灯光，加载失败时继续使用基础舰体。当前完整模型共 69,654 个三角形，独立渲染时占用 5 次绘制调用，含两组动态尾焰。压缩二进制网格为小端布局。

- 文件头由 `SWK1` 和 5 个无符号 32 位整数构成。整数依次记录基础舰体顶点数、实心部分顶点数和索引数、发光部分顶点数和索引数。
- 每个基础舰体顶点保存一字节遮蔽值，随后补齐到 4 字节边界。
- 物体和灯光各有一个顶点块与索引块。每个顶点使用 12 字节，依次为三个有符号 16 位坐标、三个有符号 8 位法线分量和三个 8 位 sRGB 分量。坐标除以 5,700，法线分量除以 127。每个索引占 4 字节。
## 机库

[机库目录](hangar/)里的原始场景支持 Blender 后台生成和手工修改。每艘舰船的实体、装甲、支架、推进、机械和灯光分组存放。相机按投影后的轮廓确定焦段和画幅，按 F12 渲染。运行时按目录中的米制长度缩放。

| 游戏对象 | 模型 |
| --- | --- |
| 雨燕 | [Petrel](hangar/Petrel.blend) |
| 凿岩鲸 | [Leviathan](hangar/Leviathan.blend) |
| 折镜 | [Parallax](hangar/Parallax.blend) |
| 望潮 | [Springtide](hangar/Springtide.blend) |
| 远岫 | [Cairn](hangar/Cairn.blend) |
| 琉璃塔 | [Reliquary](hangar/Reliquary.blend) |
| 焚星 | [Corona](hangar/Corona.blend) |
| 门阙 · 寂海守望者 | [Threshold](hangar/Threshold.blend) |
| 鹭巡 · 巡防护航舰 | [Osprey](hangar/Osprey.blend) |
| 泊潮 · 长途储运舰 | [Amphora](hangar/Amphora.blend) |
| 赤刃 · 掠袭快舰 | [Caracal](hangar/Caracal.blend) |
| 裂颌 · 重型猎手 | [Harrier](hangar/Harrier.blend) |
| 离弦 · 空鸣游弋体 | [Briar](hangar/Briar.blend) |
| 覆日 · 潜光护卫 | [Monolith](hangar/Monolith.blend) |
| 琥珀灯 · 相移修复体 | [Vesper](hangar/Vesper.blend) |
| 礁鲸 · IM-24 采掘驳 | [Dredger](hangar/Dredger.blend) |
| 雁灯 · LN-07 领航艇 | [Lantern](hangar/Lantern.blend) |
| 鲸灯 · TT-41 潮汐观测船 | [Whalelight](hangar/Whalelight.blend) |

舰队生成脚本会覆盖所选舰种的场景和游戏资源，运行前请另存手工修改。无参数时生成 1 至 21 号全部模型，1 至 7 号舰艏的光学装置、货运舱门和分选设备由 `facade.py` 生成。9 至 18 号的参数与几何在 `flotilla.py`。19 至 21 号的哨卫艇、巡缉舰和执法舰由 `harbourwatch.py` 建模。可选的 `--scene` 和 `--out` 仅导出单个已另存的精细网格，不更新场景。舰尾引擎的位置和半径由 `web/media/hulls/manifest.json` 定义。

```sh
./tools/ship/build-fleet.sh --ids 1,6,8
./tools/ship/build-fleet.sh --ids 16
SW_ONLY_MODEL=ship16 STARWAKE_URL=http://127.0.0.1:8787 node tools/ship/portraits.mjs --npc
SW_ONLY_MODEL=ship16 npm run art:plan
./tools/ship/build-fleet.sh --ids 1 --scene /tmp/Petrel.blend --out /tmp/Petrel.bin
STARWAKE_URL=http://127.0.0.1:8787 node tools/ship/portraits.mjs
STARWAKE_URL=http://127.0.0.1:8787 node tools/ship/portraits.mjs --npc
```

浏览器先加载远景网格，在本舰、检视窗口和近距观察时请求高精度模型。两档网格中的推进器坐标要一致。建模坐标为正 X 舰首，正 Y 上方，正 Z 右舷。导出保留硬边法线、部件颜色和遮蔽数据。

## 外景检验

用 `npm run test:shipfocus` 检查 22 种舰型的模型切换、涂装恢复和不同画幅的取景。近看取景器读取实体和灯光顶点的分段边界。模型载入后，`web/keelscale.js` 读取刚性网格首尾跨度，按统一系数缩放至局部 X 长度 10 单位，再按目录中的米数放入场景。移动尾焰和保护光晕不计入舰体边界。两档网格共享缓冲，切换时保留各自的舰身涂装和推进器状态。

## 近场材质与实尺投影

`web/media/hulls/plates.png` 是离线程序生成的线性四通道材质。RG 储存切线法线的横向分量，B 描述裸露金属，A 调整反射色强度。`web/steel.js` 在涂装和自遮蔽之间读取，贴图不可用时保留基础装甲。高精度喷口的叶片纹理使用真实灯面坐标和本舰的动力与涂装参数。尾迹与喷口分开渲染。

修改任意舰种的网格后，用下列命令重新生成舰体投影边界、舰队材质和雷达俯视图，再校验。雷达和同尺对照的视图都不把尾焰计入船长。

```sh
npm run art:steel
SW_ONLY_SHIPS=1 npm run art:plan
npm run test:loft
npm run test:shipfocus
```

`tools/ship/axes.mjs` 和 `tools/envelope.mjs` 通过同一套凸包计算生成舰船及设施的多角度投影范围。`tests/loftframe.mjs` 单独走完整原始顶点变换，核对各角度的米尺。使用 `SW_SLIPWAY=/tmp/starwake-film node tests/slipway.mjs` 会在独立服务器驾驶巡光者从岚港前往信风，输出音视频原始文件并覆盖 `docs/lengths.mp4`。

## 船坞设备

六种组件共用一座 Blender 展柜。双击 `tools/ship/hangar/DriveWorks.blend` 可浏览材质与部件。另开一个后台进程即可重新导出。该命令会重建展柜和网页模型，手工改版请先另存。

```sh
blender -b -t 5 --factory-startup --python-exit-code 1 -P tools/ship/actuators.py -- --audit 600 --samples 32 --posters
npm run test:components
```

- `--root` 可切换整套输出根目录。`--only 17 --study` 仅打包惯性调节鳍的网格，不改展柜。要生成所有静态图请去掉这两个参数。
- 每个部件保存一份 `inspection` 属性，记录轴、中心、父轴、抽出方向和运动幅度。以 Z 轴向上，长度采用展柜局部单位。浏览器只读取 `web/media/drive/{编号}.bin`。文件头是 SWD1、四字节小端元数据长度及补齐至四字节的 JSON。每个顶点占 12 字节，局部坐标为 1/8192 单位精度，法线为有符号 8 位，另含材质号、环境可见度和保留字段。每组采用 16 位局部三角形索引。数据区带 CRC32，材质和网格按需载入。
- `--audit 600` 在组装与抽出阶段取 600 个时刻，对涉及运动件的网格做 BVH 表面相交检查。静态压合面、采样间隔内的连续运动和装甲叠片分离未作连续碰撞证明。角度公式也写在 `web/partsweep.js`，同步修改后重跑测试。
- 32 条短射线烘焙每个顶点上的环境遮蔽。浏览器增加光源深度贴图、金属表面、遮挡后的辉光和局部高亮。12 张静态回退图由同一组实物网格用 Cycles 渲染。无需把 Blender 装在玩家设备上。


### 装配台与装备市场

`web/fitmedia.js` 中的 `cast` 把 124 个装备编号映射到 104 套三维模型。尺寸不同的同款改装件使用同一套模型。六套推进部件和六套谐振器沿用各自的展柜。其余 92 套由这两份脚本生成。

在项目根目录执行以下命令。脚本使用工厂设置启动独立 Blender 后台进程，不会写入正在编辑的场景。输出目录须事先存在，已有同名网格和图像会被覆盖。导出目录后跟一个或多个编号时只会生成指定部件。省略编号则生成对应脚本的全套模型。

```sh
node tools/chandlery.mjs --check
blender -b --factory-startup -t 5 --python-exit-code 2 -P tools/ship/module_yard.py -- web/media/modules 47
blender -b --factory-startup -t 5 --python-exit-code 2 -P tools/ship/part_editions.py -- web/media/modules 80 85 100
node tests/partcatalog.mjs
```

- `tools/ship/bench_module.py` 定义材质、灯光、分件、装配位和展开位。`module_yard.py` 提供 44 个基础组件，`part_editions.py` 根据部件族、型号与制造商生成 48 个衍生型号。
- 每个型号输出 `N.bin`、`N.webp` 与 `N-open.webp`。网格使用 SWD1 格式，市场先显示静态渲染，三维视图就绪后播放各零件的独立旋转与平移。低功耗模式可直接查看两种渲染。
- `tools/chandlery.mjs` 生成 `catalog.json` 里的装备数据。若调整型号，保持已有编号不变，再运行不带 `--check` 的生成命令。模型审计会核对文件、材质、网格索引、运动姿态、技能条件和报价。
- `npm run test:chandlery` 覆盖装配与市场。`node tests/partindustry.mjs --wait` 会等待两个批次制造完成，`node tests/partlp.mjs --wait` 跟完一次忠诚兑换和真实计时的学习过程。两者使用临时存档。

## 玩家建筑 5332 至 5345

[远港巡检](https://ly0.github.io/starwake/docs/berth-197.html#5334/orbit)能从任一作业口看回模型。这里的 3D 部件与飞行场景使用同一个 SWD1 文件、运动参数和表面着色器。天体和方向光由展厅单独布置。

| 源文件 | 内容 |
| --- | --- |
| [cityworks.py](cityworks.py) | 直线与弧线截面、异形装甲、作业口、标号与发射器 |
| [ramparts.py](ramparts.py) | 九座城塞的主体与楼群 |
| [ironworks.py](ironworks.py) | 三座工程坞和两座精炼厂 |
| [yard_motion.py](yard_motion.py) | 由导出后的三角形检查转台、居住带、吊车及粗磨轮 |
| [航线投影](../port-lanes.mjs) | 读取门口法向和宽度，计算服务端作业航线的支持平面 |

在仓库根目录运行以下命令会重建相应的美术文件、尺寸表与服务端航线。可把末尾两个型号改成相同数值，单独导出一款。设置环境变量 `SW_BLENDER_SOURCES` 可在指定目录另存可编辑的 Blender 文件。

```sh
blender --background --factory-startup -t 6 --python-exit-code 2 -P tools/ship/harbor_yard.py -- web/art/mill 5332 5345
node tools/port-lanes.mjs
node tools/yard/slips.mjs
node tools/yard/terminal.mjs
node tools/yard/ramparts.mjs
```

重建后用以下命令复核。三维碰撞检查在每组活动部件的行程内取 32 个位置。导轨和轴承允许机械接触，磨轮和居住带与静态外壳保持间隙。采样不代表连续时间证明。航道检查从接驳廊内部和发射头向外投射，并在多个相位重查运动部件。

```sh
blender --background --factory-startup --python-exit-code 2 -P tools/ship/yard_motion.py
node tests/apertures.mjs
npm run test:yardscale
npm run test:harbor-workers
npm run test:terminalbook
```

`docs/ramparts-197` 下的两组 WebP 记载 0.196 和 0.197 的同机位实景。互动展厅读取当前飞行模型，构建在线手册时压缩，按所选型号加载。

## 舰型辨识与建模

0.198.0 的 48 艘轻型舰来自 `pioneer/escorts.py` 和 `pioneer/destroyers.py`。每艘都有单独的船体截面、主梁、驾驶舱和推进口位置。`pioneer/hullsmith.py` 提供铆接桁架、曲面蒙皮、分段装甲和望远镜座等构件。Blender 文件在 [机库](hangar/) 内，以舰船型号命名。

0.199.0 的 44 艘中型舰使用 `pioneer/cruisers.py` 和 `pioneer/battleline.py` 的独立截面。`pioneer/medium.py` 和 `pioneer/heavy.py` 负责曲面装甲、机舱、导轨和动力部件。`web/torch.js` 根据推进口位置和所属船厂控制发光，模型本体仍然包含实物喷口。整备窗口通过 `web/turnfit.js` 求出整圈旋转时能容纳外缘的镜头距离。下列命令可把区间改为 `56-99` 单独重建本批中型舰，同步调整复制帧图的区间。

0.200.0 的 28 艘战列舰由 `pioneer/linewar.py` 逐艘指定甲板和主结构。`pioneer/capitol.py` 负责装甲带、采光夹层、光学底座和舷侧炮廊。只重建战列舰时，将下列命令中的两个建模区间都改成 `100-127`，同步将复制帧图的循环改成 `seq 100 127`。

0.202.0 的 22 艘运输舰、货舰和采矿船来自 `pioneer/merchant.py`。装卸舱口、货架、压力罐、输矿槽、吊臂和跳跃设备的外部导轨在 `pioneer/tonnage.py`。输矿槽固定在船体上，`tools/ship/collectors.mjs` 会在船体上重新寻找成对的工作面。可转向的采集头和采矿光束由 `web/collectors.js` 按当前目标绘制。只重建这批船时使用 `128-149` 和 `seq 128 149`。

用 `node tests/workingholds.mjs` 逐船核对双采集头的位置、服务端光束事件、本船采集量和专用矿物舱存量。接近矿体期间，同一区域的 NPC 也可能在采矿。自动测试必须单独核对本船收到的矿量。

使用干净的工作目录重建时，先确认手工编辑过的 Blender 文件已有副本。下列流程覆盖对应源文件、游戏网格、图鉴和目录，并重算炮座、矿机、货运、穿透投影与服务端包络。

```sh
work=$(mktemp -d)
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/ship/pioneer/yard.py -- --ids 8-149 --blend tools/ship/hangar --out "$work"
node tools/ship/pioneer/portraits.mjs 8-149 "$work"
python3 -B tools/ship/pioneer/shiplog.py "$work"
python3 -B tools/ship/pioneer/directory.py
node tools/ship/pioneer/flightline.mjs
node tools/yard/terminal.mjs
node tools/yard/terminal-plates.mjs --render "$work/plates"
for id in $(seq 8 149); do
  cp "$work/plates/v$id.webp" "$work/plates/v$id-nose.webp" docs/terminal-170/
done
npm run test:flightline
npm run test:exteriors
```

运行 `node tests/hulloutlines.mjs` 会在三个正交方向上以每船长 400 个采样间隔栅格化金属外壳，校正投影外框的平移，比较近景和远景的轮廓交并比。较高的同船近远景得分表示切换网格后更容易识别。跨船比较只用来提示过度重复，不能评价美感。Chrome 用例覆盖对照、比例、检索、单舰、自选两至四艘、视角链接、加载失败和重试。设置 `SW_FLIGHTLINE` 可复查部署后的同一展台。

运行 `node tests/exhaust.mjs` 复查舰型辨识中所有战斗舰和工业舰的推进口。测试分别从近、远景自发光网格提取两圈边缘，检验轴线、半径和轴向间隔。再把金属三角面裁到喷口后方，取它到轴线的最小距离。远景发光盘是半径为喷口半径 0.664 倍的正十二边形，检查的圆柱半径取 0.64 倍，略小于内切圆。该检查针对发光盘前的遮挡，不评价辉光亮度。

军团建筑在 `cityworks.py` 中启用 `dockplate.py` 的边缘处理。同一活动部件内，按实际导出的坐标匹配相反方向的边。小于 32 度的折角共用连续反光，较大的折角保留分界。灯带、门缝和独立运动的组件分别处理。按上节步骤重建建筑并校验接驳廊。
