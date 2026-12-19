"""星潮 · 浅海遗址 / architectural fragments in the intersystem pockets.

Blender, Z up. Each landmark is modeled about the simulated origin of its
navigation beacon. Negative space is intentional. The foreground pilot,
sentries and interactable objects are authored separately by the simulation.

blender -b --factory-startup -t 4 -P tools/ship/wayward.py -- web/art/soundings
"""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from harbor_foundry import *

salt=mat("Salt ceramic",(.528,.578,.581),.5,.36)
russet=mat("Weathered carmine",(.282,.082,.046),.61,.484)
verdigris=mat("Verdigris",(.075,.283,.245),.67,.45)
brine=mat("Black glass",(.012,.031,.051),.45,.15)
goldleaf=mat("Pale gold",(.72,.47,.20),.76,.33)
crystal=mat("Deep ice",(.192,.422,.497),.65,.175)
bloom=mat("Signal phosphor",(.293,.806,1.),.1,.29,3.69)
red=mat("Emergency ruby",(.91,.027,.014),.22,.35,5.45)
cassia=mat("Vein",(.603,.273,.076),.45,.29,1.55)
ice=mat("Blue transmission",(.15,.578,.977),.33,.21,2.1)
lamp=mat("Gold transmission",(.963,.557,.194),.38,.3,2.94)
pi=m.pi
tau=m.tau

def arch(g,r,z,w,h,start,length,n,paint,light=bloom,trim=goldleaf):
    """Sectioned fascia, hollow deck and two bands of damaged running lights."""
    f=length/n
    g.sweep(start,length,r,z,w*.81,h,iron,n*3,.17)
    for s in (-1,1):
        g.sweep(start,length,r+s*w*.43,z-h*.31,w*.13,h*.36,trim if s>0 else alloy,n*4,.2)
        g.sweep(start,length,r+s*w*.48,z+h*.251,w*.032,h*.087,light,n*5)
    for i in range(n):
        a=start+i*f
        g.sweep(a+.05*f,f*.894,r,z+.32*h,w,h*.48,paint if i%4 else edge,4,.38)
        g.sweep(a+.099*f,f*.745,r,z+.59*h,w*.77,h*.089,alloy if i%4 else trim,4)
        g.pan(a,r,z,w*1.18,f*r*.079,h*1.38,rail,0,.38)
        if i%5!=1:
            for j in range(4):
                g.pan(a+(.175+j*.174)*f,r+w*.433,z+.029*h,w*.062,r*f*.123,h*.102,light if (i+j)%9 else lamp)
        if i%3==0:
            g.pan(a,r-w*.5,z+h*.305,w*.342,r*f*.22,h*.92,trim,0,.3)
            g.pan(a,r-w*.5,z+h*.786,w*.249,r*f*.088,h*.09,frost)


def antenna(g,a,d,z,height,w=.012,offset=0,lit=red):
    g.pan(a,d,z+height*.19,w*3,w*2.6,height*.43,edge,offset,.34,0,.53)
    g.pan(a,d,z+height*.60,w,w,height*.81,alloy,offset)
    g.pan(a,d,z+height*.627,w*2,w*1.6,.012,solar,offset)
    g.pan(a,d,z+height,w*1.45,w*1.45,.009,lit,offset)

def entablature(g,a,d,y,z,xsize,ysize,h,cap,glow=bloom):
    g.pan(a,d,z,xsize*.86,ysize*.94,h*.93,iron,y,.23)
    g.pan(a,d,z+h*.286,xsize,ysize,h*.293,cap,y,.34,xsize*.045,.87)
    g.pan(a,d,z-h*.31,xsize*.99,ysize,h*.27,alloy,y,.29)
    g.pan(a,d,z+h*.461,xsize*.703,ysize*.91,h*.09,lead,y,.18)
    for s in (-1,1):
        g.pan(a,d,z,xsize*.764,ysize*.049,h*.23,brine,y+ysize*s*.472)
        for j in range(6):
            g.pan(a,d+xsize*(.129*j-.331),z,xsize*.083,ysize*.039,h*.089,glow if j!=4 else lamp,y+ysize*s*.489)
        g.pan(a,d,z+h*.512,xsize*.644,ysize*.063,h*.045,solar,y+ysize*s*.281)

def well():
    # A collapsed radio telescope. A starboard obstruction breaks all three
    # concentric tracks and the upper collector stops before it can reach it.
    g=Batch("信号井 / 外圈")
    arch(g,1.423,-.327,.173,.164,-.641,5.492,35,salt)
    arch(g,1.625,-.319,.056,.066,-.555,4.63,22,goldleaf,ice)
    for i in range(30):
        a=-.621+i*.183
        g.pan(a,1.497,-.381,.319,.051,.139,alloy if i%5 else solar,cut=.32)
        if i%3==0:
            entablature(g,a,1.667,0,-.317,.289,.172,.21,salt)
            antenna(g,a,1.713,-.212,.14+.08*(i%4),.006)
    g.commit()
    g=Batch("信号井 / 收束桁架")
    for i in range(12):
        a=i*tau/12
        if i==10:continue
        truss(g,a,(1.396,-.358),(.704,-1.58),.065,.026,15,solar)
        g.beam(axis(a,1.277,-.416),axis(a,.552,-1.474),.085,.057,alloy)
        for j in range(9):
            radius=1.29-.082*j
            z=-.518-.114*j
            g.pan(a,radius,z,.149,.212-.013*j,.093,edge if j%3 else verdigris,0,.18,.065)
            g.pan(a,radius-.049,z+.04,.049,.22-.013*j,.014,ice if j in (0,3,8) else rail)
        g.pan(a,.749,-1.467,.154,.156,.471,lead,cut=.28,lean=.128)
        if i%2:
            g.pan(a,1.322,-.126,.169,.089,.408,alloy,0,.43,.12,.39)
            g.pan(a,1.379,.073,.06,.032,.015,frost)
    g.commit()
    g=Batch("信号井 / 波导层",0,-.015)
    for z,d in ((-.724,1.026),(-1.136,.75),(-1.595,.598)):
        g.band(d,z,.064,.061,lead,96)
        g.band(d-.032,z+.032,.028,.021,bloom,128,0)
        for i in range(24):
            a=i*tau/24
            g.pan(a,d,z+.065,.151,.062,.066,solar if i%6==0 else edge,0,.2)
    arch(g,.398,-1.746,.156,.171,0,tau,18,verdigris)
    for i in range(12):
        a=i*tau/12
        g.pan(a,.293,-1.932,.17,.081,.391,alloy,0,.283,.146)
        g.pan(a,.147,-2.174,.047,.037,.224,edge,0,.25,.04)
        g.pan(a,.114,-2.303,.017,.018,.151,bloom)
    g.commit()
    g=Batch("信号井 / 上层馈源",0,.008)
    for i in range(3):
        a=i*tau/3+.24
        arch(g,1.211,.285,.079,.094,a,1.278,9,verdigris)
        for j in range(4):
            t=a+.113+j*.333
            truss(g,t,(1.421,.22),(1.211,.28),.023,.014,5)
            g.pan(t,1.433,.38,.076,.034,.394,salt if j<3 else solar,cut=.3,lean=-.125,taper=.5)
            g.pan(t,1.373,.587,.05,.023,.039,lamp)
    g.commit()

def orrery():
    # Three physical inclined circles in front of the planetarium's azimuth ring.
    g=Batch("巡星仪 / 黄道")
    arch(g,1.69,-.246,.206,.126,-.61,4.191,25,salt,lamp)
    arch(g,1.684,-.316,.147,.118,3.846,1.235,9,russet,lamp)
    for i in range(36):
        a=i*tau/36
        if i in (21,22,30,31,32):continue
        if i%3:
            g.pan(a,1.861,-.242,.229,.032,.065,alloy,cut=.28)
            g.pan(a,1.965,-.193,.061,.021,.023,lamp)
        else:
            entablature(g,a,1.746,0,-.182,.407,.131,.193,goldleaf,lamp)
            antenna(g,a,1.809,-.073,.201,.006)
    g.commit()
    for k,(r,angle,speed,metal,glow) in enumerate(((1.396,.79,.011,goldleaf,lamp),(1.148,1.38,-.018,salt,ice),(.892,.459,.027,russet,bloom))):
        g=Batch("巡星仪 / 星轨 %d"%(k+1),0,speed)
        start=len(parts)
        tilt=k*1.83+.22
        arch(g,r,0,.067,.052,.222,.807*tau,20,metal,glow)
        g.band(r+.072,0,.017,.018,edge,144,0)
        for j in range(124):
            a=j*tau/124
            g.pan(a,r-.058,0,.1 if j%4==0 else .043,.009,.015,metal if j%8 else glow)
        for j in range(k+2):
            a=j*tau/(k+2)
            g.pan(a,r,0,.218,.112,.089,lead,cut=.32)
            g.spine(a,r,0,.066,.081,.079,16,metal,.81)
            g.spine(a,r,0,.103,.047,.058,20,glow,.17)
            g.pan(a,r,-.089,.076,.095,.152,alloy,cut=.54,taper=.42)
        g.commit()
        for part in parts[start:]:
            from mathutils import Euler
            part.data.transform(Euler((angle,0,tilt)).to_matrix().to_4x4())
            part.data.update()


def berth(g,a,x,y,z,broken,paint,glow):
    """Cantilever cranes above a splintered keel, no full-size ship model."""
    for s in (-1,1):
        for j in range(2):
            u=y+s*(.213+j*.099)
            h=.722 if broken and j else 1.181
            g.beam(axis(a,x,z,u),axis(a,x+.214,z+h,u),.072,.076,alloy)
            g.beam(axis(a,x-.203,z,u),axis(a,x+.095,z+h*.7,u),.062,.059,paint)
            for step in range(5):
                t=.171*step+.116
                g.pan(a,x+.214*t,z+h*t,.111,.087,.081,paint if step%2 else iron,u,.22,.014)
            g.pan(a,x+.211,z+h,.133,.173,.127,edge,u,.33)
            g.pan(a,x+.217,z+h+.073,.095,.111,.022,glow,u)
        for j in range(12):
            h=z+1.096*j/12
            g.beam(axis(a,x+.202*j/12,h,y+s*(.213+.099*(j%2))),
                   axis(a,x+.202*(j+1)/12,h+.094,y+s*(.312-.099*(j%2))),.023,.017,solar if not j%4 else edge)
    if not broken:
        entablature(g,a,x+.213,y,z+1.186,.267,.833,.234,paint,glow)
        g.beam(axis(a,x+.213,z+1.192,y),axis(a,x-.533,z+1.211,y),.118,.104,edge)
        g.pan(a,x-.351,z+1.181,.394,.276,.136,iron,y,.4)
        for s in (-1,1):
            g.pan(a,x-.33,z+1.14,.309,.016,.018,lamp,y+.141*s)
            g.pan(a,x-.503,z+.876,.012,.012,.542,alloy,y+.065*s)
            g.pan(a,x-.504,z+.581,.084,.083,.058,glow,y+.065*s,.39)
    entablature(g,a,x-.057,y,z,.584,.833,.223,paint)
    for i in range(7):
        g.pan(a,x-.312,z+.081,.15,.074,.181,rail,y+.103*(i-3),.12,-.117)
        g.pan(a,x-.389,z+.181,.057,.051,.041,glow,y+.103*(i-3))
def slipway():
    g=Batch("断弦 / 龙骨")
    for s in (-1,1):
        for i in range(5):
            p=s*(.27+.484*i)
            entablature(g,0,-.16,p,-.929,.709,.472,.275,russet if i%3 else salt,lamp)
            for u in (-.51,.239):
                g.pan(0,u,-.897,.095,.526,.342,lead,p,.32)
                g.pan(0,u,-.715,.032,.41,.02,ice if i%3 else lamp,p)
                g.pan(0,u,-1.091,.217,.174,.164,alloy,p,.21)
        for j in range(10):
            x=-.264+.454*(j%2)
            g.beam((x,.242*s,-.852),(-.166+(j-4)*.074,s*(.014-.043*(j%3)),-.79-.076*(j%5)),.031,.025,goldleaf)
    g.commit()
    for s in (-1,1):
        g=Batch("断弦 / "+("上甲板" if s>0 else "下甲板"))
        for i in range(3):
            y=s*(.554+i*.815)
            berth(g,0,-1.13,y,-.742,i==1 if s>0 else i!=2,russet,red)
            if i==1:antenna(g,0,-1.211,-.626,1.54,.021,y+.23,bloom)
            g.pan(0,-.981,-.878,.952,.363,.249,iron,y,.35)
        g.commit()
    g=Batch("断弦 / 弃船")
    for i in range(7):
        x=.835+.08*m.sin(i*.5)
        y=.282*i-1.216
        entablature(g,0,x,y,-.33,.42+.15*m.sin(i),.275,.403,lead if i%4 else russet,ice)
        for s in (-1,1):
            g.pan(0,x+.261*s,-.183,.144,.203,.452,iron if i%3 else salt,y,.11,-.161*s,.81)
            g.pan(0,x+.298*s,-.224,.051,.094,.032,ice,y)
            g.pan(0,x+.161*s,-.127,.026,.255,.032,solar,y)
    for j in range(4):
        truss(g,pi/2,(-1.39,-.404),(-2.116+j*.153,-.573+j*.199),.064,.024,7)
    g.commit()

def locks():
    for i in range(4):
        a=pi*.5*i+.239
        g=Batch("折线坞 / 分区 %d"%(i+1))
        z=-1.136+.559*i
        truss(g,a,(.913,z-.234),(2.511,z-.194),.161,.048,17,solar)
        g.pan(a,1.741,z-.116,1.822,.275,.235,lead,0,.31)
        for step in range(4):
            x=1.121+step*.403
            entablature(g,a,x,0,z,.393,.717,.296,salt if step%2 else verdigris,ice)
            for s in (-1,1):
                tilt=s*.235
                g.pan(a,x,z+.27,.198,.094,.561,iron,.423*s,.27,0,1,tilt)
                g.pan(a,x,z+.535,.235,.161,.181,edge,.551*s,.3)
                g.pan(a,x,z+.642,.094,.038,.042,bloom,.551*s)
        berth(g,a,2.397,0,z+.091,i%2,verdigris,ice)
        for s in (-1,1):
            truss(g,a+s*.299,(1.131,z-.074),(1.391,z+.524),.063,.016,7)
        g.commit()
    g=Batch("折线坞 / 中轴",0,.013)
    for j in range(5):
        r=.627+.063*(j%2)
        z=-1.49+.16*j
        g.band(r,z,.09,.131,lead if j%2 else alloy,72)
        g.band(r+.039,z+.043,.018,.015,bloom,84)
        for i in range(18):
            g.pan(i*tau/18,r,z,.149,.086,.135,salt if i%4 else solar,0,.24)
    g.commit()


def elevator():
    g=Batch("天梯 / 断缆")
    for i in range(3):
        a=i*tau/3+.63
        d=1.019+i*.173
        for side in (-1,1):
            g.pan(a,d,0,.031,.036,4.712,edge,.13*side)
            g.pan(a,d-.086,.062,.009,.011,4.822,lamp,.116*side)
        for j in range(20):
            z=j*.226-2.148
            g.pan(a,d,z,.137,.4,.076,iron if j%4 else goldleaf,cut=.19)
            g.beam(axis(a,d,z,-.139),axis(a,d,z+.223,.139),.012,.018,edge)
            g.pan(a,d+.093,z+.018,.036,.251,.022,red if j%8==1 else lamp)
            if (j+i)%7==3:
                g.pan(a,d,z+.036,.279,.249,.563,lead,0,.35,.034,.74)
                entablature(g,a,d+.172,0,z+.081,.309,.242,.251,russet,lamp)
        truss(g,a,(d,1.669),(.522,2.051),.078,.039,14)
        truss(g,a,(d,-1.722),(.725,-1.89),.121,.047,11)
    g.commit()
    g=Batch("天梯 / 终点")
    arch(g,.513,2.144,.262,.192,.132,5.49,16,goldleaf,lamp)
    for i in range(8):
        a=i*pi/4
        g.pan(a,.482,2.416,.242,.182,.507,edge,0,.19,-.247,.56)
        antenna(g,a,.339,2.579,.183+i*.041,.009)
        g.pan(a,.435,2.438,.086,.07,.525,goldleaf,0,.19,-.219)
    g.commit()
    g=Batch("天梯 / 坠落大厅",0,-.013)
    arch(g,.863,-2.067,.231,.321,.084,5.331,23,russet,lamp)
    for i in range(13):
        a=.2+.386*i
        g.pan(a,.671,-2.432,.171,.194,.711,lead,0,.183,.245,.56)
        g.pan(a,.614,-2.415,.097,.122,.672,solar,0,.111,.244,.32)
        g.pan(a,.577,-2.844,.046,.081,.192,signal,0,.19)
    g.commit()


def temple():
    g=Batch("引潮 / 链结")
    arch(g,1.291,-1.19,.232,.256,-.733,5.549,32,verdigris)
    arch(g,.735,-1.53,.164,.181,0,tau,17,goldleaf,lamp)
    for j in range(14):
        a=tau*j/14
        truss(g,a,(.704,-1.589),(1.331,-1.258),.096,.035,9)
        g.pan(a,.769,-1.768,.266,.266,.591,iron,0,.18,.413,.86)
        g.pan(a,.886,-1.746,.111,.127,.514,salt,0,.13,.386,.73)
    g.commit()
    for k in range(2):
        g=Batch("引潮 / 演算列阵 %d"%(k+1))
        for i in range(3):
            a=(k+i*2)*pi/3
            # Six astronomical fins unfold above the empty rotunda.
            top=1.262+.862*k
            for j in range(11):
                u=j/10
                f=1.212+.512*m.sin(pi*u)+.154*u
                z=-1.02+(top+1.02)*u
                h=(top+1.02)*.101
                w=.51*(1.24-u*.86)
                slant=.144*m.cos(pi*u)+.024
                g.pan(a,f,z,.189,w,h*1.016,edge if j%4==3 else verdigris,0,.327,slant,.996)
                g.pan(a,f-.121,z,.073,w*.77,h*.874,brine,0,.16,slant)
                g.pan(a,f-.176,z,.043,w*.316,h*.723,bloom if j not in (3,4,8) else teal,0,.27,slant)
                for s in (-1,1):
                    g.pan(a,f+.067,z,.118,.045,h*1.047,goldleaf,s*w*.485,.122,slant,.917,-s*.019)
                    g.pan(a,f+.108,z,.041,.147,h*.68,iron,w*.23*s,.125,slant,.827)
                if not j%3:
                    g.pan(a,f,z-.41*h,.32,w*1.28,h*.153,solar,cut=.26)
            antenna(g,a,1.346,top+.051,.358,.018,0,frost)
        g.commit()
    g=Batch("引潮 / 潮汐表盘",0,-.019)
    for j in range(3):
        d=.462+.239*j
        z=1.13-.181*j
        g.band(d,z,.122,.072,lead,96)
        g.band(d+.069,z,.021,.026,ice if j==1 else bloom,112,0)
        for i in range(34):
            a=i*tau/34
            g.pan(a,d,z+.039,.171,.032,.028,edge if i%4 else goldleaf)
            if not i%5:
                g.pan(a,d,z+.182,.037,.036,.281,edge,cut=.24,lean=.091)
                g.pan(a,d+.043,z+.341,.029,.023,.035,frost)
    g.commit()

def prismatic(g,a,r,z,width,height,count,key):
    rng=random.Random(key)
    for i in range(count):
        # Fractured basalt with extruded planes. Individual caps delaminate
        # as the crystal is stretched towards its common stress direction.
        tilt=rng.random()*tau
        scale=.36+rng.random()*.641 if i else 1.04
        d=r+(rng.random()-.5)*width*2
        y=(rng.random()-.5)*width*2
        h=height*scale
        radius=width*(.19+rng.random()*.357)
        dx=height*(rng.random()-.46)*.24
        dy=height*(rng.random()-.5)*.25
        low=[];mid=[];cap=[]
        for j in range(6):
            v=tilt+j*tau/6
            u,w=radius*m.cos(v),radius*m.sin(v)
            low.append(axis(a,d+u*.77,z+abs(u)*.25,y+w*.76))
            mid.append(axis(a,d+u+dx,z+h*.77,y+w+dy))
            cap.append(axis(a,d+u*.38+dx*1.117,z+h*.954+u*.342,y+w*.38+dy*1.117))
        if h<0:
            low.reverse()
            mid.reverse()
            cap.reverse()
        g.loft((brine,teal,crystal,edge,lead)[i%5],low,mid)
        g.loft((crystal,salt,glacier,edge)[i%4],mid,cap)
        if i%4==0:
            p,q=mid[0],mid[1]
            g.beam(p,q,.009,.01,bloom)
            g.beam(low[0],p,.005,.008,ice)

def cavern():
    for k in range(2):
        g=Batch("霜镜 / "+("晶顶" if k else "晶床"))
        for i in range(11):
            a=i*.441-.693+.17*k
            z=1.536 if k else -1.793
            prismatic(g,a,1.828,z,.51,(1-2*k)*(.85+(i*33%8)*.184),15,k*100+i)
        g.commit()
    g=Batch("霜镜 / 折射塔")
    for i in range(5):
        a=-.168+i*.736
        height=.743+.252*(i%2)
        g.pan(a,1.118,-.628,.244,.602,1.79,salt,0,.32,-.182,.728)
        g.pan(a,.987,-.54,.14,.524,1.722,brine,0,.26,-.177,.67)
        for j in range(9):
            g.pan(a,1.025-.019*j,-1.268+.182*j,.079,.457-.013*j,.151,crystal if j!=1 else bloom,0,.27,-.014,.97)
        antenna(g,a,1.02,.263,height,.021,0,bloom)
        entablature(g,a,1.12,0,-1.426,.571,.733,.276,edge,ice)
    g.commit()
    g=Batch("霜镜 / 透镜组",0,.022)
    arch(g,.787,.851,.082,.064,-1.283,3.13,16,edge,ice)
    arch(g,.807,.786,.066,.069,2.118,2.307,10,teal)
    g.commit()


def necropolis():
    for s in (-1,1):
        g=Batch("陵园 / "+("祭廊" if s>0 else "镜廊"))
        for j in range(9):
            if (s<0 and j==1) or (s>0 and j==5):continue
            z=-1.076+.126*m.cos(j*.5)
            x=(j-4)*.617
            y=s*(.923+.391*m.cos(j*.767))
            h=1.61-.875*m.sin(j*.938)
            entablature(g,0,x,y,z,.604,.641,.212,sepia,lamp)
            for u in (-1,1):
                g.pan(0,x,z-.239,.676,.047,.163,lead,y+.287*u,.09)
                g.pan(0,x,z-.183,.619,.028,.019,lamp,y+.287*u)
            g.pan(0,x,z+h*.5,.411,.367,h,brine,y,.411,.116,.624)
            g.pan(0,x+.063,z+h*.51,.376,.399,h,goldleaf,y,.237,.112,.49)
            g.pan(0,x+.071,z+h*.387,.347,.432,h*.774,lead,y,.326,.101,.693)
            for side in (-1,1):
                for k in range(7):
                    g.pan(0,x+.012*k,z+.235+h*.069*k,.106+.094*m.sin(k*1.92),.014,.023,cassia if k%3 else lamp,y+side*(.217-.004*k))
                g.pan(0,x+.116,z+h*.61,.029,.019,h*.706,sepia,y+s*.183,.052)
            g.pan(0,x+.113,z+h*1.033,.177,.173,.042,lamp,y,.408)
            g.pan(0,x+.117,z+h*1.083,.184,.178,.071,solar,y,.313,.0,.641)
            g.pan(0,x-.079,z-.547,.218,.257,.719,iron,y,.167,.13,1.79)
        g.commit()
    g=Batch("陵园 / 铸钟")
    arch(g,.766,1.346,.089,.195,-.812,5.276,22,sepia,lamp)
    arch(g,.653,1.601,.112,.186,-.762,5.121,20,salt,lamp)
    for i in range(8):
        a=-.617+i*.634
        g.pan(a,.467,1.997,.143,.121,.971,alloy,cut=.24,lean=-.393,taper=.52)
        g.pan(a,.417,2.05,.074,.059,.712,solar,cut=.143,lean=-.346)
    g.spine(0,0,0,1.706,.142,1.43,11,goldleaf,.53)
    g.spine(0,0,0,.962,.103,.223,12,lamp,.361)
    g.commit()

def strongroom():
    g=Batch("无昼 / 舱底")
    for j in range(4):
        d=1.367-j*.157
        z=-1.224-j*.126
        g.band(d,z,.226,.144,iron if j!=2 else goldleaf,88,.33)
        g.band(d+.117,z,.033,.029,bloom,116,0)
    arch(g,.712,-1.683,.146,.138,0,tau,23,salt)
    for j in range(17):
        a=j*tau/17
        truss(g,a,(.59,-1.852),(1.36,-1.243),.049,.014,11)
        g.pan(a,.813,-1.869,.193,.211,.627,lead if j%4 else teal,0,.28,.096)
        g.pan(a,.74,-2.191,.128,.106,.034,frost,0,.26)
    g.commit()
    for k in range(3):
        a=tau*k/3
        g=Batch("无昼 / 库门 %d"%(k+1))
        arch(g,1.477,-.927,.275,.306,a-.871,1.74,12,edge)
        for j in range(5):
            b=a+(j-2)*.313
            for i in range(6):
                z=-.652+i*.281
                d=1.387-.033*i+.127*k
                if k==2 and j==0 and i>1:continue
                g.pan(b,d,z,.439,.446,.274,lead if j%2 else iron,0,.153,-.037,.94)
                g.pan(b,d+.23,z,.11,.333,.194,salt if i in (0,5) else alloy,0,.234,-.026)
                for s in (-1,1):
                    g.pan(b,d+.26,z,.124,.081,.089,brine,s*.113,.13)
                    g.pan(b,d+.33,z,.054,.032,.039,lamp if (i+j)%4==1 else bloom,s*.113)
                g.pan(b,d-.216,z,.087,.239,.192,teal,0,.29)
                g.pan(b,d-.278,z,.042,.209,.031,bloom)
            g.pan(b,1.177+k*.127,1.0,.482,.334,.284,edge if j%2==0 else goldleaf,0,.211,-.096,.8)
        g.commit()
    g=Batch("无昼 / 合印",0,.023)
    arch(g,.967,1.493,.186,.211,-.413,4.821,19,goldleaf,bloom)
    for j in range(10):
        a=j*.5-.308
        g.pan(a,.917,1.634,.65,.213,.128,lead,0,.31,0,.657)
        g.pan(a,.593,1.657,.13,.084,.101,bloom,0,.24)
    g.commit()


def card(i):
    # The same parts in a real orthographic survey image, against alpha.
    # Centre and size come from the actual mesh so long antennae remain visible.
    from mathutils import Quaternion
    scene.render.resolution_x=660
    scene.render.resolution_y=460
    scene.render.image_settings.color_mode='RGBA'
    scene.render.image_settings.quality=88
    scene.cycles.samples=16
    scene.cycles.max_bounces=4
    camera=(2.61,-4.2,2.493)
    cam.location=Vector(camera)*2.7
    face(cam)
    if i in (2,3,5,6,7,9):
        q=cam.rotation_euler.to_quaternion()@Quaternion((0,0,1),m.radians(19 if i%2==0 else -21))
        cam.rotation_euler=q.to_euler()
    bpy.context.view_layer.update()
    basis=cam.matrix_world.to_3x3()
    inv=basis.inverted()
    seen=[inv@(p.matrix_world@v.co) for p in parts for v in p.data.vertices]
    lo=Vector(min(q[j] for q in seen) for j in range(3))
    hi=Vector(max(q[j] for q in seen) for j in range(3))
    mid=(hi+lo)*.5
    cam.location+=basis@Vector((mid.x,mid.y,0.))
    cam.data.ortho_scale=1.069*max(hi.x-lo.x,(hi.y-lo.y)*660/460)
    scene.render.filepath=str(output/f'{7605+i}.webp')
    bpy.ops.render.render(write_still=True)

def cast():
    import os
    designs={8:necropolis,9:strongroom,5:temple,7:cavern,3:elevator,1:slipway,4:locks,2:orrery,6:well}
    selection={int(i) for i in os.getenv('SW_REEF_JOBS','').split(',') if i}
    for i,design in sorted(designs.items()):
        if selection and i not in selection: continue
        design()
        export(7605+i,(2.45,-3.01,2.31),(3.7,-5.2,2.8),base=10000,occlusion=harbor_shadows())
        card(i)
        for obj in parts:
            bpy.data.objects.remove(obj,do_unlink=True)
        parts.clear()
        for mesh in list(bpy.data.meshes):
            if not mesh.users: bpy.data.meshes.remove(mesh)

if __name__=='__main__':
    cast()
