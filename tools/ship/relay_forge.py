"""Starwake field instruments. Each family has a different functional head.
The market turntable and in-flight slot portrait use the same assemblies."""
from bench_module import *

def spun(profile, paint, *, arc=m.tau, angle=0, n=48, offset=Z, lean=0):
    """Closed shell from a radius/height section, optionally split into petals."""
    full = abs(arc-m.tau)<1e-6
    k = len(profile)
    vertices, faces = [], []
    for j in range(n if full else n+1):
        for r,z in profile:
            a=angle+arc*(j/n-.5)+lean*z
            vertices.append((offset[0]+m.cos(a)*r,offset[1]+m.sin(a)*r,offset[2]+z))
    for j in range(n):
        b=j*k
        c=((j+1)%n if full else j+1)*k
        for i in range(k):
            v=(i+1)%k
            faces.append((b+i,c+i,c+v,b+v))
    if not full:
        faces += [tuple(range(k)),tuple(reversed(range(n*k,(n+1)*k)))]
    mesh=bpy.data.meshes.new('Rolled alloy')
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    obj=bpy.data.objects.new('Conformal section',mesh)
    bpy.context.collection.objects.link(obj)
    mesh.materials.append(paint)
    for poly in mesh.polygons:
        poly.use_smooth=poly.index<n*k
    for edge in mesh.edges:
        a,b=edge.vertices
        if a%k==b%k or (not full and (max(a,b)<k or min(a,b)>=n*k)):
            edge.use_edge_sharp=True
    parts.append(obj)
    return obj

def collar(z,r,h,c,x=0,y=0,inner=.78):
    b=min(.025,h*.24,r*.046)
    spun([(r*inner,z),(r-b,z),(r,z+b),(r,z+h-b),(r-b,z+h),(r*inner,z+h)],
         c,offset=(x,y,0),n=36)

def tube(a,b,r,c,n=12):
    v=Vector(b)-Vector(a)
    rod((Vector(b)+Vector(a))*.5,r,v.length,c,v.to_track_quat('Z','Y').to_euler(),n=n)

def sectors(z,r,w,h,count,paint,cant=0,bow=0):
    for a,_,_ in steps(count,cant):
        spun([(r-w,z),(r-.027,z),(r,z+.02),(r+bow,z+h-.02),
              (r+bow-.025,z+h),(r+bow-w,z+h)],paint,arc=m.tau/count*.905,angle=a,n=max(5,60//count))

def wheel(r,z,count,paint,start=0):
    for a,c,s in steps(count,start):
        rod((c*r,s*r,z),.033,.028,paint,n=6)

def instruments(k,branch,role,q,*_):
    grade=(k-7340)%3
    body,trim,glow={
        'interdict': (navy,white,ice), 'shackle':(garnet,steel,ember),
        'web':(green,silver,mint),'illuminate':(orange,pearl,amber),
        'dampen':(plum,pearl,opal),'shear':(jade,blush,mint),
        'decoy':(cobalt,steel,violetblue),'jammer':(garnet,blush,opal),
        'resolve':(pearl,cobalt,ice),'surge':(orange,carbon,ice),
    }[role]
    skin=(steel,pearl,brass)[grade]
    core=(carbon,navy,night)[grade]
    layer('通用锁座',(0,0,-1.05))
    rod((0,0,-.87),.49,.27,lead,n=12)
    collar(-.998,.495,.039,skin)
    collar(-.84,.63,.095,carbon)
    collar(-.745,.67,.077,silver)
    for a,c,s in steps(6):
        box((.574*c,.574*s,-.837),(.235,.161,.236),body,(0,-.28,a))
        rod((.665*c,.665*s,-.671),.044,.081,trim,n=6)
    layer('变频电枢',(0,0,-.55),spin=.077)
    rod((0,0,-.421),.434,.49,core,n=20)
    sectors(-.651,.617,.158,.343,8+2*grade,body,.17,.075)
    for j in range(2+grade):
        collar(-.604+j*.057,.63+j*.011,.031,skin if j%2 else glow)
    collar(-.324,.702,.109,lead)
    wheel(.618,-.214,12,silver)
    layer('绝缘转台',(0,0,-.14))
    collar(-.245,.562,.146,skin,inner=.41)
    collar(-.117,.514,.036,glow,inner=.63)
    rod((0,0,-.112),.323,.174,core,n=24)
    for j in range(grade+1):
        a=-.87+j*.21
        box((.565*m.cos(a),.565*m.sin(a),-.185),(.023,.051,.079),glow,(0,0,a),.004)
    look=(4.9,-6,3.8)
    if role in ('interdict','shackle'):
        # A long baseline resonator and a compact reverse-wound clamp.
        short=role=='shackle'
        n=(3 if short else 4)+grade
        layer('驻波导轨',(0,0,.19),spin=-.14)
        for a,c,s in steps(n,.27):
            shape=[(.44,-.16),(.616,-.16),(.759,.18),(.759,.557),(.54,.835),
                   (.477,.801),(.562,.49),(.56,.18)] if short else [
                   (.411,-.15),(.57,-.15),(.731,.045),(.799,.39),(.926,.94),(.908,1.04),(.82,1.021),(.612,.37)]
            spun(shape,body,n=11,angle=a,arc=3.66/n,lean=.15)
            for d in (-.91,.91):
                line=[(.607,.03),(.755,.22),(.751,.529),(.566,.804)] if short else [(.606,-.047),(.756,.2),(.862,.638),(.939,.97)]
                pipe([(r*m.cos(a+d/n+.15*z),r*m.sin(a+d/n+.15*z),z) for r,z in line],.019,skin if d<0 else glow)
        layer('相消极针',(0,0,.82))
        rod((0,0,.351),.086,.83,brass,n=16)
        for j in range(5):
            collar(.01+.119*j,.306-.038*j,.068,skin if j%2 else trim,inner=.24)
        orb((0,0,.79 if short else .91),(.162,.162,.251 if short else .391),glow,3)
        if short:
            rim((0,0,.86),.36,.041,skin)
            rim((0,0,.882),.301,.014,glow)
        else:collar(.255,.839,.045,skin)
    elif role=='web':
        layer('冠形射网架',(0,0,.22),spin=.13)
        for a,c,s in steps(7+grade):
            tube((.423*c,.423*s,-.085),(1.078*c,1.078*s,.338),.052,skin)
            tube((.604*c,.604*s,-.156),(.98*c,.98*s,.315),.039,trim)
            orb((1.08*c,1.08*s,.347),(.102,.102,.137),body)
            rod((1.08*c,1.08*s,.448),.056,.102,glow,n=12)
        rim((0,0,.338),1.08,.033,silver)
        layer('经线编织器',(0,0,.647),spin=-.117)
        for j in range(3):
            rim((0,0,.06+j*.108),.562+j*.166,.022,glow if j!=1 else brass)
        for a,c,s in steps(7+grade):
            for d in (-1,1):
                tube((1.085*c,1.085*s,.33),(.204*m.cos(a+d),.204*m.sin(a+d),.562),.012,glow if d==1 else steel,6)
        rod((0,0,.214),.152,.641,core,n=16)
        collar(.466,.228,.105,skin,inner=.39)
        orb((0,0,.638),(.16,)*3,glow,3)
        look=(4.1,-5.9,5.6)
    elif role in ('resolve','illuminate'):
        active=role=='illuminate'
        layer('渐开折射盘',(0,0,.34),spin=.073)
        n=9+grade*2
        for a,c,s in steps(n):
            spun([(.301,-.135),(.641,-.119),(.873,.049),(1.047,.271),(1.087,.491),
                  (1.023,.525),(.823,.268),(.568,.11),(.301,.082)],body,
                 arc=m.tau/n*.936,angle=a,n=7)
            tube((.374*c,.374*s,.104),(1.049*c,1.049*s,.51),.016,skin,8)
        rim((0,0,.512),1.062,.039,skin)
        rim((0,0,.472),.99,.015,glow)
        layer('晶面馈源',(0,0,1.013))
        if active:
            rod((0,0,.193),.273,.614,lead,n=20)
            for j in range(3):collar(.274+j*.101,.331,.067,skin if j!=1 else glow)
            orb((0,0,.619),(.25,.25,.289),glow)
            for _,x,y in steps(3,.532):
                tube((.992*x,.992*y,.504),(.167*x,.167*y,1.012),.037,steel)
            collar(.953,.187,.182,trim,inner=.15)
        else:
            orb((0,0,.229),(.642,.642,.566),cobalt)
            for i in range(4):
                rim((0,0,.291+i*.099),.628-i*i*.017,.031,glow if i%2 else skin)
            collar(.73,.277,.057,brass)
            orb((0,0,.763),(.198,.198,.071),ice)
        look=(4.43,-5.54,5.7)
    elif role=='dampen':
        layer('吸收极板',(0,0,.207))
        for j in range(4):
            z=-.07+j*.173
            r=.632+.084*j
            sectors(z,r,.284,.091,5,body if j%2==0 else skin,j*.251,.039)
            rim((0,0,z+.097),r-.049,.024,glow)
        for a,c,s in steps(5):tube((.475*c,.475*s,-.102),(.741*c,.741*s,.579),.033,lead)
        layer('阻尼瓣',(0,0,.85),spin=.12)
        rod((0,0,.271),.306,.716,core,n=20)
        orb((0,0,.658),(.334,.334,.362),opal,3)
        for a,c,s in steps(6+grade):
            spun([(.26,.402),(.565,.39),(.699,.613),(.429,.996),(.344,1.061),(.433,.691)],trim,
                 arc=.575,angle=a,n=9,lean=-.61)
    elif role in ('shear','jammer'):
        radio=role=='jammer'
        layer('偏振支架',(0,0,.351))
        n=(5 if radio else 2)+grade
        for a,c,s in steps(n,.85):
            tube((.347*c,.347*s,-.17),(.736*c,.736*s,.324),.078,lead)
            rod((.725*c,.725*s,.312),.137,.703,body,n=10)
            for j in range(3):
                collar(.048+j*.094,.156,.047,skin,.725*c,.725*s)
            rod((.725*c,.725*s,.747),.036,.429,trim,n=10)
            orb((.725*c,.725*s,.933),(.075,.075,.128),glow,2)
        layer('同轴腔体',(0,0,.967),spin=-.101)
        if radio:
            for i,r in enumerate((.531,.461,.363,.281)):
                z=.007+i*.186
                sectors(z,r,.174,.149,6,skin if i%2 else body,i*.457)
                collar(z+.157,r-.051,.035,opal)
            orb((0,0,.723),(.184,.184,.233),glow)
        else:
            for a,c,s in steps(3):
                rim((0,0,.474),.581,.052,skin,(.835,0,a))
                rim((0,0,.474),.499,.018,glow,(.835,0,a))
            orb((0,0,.474),(.279,.279,.279),glow)
    elif role=='decoy':
        layer('编组弹巢',(0,0,.208),spin=.054)
        for a,c,s in steps(6):
            tube((.246*c,.246*s,-.21),(.636*c,.636*s,.074),.152,lead)
            h=.554+.167*m.cos(3*a)
            rod((.636*c,.636*s,h*.5),.241,h,body,n=8)
            collar(h-.11,.262,.112,skin,.636*c,.636*s)
            rod((.636*c,.636*s,h+.004),.169,.028,night,n=20)
            orb((.636*c,.636*s,h+.044),(.132,.132,.079),glow)
        layer('热噪发生器',(0,0,.839))
        rod((0,0,.383),.227,.908,core,n=8)
        for j in range(3+grade):collar(.521+j*.078,.262,.041,trim if j%2 else glow)
        orb((0,0,.884),(.124,.124,.101),amber)
        look=(4.9,-6.4,6.3)
    elif role=='surge':
        layer('燃烧室',(0,0,.245))
        spun([(.252,-.136),(.55,-.197),(.798,.138),(.827,.33),(.583,.54),(.432,.58),(.316,.309)],body)
        for i in range(3):collar(.11+i*.083,.851,.044,trim if i==1 else skin)
        for a,c,s in steps(8+grade):
            pipe([(.604*c,.604*s,-.274),(.903*c,.903*s,.018),(.895*c,.895*s,.411),
                  (.701*c,.701*s,.658)],.03,brass)
        layer('矢量喷口',(0,0,.875),spin=.061)
        for a,c,s in steps(12):
            spun([(.391,.489),(.671,.421),(.884,.918),(.769,1.125),(.614,.853)],skin,
                  arc=.491,angle=a,n=6,lean=.207)
        for i in range(4):collar(.419+i*.117,.418+.059*i,.041,ice if i%2 else cobalt)
        orb((0,0,.401),(.329,.329,.084),glow)
        look=(3.91,-4.912,5.72)
    else:
        raise ValueError(role)
    return look
