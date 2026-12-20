"""Starwake dockyard instruments. Each processor can be pulled apart in the
market viewer. The blades use closed, variable-section castings with no
subdivision modifiers so the exploded view has the same outer contour.
"""

import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_cycles import mat, parts
from breakwater import (
    PRODUCTS,
    align,
    aperture,
    band,
    bpy,
    bronze,
    carbon,
    cobalt,
    copper,
    export,
    faceplate,
    gilt,
    harbor_shadows,
    ice,
    indigo,
    layer,
    lilac,
    m,
    navy,
    orb,
    porcelain,
    render,
    rod,
    sage,
    scene,
    silver,
    steel,
    steps,
    sun,
    turned,
)

ruby = mat("Inspection laser", (1, 0.053, 0.047), 0.33, 0.2, 3.4)
mint = mat("Jade phosphor", (0.034, 0.944, 0.58), 0.31, 0.19, 3.2)
violet = mat("Ultraviolet lamp", (0.358, 0.184, 1), 0.25, 0.15, 4.1)
biscuit = mat("Sintered oxide", (0.384, 0.222, 0.13), 0.42, 0.304)
enamel = mat("Vitreous blue", (0.052, 0.244, 0.362), 0.68, 0.194)


def casing(
    center,
    width,
    length,
    height,
    paint,
    *,
    crown=0.0,
    waist=0.9,
    yaw=0,
    lean=0,
    sides=24,
):
    # Follow a rounded-rectangle section along a swept spine. Profiles are
    # cut to a fine lip where two shells meet the connector seals.
    path = [
        (-1, 0.66, 0.54),
        (-0.969, 0.78, 0.74),
        (-0.835, 0.907, 0.92),
        (-0.54, 1, 1),
        (0.29, 0.986, 0.983),
        (0.67, waist, 0.89),
        (0.93, waist * 0.872, 0.69),
        (1, waist * 0.70, 0.534),
    ]
    verts, faces = [], []

    def edge(c):
        return m.copysign(abs(c) ** 0.63, c)

    for i, (v, w, h) in enumerate(path):
        for j, (_, c, s) in enumerate(steps(sides)):
            verts.append(
                (
                    width * w * edge(c),
                    length * v,
                    crown * (1 - v * v) + height * h * edge(s),
                )
            )
            if i:
                a = (i - 1) * sides + j
                b = (i - 1) * sides + (j + 1) % sides
                faces.append((a, a + sides, b + sides, b))
    front = len(faces)
    faces.extend(
        (tuple(range(sides)), tuple(reversed(range(len(verts) - sides, len(verts)))))
    )
    mesh = bpy.data.meshes.new("Cast shell")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(paint)
    mesh.update()
    for p in mesh.polygons[:front]:
        p.use_smooth = True
    obj = bpy.data.objects.new("Shell", mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = center
    obj.rotation_euler = (lean, 0, yaw)
    parts.append(obj)


def instrument(key):
    part = PRODUCTS[key - 5000]
    assert part["art"] == key
    no = part["stats"]["domain"]
    hi = part["tier"] == 2
    trim = gilt if hi else silver
    color, light = {
        1: (porcelain, ice),
        2: (enamel, sun),
        3: (sage, mint),
        4: (copper, ice),
        5: (cobalt, violet),
        6: (lilac, ice),
        7: (navy, mint),
        8: (porcelain, ruby),
        9: (enamel, ice),
        10: (biscuit, sun),
        11: (indigo, violet),
        12: (bronze, sun),
        13: (cobalt, mint),
        14: (sage, ice),
        15: (navy, sun),
        16: (lilac, mint),
    }[no]
    n = 3 if hi else 2
    level = 0 if no < 9 else 1 if no < 15 else 2
    layer("冷板与背板", (0, 0, -0.45))
    span = (0.567, 0.626, 0.691)[level]
    casing((0, 0, -0.272), span, 0.574, 0.094, carbon, waist=0.88, crown=0.064)
    casing((0, -0.012, -0.219), span * 0.957, 0.55, 0.072, steel, crown=0.066)
    for side in (-1, 1):
        x = span * side * 0.75
        casing((x, -0.037, -0.151), 0.094, 0.56, 0.055, trim, crown=0.032)
        for j in range(4):
            casing(
                (x, -0.346 + 0.119 * j, -0.10),
                0.068,
                0.033,
                0.016,
                carbon if j else light,
            )
    for j in range(5):
        x = (j - 2) * 0.089
        with align((x, -0.581, -0.253), m.pi / 2):
            rod((0, 0, 0), 0.043, 0.073, bronze, n=20)
            rod((0, 0, 0.037), 0.029, 0.012, light if j == 2 else carbon, n=20)
    if hi:
        band(0.362, -0.10, 0.074, 0.141, indigo)
        faceplate(0.35, -0.079, 18, trim, light)

    def optic(x, y, z, r, tilt=1.28):
        with align((x, y, z), tilt):
            turned(
                [
                    (0.055, -0.314),
                    (r * 0.746, -0.348),
                    (r * 0.975, -0.129),
                    (r, 0.162),
                    (r * 0.853, 0.279),
                    (r * 0.65, 0.265),
                    (r * 0.57, 0.098),
                    (0.042, 0.041),
                ],
                color,
                flutes=18,
                depth=0.009,
            )
            band(r + 0.012, 0.032, 0.165, 0.05, carbon, flutes=20, depth=0.011)
            band(r + 0.019, 0.096, 0.022, 0.046, trim)
            band(r * 0.912, 0.24, 0.062, 0.217 * r, trim)
            band(r * 0.704, 0.215, 0.068, 0.156 * r, light)
            orb((0, 0, 0.179), (r * 0.57, r * 0.57, 0.116), indigo)
            orb((0, 0, 0.266), (r * 0.29, r * 0.29, 0.039), light)
            if hi:
                for i in (-1, 1):
                    band(
                        r + 0.018,
                        -0.073 + 0.028 * i,
                        0.016,
                        0.05,
                        light if i == 1 else trim,
                    )

    def wing(side, x, y, z, w, length, angle, paint):
        layer(("左" if side < 0 else "右") + "侧散热鳍", (0.327 * side, 0, 0.12))
        for spot, frac, d, hue in [
            (0.012, 0.92, 0.076, carbon),
            (0.094, 1, 0.076, paint),
            (0.168, 0.79, 0.018, trim),
            (0.176, 0.56, 0.022, light),
        ]:
            casing(
                (x * side, y, z + spot),
                frac * w,
                length,
                d,
                hue,
                crown=0.061,
                lean=0.127,
                waist=0.547,
                yaw=side * angle,
            )
        if hi:
            for j in range(4):
                u = j * 0.107 - 0.151
                casing(
                    (
                        (x - u * m.sin(angle)) * side,
                        y + u * m.cos(angle),
                        z + 0.255 + 0.12 * u,
                    ),
                    w * 0.8,
                    0.029,
                    0.021,
                    paint,
                    yaw=side * angle,
                )

    def terminal(x, y, z, r, h, coat):
        with align((x, y, z)):
            turned(
                [
                    (0.058, -0.179),
                    (0.84 * r, -0.168),
                    (0.93 * r, -0.126),
                    (r, h * 0.71),
                    (0.866 * r, h),
                    (0.071, h),
                    (0.056, 0.065),
                ],
                coat,
                flutes=14,
                depth=0.009,
                cuts=48,
            )
            for i in range(4 if hi else 3):
                band(
                    r * (0.99 + 0.008 * i),
                    h * (0.062 + i * 0.176),
                    h * 0.151,
                    r * 0.24,
                    trim if i % 2 else carbon,
                    cuts=32,
                )
            band(0.937 * r, h * 0.843, h * 0.161, 0.251 * r, light, cuts=40)
            rod((0, 0, h), 0.721 * r, 0.056, steel, n=32)
            rod((0, 0, h + 0.023), 0.519 * r, 0.046, carbon, n=28)
            rod((0, 0, h + 0.051), 0.267 * r, 0.027, light, n=24)

    def arc(r, z, thick, start, sweep, mat):
        band(r, z, thick, 0.136, mat, start=start, sweep=sweep, cuts=64, taper=0.044)
        band(
            r - 0.035,
            z + thick * 0.5,
            0.021,
            0.032,
            light,
            start=start + 0.079,
            sweep=sweep - 0.158,
            cuts=56,
        )

    def dial(x, z, r):
        with align((x, 0.089, z), 1.125):
            band(r, 0, 0.149, 0.095, steel)
            faceplate(r * 0.978, 0.067, 20, trim, light)
            for side in (1, -1):
                band(
                    r - 0.06,
                    0.105,
                    0.112,
                    0.053,
                    color,
                    sweep=2.65,
                    start=side * m.pi / 2 + 0.021,
                )
            band(r - 0.103, 0.093, 0.076, 0.035, light)
            rod((0, 0, 0), 0.48 * r, 0.078, indigo, n=32)
            rod((0, 0, 0.048), 0.317 * r, 0.039, trim, n=32)
            for j, _, _ in steps(3):
                casing((0, 0, -0.018), 0.044, r * 0.948, 0.043, color, yaw=j)
            orb((0, 0, 0.089), (0.187 * r, 0.187 * r, 0.204 * r), light)

    if no == 1:
        layer("长焦引导镜", (0, -0.413, 0.256))
        optic(0, -0.184, 0.194, 0.323, 1.34)
        for side in (-1, 1):
            wing(side, 0.392, 0.014, 0.068, 0.149, 0.595, 0.225, color)
        layer("二级光阀", (0, 0.256, 0.313))
        terminal(0, 0.292, 0.016, 0.284, 0.345, steel)
    elif no == 2:
        layer("加速管", (0, -0.364, 0.088))
        with align((0, 0, 0.111), 1.456):
            turned(
                [
                    (0.113, -0.648),
                    (0.226, -0.594),
                    (0.336, -0.272),
                    (0.27, 0.226),
                    (0.181, 0.684),
                    (0.121, 0.715),
                ],
                color,
            )
            for j in range(7 + n):
                z = j * 0.117 - 0.446
                r = 0.33 - 0.126 * abs(z)
                band(r + 0.025, z, 0.067, 0.079, trim if j % 2 else steel)
                band(r + 0.018, z + 0.043, 0.018, 0.072, light)
            band(0.176, 0.67, 0.038, 0.041, light)
        for side in (-1, 1):
            wing(side, 0.391, 0.05, 0.016, 0.114, 0.657, -0.28, indigo)
    elif no == 3:
        for i in (-1, 1):
            layer(("左" if i < 0 else "右") + "弧形耦合器", (i * 0.387, 0, 0.245))
            with align((0.254 * i, 0.044 * i, 0.098 + 0.036 * i), -0.33 * i):
                for j in range(n):
                    band(
                        0.234 - j * 0.021,
                        j * 0.107,
                        0.083,
                        0.064,
                        trim if j == 1 else color,
                    )
                    band(0.223 - j * 0.021, j * 0.107 + 0.048, 0.024, 0.039, light)
                terminal(0, 0, 0.027, 0.108, 0.208, steel)
        layer("电位差检测座", (0, -0.325, 0.114))
        for s in (-1, 1):
            casing((s * 0.237, 0, 0.017), 0.266, 0.432, 0.14, color, waist=0.68)
        layer("分流桥", (0, 0, 0.43))
        casing((0, 0, 0.18), 0.042, 0.416, 0.096, indigo, crown=0.16)
        casing((0, 0, 0.245), 0.019, 0.378, 0.052, light, crown=0.146)
        for j in range(n):
            casing((0, -0.266 + j * 0.195, 0.425), 0.057, 0.041, 0.017, trim, yaw=0.46)
    elif no == 4:
        layer("电荷回收阱", (0, 0, 0.315))
        terminal(0, 0, 0.01, 0.307, 0.522, porcelain)
        for i, (a, x, y) in enumerate(steps(4 if hi else 3, 0.153)):
            layer(f"旁路电极 {i + 1}", (x * 0.211, y * 0.211, 0.105))
            terminal(x * 0.4, y * 0.4, 0, 0.15, 0.246, color if i else indigo)
            casing(
                (x * 0.207, y * 0.207, 0.127),
                0.052,
                0.187,
                0.067,
                trim,
                yaw=a - m.pi / 2,
            )
    elif no == 5:
        layer("相位转台", (0, 0, 0.294), (0, 0, 0.19), spin=0.29)
        terminal(0, 0, -0.03, 0.28, 0.189, steel)
        layer("反射器", (0, 0.143, 0.47))
        with align((0, 0, 0.31), 0.772):
            turned(
                [
                    (0.081, -0.088),
                    (0.231, -0.039),
                    (0.456, 0.041),
                    (0.56, 0.157),
                    (0.581, 0.211),
                    (0.578, 0.283),
                    (0.414, 0.132),
                    (0.26, 0.076),
                    (0.065, 0.039),
                ],
                color,
            )
            band(0.573, 0.246, 0.047, 0.033, trim)
            band(0.516, 0.205, 0.018, 0.016, light)
            for a, x, y in steps(3 + n):
                band(0.528, 0.216, 0.03, 0.052, carbon, sweep=0.43, start=a, segments=9)
                rod((x * 0.362, y * 0.362, 0.106), 0.024, 0.041, light, n=12)
            terminal(0, 0, 0.073, 0.086, 0.273, trim)
    elif no == 6:
        layer("反馈静叶", (0, 0.068, 0.161))
        for j in range(n + 2):
            y = (j - (n + 1) * 0.5) * 0.184
            h = 0.32 - 0.082 * abs(j - (n + 1) * 0.5)
            with align((0, y, -0.032), 1.43):
                for r, bill, ink in (
                    (0.529, 0.137, color),
                    (0.46, 0.06, trim),
                    (0.4, 0.027, light),
                ):
                    band(r, 0.018, 0.107, bill, ink, start=0.004, sweep=m.pi)
                rod((0, h * 0.758, 0), 0.105, 0.25, indigo, n=20)
        layer("支撑线圈", (0, -0.334, 0.161))
        optic(0, -0.375, 0.099, 0.138)
    elif no == 7:
        layer("分流总线", (0, 0, 0.108))
        casing((0, 0, 0.006), 0.54, 0.547, 0.137, color, crown=0.042)
        layer("并行接收管", (0, 0, 0.408))
        for a, x, y in steps(n + 2):
            terminal(0.359 * x, 0.359 * y, 0.161, 0.178, 0.15, porcelain)
        terminal(0, 0, 0.207, 0.182, 0.355, trim)
    elif no == 8:
        layer("星光测量架", (0, 0.082, 0.233))
        dial(0, 0.283, 0.464)
        for side in (-1, 1):
            wing(side, 0.43, -0.125, 0.047, 0.12, 0.418, -0.241, trim if hi else color)
        layer("校准棱镜", (0, -0.307, 0.193))
        casing((0, -0.346, 0.062), 0.228, 0.134, 0.107, indigo)
        for j in range(n + 1):
            orb(((j - n * 0.5) * 0.079, -0.46, 0.094), (0.026, 0.033, 0.026), light)
    elif no == 9:
        layer("航迹发生器", (0, 0, 0.254))
        for j in (-1, 1):
            optic(0.212 * j, -0.139, 0.189, 0.21, 1.41)
        casing((0, 0.246, 0.186), 0.473, 0.365, 0.193, color, waist=0.923)
        layer("横向导引架", (0, 0, 0.461))
        for j in range(n):
            arc(
                0.491 + j * 0.061,
                0.394 + 0.049 * j,
                0.081,
                -0.451,
                m.pi + 0.902,
                trim if j == 0 else color,
            )
        for side in (-1, 1):
            wing(side, 0.473, 0.022, 0.016, 0.133, 0.572, 0.044, porcelain)
    elif no == 10:
        layer("再生线圈", (0, 0, 0.212))
        with align((0, 0, 0.245), 1.405):
            rod((0, 0, 0), 0.16, 1.009, steel)
            for i in range(4 + n):
                z = 0.143 * (i - (n + 3) / 2)
                r = 0.431 - 0.027 * abs(i - (n + 3) / 2)
                band(r, z, 0.112, 0.245, carbon)
                band(r + 0.014, z, 0.054, 0.034, trim if i in (0, 3 + n) else color)
                band(r, z + 0.045, 0.018, 0.044, light)
            band(0.227, 0.49, 0.076, 0.142, light)
        for s in (-1, 1):
            layer(("左" if s < 0 else "右") + "余热旁路", (0.271 * s, 0, 0.123))
            terminal(0.48 * s, -0.062, 0.076, 0.148, 0.218, sage)
    elif no == 11:
        layer("调制鞍座", (0, 0, 0.129))
        casing((0, 0, 0.017), 0.586, 0.512, 0.164, steel, crown=0.043)
        layer("分频环", (0, 0, 0.435), (0, 0, 0.412), spin=0.183)
        for i in range(n + 1):
            j = i / (n + 0.4)
            with align((0, 0, 0.221 + 0.096 * i), 0.705 - j * 0.967):
                arc(
                    0.576 - 0.113 * j,
                    0.082,
                    0.106,
                    1.13 + i * 0.901,
                    5.134,
                    color if i % 2 else trim,
                )
        orb((0, 0, 0.275), (0.18, 0.18, 0.27), light)
    elif no == 12:
        layer("落点解算头", (0, -0.219, 0.258))
        optic(0, -0.216, 0.167, 0.357, 0.95)
        for s in (-1, 1):
            layer(("左" if s < 0 else "右") + "纵向基线", (0.292 * s, 0, 0.034))
            terminal(0.415 * s, 0.138, 0.109, 0.184, 0.239, color)
            casing(
                (0.451 * s, -0.251, 0.037),
                0.115,
                0.366,
                0.124,
                indigo,
                waist=0.68,
                yaw=0.236 * s,
            )
            casing(
                (0.448 * s, -0.261, 0.146),
                0.062,
                0.299,
                0.035,
                light,
                waist=0.64,
                yaw=0.236 * s,
            )
        layer("姿态陀螺", (0, 0.242, 0.16))
        with align((0, 0.258, 0.179), 0.83):
            band(0.524, 0, 0.079, 0.054, trim)
            band(0.461, -0.015, 0.046, 0.021, light)
    elif no == 13:
        layer("全向同步器", (0, 0, 0.212))
        terminal(0, 0, 0.123, 0.353, 0.266, trim)
        for j, (a, x, y) in enumerate(steps(n + 2, 0.054)):
            layer(f"防区分配器 {j + 1}", (0.317 * x, 0.317 * y, 0.103))
            casing(
                (0.451 * x, 0.451 * y, 0.051),
                0.204,
                0.274,
                0.116,
                color,
                yaw=a - m.pi / 2,
                waist=0.61,
            )
            with align((0.449 * x, 0.449 * y, 0.182)):
                rod((0, 0, 0.025), 0.124, 0.079, indigo, n=24)
                band(0.119, 0.068, 0.034, 0.036, light, segments=28)
                rod((0, 0, 0.073), 0.077, 0.027, trim, n=20)
        layer("穹顶测距仪", (0, 0, 0.39))
        orb((0, 0, 0.407), (0.162, 0.162, 0.103), color)
    elif no == 14:
        for s in (-1, 1):
            layer(("左" if s < 0 else "右") + "视差探头", (0.31 * s, 0, 0.237))
            dial(0.295 * s, 0.181, 0.281)
        layer("垂直基准", (0, 0, 0.493))
        casing((0, 0.142, 0.218), 0.147, 0.321, 0.136, indigo, lean=0.697)
        optic(0, 0.093, 0.492, 0.208, 1.505)
        layer("观测托架", (0, 0.181, 0))
        casing((0, 0.264, 0.018), 0.514, 0.217, 0.126, color)
        for j in range(n + 2):
            casing(
                ((j - (n + 1) * 0.5) * 0.133, -0.371, 0.043),
                0.046,
                0.142,
                0.107,
                light if j == 2 else trim,
            )
    elif no == 15:
        layer("弹道合成器", (0, -0.455, 0.229))
        optic(0, -0.154, 0.284, 0.281)
        for s in (-1, 1):
            wing(s, 0.496, 0.082, 0.047, 0.217, 0.713, 0.287, color)
        layer("中枢内环", (0, 0, 0.558))
        for i in (-1, 1):
            with align((0, 0.041 * i, 0.203), 1.317):
                arc(0.476, 0.031, 0.056, -0.117, m.pi + 0.234, trim)
        layer("末段照射器", (0, 0.385, 0.147))
        for s in (-1, 1):
            terminal(s * 0.226, 0.299, 0.067, 0.214, 0.274, porcelain)
    else:
        layer("差分输出级", (0, 0, 0.282))
        for s in (-1, 1):
            terminal(s * 0.184, -0.321, 0.037, 0.184, 0.204, steel)
        terminal(0, 0.108, 0.141, 0.27, 0.428, color)
        layer("主谐振器", (0, 0, 0.542), (0, 0, 0.553), spin=-0.144)
        for i in range(n):
            with align((0, 0.064, 0.381), 0.297 * (i - 1)):
                arc(
                    0.478 + i * 0.062,
                    0.04 * i,
                    0.125,
                    i * 1.037,
                    4.873,
                    trim if i else indigo,
                )
        for s in (-1, 1):
            wing(s, 0.553, 0.054, -0.003, 0.141, 0.514, -0.27, color)
    eye = (4.15, -6.8, 5.4) if no not in (3, 6, 8, 10, 12, 14) else (3.8, -6.8, 3.725)
    span = aperture(eye)
    export(key, eye, (4.5, -6.1, 4.7), base=10000, occlusion=harbor_shadows())
    render(key, eye, span)


if __name__ == "__main__":
    for paint in bpy.data.materials:
        paint.use_fake_user = True
    scene.cycles.samples = 48
    default = [i for i in range(5454, 5488) if i not in (5468, 5485)]
    for key in map(int, sys.argv[sys.argv.index("--") + 2 :] or default):
        instrument(key)
        bpy.data.orphans_purge(
            do_local_ids=True, do_linked_ids=False, do_recursive=True
        )
