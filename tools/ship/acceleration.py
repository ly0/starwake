"""Original tidal engines and derelict reliquaries. Blender background script.
blender -b -t 5 --factory-startup -P tools/ship/acceleration.py -- web/art/soundings
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from harbor_foundry import *

aurora=mat("Polar emission",(.09,.78,.927),.18,.22,4.8)
garnet_line=mat("Salt light",(.963,.373,.153),.21,.3,3.4)
alabaster=mat("Sandstone",(.409,.367,.31),.46,.37)
flint=mat("Vitreous",(.169,.108,.092),.6,.32)
lichen=mat("Cobalt green",(.042,.154,.163),.65,.23)
umber=mat("Ochre",(.502,.23,.061),.65,.31)
serum=mat("Coronal",(.348,.177,.917),.21,.25,3.1)

def colonnade(deep):
    n=5 if deep else 3
    body,guard,trim,dye=(flint,sepia,alabaster,garnet_line) if deep else (iron,alloy,steel,aurora)
    for k in range(n):
        a=m.tau*k/n+.371
        sign=1 if k%2 else -1
        g=Batch("阻尼骨架 %d"%(k+1))
        g.pan(a,.633,0,.164,.212,1.956,carbon,cut=.33)
        g.pan(a,.604,.013,.134,.256,1.736,body,cut=.54)
        g.pan(a,.611,-.035,.106,.194,2.148,guard,cut=.14)
        for side in (-1,1):
            y=.142*side
            g.pan(a,.642,-.012,.054,.037,1.932,body,y,.32)
            g.pan(a,.622,-.027,.038,.019,1.767,brass,y*1.13)
            g.pan(a,.608,-.086,.016,.01,1.551,edge,y*1.16)
            g.pan(a,.548,-.034,.036,.029,1.861,steel,y*.639,.32)
            g.pan(a,.534,-.026,.017,.012,1.848,dye,y*.63)
            g.pan(a,.583,-.038,.046,.017,1.717,carbon,y*1.17)
            g.pan(a,.651,.008,.114,.081,1.912,alloy,y*.69,.24)
            g.pan(a,.542,.047,.027,.009,1.766,lantern,y*.207)
        for i in range(17):
            z=.109*(i-8)
            odd=i%2==0
            mat=guard if i%3 else body
            g.pan(a,.701,z,.109,.188,.104,mat,cut=.31,lean=.01,taper=.931)
            g.pan(a,.727,z-.019,.081,.138,.055,iron,cut=.22)
            g.pan(a,.758,z,.032,.116,.091,body if odd else sepia,cut=.25)
            g.pan(a,.779,z-.003,.023,.087,.081,char)
            for j in range(4):
                g.pan(a,.79,z-.024+j*.014,.011,.074,.006,dye if i%4==0 and j==2 else steel)
            for side in (-1,1):
                y=.131*side
                g.pan(a,.666,z-.019,.171,.04,.038,edge if i%3==0 else guard,y,.28,.009)
                g.pan(a,.731,z+.032,.054,.026,.029,body,y*.951,.23)
                g.pan(a,.738,z+.032,.023,.011,.006,lantern if odd else edge,y*1.06)
                g.pan(a,.606,z,.149,.024,.011,iron,y*1.21)
                g.pan(a,.583,z,.116,.029,.005,trim,y*1.23)
                g.pan(a,.56,z,.104,.053,.037,guard,y*.431,.33)
                g.pan(a,.504,z,.014,.049,.025,dye,y*.432)
        for end in (-1,1):
            z=.984*end
            g.pan(a,.617,z,.218,.202,.238,body,cut=.31,lean=-.056*end,taper=.858)
            g.pan(a,.741,.97*end,.074,.103,.304,guard,cut=.39,lean=-.083*end)
            g.pan(a,.606,1.111*end,.153,.167,.175,trim,cut=.21,lean=-.026*end)
            g.pan(a,.678,1.104*end,.056,.099,.117,body,cut=.25,lean=-.027*end)
            g.pan(a,.587,1.215*end,.126,.159,.049,iron,cut=.29)
            g.pan(a,.581,1.243*end,.087,.115,.012,char)
            for side in (-1,1):
                y=.083*side
                g.pan(a,.579,1.238*end,.113,.044,.183,carbon,y,.23,-.027*end)
                g.pan(a,.613,1.244*end,.072,.047,.147,guard,y,.26,-.031*end)
                g.pan(a,.558,1.316*end,.047,.044,.097,edge,y,.21,-.019*end)
                g.pan(a,.546,1.367*end,.034,.023,.012,lantern,y)
                g.pan(a,.576,1.247*end,.051,.031,.019,dye,y*.429)
                for j in range(6):
                    g.pan(a,.627-j*.004,(1.034+j*.022)*end,.104,.023,.014,trim if j%3 else body,y*1.391)
            for j in range(7):
                g.pan(a,.719-j*.004,(1.025+j*.021)*end,.039,.067,.012,guard if j%3 else alloy)
        g.commit()
    for sign in [-1,1]:
        g=Batch("引流轮组" if sign>0 else "出口轮组",sign*.8)
        base=sign*.652
        for off,d,w,h,c in [(-.082,.587,.103,.075,guard),(.038,.587,.158,.157,body),
                             (.004,.497,.049,.154,carbon),(-.064,.46,.045,.057,guard),
                             (.024,.457,.023,.048,dye),(.092,.448,.041,.062,body),
                             (.127,.461,.019,.017,dye),(.137,.55,.139,.026,lead),
                             (.163,.546,.118,.028,carbon),(.18,.537,.048,.013,brass)]:
            g.band(d,base+off*sign,w,h,c,80)
        count=30 if deep else 24
        da=m.tau/count
        for i,(a,c,s) in enumerate(steps(count)):
            g.sweep(a,da*.927,.644,base+.036*sign,.118,.146,guard if i%5 else trim,4,.28)
            g.sweep(a+.01,.74*da,.687,base-.016*sign,.076,.159,iron,4,.25)
            g.sweep(a+.02,.41*da,.714,base,.037,.109,guard if i%4 else sepia,3,.22)
            g.sweep(a+.025,.346*da,.734,base,.008,.018,lantern if i%3==0 else steel,3)
            g.sweep(a,.65*da,.579,base+.154*sign,.095,.083,body if i%5 else trim,4,.33)
            g.pan(a,.651,base+.111*sign,.168,.062,.103,guard,cut=.34)
            g.pan(a,.648,base+.162*sign,.043,.021,.033,dye if i%3 else lantern)
            for j in range(4):
                w=a+da*(.136+.196*j)
                g.pan(w,.485,base+.144*sign,.094,.019,.061,guard if j%2 else body,cut=.21)
                g.pan(w,.478,base+.179*sign,.044,.01,.008,trim if j%3 else lantern)
            if i%3==1:
                # Paired diagonal tension rods crossing the clear span between wheel and rotor.
                for side in [-1,1]:
                    g.beam(axis(a,.594,sign*.604,.027*side),axis(a+.137,.498,sign*.333,.051*side),.018,.021,guard)
        g.commit()

        g=Batch("偏转电枢" if sign==1 else "回流电枢",sign*.41,.11*sign)
        g.band(.438,sign*.248,.055,.132,iron,92)
        g.band(.416,sign*.291,.01,.034,dye,92,0)
        g.band(.382,sign*.282,.033,.029,guard,92)
        g.band(.354,sign*.281,.027,.018,dye,92,0)
        for i,(a,c,s) in enumerate(steps(36)):
            g.pan(a,.459,sign*.262,.063,.046,.139,alloy if i%3 else trim,cut=.29)
            g.pan(a,.497,sign*.273,.029,.034,.087,body)
            g.pan(a,.515,sign*.278,.011,.026,.041,brass if i%4 else lantern)
            for j in range(3):
                g.pan(a,.402,sign*(.222+.045*j),.061,.026,.013,brass if j%2 else guard)
            if i%3==1:
                g.pan(a,.427,sign*.133,.049,.038,.164,guard,cut=.22,lean=-.028*sign)
                g.pan(a,.436,sign*.076,.012,.024,.109,dye)
        g.commit()


def reliquary(ruin):
    randomizer=random.Random(8079)
    base,top,light=(flint,alabaster,garnet_line) if ruin else (iron,steel,aurora)
    n=5 if ruin else 4
    g=Batch("封存器")
    g.spine(0,0,0,0,.236,.998,2*n,char)
    g.spine(0,0,0,0,.189,1.316,2*n,base)
    for i in range(15):
        z=(i-7)*.071
        g.band(.225+.064*m.cos(i*.226),z,.039,.037,light if i%3==1 else top,48)
        g.band(.249+.064*m.cos(i*.226),z,.049,.026,base,48)
    for j,(a,c,s) in enumerate(steps(n*2)):
        g.pan(a,.287,.094,.066,.062,.984,base,cut=.27,lean=-.046)
        g.pan(a,.328,.099,.026,.014,.821,light if j%2==0 else steel,lean=-.046)
    g.commit()
    for side in (-1,1):
        g=Batch("外环" if side==1 else "内环",.725*side,.042*side)
        g.band(.339,.507*side,.119,.121,iron,60)
        g.band(.353,.581*side,.069,.027,light,60)
        for i,(a,c,s) in enumerate(steps(n*3)):
            g.pan(a,.339,.513*side,.198,.087,.154,top if i%3 else base,cut=.2)
            g.pan(a,.367,.603*side,.109,.056,.077,base,cut=.24)
            g.pan(a,.371,.647*side,.065,.031,.014,lantern)
            g.pan(a,.328,.708*side,.087,.067,.233,lead,cut=.37,lean=-.113*side)
            if i%3:
                g.pan(a,.268,.822*side,.066,.041,.128,edge,cut=.17)
                g.pan(a,.258,.906*side,.037,.022,.067,light)
            else:
                g.spine(a,.369,0,.779*side,.021,.4,7,carbon)
                g.spine(a,.369,0,.996*side,.009,.039,6,signal)
        g.commit()
    g=Batch("库门",.25,-.018)
    for i,(a,c,s) in enumerate(steps(n,.176)):
        lean=.235*(-1)**i if ruin else .067
        z0=.14*(-1)**i if ruin else .017
        g.pan(a,.421,z0,.19,.318,.99,base,cut=.237,lean=lean)
        g.pan(a,.513,z0,.087,.268,1.052,top,cut=.31,lean=lean)
        g.pan(a,.542,z0,.086,.215,.97,iron,cut=.2,lean=lean)
        for j in range(12):
            z=.08*(j-5.5)
            if ruin and randomizer.random()<.175:continue
            d=.571+z*lean
            g.pan(a,d,z0+z,.093,.296,.072,alloy if j%3==1 else top,cut=.31,lean=lean*.08)
            g.pan(a,d+.05,z0+z,.036,.266,.049,carbon,lean=lean*.043)
            for k in range(6):
                y=(k-2.5)*.038
                mat=randomizer.choice([light,top,base,light,iron,lantern,steel])
                g.pan(a,d+.071,z0+z,.012,.024,.022,mat,y)
        for side in [-1,1]:
            y=.151*side
            g.pan(a,.474,z0,.103,.055,1.225,base,y,.41,lean*1.247)
            g.pan(a,.469,z0,.057,.059,1.161,brass if ruin else edge,y*1.14,.19,lean*1.169)
            g.pan(a,.483,z0,.026,.012,1.103,light,y*1.361,.18,lean*1.113)
            for j in range(8):
                z=.13*(j-3.5)
                g.pan(a,.478+z*lean,z0+z,.191,.038,.053,steel if j%2 else iron,y*1.217,.21)
    g.commit()
    g=Batch("尘埃带",-.242,.015)
    for i in range(167 if ruin else 54):
        d=randomizer.uniform(.742,1.416)
        a=randomizer.random()*m.tau
        z=randomizer.uniform(-.453,.455)+.132*m.sin(3*a)
        s=randomizer.uniform(.009,.142 if ruin else .091)
        mat=randomizer.choice([top,sepia,rail,iron,alloy,brass]) if i%15 else light
        g.pan(a,d,z,s*.686,s*.547,s,mat,0,.41,s*randomizer.uniform(-1.1,1.1),randomizer.uniform(.21,.94),s*.327)
    g.commit()


if __name__=='__main__':
    for i in range(4):
        if i<2: colonnade(i==1)
        else: reliquary(i==3)
        export(7600+i,(2.45,-3.01,2.31),(3.7,-5.2,2.8),base=10000,occlusion=harbor_shadows())
        for obj in parts:
            bpy.data.objects.remove(obj,do_unlink=True)
        parts.clear()
        for mesh in list(bpy.data.meshes):
            if not mesh.users: bpy.data.meshes.remove(mesh)

