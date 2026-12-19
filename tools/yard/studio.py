"""Create or validate the editable, metre-scale installation library.

Run with studio.mjs. Blender always starts in a separate background process.
"""
import bpy
from mathutils import Vector, Quaternion
import numpy as np
from pathlib import Path
import json
import math
from itertools import product
import os
import sys

here, operation = sys.argv[sys.argv.index('--') + 1:]
here = Path(here)
info = json.loads((here / 'drawings.json').read_text(encoding='utf-8'))
jobs = info['jobs']
folder = Path(info['folder'])


def new_material(name):
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    mat.node_tree.nodes.clear()
    return mat


def wire(graph, a, b):
    if isinstance(a, bpy.types.NodeSocket):
        graph.links.new(a, b)
    else:
        b.default_value = a


def node(graph, kind, x, y, label=''):
    n = graph.nodes.new('ShaderNode' + kind)
    n.location = (x, y)
    if label:
        n.label = label
    return n


def images():
    bank = {}
    for name in ['basalt', 'service', 'windows', 'precincts']:
        image = bpy.data.images.load(str(folder / (name + '.png')))
        image.name = 'SW · ' + name
        image.colorspace_settings.name = 'Non-Color'
        image.alpha_mode = 'CHANNEL_PACKED'
        # The exporter rewrites both path fields after packing. Assigning
        # a shorter path here would leave part of the old name in padding.
        image.pack()
        bank[name] = image
    return bank


def make_materials():
    mat = new_material('01 • Sealed steel | 256 m / 512 m / 8192 m')
    graph = mat.node_tree
    bank = images()

    def attr(key, x, y, port=0):
        n = node(graph, 'Attribute', x, y, key)
        n.attribute_name = key
        return n.outputs[port]

    def op(kind, a, b, x, y, label=''):
        n = node(graph, 'Math', x, y, label)
        n.operation = kind
        wire(graph, a, n.inputs[0])
        wire(graph, b, n.inputs[1])
        return n.outputs[0]

    def coat(kind, a, b, x, y, label='', factor=1.):
        n = node(graph, 'MixRGB', x, y, label)
        n.blend_type = kind
        wire(graph, factor, n.inputs[0])
        wire(graph, a, n.inputs[1])
        wire(graph, b, n.inputs[2])
        return n.outputs[0]

    def texture(source, name, x, y):
        n = node(graph, 'TexImage', x, y, name)
        n.image = bank[name]
        n.extension = 'REPEAT'
        n.interpolation = 'Linear'
        wire(graph, source, n.inputs['Vector'])
        parts = node(graph, 'SeparateColor', x + 350, y)
        wire(graph, n.outputs[0], parts.inputs[0])
        return (*parts.outputs[:3], n.outputs[1])

    uv = node(graph, 'UVMap', -2060, 350, '512 m · habitat decks')
    uv.uv_map = 'Metres'
    xy = node(graph, 'VectorMath', -1830, 400, '256 m · equipment')
    xy.operation = 'SCALE'
    xy.inputs['Scale'].default_value = 2.
    wire(graph, uv.outputs[0], xy.inputs[0])
    r, g, exposed, lightness = texture(xy.outputs[0], 'basalt', -1560, 580)
    orange, white, marker, shadow = texture(xy.outputs[0], 'service', -1560, 1090)
    warm, cold, glass, paint = texture(uv.outputs[0], 'windows', -1560, -80)

    level = node(graph, 'VectorMath', -1880, -951, '8192 m · precincts')
    level.operation = 'SCALE'
    level.inputs['Scale'].default_value = 1. / 16.
    wire(graph, uv.outputs[0], level.inputs[0])
    plate, sodium, arc, relief = texture(level.outputs[0], 'precincts', -1530, -950)
    districts = attr('Precinct', -1010, -1370, 2)

    # Display the two Cycles sky samples as editable per-corner channels.
    near = attr('Clear14m', -1540, 1510, 2)
    far = attr('Clear96m', -1540, 1790, 2)
    occlusion = op('ADD', op('MULTIPLY', near, .65, -1310, 1510),
                   op('MULTIPLY', far, .35, -1310, 1790), -1040, 1600)
    sky = op('MULTIPLY_ADD', occlusion, .57, -810, 1600, 'Rolled steel')
    sky.node.inputs[2].default_value = .43
    sheltered = op('MULTIPLY', sky, shadow, -550, 1460)
    dist = attr('Glazing', -980, -580, 2)
    wall = attr('Alloy', -990, 1320)
    ink = op('SUBTRACT', 1., dist, -770, -540)
    prime = op('MULTIPLY', lightness, 1.33, -980, 720)
    hull = coat('MULTIPLY', wall, prime, -730, 1270)
    hull = coat('MIX', hull, (.81, .266, .054, 1), -195, 1320, 'Ochre',
                op('MULTIPLY', orange, ink, -520, 1000))
    hull = coat('MIX', hull, (.84, .87, .92, 1), 35, 1210, 'Porcelain',
                op('MULTIPLY', white, ink, -192, 905))
    hull = coat('MULTIPLY', hull, paint, 260, 1050, 'Livable floors', dist)
    base = coat('MULTIPLY', hull, sheltered, 515, 1070, 'Service shadows')
    pane = op('MULTIPLY', glass, dist, 280, 770, 'Dark glass')
    base = coat('MIX', base, (.017, .046, .071, 1), 785, 1070, 'Window tint', pane)
    normals = node(graph, 'CombineColor', -760, 390, 'Steel normal')
    wire(graph, r, normals.inputs[0])
    wire(graph, g, normals.inputs[1])
    normals.inputs[2].default_value = 1.
    bump = node(graph, 'NormalMap', 198, 389, 'Linear · tangent')
    bump.uv_map = 'Metres'
    bump.inputs['Strength'].default_value = .96
    wire(graph, normals.outputs[0], bump.inputs['Color'])
    tungsten = coat('MULTIPLY', warm, (.91, .455, .172, 1), -474, 36, 'Warm')
    fluorescent = coat('MULTIPLY', cold, (.353, .762, 1, 1), -474, -241, 'Cool')
    lit = coat('ADD', tungsten, fluorescent, -198, -91)
    lit = coat('MULTIPLY', lit, dist, 58, -91, 'Habitation only')
    rail = coat('MULTIPLY', marker, (.92, 1.81, 2.32, 1), -169, -436)
    lit = coat('ADD', lit, rail, 316, -120, 'Task lights', ink)
    plate = op('MULTIPLY', plate, 1.72, -757, -785)
    base = coat('MULTIPLY', base, plate, 1034, 1170, 'District metal', districts)
    work = coat('MULTIPLY', sodium, (2.31, 1.09, .37, 1.), -747, -1019)
    habitat = coat('MULTIPLY', arc, (.71, 1.63, 2.46, 1.), -745, -1276)
    zone = coat('ADD', work, habitat, -460, -1014)
    gain = op('MULTIPLY_ADD', dist, .56, -454, -1375, 'District lamps')
    gain.node.inputs[2].default_value = .44
    gain = op('MULTIPLY', gain, districts, -208, -1350)
    gain = op('DIVIDE', gain, 1.5, 12, -1332)
    lit = coat('ADD', lit, zone, 593, -192, 'Street lights', gain)
    steps = node(graph, 'Bump', 1003, 105, 'Elevated cargo streets')
    wire(graph, districts, steps.inputs['Strength'])
    steps.inputs['Distance'].default_value = 19.2
    wire(graph, relief, steps.inputs['Height'])
    wire(graph, bump.outputs[0], steps.inputs['Normal'])
    surface = node(graph, 'BsdfPrincipled', 1343, 870, 'Starwake / installation')
    wire(graph, base, surface.inputs['Base Color'])
    wire(graph, steps.outputs[0], surface.inputs['Normal'])
    wire(graph, lit, surface.inputs['Emission Color'])
    surface.inputs['Emission Strength'].default_value = 1.5
    wire(graph, op('MULTIPLY', exposed, .82, 510, 544), surface.inputs['Metallic'])
    wire(graph, op('SUBTRACT', .54, op('MULTIPLY', pane, .23, 515, 284), 795, 393),
         surface.inputs['Roughness'])
    output = node(graph, 'OutputMaterial', 1772, 835)
    wire(graph, surface.outputs[0], output.inputs[0])

    lamps = new_material('02 • Guide strips')
    g = lamps.node_tree
    colour = node(g, 'Attribute', -310, 0)
    colour.attribute_name = 'Alloy'
    emit = node(g, 'Emission', -40, 0)
    emit.inputs['Strength'].default_value = 2.6
    wire(g, colour.outputs[0], emit.inputs[0])
    wire(g, emit.outputs[0], node(g, 'OutputMaterial', 199, 0).inputs[0])
    return {'structure': mat, 'lamps': lamps}


def load(job, layer):
    file = here / (job['name'] + '-' + layer + '.f32')
    result = np.fromfile(file, np.float32).reshape(-1, 13 if layer == 'structure' else 6)
    assert len(result) == job[layer] and np.isfinite(result).all()
    return result


def steel(job, layer, scene, material):
    points = load(job, layer)
    n = len(points)
    key = job['name'] + ' • ' + layer
    m = bpy.data.meshes.new(key)
    m.vertices.add(n)
    m.vertices.foreach_set('co', points[:, :3].flatten())
    m.loops.add(n)
    m.loops.foreach_set('vertex_index', np.arange(n, dtype=np.int32))
    m.polygons.add(n // 4)
    m.polygons.foreach_set('loop_start', np.arange(0, n, 4, dtype=np.int32))
    m.update(calc_edges=True)
    attrs = m.color_attributes.new(name='Alloy', type='BYTE_COLOR', domain='POINT')
    rgba = np.ones((n, 4), np.float32)
    rgba[:, :3] = points[:, 3:6]
    attrs.data.foreach_set('color', rgba.flatten())
    if layer == 'structure':
        uv = m.uv_layers.new(name='Metres', do_init=False)
        uv.uv.foreach_set('vector', points[:, 6:8].flatten())
        dimensions = np.abs(points[2::4, 6:8] - points[::4, 6:8]) * 512
        gain = np.clip((np.min(dimensions, axis=1) - 24.) / 84., 0., 1.)
        attr = m.attributes.new('Precinct', 'FLOAT', 'FACE')
        attr.data.foreach_set('value', gain * gain * (3. - 2. * gain))
        for title, values in [
                ('Glazing', points[:, 6] >= 0),
                ('Clear14m', points[:, 8]), ('Clear96m', points[:, 9])]:
            attr = m.attributes.new(title, 'FLOAT', 'POINT')
            attr.data.foreach_set('value', np.ascontiguousarray(values, dtype=np.float32))
        normals = points[:, 10:13].copy()
        smooth = np.any(normals.reshape(-1, 12) != 0, axis=1)
        if smooth.any():
            m.polygons.foreach_set('use_smooth', smooth)
            m.normals_split_custom_set_from_vertices(normals)
            m.update()
    m.materials.append(material)
    ob = bpy.data.objects.new(key, m)
    scene.collection.objects.link(ob)
    return ob


def camera(job, mode, scene):
    row = job[mode]
    name = job['name'] + ' • ' + mode
    data = bpy.data.cameras.new(name)
    data.sensor_fit = 'VERTICAL'
    data.sensor_height = 24
    data.lens = 12 / math.tan(math.radians(row['angle']) / 2)
    data.clip_start = 3.
    # Both cameras can stand over 130 km off a single face. The farthest
    # surface is at most one surveyed diameter beyond the reticle.
    data.clip_end = max(100000., job['range'] + job['span'] + 500.)
    data.display_size = 130.
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = row['q']
    obj.location = row['eye']
    m = scene.timeline_markers.new(mode, frame=1 if mode == 'wide' else 72)
    m.camera = obj
    if mode == 'wide':
        scene.camera = obj


def mark(scene, title, point, size):
    obj = bpy.data.objects.new(title, None)
    obj.empty_display_type = 'SPHERE'
    obj.empty_display_size = size
    scene.collection.objects.link(obj)
    obj.location = point
    obj.show_name = True
    obj.hide_render = True


def surface_marker(job):
    # Blender stores both the eye and the marker as float32. Rounding
    # these independently can bias the measured separation by millimetres.
    # Fit the local lattice to the point and both surveyed distances.
    # The short leg to the beacon has twice the precision of the long leg.
    target = job['point']
    eye = Vector(job['detail']['eye'])
    cell = np.asarray(target, dtype=np.float32)
    offsets = [cell]
    for limit in [np.float32(-np.inf), np.float32(np.inf)]:
        v = cell
        for _ in range(3):
            v = np.nextafter(v, limit)
            offsets.append(v)

    def residual(q):
        return max(math.dist(q, target),
                   abs(math.dist(q, eye) - job['range']),
                   2 * abs(math.hypot(*q) - job['beacon']))

    point = min(product(*zip(*offsets)), key=residual)
    assert residual(point) < .004, (job['name'], residual(point), list(eye), target)
    return point


def light(scene, name, direction, rgb, energy):
    lamp = bpy.data.lights.new(name, type='SUN')
    lamp.energy = energy
    lamp.color = rgb
    lamp.angle = math.radians(1.2)
    obj = bpy.data.objects.new(name, lamp)
    scene.collection.objects.link(obj)
    obj.location = Vector(direction).normalized() * 8500
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = Vector(direction).to_track_quat('Z', 'Y')


def make_scene(number, job, materials):
    key = job['name']
    label = '%02d  %s  ·  %s' % (number + 1, key, job['label'])
    s = bpy.data.scenes.new(label)
    s.unit_settings.system = 'METRIC'
    s.unit_settings.length_unit = 'METERS'
    s.unit_settings.scale_length = 1
    s.render.engine = 'CYCLES'
    s.cycles.samples = 28
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 3
    s.render.resolution_x = 1920
    s.render.resolution_y = 1080
    s.render.resolution_percentage = 100
    s.frame_end = 144
    s.render.fps = 24
    s.render.filepath = '//proofs/' + key + '-'
    s.world = bpy.data.worlds['Station inspection']
    s['site'] = '%d/%d' % (job['id'], job['way'])
    s['title'] = job['place']
    s['model'] = key
    s['parent or reference'] = job['host']
    s['outer span (m)'] = job['span']
    s['nearest opposite (way)'] = job['other']
    s['beacon range (km)'] = job['km']
    s['beacon range (AU)'] = job['au']
    s['to surface (m)'] = job['range']
    s['hit to origin (m)'] = job['beacon']
    for layer in ['structure', 'lamps']:
        ob = steel(job, layer, s, materials[layer])
        if layer == 'structure':
            s.view_layers[0].objects.active = ob
    camera(job, 'wide', s)
    camera(job, 'detail', s)
    mark(s, key + (' · 门心' if job['gate'] else ' · 接驳信标'), (0, 0, 0), 45)
    mark(s, key + ' · 8×', surface_marker(job), 5)
    light(s, key + ' • primary', job['sun'], (1, .867, .74), 4.65)
    eye = Vector(job['wide']['eye']).normalized()
    light(s, key + ' • inspection', eye + Vector((.51, -.13, .6)), (.56, .77, 1), 1.07)
    light(s, key + ' • rim', -eye + Vector((.16, .39, .01)), (.5, .79, 1), 2.16)
    s.frame_set(1)
    return s


def prepare():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    initial = bpy.context.scene
    world = bpy.data.worlds.new('Station inspection')
    if world.node_tree is None:
        world.use_nodes = True
    g = world.node_tree
    g.nodes.clear()
    mix = node(g, 'MixRGB', 0, 0)
    mix.inputs[1].default_value = (.12, .155, .225, 1.)
    mix.inputs[2].default_value = (.003, .006, .012, 1.)
    path = node(g, 'LightPath', -310, 0)
    wire(g, path.outputs['Is Camera Ray'], mix.inputs[0])
    background = node(g, 'Background', 233, 0)
    wire(g, mix.outputs[0], background.inputs[0])
    wire(g, background.outputs[0], node(g, 'OutputWorld', 476, 0).inputs[0])
    materials = make_materials()
    scenes = [make_scene(i, job, materials) for i, job in enumerate(jobs)]
    bpy.context.window.scene = scenes[0]
    bpy.data.scenes.remove(initial)
    for obj in bpy.data.objects:
        obj.select_set(False, view_layer=scenes[0].view_layers[0]) if obj.name in scenes[0].objects else None
    for window in bpy.context.window_manager.windows:
        for area in window.screen.areas:
            if area.type != 'VIEW_3D':
                continue
            view = area.spaces.active
            view.clip_start = 2.
            view.clip_end = 260000.
            view.region_3d.view_distance = 8600.
            view.region_3d.view_perspective = 'CAMERA'
            view.overlay.show_overlays = False
            view.shading.type = 'SOLID'
            view.shading.show_cavity = True
            view.shading.color_type = 'VERTEX'
    notes = bpy.data.texts.new('使用说明 · STARWAKE')
    notes.write(f'星潮 • {len(jobs)} 处独立测量场景。每个场景的世界原点分别为当地接驳信标或门心。\n'
                '每个 Blender 单位为一米。第 1 帧为全景，第 72 帧为同一机位的 8 倍近摄。\n'
                '右上角切换场景。Shift + Alt + Z、叠加显示菜单可用来查看辅助物。\n'
                '场景属性中有地点编号及站门间距。8× 空物体标出读数点。\n'
                '材质、两层遮光及三张线性纹理已内嵌。补光、轮廓光供检查模型，背景和门心特效由客户端生成。\n')
    bpy.ops.wm.save_as_mainfile(filepath=str(info['out']), compress=True, relative_remap=False)


def inspect():
    assert len(bpy.data.scenes) == len(jobs) and len(jobs) >= 16
    assert len([i for i in bpy.data.images if i.packed_file]) == 4
    for image in bpy.data.images:
        if image.packed_file:
            assert image.filepath.startswith('//../../web/media/yards/')
            assert all(p.filepath == image.filepath for p in image.packed_files)
    n = lamps = 0
    worst = 0.
    for scene, job in zip(sorted(bpy.data.scenes, key=lambda s: s.name), jobs):
        key = job['name']
        assert scene['model'] == key and scene.unit_settings.scale_length == 1.
        assert len([o for o in scene.objects if o.type == 'MESH']) == 2
        for layer in ['structure', 'lamps']:
            ob = scene.objects[key + ' • ' + layer]
            reference = load(job, layer)
            raw = np.empty((len(reference), 3), dtype=np.float32)
            ob.data.vertices.foreach_get('co', raw.ravel())
            assert np.array_equal(raw, reference[:, :3])
            assert len(ob.data.polygons) * 4 == len(reference)
            if layer == 'structure':
                n += len(reference)
                uv = np.empty((len(reference), 2), dtype=np.float32)
                ob.data.uv_layers[0].uv.foreach_get('vector', uv.ravel())
                assert np.array_equal(uv, reference[:, 6:8])
                direction = reference[:, 10:13]
                curved = np.linalg.norm(direction, axis=1) > .99
                if curved.any():
                    assert ob.data.has_custom_normals
                    actual = np.empty_like(raw)
                    ob.data.corner_normals.foreach_get('vector', actual.ravel())
                    cosine = (actual[curved] * direction[curved]).sum(axis=1)
                    assert (cosine > .9999).all(), (key, cosine.min(), (cosine <= .9999).sum())
            else:
                lamps += len(reference)
        for mode in ['wide', 'detail']:
            ob = scene.objects[key + ' • ' + mode]
            assert ob.data.clip_end > job['range'] + job['span']
            assert (ob.location - Vector(job[mode]['eye'])).length < .003
            assert abs(math.degrees(2 * math.atan(12 / ob.data.lens)) - job[mode]['angle']) < 1e-5
        focus = scene.objects[key + ' · 8×'].location
        origin = ob.location
        # Subtracting two mathutils vectors would round to float32 again.
        assert math.dist(focus, job['point']) < .004, key
        assert abs(math.dist(focus, origin) - job['range']) < .004, key
        assert abs(math.hypot(*focus) - job['beacon']) < .002, key
        # The targeting reticle is 8% of the half height above the centre.
        loc = ob.rotation_quaternion.inverted() @ (focus - origin)
        u = -loc.x * ob.data.lens / (12. * loc.z)
        v = -loc.y * ob.data.lens / (12. * loc.z)
        err = math.hypot(u, v - .08) * 540
        assert err < .02, (key, err)
        worst = max(err, worst)
    print('PASS re-opened', len(jobs), 'scenes,', n, 'metal and', lamps,
          'guide strip vertices. Maximum cursor drift', worst, 'px', flush=True)
    if info['previews']:
        dest = Path(info['previews'])
        dest.mkdir(exist_ok=True, parents=True)
        for s in bpy.data.scenes:
            if s['model'] not in ('port0', 'port12', 'port13', 'port15', 'port21', 'gate0'):
                continue
            bpy.context.window.scene = s
            s.cycles.samples = 5
            s.render.resolution_percentage = 60
            s.render.image_settings.file_format = 'JPEG'
            s.render.image_settings.quality = 96
            for mode, frame in [('wide', 1), ('detail', 72)]:
                s.frame_set(frame)
                s.camera = s.objects[s['model'] + ' • ' + mode]
                s.render.filepath = str(dest / (s['model'] + '-' + mode + '.jpg'))
                bpy.ops.render.render(scene=s.name, write_still=True)


if operation == 'export':
    prepare()
else:
    inspect()

