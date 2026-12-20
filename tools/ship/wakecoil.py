"""Four independent counter-wound high-slot generators for the workshop.
blender -b -t 4 -P tools/ship/wakecoil.py -- web/art/mill
"""
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_cycles import (
    bpy, m, mat, parts, rod, rim, steps, carbon, white, steel, silver,
    ice, amber, brass, green, navy, violet, scene, render,
)
from bench_module import export, layer
from harbor_foundry import harbor_shadows
from mathutils import Euler, Matrix, Vector

cerulean = mat('Flux return', (.03, .39, .99), .3, .23, 3.)
brine = mat('Borosilicate', (.012, .032, .057), .89, .18)
verdant = mat('Ion gauge', (.175, 1., .53), .25, .2, 3.)
copper = mat('Copper winding', (.503, .132, .063), .83, .28)


def track(a, b, width, height, material, *, z=0., slope=0., tilt=0., az=0.,
          start=0., span=m.tau, arc=104, sides=10, taper=0., sway=0.):
    # True elliptical winding. The two edge radii describe the section
    # in the local normal plane. The slab has no creases or butt-joint boxes.
    verts = []
    faces = []
    full = span >= m.tau-.00001
    segments = max(4, round(arc*span/m.tau))
    rot = Euler((tilt, 0., az)).to_matrix()
    for i in range(segments + (0 if full else 1)):
        t = start + span*i/segments
        c, s = m.cos(t), m.sin(t)
        at = Vector((a*c, b*s, slope*c + sway*m.sin(2*t)))
        tangent = Vector((-a*s, b*c, -slope*s + 2*sway*m.cos(2*t))).normalized()
        normal = Vector((b*c, a*s, 0)).normalized()
        up = normal.cross(tangent).normalized()
        gain = 1. - taper*m.cos(m.pi*i/segments)**6
        for r in range(sides):
            q = r*m.tau/sides
            point = rot @ (at + (normal*(width*m.cos(q)) + up*(height*m.sin(q)))*gain)
            point.z += z
            verts.append(tuple(point))
    for i in range(segments):
        j = (i+1) % (segments if full else segments+1)
        for k in range(sides):
            s = (k+1) % sides
            faces.append((i*sides+k, j*sides+k, j*sides+s, i*sides+s))
    if not full:
        faces += [tuple(range(sides)),
                  tuple(segments*sides+i for i in reversed(range(sides)))]
    mesh = bpy.data.meshes.new('Sweep')
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(material)
    mesh.update()
    for face in mesh.polygons:
        face.use_smooth = full or face.index < sides*segments
    obj = bpy.data.objects.new('Induction loop', mesh)
    bpy.context.collection.objects.link(obj)
    parts.append(obj)


def connector(z, scale, tint):
    rod((0, 0, z-.12), .412*scale, .255, carbon, n=36)
    rod((0, 0, z-.216), .437*scale, .095, steel, n=16)
    for off, radius, wire, color in [(-.11, .422, .018, brass), (-.066, .418, .013, tint),
                                    (-.02, .432, .018, silver)]:
        rim((0, 0, z+off), radius*scale, wire, color)
    for j, (_, c, s) in enumerate(steps(12)):
        rod((.34*scale*c, .34*scale*s, z-.267), .039, .06, brass if j%3 else tint, n=10)


def radiator(z, width, depth, skin, color):
    for a, _, _ in steps(4, .16):
        for radius, h, w, lift, shade in [
                (width, .144, .141, 0., skin),
                (width+.126, .048, .024, 0., steel),
                (width+.138, .012, .012, .018, color)]:
            track(radius, radius*depth, w, h, shade, z=z+lift, start=a, span=1.431, taper=.51)


def unit(k):
    skin = (navy, white, green, white)[k]
    color = (ice, amber, verdant, violet)[k]
    z = (-.48, -.27, -.703, -.586)[k]
    width = (.732, .78, .676, .746)[k]
    layer('舰体馈电法兰', (0,0,-.55))
    connector(z, 1.1, color)
    layer('低温循环套', (0,0,-.27))
    radiator(z+.051, width, .73 if k==1 else 1., skin, color)
    for i in range(2):
        track(.846 if k==1 else width, .538 if k==1 else width, .032, .016,
              brass if i else steel, z=z+.187-.273*i)
    layer('电荷分配芯', (0,0,.18))
    length = (.85,.41,1.335,1.136)[k]
    rod((0,0,z+length*.5), .296, length, brine, n=48)
    for j in range(7):
        rim((0,0,z+.1+(length-.14)*j/6), .297, .014, color if j%3==0 else brass)
    for j, (_,c,s) in enumerate(steps(6)):
        rod((.318*c,.318*s,z+length*.5), .022, length, silver if j%3 else carbon,n=12)
    layer('磁通回路', (.294,.158,.253), spin=.15 if k==3 else 0.)
    if k==0:
        for n in (-1,1):
            for radius, tube, matting in [(.862,.077,steel),(.755,.036,copper),(.806,.018,color)]:
                track(radius,radius-.095,tube,tube,matting,z=.066,tilt=.9*n,az=.18*n)
    elif k==1:
        for j in (-1,1):
            for r,w in ((.962,.046),(.865,.025),(.79,.016)):
                track(r,r*.64,w,w,brass if w>.03 else color,z=.072,tilt=.46*j,slope=-.24*j)
    elif k==2:
        for j in (-1,0,1):
            track(.698,.698,.068,.068,copper,z=j*.29,tilt=-.27,az=.37)
            track(.78,.78,.023,.023,verdant,z=j*.29+.015,tilt=-.27,az=.37)
            track(.609,.609,.03,.03,steel,z=j*.29+.02,tilt=-.27,az=.37)
    else:
        for i in range(3):
            tilt=.946
            for radius, tube, shade in ((.927,.042,brass),(.86,.02,white),(.81,.012,cerulean)):
                track(radius,radius*.785,tube,tube,shade,z=.1,az=i*m.tau/3,tilt=tilt,sway=.028)
    layer('陶瓷绝缘壳', (-.56,-.27,.47))
    if k==1:
        for n in (0,m.pi):
            track(.88,.591,.122,.102,white,z=.14,start=n+.26,span=2.736,taper=.86,tilt=-.42)
            track(.92,.648,.043,.018,steel,z=.19,start=n+.36,span=2.38,taper=.92,tilt=-.42)
    elif k==2:
        for a,_,_ in steps(3,.17):
            track(.483,.731,.096,.068,skin,z=.055,az=a,tilt=m.pi/2,start=-1.35,span=2.82,taper=.65)
            track(.567,.745,.018,.019,silver,z=.055,az=a,tilt=m.pi/2,start=-1.25,span=2.62,taper=.78)
    else:
        for j in range(2 if k==0 else 3):
            az=(j*m.tau/3 if k else .18*(1 if j else -1))
            tilt=.946 if k else (.9 if j else -.9)
            a,b=(.958,.752) if k else (.904,.793)
            start=.19 if k or j else m.pi+.19
            for offset, w, h, dz, shade in [(0,.084,.112,0.,skin),(.046,.04,.022,.082,steel),
                                           (.01,.012,.012,.107,color)]:
                track(a+offset,b+offset,w,h,shade,z=(.1 if k else .066)+dz,
                      az=az,tilt=tilt,start=start,span=2.72,taper=.81)
    layer('反馈感应头', (0,0,.85))
    tip=z+length
    rod((0,0,tip),.353,.121,steel,n=20)
    rod((0,0,tip+.059),.295,.038,carbon,n=48)
    for r,q in ((.265,brass),(.211,skin),(.16,color),(.11,silver)):
        rim((0,0,tip+.079),r,.019,q)
    rod((0,0,tip+.083),.059,.028,color,n=24)
    for _,c,s in steps(9):
        rod((.32*c,.32*s,tip+.062),.013,.025,silver,n=10)
    return [(3.1,-5.1,3.42),(2.04,-5.95,5.17),(4.03,-5.5,3.01),(2.8,-5.91,3.27)][k]


def emit(index):
    eye=unit(index)
    # Bake world transforms before evaluating occlusion on all parts.
    for part in parts:
        part.data.transform(part.matrix_basis)
        part.matrix_basis = Matrix.Identity(4)
    export(8117+index, eye, (4.82,-5.88,3.14), base=10000, occlusion=harbor_shadows())
    render(8117+index, eye, (2.55,2.39,2.44,2.55)[index])


if __name__=='__main__':
    scene.cycles.samples = 26
    for i in range(4):
        emit(i)
