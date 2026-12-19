# 在太空里看舰船与城塞

[本机试玩服](http://127.0.0.1:8791/?v=151)　·　[图解](https://ly0.github.io/starwake/output/Starwake-151.html#exterior-1)　·　[离线三维对照](https://ly0.github.io/starwake/output/Starwake-151-3D.html)

## 从泊位看起

在「白鹿天垒」里观察 TT-11「永昼王座」。左键拖动，让舷侧转向灯光。每边的五座凹入式船坞都沿着舷墙排列，转到舰艉能看到九个喷口。随着视角转动，甲板、脊线和翼面的遮挡关系也会变化。

[机库实拍](../output/Starwake-151/Chrome-8791/hangar.jpg)　·　[带驾驶舱的机库画面](../output/Starwake-151/Chrome-8791/in-port.jpg)

离港后，身旁的曲面只占外环的一部分。点系留标记或总览中的城塞名，按 **V** 移动镜头。按住鼠标左键转动，用滚轮调整距离。**Control + F9** 可暂时收起画面上的操作界面。无需锁定或接近城塞。锁定会中断系留保护。

[出港实拍](../output/Starwake-151/Chrome-8791/launch.jpg)　·　[外环近景](../output/Starwake-151/Chrome-8791/outside.jpg)　·　[城塞全景](../output/Starwake-151/Chrome-8791/citadel.jpg)

以上图片使用独立演练角色和服务器，Chrome 从 8791 读取并核验了实拍中用到的 709 个公开静态文件。实拍画布为 3100 × 1916。不同角色的余额、装备、所在泊位和天空光照可能不同。离线三维对照页另用固定照明，按 **G** 切换灰模，按 **L** 切换光源方向，拖动金色分界线可在同一角度比较轮廓。

## 看见旧模型时

1. 保持原来的 Chrome 用户和端口。8787 与 8791 使用各自的角色存档。旧标签页即使已自动重连，也可能继续使用内存里的客户端。首次升级按 **⌘⇧R** 强制刷新，无需删除站点数据。
2. 打开齿轮 → **界面与声音**，看顶部的[版本和画质栏](../output/Starwake-151/Chrome-8791/ship-status.jpg)。本批外观自 0.151.0 起启用。新页面在重连、打开设置和长时间离开后返回标签页时检查版本差异。发现变化时齿轮亮起，等到方便时再确认刷新。太空中的航行不会因为刷新页面暂停。
3. 镜头靠近本舰时会显示「本舰 · 精细模型」。选中城塞按 **V**，再打开设置，可见[「城塞 · 精细模型」](../output/Starwake-151/Chrome-8791/citadel-status.jpg)。远处物体会使用简化几何体。加载失败时会在首次请求之后再试两次。持续失败时画质栏会标出临时外形。
4. 轮廓正确但边缘有锯齿时，可关闭 **节能模式** 并试用 **超采样**。这两个选项互斥。默认三维分辨率最高为两倍逻辑尺寸、约 885 万像素。超采样最高为三倍、约 1258 万像素，最长边限制为 8192 像素。较大的画布改用边缘抗锯齿。投影跟随镜头关注的主体，节能模式会关掉这层额外的阴影。

## 模型、船型和尺寸

| 对象 | 舰船或物品编号 | 渲染文件 | 几何 |
| --- | --- | --- | --- |
| 永昼王座 | 舰型 192 | `web/media/hulls/206.bin` | 全长 13,680 米，近景 260,726 个三角形 |
| 永昼王座远景 | 舰型 192 | `web/media/hulls/206-far.bin` | 16,194 个三角形 |
| 循光天垒级城塞 | 物品 5334 | `web/art/mill/5334.bin` | 半径 150 千米，175,520 个三角形 |

舰型编号与渲染编号由 `web/shipkeys.js` 映射。200 款可驾驶舰船和 14 种常规交通船使用 214 套近景几何，另有 213 套远景几何。家族内沿用共同的设计语言和程序化部件。9 款城塞共保留 41 个泊位开口，灯带和勤务艇按实际开口放置。勤务艇是场景装饰，不占总览目标或模拟服务器的战斗席位。

## 在隔离目录重新建模

在项目根目录使用 Blender 5.2.2 LTS。下例生成永昼王座的近景、远景和一座城塞。工程和导出物都写到新目录，保留当前试玩文件。

```sh
scratch=$(mktemp -d)
blender=/Applications/Blender.app/Contents/MacOS/Blender
mkdir "$scratch/mill"
"$blender" -b -t 3 --factory-startup --disable-autoexec --python-exit-code 1 \
  -P tools/ship/pioneer/yard.py -- --ids 192 --out "$scratch/hulls" --blend "$scratch/scenes"
SW_BLENDER_SOURCES="$scratch/scenes" \
  "$blender" -b -t 3 --factory-startup --disable-autoexec --python-exit-code 1 \
  -P tools/ship/harbor_yard.py -- "$scratch/mill" 5334 5334
cmp "$scratch/hulls/206.bin" web/media/hulls/206.bin
cmp "$scratch/hulls/206-far.bin" web/media/hulls/206-far.bin
cmp "$scratch/mill/5334.bin" web/art/mill/5334.bin
npm run test:exteriors
```

本机交付目录含 [TT-11.blend](../tools/ship/hangar/TT-11.blend) 与 [Citadel-5334.blend](../tools/yard/Anchorage.blend) 等工程。前八种舰型另见 `tools/ship/Courier.blend` 和 `tools/ship/hangar`。程序化造型入口保留在 `tools/ship` 和 `tools/ship/pioneer`。修改尺寸后需要重新核对装配锚点、碰撞外壳、机库净空和离港路径。

