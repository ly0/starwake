"""Check moving castings against the delivered, quantised SWD1 triangles in Blender.

Bearings must stay in their sockets. Crane shoes may touch only their rails.
The grinder and habitation band have no contact with the outer housing.
Run from the repository root with --background --python-exit-code 1.
"""

import json
import math
import struct
from itertools import combinations
from pathlib import Path

from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

RAILS = {
    '初锚 · 焊装龙门': {'初锚 · 龙门轨道'},
    '西工厂 · 对轨吊车': {'高锚 · 厂内驳运线'},
    '东工厂 · 对轨吊车': {'高锚 · 厂内驳运线'},
    '天锚 · 吊挂移车': {'南车间 · 立面栈桥', '北车间 · 立面栈桥'},
}
FREE = {'环冶 · 粗磨轮', '潮汐 · 旋转居住带'}


def groups(number):
    data = Path(f'web/art/mill/{number}.bin').read_bytes()
    assert data[:4] == b'SWD1'
    size = 8 + struct.unpack_from('<I', data, 4)[0]
    header = json.loads(data[8:size])
    for part in header['parts']:
        offset = size + part['offset']
        end = offset + 12 * part['vertices']
        points = [Vector(xyz) / 8192 for xyz in struct.iter_unpack('<3h6x', data[offset:end])]
        faces = list(struct.iter_unpack('<3H', data[end : end + 2 * part['indices']]))
        yield part, points, faces


def poses(number, steps):
    points, faces, names, dynamic = [], [], [], []
    for part, vertices, indices in groups(number):
        if part['spin'] or part.get('strokePeriod'):
            dynamic.append((part, vertices, indices))
        else:
            faces.extend(tuple(i + len(points) for i in face) for face in indices)
            points.extend(vertices)
            names.extend([part['role']] * len(indices))
    frame = BVHTree.FromPolygons(points, faces, all_triangles=True)
    for k in range(steps):
        moving = {}
        for part, vertices, indices in dynamic:
            key = part['role']
            pivot, axis = Vector(part['pivot']), Vector(part['axis'])
            offset = Vector(part['travel']) * (k / (steps - 1))
            rotation = Matrix.Rotation(math.tau * k / steps if part['spin'] else 0, 3, axis)
            mesh = [pivot + rotation @ (v - pivot) + offset for v in vertices]
            moving[key] = BVHTree.FromPolygons(mesh, indices, all_triangles=True)
            hits = frame.overlap(moving[key])
            contact = {names[j] for j, _ in hits}
            if key == '相控阵转台':
                # Contact is permitted within the base of the bearing only.
                assert len(contact) == 1, (number, key, contact, k)
                for _, i in hits:
                    assert all((mesh[v] - pivot).xy.length < 0.055 for v in indices[i]), (number, key, i, k)
            elif key in FREE:
                assert not hits, (number, key, contact, k)
            else:
                assert contact == RAILS[key], (number, key, contact, k)
        for a, b in combinations(moving, 2):
            assert not moving[a].overlap(moving[b]), (number, a, b, k)
    return len(dynamic)


if __name__ == '__main__':
    n = 32
    total = sum(poses(key, n) for key in range(5332, 5346))
    assert total == 19
    print(f'PASS {total} moving groups, {n} poses per group, 14 orbital facilities')
