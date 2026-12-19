# 空间站与星门工坊

直接打开 [Anchorage.blend](Anchorage.blend)。本次使用 Blender 5.2.2。一个场景里只有一处真实星表地址，单位为米。右上角选择世界场景。01 至 25 是常规星港，01 场景为曙光 III 岚港。26 至 28 是三种星门。

## 复核外景机位

第 1 帧为游戏 1920 × 1080 默认外景，第 72 帧切到同一机位的 8 倍近摄。在时间线上切换相机。通过叠加显示按钮查看空物体。以接驳标或门心为原点，标有 8× 的点代表准星所对的最近不透明表面。该点在画面宽度的 50%、高度的 46%。如果要在 Blender 里复核读数，量摄像机至该点、该点至世界原点两段。两者分别记录在场景属性 to surface 和 hit to origin 中。

每个场景的 beacon range 记录到本星系最近异类设施的距离，way 是星系内编号。按两端分别求最近邻会得到不同配对。游戏里按空格则保留原配对。摄影棚中的暖色主光方向来自当地主星，检查用的蓝色补光和轮廓光独立设置。背景、过门投影和活动船只由客户端渲染。

## 查找港口

普通站以本地正 Z 轴为港口朝外方向。先在 `dockmouth.js` 组合甲板和导引设施，再绕 X 轴设置港口仰俯角，最后在星表位置施加方位角。医研院的研究楼与街区在 `clinicdistrict.js`，通用楼体、招牌和材质在 `civicworks.js`，医疗港在 `whitehart.js`。建筑绘图以高度为第三维，调用 `faceQuay` 将整片城区连同法线、灯光和货台转入港口坐标系，再装上医疗港。

如改动港口朝向，先更新 `haven.py`，再生成站体、凸包、碰撞体、航道、投影和摄影棚。用 `go test ./internal/sim -run '^Test(StationBaySweeps|BerthSidePort)$'` 检查墙面、接驳和航线。

## 资产流向

源码中的三维结构从 `web/architecture.js` 进入。按照 `web/proportions.js` 恢复不同设施的米制尺寸。控制几何由各港型、门架和 `inductors.js` 给出，`reliefs.js` 选择 336 块可开槽的面板，保留外角，加入斜百叶、框体和嵌入式窗墙。每个面保留独立的顶点，便于在硬边处断开法线和分配各自的颜色、UV 与环境遮挡。请在副本上手工编辑。此工程是由客户端几何和离线采样生成的可编辑输出，游戏启动时不会自动导入对工程的改动。

- `build.mjs` 在独立的 Blender 后台进程运行 `shade.py`。两种半径的天光遮蔽分别以 96 次采样计算。覆盖长度按米给定，烘焙时网格和射程统一除以 10。输出 28 个 SWM2 文件。每个文件有 20 字节的头部和每四角面 11 字节的数据，包含八个天光样本、四条折边的类型和两项对数尺寸。
- `windows.mjs` 生成 512 米窗带。红绿通道为暖冷发光，蓝为玻璃覆盖，透明度通道为底漆。每层楼约四米高。
- `plating.mjs` 生成 256 米检修墙。basalt 的通道依次为切线法线 X、Y、金属暴露度、明暗。service 保存橙漆、白漆、检修灯和近处阴影。
- `precincts.mjs` 生成 8,192 米的工业区。每个像素覆盖 8 米，四个通道依次保存反射率、暖色街灯、冷色工位和相对高度。四张贴图都是线性数据，独立通道打包。UV 展开由 `web/rolledplate.js` 完成。
- `studio.mjs` 和 `studio.py` 把同一组位置、楼层坐标、材料、近远遮挡、摄影机和读数输出为 28 个场景。模型、位姿、视角和测量点都从当前星表重算。工程已打包四张纹理，纹理源位置使用相对路径。

## 从项目根目录运行

```sh
npm run test:foundry
npm run test:studio
```

第一项不调用 Blender。第二项以独立进程重开已有工程，逐个场景检查所有金属和导光条顶点、金属 UV、曲面逐角法线、镜头和准星位置。要输出六个代表场景的检查图，可以设置 `YARD_PROOFS` 为目录路径。可用 `BLENDER` 指向其他 Blender 可执行文件。

常规站由 `web/dockmouth.js` 组合。白鹿庭的两座医疗设施、岚港、岩壁精炼所分别在 `whitehart.js`、`skyport.js`、`quarry.js`。其余站体在对正机位后叠加工事和设施，见 `armouredports.js` 和 `gardens.js`。`cladding.js` 为弧面计算切线场与接缝，`facades.js` 负责分段折板。两者写出的角点同时进入碰撞和 Blender 工程。

`quays.js`、`landingbed.js` 和 `landingworks.js` 在局部坐标中以米铺设装卸桥、边墙和货运层。桥脚落点按实际三角面测量。接驳标、直径 6,400 米的进港净空和 8,200 米的纵深在不同站型间共用。导光批次里的站名由 `portname.js` 根据地址写入，只有运行时绘制。站务艇按服务端航线从实墙外起步，在作业位停留，再回到原泊位。

更改外形时同步检查进港净空、机位、碰撞和图鉴。以下命令会覆盖相应的生成文件。只重新生成工程可以指定新的 `YARD_FILE` 路径。全量命令会重新烘焙并更新运行资源。

```sh
YARD_FILE=/tmp/Starwake-yard.blend npm run art:studio
npm run art:yards
node tools/ship/colliders.mjs
node tools/ship/fairways.mjs
node tools/yard/terminal.mjs
npm run test:terminal
SW_PORT_WORKERS=full go test -count=1 -run TestPortWorkerLanes ./internal/sim
```

Cycles 采样的结果在不同 Blender 版本和平台上可能有细微差别。校验命令使用提交的采样结果，独立比对模型顶点、尺寸、数据长度、校验码和文件摘要。

