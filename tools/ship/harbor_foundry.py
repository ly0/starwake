"""Starwake · 星环式港区. Modular hard-surface architecture for the far harbours.
 
Sections are built directly as manifold meshes, batched by surface treatment
inside each rotating assembly. No 3rd-party models, decals, or texture files.
"""
import random
from bench_module import *

alloy = mat("Clad steel", (.101,.145,.182), .74, .33)
edge = mat("Iridium", (.405,.50,.54), .74, .27)
iron = mat("Blue oxide", (.042,.074,.118), .68, .39)
char = mat("Cavern", (.009,.014,.027), .3, .43)
ceramic = mat("Habitat", (.55,.548,.488), .44,.40)
rail = mat("Asphalt", (.069,.074,.094), .34,.47)
sepia = mat("Bronze glazing", (.182,.097,.036), .78,.37)
enamel=mat("Lead white", (.68,.656,.573), .42,.28)
signal = mat("Emergency light", (1,.077,.025),.12,.29,5.7)
lantern = mat("Gallery", (1,.532,.167),.27,.28,4.4)
frost = mat("Flight line", (.36,.89,1.), .13,.33,6.4)
glacier = mat("Shuttle bay", (.058,.39,.84),.45,.24,1.6)
starlight = mat("Atrium", (.056,.59,.78),.32,.28,2.1)
oxblood = mat("Wine lacquer", (.239,.024,.012),.53,.3)
teal = mat("Cool enamel", (.025,.172,.189),.43,.34)
solar = mat("Gold tanks",(.577,.285,.071),.75,.41)

def axis(a,d,z,y=0):
    c,s=m.cos(a),m.sin(a)
    return (c*d-s*y,s*d+c*y,z)

class Batch:
    """A collection of indexed bevel bands inside a linked rigid part."""
    def __init__(self, title, delta=0, rate=0):
        self.buffers={}
        self.title=title
        layer(title,(0,0,delta),spin=rate)

    def push(self, material, v, faces):
        x,y=self.buffers.setdefault(material,([],[]))
        i=len(x)
        x.extend(v)
        y.extend(tuple(i+j for j in face) for face in faces)

    def commit(self):
        start=len(parts)
        for c,(v,f) in self.buffers.items():
            name=self.title+'/'+c.name
            mesh=bpy.data.meshes.new(name)
            mesh.from_pydata(v,[],f)
            mesh.update()
            obj=bpy.data.objects.new(name,mesh)
            bpy.context.collection.objects.link(obj)
            obj.data.materials.append(c)
            parts.append(obj)
        if getattr(self, 'rolled', False):
            from dockplate import brush
            brush(parts[start:])
        self.buffers.clear()

    def loft(self, mat, low, top):
        # Sections run counterclockwise as seen from the top.
        n=len(low)
        f=[tuple(reversed(range(n))),tuple(range(n,2*n))]
        f.extend((i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n))
        self.push(mat,low+top,f)

    def pan(self, a,d,z, sx,sy,sz,mat,y=0,cut=0,lean=0,taper=1,dy=0):
        def points(scale,t,h,k):
            w,l=sx*scale*.5,sy*scale*.5
            if cut:
                e=min(w,l)*cut
                q=[(-w,-l+e),(-w+e,-l),(w-e,-l),(w,-l+e),
                   (w,l-e),(w-e,l),(-w+e,l),(-w,l-e)]
            else:
                q=[(-w,-l),(w,-l),(w,l),(-w,l)]
            return [axis(a, u+d+t, z+h, v+y+k) for u,v in q]
        self.loft(mat,points(1,-.5*lean,-sz*.5,-dy*.5),
                  points(taper,.5*lean,sz*.5,.5*dy))

    def beam(self,p,q,u,v,mat):
        lo,hi=Vector(p),Vector(q)
        n=(hi-lo).normalized()
        cross=Vector((0,0,1)) if abs(n.z)<.98 else Vector((1,0,0))
        s=n.cross(cross).normalized()
        t=n.cross(s).normalized()
        offsets=[.5*u*i*s+.5*v*j*t for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        self.loft(mat,[lo+x for x in offsets],[hi+x for x in offsets])

    def spine(self, a,d,y,z,r,h,n,mat,tip=1):
        def xyz(s,k):
            return [axis(a,d+s*c,z+k,y+s*v) for _,c,v in steps(n,a)]
        self.loft(mat,xyz(r,-.5*h),xyz(tip*r,.5*h))

    def sweep(self,a,angle,d,z,width,rise,mat,n=5,rounding=0):
        # A curved box with independently chamfered top and bottom lips.
        vertices=[];faces=[]
        x,y=width*.5,rise*.5
        b=min(x,y)*rounding
        v=[(x,-y+b),(x-b,-y),(-x+b,-y),(-x,-y+b),(-x,y-b),(-x+b,y),(x-b,y),(x,y-b)] if rounding else [(x,-y),(-x,-y),(-x,y),(x,y)]
        size=len(v)
        for i in range(n+1):
            theta=a+angle*i/n
            vertices.extend(axis(theta,d+r,z+e) for r,e in v)
            if i<n:
                for j in range(size):
                    s=i*size+j
                    k=i*size+(j+1)%size
                    faces.append((s,s+size,k+size,k))
        faces.extend([tuple(range(size)),tuple(reversed(range(n*size,(n+1)*size)))])
        self.push(mat,vertices,[tuple(reversed(f)) for f in faces])

    def band(self,d,z,w,h,mat,n=96,b=.17):
        self.sweep(.0,m.tau,d,z,w,h,mat,n,b)

def truss(g,a,p,q,width,height,n,cross=0):
    d,z=p
    x,w=q
    for s in (-1,1):
        g.beam(axis(a,d,z,s*width),axis(a,x,w,s*width),height,height,alloy)
    last=None
    for i in range(n+1):
        f=i/n
        t=axis(a,d*(1-f)+x*f,z*(1-f)+w*f,(-1)**i*width)
        if last:
            g.beam(t,last,height*.51,height*.63,edge if i%3 else cross or sepia)
        last=t


def harbor_city(k,b,r,q,paint,vein,glow):
    rand=random.Random(1021*k)
    size=q.get('size',2)
    dock=b=='works'
    refinery=b=='foundry'
    relay=b=='relay'
    moon=b=='moon'
    habitats=b=='haven'
    spokes=4 if moon or dock else 3+((size-2)%3 if habitats else k%3)
    if r=='passage':spokes=6
    h=.975+.131*size
    if dock or refinery: h*=.69
    if b not in ('haven','works','foundry'):
        return harbor_post(k,b,r,paint,vein,glow,tip=k*.05%1)
    n=spokes*3
    bright=[solar,brass,oxblood,teal,navy][k%5]
    color=oxblood if k==5333 else paint
    glass=starlight if k%3 else glacier
    tip=k*.05%1
    g=Batch("贯通主轴")
    rings=[(-1.46,.165,.575,iron,.78),(-1.064,.303,.396,alloy,.75),
           (-.837,.40,.197,carbon,.94),(-.61,.435,.26,steel,1.1),
           (-.285,.533,.49,iron,1),(.073,.523,.27,char,.91),
           (.344,.474,.30,alloy,.8),(.63,.362,.346,rail,.88),
           (.878,.32,.205,carbon,.77),(1.09,.24,.275,steel,.65),
           (1.242,.152,.105,char,1),(1.41,.128,.213,iron,.57)]
    for z,d,height,mat,taper in rings:
        g.spine(0,0,0,z*h,d,height*h,n,mat,taper)
    for z,d,w,y in [(-1.24,.253,.034,.05),(-1.12,.32,.038,.054),
                      (-.835,.417,.042,.033),(-.434,.547,.038,.05),
                      (.285,.46,.06,.052),(.551,.414,.042,.055),(.926,.283,.037,.056),
                      (1.08,.232,.04,.028),(1.263,.168,.042,.022)]:
        g.band(d,z*h,w,y,iron,48)
        g.band(d+w*.4,z*h,w*.25,.0048,glass if z>0 else lantern,48,0)
    for i,(a,c,s) in enumerate(steps(n,tip)):
        g.pan(a,.352,-.839*h,.097,.085,.55,iron,cut=.4,lean=.145)
        g.pan(a,.312,-1.05*h,.07,.094,.147,carbon,lean=.04)
        g.pan(a,.374,-.904*h,.058,.071,.132,bright,lean=.026)
        g.pan(a,.454,-.60*h,.163,.126,.39,alloy,cut=.18,lean=.119)
        g.pan(a,.532,-.36*h,.05,.19,.21,iron)
        g.pan(a,.557,-.37*h,.016,.13,.10,color)
        g.pan(a,.511,.211*h,.129,.18,.301,edge,cut=.41,lean=-.1,taper=.79)
        g.pan(a,.568,.211*h,.022,.111,.177,iron,lean=-.072)
        g.pan(a,.566,.25*h,.012,.078,.012,lantern)
        g.pan(a,.267,.951*h,.108,.095,.281,steel,cut=.12,lean=-.125)
        for j in range(7):
            g.pan(a,.523,-.175*h+.042*j,.019,.134,.017,alloy if j!=2 else glass)
    g.commit()


    g=Batch("交通桥与重载轨道",-.34)
    for i,(a,c,s) in enumerate(steps(spokes,tip)):
        truss(g,a,(.325,-.85*h),(1.42,-.182),.082,.044,11)
        truss(g,a,(.355,.622*h),(1.46,.121),.056,.037,12)
        g.pan(a,1.,-.025,.952,.294,.153,char,cut=.15)
        g.pan(a,.931,.035,.92,.122,.077,steel)
        for sign in (-1,1):
            track=.119*sign
            g.pan(a,.985,.052,.998,.058,.136,iron,track,.11)
            g.pan(a,.915,.126,.752,.014,.018,ceramic,track)
            g.pan(a,.921,.134,.742,.009,.014,glass,track)
            for j in range(12):
                u=.612+j*.062
                g.pan(a,u,-.041,.045,.029,.155,alloy,track*1.24)
                g.pan(a,u,-.039,.038,.012,.081,color if j%5 else edge,track*1.36)
                if j%3==0:
                    g.pan(a,u,-.055,.017,.004,.036,lantern,track*1.43)
        # Paired open slips, two shore cranes and a slanted armor collar.
        width=.26 if dock else .188
        g.pan(a,1.473,-.011,.371,width*1.53,.322,carbon,cut=.44)
        g.pan(a,1.62,-.01,.17,width*1.68,.284,alloy,cut=.26)
        g.pan(a,1.709,-.006,.026,width*1.51,.204,char)
        g.pan(a,1.724,-.024,.002,width*1.08,.058,glacier)
        g.pan(a,1.848,-.087,.35,width*1.56,.044,iron,cut=.25)
        g.pan(a,1.851,-.061,.34,width*1.26,.012,rail)
        g.pan(a,1.869,-.055,.261,.004,.003,frost)
        g.pan(a,1.72,.139,.336,width*1.7,.073,carbon,cut=.16)
        g.pan(a,1.71,.177,.27,width*1.28,.016,color)
        for sign in (-1,1):
            y=sign*width*.755
            g.pan(a,1.916,-.057,.4,.022,.078,alloy,y,.23)
            g.pan(a,1.907,-.013,.413,.009,.011,bright,y)
            g.pan(a,1.807,.088,.2,.032,.2,lead,y,.34,-.087)
            g.pan(a,1.808,.031,.121,.036,.122,color,y,.13,-.069)
            g.pan(a,1.835,.03,.111,.009,.015,glass,y,.2,-.015)
            g.pan(a,1.92,.141,.278,.049,.048,iron,y,.27)
            g.pan(a,2.05,.144,.024,.043,.035,lantern,y)
            for j in range(8):
                x=1.74+j*.045
                g.pan(a,x,-.053,.017,.004,.004,frost,sign*.076)
                g.pan(a,x,-.078,.026,.012,.056,steel,y*1.098)
        for j in range(5):
            g.pan(a,1.81-.046*j,.187,.022,.209,.014,steel)
    g.commit()

    g=Batch("环城客运栈",-.72,.012)
    g.band(1.526,-.01,.18,.237,carbon,120,.27)
    g.band(1.482,-.158,.132,.029,alloy,120)
    g.band(1.476,.145,.12,.028,iron,120)
    g.band(1.629,-.069,.057,.031,iron,120)
    g.band(1.633,-.049,.04,.007,glass,120,0)
    g.band(1.422,.025,.049,.036,rail,120)
    g.band(1.391,.025,.018,.008,lantern,120,0)
    g.band(1.639,.049,.006,.008,lantern,120,0)
    divisions=spokes*(7 if habitats else 5)
    for i,(a,c,s) in enumerate(steps(divisions,tip)):
        v=m.tau/divisions
        finish=[color,iron,alloy,steel,iron,bright,alloy,iron][(i+3*k)%8]
        if dock and i%5==1: continue
        g.sweep(a,v*.954,1.562,.1,.249,.112,finish,5,.27)
        g.sweep(a,v*.65,1.667,.085,.054,.065,rail,4)
        g.sweep(a+v*.09,v*.717,1.549,-.091,.277,.12,steel if i%5==1 else iron,4,.24)
        g.sweep(a+v*.126,v*.64,1.665,-.131,.039,.05,finish,4)
        g.sweep(a+v*.061,v*.39,1.688,.014,.034,.154,alloy,4,.22)
        g.sweep(a+v*.074,v*.345,1.71,.027,.013,.026,char,4)
        g.sweep(a+v*.128,v*.193,1.721,.027,.006,.007,lantern if i%4==1 else frost,4)
        g.pan(a,1.603,0,.215,.029,.33,lead,cut=.2)
        g.pan(a,1.698,.025,.084,.04,.24,alloy,cut=.36)
        g.pan(a,1.75,.057,.04,.022,.041,lantern)
        g.pan(a,1.558,-.169,.167,.124,.096,rail,cut=.27)
        g.pan(a,1.6,-.217,.074,.087,.014,bright)
        for j in range(6):
            t=a+(.23+.107*j)*v
            g.pan(t,1.57,.163,.159,.014,.018,alloy if j%2 else iron)
            g.pan(t,1.603,.176,.045,.011,.004,edge)
    g.commit()

    g=Batch("居住环与楼群",.652,-.019)
    g.band(.911,.642,.085,.066,carbon,96,.19)
    g.band(.834,.591,.055,.029,iron,96)
    g.band(.802,.595,.018,.007,frost,96,0)
    for i,(a,c,s) in enumerate(steps(n,tip)):
        v=m.tau/n
        g.sweep(a,v*.92,.891,.711,.174,.156,char,7,.17)
        g.sweep(a+.007,v*.79,.902,.776,.206,.063,ceramic if i%3==1 else alloy,6,.21)
        g.sweep(a+.018,v*.73,.987,.71,.006,.045,glass,5)
        for j in range(4):
            z=.641+j*.036
            g.sweep(a+.014,v*.8,1.001,z,.035,.026,steel if j%2 else iron,7)
        g.pan(a,.66,.614,.584,.092,.074,iron,cut=.21)
        g.pan(a,.998,.689,.12,.07,.266,color,cut=.45)
        g.pan(a,1.052,.699,.034,.05,.076,alloy)
        g.pan(a,1.045,.781,.022,.029,.011,signal)
        # Vertical service strips and antennae at district scale.
        for j in range(6):
            angle=a+(.125+.115*j)*v
            d=.863+.068*(j%2)
            altitude=rand.uniform(.034,.225)
            if refinery:altitude*=.52
            g.pan(angle,d,.805+altitude*.5,.054,.027,altitude,rand.choice([alloy,iron,ceramic,brass]),lean=-.021,taper=.71)
            g.pan(angle,d-.015,.823+altitude,.036,.017,.047,iron)
            if j%2==1:
                g.pan(angle,d-.008,.798+altitude,.04,.028,.007,lantern if j==1 else frost)
            if j==4:
                g.spine(angle,d-.014,0,.849+altitude,.004,.159,5,edge,.33)
    g.commit()

    g=Batch("天顶通信阵列",1.126)
    g.spine(0,0,0,1.492*h,.086,.182,n,rail,.74)
    g.spine(0,0,0,1.745*h,.028,.445*h,9,alloy,.38)
    g.spine(0,0,0,1.963*h,.009,.025,9,signal)
    for i,(a,c,s) in enumerate(steps(n,tip)):
        d=.294+.089*(i%2)
        z0=.613*h
        z1=(1.126+.24*m.cos(i*2.0944)+.242*rand.random())*h
        g.pan(a,d,(z1+z0)*.5,.126,.107,z1-z0,iron,cut=.43,lean=-.113,taper=.38)
        g.pan(a,d+.033,(z1+z0)*.5,.058,.072,(z1-z0)*.85,color if i%4==0 else steel,cut=.32,lean=-.088,taper=.5)
        g.pan(a,d-.043,z1-.024,.063,.071,.033,bright)
        g.pan(a,d-.047,z1+.028,.043,.036,.081,lead)
        g.spine(a,d-.048,0,z1+.156,.006,.248,5,ceramic,.4)
        g.spine(a,d-.05,0,z1+.286,.005,.01,5,signal)
        for j in range(7):
            u=j/7
            g.pan(a,d+.12-.127*u,z0+.07+(z1-z0-.14)*u,.026,.074-.045*u,.009,glass if j%3==0 else alloy)
    for i in range(4):
        g.band(.126-i*.02,(1.51+i*.028)*h,.02,.007,lantern if i==0 else edge,48,0)
    g.commit()


    keel(n,h,spokes,tip,color,bright,glass,size)
    if dock:
        frame_slip(size,tip,bright,color,glass)
    elif refinery:
        furnaces(tip,size,spokes,bright,color,glass)
    elif size>2:
        palace(spokes,tip,size,bright,color,glass)
    return (5.5, -6.3, 2.623)


def harbor_shadows():
    """Stable vertex-level ambient visibility, in local space, for the 12-byte packet."""
    from mathutils.bvhtree import BVHTree
    vertices, faces=[], []
    for obj in parts:
        mesh=obj.data
        offset=len(vertices)
        vertices.extend(v.co.copy() for v in mesh.vertices)
        mesh.calc_loop_triangles()
        faces.extend([a+offset,b+offset,c+offset] for a,b,c in (t.vertices for t in mesh.loop_triangles))
    atlas=BVHTree.FromPolygons(vertices,faces,all_triangles=True)
    rad=.34
    cache={}
    def visibility(key):
        normal=key[3:6]
        if normal not in cache:
            n=Vector(normal).normalized()
            tangent=n.orthogonal().normalized()
            bitangent=n.cross(tangent)
            cache[normal]=[n]+[(n*.551+(tangent*c+bitangent*s)*.834).normalized()
                               for a,c,s in steps(6,.5)]
        rays=cache[normal]
        origin=Vector(key[:3])/8192+rays[0]*.002
        depth=0.
        for ray in rays:
            _,_,_,d=atlas.ray_cast(origin,ray,rad)
            if d is not None:
                depth+=1-min(d/rad,1.)**.65
        return max(20,255-round(42*depth))
    return visibility


def keel(n,h,spokes,tip,color,bright,glass,size):
    g=Batch("电梯井与散热层",-1.3,-.008)
    z=-1.166*h
    g.band(.567,z,.188,.203,rail,80)
    g.band(.641,z+.024,.067,.064,carbon,80)
    g.band(.669,z+.039,.043,.009,glass,80,0)
    g.band(.563,z-.13,.192,.046,iron,80)
    g.band(.629,z-.163,.041,.023,sepia,80)
    g.band(.62,z-.181,.023,.008,lantern,80,0)
    for i,(a,c,s) in enumerate(steps(n,tip)):
        v=m.tau/n
        g.pan(a,.402,z,.314,.071,.108,iron,cut=.24)
        g.pan(a,.466,z+.098,.33,.094,.055,alloy,cut=.22,lean=-.03)
        g.pan(a,.633,z-.038,.122,.067,.29,steel if i%3 else color,cut=.3)
        g.sweep(a,.873*v,.589,z+.096,.187,.073,alloy if i%2 else lead,5,.3)
        g.sweep(a+.09*v,.609*v,.634,z-.042,.096,.089,iron,5,.3)
        g.sweep(a+.16*v,.415*v,.691,z-.052,.016,.019,glass if i%4 else lantern,4)
        truss(g,a,(.345,-.757*h),(.562,z+.145),.052,.016,5)
        g.pan(a,.596,z-.29,.091,.067,.298,iron,cut=.3,lean=.064,taper=1.36)
        g.pan(a,.632,z-.241,.065,.046,.144,bright if i%3==0 else steel,lean=.036)
        g.spine(a,.555,.005,z-.474,.019,.142,6,alloy)
        g.spine(a,.555,.005,z-.553,.008,.022,7,signal)
        for j in range(5):
            g.pan(a,.645-.006*j,z-.184-.027*j,.069,.056,.009,carbon)
    g.commit()
    g=Batch("深空中微子阵列",-1.72)
    for z,d,r,taper,mat in [(-1.321,.231,.19,.74,steel),(-1.496,.201,.177,.78,rail),
                             (-1.714,.179,.277,.68,iron),(-1.816,.088,.159,1.32,alloy)]:
        g.spine(0,0,0,z*h,d,r*h,n,mat,taper)
    for i,(a,c,s) in enumerate(steps(n,tip)):
        g.pan(a,.185,-1.536*h,.112,.038,.365,alloy,cut=.55,lean=.08)
        g.pan(a,.169,-1.756*h,.055,.038,.254,carbon,lean=.057)
        g.pan(a,.185,-1.768*h,.024,.035,.112,bright if i%4==0 else steel,lean=.03)
        g.pan(a,.135,-1.882*h,.052,.042,.194,iron,lean=.057,taper=.42)
        if i%2==0:
            g.spine(a,.114,0,-1.987*h,.009,.16,6,alloy)
            g.spine(a,.114,0,-2.048*h,.006,.018,6,signal)
    for j in range(6):
        g.band(.232-.012*j,(-1.407-.071*j)*h,.037,.024,glass if j==3 else edge,48)
    g.spine(0,0,0,-1.94*h,.055,.219*h,n,carbon,.4)
    g.band(.064,-1.902*h,.045,.019,lantern,48)
    g.commit()


def palace(spokes,tip,size,bright,color,glass):
    # Four-storey residential blocks hang clear of each of the passenger bridges.
    g=Batch("城垣俯港",-1.019)
    for i,(a,c,s) in enumerate(steps(spokes,tip)):
        d=1.162 if size==3 else 1.352
        z=-.355 if size==3 else -.489
        y=.141 if size==3 else .185
        g.pan(a,d,z,.31,.366,-z*1.64,iron,cut=.36,lean=.11,taper=1.15)
        g.pan(a,d+.135,z,.139,.302,-z*1.53,color,cut=.35,lean=.1)
        g.pan(a,d+.205,z,.058,.23,-z*1.45,carbon,cut=.41,lean=.104)
        for sign in [-1,1]:
            off=sign*y
            g.pan(a,d-.014,z,.324,.099,-z*1.73,alloy,off,.32,.11)
            g.pan(a,d+.026,z-.023,.156,.086,-z*1.54,iron,off*1.26,.22,.089)
            for j in range(8):
                k=.094-.044*j
                g.pan(a,d+.067+k*.19,z+k,.164,.018,.021,glass if j%3==0 else steel,off*1.58)
                g.pan(a,d+.218+k*.19,z+k,.052,.086,.028,lead,off*.33)
            g.pan(a,d-.078,z*1.781,.152,.076,.247,steel,off,.28,.055)
            g.pan(a,d-.13,z*1.885,.119,.06,.221,iron,off,.41,.054)
            g.spine(a,d-.153,off,z*1.925-.106,.012,.218,6,edge)
            g.spine(a,d-.153,off,z*1.925-.209,.009,.012,6,signal)
        truss(g,a,(.282,-1.022),(d-.145,z*1.641),.056,.016,13)
        for j in range(19):
            k=.034*(j-8.5)
            g.pan(a,d+.229+k*.19,z+k,.018,.076,.014,lantern if j%3==1 else alloy)
        g.pan(a,d-.059,z*1.831,.234,.244,.089,carbon,cut=.27)
        g.pan(a,d-.066,z*1.884,.15,.195,.023,bright,cut=.27)
    g.commit()
    if size<4: return
    g=Batch("大使馆回廊",1.62,.009)
    for j in range(3):
        g.band(1.87,1.157+.067*j,.176,.057,iron if j%2==0 else alloy,120,.31)
    g.band(1.975,1.199,.063,.023,glass,144)
    for i,(a,c,s) in enumerate(steps(2*spokes,tip)):
        truss(g,a,(.328,1.085),(1.83,1.228),.064,.042,17)
        g.pan(a,1.934,1.179,.191,.211,.433,steel,cut=.31,lean=.108)
        g.pan(a,1.992,1.139,.139,.153,.31,color,cut=.55,lean=.095)
        g.pan(a,1.96,1.425,.148,.138,.09,carbon,cut=.34)
        g.spine(a,1.974,0,1.613,.03,.305,8,alloy,.37)
        g.spine(a,1.974,0,1.788,.009,.036,7,signal)
        for j in range(7):
            da=a+(j+.5)*m.tau/(spokes*14)
            g.pan(da,1.872,1.329,.232,.138,.093,iron if j%2 else alloy,cut=.27)
            g.pan(da,1.882,1.379,.181,.06,.009,glass if j%2 else bright)
    g.commit()


def frame_slip(size,tip,bright,color,glass):
    # Parallel shipyards with keel blocks, long apron tracks, gantries and gantry lights.
    for side in range(2):
        g=Batch(("北" if side==0 else "南")+"船台",1.285 if side==0 else -1.5)
        a=tip+m.pi*side
        length=1.97+size*.26
        for sign in (-1,1):
            y=sign*(.38+.022*size)
            g.pan(a,1.717,.145,length, .232,.186,iron,y,.4)
            g.pan(a,1.789,.256,length*.97,.117,.073,alloy,y,.43)
            g.pan(a,1.768,.298,length*.96,.024,.011,glass,y)
            g.pan(a,1.685,.049,length*.87,.204,.108,carbon,y,.39)
            g.pan(a,2.572,.092,.966,.073,.244,color,y*1.276,.35)
            g.pan(a,2.632,.11,.79,.033,.116,alloy,y*1.355)
            for j in range(14):
                d=.706+j*(length-.505)/13
                height=.327+.107*size+.09*m.cos(j*2.7)
                g.pan(a,d,.121,.065,.291,.281,alloy,y,.13)
                g.pan(a,d,.156,.042,.322,.141,iron if j%3 else bright,y)
                g.pan(a,d,.209,.074,.025,.018,lantern,y*1.36)
                if j<4 or j%2:continue
                g.pan(a,d,.255+height*.5,.113,.127,height,lead,y,.34,-.056,.84,sign*.23)
                g.pan(a,d+.013,.388+height*.5,.085,.084,height*.66,alloy,y+sign*.17,.28,-.037)
                g.pan(a,d-.039,.252+height,.097,.205,.104,color,y+sign*.187,.28)
                g.pan(a,d-.041,.25+height,.075,.309,.044,iron,y+sign*.024,.41)
                g.pan(a,d-.041,.23+height,.047,.238,.012,frost,y+sign*.012)
                g.spine(a,d-.044,y+sign*.253,.397+height,.01,.218,6,steel)
                g.spine(a,d-.044,y+sign*.253,.509+height,.009,.015,6,signal)
            for j in range(16):
                d=1.54+.088*j
                g.pan(a,d,-.099,.042,.376,.089,alloy,y*.612,.34)
                g.pan(a,d,-.045,.047,.261,.019,glass if j%4==0 else steel,y*.612)
        g.pan(a,2.159,-.153,1.939,.395,.152,carbon,cut=.109)
        g.pan(a,2.191,-.088,1.933,.169,.132,lead)
        g.pan(a,2.287,-.02,1.623,.046,.022,glass)
        g.commit()


def furnaces(tip,size,spokes,bright,color,glass):
    # Two sizes of coolant bank. Large separators are suspended on four of the legs.
    g=Batch("低温分离罐",-1.057)
    for i,(a,c,s) in enumerate(steps(spokes*2,tip)):
        rad=.231+.037*(size-2)
        d=1.332
        for z,r,height,taper,material in ((-.244,rad*.69,.24,1.46,steel),(-.676,rad,.691,1.,iron),
                                          (-1.05,rad,.13,.62,alloy),(-1.216,rad*.62,.207,.63,rail)):
            g.spine(a,d,0,z,r,height,16,material,taper)
        for j in range(11):
            z=-.351-.066*j
            g.spine(a,d,0,z,rad+.021,.037,16,bright if j==1 else alloy if j%3 else lead)
            if j%3==0:
                g.spine(a,d,0,z+.018,rad+.011,.009,16,lantern)
        for sign in (-1,1):
            g.pan(a,d+rad*.64,-.717,.103,.103,1.16,steel,sign*rad*.735,.27)
            g.pan(a,d+rad*.729,-.722,.06,.057,.875,color,sign*rad*.903,.19)
        g.spine(a,d,0,-1.322,.115,.032,12,amber)
        truss(g,a,(.252,-1.33),(d-.027,-1.112),.087,.044,12)
    g.commit()
    g=Batch("矿石传送廊",-.769,.018)
    g.band(1.423,-1.079,.263,.126,rail,96)
    g.band(1.527,-1.078,.106,.034,lantern,96,0)
    g.band(1.424,-1.165,.224,.038,alloy,96)
    for i,(a,c,s) in enumerate(steps(48,tip)):
        g.pan(a,1.429,-1.137,.316,.065,.157,bright if i%4==0 else steel,cut=.18)
        g.pan(a,1.585,-1.077,.029,.052,.187,iron,cut=.31)
        for j in range(4):
            g.pan(a,1.63+.099*j,-1.127,.151,.045,.065,steel if j%2 else iron)
    g.commit()


def harbor_post(k,b,r,paint,vein,glow,tip):
    portal=r=='passage'
    wheel=r in ('hub','customs','bastion','barrier','passage')
    beacon=r=='beacon'
    derrick=r=='derrick'
    count={'hub':5,'bastion':6,'barrier':4,'customs':4,'tower':3,'passage':3,'derrick':4}.get(r,3)
    n=count*3
    radius=1.53 if portal else 1.27 if wheel else .665
    h=.76 if wheel else 1.22
    glass=lantern if r in ('customs','derrick') else violetblue if portal else starlight
    g=Batch("潮环立柱")
    if portal:
        g.band(1.519,.076,.29,.47,iron,100,.34)
        g.band(1.382,.068,.11,.312,carbon,100)
        g.band(1.312,.048,.038,.199,alloy,96)
        for j in range(5):
            g.band(1.304,-.082+.064*j,.056,.024,glass if j%2 else lead,96)
    else:
        for z,d,hh,c,t in [(-1.26,.111,.743,iron,2.15),(-.784,.312,.314,steel,1.31),
                            (-.361,.426,.544,char,.77),(.097,.385,.474,iron,1.16),(.521,.389,.427,alloy,.61),
                            (.911,.261,.354,lead,.83),(1.249,.155,.361,iron,.48)]:
            g.spine(0,0,0,z*h,d,hh*h,n,c,t)
        for i,(a,c,s) in enumerate(steps(n,tip)):
            g.pan(a,.396,.01,.123,.133,1.09*h,iron,cut=.25)
            g.pan(a,.408,.255*h,.166,.092,.79*h,alloy,cut=.19,lean=-.083)
            g.pan(a,.482,.161*h,.03,.051,.569*h,paint,lean=-.064)
            g.pan(a,.373,-.606*h,.177,.139,.611*h,iron,cut=.24,lean=.128)
            g.pan(a,.431,-.693*h,.107,.069,.421*h,vein,lean=.08)
            g.pan(a,.26,-1.125*h,.147,.09,.729*h,lead,cut=.28,lean=.158)
            g.spine(a,.215,0,-1.536*h,.036,.326*h,7,carbon)
            g.pan(a,.244,.829*h,.159,.087,.769*h,alloy,cut=.32,lean=-.193,taper=.59)
            for j in range(8):
                g.pan(a,.472,-.439*h+.051*j,.058,.126,.021,glass if j==3 else steel)
    g.commit()
    g=Batch("旋流增压室",.51,-.018)
    g.band(radius,.095,.267,.221,lead,96,.21)
    g.band(radius,.224,.113,.065,iron,96)
    g.band(radius-.113,-.131,.096,.125,alloy,96)
    g.band(radius+.136,.04,.066,.044,glass,96,0)
    g.band(radius+.14,.141,.031,.012,frost,96,0)
    g.band(radius+.066,.185,.09,.042,carbon,96)
    for i,(a,c,s) in enumerate(steps(n*2,tip)):
        v=m.tau/n*.5
        g.sweep(a,v*.9,radius,.24,.393,.128,iron if i%4 else paint,4,.38)
        g.sweep(a,v*.68,radius+.03,.315,.218,.061,alloy if i%3 else vein,5,.29)
        g.pan(a,radius+.122,.07,.177,.077,.507,steel,cut=.24,lean=.081)
        g.pan(a,radius+.194,.058,.071,.053,.373,lead,lean=.064)
        g.pan(a,radius+.236,.119,.025,.033,.089,glass,lean=.018)
        g.pan(a,radius+.033,-.139,.296,.121,.121,carbon,cut=.32)
        for j in range(4):
            g.pan(a+.156*v*(j+1),radius+.043,.349,.103,.018,.018,edge)
    g.commit()
    g=Batch("大气平衡翼",-.545)
    for i,(a,c,s) in enumerate(steps(count,tip)):
        d=radius+.431
        high=.886 if portal else 1.32 if r=='tower' else .513
        if not portal:
            truss(g,a,(.26,-.759*h),(d-.03,-.117),.10,.046,13)
            truss(g,a,(.291,.79*h),(d-.036,.209),.086,.043,12)
            g.pan(a,d*.5,.011,d,.271,.21,iron,cut=.19)
        g.pan(a,d,.027,.393,.411,.742,carbon,cut=.31,lean=.060)
        g.pan(a,d+.133,.09,.193,.336,.437,paint,cut=.21)
        g.pan(a,d+.177,.03,.146,.281,.182,iron,cut=.25)
        g.pan(a,d+.255,.025,.026,.233,.068,glass)
        g.pan(a,d+.009,-.354,.235,.269,.33,alloy,cut=.48,lean=.045)
        g.pan(a,d-.06,-.664,.216,.185,.557,lead,cut=.28,lean=.132,taper=1.27)
        g.pan(a,d+.026,-.653,.089,.141,.339,vein,lean=.075)
        g.pan(a,d,.31+high*.5,.22,.261,high,steel,cut=.36,lean=-.189,taper=.671)
        g.pan(a,d+.067,.21+high*.5,.211,.15,high,paint,cut=.27,lean=-.172,taper=.55)
        for sign in [-1,1]:
            y=.158*sign
            g.pan(a,d,.251,.229,.08,.523,alloy,y,.23,-.052)
            g.pan(a,d-.019,.405,.177,.043,.387,steel,y*1.206,.17,-.046)
            g.pan(a,d-.086,-.263,.19,.083,.207,steel,y,.19)
            g.spine(a,d-.098,y*.598,.483+high,.028,.441,7,alloy,.28)
            g.spine(a,d-.098,y*.598,.709+high,.009,.022,7,signal)
        for j in range(8):
            g.pan(a,d+.16-.012*j,.246+j*.046,.055,.192,.016,glass if j%3==1 else lead)
        if r in ('barrier','customs','bastion'):
            g.pan(a,d+.29,-.242,.678,.332,.106,iron,cut=.22)
            for sign in (-1,1):
                y=.137*sign
                g.pan(a,d+.359,-.171,.621,.039,.086,alloy,y,.28)
                g.pan(a,d+.39,-.129,.56,.009,.012,glass,y)
                for j in range(5):
                    g.pan(a,d+.216+j*.074,-.167,.018,.037,.226,vein,y)
    g.commit()
    if portal: return (4.85,-6.1,5.237)
    g=Batch("航标簇与导管",1.115,.027)
    for j in range(7):
        g.band(.275+j*.035,(.97+.062*j)*h,.067,.026,alloy if j%2 else glass,72)
    for i,(a,c,s) in enumerate(steps(n,tip)):
        g.pan(a,.344,1.125*h,.223,.044,.54*h,steel,cut=.34,lean=.327)
        g.pan(a,.533,1.479*h,.082,.074,.271*h,iron,cut=.33)
        g.pan(a,.573,1.594*h,.022,.038,.032,signal if i%3 else frost)
        if derrick or beacon:
            g.pan(a,.459,1.631*h,.08,.057,.694*h,alloy,cut=.32,lean=-.122,taper=.49)
            g.pan(a,.388,1.95*h,.086,.079,.142,paint,cut=.19)
            g.pan(a,.361,1.951*h,.038,.048,.079,glass)
    g.spine(0,0,0,1.529*h,.063,.695*h,n,glass if beacon else lead,.21)
    g.spine(0,0,0,1.871*h,.013,.033*h,n,signal)
    if derrick:
        g.band(.419,1.9*h,.203,.109,carbon,72)
        g.band(.489,1.98*h,.143,.036,glass,72)
        g.spine(0,0,0,2.09*h,.043,.749*h,n,glow,.736)
    g.commit()
    return (4.78,-6.185,3.14)

