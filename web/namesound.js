// A small reading table for this chart, shipyard and office names. No
// external dictionaries, network requests, or machine locale at run time.
const sounds = new Map()
const table = `
ai:矮隘 an:安岸按暗案氨 ao:坳
ba:八坝把 bai:白百败 ban:伴办半斑板版班瓣般 bang:帮榜绑膀 bao:保包堡孢报抱暴爆 bei:倍北备杯碑背被贝 ben:本 beng:崩泵 bi:壁必比毕碧笔臂蔽避闭陛 bian:便变扁编辨边 biao:标表 bie:别 bin:滨 bing:兵冰并病秉 bo:剥帛播泊波玻箔薄驳 bu:不埠布捕步簿补部
ca:擦 cai:彩才材裁采 can:参残 cang:仓舱苍藏 cao:操槽草 ce:侧册测 ceng:层曾 cha:察差插查槎 chai:拆 chan:产 chang:厂唱场尝常畅长 chao:巢潮超 che:扯撤车 chen:尘晨沉陈 cheng:乘呈城成承撑橙称程 chi:尺持池翅赤迟 chong:充冲 chou:绸酬 chu:储出初厨处础触除 chuan:传川穿船 chuang:创床窗 chui:垂陲 chun:春纯 chuo:戳 ci:次此瓷磁 cong:从囱 cou:凑 cu:簇 cui:翠萃 cun:存寸 cuo:撮
da:大打答达 dai:代带待戴袋 dan:单淡 dang:当挡档荡 dao:倒刀到导岛悼盗道 de:地得的 deng:灯登等 di:低堤底抵敌滴第递 dian:典点电甸靛 diao:吊掉 die:叠蝶 ding:定订钉顶 dong:东冬冻动洞 dou:斗逗都 du:度渡独读镀 duan:断段短端 dui:堆对队 dun:盾 duo:多夺惰舵
e:扼额 er:二儿珥而
fa:发法 fan:反帆幡泛繁翻范贩返饭 fang:房放方芳访防 fei:废绯翡费非飞 fen:份分焚 feng:丰封峰烽蜂锋风 fou:否 fu:付俘俯副复富幅府斧服浮符腹覆负辐附
gai:改盖该 gan:干感杆赶 gang:刚岗杠港钢 gao:告镐高 ge:个割各格歌隔 gei:给 gen:根跟 geng:更耕 gong:供公共功宫工弓拱攻贡 gou:够构沟购钩 gu:估古固姑孤谷钴骨 gua:挂 guai:怪 guan:关冠官惯管罐观贯馆 guang:光广 gui:归晷柜桂硅规轨 gun:滚 guo:果裹过
ha:哈 hai:害海骸 han:含寒 hang:航 hao:号好毫耗 he:何合和核河荷颌鹤 hei:黑 hen:很痕 heng:恒桁横衡 hong:红虹轰 hou:候厚后 hu:乎互呼弧户护湖琥瑚糊 hua:划化桦滑画花话 huan:幻换环还 huang:磺荒黄 hui:会回恢挥毁汇灰绘辉 hun:昏混 huo:或活火获货霍
ji:几击剂即及基季寂寄己急技机极棘汲积籍级纪继绩脊计记辑迹际集 jia:价佳假加夹家岬架甲驾 jian:件减剑尖建检渐监简箭缄舰荐见键间 jiang:匠奖将桨浆讲降 jiao:交剿叫焦礁胶脚角较 jie:戒截捷接界结节解阶 jin:仅今尽津烬禁筋紧近进金锦 jing:井净境径景晶精经警镜阱静鲸 jiu:久九就救旧究 ju:具句局居巨拒据橘炬矩聚距 juan:卷捐 jue:决掘绝觉 jun:军均菌
ka:卡 kai:开 kan:勘槛看 kao:考靠 ke:克刻可壳客科颗 ken:肯 keng:坑 kong:孔控空 kou:口扣 ku:库 kua:跨 kuai:块快筷 kuan:宽款 kuang:况框矿 kuo:廓扩
la:拉蜡 lai:来 lan:兰岚拦栏澜缆蓝览 lang:廊浪 lao:捞老 le:乐了 lei:类累雷 leng:冷棱 li:例利力励历吏李栎理璃礼离立里黎 lian:涟炼练联连链 liang:两亮梁粮辆量 liao:料疗 lie:列烈猎裂 lin:临凛林磷邻鳞 ling:令凌另岭灵绫翎菱铃零领 liu:六流浏琉留硫鎏 long:龙 lou:楼漏 lu:录旅滤炉率绿缕芦虑路陆露鹭鹿麓 lue:掠略 lun:论轮 luo:络罗落螺裸逻
ma:吗码 mai:买卖脉 man:幔慢满漫蔓 mang:忙盲 mao:毛貌贸铆锚 mei:妹媒枚每没眉 men:们门 meng:盟 mi:密米蜜迷 mian:免冕眠面 miao:描瞄秒苗 mie:灭 min:民 ming:冥名命明鸣 mo:墨抹末模沫漠磨膜默 mu:募墓幕暮木母牧目
na:哪拿纳那 nai:耐 nan:南难 nei:内 neng:能 ni:你匿拟逆霓 nian:年念 niang:娘 niao:鸟 nie:镍 ning:凝 niu:纽钮 nong:农浓 nu:女怒 nuan:暖 nuo:诺
ou:鸥
pai:拍排牌 pan:判盘 pang:旁 pao:抛泡跑 pei:佩培赔配 pen:喷盆 peng:碰 pi:匹批 pian:偏片篇 piao:漂票飘 pin:品拼频 ping:凭屏平瓶评 po:坡珀破迫 pou:剖 pu:圃普曝瀑蒲谱铺
qi:七其启器弃旗期栖气漆起骑鳍齐 qian:前千嵌欠浅潜牵签迁遣钱铅 qiang:墙强蔷 qiao:峭桥翘 qie:且切 qin:侵勤寝琴 qing:倾情晴清请轻青 qiong:穹 qiu:丘求球 qu:区去取曲渠驱 quan:全圈权泉 que:却确缺阙雀 qun:群
ran:染然燃 rang:让 rao:扰绕 re:热 ren:人任刃认 reng:仍 ri:日 rong:容熔绒荣融 ru:入如 ruo:若
sa:萨 sai:塞赛 san:三散 sang:嗓 sao:扫 se:色 sha:刹沙砂 shai:筛 shan:删善山扇杉珊闪 shang:上伤商尚赏 shao:勺哨少烧稍 she:射摄涉舌舍设 shei:谁 shen:伸审沈深申神身 sheng:剩升圣声牲生盛省胜 shi:事使匙十失始实室市师式拾施时是狮石示蚀视识试适食驶 shou:兽受售守手授收艏首 shu:书属数曙术束枢竖署输述 shua:刷 shuai:衰 shuang:双霜 shui:水睡税 shun:瞬顺 shuo:朔烁说 si:丝四私 song:松耸送 sou:搜艘 su:溯素肃苏速 suan:算 sui:岁燧碎邃随 sun:损隼 suo:所梭索缩锁
ta:他塌塔她它拓 tai:台太态抬苔钛 tan:坍探摊滩炭碳 tang:堂塘趟 tao:涛逃陶 te:特 teng:腾藤 ti:体提替梯题 tian:填天添田 tiao:条调跳 tie:贴铁 ting:亭停厅听庭艇 tong:同桶童筒统通铜 tou:头投透 tu:图土涂突途 tuan:团 tui:推褪退 tuo:妥托拖脱
wai:外 wan:万完弯晚湾玩碗 wang:亡往忘旺望网 wei:为位卫危唯围委威尾微未桅维苇蔚薇 wen:吻文温稳纹问 wo:我握涡窝 wu:乌五务勿坞无物芜误雾
xi:习吸夕徙息戏晰析汐溪熄牺稀系细蜥袭西锡隙 xia:下夏峡霞 xian:先咸弦显献现纤线舷闲限险陷 xiang:乡享像向响巷想相箱翔详象镶项香 xiao:小效晓校消硝笑绡销 xie:些写协卸屑携斜胁谐谢 xin:信心新芯 xing:型姓形性星杏行醒 xiu:休修岫锈 xu:序絮绪续虚许需须 xuan:悬旋漩玄选 xue:学血雪 xun:勋寻巡循汛训讯
ya:压崖押涯牙芽鸦 yan:严岩延掩沿湮演烟焰燕盐眼研砚衍言雁颜 yang:仰养央样氧洋羊阳 yao:曜耀药要遥邀钥 ye:业也冶叶夜野页 yi:一以仪伊依医已异弋役忆意易椅漪益移翼艺议遗铱驿 yin:印因垠引荫银阴隐音 ying:应影映瑛荧萤营迎鹰 yong:佣拥永用 you:优又友右幽忧有油游由邮 yu:与予于余域屿御玉羽育芋裕誉雨预鱼 yuan:元原员园圆垣援渊源缘远院鸢 yue:月约越跃阅 yun:云允匀孕晕运
za:杂 zai:再在载 zan:暂簪 zao:凿噪早藻造遭 ze:则择泽责 zeng:增赠 zha:扎栅渣闸 zhai:摘窄 zhan:占展战栈盏站 zhang:张掌涨章账障 zhao:找招朝照罩 zhe:折者这遮 zhen:侦帧振真砧针阵震 zheng:争征整正筝证 zhi:之值制只址志执指支枝植止殖滞直知秩纸织置至致质 zhong:中仲冢种终重钟 zhou:周昼洲舟轴 zhu:主住助朱柱注烛珠筑逐铸驻 zhuan:专转 zhuang:状装 zhui:坠追锥 zhun:准 zhuo:捉着 zi:姿子字紫自资 zong:总纵踪 zou:走 zu:组足阻 zuan:钻 zui:最 zun:遵 zuo:作做坐左座
`

for (const pair of table.trim().split(/\s+/)) {
  const [reading, chars] = pair.split(':')
  for (const c of chars) sounds.set(c, reading)
}

export function plainName(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
}
const exceptions = new Map([
  ['朝圣', 'chao'],
  ['雁行', 'hang'],
  ['音乐', 'yue'],
  ['重新', 'chong'],
  ['重庆', 'chong'],
  ['重复', 'chong'],
  ['行业', 'hang'],
  ['行会', 'hang'],
  ['行情', 'hang'],
  ['银行', 'hang'],
  ['空调', 'tiao'],
  ['调用', 'diao'],
  ['调度', 'diao'],
  ['还原', 'huan'],
  ['还是', 'hai'],
  ['着陆', 'zhuo'],
])
// Full spelling and first letters are independent keys. An unknown
// ideograph remains in the key, rather than matching every other name.
export function soundKeys(plain) {
  let full = '',
    short = ''
  for (let i = 0; i < plain.length; i++) {
    const c = plain[i]
    const before = plain.slice(i - 1, i + 1)
    const reading = ['音乐', '雁行', '银行', '空调'].includes(before)
      ? exceptions.get(before)
      : (c === '音' || c === '雁' || c === '银' || c === '空'
          ? undefined
          : exceptions.get(plain.slice(i, i + 2))) ||
        sounds.get(c) ||
        c
    full += reading
    short += reading[0]
  }
  return [full, short]
}
