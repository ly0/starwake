# 原创美术

内置 image_gen 工具生成原图，前端以 WebP 加载。三维舰船、其他场景物件、标识与界面图标在本项目中用代码绘制。

## 北极坞门的两次定址

[原址](feeder-before.jpg)和[现址](feeder-after.jpg)使用相同的门体和视场。原址离最近行星的球心约 25.81 AU，行星视直径只有约 0.41 角秒。现址到墨玉要塞 III 的球心只有 23,096 km，视直径约 37.55°。摄像机在站门间切换时以当前天体和门轴构图，换景时使用各位置的光照、反射与遮挡。

`npm run test:feeders` 会检查旧坐标、航迹和实飞。要重录[墨玉要塞至绯红城](https://ly0.github.io/starwake/films/feeder/)，将 `SW_FEEDER_FILM` 设为一个新的临时目录，运行 `node tests/feeder.mjs`。录制只采集测试页的画面和游戏音混音，另需 Chrome 与 FFmpeg。

## 跨过船坞的影界

[测量模式](sundial-edge.jpg)　·　[自然光](sundial-deck.jpg)　·　[星门半影](sundial-relay.jpg)　·　[连续实飞](https://ly0.github.io/starwake/films/sundial/)

25 种港口和 3 种门架使用同一套沿主星方向投影的深度图算法。深度取模型自身的米制坐标。视点转动时可复用同一张图，换结构或主星方向变化后重新投影。根据遮挡物到受光面的深度差与恒星视半径调整采样范围。金属面上的直射和高光受遮挡，作业灯、窗灯及行星反光各自保留。深度图的有限分辨率会抹平部分细杆件的阴影。

行星影界由空间站、天体和主星的三维位置确定。云雀渡口 IX 远洋船坞的轮廓上，相距最远的两点相隔约 52.04 km。摄像机也可以跨越影界，镜头与航标各有独立的观测坐标。对于 310 个邻近单一天体影缘的现址，先在双精度下求相对位置和掠射余量，再对模型表面逐点解算。把可见率曲线存成 257 个 16 位采样，按各处的有符号角距插值。很远的凌日、宽于 1,000 km 的半影、多重遮挡和环带吸收采用信标位置的共同读数。

`npm run test:sundial` 会核对全部现役设施和旧中心港，投影轮廓、检查四处实测标定面、试飞过门和进港。生成[新版录像](https://ly0.github.io/starwake/films/sundial/)可设置 `SW_SUNDIAL_FILM` 指向临时目录，再运行 `node tests/sundialrun.mjs`。录制需要本机 Chrome、FFmpeg 和约 2 GB 临时空间。

## 港区与门区的外景镜头

[原址](zenith-initial.jpg)和[现址](zenith-today.jpg)由游戏里的透视相机直接渲染。横屏 1920 × 1080 使用 51° 垂直视场，竖屏 393 × 852 使用 76°。在同一屏幕上切换前后两次星历，镜头保持相同的方向、视场和相对设施的机位。行星照明、背光、卫星掩蔽、星环和主星光使用飞行场景的光照计算。

外景以结构轮廓在四条视锥边界上的投影确定初始机位。星门的开口方向取自接收门的三维方位。碰到侧面朝向相机的门，镜头可以绕天体方向旋转。所有天体与门轴的一致性可用 `node tests/vistamath.mjs --all` 检查，覆盖五种屏幕尺寸、26,294 个现址与 2,154 个中心港原址和 623 个星门原址。

## 从环带两侧观察

[白沙桥门上空](annuli-meridian.jpg)的星环呈现受光面和背光面的差异。卡西尼号的[两面观测](https://science.nasa.gov/resource/rings-disappearing-act/)说明，换到背光面后，原本明亮的密环可能比疏环暗。[环上的波纹](https://science.nasa.gov/resource/rings-and-waves/)和[投向行星的阴影](https://science.nasa.gov/resource/me-and-my-shadow/)也能帮助辨认光源的方向。

游戏中的巨行星用独立设计的剖面和固定倾角。环带从 1.23 到 2.21 倍行星半径。32 种剖面各有 4,096 个径向采样点，记录垂直光学深度、冰粒比例、反光变化和基础遮光量。带宽、细缝、波纹和颜色由程序合成。远处的窄纹合并到低分辨率纹理，放大后可见细节。

- **舷窗测距**沿所点击的视线求环面交点，读取这一条线的透光率。准线落进空隙时会继续量后面的天体。剖面下的「距环带最近」按几何内外缘求最短距离，和准线的斜距可以不同。
- **日面可见**只扣除实体遮挡。对仍然可见的部分，按穿过环带的倾角与光学深度计算「星环透过」。日面完整时取 16,384 条等投影面积的采样光线，偏食时按可见弧段积分。直射光以同一颗星在 1 AU 处的无遮挡照度为 1，还需乘上这两个比例和距离平方的倒数。
- **画面**把单次散射和透射分开，加入近似的多次散射与行星补光。光源有大小，投向行星的环影带有半影。飞行时从实际船位采样，轨道图从公共航标采样。几何遮挡和星环过滤进入驾驶舱光照。行星漫反射的统计值仍按球面模型计算。
- **星图检索**使用星表响应中的 ETag 选择固定历元的天象目录。遇到缺失或未知的标识就从坐标重新生成。变更星表、环带或日面求交算法后，用 `node tools/dayatlas.mjs` 同步 `web/dayatlas.js`。目录仅为固定航标索引，飞行途中仍按实际视点计算。
- **验证**运行 `npm run test:annuli`。当前星表共 136 座港、70 座星门的日面受到不同程度的环影影响，其中 20 处只有看向部分日面的光线穿过星环。此计数包括很浅的衰减。测试用独立的点阵核对透光率，并从显卡读回 7 个实际视点的透明度。另用狮心渡口 IV 的两处对称视点比较密环和疏环的明暗。最后一段[过门实飞](https://ly0.github.io/starwake/films/annuli/)检查站、门各自所在的航区。

## 从星系内部看银河

星图外侧的[星群](depth-tilt.jpg)与驾驶舱内看到的[光带](hemisphere-reverse.jpg)取自同一份三维场。它根据 4,096 颗主星的位置和星域颜色构造，表现星群间的发光气体与尘埃。它是美术效果，不改变站门坐标、星光遮挡、航程或游戏中可开采的资源。

- 打开星图时，从图外朝星群平行采样。看舷窗、过门投影或天体观测时，从所在星系往各个方向采样。两种视角共用一份体纹理和噪声，局部近景继续使用高分辨率星云。投影到接收门时使用另一侧的星系。
- 弥散光带以主星为观察点，每个星系烘焙一张 768 × 384 的全天图，最近使用的四张留在缓存中。最远固定航点偏离主星 0.001628 光年，小于体素边长的 0.3%。主星、航标和天体的方向另从实际观察点计算。开启节能会跳过额外的星云体积积分。
- 「全天」使用哈默等面积投影。椭圆两边是同一条经线。切到图边的航道和行星会在另一侧接续。放大、拖动和转向时，图上每一点都能还原为三维视线。覆盖主星的行星会遮住星光，半透明的环带保留透光和阴影。环带仅用于光照与外观。
- [手机竖屏](hemisphere-vertical.jpg)把全天长轴沿屏幕高度排布，文字保持正立。显卡上下文中断时用天体轮廓和星点保留方向。高倍观察单颗恒星请在寻星镜里按 **/** 打开天体观测。

运行 `npm run test:heavens` 会检查等面积投影、弧线断点、星云积分、显卡里的天体边缘与环带、触屏操作，还会实飞烬海门到凝霜冰库的航段。

## 从舰上把两条视线放在一起

[看本地深空门和远方主星](beam-opposite.jpg)时，两条视线可以相隔近 180°。全景沿两条视线之间的大圆展开，主星和星门标记所在的中线按角度等距。中线以外，天体形状有圆柱投影的拉伸。画面横轴或竖轴是视角，不能用来量空间距离。

星点使用航行星表里的三维位置。当地恒星、行星和卫星保留原来的视直径、昼夜面和遮挡。相机从观测点逐像素发射球面射线。测量门址时，以到门心的距离为限，门后方的天体不会挡住星门。坐标由服务端星表和舰船位置决定。这个投影没有生成门体或其他可接近的目标。

## 星图里的星云

[俯看星群](depth-plane.jpg)，再[倾斜星图](depth-tilt.jpg)，高低两层星群会交错。4,096 颗主星各自为附近空间提供一些亮度和所属星域的颜色。浏览器在后台生成一张 232 × 184 × 50 的三维纹理，每个单元宽 0.572 光年。转动地图时，显卡沿视线从近向远累计发光和吸收。细小的丝状纹理固定在同一片空间里。

这层光雾用来辨认星群，亮度没有物理单位，也不改变通行条件。「视线纵深」的暖色和蓝色由相对于参照星系的视线距离决定，测距直接使用两颗主星的坐标。省电模式和缺少 WebGL 2 的环境使用星群的平面投影，保留同样的星点、航道和三维测距。

## 岚港夜面和巨行星的云顶

[星下点观测](scale.md#航标正下方)中的港口夜景和高轨气旋均由着色器生成。沿岸灯带与暗河的分布参考 [NASA 拍摄的巴黎夜景](https://science.nasa.gov/earth/earth-observatory/paris-at-night-88348/)，巨行星受光面和夜面之间的反差参考 [卡西尼号拍摄的木星昼夜对照](https://science.nasa.gov/photojournal/jupiter-night-and-day/)。没有嵌入这两张照片。

- 以母天体和港口、天梯的航标位置定出星下点。海洋和绿洲行星的港区在局部切平面上按公里生成河道、街区、桥梁与冷色泊位，再经过云层和大气。夜间的城镇用同一套地表坐标，单独的星门不会生成港城。
- 气态、氨云两类巨行星的光学半径落在云顶。把球面法向转到倾斜的行星坐标，在水平流里加入多尺度旋涡，按画面分辨率和卷曲后的纹理梯度选择采样精度。夜面使用较低亮度的散射光，保留风暴结构。气流和灯区为美术设定。
- 飞行视角、观测镜和舷窗共用天体表面。可运行 `npm run test:subpoint` 分开核验参考位置、灯光开关、前景遮挡、天体轮廓和实际航程。

## 静水港的云层

[从冶炼厂飞向绿洲行星](scale.md#从海洋行星到绿洲高轨)时，可以先看风暴旋臂，再看绿洲上的山脊和斜云。图案方向参考 [NASA 记录的海上卷云](https://science.nasa.gov/earth/earth-observatory/cirrus-clouds-off-the-coast-of-chile-85943/)，所有云纹都在本地生成。地球云层的高低分类可参见 [NOAA 云图](https://www.noaa.gov/jetstream/clouds/nws-cloud-chart)。游戏里的高度是美术设定。

- 海洋行星的两层云分别在地表上方 2.2 和 12 km，绿洲行星为 1.6 和 10.8 km。每条视线先与参考球面求交，再回溯到两层云面，按斜穿厚度混色。受光地面向主星方向采样两层云，得到有偏移的阴影。
- 行星贴图决定海岸、植被和大风暴。小尺度山脊、海面反光和云丝使用固定的三维坐标，按画面里每像素的实际公里数过滤。气层只改变颜色。几何视直径、导航、星门轴向和食相的边界沿用星表半径。
- 舰外画面按天体自身到主星的距离压缩日照，夜灯和熔岩保留自发光。观测镜用统一曝光方便比较。黑洞不参加主星辐照度定标。天气固定在当前星历时刻。窄屏飞行绘制低云，省电模式的飞行镜头沿用底图。

## 月影之下

[冰库到星门](https://ly0.github.io/starwake/films/moonlight/)是同一台初始舰船飞越 25.05 AU 的实机记录。天体坐标在这个星历时刻固定。月影来自光源、遮挡体、受影球的相切锥。显卡对球面像素求两个视圆盘沿公共弦分开的投影面积，显微地形法线只改变明暗，不改变遮挡范围。对比基准采用视圆盘面积积分。此星历下每颗受影天体同时只有一个投影源，投影大小不依赖玩家到星门的距离。

星环按行星赤道平面上的薄层处理，舷窗和观测镜共用半径、带隙和倾角。先在局部坐标里算出光线距离行星中心最近的位置，再求交于环面。这样在远方视点也能分辨环带。天体观测选中行星后可用「星环」开关显示剖面。从环影中的站门看主星时，前景环带自动显示。星环和大气不改变实体遮挡轮廓。

## 门影与晨光

[从近恒星港口前往外侧行星高轨](https://ly0.github.io/starwake/films/sunrise/)时，恒星光照会从偏食恢复到完整日面。远处航标在真实视场下可能小于一个像素。天体观测通过缩小视场分辨日面上的剪影，背景和遮挡体都使用相同的角度投影。[执灯卫星的凌日](lightfall-transit.jpg)由两个真实的视圆盘构成。

每个观察点在局部天球上测算恒星和前景天体的视半径。将前景遮挡弧逐环合并后，按投影面积对恒星盘面积分，得到恒星直射光权重。站外模型保留星云环境光、窗灯与引擎自发光。计算不含临边昏暗或大气折射，固定星历中天象只随视点改变。

## 航道和星群

[平面全景](atlas-galaxy.jpg)与[平面星域](atlas-region.jpg)沿用本作星云素材。每次转动视角，按成员星系投影的中心和两个主轴放置相应的星云。星点和门线都来自航行星表。方位变化会改变星云的展宽和重叠。文字优先落在邻近空白处，细线指向对应的星群。另见[两端同尺轨道](link-pairs.jpg)，星门、行星与空间站采用各自的三维航点。

## web/media/dawn.webp

Use case: original cinematic space game background. Create a breathtaking wide 16:9 photorealistic in-orbit vista like a large format astrophotography matte painting. Edge-to-edge outer space environment plate with absolutely NO spaceship, NO vehicle, NO people, NO UI, NO text, NO graphics, NO borders. Composition: At the upper LEFT a gigantic Earth-like alien blue ocean planet is partially visible, cropped off the TOP and LEFT, with crisp, highly detailed swirls of chalk white weather systems, thin white cyan glowing atmospheric rim and a dark shadow terminator. Its CURVED bottom-right horizon runs from the left edge at 65% height up to the top edge at 46% width. A single brilliant warm white sunrise peeks from behind its edge at roughly 36% from left, 23% from top, subtle thin horizontal anamorphic flare. Tiny amber networks of city lights on the night side. ONE small distant dark grey crescent moon floats in the upper middle-right at 62%,24%. The central and lower frame is mostly dark midnight ink blue negative space with countless delicate realistic pinpoint stars and faint streaks of blue dust, darker at bottom. In the far background to the right, a beautiful, dim, wispy and intricate cloud of burnished copper, champagne gold and burnt umber interstellar dust like a subtle diagonal nebula from lower center to upper right. Small scattered rugged craggy asteroids with bright rim-lit edges in the far distance on right and near bottom left only. Keep the central area clean dark open starry space for the game. Cinematic color grading, luminous atmospheric depth, exquisite fine natural texture, dramatic high dynamic range, ultra-realistic, premium AAA videogame rendering. No purple.

## web/media/pilot.webp

Use case: character artwork for an original hard science fiction starship cockpit game. A perfectly square, realistic cinematic head-and-shoulders portrait of a female deep-space ship commander in her late twenties, East Asian features, intelligent confident expression, sharp jawline, slightly windswept short dark black layered pixie haircut with bangs, lightly sun-kissed skin, looking slightly to the viewer's left. Wearing a thick detailed futuristic industrial dark graphite flight suit with titanium collar and tiny glowing cyan devices, a restrained tangerine orange shoulder panel. No helmet. Dramatic warm sunlight on one cheek, icy blue rim light on the other side. Out-of-focus dark desaturated blue spacecraft bridge background. Face in the center of the image filling 70% of the frame, hair completely within frame. Distinct recognizable face, beautifully detailed photoreal premium game character render. No text or logos or graphics.

## web/media/ice.webp

Use case: cinematic original hard sci-fi orbital game environment. Create a very wide 16:9 realistic outer-space backdrop plate, absolutely NO ships, NO vehicle of any kind, NO PEOPLE, NO UI, NO TEXT, NO graphics. AAA astrophotography matte painting, hyper-detailed cinematic lighting. Deep blue-black void in the center, plenty of dim negative space with pinprick stars. The top third shows the majestic blue-green glowing auroral rim and detailed glacier ice crevasses of an enormous INVERTED frozen pale turquoise planet, cropped heavily off the upper edge, its curved surface visible above its gently sloping horizon. Tiny distant moon along the brilliant horizon far upper right. Thin warm starlight just peeking over the dark horizon at 64 percent width, 20 percent height. Elegant luminous diagonal gauzy nebulae of pale cool opal and powdered teal along lower left edge. Sparse field of jagged glacial rocks and broken ice shards at far distance crossing from bottom left towards the upper right leaving center dark, deep, clean and empty. Beautiful space simulator look, rich shadows with atmospheric depth. NO spaceship.

## web/media/ember.webp

Use case: an original deep space exploration game background. Edge-to-edge 16:9 WIDE astrophotographic orbital landscape in outer space. NO vehicles, NO spaceships, NO people, NO text, NO UI, NO logo or framing. On the RIGHT a gigantic shadowed alien ringed gas giant in burnt orange ochre and dark earth tones with a bright narrow rim of sunlight on its left side, the enormous planet is cropped off both the right and bottom edges. Its many long graceful, finely detailed cream-peach dust rings run DIAGONALLY up across the TOP THIRD of the frame connecting to the planet, extending towards the top left with incredible sense of depth. The center of the canvas is mostly empty dark, ink-black star field with faint sparkling stars, to preserve a clean, calm dark backdrop. In the upper left quadrant an eerie ember-coloured nebula diffuses the warm orange glow of a faraway white dwarf. A small dark rocky moon silhouetted at 27% width and 27% height. Scattered gritty space rocks very far away, small specks with faint rimlighting. Beautiful AAA cinematic realism with analog film detail, deep moody shadows in dark steel blue, muted color grading, evocative and realistic science fiction VFX plate.

## web/media/vela.webp

Cinematic environment texture for an original AAA hard science fiction space game. Very wide landscape 16:9. Deep space seen from INSIDE a vast, glowing, extremely three dimensional nebula of interstellar gas. A sweeping diagonal enormous complex tower of backlit smoke and frayed tendrils, from the bottom far left toward near upper right, like a cosmic tidal wave. A densely complex yet natural astronomy image, awe inspiring, immensely deep and volumetric. At EXACTLY 44% width 33% height a very luminous background of pearl white to pale amber glowing sunlit gas, radiating out behind clouds, bright enough to silhouette a monumental object added later. Giant layers of glowing cream, burnt honey and copper filaments gradually contrast and melt into dense cool petroleum blue, rich teal grey and very dark blue carbon charcoal clouds, darkest at the bottom and the RIGHT. Mostly narrow fields of very tiny sharp white stars and star clusters seen through the transparent parts. Emphasize the vast subtle 3D shapes of the clouds and high contrast shadows and more delicate strands. Atmospheric, dramatic, expensive cinematic grade, believable astrophotography. No visible sun disk, NO planets or moons, NO ships, NO buildings or solid objects or asteroids, NO user interface, no typography, no vignettes or borders, no explosions, no painterly brushstrokes, no graphic shapes. A sky texture only.

## web/media/pelagos.webp

Generate a high resolution landscape 2:1 equirectangular seamless planetary surface material texture file to be mapped to a 3D sphere. A flat full-bleed UV COLOR MAP of an alien world. NASA grade photoreal satellite composite, looking vertically down, consistent scale, perfectly even daytime lighting across entire texture from edge to edge. A deep ocean world with steely cobalt blue oceans like liquid indigo, large scattered ragged mountainous archipelagos of pale tan ochre rock, dried out river deltas and weathered folded terrain, snow on the mountaintops of the continent. Glacial icy polar caps across top and bottom edges. Breathtaking very intricate photographic wispy white swirling bands of clouds and a few large cyclonic white cloud spirals with a tiny eye. 45% WHITE cloud coverage, especially through the middle of the map, rich contrast between the white cloud formations and the dark sea. Horizontally wrapping cylindrical projection, completely rectangular, top down. No Earth continents, no labels, no shaded edges, NO stars, no space backdrop, NO horizon, no curvature, no border, NO globe, NO sphere, no grid, NO text or logos. Fill every pixel with the map, just flat cartographic UV diffuse surface data.

## 三维和实机素材

- [巡光者 Blender 源文件和重建说明](../tools/ship/README.md)包含舰体、灯光和材质。游戏载入基础网格和 `web/media/keel.bin`，动态引擎与阵列识别色由前端生成。
- 行星表面用 `pelagos.webp` 球面采样。星云用 `vela.webp`，天体、星环、日光、阴影和发光在 `web/cosmos.js` 与 `web/optics.js` 计算。港口、星门、交通线和矿带采用自制的几何模型。
- 这组早期版本截图和视频留作开发对照，拍摄时港区与星门仍在一起。当前飞行体验见[新版原速实录](https://ly0.github.io/starwake/films/orbits/)。
- [驾驶舱](cockpit.webp)、[舰体近景](close.webp)、[港区](observe.webp)、[滑跃](tunnel.webp)和[抵达](city.webp)均为游戏浏览器截图。[演示视频](https://ly0.github.io/starwake/films/flight/)来自该次浏览器录屏，剪掉开头的加载时间，配音轨为游戏内原作《远岸》及相应音效的离线渲染。

## web/media/agents.webp

主线与合同代理人图集，内置 image_gen 生成。

Create an original game character texture atlas for a realistic, premium hard science-fiction space role-playing game. SQUARE composite, arranged in an EXACT three-column by three-row grid of nine equal square headshot photographs, seamless edge-to-edge tiles at one-third and two-thirds, without dividers, borders, gutters, labels, captions, text or logos. Each tile must be a separate high-budget photographic cinematic portrait, front or gentle 3/4 view, only one adult subject per tile. Hair and head entirely inside own tile, face centered both horizontally and vertically, face fills 60 percent height, both shoulders cropped at bottom, chest-up tight composition, dark industrial defocused starship background, restrained orange and ice blue practical rim lights, natural expressive eyes and extremely subtle skin texture, weathered expensive utilitarian work clothes, fittings in gunmetal titanium and dark fabrics, varied ages 27 to 74. No smiles, genuine personalities, believable lived-in world. Not cartoon, not paintings, not glamour photography. Grid order: TOP LEFT a young-adult East Asian female flight controller of 32, short black bob and one silver comms earpiece, midnight blue jacket, copper light. TOP CENTER a formidable weathered Chinese male dock engineer of 58, white crew cut, stubble, scuffed amber industrial suit, bright shop lights behind him. TOP RIGHT a Lebanese woman of 40 with a shaved temple and thick curly swept hair and a transparent thin spectrum scanner over one eye, wearing teal flight suit. MIDDLE LEFT a Chinese woman of 48 commanding officer with neat salt-and-pepper hair swept back, high collar dark navy dress uniform. MIDDLE CENTER a handsome black man of 42, goatee, bald, gold ear stud, rich dark burgundy coat, merchant. MIDDLE RIGHT male rescue specialist of 28, light Nordic hair, bright white and red medevac suit collar, clean shaven, kind eyes. BOTTOM LEFT elderly Black woman historian of 73, short grey natural coils, lined smile, ivory space academic robes. BOTTOM CENTER a rogue man of 36 with a scar and black undercut hair, charcoal red armour, angular cybernetic orange lit breathing mask across nose and mouth, red moody light. BOTTOM RIGHT an East Asian male liaison of 44, sharp features and a thin pencil mustache, high collar formal gray-white uniform, slate background. All nine faces unique, no celebrity likenesses. Exact neat grid of three by three equally sized square images.

## web/media/freight.webp

18 种可交互货物。采购、生产、交易和仓储共用 6 列 3 行原画。

A single pristine ultra-wide 2:1 icon atlas for an original high budget hard sci-fi industrial space simulation. Exactly 18 distinct centered object illustrations arranged on a perfect 6 columns x 3 rows proportional virtual square grid edge to edge. Every cell has the SAME flat almost black desaturated midnight navy seamless background with faint ambient contact shadow. Floating standalone objects with no frames, dividers, text, stickers, letters, logos, numbers, lettering or UI whatsoever. Make objects each cover about 73 percent width of its virtual cell with even padding around each. Studio key from above-left, dramatic cool rim from right, warm glints, ultra-realistic intricate PBR surfaces, sharp macro high contrast with very clearly readable silhouettes as if this were a collectible catalog. Every object separate, no overlapping across boundaries. No blank cells; no borders. 
Each of the 3 distinct rows from left to right has 6 icons. 
Top row only, exactly these six: a cluster of precious chunky amber metallic mineral crystals on black ore, a broken shiny silver titanium ore rock, three cyan blue glacial ice chunks, faceted deep indigo-purple iridium crystals on rock, a heap of salvaged burnished ship parts gears and wires, one mysterious gold open triangle-shaped alien key with a tiny floating cyan light in the middle. 
Middle row only: stack of 3 transparent teal prismatic glass plates, a small stacked pile of beveled brushed steel titanium ingots, one refrigerated steel cylinder wrapped around a glowing turquoise coolant glass core, one green black microchip with thin conductive copper circuits and gold contacts, a rectangular hollow mechanical heavy truss bridge frame made of gray titanium, an exotic holographic blue futuristic gyroscope with a floating luminous blue cubical core inside. 
Bottom row only: one closed gray and olive green food storage case with sturdy clasps, small group of two glass vials filled with bright green liquid in metal holders, one compact bright electric blue cylindrical energy cell in steel, two orange/red nanosealant cartridges belted together with small silver nozzles, one exquisite radiant golden amber diamond relic suspended in delicate floating orbiting shards, a mechanical silver 3-armed collapsible grapple anchor for orbiting space stations. 
Strict precision: six equidistant centers across per row. Expressive professional game icon painting detail, no captions.

## web/media/equipment.webp

16 种插槽设备 4×4 贴图，在设备授权与装配界面按物品编号显示。

Create an exact SQUARE game asset atlas, a virtual precision grid of 4 columns by 4 rows, giving exactly 16 individual icons. Floating isolated photorealistic compact sci fi spaceship components that a pilot can equip, on the exact same flat very near black desaturated navy background. Each component is a fully modeled hard-surface 3D design covering 76 percent of its own square, angled slightly toward viewer, centered at exactly x=12.5%,37.5%,62.5%,87.5%  and y=12.5%,37.5%,62.5%,87.5%. No divider lines, frames, borders, words, letters, logos, captions or UI. Wide empty spaces between the objects. High-end space simulation art, high contrast, believable aerospace engineering, realistic materials with subtle handling wear, worn titanium, brushed steel, elegant fine ribbing, enameled colored parts, small lights, cool rim light and pale amber key highlights. Each is a distinct bold silhouette at 44 px.
First row left to right: chunky rectangular twin amber and grey portable freight rack set into cross braced black truss cage; yellow black industrial rock extracting device with serrated cylindrical rollers; circular brushed metallic reaction drive nozzle ring emitting electric blue plasma jet; small high-tech emitter console projecting a beautiful cyan curved translucent hexagonal shield wall.
Second row: stack of heavy faceted graphite ablative armored tiles with white painted corner slashes; one large red luminous focusing lens in an intricate barrel of black rings; small advanced silver radar dish array; a slender exploration probe satellite with three unfolded gold panels and thin antenna masts.
Third row: a heavy bright teal and copper superconducting torus coil; metallic silver and green hydraulic pump module with short tubes and pressure pipes; radiant orange solar gyro with a sunlike hot center surrounded by copper floating rings; pearl white smooth machinery generating one glowing opal white spherical force field above.
Fourth row: two tiny white hovering drone buoys linked by cyan light threads; an exotic purple hexagonal power crystal suspended within a star-shaped bronze rectifier frame; an enclosed bright teal and graphite cubic cargo pod with glowing carbon sides; an exquisite gold-metal telescope collimator with a luminous amber front glass aperture.
A single collection of premium AAA mature game inventory illustrations with professional sharp realistic surface shading. Four per row, four rows, total sixteen. No people, no environments, no boxes around icons.

## web/media/chronicle.webp

寂海航篇十五章的场景图集，由内置 ImageGen 生成原创画面。由 CSS 按三列五行取景，实际游戏中的舰船、星港、裂隙和战斗均使用实时场景渲染。

Create a SINGLE production texture sheet, square 1:1, highest resolution available, containing EXACTLY FIFTEEN entirely separate ultra-wide original cinematic science fiction environment paintings for a serious PC space game. Mandatory mathematically precise layout: three equal width columns and five equal height rows of separate 5:3 landscape pictures, flush to all edges. Every picture 1/3 width and 1/5 height. No padding, NO gutters NO black borders NO text NO writing NO marks NO graphic design. Hard cut between frames at positions 33.333 and 66.666 percent horizontal and 20,40,60,80 percent vertical. They are 15 different rich painterly photoreal film stills in a coherent gritty realistic high-end space opera, colorful with sublime rim light, great environmental depth, complex believable industrial detailing, exquisite scale and atmospheric perspective, like beautiful fine-grain IMAX cinematography, clean focus. Vary wide shots, macro shots and interior shots. Each frame contains one easily readable subject, centered in its own cell with safety crop at edges. Row 1 left to right: a colossal broken amber mineral asteroid above the turquoise horizon of a blue planet with a tiny mining tug; an awe-inspiring titanium ring shaped metropolis with a central spire and very tiny amber window lights, against an indigo planet; closeup of a molten orange glowing crystal being formed in a foundry by robotic arms. Row 2: a silver survey probe with many unfolded lattice antennas drifting in a blue star nursery amid deep space; an ancient mechanical diamond beacon with a glowing teal center embedded in a rock amid mist; two small black fighter spacecraft passing streaks of red in a dark red dusty gorge. Row 3: giant vertical circular stargate with blue energy filaments and a ship crossing; a close up at a very busy indoor industrial science fiction space cargo terminal with orange cargo containers and workers; a bleak broken starship hull wreck in orbit with dark cold sun. Row 4: detailed yellow industrial starship in a scaffolded shipyard under construction; a close-up of a red small cargo trunk with glowing old wax seal in a dim cargo hold; delicate time-lapse fleet of ghostly pale blue spacecraft, emerging through an icy blue misty celestial ocean, feeling of ancient longing. Row 5: a mysterious angular biomechanical hostile black alien cloud of drones with orange embers floating over cracked lava planet; great orange accretion disk around a black hole with dust lightning across it; sublime tranquil ocean on a blue alien planet seen from beach at dawn, distant orbital space station glimmers. Ensure 3 columns x 5 rows = 15 cells with clean hard cut divisions. NO letters or UI or logos or text, no characters from other properties.

## web/media/aurora.webp

内置图像生成。青岚链与寒绸云的星云环境，在球面着色器中叠加独立的恒星光、星群和行星。

Generate a very wide 16:9 high resolution deep-space sky texture for a completely original hard science-fiction multiplayer game. Print-sharp photographic, colossal scale, ultra detailed, sublime. Immersive view INSIDE the wispy sculpted walls of a cold deep indigo and luminous glacial turquoise stellar nursery. A long, immense, graceful, nearly horizontal, diagonal arc of brilliant pale silver-blue sparkling light and translucent streaming teal interstellar gas rising from mid left up to the upper right, edges cut through by velvety ink black shadows of complex dust clouds, subtle lilac frayed hair-like filaments pointing down like fingers in some places and transparent swirls extremely finely textured. A brilliant background veil of stars slightly left of center near 44% width and 36% from top. A real sense of astonishing distances and multiple layers of parallax. The lower half dissolves into dark ink blue emptiness with a few muted gas filaments. Hundreds of individually resolved pinprick fine stars in tiny widely scattered clusters. Dark dramatic intensity, high contrast, dense micro-details like a giant telescope's deep field. Palette cold blue-green cyan against charcoal, very slightly warm soft pink wisps. Full bleed, one seamless location, no division. Only interstellar gas and very tiny stars. NO Earth, absolutely NO planets or moons, NO solid objects or ships or people, NO explosion, no black hole, no sun disk, NO UI, no graphic marks or writing. No frames. No brushstrokes.

## web/media/zephyr.webp

内置图像生成。气态巨行星的云层与风暴颜色贴图。

High-resolution seamless 2:1 landscape format planetary TEXTURE asset. A full-bleed UV albedo map of an unusually beautiful banded gas giant. Orthographic equirectangular flat cylindrical color texture, not an image of a ball. Elegant fine horizontal cloud belts with extraordinary microdetail visible like the close-ups of the Juno probe. Dozens of overlapping creamy bands of luminous desaturated ivory, sand and brass, electric ice-blue ultramarine water, black graphite and ochre. Torn, winding curls of turbulent creamy cloud filigree and thin wispy white threads, tiny finely chiseled vortices. A distinct large elliptical storm in pale golden russet curls at 32 percent x, 49 percent y. Rich naturalistic cinematic palette, smooth photographic volumetric clouds with a real sense of layered depth, physically realistic, extremely high frequency curling wisps. Even flat daylight across the whole map, no shadows or lighting gradients. More softly blended pale blue-gray clouds near top and bottom edges. Global planetary view from high satellite altitude. Every pixel part of ONE rectangular continuous cloudy surface. Perfectly horizontal stripes going left to right. No curvature or other objects. No horizon, no stars or space, no text, no border, no logo, no longitude lines. No visible sphere or circle. No graphic design, no brushstroke.

## web/media/caldera.webp

内置图像生成。裂谷与火山地表，着色器由红色辐射分量计算熔岩的夜面自发光。

A high resolution cinematic game texture. 2:1 rectangular landscape seamless equirectangular UV surface map of an ancient scorched, geologically fractured, highly volcanic dark alien moon. FULL FRAME completely flat top-down color texture. A naturalistic satellite mosaic in perfect orthographic projection, no perspective. Incredible geological detail at all scales, very dark charcoal and ashen gunmetal, complex rocky plateaus, calderas and tremendous visible impact basins and tiny craters, fields of obsidian, pale dusty mountain ranges, copper-red deposits, sinuous eroded riverbeds. A few powerful very fine glowing coral-red and thin incandescent lava fissures with hot ivory-yellow hearts crossing the planet surface, linking tiny specks of volcanoes, grouped in a broken branching tectonic ring along the equator and in patches tens of kilometers wide. 97 percent of area dark rough rock and ashy gray. Extremely fine-grained depth, realistic planet surface color map. Horizontally repeating edges. Flat even daylight, no gradient. Like real orbital planetary mapping. No clouds. No horizon. No curvature. No outline. No sky, stars, borders, grids, letters, buildings, roads, people or ships. It is crucial to see only a flat rectangular surface with no sphere visible, NO GLOBE.

## web/media/nocturne.webp

内置图像生成。暗丘与无垠走廊的背光尘带环境。

Cinematic wide 16:9 full-bleed environment sky plate for an original hard science fiction spaceflight game, only astronomy. Soul-stirring sense of infinite depth, the calm of colossal scale. A vast diagonal river of millions of exceptionally fine pin-sharp stars, distant, like one bright narrow thick arc of the Milky Way seen edge-on. It crosses from the UPPER LEFT to LOWER RIGHT, made out of trillions of incredibly tiny distinct stars gently clustered, backlit and visually interrupted by inky black dark nebulae with delicate crimson and muted vermilion glowing, sharply sculpted interstellar dust filaments. A subtle warm pale lilac glow at 47 percent of the width 38 percent height behind a silhouette of a black dust tendril. Much open negative space, nearly 80 percent pure blue-black darkness, smooth velvety blacks that are delicately mottled, portions of the stellar river carving through the dark with faint pearl white, smoky rose, burgundy and deep violet. High contrast long exposure deep-sky astrophotography with realistic volumetric dust. Subtle, quiet and mature. Nothing in foreground. NO lens flares, NO bright star disc, no galaxy spiral, absolutely NO planets, NO moon, NO solid surfaces, NO gas explosion, NO ships, NO illustration, NO labels, NO text, NO markings. Standalone space background only.

## web/media/rime.webp

内置图像生成。冰封天体地表的冰盖与裂隙贴图。

High resolution landscape 2:1 flat equirectangular texture of an alien glacier world for an original game. Stunning cinematic satellite imagery, an entire RECTANGULAR cartography diffuse color map, only a continuous and highly complex glacial terrain surface, looking straight down from high orbit over a frozen moon. Delicate pale silvery blue-white crystalline continents of old milky arctic ice, raked by countless tectonic rifts split open revealing thin deep blue near black gashes with bright turquoise glassy edges. Some colossal graceful straight and sweeping hairline fractures many hundreds of kilometers across crossing each other diagonally. Crusted jagged glacial highlands, a few circular impact craters, ancient ice rafts jumbled like a mosaic on midnight blue fjords, and ocean upwelling through networks of cerulean capillaries, snow crags and starburst frost. Sunlit frozen ridges. Extraordinary micro detail, believable scale and scientific photography realism. Continuous seamless horizontal edges; stretched white polar area on top and bottom. Uniform orthographic illumination across the whole texture. No globe, NO curvature, no perspective, no sky, no starfield, no clouds, no edges or smudges, NO solid object or human intervention, no border or words. A flat full bleed mapping texture.

## web/media/accord.webp

原创分支故事《长夜公约》前三幕的前六个镜头。按左右、上下的顺序从图集中取景。

A finished original production art texture atlas for a Chinese cinematic space opera. Exactly SIX different cinematic widescreen paintings in a precise grid, TWO COLUMNS, THREE ROWS. Landscape overall 3:2 canvas 1536 x 1024. Each of the 6 cells is a 768 x 341 panoramic film still. One perfectly vertical hard cut at 50% width, two horizontal hard cuts at 33.33 and 66.66% height. Absolutely no margins, black bars, gutters, borders, labels, logos, numbers, UI or typography. Edge-to-edge. Each painting must fill its rectangle completely and be its own independent scene. This is an art asset, clarity and texture at game resolution. Cinematographer quality, analog optics, convincing meticulous premium photoreal science-fiction, dramatic scale and silhouettes, elegant controlled highlights, deep prussian blue shadows, brushed platinum, copper, unique pools of natural immersive light. Detailed intimate human life amidst vast industrial space habitats. Main subjects slightly to right of center in every cell, near left side shadowy. No familiar IP. 
Top left painting: At night, inside an orbital radio observatory, a small flock of tiny blue bioluminescent holographic swifts emerging from the spinning old spool of a gold reel-to-reel recorder next to the gloved hand of an astronaut, planetary aurora in the window behind. Extreme tactile close-up, dark teal.
Top right: wide view of the Lantern Ark, an extraordinary mighty cream white cylindrical sleeping generation starship with two immense concentric lattice rings and red spine, drifting high above an olive-gold planet. A line of minuscule blue guide lights. Dark unlit foreground space.
Middle left: young adult woman radio operator with warm tawny skin, black wet pixie hair, wearing a bulky weathered orange space suit without the helmet, on the right in profile listening to an antique headset with eyes closed, amber pinlights and cool teal glow reflecting on glass. Intense human cinema.
Middle right: inside this vessel's infinite misty dark cryogenic bay, hundreds of ivory capsule-shaped sleeping pods in a huge hanging garden of curving bridges streaking to a vanishing point, sun rays illuminate a solitary worker with a yellow torch. Inky aquamarine and gold.
Bottom left: ethereal midnight blue ice desert, a train of seven low orange tracked vehicles with bright warm headlamps dwarfed by an arch of black rock. A sliced red sun just peeking over the horizon. Wide lonely poetic vista.
Bottom right: interior of a shared apartment in the Ark. Macro close-up focus on a child's small handmade red origami paper swift perched on the windowsill and a fogged round porthole with a sea of stars just beyond, tiny motes of dust float in a beam of sunlight. Moving, lonely and beautiful. No writing.
Maintain absolute exact two columns three rows composition throughout, every still entirely individual. The final result has no text at all.

## web/media/daybreak.webp

《长夜公约》的后三场及三种终幕。名为「栖灯」的巨船由两个巨环和红色船脊辨认。

A finished original production art texture atlas for a Chinese cinematic space opera. Exactly SIX different cinematic widescreen paintings in a precise grid, TWO COLUMNS, THREE ROWS. Landscape overall 3:2 canvas 1536 x 1024. Each of the 6 cells is a 768 x 341 panoramic film still. One perfectly vertical hard cut at 50% width, two horizontal hard cuts at 33.33 and 66.66% height. Absolutely no margins, black bars, gutters, borders, labels, logos, numbers, UI or typography. Edge-to-edge. Each painting must fill its rectangle completely and be its own independent scene. This is an art asset, clarity and texture at game resolution. Cinematographer quality, analog optics, convincing meticulous premium photoreal science-fiction, dramatic scale and silhouettes, elegant controlled highlights, deep prussian blue shadows, brushed platinum, copper, unique pools of natural immersive light. Detailed intimate human life amidst vast industrial space habitats. Main subjects slightly to right of center in every cell, near left side shadowy. No familiar IP. 

Top left painting: in space a beautiful interstellar navigational lighthouse on the rim of an immense old weatherbeaten hull casts a gorgeous caustic fan of teal and white light into a dangerous sea of rotating shards of translucent obsidian, debris of a dead planet, a tiny spaceship for scale. Golden edge light.
Top right: An interior portrait of an exhausted elderly East Asian woman with silver braids in an orange space suit in the right half of the frame, face lit by flickering blue light. Her old wrinkled hand gently touching a two-dimensional translucent hologram showing a smiling young adult female astronaut with black short pixie hair. The same woman in her youth. Yellow pinlights sparkle in the background. Restrained and intimate.
Middle left: in the dim candlelit main cathedral-like circular atrium of an ancient generation ship with hundreds of passengers on balconies, a small flock of hand-folded RED paper swifts and hundreds of tiny stars of light float in zero gravity. Warm theatrical moment. Dark blue and gold.
Middle right: the FIRST possible ending. Extreme panoramic view in deep space of an extraordinary colossal long white cylindrical sleeper ship with two huge slender concentric lattice rings and a red spine. Flanked by a long procession of dozens of tiny silver ships all with white and turquoise glowing trails vanishing into a celestial halo over a pale sea-green planet. Victoriously monumental.
Bottom left: the SECOND ending. Thousands of people meeting in a garden at a colossal spaceport with vaulted glass ceilings full of blue sky, lush vines and warm bright sunlight. Focus on two East Asian adult sisters in aged ivory-colored jumpsuits embracing with a relieved expression, right side. Optimistic, cinematic, photoreal.
Bottom right: the THIRD ending. Cosmic sublime view. A solitary female figure silhouetted from the back on the edge of a dark still ocean at night as the stars assemble themselves into a subtle giant luminous spectral glowing flying blue SWIFT bird constellation stretching vast wings across the sky, over deep magenta aurora. Strong reflections. Time stands still.
Maintain absolute exact two columns three rows composition throughout, every still entirely individual. The final result has no text at all.

## web/media/insignia.webp

飞行员成就勋章。十六枚金属与珐琅徽记对应十六种荣誉。

An absolutely regular 4 by 4 texture atlas of sixteen meticulously designed 3D die-struck medal insignia for an original epic spacefaring civilization. Square 1536x1536 sheet. FOUR columns and FOUR rows. Each of the 16 squares is the same exact size, 25% of the width and height. Matte uniform almost black #080f18 background, no grid lines, no cell borders. One small jewel-like physical badge floating at the exact center of each cell, each insignia fills about 76% width and height of its own cell, generous empty dark padding. Consistent studio orthographic straight front view, single restrained cast shadow, polished bevels and glints, filigree engraved gunmetal, silver, champagne gold and glossy colored enamel inlay, futuristic precision minted aerospace contemporary naval decorations. Elegant, dignified iconic silhouettes with strong readability at small sizes, not cluttered. Cohesive premium collection. No text at all. No numbers, no typography, no ribbons, no backdrop detail, no logos or recognizable IP. 
Row ONE from left: a silver four pointed North Star and turquoise accents between fine chrome wings; a brilliant faceted topaz crystal framed by a bronze sextagonal mining wreath; a maroon red falcon with argent swept-back wings and a ruby below; an orbit compass with three inclined planetary rings in platinum and emerald.
Row TWO: a tall gold and charcoal industrial diamond surrounding a blazing gold geometric furnace; a solemn black obsidian shield in front of a vivid vermilion eclipse with gold rays; curling lapis and turquoise enamel wave with pale silver stars in a gold crescent; ornate white and mint two-leaf healing emblem within silver hands.
Row THREE: a winged silver letter rising on blue rays; violet enamel wings cradling three small silver chevrons in formation; a golden vertical shining lighthouse within a blue and gold laurel wreath; ivory shield with a tiny ruby heart and sweeping rose gold arms.
Row FOUR: a glittering origami swift with wings stretched wide made of amethyst and iridescent teal enamel amid a silver star field; golden bees and honeycomb detail on a turquoise hexagon; a steel ringed planet rising over dark green leaves; copper sea shell backed by long ivory triangles. Absolutely uniform perfect four columns by four rows, ornaments are die-cut metal objects separated from one another with no cropping.

## web/media/helium.webp

供恒星冕区光球表面使用的等距圆柱贴图。磁环、边缘散射和耀斑由实时着色器计算。

Make one original game material texture. Ultra high resolution seamless rectangular 2:1 equirectangular diffuse texture of the fierce living surface of a Sun-like star for wrapping on a 3D sphere in our original Starwake space simulation. ONLY THE SIMMERING FLAT PLASMA SURFACE fills every edge, square-on nadir height. No disc or orb boundary, no space, no horizon, no vignette, no curvature, no lighting gradient, no corona glow, no lettering. Photoreal scientific solar astrophotography, intensely detailed H-alpha. Unbroken uneven carpet of tiny warm copper cellular granules with hot gold webbing, vast curving magnetic field fibrils as hair-thin swirling glowing strands following complex active regions of the chromosphere, a few very small scattered irregular dark sunspots with softly feathered dark red ridged penumbras, irregular meandering hairline cool filaments cutting across. A few bright, white-hot golden plasma eruptions with exquisite turbulent texture. Huge intricate sense of scale, authentic solar telescope structure. Copper orange amber bronze with dark ruddy umber shadows and fine bright golden details. Medium-key, luminous with maximum highlight detail for shader use, no clipped white areas. Cover entire flat rectangular surface evenly. This must be useful as a flat seamless PBR texture.

## web/media/regolith.webp

岩质卫星使用的玄武岩月海、射纹和撞击坑反照率贴图。昼夜分界与方向光随天体而定。

Generate one original professional hard-science fiction game MATERIAL TEXTURE, ultra detailed 2:1 horizontal equirectangular planetary albedo map for wrapping on a 3D sphere. Cover the entire rectangle edge to edge with overhead orthographic satellite photography of an ancient grey basalt and anorthosite alien moon. Huge near-black basaltic maria, geologically plausible contoured highlands in smoky cement and pewter, intricate sharply resolved overlapping silver-edged impact craters, rays of pulverized quartz, fine ridges and ejecta trails, subtle blue-green volcanic deposits, enormous worn impacts of many ages and scales. Polar frost very softly bleaches the top and bottom 7 percent. A few major luminous white radial ray craters, especially in the middle third. Beautiful dramatic but natural high contrast among surface materials, absolutely photoreal planetary survey scattering. Small microrelief shadows only, baked diffuse albedo with very uniform exposure from left to right. Edges of the rectangle must tile horizontally. No overall day/night lighting. This is a flat planet surface texture, not a picture of a planet in space. No horizon, sphere, sky, stars, margins, panel, text, watermark, or symbols. Maximum natural geographical complexity, detailed rock features and tonal range, clean and sharp.

## web/media/ammonia.webp

极地霜雾、深靛色风眼和交错青绿色气流组成的氨云巨行星贴图。

One original game material. Wide 2:1 seamless equirectangular albedo texture of an immense ice giant made of pale viridian, deep peacock teal, inky midnight blue and luminous silver seafoam cloud bands and storm vortices. Photographic false-colour orbital atmospheric survey at extreme resolution. Surface completely fills the rectangular frame from edge to edge. Physically believable east-west flowing atmospheric belts, tiny braided turbulent currents and sharp cloudscape photography like the close detail of a space probe photograph of a gas giant. Soft but dramatic natural contrast. One immense dark desaturated indigo oval cyclone slightly left of centre with modest white swirls around its rim and small white anticyclone companions. Vary widths of the bands, make them break apart and braid. The turquoise mist over the poles along the top and bottom 7 percent is smooth. No planet edge, no horizon, no black space, no full disc, no globe or curved object, no rings, no stars, no margin, no overlay, no text or symbols. Produce ONLY a rectangular top down atmosphere surface diffuse map, with exactly even exposure, no directional lighting nor baked shadow or vignette. Highly detailed realistic, no painterly effect, no repeating symmetric patterns.

## web/media/mesa.webp

荒漠天体使用峡谷、干涸河谷、盐湖与玄武岩扇面。

Original video game material, NOT a planet render. Produce a single wide 2:1 equirectangular albedo map that tiles horizontally for a geologically active barren ochre desert exoplanet. Entire frame is an overhead orthographic planet surface satellite mosaic. Fine naturalist remote sensing photography with remarkable resolution and clarity. Spectacular organic layered canyon systems branch through the red and sienna plate tectonic escarpments of an ancient dry world. Subtle wind streaks across vast pale golden dune seas, several dry bleached salt playas with stepped shoreline marks of an evaporated sea, a striking dark slate blue basaltic shield volcano chain with fractal lava fans. Minor impact craters and sinuous dry river beds, varied patch sizes, tall rugged dark cordilleras, ivory wind-swept salt at the two poles. No green, water, clouds, structures, text, grid, border, edge of planet, horizon or sky. Entire frame filled with terrain, neutral even light without directional lighting or planetary shadows, very fine surface relief. Realistic, sharp and vibrant, diverse surface chemistry and rich tonal variation. Avoid symmetry, fractal noise look and painted style.

## web/media/verdant.webp

绿洲行星上的内海、森林、山脉与季节性极冠。

One ORIGINAL premium game material, beautiful sharp 2:1 equirectangular diffuse map of a temperate exoplanet, orthographic top-down orbital satellite photography, the whole rectangular map covered in terrain, intended to wrap on a 3D sphere. A great winding narrow emerald and deep petrol-blue inland sea (only 24 percent water) arcs from northeast to southwest through the center, thousands of gorgeous jade shallows, tropical barrier reef lagoons, mossy heavily forested islands and fractal limestone coastlines shrouded in fine, wispy white cloud streaks. Dense saturated forest-green sweeping mountain valleys, meandering branched rivers and muted chartreuse fields surrounded by tall craggy white snow-capped mountain chains, a rift valley. White ice at top and bottom 6 percent of the map, broad bands of boreal taiga between ice caps and equator. Geographic scale, highly realistic fresh orbital ecology in vivid natural color. No recognizable Earth continents. Flat, not a ball, no globe or stars or sky or horizon, no edges, overlaid text or grid of any kind. Even sun illumination from above; no global shadows or highlights, only small relief contrast. Make the atmosphere thin and clear. A few photoreal whorls and tufts of fine clouds above the deep forest surface, only about 12% cloud cover. Extreme detail with organic complexity, no painterly strokes. Left and right edge should wrap seamlessly.

## web/media/orchid.webp

紫衍星链。淡紫色电离丝横贯星区，白鹿庭附近的退役航舰可借蓝色疏散星团校准罗盘。

Create an entirely original high-resolution deep sky astrophotograph, a very wide 16:9 landscape texture for a cinematic hard sci-fi space flight game. Extreme sense of distance and vast celestial scale, delicate faint pinpoints of white starlight at varied intensities scattered in the depth of gas. A stunning immense violet and cool magenta H-II region, with a long curving, thin braided chain of pale lilac-pink ionization filaments running from left middle across the frame toward the upper right edge, beautifully framing a scalloped wall of velvety purple-black dust. A bright distant frosty silver-blue star cluster glimmers deep inside the valley between the swirling folds. A few tiny superimposed strands of pale peach in the left third. Very rich contrast but a restrained palette. Composition should work as a backdrop: most luminous diffuse glow near X=40% Y=37%, darker at lower right, other areas include real negative space and pockets of near-black sky. Very fine filigree, believable layered cold molecular clouds with thin backlit ionization fronts and curled wisps of gas. Sharp, polished, naturalistic deep-field photography with a filmic dynamic range, very fine details in the dark. Never flat graphic. Entire image is just the astronomical nebula and space. No recognizable figures, shapes, letters, ships, planets, sun disk, black holes, objects, moons, asteroids, mountains, terrain, lens artifacts, interface, graphic elements, branding or text. Borderless and full-bleed.

## web/media/atoll.webp

珊潮穹顶。气泡壳层如珊瑚红的拱顶，内壁散布着暗色的分子云团。

Create an entirely original high-resolution deep sky astrophotograph, a very wide 16:9 landscape texture for a cinematic hard sci-fi space flight game. Extreme sense of distance and vast celestial scale, delicate faint pinpoints of white starlight at varied intensities scattered in the depth of gas. Extremely deep petrol-green and teal interstellar sea of gas. A single huge crescent-shaped arc of hot pale coral-pink and cream on the edge of an expanding interstellar bubble rises from the left edge, forms a glowing vaulted roof of tangled gases across the upper third, receding beautifully in perspective to the upper right. Inside is an almost empty dark turquoise hollow full of tiny glimmers. Small dark islands of dissolving Bok globules hang from the rim. Very restrained and dramatic, no ocean or reef, purely astronomical. Composition should work as a backdrop: most luminous diffuse glow near X=40% Y=37%, darker at lower right, other areas include real negative space and pockets of near-black sky. Very fine filigree, believable layered cold molecular clouds with thin backlit ionization fronts and curled wisps of gas. Sharp, polished, naturalistic deep-field photography with a filmic dynamic range, very fine details in the dark. Never flat graphic. Entire image is just the astronomical nebula and space. No recognizable figures, shapes, letters, ships, planets, sun disk, black holes, objects, moons, asteroids, mountains, terrain, lens artifacts, interface, graphic elements, branding or text. Borderless and full-bleed.

## web/media/cirrus.webp

云陛高地。粉金色的尘柱在天文观测站远处的散射星云前斜立。

Create an entirely original high-resolution deep sky astrophotograph, a very wide 16:9 landscape texture for a cinematic hard sci-fi space flight game. Extreme sense of distance and vast celestial scale, delicate faint pinpoints of white starlight at varied intensities scattered in the depth of gas. Three immense, majestically tall sculpted pillars of umber, burnt sienna and dusky red silicate dust, rising diagonally from the lower left to just right of upper centre. They are interrupted and frayed like castle ruins, edged in fine glowing peach and pale pink gold lace. Behind and between them a wash of palest opalescent powder blue luminous diffusing gas punctuated by a few very small intense cobalt star clusters. Deep cool slate blue void to the right. Composition should work as a backdrop: most luminous diffuse glow near X=40% Y=37%, darker at lower right, other areas include real negative space and pockets of near-black sky. Very fine filigree, believable layered cold molecular clouds with thin backlit ionization fronts and curled wisps of gas. Sharp, polished, naturalistic deep-field photography with a filmic dynamic range, very fine details in the dark. Never flat graphic. Entire image is just the astronomical nebula and space. No recognizable figures, shapes, letters, ships, planets, sun disk, black holes, objects, moons, asteroids, mountains, terrain, lens artifacts, interface, graphic elements, branding or text. Borderless and full-bleed.

## web/media/afterlight.webp

余光星湾。橙红色的爆发残迹与稀薄的苍紫色发射线相映。

Create an entirely original high-resolution deep sky astrophotograph, a very wide 16:9 landscape texture for a cinematic hard sci-fi space flight game. Extreme sense of distance and vast celestial scale, delicate faint pinpoints of white starlight at varied intensities scattered in the depth of gas. A broad, intense red-orange swath of supernova remnant stretching horizontally across a dark bruised indigo-purple expanse, with an intense silvery amber glowing knot and specks of gold within the wispy scarlet braids. One edge of the debris appears to be falling away into dozens of finely filamentary crumbling wisps trailing vertically down into inky depths. Thin muted grey blue light beyond it. Dark atmospheric space, pockets of near black. Composition should work as a backdrop: most luminous diffuse glow near X=40% Y=37%, darker at lower right, other areas include real negative space and pockets of near-black sky. Very fine filigree, believable layered cold molecular clouds with thin backlit ionization fronts and curled wisps of gas. Sharp, polished, naturalistic deep-field photography with a filmic dynamic range, very fine details in the dark. Never flat graphic. Entire image is just the astronomical nebula and space. No recognizable figures, shapes, letters, ships, planets, sun disk, black holes, objects, moons, asteroids, mountains, terrain, lens artifacts, interface, graphic elements, branding or text. Borderless and full-bleed.

## web/media/spire.webp

无垠走廊。遥远的星系侧面悬在南方太空中，大片天区空旷黯淡。

Create an entirely original high-resolution deep sky astrophotograph, a very wide 16:9 landscape texture for a cinematic hard sci-fi space flight game. Extreme sense of distance and vast celestial scale, delicate faint pinpoints of white starlight at varied intensities scattered in the depth of gas. This backdrop is darker than most, extremely lonely, mostly near black with a thin, very long, edge-on distant spiral galaxy, in the upper left 60 percent of the image. Its prominent central bulge of pale yellow starlight is bisected by an extraordinarily detailed stripe of sharply outlined near-black dust. Hundreds of thousands of fine blue-white stars in the disc are barely distinguishable. The thin disc recedes from upper left toward the middle right, with a tilt of minus fourteen degrees. A very faint uniform icy blue haze of hydrogen and a single fraying strand of almost invisible purple reflection nebulosity behind the galaxy, balanced, crisp, solemn, incredible depth. Composition should work as a backdrop: most luminous diffuse glow near X=40% Y=37%, darker at lower right, other areas include real negative space and pockets of near-black sky. Very fine filigree, believable layered cold molecular clouds with thin backlit ionization fronts and curled wisps of gas. Sharp, polished, naturalistic deep-field photography with a filmic dynamic range, very fine details in the dark. Never flat graphic. Entire image is just the astronomical nebula and space. No recognizable figures, shapes, letters, ships, planets, sun disk, black holes, objects, moons, asteroids, mountains, terrain, lens artifacts, interface, graphic elements, branding or text. Borderless and full-bleed.

## web/media/meridian.webp

星潮的银河盘面。从各星系到旋臂中轴的方位随三维位置变化，盘面在星云后方延伸。

A breathtaking realistic 3:1 very wide horizontal full mosaic astrophotograph of our galaxy seen from within, in galactic coordinates, the galactic plane straight HORIZONTAL through the exact middle of the frame from left edge to right edge, extremely thin and wide like the Milky Way as seen on a crisp black moonless sky. For a seamless, all-sky game panorama texture, a 360 degree view. Continuous arm of innumerable finely resolved pinpoint stars, from left edge to right edge, along the middle 15 percent of image height, dense overlapping tiny faint silver-blue, beige-white and muted hazy gold stars. Galactic central bulge right in the middle of the image, bright but still finely resolved. Many dark complex fractal interstellar dust clouds obscure the heart and overlap the faint backlit starlight. A few very subtle red patches of hydrogen nebula buried amid the stars. Top and bottom thirds of the entire photo are almost completely black with tiny faint stars and traces of darkest mist. Horizontal, no curvature, no graphic borders, no other large galaxies, NO big stars, NO foreground horizon, no clouds in the earth sky, NO earth, no ground or landscape anywhere in this picture, no other objects, no cities, no typography. Only faraway stars. Full-bleed image, dramatic deep black, filmic high contrast but not oversaturated, sharp, high end astronomy photo.

## web/media/equinox.webp

朔望群岛。背光的蓝灰色小型分子云群顺着尘带延伸。

Create an entirely original high-resolution deep sky astrophotograph, a very wide 16:9 landscape texture for a cinematic hard sci-fi space flight game. Extreme sense of distance and vast celestial scale, delicate faint pinpoints of white starlight at varied intensities scattered in the depth of gas. A densely layered scattering of irregular, angular dark blue-gray globules and small mushroom-shaped peaks of intermixed dust and gas floating over a river of radiant periwinkle-blue starlight. A billow of lavender-rose at the far left. The globules look like disconnected billowing islands silhouetted with extremely fine wispy tails trailing downwards toward the lower left. Across the upper frame from right to left a thin almost horizontal torn band of fainter violet wisps. Dark blue-black negative space at lower right. Composition should work as a backdrop: most luminous diffuse glow near X=40% Y=37%, darker at lower right, other areas include real negative space and pockets of near-black sky. Very fine filigree, believable layered cold molecular clouds with thin backlit ionization fronts and curled wisps of gas. Sharp, polished, naturalistic deep-field photography with a filmic dynamic range, very fine details in the dark. Never flat graphic. Entire image is just the astronomical nebula and space. No recognizable figures, shapes, letters, ships, planets, sun disk, black holes, objects, moons, asteroids, mountains, terrain, lens artifacts, interface, graphic elements, branding or text. Borderless and full-bleed.

## web/media/goldrush.webp

鎏金港。暗红云层上方分布着蜂蜜色的高亮反射星云。

Create an entirely original high-resolution deep sky astrophotograph, a very wide 16:9 landscape texture for a cinematic hard sci-fi space flight game. Extreme sense of distance and vast celestial scale, delicate faint pinpoints of white starlight at varied intensities scattered in the depth of gas. Low horizon of deep coppery russet dark clouds running along the lower third against a breathtaking ocean of glowing honey, champagne, citrine-yellow and antique gold reflection nebulosity and scattered glints of warm gold starlight. A luminous spherical cluster of countless ancient bright yellow stars burns through an opening in the upper left middle. Thin charcoal filaments cross it. Shades of deep black obsidian lie under the clouds. A sense of wealth, warmth and sacred beauty. No blue or green. Composition should work as a backdrop: most luminous diffuse glow near X=40% Y=37%, darker at lower right, other areas include real negative space and pockets of near-black sky. Very fine filigree, believable layered cold molecular clouds with thin backlit ionization fronts and curled wisps of gas. Sharp, polished, naturalistic deep-field photography with a filmic dynamic range, very fine details in the dark. Never flat graphic. Entire image is just the astronomical nebula and space. No recognizable figures, shapes, letters, ships, planets, sun disk, black holes, objects, moons, asteroids, mountains, terrain, lens artifacts, interface, graphic elements, branding or text. Borderless and full-bleed.

## web/media/sidereal.webp

青岚链。冰蓝色气体沿着亮星的分布向上延伸。

Create an entirely original high-resolution deep sky astrophotograph, a very wide 16:9 landscape texture for a cinematic hard sci-fi space flight game. Extreme sense of distance and vast celestial scale, delicate faint pinpoints of white starlight at varied intensities scattered in the depth of gas. A cascade of tiny groups of cold white young stars, each embedded in small but exquisitely detailed windswept icy turquoise, arctic white and petrol blue reflection nebulae, against a pitch black background. There are long delicate ascending streams of pale cyan translucent cirrus gas blows diagonally downward from the upper right to the bottom left. Splintered and streaked monochromatic light, like long silky exposure of a frozen wind across deep space, immense clarity, no aurora, no green sky. Black void at lower right. Composition should work as a backdrop: most luminous diffuse glow near X=40% Y=37%, darker at lower right, other areas include real negative space and pockets of near-black sky. Very fine filigree, believable layered cold molecular clouds with thin backlit ionization fronts and curled wisps of gas. Sharp, polished, naturalistic deep-field photography with a filmic dynamic range, very fine details in the dark. Never flat graphic. Entire image is just the astronomical nebula and space. No recognizable figures, shapes, letters, ships, planets, sun disk, black holes, objects, moons, asteroids, mountains, terrain, lens artifacts, interface, graphic elements, branding or text. Borderless and full-bleed.

## web/media/winterfire.webp

霜火星渊。炽热的红色激波前沿与蓝色稀薄气体相接。

Create an entirely original high-resolution deep sky astrophotograph, a very wide 16:9 landscape texture for a cinematic hard sci-fi space flight game. Extreme sense of distance and vast celestial scale, delicate faint pinpoints of white starlight at varied intensities scattered in the depth of gas. A chaotic collision between an enormous cold blue shock front in the upper right and very hot vermilion and scarlet red emission nebula in lower left, with dazzling streaks of scarlet hot thread winding in and out of the pale blue. The jagged interface drops from top left through center to lower right, like an impossibly deep dark canyon in three-dimensional interstellar gas. Tiny clusters of white-hot stars sparkle through. The two sides divided by a deep, dark, turbulent rift. Dramatic sense of vastness. Composition should work as a backdrop: most luminous diffuse glow near X=40% Y=37%, darker at lower right, other areas include real negative space and pockets of near-black sky. Very fine filigree, believable layered cold molecular clouds with thin backlit ionization fronts and curled wisps of gas. Sharp, polished, naturalistic deep-field photography with a filmic dynamic range, very fine details in the dark. Never flat graphic. Entire image is just the astronomical nebula and space. No recognizable figures, shapes, letters, ships, planets, sun disk, black holes, objects, moons, asteroids, mountains, terrain, lens artifacts, interface, graphic elements, branding or text. Borderless and full-bleed.

## web/media/serica.webp

寒绸云。稀薄的绿白色云气在密集的远星前铺展开来。

Create an entirely original high-resolution deep sky astrophotograph, a very wide 16:9 landscape texture for a cinematic hard sci-fi space flight game. Extreme sense of distance and vast celestial scale, delicate faint pinpoints of white starlight at varied intensities scattered in the depth of gas. Translucent luminous pale mint, pearl-white and desaturated green thin veils of interstellar gas flowing from left to right, layered like a loosely folded silk scarf, complex wavy patterns in spectral lime ionization front, soft and ethereal. Dense clusters of faint faraway golden stars can be seen through the transparent chiffon folds. Mostly very dark space with subtle forest-green reflections inside grey blue dust and miniature pale gold milk-white pinpoints. Absolutely no fabric, just interstellar gas. Composition should work as a backdrop: most luminous diffuse glow near X=40% Y=37%, darker at lower right, other areas include real negative space and pockets of near-black sky. Very fine filigree, believable layered cold molecular clouds with thin backlit ionization fronts and curled wisps of gas. Sharp, polished, naturalistic deep-field photography with a filmic dynamic range, very fine details in the dark. Never flat graphic. Entire image is just the astronomical nebula and space. No recognizable figures, shapes, letters, ships, planets, sun disk, black holes, objects, moons, asteroids, mountains, terrain, lens artifacts, interface, graphic elements, branding or text. Borderless and full-bleed.

## web/media/leeway.webp

归帆星域。一个年轻的星团正在吹散土黄色的大片云墙。

Create an entirely original high-resolution deep sky astrophotograph, a very wide 16:9 landscape texture for a cinematic hard sci-fi space flight game. Extreme sense of distance and vast celestial scale, delicate faint pinpoints of white starlight at varied intensities scattered in the depth of gas. The winds from a young compact group of fantastic pale gold stars are blasting a colossal, asymmetrical opening on a long deep gray dust wall. The luminous opening is on the left upper third and wall is strongest in the center. The brightest edges of the dark, sharply sculpted plumes of dust have a glowing champagne and amber yellow rim. The dust fans out in many majestic billowing sheets in a storm of finely structured yellow ochre and desaturated blue-grey gas torn to shreds toward the upper right. Surprising patches of near-black behind, very realistic. Composition should work as a backdrop: most luminous diffuse glow near X=40% Y=37%, darker at lower right, other areas include real negative space and pockets of near-black sky. Very fine filigree, believable layered cold molecular clouds with thin backlit ionization fronts and curled wisps of gas. Sharp, polished, naturalistic deep-field photography with a filmic dynamic range, very fine details in the dark. Never flat graphic. Entire image is just the astronomical nebula and space. No recognizable figures, shapes, letters, ships, planets, sun disk, black holes, objects, moons, asteroids, mountains, terrain, lens artifacts, interface, graphic elements, branding or text. Borderless and full-bleed.

## web/media/crescent.webp

弦月商廊。银蓝色亮边标记出一个破裂气壳的弧度。

Create an entirely original high-resolution deep sky astrophotograph, a very wide 16:9 landscape texture for a cinematic hard sci-fi space flight game. Extreme sense of distance and vast celestial scale, delicate faint pinpoints of white starlight at varied intensities scattered in the depth of gas. A single immense very thin striking bright cyan and azure arcing filament of blue-white gas, rising like a scimitar from the bottom left corner and arcing toward the upper right. An asymmetrical, frayed filament of expanding supernova gas, curving elegantly across a negative space backdrop of very dark, inky Prussian blue. The mint-blue shock front behind is incandescent and wreathed in hundreds of finer white silver filaments with a few rust and violet threads, sculpted and tangled especially at left center. The inside of the arc is almost black with a spray of fine young white stars. Composition should work as a backdrop: most luminous diffuse glow near X=40% Y=37%, darker at lower right, other areas include real negative space and pockets of near-black sky. Very fine filigree, believable layered cold molecular clouds with thin backlit ionization fronts and curled wisps of gas. Sharp, polished, naturalistic deep-field photography with a filmic dynamic range, very fine details in the dark. Never flat graphic. Entire image is just the astronomical nebula and space. No recognizable figures, shapes, letters, ships, planets, sun disk, black holes, objects, moons, asteroids, mountains, terrain, lens artifacts, interface, graphic elements, branding or text. Borderless and full-bleed.

## web/media/umbra.webp

双影星团。两处暗云在紫铜色的余辉前留下苍黑的剪影。

Create an entirely original high-resolution deep sky astrophotograph, a very wide 16:9 landscape texture for a cinematic hard sci-fi space flight game. Extreme sense of distance and vast celestial scale, delicate faint pinpoints of white starlight at varied intensities scattered in the depth of gas. An unsettling, dimly glowing umber and copper and muted plum-purple diffuse emission nebula behind two very prominent asymmetric shape-defining tapestries of dark dust. Like the mysterious massive silhouettes of twin ragged pillars, one towers from the lower left, the other extends down from upper right. A narrow deep illuminated channel of hot pale reddish and lilac starlight winds between them. Long twisting forms, brilliant red hotspots behind fractured edges of the black curtains. Rich purple shadows and dark cool tones dominate, dangerous, desolate. Composition should work as a backdrop: most luminous diffuse glow near X=40% Y=37%, darker at lower right, other areas include real negative space and pockets of near-black sky. Very fine filigree, believable layered cold molecular clouds with thin backlit ionization fronts and curled wisps of gas. Sharp, polished, naturalistic deep-field photography with a filmic dynamic range, very fine details in the dark. Never flat graphic. Entire image is just the astronomical nebula and space. No recognizable figures, shapes, letters, ships, planets, sun disk, black holes, objects, moons, asteroids, mountains, terrain, lens artifacts, interface, graphic elements, branding or text. Borderless and full-bleed.

## 从曙光出发

[航行实录](https://ly0.github.io/starwake/films/orbits/)来自本机游戏的 1920 × 1080 浏览器画面。前一段从曙光出发，按实际航行时间保留了查询、选路、折航和进门。后四段展示曙光 IV-1、药师、回声墓地与烬海。为便于对比，分别用独立测试飞行员在场景内开拍。片中的声音只取自游戏的 Web Audio 输出。视频只收在源码目录里。

复录需要本机浏览器、Playwright、Go、ffmpeg 和 ffprobe。使用空目录保存中间帧，留出至少 4 GB 可用空间。在项目根目录运行下列命令即可生成带章节的录像。

```sh
export SW_TEST_ARTIFACTS="$(mktemp -d)" SW_FILM_WIDTH=1920
for shot in 0 1 2 3 4
do
  node tests/footage.mjs "$shot" || break
done
node tests/montage.mjs "$SW_TEST_ARTIFACTS/orbits.mp4"
```

镜头定位和声音随真实帧时间同步。分镜标题用航行中记录的操作时间生成，跨段有 0.6 秒的淡变。驾驶舱中的目标、星图、轨道与航程指示由客户端直接绘制。空间站、星门、方舟和主舰均能实时绕视。


[五跳航程](https://ly0.github.io/starwake/films/journey/)完整保留了从岚港规划航线到双泽自由港停靠的过程。按浮标计时，五跳用时 97.93 秒。镜头没有切换机位或加速。用下列命令可在独立测试服重录，输出到 `docs/journey.mp4`。每一跳的章节起点取自当次实飞记录，随运行环境略有变化。

```sh
SW_TRIP_RECORDING="$(mktemp -d)" npm run test:sailing
```


## 天体观测镜

[从岚港到信风门](https://ly0.github.io/starwake/films/observatory/)使用游戏内的航点预览。录像期间船留在曙光。镜头从同一个站址看向主星、行星和卫星，再切换到信风门的参考点反向观察。录像只保存在项目源码目录中。用以下命令生成新的分章实录。

```sh
SW_SKY_RECORDING="$(mktemp -d)" node tests/optical-tour.mjs
```

观测镜复用本作的八类表面贴图、区域星云和主星光球纹理。相机使用双精度坐标，将观测方向转换到局部视场。片元着色器用相机光线与球面求交，在数千倍放大时仍保留精确的行星轮廓。以此方式可以分别看到[曙光 III 的夜面](glass-home.jpg)和[从门址看见的日面](glass-reverse.jpg)。背景的 4,095 颗主星按星表坐标投影，星云和银河中的光尘仅作为背景。


## 驾驶舱星表视角

[从岚港飞往信风](https://ly0.github.io/starwake/films/helm/)使用一个新角色，全程通过总览操作。按 V 对准信风门，看到的是远方的方位标记。等折航结束，才能看到本地的三维门体。星表视角沿用观测镜的球面着色，根据主星方向调整船体照明。折航中天体的位置和视直径由当前行程重算。镜头在服务端快照之间平滑移动，剩余里程直接用服务端航行进度。

```sh
SW_HELM_RECORDING="$(mktemp -d)" node tests/helmtour.mjs
```


## 班轮航行

[岚港至月面精炼所](https://ly0.github.io/starwake/films/packets/)在独立测试服录制。初始角色已停靠，携带 12 份星砂矿。拍摄中按界面价格寄出 4 份，出港跟随渡鸥 C000B，再驾驶自己的护卫舰飞往月面精炼所取件。流程从寄件前录到提货后，包含 6 个章节。画面 1920×1080，浏览器共捕获 3,590 帧，时长约 60 秒，按时间戳输出为每秒 60 帧。声音取自该次游戏的 Web Audio 节点。

[跟拍](liner-close.jpg)使用已有的泊潮级货船三维模型。商船航向取两端的星表坐标差，航区内运动投影到本地飞行平面。尾焰随离港、校准和靠港变化。交接时在最后一个实体位置绘制[短暂的尾迹](liner-wake.jpg)。镜头可保留近一秒的离场视野，按 R 可直接回到本舰。星港中穿梭的小艇为装饰性飞行，只有服务端同步的船有班号和航程。

```sh
SW_LINER_RECORDING="$(mktemp -d)" node tests/linefilm.mjs
```


## 舰船与设施俯视图

[模型图谱](projections.jpg)含 17 艘舰船、13 类空间站、5 种地标和 3 级星门。运行 `npm run art:plan` 使用 Three.js 的正交相机从上方渲染现有三维模型，写入 `web/media/plan/`。使用本地样本，不拉取在线素材。工具会检查边缘是否被裁掉。设置 `SW_TEST_ARTIFACTS` 可指定图谱预览图的输出目录。

近场图使用与外景共享的建筑偏移、尺寸和安装角。舰船板根据图鉴长度缩放，转向采用近一秒内有效位移推得的航向。静止时使用默认朝向。俯视图是标准涂装，不显示舰体的实时材质变化。远处的星表图不绘制交通。

使用独立角色录制轨道与门区实机视频，需要 Chrome 和 FFmpeg。脚本沿用驾驶舱控制与收到的快照，保留完整航程和游戏声音。会写入 `docs/nearspace.mp4`。

```sh
SW_LOCAL_RECORDING="$(mktemp -d)" node tests/planetour.mjs
```


## 空间站舷窗与作业区

机库是浏览器内实时绘制的三维场景。玩家舰船沿用飞行模型、涂装与设备。泊位按目录中的舰体全长分为 180、220、350、500 与 720 米五档。机库按对应泊位的单位出图，所以换乘大舰时工位和机位也会变。起重臂、作业器械及小交通只在机库内显示。

- [货运栈桥](pier-crane.jpg)读取服务端时刻表。主星港有三班滚动电子牌，吊装动作是环境动画。
- [月面精炼所](pier-refinery.jpg)与[远洋船坞](pier-assembly.jpg)有不同的生产线。光照、飞溅和焊接火花由工位产生。
- [低温储库](pier-ice.jpg)使用带深度遮挡的冷凝雾。[能源站](pier-generator.jpg)的三段感应鼓共用一根轴。
- [轨道学宫](pier-dial.jpg)的仪器取本星系行星和门址的方位，按对数半径摆放，一起转动以展示星系结构。
- 观景通道采用单独的取景方向，朝向本站母体受光边缘。与天体观测镜共用半径、视线、日照向量及地表材质。窗内只计算这颗行星或卫星与区域天幕。观测其他天体与遮挡关系可使用天体观测镜。

使用独立角色从岚港换到远洋船坞，再从船坞前往最近的星门。命令需要 Chrome 和 FFmpeg，录制游戏自身的声音与画面并写入 [piers.mp4](https://ly0.github.io/starwake/films/piers/)。

```sh
SW_PIER_RECORDING="$(mktemp -d)" node tests/piertour.mjs
```


## 三维轨道图

[信风门的行星](spin-gate.jpg)、[月面精炼所](spin-moon.jpg)和[气态巨行星](spin-giant.jpg)共用天体观测镜的球面材质、地轴和主星方向，独立使用正交投影。近景只计算落在视口里的像素。缺少 WebGL 2 时，轨道图用球面简图与分前后绘制的环弧。

[俯看星环](equator-gate-rings.jpg)时，环带与球面共用倾角、受光面和遮挡关系。侧视时，环面投影压成一条线。图上按光学深度加粗环带，只采样屏内的径向范围。从行星中心的局部坐标计算[环距](scale.md#看清星环旁的站与门)，避免在几百亿公里的主星坐标上直接做单精度差分。

运行 `npm run test:equators` 可以核对 5,961 个航标、六种视口和两种测距栏状态下的端点投影。另从 WebGL 和二维画布分别读回 25 组视角与裁剪条件下的像素，和独立求交结果比较。浏览器用实际星图搜索检查航标选择、视角切换、放大、缩小和触屏尺寸。地图的几何和测距可以独立运行。

轨道线按三维参考圆投影。先计算视口边缘与圆弧的交点，再对可见区间细分。观察方向穿过轨道平面时，椭圆会压缩成直线。前半圈可以投到球体前方，后半圈被球体挡住。设施转到背面时保留可选标记，标注遮挡。主视图、观测镜和轨道图均从相同天体坐标出发。

用 `npm run test:armillary` 检查材料昼夜、截断球缘、相同投影重复绘制、重叠航点、键鼠转动、窄屏和跨尺度操作。用 `node tests/orbitalframe.mjs` 检查每个参考圆和所有航点对。源码目录下用 `SW_SPIN_RECORDING=/tmp/starwake-orbits node tests/spinfilm.mjs` 重新录制[从泊位量到外圈星门](https://ly0.github.io/starwake/films/armillary/)。该命令会更新源码中的同名视频，发行包只附静帧。

## 从设施模型到星座

[航线巡览实录](https://ly0.github.io/starwake/films/voyage/)取自独立的本机游戏。航线从曙光岚港出发，依次展示母行星、出发门、信风的接收门、当地港口和星座。镜头共用驾驶舱的设施几何体、材质、朝向和定位偏移，以及观测器的行星表面。远景中的星、行星和航点会放大为图标。失去 WebGL 时改用带提示的正射俯视图。

主星的坐标轴与行星系及局部的坐标轴平行。变换时先相减同级坐标，再合并各层的相对位移，以免跨光年的大数吞掉港口附近的小位移。转场用两幅图共有的航点作参考，让该点在屏幕上沿直线移动，同时以对数插值改变视野宽度。星座视野根据固定星表投影挑选成员分离清晰的初始视角，不移动主星。

从源码目录可复测距离和重新录制。需要本机 Chrome、Playwright、FFmpeg 与正常工作的 WebGL。

```sh
node tests/lightyear.mjs
npm run test:voyage
SW_VOYAGE_RECORDING="$(mktemp -d)" node tests/voyagefilm.mjs
```

## 星门对侧投影

从接收门的星表坐标投向其母行星。深空门改用主星作为镜头中心。由目标半视角反求投影视场，沿用天体观测器的地表、光照方向与星空。黑洞的吸积盘与广角星空共用[薄盘光线追踪](lensing.md)。亮带、等离子体和脉冲星光束按艺术设计表现运动。门前的光束从实际门环延伸至舰船的三维位置，玩家中止接近时随指令停止。

从源码复核 11,088 个方向并录制 [曙光至信风实飞](https://ly0.github.io/starwake/films/relay/) 需要本机 Chrome、Playwright、FFmpeg 和 WebGL。录制脚本启动独立服务和临时角色，只采集该网页输出的画面与音频。

```sh
npm run test:relay
SW_RELAY_RECORDING="$(mktemp -d)" node tests/relayflight.mjs
```

## 环城、双温室和深空观测台

星港从外部能看出主要用途。首府保留各区的代表建筑。其它中心港按致密天体、航线末端、多通道枢纽、低安和一般地区的顺序选型。附属港按服务类型选型。三维模型只改变建筑形态，未更改服务目录、星表坐标或停靠条件。

| 建筑外景 | 配置 | 数量 | 外壳最长跨度 |
| --- | --- | ---: | ---: |
| [环城](terminal-0.jpg) | 圆环住区、轴端航务塔 | 352 | 5,509 m |
| [生命舱](terminal-1.jpg) | 多舱供气、空桥 | 219 | 4,483 m |
| [熔炉群](terminal-2.jpg) | 矿石转运、月面精炼 | 4,653 | 5,154 m |
| [双温室](terminal-3.jpg) | 两圈生态舱、向内布置的育种槽 | 221 | 5,283 m |
| [晶格阵列](terminal-4.jpg) | 六边形集光镜 | 451 | 5,214 m |
| [飞翼转运港](terminal-5.jpg) | 多线中转站的双栈桥 | 397 | 5,825 m |
| [天球讲堂](terminal-6.jpg) | 轨道学宫的观测厅与经圈 | 16 | 4,918 m |
| [向阳电场](terminal-7.jpg) | 能源站的双侧集能翼、隔热罩 | 811 | 5,813 m |
| [霜柱冰库](terminal-8.jpg) | 低温货物分罐保存 | 2,185 | 4,843 m |
| [长坞](terminal-9.jpg) | 主梁、贯穿船台和起重轨 | 3,554 | 5,519 m |
| [岩脊哨港](terminal-10.jpg) | 装甲隔舱、护墙 | 1,357 | 4,861 m |
| [风帆驿](terminal-11.jpg) | 航线末端的集能帆 | 159 | 4,854 m |
| [引潮观测台](terminal-12.jpg) | 黑洞、脉冲星附近的三座接收阵列 | 383 | 4,587 m |

同一设施在出港、[星表投影](caliper-dawn.jpg)和航线巡览中使用同一模型与安装角。检视时提供柔和补光，站外会受到当地恒星照明和尘埃的影响。模型由米制部件组装，楼体、吊臂、管道、灯具分别装入材质批次，组合体带独立朝向。光照烘焙前先变换顶点，保留小构件的空间关系。舰台最多保留三套近期使用的空间站硬质外壳，交通单独复用。

[设施检视](scale.md#用本舰全长量空间站)的标尺从不透明外壳计算，不计入灯光晕、粒子与航道。离线生成三维凸包，检视时沿当前视线投影支撑顶点求取宽高。模型的最长跨度是最长空间弦。检视背景为星域色彩参考，测量天体方位请用天体观测仪。

浏览器可播放[航线上的建筑](https://ly0.github.io/starwake/films/towers/)。录制从岚港出发，检视曙光六座港、长夜之冠门、信风门、对侧门和转运港，返回后舰船还留在原处。录入 3,018 帧，13 个章节。要重建模型尺寸与俯视图并用独立角色复测，可从源码目录运行

```sh
node tools/envelope.mjs
npm run art:plan
npm run test:harbours
SW_YARD_RECORDING="$(mktemp -d)" node tests/portfilm.mjs
```


## 从门址到建筑

[从岚港望向信风门](https://ly0.github.io/starwake/films/parallax/)演示一次固定星历观测。「星表重建」在当前航标和设施安装点之间建立视线，按本地建筑的姿态和朝向计算。显示区的短边决定 60° 基准视场，数值为理想几何投影，不含望远镜衍射、曝光、散射或航班信息。太远时只显示固定大小的信标。放大途中按视角正切的对数插值，运动偏好为减少动态效果时直接切换。

星体间的位移以千米双精度计算。刚性网格始终留在设施局部空间。镜头把偏轴透视矩阵应用于可见区域，保留门体前后不同位置的深度差。光晕和粒子不参与角宽与角高测量。前景天体遮挡分两步处理。用建筑的包围球和凸包筛掉全遮挡与完全可见的情形，对掠过边缘的建筑将球面切锥投到局部切平面，沿[解析轮廓](resolution-limb-sun.jpg)裁剪网格。低配设备可以按相同视角显示[外壳轮廓](resolution-plan-detail.jpg)。

在项目目录运行 `npm run test:baseline` 可核对视线分类、外壳投影、切锥裁剪、浏览器像素、无 WebGL 轮廓与[竖屏](resolution-small375.jpg)及[横屏](resolution-compact.jpg)操作。用 `SW_FOCUS_RECORDING=临时目录 node tests/deepfocus.mjs` 可从新角色开始录制观测过程，需安装 FFmpeg。


## 折航测距与航程回看

[岚港到信风门的最后一百万公里](https://ly0.github.io/starwake/films/course/)从岚港的总览出发，先预览卫星另一侧的港口，再实飞到门前。抵达后打开航行日志，分别回看出发、飞行和入场。真实航行过程中切换过等比图和压缩图，日志里的近景按归一化航程重绘。

- 里程尺沿两地的三维连线展开。星图和里程尺上的行星、卫星参考轨道都经过同一组星表坐标。短距离或两端高差很大时，读数仍然取完整的三维直距。
- 观测窗口以航线上的计算位置为原点。镜头朝向选择的天体，使用同一套球面着色和照明。自动取景会动态改变视场。锁定倍率可直接比较各处的视直径。导航标记始终指向航标坐标，夹角来自目标方向与画面视轴。
- 折航截面是通过航线与天体球心的平面，标出最近点、入界和出界。图中的同心虚线和斜线用于表示几何区域，不代表地质结构。服务器只负责实际航行进度与到达，回看用连续曲线在服务器的时间刻度之间取样。

运行 `npm run test:course` 检查里程、截面、抵达时间、实飞位置、视场、缩放与回看。运行 `SW_COURSE_RECORDING=临时目录 node tests/coursefilm.mjs` 可重新录制这一段，需安装 FFmpeg。


## 飞行中可见的天体

[从岚港外飞抵深空的 75 秒实机画面](https://ly0.github.io/starwake/films/daybreak/)沿用游戏默认镜头。前两次通过右键行星选择航点，后两次通过总览飞向星门。按 H 收起驾驶舱，只隐藏界面。录制使用临时角色，画面和混音都取自游戏。

[岚港](dawn-harbour-bare.jpg)　·　[接近天梯](dawn-1-p86.jpg)　·　[月面精炼所](dawn-18-bare.jpg)　·　[高轨星门](dawn-34-bare.jpg)　·　[深空门](dawn-35-bare.jpg)

航点附近的球面由星表坐标和天体半径确定。相机使用偏心透视投影，给总览、仪表和船体让出空间。电影镜头在取景时对星表天体施加同一旋转，保留角间距、视直径和明暗面。航段内按里程更新观察点。天体遮挡先在双精度坐标中筛选，再由着色器逐像素计算接触点。折航光幕在天体之后、舰船之前合成。低轨、滑跃和星门传送的显示均不改变航行指令。

[冰脉转运架](orbital-ice.jpg)外能看见赤道环带的阴影。[远洋船坞](orbital-night.jpg)在巨行星的暗面，[凝霜冰库](orbital-sun.jpg)旁则是一颗熔岩卫星。远方天体如果完全在另一颗行星或卫星后面，电影镜头不会将其移到一旁。对照[星表视角](globe-aligned.jpg)和[普通飞行时的精炼所](globe-refinery.jpg)，可以看出视直径与相机朝向的区别。

黑洞的光路按非旋转球对称模型积分。吸积盘纹理、星云曝光、行星光晕和环带属于艺术表现。电影镜头将紧致天体的引力透镜放大，星表视角按星表给定的影区半径计算。照亮船体的补光兼顾可读性。主星辐射、反射和气体流动没有做流体或辐射输运模拟。星表天体的位置取固定历元。此段早期录像采用航标坐标，当前版本还支持按本地舰位观测。早期版本的实机截图和录像保留了旧版取景。

运行 `npm run test:exterior` 可以复核 115,712 处航标、29 个视角的显卡遮挡、桌面右键与触屏选取、过门前停船以及从岚港到深空的实际航行。显卡检查向相同的天体层分别提供黑白背景，独立反投影并检查球面内和空白处。边界抗锯齿、大气和环带的过渡带单独统计。运行 `SW_DAYBREAK=临时目录 node tests/daybreak.mjs` 可重新录制，需安装 FFmpeg。

## 同一座星门的两次进场

[连续实飞](https://ly0.github.io/starwake/films/approaches/)使用一名试飞员，1920 × 1080，九个章节。从岚港到信风门两次都跨过 11.55 AU，第一趟停在 [20 公里](final-far-clear.jpg)，第二趟停在 [2 公里](final-near-clear.jpg)。两张图的船体、门环和天体半径相同。第二次的自动镜头会向上看门洞，略向后移，给高出通行点的门体留出画面。门洞内是接收端的光学投影。

[落点图](final-near-plan.jpg)以设施的通行点或停靠信标为原点。空间站主体有固定偏移，信标在结构外。俯视图旋转整张局部平面，使进场线水平，同时保留设施朝向和落点相对于设施的方位。沿下方标尺量到信标的距离，不能用飞船和结构外观之间的空隙代替。飞行指令和录制步骤见 `tests/arrivalfilm.mjs`。用 `SW_LANDING=临时目录 node tests/arrivalfilm.mjs` 可重新录制并覆盖本段影片。

## 月缘之后的星门

[鹿鸣草甸实飞录像](https://ly0.github.io/starwake/films/umbra/)从中心港开始，先飞 2.14 AU 到 IV-1 的凝霜冰库，再飞 4.62 AU 到流萤塔门。观测镜内的实体为本地星表重建。第 48 秒左右，持续接近冰库的舰船看到了远方的星门信标。门与站的距离没有缩短到本地飞行尺度。录像来自独立试飞角色，未调整游戏速度。操作脚本为 `tests/umbrafilm.mjs`。

[本舰](shadow-night.jpg)与[航标](shadow-fixed.jpg)的轮廓采用同一组天体半径。在大倍率下，单精度浮点数很难区分视场内各像素在巨大前景圆盘的哪一侧。观测镜先用双精度求出中央射线到切线的差量，再把方向在镜头切平面展开，逐像素判定。虚线标出另一视点下的同一球面。

岩质、冰封、荒漠和熔岩天体有程序化近景起伏。地形以公里为单位，位置固定在天体表面，细节尺度按投影分辨率过滤。地形在基准球面内表现高低和遮蔽，导航、轮廓和遮挡统计均以基准球面为准。门体近距离自动取景对三类门架分别计算投影。门环中心与通行中心共用三维坐标。进门和离门光迹沿用服务器报告的高度。手动拖动和缩放仍可让物体移出画面。

## 同一颗星的两条视线

[实飞](https://ly0.github.io/starwake/films/meridian/)从曙光 III 的[岚港](meridian-port.jpg)出发，抵达 39.71 AU 外的[长夜之冠门](meridian-outer.jpg)。两端都在曙光星系内。观测镜里的青色和金色分别指当前目标与参照，菱形标本地设施，圆圈标天体。

- 星图航线取两颗主星中心之差。寻星镜、门内星光和观测镜从这条向量中减掉观测点的日心位置。两端相距非常远时，先求坐标差，再从光年折算为公里。近场位移单独保留。宽视场背景中的星点纹理在进入航区时更新，镜内测角跟随观测点或服务器的舰船位置。
- [双视点](sun-two-skies.jpg)采用共同的相机方向和视场。主图用角度放大视差，虚线标记来自星表的遮挡位置。两个小窗在同一个 WebGL 上下文中分别渲染，绘制不同航点的本地行星、卫星、主星和相同的远方星空。行星遮挡独立判定。参照放在主星中心时仅画几何方向。
- 普通星点转为可分辨的光球时移除原来的点光源。按星表半径重建七类主星，双星以等效光球显示。黑洞阴影按星表尺寸投影，吸积盘的交点和频移随视线计算。气体纹理和脉冲星喷流为艺术模型。较远的致密星采用更小的视场下限。图像没有对侧空间站活动、玩家位置和实时情报。
- `node tests/stardistance.mjs --sweep` 使用独立的导航坐标与球体求交，检查 115,712 处航点和 316,296 条直连主星的光线。39,612 条中心线穿过本地天体。直接取两主星连线会有 9 条遮挡判定不同，方向偏差中位数 6.78 角秒，最大 9.50 角分。固定星历下不计算光行差、引力偏折或天体随时间的运动。
- `node tests/limbpixels.mjs` 先从实际着色器回读内部不透明度，再让同一着色器输出不含眩光的投影遮罩。11 个主星样本覆盖七类发光体，排除距边缘 0.09 像素内的点后，比较 976,403 个像素。此测试校验几何投影，不验证光谱和辐射物理。

## 逐公里预览落点

- [落点视野](lane-plan.jpg)按同一试飞员的进场方向逐公里生成星空。进场图、光学预览和航行日志都使用公共星历。预览仅绘制观测目标和相关天体，无法提前看到目标航区的舰船。小型卫星的大气边辉按半径限制，几何遮挡采用基准球面，空间站和星门另对结构轮廓做裁切。
- 在项目根目录用 `npm run test:horizon` 复核。参考进场方向覆盖 26,294 座设施、2,618,312 个可选落点、78,862,525 条视线。1,442 座设施有至少一个目标随落点改变遮挡状态。上述统计只对应固定的参考方向。单独的浏览器测试会计算三次飞行的实测坐标，并检验保存的记录。
- 安装 FFmpeg 后，设置 `SW_HORIZON` 为新的录制目录再运行 `node tests/dropflight.mjs`，即可生成带八个章节的影片 `docs/horizon.mp4`，只使用隔离的试飞角色。


## 两次观测的星图

双点测距的航路层使用本星系轨道、测点与两条视线的三维投影。视差层按共同角比例投影星心，十字标便于选取。星面层按两处视线在相同视场下分别重建光球与遮挡。可打开各测点的观测镜单独放大。离线绘图和关闭 WebGL 时提供轮廓图。界面和归档读数见[实飞说明](scale.md#两座星门和一颗主星)。


## 星门接收与离场

门前的光束由接近中的舰船和门环共同确定。接收侧的光流由真实运行时的航标、门环高度和 12 km 落点构造。自定义网格和着色器绘制波面、流丝及余光，镜头沿当前视线转到侧面。每张航图使用自己的三维坐标，客户端不会让飞行员或目标提前出现在另一侧。声音由 Web Audio 合成，随音效音量控制。[进场](path-0-sheath.jpg)　·　[接收](path-0-180.jpg)


### 门区中的旁观视角

[曙光 VI 的星门实录](https://ly0.github.io/starwake/films/traffic/)取自浏览器的实时画面与游戏音轨。观察者在一座门旁等待，第二名测试飞行员驾驶独立的船往返信风。T0003 班轮遵循公开的服务器时刻表。摄影机沿接收区或班轮航道取景，班轮实际抵达时才允许跟随。

其他舰船的光迹由三维曲面构成，初始切线平行于门环的法线，末端落在服务器确认的本地位置。暖色脉冲向门内收拢，青色脉冲向接收点传播。透光的表面受船体与实体构件遮挡。渲染器同时绘制至多 32 条光迹，每条持续约 1.6 秒。观察面板开启时，在现有效果声道内播放两种短促的音型，连续通行时会合并提示。

在项目根目录执行 `npm run test:witness` 复核。若要重新录制，设置 `SW_WITNESS` 为新的录制目录并运行 `node tests/trafficfilm.mjs`。录制前会等候实际班次，采用隔离角色与临时服务端，保存七章连续实飞视频。再生影片需要 FFmpeg。


## web/media/regatta.webp

折光杯的报名页。构图以本作巡光者模型 `web/media/hulls/0.webp` 和月影航程实景 `docs/moon-gate.jpg` 为参考，作为赛事宣传插画使用。

Use these two original assets of our game Starwake as design references. Create a new extremely wide cinematic 2.7:1 banner promotional illustration for the orbital regatta event in our original science fiction MMO, with NO text, NO image border or UI. A dramatic high-velocity photograph in space, racing above a sunlit electric petrol-blue planetary limb, photorealistic miniatures and needle-sharp hard-surface starship hulls. Mostly dark empty midnight navy and atmospheric streaks in LEFT 45% where designers will overlay words later; place all recognizable subjects on the RIGHT half across the CENTER HORIZONTAL BAND of this picture so it crops to an ultra-wide masthead. A large silvery-white arrow-like frigate faithful to the first reference model (orange ceramic panel markings, crisp detailed metallic panel seams and carbon heatshields, two recessed cyan exhausts) sweeps toward the right from x50 to x83, seen from the rear port quarter tilted to show its ventral fins in a dynamic glancing light. A single large circular jumpgate at x84 in the mid distance with stacked titanium fins and a thin glowing ice-blue inner rim as in the second reference. The gate is a monumental destination dwarfing a second very small chasing competitor. Two thin curved ion wakes trailing towards the far left edge echo the arc of the planet. Luminous warm amber rim light and deep turquoise-blue shadows with golden sun glint through the gate, a few pinprick stars and dim dust. Art direction of high-end cinematic spacecraft tabletop photography. Convey speed through composition and smooth moving streaks, with the closer ship itself precisely in focus. Modest glows. Visually striking, asymmetrical. No person, no logos, no digits, no flags, no typography or HUD. A single scene, maximum width.

## 三类门架与通行灯

[座内双弧](portal-0-front.jpg)、[跨星座六翼](portal-1-front.jpg)、[跨星域双层](portal-2-front.jpg)以局部门心为原点，先按米建模，再套用各级门架固定的尺寸系数。翼根检修筒、热控片、斜撑和第二道桁架随主体一起进入实体网格。烘焙深度图会根据外壳半径扩大投影范围，避免翼尖裁影。三个模型分别含 22,642、37,826、41,154 个三角形。每座门架本身使用四次绘制调用，对侧投影和其他过门特效另计。

- 门环内使用对侧航区的星历。烬海门的[观测卡](portal-1-desk.jpg)同时显示曙光 VII 高轨和烬海 VII 氨云行星。居中展示天体时采用独立视场，画面大小不代表此处目视角度。
- 流动灯沿门架上的线路按由内到外的位置编址，复用原有点光层。接近时由外向内亮起，完成过门后两侧各有一次方向相反的脉冲。多人同时穿过时按方向分别取最近一次有效纪录。过门记录、到达地点和接入距离来自服务端。
- 网格源码在 `web/architecture.js` 和 `web/relayworks.js`。修改刚性结构后运行 `node tools/envelope.mjs`，再用 `SW_ONLY_GATES=1 node tools/ship/projections.mjs` 重绘近场图中的三张俯视图。尺寸检查与三次实飞见 `npm run test:portals`。
- [三座门实录](https://ly0.github.io/starwake/films/threelights/)使用独立的本地服务器和真实客户端，包含七段章节。设置 `SW_THREE_GATES` 为新的工作目录并运行 `node tests/threegates.mjs` 可覆盖该录像。需要 Chrome 和 FFmpeg。


## 同一片星空

[从燧海到黑曜柱](https://ly0.github.io/starwake/films/intertide/)沿曙光、信风、北极滨连飞两个星际航段。每片星云有独立的三维中心和尺度。驾驶舱、观测镜和过门镜头以同一套坐标算天球方向和张角。穿越 61.77 AU，远处的星云几乎不动。穿过星门抵达下一颗恒星附近后，可以在[视差对照窗](scale.md#从燧海到黑曜柱)比较它在天空里移动了多少。星云的纹理由固定图像提供，远景采用球面投影，内部没有体积模拟。

## web/media/intertide.webp

海雾层。两条较暗的星际尘埃带偏离银河盘面。倾斜观察星系时，极区仍能看见微光，主星和行星保留各自的遮挡。

Original, ultra-wide cinematic astronomical deep sky texture plate for a sophisticated space flight simulator. Make an extremely wide horizontal 3:1 or 2.5:1 image. Full-bleed, observational deep space astrophotography, immersive view FROM INSIDE a huge diffuse high latitude molecular cloud, enormously dimensional soft filigree. A very intricate diaphanous and translucent web of wispy dark dust and faint scattered blue starlight in the interstellar medium. Form a broad sinuous broken horse-shoe of smoke-like faint silver-blue cirrus with cobalt, misty petrol blue and a few localized faint rusty sienna warm dust veins wrapping an asymmetrical dark space. Broad free dark negative space with a faint detailed dark grain over the ENTIRE frame, very muted silver-blue and desaturated bronze, distant micro stars like pinpricks placed only sparsely. Pockets of faint warm glow mixed with the blue. Vast delicate whorls of turbulent fractal dust at many scales, sharp natural thin tendrils curved diagonally, realistic physics, superb subtlety, mysterious, a sense of enormous scale. A photographic mosaic made of 100s of long exposures with very subtle illumination. Exposure low, preserve deep midnight-blue velvet blacks, medium contrast visibly textured faint glowing clouds mainly in the mid third, visible secondary details in dark areas. The dust must fade into very dark blue-black before the edges, in particular the upper and lower 12 percent and far left and right must fade gently to extremely dark almost black. This is the subtle background beneath bold rendered foreground objects. No bright or blown out stars, no center flare, no sun, no bright core, no Milky Way band. Avoid terrestrial clouds, landscape, planet, ships, geometry, text, border or watermark. No artificial neon colours. Authentic detailed deep-field astronomy.

## 高轨换门

[孤灯双门](https://ly0.github.io/starwake/films/gatelight/)从孤灯之冠的中心港出发。第 26 秒，镜头切到航线侧方。两座门与行星球心确定一个平面。以航向、平面法向及二者的叉积构成局部坐标系，整体旋转星空与镜头。飞船前进时，行星在画面中从前方移动到后方。行星角直径和照明取自当前船位，视线仍能同时看到星空和卫星。手动控制、星表观测和系统减弱动态效果均会保留原镜头。

沿同一行星的两门飞行时，最高航速上限为两门间距除以 1.92 秒，航段时长仍从船体参数和航程计算。服务端应答器、飞行标尺、观测镜与船外镜头共享沿航线的位置曲线。运行 `node tests/twinorbit.mjs` 可比较全部 3,302 个方向在每个服务端时间点的三维位置，检查视角旋转和行星净空。

[回到航行示例](scale.md#孤灯双门)

## 礁鲸与倾斜的矿带

![IM-24 两侧采集臂工作，矿屑沿两道光束回流](dredger-ice-clear.jpg)

[礁鲸](../tools/ship/hangar/Dredger.blend)长 382 米，双臂连接前端采集环，侧面两组矿斗以积载灯显示进度。远景网格 8,260 个三角面，检视用网格 91,860 个。船体用 Blender 脚本 `tools/ship/flotilla.py` 制作。`web/dredge.js` 按服务端的作业状态和目标，把两侧采集臂连接到同一条矿脉。采满后关闭光束，推进器重新亮起。

[环带](field-ice-clear.jpg)由程序在三维空间铺出。可采节点的坐标由服务端提供，碎岩、岩屑和薄尘用于交代尺度与视差。薄尘沿矿带倾角散开，总览中的矿脉均可选中并接近。轨道图、战术图和总览均使用同一套航区地址。参见[矿区实飞](minerals.md)。


## 港外与门前的两位观察者

[两端](https://ly0.github.io/starwake/films/lookout/)用同一台隔离服务器上的三名临时飞行员记录一次飞行。出发舰沿曙光 III 到曙光 VI 的航迹前进，另两艘始终留在原处。剪辑点按三个浏览器共同的时钟取样，画面和声音都来自选中视角。镜头切到门区时，出发舰尚未抵达。片尾回到初始港区查看两处的距离。

![曙光 III 附近一次折航的离场](lookout-depart.jpg)

飞船离开时，渲染器在最后一个本地位置画一道沿舰首方向收窄的光带。波纹围绕实际离场方向展开。抵达时从落点向来向反推尾迹。两种波纹都经过近场深度测试。观察者在 [V 或 Shift+V](lookout.md) 下可以短暂看见余光。飞船已离开后，镜头不会沿用一个可选的本地目标。

星门内圈用对侧的星空和行星材质，读数仍采用本地的目标坐标。定向或校准时，主视图和折航小图会预先解码两端的表面，并按各自的相机与照明绘制。两套 WebGL 上下文可以共用已解码的位图，直到最后一个使用者释放它。另有兼容普通图片的加载路径。

在同一台开发机，每个浏览器窗口 1920 × 1080、设备比例 1，三视角同时运行。一次未录像的复测中，发船者离场时的动画帧间隔从 93 ms 降到 36 ms，整段的最高值为 43 ms。两个观察者的最高值为 25 ms 和 28 ms。统计区间从组队就绪到抵达后的名册复查，排除开场加载。机器负载、驱动、浏览器和录制本身都会影响结果。

- `npm run test:formation` 检查观察事件、全星表舰队距离、同一局内的相对位置、纹理读取和不同画质的实飞。
- `SW_LOOKOUT_PROFILE=1 node tests/foldfilm.mjs` 记录三名飞行员的动画帧间隔和较长的浏览器任务。要查看函数采样，可将变量改为 `probe`，会额外记录出发者和港外观察者的调用位置和耗时。
- `SW_LOOKOUT_FILM=临时目录 node tests/foldfilm.mjs` 用 FFmpeg 重新录制并生成 `docs/lookout.mp4`。需预留约 3 GB 临时文件空间。仅捕获试飞页面的帧和 Web Audio 混音。

## 门心、接收面与近看舰船

同一座星门的通行判定、发光圆盘、接收面和[测距视角](receiving.md)共用门心。外景使用航行坐标的东向、高度、南向三轴。门环的法向量取两个星系实际门址的连线。模型围绕门心旋转，通行半径为 2.5 km，来船距门心 12 km。空间站的停靠点另设在主结构外。早期录像保留了门环的旧高度。

- **来船 → 近看** 按当前镜头、有效画幅和舰体姿态投影，求出能容纳刚性部件的最小观察距离，再给画面留边。分段包围盒由实体和灯光网格计算并共享，尾焰与保护光晕可以伸出画幅。
- **门距** 使用门心和所选来船确定竖直截面。青色圆随轨道相机投影，在斜视下会变成椭圆。沿测线每公里有一条短刻度，长刻度每 3 km 一条，画幅过小时省略。全景、近看和门距均可用拖动或滚轮调整。
- 本地舰船按实际镜头的投影长度分配精细模型。至少 108 个 CSS 像素时可切换，低于 74 像素时回到远景。同时至多选六艘外部舰船，主动跟踪的目标优先。低功耗模式仅保留明确跟踪对象的精细表面。折航中的同行编队和港务背景交通各自独立绘制。
- `npm run test:shipfocus` 检查多目标取景、镜头偏移、两档模型、涂装、推进器和门距截面。`node tests/pilotspace.mjs` 按星表逐门安装三类门架，检查圆盘中心与出入口坐标及朝向。

## 从门架侧面看过门

[岚港到凝霜冰库](https://ly0.github.io/starwake/films/along-the-axis/)的中间一段来自两个隔离客户端。出发端和接收端都按同一台电脑的时钟取帧。剪辑仅裁掉左右两侧并排显示，叠加两端说明，沿用左侧观察者的游戏音轨。两位观察者各自的星门记录在同一服务端步确认交接。

![曙光星系的烬海门与本地行星](gantry-orbit.jpg)

- 门轴取两端门心的三维坐标差。每端有两层离子流，束长 2.41 km。侧看可见，正面淡出。门环和光带共用同一组通行时刻，出、入两个方向可以同时点亮。
- 默认落在门前 7.8 km。镜头按舰船模型的支撑点和门架的实际轮廓求视角、机距和画面中心。横屏容得下时可以把两个主体分放两侧。竖屏则留出上下间隔。只调整镜头，实际舰位仍由服务端报告。信息卡会避让门架、舰船和操作面板，极近距离没有空位时优先保留操作入口。
- 可在项目目录运行 `npm run test:aperture`，检查 11,088 座星门的正反轴向、三种门架、八种玩家船型、窗口旋转、重新进入、手动接管、三人同服和两端记录。全星表的几何抽检使用标准进场与指定舰型和屏幕，曙光另外覆盖全部船型和四种朝向。自选落点和自由拖动可能只看到局部。
- 在有浏览器和 FFmpeg 的开发环境运行 `SW_PAIR_FILM=/tmp/starwake-axis node tests/axisfilm.mjs` 可重录。请选一个空的临时目录。脚本会新建隔离服务、三个角色和实飞素材，成功后更新 `docs/along-the-axis.mp4`。录制与编码需数 GB 空闲空间。

[回到航线说明](scale.md#从岚港飞到凝霜冰库)


## 行星反照光

**0.396.1**　看[鹿鸣井 II-1 月面精炼所](albedo-snow.jpg)背光面的冷色，再看[朝雾盆地 VIII 高轨的龙骨岛星门](albedo-frost.jpg)。前者的反光主要来自冰封卫星，后者主要来自冰封行星。在[曙光星系的长夜之冠星门](albedo-deep.jpg)，附近天体占据的立体角很小，合计反照光已低于显示下限。可用[站门对照](scale.md#站门对照)查看同一颗天体在两个航标处的贡献。

- 观测器把每颗行星或卫星当作均匀的漫反射球，八种地表各用一个设计的反射率。恒星来光按平行入射近似。立体角、可见球冠和昼夜分界按观测点的坐标算，近轨时保留透视缩短。光线遮住或天体表面出现投影时，改用 28 × 48 个等投影面积采样单元。星环散射、多次反射和地表镜面高光未计入。黑洞星系不提供这种光源。
- 「反照光」将正对该天体的平面所收的辐照度，除以同地点正对无遮挡恒星的辐照度。当天体远离观测者，反射率取 1、入射强度取当地基准时，比例趋于 `(2/3) × (R/d)² × Φ(α)`。这里 R 是半径，d 是到球心的距离，α 是相位角。远场的 Φ 采用 [Mislis 等文中的朗伯相位函数](https://www.aanda.org/articles/aa/pdf/2012/02/aa16711-11.pdf#page=3) 作交叉检查。真实的例子可参见 NASA 的[地照](https://science.nasa.gov/earth/earth-observatory/earthshine-83782/)。
- 在[驾驶舱](albedo-quay.jpg)中，将各反射源的方向矩合成一束补光，用地表色和恒星光谱调色，压缩亮度后作用于舰体、港区和门架。合成照度低于当地直射光的 0.00001% 时，这束补光完全淡出。舰船按所在位置取光，空间站和星门各用自己的固定航标。比如鹿鸣井 II-1 的精炼所收到的反照光约为当地无遮挡直射光的 **34.44%**。飞船离开时，舰身的反光会变，精炼所仍按原地的方位和强度受光。采能、战斗和通行仍按服务端原有规则执行。
- 运行 `npm run test:planetshine`。独立球面积分核对 99 组相位和距离，另一项检查覆盖 251 道投影下的 64,256 个采样点。浏览器测试在 8 个实景中固定机位和时间，分别检查舰船一侧、站门一侧及两者合计的反光。恢复照明后逐像素比对原画面。另用同一名飞行员在曙光 III 与 VI 之间[实飞](https://ly0.github.io/starwake/films/planetshine/)。测试中的亮度对照只针对游戏渲染，不代表对实际天体反射率的测定。

## 同一座门与两条折航线

[62 秒实机画面](https://ly0.github.io/starwake/films/eclipse-pass/)约在第 9 秒从曙光 VIII 另一侧离港，第 28 秒在观测窗中放慢这次投影，第 37 秒选择回岚港的另一条线。两段到信风门的[长度与操作](scale.md#同一座星门与两座空间站)见航行手册。

[CCP 早期 Crucible 的公开更新说明](https://www.eveonline.com/news/view/patch-notes-for-crucible-1)曾提到曲速视觉与沿途行星相互作用。星潮为此制作了自己的双弧光幕。

- 星图、回看和预报从公共航标出发，按三维位置求直线与球面的交段。驾驶舱先计入实际进出港偏移，再求解中间直段与两端弯道。主星、行星和卫星都可能出现在通道的投影上。星环不作实体球计算。
- [光幕](passfilm-wave.jpg)中两道亮边随相交时刻沿视线移动。光色取自天体类别，较亮一侧朝向球心。极短的交段只产生弱光。光晕在触及边界前后平滑展开，实际交段长度另由仪表给出。低功耗模式、星表视角和系统的减少动态效果设置会关闭新增的光幕效果。
- 在项目根目录运行 `npm run test:bodypass`。在当前 42,990 对空间站与星门中，按每对的航标直线计一次，有 12,083 对与球体相交。587 对涉及多个天体，其中 8 对涉及三个。合计 12,678 次相交，54 次涉及主星。巡光者从[天琴原双泽自由港飞到蒲苇石林门](passfilm-micro-0-mid.jpg)的主星截面约 490 微秒，需要放大查看。计数来自本作固定星历。
- 测试用叉积复核各站门连线到球心的最小距离，再检查里程与时间能否互相换算。实际弯道另做八组航段、双向、八舰型的采样，覆盖有偏移的端点。[无三维加速时](passfilm-paper-1-mid.jpg)仍可逐段查看几何截面。


## 主星远近与镜头遮挡

[月面港与深空门](https://ly0.github.io/starwake/films/sunpass/)的两处观测由同一名飞行员完成。第 17 秒和第 20 秒都保持约 88 倍的观测倍率。第 28 秒开始飞向长夜之冠门，直至门前停船。用 `SW_SUNPASS_FILM=<空目录> node tests/sunpass.mjs` 可以重新录制并写入同名影片。常规测试不覆盖成片。

参考了 [CCP 关于恒星眩光的制作说明](https://www.eveonline.com/news/view/solar-flares)和 [NASA 对辐照度随距离衰减的解释](https://science.nasa.gov/learn/basics-of-space-flight/chapter6-1/)。本作使用独立编写的相机模型和着色器。每个星系统一以该主星在 1 AU 处的无遮挡辐照度为基准。双星在本星表里合并为一个光源。这个模型没有给黑洞指定光球。

- `solarflux.js` 根据观测点到主星的距离求入射强度，再乘天体遮挡后的可见比例。飞行中按当前三维船位求值。直射光、补光和散射的显示亮度分别压缩，曝光只依据无遮挡基准变化，以保留日食。仪表不经过显示曲线。
- `solardisc.js` 在同倍率小图里把视锥和前景天体的相切锥相交，用扫描线求轮廓。直径按视半径的正切成比例。日面遮挡积分使用受光面方向的正投影，所以不能用平面小图的像素面积代替观测值。
- `diaphragm.js` 在后处理目标的透明度通道中记录主星附近的深度测试结果，不改变场景颜色。全屏合成阶段的四个顶点各采样 64 条投影光线。前景舰体和设施遮住光源时，镜头中的衍射光条和微弱散射会衰减。偏食或凌日时，`sunrays.js` 先根据各径向环带中仍露出的弧段分配投影面积权重，再从这些弧段上采样，测试模型是否遮住剩余部分。64 条射线是镜头的近似，仪表保留独立的积分结果。眩光只用于宽屏高画质驾驶舱，省电、减少动态效果和测量视角会跳过此层。
- `npm run test:sunlight` 复核星表、移动视点、直射光、偏食轮廓、显卡遮挡和固定倍率切换。当前星表的 115,712 处航点中，有 82,139 处全照、29,778 处全遮、1,227 处偏食、11 处凌日和 2,557 处黑洞星系航点。用 192 × 192 条独立射线比较 1,245 个日面遮挡轮廓，观测到的最大面积差为整个日面的 0.117% 以内。全部 1,238 个偏食或凌日视点共检查 79,232 条采样光线。


## 港口、门架与近摄

[岚港窗带](foundry-hull.jpg)　·　[门架检修道](foundry-stator-lit.jpg)　·　[凝霜冰库](foundry-icewall.jpg)　·　[近摄到实飞](https://ly0.github.io/starwake/films/foundry/)

13 款港口和 3 款门架都使用同一套刚性结构，外景、舷外飞行和模型检查共用顶点。5,376 处内凹窗框、百叶或舱盖会改变准星的表面交点。弧门、六翼和双层门均在内侧设置双轨、绝缘支座和接收侧栈道。按 8,192 个方向分别抽查三个门架的投影最外沿，与增加这些结构前一致。纹理里的铆钉、面漆和局部倒角只参与着色。

金属网格有 2,275,104 个顶点。另一批 266,372 个顶点组成导光条等实体。Blender Cycles 在每个金属顶点以 14 米和 96 米两个半径各取 96 个方向，保存两层天空可见度。这两层只压暗环境光。直射光使用当前地点和三维模型计算遮挡。四米一层的窗带按 512 米平铺，检修面按 256 米平铺。两者均为 2,048 × 2,048 的线性数据图。

在项目源码目录里可以打开 `tools/yard/Anchorage.blend`。工程有 16 个独立场景，世界原点分别是当地接驳标或门心，包含网格、两组采样、材质和三张内嵌纹理。第 1 帧和第 72 帧切换到 16∶9 外景与 8 倍机位。补光用于检查几何形状，客户端另行生成星空、行星、门心投影和动态光晕。模型工程随源码提供，游戏运行不依赖 Blender。

运行 `npm run test:foundry` 复查离线表、渲染器实际上传的 16 组顶点、屏幕测距与跨星系实飞。另有 `npm run test:studio` 使用本机 Blender 重开工程，比对所有实体位置、金属 UV、相机和读数点。

