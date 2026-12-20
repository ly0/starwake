// Keep article links stable when a heading, category or chapter order changes.
const contents = `
#start|初次启航|从创建驾驶员到完成第一笔委托
welcome|第一次进入星潮|从源码启动游戏，分清演习与会保存进度的航程。
gameplay|基础飞行与指令|从第一次离港开始，学习选中、接近、停船与折航。
training|作战训练|用临时舰队试完一场战斗，熟悉发令、换场与续战。
expansion|航行手册|了解起点、技能、航区与远行前的准备。
overview-166|总览与舰型识别|从繁忙的航道里找出目标，设置分栏与过滤条件。
search|全域搜索|用名称、位置与货物类型追踪一船蓝冰。
first-order-141|岚港首单|从选择第一份工作到回港交付。
helm-140|鹞风首航|在第一段航程里读懂速度、距离与落点。
runway|岚港试航|熟悉港区标记和前往信风门的航路。
capsule-152|太空舱与医疗克隆|离开当前舰船、处理舰毁，并安全回到港内。
#combat|作战与探索|了解敌情，选择战位，带着战利品返航
operations-171|作战行动|逐步完成首战，查阅 26 场行动的目标与结算条件。
deflection-176|这发打中了哪里？|从护盾波纹找到来火，读懂一次齐射打穿了几层。
scanclock-195|跟着光圈看锁定进度|从三路扫描到击毁母机。看轮盘、肖像、总览和太空标记怎样显示同一艘船的锁定进度。
lockorder-194|把锁定目标分成两排|把维修舰和供电枢纽分开放，调换顺序后按原通道号选中，跟着 F1、F2 确认各自的目标。
targetloss-193|一轮齐射之后|看解体位置、三层实伤和同场驾驶员的视角，分清目标被毁和解除锁定。
pressure-192|谁在打我？|分清瞄准、攻击和实际命中。用最近 5 秒的受击读数辨认主火力。
rose-191|长按敌舰，锁定与转火|用两座供电枢纽练习锁定、主组转火和分组停火。
hitstrip-190|把伤害数字移出瞄准区|跟随两门炮的实战回执，把伤害提示拖到顺手的位置，和母舰告警分开看。
volley-189|连射时，第三轮打中了吗？|跟着一门炮看三轮命中，在战斗记录里按槽位查出 132 点损伤的去向。
vitals-188|从表盘读懂整舰余量|结构还剩 68%，为什么全舰只剩 27 HP？拆开三层防御，读懂独立的电容告警。
trace-187|F1 还在打谁？|从装备槽查到目标，再从肖像反查武器。试试两门炮分射，以及三门炮集火时怎样单停一门。
recovery-186|打完一场，钱到账了吗？|看懂本场战果、个人贡献、待交付委托和战役暂存 LP，趁撤场前保存回收航标。
reticle-185|下一炮打谁？|分清选中对象、火控准星和已分配的武器，锁住两座枢纽，用 F1 与 F2 分射。
rupture-184|看清最后一击|按 V 近看枢纽断电和舰船解体，提前锁定下一个目标，辨认残骸与太空舱。
order-183|锁住了，为什么还不能开火？|右键查看母舰剩下的反射器，区分主组转火和高槽停火，抓住发报舰的防护空档。
pointer-182|从炮组反查目标|在作战栏、总览和太空中辨认同一艘船，确认武器指向和视野外的敌舰方位。
subject-181|选中对象与机动距离|在右上角锁定行动目标，查看防御状态，分别设置这次和以后的机动距离。
racks-180|炮组读数|核对每组武器的目标、余弹、射程和电量，分清已指派的炮组与待命武器。
watch-179|左侧作战栏|在一张名单上看行动进度、锁定时间和来袭火力，试试左侧与底部两种布局。
director-178|先按 F1，再点敌舰|看懂蓝白准星与琥珀色的待命指示，分清查看对象和炮组的目标。
box-177|一次锁住母舰和护航队|在全场视角框选六个目标，认清通道编号，再决定哪组武器开火。
targeting-174|多目标锁定与分组开火|锁定两座节点，让两组武器各打一座，再从受击记录找到攻击者。
engagement-173|交战取景与目标切换|跟住掠过船尾的敌舰，从全场找出保护母舰的供能节点。
field-145|深空航行|从探测信号出发，识别虫洞、死亡空间和特殊航区。
abyss|失联观测站|辨认三波信号，把结晶带回港。
gunnery-151|火力与损管|判断射程、命中与防御，选择合适的武器。
spectrum-156|电子战与反制|辨认干扰来源，安排反制与脱离时机。
jurisdiction|有执法舰，为什么还有红名？|区分身份、危险程度和交战许可。
circuit-137|岚港的红名和信风门的来船|回看两处现场，判断哪些目标可以接战。
flight-wrecks-153|舰毁、战损报告与回收|查阅损失，留下残骸的坐标并组织回收。
damage-155|在白鹿天垒外维修|留在站外，观察损伤与维修进度。
rescue|鲸灯搜救|跟随三舰的飞行记录到达搜救现场。
#ships|舰船与配装|选择船体，核对装备，指挥旗舰
fleet-148|舰船选用指南|按任务挑选舰型，对照尺寸和操纵特性。
fitting-139|从买到装备，到装上舰船|检查技能、槽位、能源栅格和处理器。
designs|轻装快线|保存多套配置，和同伴分享装配方案。
stowage|岚港换装|从舰库调出舰船，在港内更换装备。
mechanism|双环试车|在船坞对照曲线，查看组件并实飞。
shipboard-159|在白鹿径整备旗舰|登舰前查阅旗舰的补给和泊位要求。
armament-160|旗舰武器与弹仓|了解武器循环、弹药与补给。
specialties-161|本舰特性和舰队支援|核对船体加成与协同能力。
siege-167|无畏舰与会战|对照会战状态下的火力与航行限制。
clinic-168|潮线救援|了解辅助旗舰的远程维修与救援窗口。
flightdeck-165|航母飞行甲板|编组、出动与收回舰载机。
titans-164|近看八艘泰坦|比较八座舰桥与舰体轮廓，观察真实尺度。
#ports|星港与停靠|在出发前确认回程的泊位
resonance-245|港防电子战|给建筑中槽装脚本，读懂四个频段、失准曲线和受击来源。
flashpoint-244|弧光验收|在归潮堡锁定一艘退役旗舰，核对六舰跳弧路径和友军风险。
nightwatch-243|归潮护航|驻港接应、飞行护航与侧港伏击
guardring-242|守住最后三公里|在齐射前核对友舰风险，测算中和量，用电容曲线安排轮次。
bulwark-241|驻港火控|授予值守权，装填三种机架，观察同一枚制导炸弹从港区飞到舰旁。
bombard-240|潜袭与防卫|把舰首指向三十公里外，查看预定爆区，或驾驶驱逐舰拦截来弹。
focus-239|重拦与聚焦|驾驶门卫，切换 25 km 随舰拦截场与两种聚焦脚本，辨认来袭干扰并估算过洞质量。
refraction-238|深渊重构|给震波器做一次永久改造，读懂六项实测值，按序号装配、签发合同或拆解成矿物。
radial-237|范围震波器|查看 125 款高槽设备的射程和货源，避开禁射区，用范围火力拦截飞弹、摧毁探针。
spheres-236|拦截探针|拦截驱逐舰的装填、落点和减速波预警
stability-235|低槽稳芯器|对方扰断 2 点，本舰稳定 2 点，为什么还显示推进受阻？看两艘护卫舰在 5 km 交战时的三次读数。
handover-234|会合席位|在编组图上换位，核对会合落点，识别换乘和过门等待。
berthwatch-233|离港保护|从白鹿庭医研院的侧港出发，用两艘船分辨离港保护、泊位交接和锁定。
nullifier-232|反拦截器|从霜降峰穿过牵滞场。预先启动高槽设备，核对原落点和离门隐匿。
interception-231|牵滞场|从牵滞场边缘脱离，识别提前截停和越点牵引。
stellar-230|主星锚地|在主星旁选方位，核对外缘净空、运费和航程，再从星系图飞往中枢。
district-229|中枢灯墙|两名驾驶员接管同一座辖区中枢。认清双面灯轨的信号，区分攻防进度与星座比分。
quayline-228|港口航道|部署前看出港方向，离港时核对分配，返航按灯带和港道编号进场。
precinct-227|同轨多港|给城塞和工程坞定向、留足外缘净距，驾驶或乘船去另一座港。
yardacademy-226|军团演习|八个开局。把引导塔装上运载舰、通过跃桥、开启干扰，或锁定中枢获取升级报告。
plotting-225|精确选址|把引导塔、静默防线和跃桥放到三维锚点。用实际比例核对净距，选择驳运或亲自投放。
harborrange-224|远港滑跃|从千公里外返回引导塔，确认滑跃门槛、能量与落距。
aperture-223|阵列与灯核|从太空辨认航路塔的预热、干扰与接引状态。
radio-222|航路管制|三座干扰塔轮换，一座固定信标接引增援。核对五分钟预热与受击修复。
watchscan-221|建筑侦察|用分析仪读取中枢升级和建筑防守时段，对照两份观测记录。
relief-220|建筑现场远修|分清强化和结构暴露，按真实设备输出修复跃桥、月井，再安全重启。
bridges-219|中继跃桥|查两端供能、出发舰型、失都分区和返程权限，估算整支舰队的通行成本。
silo-218|轨道试剂仓|查两小时预告，分清安全仓提货和余量仓接入，安排回收舰。
orbital-217|轨道吊港|取得星系主权后，核对供给、接收费用和拆毁后果。
campaign-216|星座战役|按星门分兵，判断首轮校准、对峙、夺点和中枢失守，查战后的资产去向。
mandate-215|主权接管链|从投放第一座中枢到两支舰队相持，查看六种设备、首轮校准、断线和接管结果。
sovereignty-214|主权防御|在同一张 36 小时时间表上比较三个星系，查首都、军工指数和外盟锚定工期。
workforce-213|联盟人力运输|指定收发中枢、启用星门中转、在星图查看实际流量
hubpower-212|中枢供能|安排供能顺序、辨认停机原因、补充试剂和恢复巨构船台
harborpass-211|港务权限|把访问名单分配到各项建筑服务，查验身份和价格
assembly-210|联盟治理|创立、申请与撤回、执行军团表决、月费和外交名录
officers-209|从军团登记到扩编|购买管理教材、办理军团登记，按职务和在线状态筛选成员。
watchtower-208|卫星旁的控制塔|对照十四个系列的小中大型塔，选择卫星锚位，计算每日备料。
portroll-207|旧港档案与限量城塞|查找 147 处原址、办理军团改建，区分历史限量高垒和工业制造的星髓天垒。
anchorage-206|军团锚定许可|按行星、卫星与本地库存筛选 64 款军团建筑，区分能锚定、能停靠与能制造。
sideport-205|沿着白鹿庭的侧港进站|跟随引导灯转向，查看医疗港外的两层长街和无畏舰的通行余量。
meridian-204|军团设施和行星基地|检查双线圈跃桥、三翼吊港、海关扩建和八种指挥中心。
equipment-203|个人设施图鉴|转动 63 款设备，拆开补给坞，对照监听站、牵滞界标和收集架。
merchant-202|货舰和采矿船|沿船腹找货舱，辨认压力罐和成排的升降机。再到矿带看铄金的两台采集头如何分工。
exhaust-201|从舰尾认船|从四艘船的翼根和机舱找出不同的推进器布局，比较修整前后的舰尾。
broadside-200|战列舰 · 沿着舷侧看船|看铁潮的双帆、赫日的下层炮廊和静海花园的外置阵列。
lineup-199|巡洋舰与战巡 · 舰型辨识|从驭光的垂直弧翼到飞岬的三具推进器，挑两至四艘船同屏对照。
recognition-198|舰型辨识 · 轻型舰|把同级四艘船放在同一把尺子下。拖动模型，从不同方向辨认 48 艘轻型舰。
ramparts-197|远港巡检|绕看 14 座军团建筑，按编号查看 64 个接驳廊。在同一机位拖动对照新旧外观。
quays-196|星港巡礼|从白鹿径侧港看向岚港塔群和岩壁精炼所。25 款站体都能切换视角，拖动分隔线对照两代造型。
stations-175|从轮廓认出星港|在钛湾找到两座精炼站，对照 25 种站型的实景与跨度。
harbours-172|星港与舰船的尺度|看懂站体跨度和入港净空，对照曙光的改造前后。
terminal-170|白鹿径的旗舰泊位|按船型核对空间站和城塞的停靠许可。
trial|曙光星港试飞|在临时航区比较三种站体方案。
yardscale-162|舰港展厅与进港许可|将舰船与泊位放在同一把尺上。
shipyards-158|出港前选好回港地点|根据舰型和目的地筛查停靠选项。
harbor-157|港务船与到港记录|阅读港区交通与自己的入港回执。
shore-150|白鹿天垒驻港手册|从白鹿径找到城塞，安排舰库与返航。
arrival-153|白鹿天垒进港指南|从远处发出停靠指令，观察退出折航后的接近。
approach-154|在白鹿天垒外停船|中止后续停靠，在站外保留操控。
stand-156|城塞外的最后一段进场|对照落点、停靠圈和最后的航速。
berthing|返航灯列|沿入港航路观察接近与滑行。
#navigation|星图与驾驶|规划跨星系航线与最后几公里
cartography|星图与轨道航行|在星图上找星座、行星、港口和星门。
tactical-163|航迹盘与定点飞行|把空间位置变成可执行的飞行指令。
propulsion|巡光者的推力与惯性|读懂推力、加速、转向与减速曲线。
ranging|收油后会停在哪里？|在岚港外实测滑行距离。
scale|从岚港到长夜之冠|比较航程与落点，回看一次远行。
quay|航区全景|把数百米到十几亿公里放在同一幅航区图里。
loft|舰船、星门与空间站|用同一比例判断三者的距离与尺寸。
gate-flight|信风门前的最后一段|观察出跃迁后的距离怎样影响过门。
midcourse|在岚港和信风门间停船|为航路中段留下可返回的位置。
outerrange|门顶百公里|从门顶高位看进场与门心。
starcourse|八次过门|沿一条连续航线检查每一次交接。
camera|穿环与航行镜头|选择跟随视角，观察穿环时舰船的姿态。
#industry|工业与市场|从采集第一批矿石到生产、交易
market-142|星港市场|查找可交易物品、订单与成交地点。
castoff|巡光者的第一趟采集|从离港、采集到带货返航。
minerals|霜环作业|在冰区寻找合适的作业位置。
assay|岚港外的第一炉玻璃|从原料开采到工业下单。
foundry-169|熔潮工场|理解工业舰、舰队压缩和作业范围。
#fleet|舰队与协同|从同向伴飞到跨星系会合
airwaves|随航的第一天|认识同伴的航行状态与消息。
squadron|追星者|从岚港编队出发。
orient|先转向，等队友，再离港|用定向和队友的状态把握出发时间。
pilotage|雁灯领航|由先导舰指引队友前进。
watch|近点监视与并航|比较两艘船的运动，判断是否正在靠近。
overrun|越过三十公里|沿双舰航迹回看交错和超越。
keel|交会后|通过两次交会读懂相对速度。
crewchart|从岚港看队友过门|在航区图上跟进同伴的进度。
lookout|在两端等同一艘船|从两处视角对照同一次航行。
receiving|归阵与星门接应|在接收门准备会合并恢复队形。
meeting|从邻星赴约|在岚港和星门之间完成会合。
#studio|美术与开发|查阅素材、数据来源与测试边界
flights|实飞影像索引|按场景查找录像、实测节点和说明。
art|原创美术|查阅游戏场景、素材出处和光照设计。
lensing|烬海的光|观察天体、视角和光影。
sculpture-151|近看舰船与城塞|从泊位观察外壳、结构与尺度。
ship-workshop|舰船模型工坊|用 Blender 检查模型并导出舰体。
yard-workshop|空间站与星门工坊|生成和核对站体、门架与材质。
visual-study|画面与操作调研|从公开资料和实机画面追溯设计选择。
protocol|服务端与客户端协议|查阅客户端发令、状态同步和服务端规则。
load|同服压测记录|了解负载模型、测试条件与局限。
tcp|十万角色混合负载测试|在限定的负载下分析连接、吞吐与时延。
tcp-legacy|早期 Linux TCP 验证|查阅早期环境与历史结果。
handbook|维护与发布在线手册|从源文件预览手册，增补图鉴和影像，核对已发布的版本。
`
export const sections = []
for (const row of contents.trim().split('\n')){
  const [key,name,deck]=row.split('|')
  if(key.startsWith('#'))sections.push({key:key.slice(1),name,deck,entries:[]})
  else sections.at(-1).entries.push({key,name,deck,category:sections.at(-1).key})
}
export const other = {
  welcome:'site/welcome.md', handbook:'site/README.md', training:'output/作战训练/说明.md', trial:'output/星港试飞/说明.md',
  'ship-workshop':'tools/ship/README.md', 'yard-workshop':'tools/yard/README.md', changes:'README.md'
}
export const entries = [...sections.flatMap(s=>s.entries),{key:'changes',name:'版本记录',deck:'各版本的更新、操作与验证方法。',category:'changes'}]
export const articles = new Map(entries.map(a=>[other[a.key]||'docs/'+a.key+'.md',a]))
export const chapters = Object.fromEntries(entries.map(a=>[a.key,a]))
export const rootURL = 'https://ly0.github.io/starwake/'
export const repo = 'https://github.com/ly0/starwake'
export const exhibits = [
  ['docs/operations-171/index.html','作战行动','26 场战术回放','逐波切换敌情与任务节点，查看阵容、处置顺序和回执。','operations-171','gallery-mothership'],
  ['output/星潮-作战实测.html','PvE 实测用时','26 场结算截图','按时间、舰型和人数比较每场行动的单次实测。','operations-171','harbours-172-paid'],
  ['web/fieldbook.html','设施图鉴','121 款设施','查看 42 款控制塔，逐级对照卫星基地、海关、军团设施和个人设备。','watchtower-208','rig-204'],
  ['web/flightline.html','舰型辨识','142 艘舰船','挑出两至四艘，同步转动模型、看剪影或比较实际尺寸。','merchant-202','line-202'],
  ['docs/berth-197.html','远港巡检','14 种军团建筑','从外观找到接驳廊，切换进港视角，检查停靠位置。','ramparts-197','fort-197'],
  ['docs/portwalk-196.html','星港巡礼','25 种站体','拖动分隔线查看新旧造型，切换到进港驾驶视角。','quays-196','portwalk-196'],
  ['output/星潮-空间站尺度.html','星港检索','15,206 座星港','搜索站名、星系或舰型，检查航线终点的进港净空。','harbours-172','terminal-170-01-face'],
  ['output/曙光-星港实景.html','曙光星港实景','同一视角的改造对照','拖动分界线，从同一架次、同一位置比较尺度。','harbours-172','harbours-172-pair'],
  ['docs/terminal-170.html','旗舰泊位','舰船与港口','同时选定一艘船和一座港，查阅停靠条件。','terminal-170','terminal-170-04-compare'],
  ['docs/field-145.html','深空信号','探测与航行','查看信号、探针位置和航标。','field-145','field-145-plates-back'],
  ['docs/market-142.html','星港市场','货架与市场分类','查询物品分类与历史参考价。','market-142','market-142-berth'],
  ['docs/fitting-139.html','舰船装配','从获取到启用','拆解配装门槛与物品去向。','fitting-139','stowage'],
  ['docs/overview-166.html','总览识别','舰型与标记','对照舰型、标记及筛选条件。','overview-166','armada-fleet-55'],
  ['docs/siege-167.html','无畏舰','会战状态','逐舰切换观察会战机构的展开。','siege-167','XD-11-stroke'],
  ['docs/clinic-168.html','辅助旗舰','救援窗口','观察支援构件与救援作业。','clinic-168','clinic'],
  ['docs/foundry-169.html','工业舰','舰队压缩','对照舰体与压缩机构。','foundry-169','foundry'],
  ['docs/squadrons-165.html','航母飞行甲板','舰载机编组','切换不同母舰的甲板与中队。','flightdeck-165','gallery-Starwake-165-carriers'],
  ['docs/ballistics-160.html','旗舰武器','弹仓与循环','按武器、船体和目标查看交战条件。','armament-160','gallery-Starwake-164-titans'],
  ['docs/traits-161.html','舰船特性','本舰与编队','比较舰体能力与舰队加成。','specialties-161','fleet-148-battleship'],
  ['docs/systems-159.html','出港整备','旗舰系统','检查系统与装配条件。','shipboard-159','foundry-hull'],
  ['docs/ports-158.html','返航指南','舰型与目的地','查阅各类设施的接收限制。','shipyards-158','foundry-port-view'],
  ['docs/distances.html','航行距离','航路与门距','查看站点、星门和天体间的距离。','cartography','orbits'],
  ['docs/first-order-141.html','岚港首单','任务交付','回看第一份委托的实飞流程。','first-order-141','first-order-141'],
  ['docs/helm-140.html','鹞风首航','驾驶训练','跟随航行记录熟悉操作。','helm-140','helm-140'],
  ['docs/loyalty-140.html','第一件势力装备','忠诚点与兑换','对照收益和兑换条件。','helm-140','helm-140-arrival'],
  ['docs/circuit-137.html','信风门','交战许可','从实际现场判断身份和风险。','circuit-137','circuit-137'],
  ['docs/circuit-137-replay.html','信风门回放','门区动态','切换时间点观察门区战况。','circuit-137','circuit-137-port'],
  ['docs/castoff.html','离港灯带','采集与返航','将飞行轨迹、录像与航速对齐。','castoff','castoff'],
  ['docs/flight-school.html','两分钟飞行课','飞行实录','从离港开始学习基础指令。','gameplay','flight-school']
]

// Published companion galleries from earlier versions, distinct from current guides.
export const archives=[
  ['白鹿径-安保晋阶','委托','安保晋阶 · 从一级到五级','operations-171'],
  ['白鹿径-星门实测','航行','白鹿径星门通行实测','gate-flight'],
  ['白鹿庭医研院-同尺实测','尺度','白鹿庭医研院同尺实测','harbours-172'],
  ['Starwake-165/index','旗舰','航母甲板与中队起降','flightdeck-165'],
  ['Starwake-164/index','旗舰','八艘泰坦巡览','titans-164'],
  ['Starwake-163/index','驾驶','航迹盘与定点飞行','tactical-163'],
  ['Starwake-162/index','图册','舰港图册','yardscale-162'],
  ['Starwake-161/index','舰队','舰船专精实录','specialties-161'],
  ['Starwake-160/index','武器','旗舰武器实录','armament-160'],
  ['Starwake-159/index','整备','舰队出航实录','shipboard-159'],
  ['Starwake-158/index','泊位','重返驾驶舱','shipyards-158'],
  ['Starwake-157-traffic','星港','港务船航行实录','harbor-157'],
  ['Starwake-156-approach','城塞','白鹿天垒入港对照','stand-156'],
  ['Starwake-156-landing','城塞','在白鹿天垒外停船','approach-154'],
  ['Starwake-156-spectrum','电子战','从锁定到脱离干扰','spectrum-156'],
  ['Starwake-155-docking','停靠','白鹿天垒最后一公里','arrival-153'],
  ['Starwake-155-repairs','损管','白鹿天垒外的 38 秒','damage-155'],
  ['Starwake-154-flight','进港','白鹿天垒进港实录','approach-154'],
  ['Starwake-153-arrival','进港','太阳熔炉抵达白鹿天垒','arrival-153'],
  ['Starwake-153','回收','太空舱与战场回收','flight-wrecks-153'],
  ['Starwake-152','克隆','归鸟 SP-01 与医疗克隆','capsule-152'],
  ['Starwake-151','作战','白鹿天垒与舰炮实战','gunnery-151'],
  ['Starwake-151-3D','三维','舰体观测室','sculpture-151'],
  ['Starwake-150','城塞','白鹿天垒城塞手册','shore-150'],
  ['Starwake-boarding','舰库','购买舰船后怎样驾驶','shipboard-159'],
  ['Starwake-return','驾驶员','回到驾驶舱','welcome'],
].map(([file,...rest])=>['output/'+file+'.html',...rest])
