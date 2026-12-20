# 个人设施图鉴

[长夜监听站](../web/fieldbook.html#5009/compare)　·　[拆开移动补给坞](../web/fieldbook.html#5005/parts)　·　[看九款牵滞界标](../web/fieldbook.html#5048/compare)

在总览里选中已部署的个人设施，按 **V**。溯流的长夜监听站有一大两小三面碟。顺着大碟后方的低温机舱看过去，能看到两面小碟分开架在横梁两端。拖动背景可以转到另一面，按 **V** 回到本舰。

![从太空看 5009 号长夜监听站的大碟和两面偏置小碟](equipment-203/ears.jpg)

## 在购买前看一遍

打开 **星港市场 → 星港物资**，搜索 `5007`。点 **查看模型**，再点右上角的 **设施图鉴**。图鉴开在新标签页，关闭后原来的商品和驾驶员都还在。图鉴不接收身份信息、订单和实时价格。

![游戏市场中的出云移动补给坞，右上角是设施图鉴入口](equipment-203/market.jpg)

点 **同类对照**。拖动任意一格，所有设备一起转。点击某一格的厂商名切换使用条件。图鉴把每件展品放大到适合格子的大小。实际容量、作用距离和牵滞范围请读参数栏。

![四种监听站并排，主反射面、护罩与侧向基线各有区别](equipment-203/compare.jpg)

## 拆开一座补给坞

[查看淞原 01 的换装机构](../web/fieldbook.html#5005/parts)。两侧是换装臂，正前方是进给台。拖动下方滑块改变拆分距离。点标注或直接点部件，再选 **单独显示**。镜头会对准这一件，滚轮可继续放大，双击复位。

![补给坞沿维护方向展开，六条引线指向机房、背甲、换装臂、轨道与材料卷仓](equipment-203/split.jpg)

同系列的[三相 02](../web/fieldbook.html#5006)用跨舱吊架，[出云 03](../web/fieldbook.html#5007)用弧面侧甲。淞原和出云的存储容量为 4,000 m³，三相为 3,000 m³。三款都只允许本人在 2,500 米内整备。

小屏幕点左上角的 **目录**。可以按编号、名称、厂商或部件搜索。键盘按 **/** 定位搜索框，按回车选择第一项。焦点在模型上时，方向键旋转，**+** 和 **−** 缩放，**0** 复位。

## 先看轮廓，再看作用范围

[折跃转接台](../web/fieldbook.html#5020)有两根伸向同一侧的导轨，开口间是悬浮谐振器。舰船前移的方向由启动时的航行状态决定。启动操作请按游戏内的提示执行。

![折跃转接台的开口和两根导轨](equipment-203/lift.jpg)

[白芒的残骸收集架](../web/fieldbook.html#5056/parts)有四根向内折的牵引臂，绞盘外有两道感应笼。打开[回转拾取头](../web/fieldbook.html#5056/parts/orbit/0/2/1/82)可以单独检查它。该型号作用距离 200 千米，牵引速度 2,000 米每秒。

![收集架的下端留出回收开口，上端有两层感应笼](equipment-203/tractor.jpg)

[九款牵滞界标](../web/fieldbook.html#5048/compare)只允许在无管制区域投放。选择编号 5047 和 5048，作用范围分别为 17.5 和 40 千米。看远处的目标时可以凭支臂辨认型号，判断能否跃迁仍要看实际范围。[星门前的实测](interception-231.md)展示了截停、牵引和驶出场界。

![牵滞界标的九种外观和对应的使用条件](equipment-203/bars.jpg)

## 哪些设施不能在太空部署

[存证柜](../web/fieldbook.html#5027)中的 5024、5025、5027 仅限站内组装。[执勤记录站](../web/fieldbook.html#5029/compare)四个型号均已退役，可以收藏、交易。[边卫栖舱](../web/fieldbook.html#5034)有自己的选址和技能要求。

## 资料与检查方法

造型研究参考 CCP 对[移动设施](https://www.eveonline.com/news/view/better-living-through-mobile-structures)与[折跃设备和扫描干扰](https://www.eveonline.com/news/view/rubicon-1.1-mobile-structures)的介绍，以及 EVE University 的[移动建筑](https://wiki.eveuniversity.org/Mobile_structures)和[容器](https://wiki.eveuniversity.org/Containers)分类。图中的模型均由星潮的 Blender 脚本生成，参数来自星潮的商品目录。

本次把 19 份共用模型扩展成 63 款，共 433 个可拆部件。近景、市场和图鉴读取同一套网格。远景合并静止部件，保留外轮廓。所有近景合计 1,311,072 个三角面，远景合计 408,947 个。三向正交投影下，同一设施的远近景剪影交并比平均为 92.36%。计数和投影用于检查模型替换及细节丢失，不代表帧率。

在项目根目录运行 `npm run test:fieldbook` 可检查目录、模型、投影、交互和市场入口。测试还会在隔离服选择六种已放置的设备，检查按 V 后加载的型号。部分测试设备借用同一位置作画面对照，不能据此推断投放许可。部署、回收和操作规则另由 `npm run test:estates` 覆盖相关用例。

使用 Blender 重建模型时可指定源文件输出目录。以下命令在项目根目录执行，生成的预览与部件包写入游戏资源目录。

```sh
SW_BLENDER_SOURCES="$PWD/output/个人设施源模型" blender --background --factory-startup --disable-autoexec -t 4 --python-exit-code 1 -P tools/ship/harbor_yard.py -- web/art/mill 5000 5062
node tools/ship/fieldbook.mjs
```
