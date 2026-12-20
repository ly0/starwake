"""Shared SWD1 exporter, layers, materials and lighting for the fitting room."""
import json
from pathlib import Path
import struct
import sys
import zlib

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_cycles import *

scene.render.resolution_x = scene.render.resolution_y = 536
scene.cycles.samples = 22
scene.cycles.max_bounces = 6

cobalt = mat('Cobalt kiln', (.024, .096, .27))
garnet = mat('Rose ceramic', (.52, .038, .022), .55)
opal = mat('Prismatic light', (.82, .127, 1), .1, .22, 4)
pearl = mat('Opaline tile', (.74, .81, .88), .56)
jade = mat('Malachite', (.014, .275, .186))
mint = mat('Aqua reflex', (.04, 1., .56), .17, .13, 3.8)
ember = mat('Coral glow', (1, .06, .018), .1, .15, 5)
violetblue = mat('Iris glow', (.15, .155, 1.), .2, .12, 6)
plum = mat('Iris ceramic', (.128, .035, .25))
blush = mat('Copper', (.68, .21, .15), .87, .28)
lead = mat('Gunmetal', (.12, .14, .18), .81, .207)
night = mat('Velvet', (.005, .01, .027), .5)
layers = []
up = (0, 0, 1)
fwd = (1, 0, 0)


def layer(name, pull=Z, pivot=Z, axis=up, spin=0, motion=0):
    """Mark an independent assembly. Detached view offsets are never applied to the saved portraits."""
    layers.append(dict(start=len(parts), role=name, pull=pull, pivot=pivot, axis=axis,
                       spin=spin, motion=motion, travel=Z))


def export(slot, eye, spread, base=100, occlusion=None):
    # Use the workshop's indexed casting reader so no glTF loader or separate
    # canvas is required. Normals are taken from the evaluated bevels in Blender.
    # Part names identify selectable subassemblies in the market inspector.
    # Reject a duplicate before creating any binary or portrait.
    names = set()
    for part in layers:
        role = part['role']
        if not isinstance(role, str) or not role.strip() or role == '整机' or role in names:
            raise ValueError(f'Non-unique component name {role!r} in casting {base+slot}')
        names.add(role)
    palette = []
    binary = bytearray()
    groups = []
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    for index, layer_info in enumerate(layers):
        begin = layer_info['start']
        end = layers[index + 1]['start'] if index+1 < len(layers) else len(parts)
        entry = {k: v for k, v in layer_info.items() if k != 'start'}
        entry['offset'] = len(binary)
        keys = {}
        triangles = []
        for part in parts[begin:end]:
            obj = part.evaluated_get(dg)
            mesh = obj.data
            sock = mesh.materials[0].node_tree.nodes['Principled BSDF'].inputs
            tone = list(sock['Base Color'].default_value[:3])
            tone += [sock[name].default_value for name in ['Metallic', 'Roughness', 'Emission Strength']]
            tone = [round(x, 5) for x in tone]
            if tone not in palette:
                palette.append(tone)
            c = palette.index(tone)
            matrix = obj.matrix_world
            rotation = matrix.to_3x3().inverted().transposed()
            positions = [tuple(round(x*8192) for x in matrix @ v.co) for v in mesh.vertices]
            normals = [tuple(round(x*127) for x in (rotation @ n.vector).normalized()) for n in mesh.corner_normals]
            mesh.calc_loop_triangles()
            for tri in mesh.loop_triangles:
                if len({positions[i] for i in tri.vertices}) < 3:
                    continue
                for i, j in zip(tri.vertices, tri.loops):
                    key = (*positions[i], *normals[j], c)
                    if key not in keys:
                        keys[key] = len(keys)
                        shade = occlusion(key) if occlusion else 255
                        binary.extend(struct.pack('<3h3b3B', *key, shade, 0))
                    triangles.append(keys[key])
        assert 0 < len(keys) < 65536, (entry, len(keys))
        entry.update(vertices=len(keys), indices=len(triangles))
        groups.append(entry)
        binary.extend(struct.pack(f'<{len(triangles)}H', *triangles))
        binary.extend(b'\0' * (-len(binary) % 4))
    spec = dict(module=base+slot, crc=zlib.crc32(binary), materials=palette, parts=groups,
                eye=eye, spread=spread)
    head = json.dumps(spec, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    data = struct.pack('<4sI', b'SWD1', len(head)) + head + binary
    (output / f'{slot}.bin').write_bytes(data)
    print(slot, 'portrait / linked model', len(data), sum(g['indices']//3 for g in groups), flush=True)
    layers.clear()


def finish(i, eye, width, spread=(3.7, -5.2, 2.8)):
    # The saver view also has an exploded pose, without another WebGL context.
    for index, group in enumerate(layers):
        end = layers[index + 1]['start'] if index+1 < len(layers) else len(parts)
        for obj in parts[group['start']:end]:
            obj.location += Vector(group['pull'])
    cam.location = spread
    face(cam)
    cam.data.ortho_scale = width * (1.84 if i == 0 else 1.68)
    scene.render.filepath = str(output / f'{i}-open.webp')
    bpy.ops.render.render(write_still=True)
    for index, group in enumerate(layers):
        end = layers[index + 1]['start'] if index+1 < len(layers) else len(parts)
        for obj in parts[group['start']:end]:
            obj.location -= Vector(group['pull'])
    export(i, eye, spread)
    render(i, eye, width)


def orb(p, radii, paint, resolution=3):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=resolution, radius=1, location=p)
    for v in bpy.context.object.data.vertices:
        for i, rad in enumerate(radii):
            v.co[i] *= rad
    return build(paint, 0, resolution > 2)


def pipe(points, width, paint):
    spline = bpy.data.curves.new('Braided link', 'CURVE')
    spline.dimensions = '3D'
    spline.resolution_u = 9
    spline.bevel_depth = width
    spline.bevel_resolution = 1
    knots = spline.splines.new('BEZIER').bezier_points
    knots.add(len(points)-1)
    for node, p in zip(knots, points):
        node.co = p
        node.handle_left_type = node.handle_right_type = 'AUTO'
    obj = bpy.data.objects.new('Braided link', spline)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(obj, do_unlink=True)
    wick = bpy.data.objects.new('Braided link', mesh)
    bpy.context.collection.objects.link(wick)
    mesh.materials.append(paint)
    for poly in mesh.polygons:
        poly.use_smooth = True
    parts.append(wick)


def rivets(n, radius, height, size=.038):
    for a, c, s in steps(n, m.pi/n):
        rod((radius*c, radius*s, height), size, .036, silver, n=6)


def plate(pos, polygon, height, paint, edge=.035):
    # A convex planform in XY, with a narrow edge chamfer.
    x0, y0, z0 = pos
    n = len(polygon)
    mesh = bpy.data.meshes.new('Planform')
    mesh.from_pydata([(x0+x, y0+y, z0+height*k/2) for k in [-1, 1] for x, y in polygon], [],
                     [list(reversed(range(n))), list(range(n, 2*n))] +
                     [(i, (i+1)%n, (i+1)%n+n, i+n) for i in range(n)])
    mesh.update()
    obj = bpy.data.objects.new('Planform', mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    if mesh.polygons[0].normal.z > 0:
        mesh.flip_normals()
    return build(paint, edge)

