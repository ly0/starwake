"""星潮 · 云海交换所. Two orbital trading halls, SWD1 meshes built in Blender.
blender -b --factory-startup -t 5 -P tools/ship/consulate.py -- web/art/soundings
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from harbor_foundry import *

citrine=mat("Sun deck",(.67,.291,.04),.56,.35)
oyster=mat("Pearl shell",(.57,.63,.604),.67,.31)
basalt=mat("Slate glass",(.045,.042,.053),.62,.17)
jadeglass=mat("Sea glass",(.016,.34,.32),.47,.22)
filament=mat("Copper tube",(.97,.392,.084),.4,.21,2.4)
line=mat("Arc lamp",(.12,.87,.74),.26,.24,3.2)

def portico(g,n,r,z,sign,metal,trim,light):
    """Alternating hangars, express shuttle stops and illuminated gangways."""
    step=m.tau/n
    g.band(r,z,.154,.069,iron,144)
    g.band(r-.084,z+.031*sign,.023,.069,trim,144)
    g.band(r+.061,z+.044*sign,.085,.024,metal,144)
    g.band(r+.081,z-.028*sign,.024,.009,light,144,0)
    prefix=g.title
    for i in range(n):
        if i==n//2:
            g.commit()
            g.title=prefix+" / 对岸"
            # Both quays share the rotation of the incoming deck.
            layer(g.title,layers[-1]["pull"],spin=layers[-1]["spin"])
        a=i*step
        g.sweep(a+.059*step,step*.879,r+.033,z+.044*sign,.161,.057,metal if i%5 else trim,5,.4)
        g.sweep(a+.076*step,step*.78,r+.026,z+.077*sign,.148,.025,edge,5)
        for j in range(6):
            b=a+step*(.103+j*.131)
            g.pan(b,r+.118,z+.041*sign,.009,r*step*.074,.011,light if (j+i)%9 else frost)
            g.pan(b,r+.084,z+.088*sign,.04,r*step*.116,.012,metal)
        g.pan(a,r+.054,z,.208,.062,.165,alloy,0,.42)
        g.pan(a,r+.132,z-.034*sign,.124,.042,.057,trim,0,.27)
        g.pan(a,r+.186,z-.033*sign,.02,.032,.029,light)
        if not i%3:
            g.pan(a,r+.208,z,.19,.089,.019,metal,0,.3)
            g.pan(a,r+.222,z+.022*sign,.141,.057,.036,char)
            for side in (-1,1):
                g.pan(a,r+.242,z+.041*sign,.139,.006,.005,frost,side*.025)
                g.pan(a,r+.252,z-.036*sign,.014,.008,.087,trim,side*.038)
                g.pan(a,r+.252,z-.085*sign,.011,.01,.012,signal,side*.038)

def customs():
    # Three fluted red-bronze stacks around a free spinning counting hall.
    g=Batch("边卫馆 / 天秤")
    g.spine(0,0,0,.193,.223,1.06,24,sepia,.39)
    g.spine(0,0,0,-.291,.164,1.093,24,iron,1.43)
    for j in range(30):
        r=.152+.067*(1-j/29)
        z=-.83+j*.039
        g.band(r,z,.056,.028,brass if j%5 else edge,48)
        if j%3==0:g.band(r,z+.015,.052,.009,filament,48,0)
    for i in range(3):
        g.commit()
        g=Batch("边卫馆 / 塔楼 %d"%(i+1))
        a=m.tau*i/3+.43
        truss(g,a,(.14,.099),(.843,.115),.111,.019,13)
        truss(g,a,(.156,-.66),(.673,-.06),.071,.018,8)
        truss(g,a,(.186,.362),(.586,.821),.061,.015,8)
        for side in [-1,1]:
            g.pan(a,.54,-.014,.967,.11,.123,sepia,.101*side,.28)
            g.pan(a,.49,.092,.741,.036,.071,solar,.113*side,.32)
        g.pan(a,.765,.18,.263,.26,1.782,basalt,0,.27,-.281,.61)
        g.pan(a,.808,.192,.227,.215,1.936,oxblood,0,.4,-.284,.464)
        g.pan(a,.691,.563,.185,.139,1.39,solar,0,.5,-.208,.45)
        g.pan(a,.65,.851,.081,.091,1.063,sepia,0,.5,-.127,.48)
        g.pan(a,.603,1.217,.014,.024,.332,filament,0,.28,-.042,.77)
        g.spine(a,.603,0,1.389,.008,.231,10,edge,.46)
        g.spine(a,.603,0,1.511,.005,.019,7,signal)
        for s in [-1,1]:
            y=s*.102
            g.pan(a,.858,.115,.046,.023,1.782,alloy,y*.9,.31,-.279,.7,-.052*s)
            g.pan(a,.883,.087,.019,.021,1.703,filament,y*.9,.31,-.265,.7,-.052*s)
            g.pan(a,.944,-.351,.071,.106,.896,citrine,y,.4,-.122,.95)
            g.pan(a,.974,-.451,.054,.085,1.007,iron,y*1.011,.41,-.128,.62)
            truss(g,a,(.892,-.739),(.995,-.076),.027,.009,12)
            g.pan(a,.939,-.801,.059,.068,.341,edge,y,.29,-.047,1.34)
            g.pan(a,.982,-.967,.013,.02,.184,solar,y)
            for j in range(29):
                t=j/29;z=.164+t*.909
                d=.921-.138*t
                g.pan(a,d,z,.05,.049-.021*t,.027,solar if j%4 else ceramic,y*(.49-.21*t),.37)
                g.pan(a,d+.026,z,.003,.024-.011*t,.007,lantern,y*(.49-.21*t))
        for j in range(12):
            g.pan(a,.984+.009*j,-.176-.054*j,.123,.187,.039,sepia if j%4 else brass,0,.29)
            for k in range(7):
                g.pan(a,1.047+.009*j,-.176-.054*j,.007,.012,.008,lantern if (k+j)%3 else iron,.021*(k-3))
    g.commit()
    g=Batch("边卫馆 / 称量街",-.18,.091)
    portico(g,33,1.182,-.203,-1,sepia,citrine,lantern)
    g.band(1.117,-.221,.046,.174,oxblood,132)
    g.band(1.137,-.155,.048,.009,filament,132,0)
    g.commit()
    g=Batch("边卫馆 / 文档层",.543,-.073)
    portico(g,24,.386,.494,1,oxblood,brass,filament)
    g.commit()
    g=Batch("边卫馆 / 地计仪",-.943,-.062)
    g.spine(0,0,0,-.99,.126,.36,64,basalt,1.43)
    for j in range(12):
        d=.18+.234*(1-j/12)**.57
        z=-.877-.023*j
        g.band(d,z,.064,.019,solar if j%3 else sepia,84,.36)
        for k in range(15):
            a=k*m.tau/15+j*.047
            g.sweep(a,.272,d+.031,z,.005,.007,filament,7)
    g.spine(0,0,0,-1.238,.018,.41,24,alloy,4)
    g.band(.058,-1.237,.02,.061,lantern,48)
    g.commit()


def archive():
    """A pair of broken crescents sheltering a pale-green astronomical observatory."""
    g=Batch("考古馆 / 观测塔")
    g.spine(0,0,0,-.407,.128,1.228,52,iron,1.19)
    g.spine(0,0,0,-.948,.052,.951,24,alloy,2.54)
    g.band(.082,-1.28,.038,.03,line,48)
    for j in range(8):
        a=j*m.tau/8
        g.pan(a,.218,-.645,.097,.105,1.21,teal,0,.55,.194,1.4)
        g.pan(a,.238,-.743,.037,.027,.938,line,0,.21,.153,1.14)
        g.pan(a,.273,-.513,.085,.051,1.156,oyster,0,.34,.182,1.43)
        g.pan(a,.239,.084,.187,.059,.238,brass,0,.47)
        truss(g,a,(.148,-.828),(.481,-.193),.022,.012,11)
    for i in range(2):
        s=1 if i==0 else -1
        g.commit()
        g=Batch("考古馆 / 环翼 %d"%(i+1))
        aa=i*m.pi+.2
        arc=2.41-.43*i
        d=1.126-.193*i
        z=.174-.391*i
        for a in (aa-.735,aa,aa+.735):
            truss(g,a,(.228,z-.308),(d,z-.073),.057,.015,10)
            g.pan(a,d*.585,z-.065,d*.831,.113,.108,teal,0,.31)
            g.pan(a,d*.585,z-.008,d*.84,.052,.014,jadeglass)
            g.pan(a,d*.585,z+.005,d*.81,.003,.009,line)
        for k in range(4):
            g.sweep(aa-arc/2,arc,d+.066*k-.128,z,.063,.122 if k%2 else .075,teal if k<3 else alloy,72,.46)
            g.sweep(aa-arc/2,arc,d+.066*k-.123,z+.065,.037,.012,jadeglass if k%2 else line,72)
        g.sweep(aa-arc*.531,arc*1.062,d+.117,z,.045,.021,frost,84,.35)
        for j in range(33):
            if j==17:
                g.commit()
                g=Batch("考古馆 / 书库 %d"%(i+1))
            t=j/32;a=aa+arc*(t-.5)
            h=.197+.643*m.sin(t*m.pi)**1.84
            for r,c in enumerate([iron,teal,oyster]):
                size=h*(.57+.187*r)*(.89 if j%7 else 1.27)
                radius=d+.077-.078*r
                u=z+s*size*.5
                g.pan(a,radius,u,.078,.056,size,c,0,.52,-s*size*.331,.76 if s>0 else 1.36)
                g.pan(a,radius-size*.167,z+s*size,.063,.036,.008,brass if j%4 else line,0,.38)
                if r==0:
                    for k in range(7):
                        q=(k+.5)/7
                        g.pan(a,radius+.043-q*size*.335,z+s*size*q,.014,.035,.009,line if (k+j)%5 else brass)
                if r==2 and j%3==0:
                    g.spine(a,radius-size*.155,0,z+s*(size+.081),.006,.197,12,brass)
                    g.spine(a,radius-size*.155,0,z+s*(size+.182),.005,.016,10,signal)
            for side in (-1,1):
                g.pan(a,d+.119,z-.043*s,.083,.016,.037,edge if j%3 else brass,side*.011,.28)
                g.pan(a,d+.163,z-.043*s,.01,.009,.011,lantern,side*.011)
            g.pan(a,d+.063,z-.102*s,.092,.058,.129,teal,0,.49)
            if j%4==2:
                g.pan(a,d+.108,z-.186*s,.215,.089,.103,brass,0,.43)
                g.pan(a,d+.217,z-.181*s,.005,.069,.069,night)
                g.pan(a,d+.221,z-.181*s,.006,.045,.036,starlight)
    g.commit()
    g=Batch("考古馆 / 天舟栈桥",-.271,-.068)
    portico(g,24,.493,-.29,-1,teal,oyster,line)
    g.commit()
    g=Batch("考古馆 / 球面校准",.315,.162)
    for j in range(19):
        x=-1.1+.11*j
        r=.286*m.cos(x)
        g.spine(0,0,0,.446+.286*m.sin(x),r,.03,48,jadeglass if j%4 else line,m.cos(x+.11)/m.cos(x))
    for j in range(16):
        a=j*m.tau/16
        for k in range(9):
            f=-1.16+.218*k
            g.beam(axis(a,.314*m.cos(f),.446+.314*m.sin(f)),
                axis(a,.314*m.cos(f+.214),.446+.314*m.sin(f+.214)),.012,.017,edge if j%4 else brass)
    g.band(.294,.451,.036,.017,frost,96)
    g.commit()
    g=Batch("考古馆 / 黄道环",.735,-.07)
    for z,r in ((.777,.341),(.865,.428),(.961,.53)):
        g.band(r,z,.069,.043,teal,120,.3)
        g.band(r-.033,z,.018,.018,line,128)
        for i in range(40):
            a=i*m.tau/40
            g.pan(a,r,z+.023,.087,.037,.012,oyster if i%4 else brass,0,.24)
            if not i%5:
                g.pan(a,r+.043,z+.082,.021,.016,.187,edge,0,.23,.083,.66)
                g.pan(a,r+.086,z+.176,.013,.008,.012,frost)
    g.commit()

if __name__=='__main__':
    for i,design in enumerate((customs,archive)):
        design()
        export(7604+i,(2.45,-3.01,2.31),(3.7,-5.2,2.8),base=10000,occlusion=harbor_shadows())
        for obj in parts:
            bpy.data.objects.remove(obj,do_unlink=True)
        parts.clear()
        for mesh in list(bpy.data.meshes):
            if not mesh.users: bpy.data.meshes.remove(mesh)

