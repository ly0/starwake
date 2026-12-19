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

## 增补内容

- **手册**　把 Markdown 放在 `docs/`，并在 `site/catalog.mjs` 的所属分组加一行 `文件名去掉后缀|标题|简介`。文件名决定网址。更新段落时，检查指向该标题的链接。
- **图鉴**　把独立页面记入 `exhibits`。如引用历史图册，在 `archives` 写入入口和关联章节。用相对路径引用图片，让构建程序处理站点前缀。
- **实飞影像**　把原片放在对应版本的 [GitHub Releases](https://github.com/ly0/starwake/releases)。在 `site/films.json` 中登记来源、发布标签、文件名、大小、尺寸、时长、标题和 SHA-256。新版本的影片用各自的 `release` 字段指定标签，保留旧片的地址。把同名 JPG 封面放进 `site/posters/`。
- **版本记录**　维护仓库根目录的 [README](../README.md)。手册从 `package.json` 读取版本号。发布新素材时，检查工作流是否取到了对应路径。

`_site/` 是预览产物，`.build/library-assets/` 缓存已压缩的图片。两者都能从源文件重新生成。发布前检查暂存区和图片、视频、模型中的元数据，避免包含本机路径、驾驶员身份、登录凭据、存档或私人入口。

## 发布与核对

每次迭代完成后，运行对应测试，检查 `git diff --cached`，单独提交本次变更。维护者将 `main` 推送至 `upstream` 后，[Pages 工作流](https://github.com/ly0/starwake/actions/workflows/pages.yml) 会生成站点，检查引用并比对公开首页和构建结果。保持此前的提交历史，遇到分支分叉时先核对差异。

发布完成后，比较以下三处的提交号。最后一条命令会用新建的 Chrome 会话打开公开站点。

```sh
git rev-parse HEAD
git ls-remote upstream refs/heads/main
curl -fsSL "https://ly0.github.io/starwake/library.json?rev=$(git rev-parse HEAD)"
node site/browser.mjs
```

当 `library.json` 的 `revision` 与本机提交一致时，打开修改过的文章，试一下图片放大、目录跳转和相关录像。若线上仍显示旧版，先查看对应提交的部署记录，再用新标签页重新打开手册。
