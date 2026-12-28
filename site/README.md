# 维护与发布在线手册

[在线手册](https://ly0.github.io/starwake/)可以直接阅读。想玩游戏，请先看[第一次进入星潮](welcome.md)。下面的步骤供维护者在项目根目录使用。

## 预览改动

用 Node.js 24 安装手册依赖，生成网页，检查链接，再启动仅本机可访问的预览。

```sh
npm ci --prefix site
npm run build --prefix site
npm test --prefix site
node site/serve.mjs 4191
```

在 Chrome 打开 `http://127.0.0.1:4191/starwake/`。保留这个终端，在另一个终端运行以下命令。第一条命令安装项目测试依赖，第二条命令检查站内搜索、首战入口、本机启动提示和录像回放。测试会拦截进游戏的跳转，不需要启动试玩服。

```sh
npm ci
node site/browser.mjs http://127.0.0.1:4191/starwake/
```

影片来自 GitHub Releases，回放测试需要联网。预览结束后，在启动预览的终端按 Ctrl+C。

《穿越行星工业带》下方的六个地貌按钮和二十段镜头由 `site/render.mjs` 的 `industrialFlight` 生成。点镜头后，地址末尾的 `#t=` 记录起始秒数。检查深链接时，先暂停，再跳到其他地貌，确认当前片段和本机试飞入口同时切换。打开网页不会访问本机演习服务。

## 恢复历史录像

玩游戏和阅读在线手册都无需预先下载影片。需要在本地打开旧版图鉴时，用 Node.js 在项目根目录按文件名恢复录像。以[救援 · 辅助旗舰 FA-32](https://ly0.github.io/starwake/films/FA-32-stroke/)为例，先下载原片，再核对文件。

```sh
node site/recordings.mjs --restore FA-32-stroke.mp4
node site/recordings.mjs --check FA-32-stroke.mp4
```

命令同时接受发布文件名和清单中登记的项目路径。省略文件名会处理全部录像。可在 `site/films.json` 的 `clips` 中核对各段的字节数。准备完整便携包时可运行 `node site/recordings.mjs --restore`，已有正确文件会跳过。文件内容有变化时，命令会报告冲突并保留原件。

## 检查展厅资源

仓库里的实机原图继续保留。构建网页时，正文的 JPEG 配图会生成有损 AVIF 副本，色度采样为 4∶4∶4，编码耗时档位为 3。0.494.0 及以前按版本号分目录的图集用质量 55，其余正文配图用质量 58。图片在 2160 × 1920 像素以内保留原尺寸，超出的按原比例缩小。`npm test --prefix site` 会逐张核对尺寸，并检查整个站点是否小于 980 MB。

正文配图范围覆盖 `docs/` 第一层的单张插图，以及和手册同名、带版本号的纯图片目录，例如 `docs/rangeport-333/`。有同名独立展台、脚本、数据或子目录的图集仍用原文件名。独立展台直接引用的单张图和章节封面也保持原有格式。用 Chrome 打开旧的单张图片书签时，站点的 404 页面会检查同目录有没有对应的 AVIF 图片，找到后转过去。这个跳转要求浏览器运行脚本，其他网站直接嵌入的旧图片地址需更新。

早期独立展台和相册把图片嵌在 HTML 内。构建时会按原始图片内容去重。187 张 JPEG 幻灯片按原尺寸生成 AVIF，编码质量 65，编码耗时档位 3，色度采样 4∶4∶4。构建只读取原始 JPEG。离线 HTML 保留内嵌原图，PNG 和 WebP 仍按原字节发布。展台内嵌的 PNG 和 WebP 如果与手册或图鉴中已经发布的图片逐字节相同，就直接引用已有文件。构建时会在 `frames/shared.json` 记录旧地址，测试会逐项核对目标文件的格式和内容摘要。旧版网页里的单张幻灯片和展台图片书签可通过站点的 404 页面跳转，要求浏览器运行脚本。

第 156 版的两座展台共有 31 份网格。构建时解开离线 `mesh/*.js` 里的数据，其中一份与另一座展台的模型完全相同，直接复用 `blocks/` 中的压缩包。其余 30 份沿用图鉴的 `.swd` 无损格式，按需加载。两个版本的设备可能有相同的编号，发布前逐份解码并核对原始字节。离线展台仍使用随附的脚本。

六个历史展台在离线 HTML 中保存了模型、贴图、脚本和回放数据。在线版按需从同一站点的 `blocks/` 目录读取这些资源。压缩包用解压后内容的 SHA-256 命名，后缀为 `.swz`。内容相同的两份数据共用较小的 gzip 文件。原始 HTML 保持不变。

`npm test --prefix site` 会按原顺序把 102 处引用逐一解压，与原件比对，并检查是否有多余文件。修改历史展台的资源或读取代码时，同步检查 `site/assets.mjs` 的 `embedded` 清单。本地预览启动后，从项目根目录运行 `node site/exhibits.mjs http://127.0.0.1:4191/starwake/`。Chrome 会打开舰体观测室、归鸟、战场回收、港区值守和两个星港展台，切换舰体或观察角度，确认三维画面能继续绘制。

完整构建会扫描生成的文章、图鉴、脚本和数据，在 `web/art/mill/`、`web/media/plan/` 和 `web/media/sections/` 中只发布手册引用的图片。设施图鉴按编号拼接肖像地址，构建时还会逐项读取 `web/fieldbook.json`。如果新展台也要拼接这些目录的图片地址，请在 `site/assets.mjs` 的 `galleryImages` 里补上对应清单，重新完整构建并运行检查。测试会核对发布清单和每张图片的原始字节。

远港巡检取编号 5332 至 5345 的 14 份建筑网格。舰型辨识取编号 22 至 163 的 142 份舰船网格。设施图鉴从 `web/fieldbook.json` 取 121 份网格，包括 63 件个人设施、8 种军团设施、42 座轨月控制塔和 8 种行星指挥中心。这三个展台共享浏览器端的金属着色脚本与 Three.js，页面同时附带许可文件。工作流先排除游戏二进制文件，再逐项取回展台用到的资源。

构建程序按坐标轴分开记录 16 位位置的相邻差值，法线和材质按字节分列，保留 16 位与 32 位索引各自的范围及对齐字节。网页端的 `.swh` 和 `.swd` 使用 gzip，解压后分别以 `SWF2` 和 `SWD2` 标识编码。浏览器也能读取之前缓存的两个旧格式。每份资料在写入站点前都要经过压缩、解压、还原，再逐字节与游戏原件对照。

运行 `npm run test:mesharchive` 检查格式、旧版兼容、索引回绕和所有网格。先安装主项目与站点依赖并构建站点，再在仓库根目录运行 `npm run test:archiveframes`。Chrome 会分别从游戏目录和 `_site` 打开展台，使用相同机位与减少动态效果设置对照模型画布。舰型辨识使用固定底色以排除下层文字和渐变。

若增加展厅内容，同时更新 `site/assets.mjs` 和 `.github/workflows/pages.yml` 的取件范围。以下命令可从仓库根目录检查 Git 实际选中的模型。0.253.0 应列出合计 277 份网格。

```sh
rules=$(mktemp)
sed -n 's/^            \([!\/].*\)$/\1/p' .github/workflows/pages.yml > "$rules"
git ls-files '*.bin' | git sparse-checkout check-rules --no-cone --rules-file "$rules"
rm "$rules"
```

## 增补内容

- **手册**　把 Markdown 放在 `docs/`，并在 `site/catalog.mjs` 的所属分组加一行 `文件名去掉后缀|标题|简介`。文件名决定网址。更新段落时，检查指向该标题的链接。
- **图鉴**　把独立页面记入 `exhibits`。如引用历史图册，在 `archives` 写入入口和关联章节。用相对路径引用图片，让构建程序处理站点前缀。
- **实飞影像**　把原片放在对应版本的 [GitHub Releases](https://github.com/ly0/starwake/releases)。在 `site/films.json` 中登记来源、发布标签、文件名、大小、尺寸、时长、标题和 SHA-256。新版本的影片用各自的 `release` 字段指定标签，保留旧片的地址。把同名 JPG 封面放进 `site/posters/`。文章中链接到在线播放器，方便从仓库直接观看。便携包会把已随包分发的影片链接转回本地路径。
- **版本记录**　维护仓库根目录的 [README](../README.md)。手册从 `package.json` 读取版本号。发布新素材时，检查工作流是否取到了对应路径。

`_site/` 是预览产物，`.build/library-assets/` 缓存已压缩的图片。两者都能从源文件重新生成。发布前检查暂存区和图片、视频、模型中的元数据，避免包含本机路径、驾驶员身份、登录凭据、存档或私人入口。

## 发布与核对

每次迭代完成后，运行对应测试，检查 `git diff --cached`，单独提交本次变更。维护者将 `main` 推送至 `upstream` 后，[Pages 工作流](https://github.com/ly0/starwake/actions/workflows/pages.yml) 会生成站点，检查引用并比对公开首页和构建结果。保持此前的提交历史，遇到分支分叉时先核对差异。

手册构建和上传共用 40 分钟。若构建超时，可在对应提交的工作流里重试失败的任务。每次重新构建都会给站点包加上本次尝试的序号。若仅部署失败，重试部署会沿用上一次构建成功的站点包，无需重新转换图片。

发布完成后，比较以下三处的提交号。最后一条命令会用新建的 Chrome 会话打开公开站点。

```sh
git rev-parse HEAD
git ls-remote upstream refs/heads/main
curl -fsSL "https://ly0.github.io/starwake/library.json?rev=$(git rev-parse HEAD)"
node site/browser.mjs
```

当 `library.json` 的 `revision` 与本机提交一致时，打开修改过的文章，试一下图片放大、目录跳转和相关录像。若线上仍显示旧版，先查看对应提交的部署记录，再用新标签页重新打开手册。
