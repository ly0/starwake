"""星潮 / 无声织群. Four uncrewed seagoing shapes and their matching wrecks.

Hull +X points along the thrust axis, +Z faces the dorsal surface. All
geometry, including broken laminations, is made locally. The same frame
rails, joining collars and hull sections appear after structural failure.
Blender -b --factory-startup -t 4 -P tools/ship/undertow.py -- web/art/soundings
"""
import os
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from wayward import *
from streamform import X,Y,Z,Skin,tube,smooth_metal
from mathutils import Quaternion, Matrix
# Signal tint is replaced on the web by the drive's actual charge.
fire=mat("Ion pump",(.413,.916,1.),.11,.212,3.84)
ash=mat("Burnt lacquer",(.047,.029,.024),.37,.756)
opaline=mat("Nacre",(.71,.642,.552),.57,.223)
amberglass=mat("Amber seam",(.374,.126,.036),.66,.316)
rubber=mat("Neoprene",(.014,.02,.03),.26,.473)
copper=mat("Dilute copper",(.892,.427,.196),.81,.246)
reef=mat("Obsidian",(.021,.072,.089),.69,.17)
cinder=mat("Thermal cut",(.954,.119,.017),.18,.29,4.97)
charcoal=mat("Carbon weave",(.063,.079,.084),.69,.421)
azure=mat("Azuline",(.061,.283,.499),.54,.274)
iceglass=mat("Optical band",(.143,.738,.971),.2,.26,1.93)


distant=False

def frame(rotation=0,d=(0,0,0)):
    return Matrix.Translation(Vector(d))@Matrix.Rotation(rotation,4,'X')

# Cross sections split at the pressure rings. Each break has an independent
# rigid body at a baked rest pose and an actual cut face, with no alpha masks.
class Body(Batch):
    def __init__(self,title,xf=None,pivot=None,rate=0):
        Batch.__init__(self,title)
        self.transform=xf if xf is not None else Matrix.Identity(4)
        if pivot is not None:
            layers[-1].update(axis=(1,0,0),pivot=pivot,spin=rate)
    def pan(self,a,d,z,sx,sy,sz,mat,y=0,cut=0,lean=0,taper=1,dy=0):
        if distant and sx*sy*sz < .00032:
            return
        super().pan(a,d,z,sx,sy,sz,mat,y,0 if distant else cut,lean,taper,dy)
    def beam(self,p,q,u,v,mat):
        if not distant or u*v>=.0019:super().beam(p,q,u,v,mat)
    def sweep(self,a,angle,d,z,width,rise,mat,n=5,rounding=0):
        if distant:
            n=max(2,int(n*.35))
            rounding=0
        super().sweep(a,angle,d,z,width,rise,mat,n,rounding)
    def spine(self,a,d,y,z,r,h,n,mat,tip=1):
        super().spine(a,d,y,z,r,h,max(8,n//4) if distant else n,mat,tip)
    def commit(self):
        if not self.buffers:
            layers.pop()
            return
        for paint,(vertices,faces) in self.buffers.items():
            for i,v in enumerate(vertices): vertices[i]=self.transform@Vector(v)
        start=len(parts)
        super().commit()
        for p in parts[start:]:smooth_metal(p.data,.65)

# Draw barrels across the radial plane with their bore left open.
across=Matrix.Rotation(pi/2,4,'Y')

def rotator(g,r,x,width,height,paint,count=36,gap=.0,f=1.,a=0):
    start=len(g.buffers.get(paint,([],[]))[0])
    g.sweep(a,tau*f-gap,r,x,width,height,paint,count,.27)
    vs=g.buffers[paint][0]
    for i in range(start,len(vs)):vs[i]=across@Vector(vs[i])

def disc(g,x,r,h,paint,n=32,tip=1.):
    start=len(g.buffers.get(paint,([],[]))[0])
    g.spine(0,0,0,x,r,h,n,paint,tip)
    vs=g.buffers[paint][0]
    for i in range(start,len(vs)):vs[i]=across@Vector(vs[i])

def plating(g,x,y,z,l,w,h,paint,angle=0,slant=.02):
    d,ofs=x*m.cos(angle)+y*m.sin(angle),-x*m.sin(angle)+y*m.cos(angle)
    g.pan(angle,d,z,l,w,h,paint,ofs,.44,slant,.834)
    g.pan(angle,d-l*.08,z+h*.535,l*.628,w*.74,h*.139,paint,ofs,.524,slant*.3,.834)
    # A sacrificial belly cassette. At an arbitrary roll up to a third
    # of these bottom plates can face the camera.
    g.pan(angle,d-slant*.31,z-h*.532,l*.86,w*.803,h*.133,alloy,ofs,.27,-slant*.186,.889)
    g.pan(angle,d-slant*.56,z-h*.616,l*.784,w*.671,h*.065,brine,ofs,.28)
    g.pan(angle,d+l*.115-slant*.5,z-h*.66,l*.433,w*.646,h*.083,paint,ofs,.354)
    for i in range(4):
        g.pan(angle,d+(.062*i-.297)*l-slant*.5,z-h*.69,l*.032,w*.483,h*.065,copper if i==0 else edge,ofs,.14)
    for i in (-1,1):
        g.pan(angle,d+l*.081-slant*.5,z-h*.705,l*.365,w*.047,h*.061,amberglass,ofs+i*w*.194)

def bind(p,s,shift=(0,0,0)):
    return (Matrix.Translation(Vector(p)+Vector(shift))@
        Matrix.Rotation(s[2],4,'Z')@Matrix.Rotation(s[1],4,'Y')@Matrix.Rotation(s[0],4,'X')@
        Matrix.Translation(-Vector(p)))

def fractal(g,rng,x,y,z,size,n=13):
    # Jagged laminations and scores terminate in glowing joints.
    for i in range(n):
        k=rng.uniform(.07,.67)*size
        h=rng.uniform(.012,.093)*size
        ox=x+rng.uniform(-.26,.25)*size
        oz=z+rng.uniform(-.43,.43)*size
        oy=y+rng.uniform(-.38,.37)*size
        g.beam((ox-.17*k,oy,oz),(ox+k,oy+rng.uniform(-h,h),oz+rng.uniform(-2,2)*h),h,h*.61,[charcoal,alloy,ash,copper][i%4])
        if i%4==0:g.pan(0,ox+k,oz,.17*k,.41*h,.633*h,cinder,oy)

def loose(k,n):
    rng=random.Random(9824+k*133)
    for group in range(2):
        g=Body('散落的甲片 '+str(group))
        for i in range(n):
            a=rng.uniform(0,tau)
            d=rng.uniform(.31,1.41)
            x,y,z=rng.uniform(-1.96,1.69),d*m.cos(a),d*m.sin(a)
            l=rng.uniform(.03,.2)
            g.pan(a,x,z,l,l*.43,l*.21,alloy if i%3!=2 else ash,y,.31,-l*.31,.58)
            if i%4==0:g.pan(a,x,z+.101*l,l*.73,l*.17,l*.027,cinder if i%8==0 else copper,y,.26)
        g.commit()


def bight(k,dead):
    # Forward lenses and data spindle. Four nested collars instead of a
    # solid nose, clear sight through the phasing wheel from either flank.
    r=[0,.227,.352,.284,.43][k]
    x=[0,.36,.694,.34,.44][k]
    coat=[alloy,opaline,reef,ceramic,amberglass][k]
    hv=fire if not dead else ash
    seed=random.Random(172+k)
    brace=bind((.17,0,0),(.44,-.44,.18),(.31,.04,.19)) if dead else None
    g=Body('视束 · 晶核',brace)
    disc(g,x-.153,r*.83,.586,iron,48,.89)
    disc(g,x+.137,r*.65,.275,brine,40,.61)
    disc(g,x+.272,r*.39,.036,hv,36,.82)
    disc(g,x+.293,r*.23,.025,frost if not dead else cinder,36,.61)
    for i in range(5):
        rotator(g,r*(.935-i*.082),x-.272+i*.124,r*.173,.096,coat if i%2==0 else alloy)
        rotator(g,r*(.933-i*.084),x-.211+i*.124,r*.113,.019,iceglass if not dead else ash)
    for i in range(16):
        a=i*tau/16
        g.beam((x-.342,r*.83*m.cos(a),r*.83*m.sin(a)),
        (x-.438,m.cos(a)*r*1.23,m.sin(a)*r*1.23),.038,.038,lead)
        g.beam((x+.169,m.cos(a)*r*.62,m.sin(a)*r*.62),(x+.31,m.cos(a)*r*.49,m.sin(a)*r*.49),.031,.016,solar)
    if dead:fractal(g,seed,x-.599,0.,0.,r*1.6)
    g.commit()
    for j in [-1,1]:
        g=Body('潮环 '+str(j),brace,pivot=(x,0,0),rate=j*(.173 if k==4 else .427) if not dead else 0)
        count=[0,4,7,3,8][k]
        sx=x+.041+j*.174
        radius=r*(1.338 if j<0 else 1.142)
        for i in range(count):
            a=tau*(i+.127*j)/count
            if dead and i in (1,2):continue
            rotator(g,radius,sx,.098,.187,iron,9,.055,1/count,a)
            rotator(g,radius+.031,sx,.067,.122,coat,9,.08,1/count,a+.017)
            rotator(g,radius+.071,sx,.014,.019,hv,9,.137,1/count,a+.039)
            rotator(g,radius-.042,sx+.091,.078,.023,copper,9,.1,1/count,a+.01)
            for n in range(6):
                b=a+(n+.5)*tau*.153/count
                u=m.cos(b)*(radius+.057)
                v=m.sin(b)*(radius+.057)
                g.beam((sx-.092,u,v),(sx-.03,u*1.031,v*1.031),.015,.009,copper if n%2==0 else amberglass)
        g.commit()
    # Pump drums and fluted spine.
    g=Body('动力舱 · 轴承')
    disc(g,-.38,r*.73,1.49,lead,40,.71)
    disc(g,-1.117,r*.763,.12,iron,48,1.)
    rotator(g,r*.608,-1.188,r*.12,.047,copper,39)
    rotator(g,r*.41,-1.18,r*.18,.043,hv,39)
    disc(g,-1.188,r*.32,.047,hv,35,.88)
    for i in range(8):
        at=-1.042+.157*i
        rotator(g,r*(.748-i*.013),at,.095 if i%3 else .146,.091,alloy if i%2==0 else reef,31)
        rotator(g,r*(.735-i*.013),at+.047,.051,.016,amberglass if dead else iceglass,31)
    for i in range(20):
        a=tau*i/20
        y,z=r*m.cos(a),r*m.sin(a)
        g.beam((-1.025,y*.8,z*.8),(.195,y*.6,z*.6),.023,.039,edge if i%2 else copper)
        if i%2==0:g.beam((-.91,y*.88,z*.88),(-.42,y*.802,z*.802),.012,.031,rubber)
    if dead:fractal(g,seed,.2,0,0,.326,24)
    g.commit()


# A blade is a series of distinct canted shells instead of a scaled wing.
# Lofts curve around an open channel, exposing alternating rows of braces.
def blade(k,index,n,dead):
    phase=tau*index/n
    e=index%2
    seed=random.Random(k*72842+index)
    length=[0,3.39-e*.34,2.648+e*.518,2.45,3.15-.624*e][k]
    widths=[0,.246,.437,.293,.338][k]
    ztilt=[0,.185,-.15,.085,-.13][k]
    width=widths*(1.07 if not e else .794)
    trim=[None,amberglass,solar,copper,opaline][k]
    paint=[None,opaline,reef,teal,amberglass][k]
    if dead and index%3==2: return
    scale=[0,.437,.674,.603,1.074][k]
    first=-1.648+.1*e
    xf=frame(phase)
    if dead and index%3==0:
        xf=xf@bind((-.66,scale,0),(.32,-.236,-.14),(.055,.26,.195))
    g=Body('浮叶 '+str(index+1),xf)
    foot=.317*scale
    a=.73*scale
    g.beam((-.86,foot,0),(-.945,a,.07),.142,.132,lead)
    g.beam((-.26,foot,0),(-.879,a,.051),.083,.138,iron)
    g.beam((-.538,foot,.02),(-.626,a,.025),.113,.118,trim)
    for j in range(6):
        xi=-1.088+.073*j
        g.pan(0,xi,-.097,.053,.246,.063,iron if j%2 else alloy,a,.317,.011)
        g.pan(0,xi,-.138,.034,.163,.028,ash if dead else amberglass,a,.262)
        g.pan(0,xi,-.158,.019,.053,.019,copper,a,.114)
    plating(g,-.791,.708*scale,0,.812,.333,.136,alloy,.093)
    for i in range(5):g.pan(0,-1.+i*.106,.071,.065,.195,.033,trim if i%4==0 else alloy,a,.24)
    # Open exit vanes at each branch of the engine.
    for i in range(3):
        x=first+i*.129
        y=a+.009*i
        g.pan(0,x,0,.112,width*.761,.153,iron,y,.36,0,.934)
        g.pan(0,x-.064,0,.024,width*.57,.087,fire if not dead else ash,y,.26)
        for s in (-1,1):
            g.pan(0,x+.01,s*.082,.092,width*(.82-.093*i),.038,paint,y,.37,-.02,.84)
            g.pan(0,x-.039,s*.112,.036,width*.722,.021,trim,y,.29)
    # Follow the long edge of a single bent valve. Its cavities, return
    # plates, vanes and lights are sections of the same pressure surface.
    # Wrecks use a shorter, torn interval of the original frame.
    def rail(u):
        x=first+u*length
        twist=.5*m.sin(pi*u)
        if k==1:
            y=scale*(.763+.726*m.sin(3*u)+.388*u*u)
            z=.157*m.sin(6*u)
            b=width*(.764+.537*m.sin(4*u)+.059*u)
        elif k==2:
            y=scale*(.702+.479*m.sin(4.89*u)+.641*u)
            z=ztilt*(u+.37)*m.sin(3*u)
            b=width*(.747+.367*m.sin(7*u)+.051*u)
            twist=-.281*u
        elif k==3:
            theta=pi*u*.917
            y=scale*(.71+.966*m.sin(theta))
            z=.044+.132*m.sin(theta)
            x=first+(1-m.cos(theta))*length*.5
            b=width*(1.053-.658*u)
        else:
            y=scale*(.701+.43*m.sin(3.5*u)-.228*u)
            z=ztilt*(e-.5)*5.29*m.sin(pi*u)
            b=width*(.663+.456*m.sin(3*u))
            twist=(1-2*e)*1.024*m.sin(pi*u)
        taper=1-.78*max(0.,(u-.825)/.175)**1.712
        return Vector((x,y,z)),b*taper,twist

    def cross(u):
        center,r,t=rail(u)
        tangent=(rail(min(1.,u+.0001))[0]-rail(max(0.,u-.0001))[0]).normalized()
        outward=Z.cross(tangent).normalized()
        axial=tangent.cross(outward).normalized()
        q=m.cos(t)*outward+m.sin(t)*axial
        return center,q*r*.819,tangent.cross(q)*r*.506
    leaf=Skin(cross,(0,.856,.629,.971,.763)[k],.093)
    end=(.418+.397*(index%2)) if dead else 1.
    intervals=[(.014,end)]
    if dead and index%3:intervals=[(0.,.146),(.265,end)]
    for start,stop in intervals:
        last=stop-start
        leaf.body(g,ash if dead else reef,11 if distant else 41,7 if distant else 19,start,stop)
        for i in range(3 if distant else 5):
            inc=tau/(3 if distant else 5)
            angle=inc*(i-.483)
            tone=(paint,trim if k!=1 else salt,iron,lead,paint)[i]
            leaf.patch(g,tone,start+last*.029,stop-last*.039,angle,angle+inc*.929,
                       9 if distant else 27,3 if distant else 6,1.128,.953,.021,
                       skew=last*(-.043 if i%2 else .053),taper=.111,rise=.083)
        if distant:continue
        for side in (-1,1):
            def angles(low,high):return sorted((side*low,side*high))
            lo=start+last*.026
            hi=stop-last*.03
            leaf.patch(g,rubber,lo,hi,*angles(.714,1.487),27,5,1.239,1.117,.017,taper=.117)
            leaf.patch(g,trim,lo,hi,*angles(1.491,1.579),28,2,1.27,1.129,.019)
            leaf.patch(g,ash if dead else fire,lo,hi,*angles(.853,.914),28,1,1.269,None,0)
            count=max(2,int(last*[0,14,13,17,11][k]))
            for i in range(count):
                t=lo+(hi-lo)*(i+.18)/count
                step=(hi-lo)/count
                leaf.patch(g,iron if i%3 else paint,t,t+.451*step,*angles(1.07,1.483),
                           2,3,1.314,1.196,.051,skew=step*side*.403,rise=.108)
                leaf.patch(g,iceglass if not dead else cinder,
                           t,t+.356*step,*angles(1.65,1.706),2,1,1.231,None,0)
            # A second string in negative space ties into the end bearings.
            if k in (1,3):
                def race(t):
                    u=lo+t*(hi-lo)
                    return leaf.point(u,side*2.61,1.054+1.063*m.sin(pi*t))
                tube(g,trim,race,.012,31,6,Z)
                tube(g,ash if dead else iceglass,lambda t:race(t)+Z*.009,.004,32,5,Y)
            for i in range(3):
                o=lo+(hi-lo)*(.157+i*.219)
                leaf.patch(g,opaline if i!=2 else trim,o,o+.127*(hi-lo),*angles(1.927,2.745),
                           7,4,1.256,1.128,.022,skew=.041*side*(hi-lo),taper=.21)
        if dead:
            fractal(g,seed,*rail(stop)[0],width,17)
    if not dead:
        p,u,v=cross(1.)
        tangent=u.cross(v).normalized()
        for sign in (-1,1):
            a=leaf.point(.91,0. if sign==1 else pi,1.033)
            b=p+u*sign*.917+tangent*(.196 if k==1 else .089)
            tube(g,trim,lambda t:a.lerp(b,t)+u*.16*m.sin(t*pi),.013,6,6,Z)
            if not distant:
                tube(g,fire,lambda t:b+t*tangent*.043,.0087,3,5,Z)
    g.commit()
    if dead and index%2==0:return
    # The brace splits into two curved load paths reaching the actual
    # attachment point of the radial leaf. Their outer web remains open.
    g=Body('侧向支架 '+str(index+1),xf)
    middle=.371 if k!=3 else .457
    for s in (-1,1):
        a=Vector((-.332+s*.132,.172,s*.064))
        b=leaf.point(middle+s*.038,pi+s*.379,.911)
        def arch(t):
            return a.lerp(b,t)+X*(s*.211*m.sin(pi*t))+Z*(s*.108*m.sin(pi*t))
        tube(g,iron if s>0 else copper,arch,.047 if k>1 else .029,6 if distant else 18,5 if distant else 8,Z)
        if not distant:tube(g,frost if not dead else ash,lambda t:arch(t)+Z*(s*.029),.008,11,6,Y)
    g.commit()


def wheel(k,dead):
    # Repair tenders carry a light open bail. The oldest spool carries two
    # larger indexing drums, with a gap down the spine for stowed tenders.
    for side in ([-1,1] if k==4 else [1]):
        x=-.319*side
        radius=.923 if k==3 else 1.244+.078*side
        g=Body('回路 '+str(side),pivot=(x,0,0),rate=0 if dead else -.124*side)
        count=12 if k==4 else 6
        for i in range(count):
            if dead and (i==1 or i>count*2/3):continue
            a=tau*i/count
            rotator(g,radius,x,.084,.112,iron,9,.013,1/count,a)
            rotator(g,radius+.052,x,.051,.146,opaline if k==3 else solar,10,.064,1/count,a)
            rotator(g,radius+.056,x+.069,.029,.013,ash if dead else frost,10,.104,1/count,a+.041)
            rotator(g,radius+.004,x-.055,.031,.019,ash if dead else fire,10,.089,1/count,a+.041)
            for b0 in [-1,1]:
                rotator(g,radius+.074,x+.053*b0,.019,.014,ash if dead else amberglass,10,.076,1/count,a+.032)
            rotator(g,radius+.086,x,.023,.042,ash if dead else lead,10,.11,1/count,a+.033)
            for n in range(5):
                b=a+.022+n*.063
                g.beam((x-.071,radius*m.cos(b),radius*m.sin(b)),(x-.109,(radius-.066)*m.cos(b),(radius-.066)*m.sin(b)),.029,.039,copper)
        g.commit()

def build(k,dead):
    bight(k,dead)
    n=[0,3,4,2,6][k]
    for i in range(n):blade(k,i,n,dead)
    if k>=3:wheel(k,dead)
    if dead:loose(k,58)

if __name__=='__main__':
    selection={int(i) for i in os.getenv('SW_WING_JOBS','').split(',') if i}
    for j in range(1,17):
        if selection and j not in selection:continue
        distant=j>8
        build(1+(j-1)%4, (j-1)%8>=4)
        export(7614+j,(2.47,-5.111,2.619),(3.,-4.,2.),base=10000,occlusion=harbor_shadows())
        if not distant:card(9+j)
        for obj in parts:
            bpy.data.objects.remove(obj,do_unlink=True)
        parts.clear()
        for mesh in list(bpy.data.meshes):
            if not mesh.users:bpy.data.meshes.remove(mesh)

