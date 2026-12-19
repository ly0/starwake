# Match links to older recordings by name. The portable edition keeps
# their illustrated chapters, with a real frame at each linked position.
s|\]\(https://ly0\.github\.io/starwake/films/([[:alnum:]_-]+)/|](\1.mp4|g
s|^飞行包( .*)?$|轻量飞行包\1 · 完整游戏、图文手册和本期实飞|
/docs\/berthing\.mp4/!s|(\.md) 和[^/]*docs/[-a-z]+\.mp4|\1|g
s|飞行包包含本版实飞说明。|轻量飞行包保留本期录像，往期实飞用对应的实拍画面标注。|
s|\[[^]]*\]\(parallel\.mp4\)|[双舰同框](parallel-pair.jpg)|g
s|\[[^]]*\]\(whalelight\.mp4\)|[三舰接应](whalelight-three.jpg)|g
s|\[[^]]*\]\(embersea\.mp4\)|[内侧观测点](embersea-inside.jpg)|g
s|\[[^]]*\]\(coldchain\.mp4\)|[抵达凝霜冰库](coldchain-inbound.jpg)|g
s|\[[^]]*\]\(dispatchfit\.mp4\)|[轻装快线](dispatchfit-fast.jpg)|g
s|\[[^]]*\]\(dispatchfit\.mp4#t=34\.7\)|[出港实飞](dispatchfit-coast.jpg)|g
s|\[[^]]*\]\(mechanism\.mp4\)|[拆解视图](mechanism-rotor.jpg)|g
s|\[[^]]*\]\(mechanism\.mp4#t=50\)|[这次试飞](mechanism-launch.jpg)|g
s|\[[^]]*\]\(runway\.mp4\)|[三科试航](runway-invite.jpg)|g
s|\[([^]]+)\]\(runway\.mp4#t=5\.22\)|[\1](runway-first.jpg)|g
s|\[([^]]+)\]\(runway\.mp4#t=35\.67\)|[\1](runway-trim.jpg)|g
s|\[([^]]+)\]\(runway\.mp4#t=71\.74\)|[\1](runway-boost.jpg)|g
s|\[[^]]*\]\(airwaves\.mp4\)|[第一次出港](airwaves-connection.jpg)|g
s|\[[^]]*\]\(keel\.mp4\)|[双舰交会](keel-moment.jpg)|g
s|\[[^]]*\]\(keel\.mp4#t=10\.44\)|[第一次收油](keel-coast.jpg)|g
s|\[[^]]*\]\(keel\.mp4#t=21\.32\)|[切换视角](keel-gather.jpg)|g
s|\[[^]]*\]\(abyss\.mp4\)|[失联观测站](abyss-array.jpg)|g
s|\[[^]]*\]\(abyss\.mp4#t=6\.39\)|[出航试算](abyss-study.jpg)|g
s|\[[^]]*\]\(abyss\.mp4#t=28\.07\)|[相移修复体](abyss-mender.jpg)|g
s|\[[^]]*\]\(abyss\.mp4#t=40\.07\)|[守望者出现](abyss-warden.jpg)|g
s|\[[^]]*\]\(abyss\.mp4#t=46\.79\)|[向外全速](abyss-thrust.jpg)|g

# The support sortie used chapter links and clickable stills.
s|^\[!\[(.*)\]\((overrun-[^)]*\.jpg)\)\]\(overrun\.mp4[^)]*\)$|![\1](\2)|
s|\[双舰实飞\]\(overrun\.mp4\)|[双舰支援](overrun-twin.jpg)|g
s|\(overrun\.mp4#t=0\)|(overrun-under.jpg)|g
s|\(overrun\.mp4#t=7\.149\)|(overrun-link.jpg)|g
s|\(overrun\.mp4#t=12\.484\)|(overrun-rise.jpg)|g
s|\(overrun\.mp4#t=21\.68\)|(overrun-cut.jpg)|g
s|\(overrun\.mp4#t=27\.754\)|(overrun-returning.jpg)|g
s|\(overrun\.mp4#t=54\.007\)|(overrun-eye.jpg)|g
