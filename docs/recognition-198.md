# 舰型辨识 · 轻型舰

[四艘护卫舰](../web/flightline.html#KF)　·　[战术驱逐舰剪影](../web/flightline.html#TS/top/0/1)　·　[尾随勘探舰](../web/flightline.html#PF/wake)　·　[查停靠许可](terminal-170.html)

离开白鹿庭医研院，先找带抛物面天线的舰船。接收碟在前上方、下方还有一根细长探杆，两片太阳翼分列船身左右的那艘是「拾光」。它只有 58 米长，和它同组的「瞳镜」有 93 米，两端各有一面接收碟。拉远镜头后，仍可以靠两面碟之间的距离认出后者。

![白鹿庭医研院外的拾光，装在桁架上的接收碟朝向右上方，太阳翼朝向镜头](recognition-198/signals.jpg)

## 在同一把尺子下看船

进入游戏，打开 **舰船整备 → 机库与采购**，选中「蓝鸫」，在模型旁点 **同级**。新标签页会把四艘护卫舰排在一起。停靠和飞行状态都留在原来的窗口里。直接打开上方的展台也可以看，无需驾驶员账户。

![四艘护卫舰共用同一视角和比例尺，各格标有船长、宽度和高度](recognition-198/bridge.jpg)

| 舰船 | 识别特征 | 建议视角 |
| --- | --- | --- |
| [灯蕊 · KF-11](../web/flightline.html#KF-11/side) | 弧形长艏下留出贯通的空隙，两片翼面从艉部下垂 | 侧视 |
| [西风 · KF-32](../web/flightline.html#KF-32/top) | 两根长梁一前一后，梁间能看见镂空的桁架 | 俯视 |
| [蓝鸫 · KF-53](../web/flightline.html#KF-53/bow) | 左右肩部不等高，前端并列两个光学窗口 | 舰艏 |
| [角尺 · KF-74](../web/flightline.html#KF-74/wake) | 竖直的两块稳定面向不同方向偏转，长艏向前探出 | 尾随 |

**同尺** 让同一画面里每米对应相同的像素数。船长以刚性模型的前后端为准，尾焰不计。关闭同尺后，每艘船独立填满画格，适合细看短舰的细节。拖动一艘船可同时转动所有船。环视一周时比例尺保持不动。

双击模型或点 **放大** 可单独查看。用左右方向键切换整组，单舰查看时改为切换组内的船。按 **1 至 5** 选视角，**S** 看剪影，**M** 切换同尺，**R** 复位。点 **复制链接** 会保留舰型、镜头、比例和剪影设置。网页只会在点击 **展厅** 时尝试打开本机的舰港展厅。

## 从远处认出驱逐舰

先看[这一组俯视图](../web/flightline.html#TS/top/0/1)。关掉涂装和灯光后，「六芒」的对置翼、「烟尾」的斜撑、「锯叶」的背脊和「变矩」的平行侧梁仍然容易区分。重新按 **S** 就能对照表面细节。

![六芒、烟尾、锯叶和变矩的正投影轮廓](recognition-198/shape.jpg)

[突击护卫舰](../web/flightline.html#AF) 的侧装甲保护推进部件，中央留给舰桥和设备。下面是「炎冠」在医疗港外的实机画面。

![白鹿径医疗港上方的突击护卫舰](recognition-198/armor.jpg)

## 这个版本改了什么

0.198.0 更新了 8 组护卫舰和 4 组驱逐舰。48 艘船分别有近景和远景模型，合计 104 个推进口。换船、市场图片、舰队目录、实尺投影和在轨飞行使用相同的船型编号。现有驾驶员保留原船、技能和装配。14 座军团建筑的曲面反光也有调整，64 个接驳廊保持原位。

在三张等船长的正投影上，分别取两艘船金属轮廓的交集面积除以并集面积，再求平均。同组共 72 对，近景模型的平均重叠率由 71.72% 降到 43.31%。这项测量能发现换色、缩放或平移后重复使用的外形，不能代替驾驶员对外观的评价。详见[建模和验证步骤](../tools/ship/README.md)。

## 造型参考

制作时对照了 CCP 的[护卫舰剖面资料](https://www.eveonline.com/news/view/frigates-of-eve-online-the-cross-sections-now-available)与[舰体改型过程](https://www.eveonline.com/news/view/the-dominix-work-in-progress-and-a-new-art-director)。观察同级船的主梁、机舱比例和轮廓空隙时，参考了 [Rifter](https://www.eveonline.com/eve-academy/ships/frigates/rifter)、[Punisher](https://www.eveonline.com/eve-academy/ships/frigates/punisher)、[Incursus](https://www.eveonline.com/eve-academy/ships/frigates/incursus)、[Merlin](https://www.eveonline.com/eve-academy/ships/frigates/merlin) 和 [Thrasher](https://www.eveonline.com/eve-academy/ships/destroyers/thrasher) 的公开图像。页面中的船体、贴图与实机画面均来自《星潮》。
