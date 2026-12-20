"""Build the pressure flasks and toroidal gas cartridges.
Blender --background --factory-startup -P tools/ship/dewglass.py -- web/art/mill
"""

import sys
from math import pi, tau
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))

from bench_cycles import box, mat, render, rim, rod, scene, steps, strip
from bench_module import export, layer, lead, night, orb, pipe
from breakwater import (
    align,
    aperture,
    band,
    bpy,
    carbon,
    copper,
    gilt,
    harbor_shadows,
    indigo,
    navy,
    porcelain,
    silver,
    steel,
    turned,
)
from lathes import radial

TONES = [
    (0.99, 0.278, 0.035),
    (0.036, 0.366, 0.915),
    (0.253, 0.834, 0.592),
    (0.99, 0.638, 0.076),
    (0.581, 0.88, 0.066),
    (0.014, 0.391, 0.145),
    (0.783, 0.038, 0.045),
    (0.014, 0.747, 0.731),
    (0.128, 0.565, 0.712),
    (0.788, 0.325, 0.72),
    (0.653, 0.24, 0.09),
    (0.494, 0.367, 0.98),
    (0.122, 0.479, 0.287),
    (0.98, 0.429, 0.122),
    (0.164, 0.698, 0.781),
    (0.275, 0.122, 0.82),
    (0.939, 0.169, 0.326),
]
skins = [mat(f"Vitreous enamel {k}", r, 0.402, 0.153) for k, r in enumerate(TONES)]
light = [mat(f"Spectral line {k}", r, 0.093, 0.221, 2.27) for k, r in enumerate(TONES)]
dusk = mat("Annealed alloy", (0.115, 0.154, 0.169), 0.76, 0.223)


def collar(z, n, outer, face, metal, glow):
    band(outer, z, 0.103, 0.098, face, flutes=n, depth=0.013)
    band(outer + 0.005, z + 0.05, 0.016, 0.073, metal)
    for a, x, y in steps(n):
        box(
            ((outer + 0.001) * x, (outer + 0.001) * y, z),
            (0.011, 0.058, 0.025),
            glow,
            (0, 0, a),
            edge=0.004,
        )


def polar(j, color, glow, acid):
    # Sampling bottle: spherical bulb under two machined shoulders.
    metal, shell = (copper, dusk) if acid else (silver, porcelain)
    n = 3 + (j % 3)
    radius = 0.354 if acid else 0.401
    pitch = -0.82 if acid else -0.55
    with align((0, 0, 0), pitch):
        layer("绝热跟座", (0, -0.24, -0.263))
        turned(
            [
                (0.076, -0.811),
                (0.295, -0.811),
                (0.335, -0.775),
                (0.363, -0.657),
                (radius + 0.021, -0.636),
                (radius + 0.021, -0.483),
                (0.232, -0.448),
                (0.188, -0.514),
                (0.061, -0.546),
            ],
            shell,
        )
        band(0.339, -0.748, 0.046, 0.036, lead)
        collar(-0.592, n * 2, radius + 0.037, metal, steel, glow)
        rod((0, 0, -0.746), 0.242, 0.128, night, n=12)
        band(0.272, -0.804, 0.028, 0.014, metal)
        layer("低温内胆", (0, 0.072, -0.031))
        z = 0.333 if acid else 0.247
        rod((0, 0, 0), radius, 2 * z, color, n=56)
        for end in (-1, 1):
            orb((0, 0, end * z), (radius, radius, 0.263), color, 4)
        if acid:
            for k in (-1, 0, 1):
                band(radius + 0.008, 0.181 * k, 0.012, 0.012, glow)
        else:
            for h in (0.18, 0.205, -0.218):
                band(radius + 0.004, h, 0.009, 0.009, metal)
        for i in range(j + 1):
            h = -0.159 + 0.041 * i
            turned(
                [
                    (radius - 0.002, h),
                    (radius + 0.004, h),
                    (radius + 0.004, h + 0.014),
                    (radius - 0.002, h + 0.014),
                ],
                glow,
                start=-0.94,
                sweep=0.231 + 0.08 * (i % 3),
            )
        layer("承压护脊", (0.323, -0.11, 0))
        for a, c, s in steps(n, -0.228):
            if acid:
                pipe(
                    [
                        radial(radius + 0.027, a, -0.581),
                        radial(radius + 0.062, a + 0.138, -0.29),
                        radial(radius + 0.062, a + 0.225, 0.23),
                        radial(radius + 0.034, a + 0.28, 0.48),
                    ],
                    0.026,
                    metal,
                )
                pipe(
                    [
                        radial(radius + 0.027, a + 0.186, -0.566),
                        radial(radius + 0.041, a + 0.261, 0),
                        radial(radius + 0.036, a + 0.399, 0.481),
                    ],
                    0.009,
                    color,
                )
            else:
                turned(
                    [
                        (radius + 0.007, -0.58),
                        (radius + 0.042, -0.51),
                        (radius + 0.058, -0.28),
                        (radius + 0.053, 0.152),
                        (radius + 0.038, 0.34),
                        (radius + 0.01, 0.417),
                        (radius + 0.004, 0.397),
                    ],
                    shell,
                    start=a,
                    sweep=0.203,
                    segments=8,
                )
                strip(
                    radial(radius + 0.055, a + 0.112, -0.243),
                    radial(radius + 0.055, a + 0.112, 0.13),
                    0.023,
                    silver,
                )
        layer("集气肩阀", (0.023, 0.24, 0.242))
        crown = radius + 0.031
        turned(
            [
                (0.111, 0.384),
                (radius - 0.066, 0.286),
                (crown, 0.353),
                (crown, 0.445),
                (0.36, 0.496),
                (0.256, 0.597),
                (0.175, 0.644),
                (0.114, 0.619),
            ],
            shell,
            flutes=n,
            depth=0.009,
        )
        collar(0.427, n * 2, crown + 0.01, lead, metal, glow)
        band(0.275, 0.58, 0.041, 0.045, color)
        rod((0, 0, 0.661), 0.169, 0.121, lead, n=10 + j % 3)
        rod((0, 0, 0.741), 0.211, 0.09, metal, n=6 + j % 4)
        band(0.138, 0.787, 0.025, 0.031, carbon)
        rod((0, 0, 0.79), 0.098, 0.037, glow, n=20)
        for a, c, s in steps(4):
            orb(radial(0.311, a, 0.54), (0.029,) * 3, metal, 2)
    return (5.016, -6.563, 3.621)


def lattice(j, color, glow):
    # Closed gas lattice between polar pole pieces.
    n = 5 + j % 5
    metal = silver if j < 7 else gilt
    with align((0, 0, 0), -0.29 + 0.06 * (j % 3)):
        layer("磁悬支座", (0, 0, -0.346))
        turned(
            [
                (0.12, -0.672),
                (0.352, -0.672),
                (0.453, -0.61),
                (0.469, -0.491),
                (0.41, -0.429),
                (0.28, -0.365),
                (0.16, -0.469),
            ],
            indigo,
            flutes=n,
            depth=0.031,
        )
        collar(-0.556, n, 0.469, metal, lead, glow)
        rod((0, 0, -0.604), 0.214, 0.156, carbon, n=n)
        layer("分子笼", (0.025, -0.12, 0.04))
        orb((0, 0, 0), (0.441,) * 3, color, 4)
        for k in range(3):
            height = (k - 1) * 0.277
            r = (0.479**2 - height**2) ** 0.5
            for a, c, s in steps(n, (k % 2) * pi / n + 0.28):
                u = radial(r, a, height)
                orb(u, (0.046,) * 3, glow, 2)
                strip(u, radial(r, a + tau / n, height), 0.021, metal)
                if k == 1:
                    for d in (-1, 1):
                        for end in (-1, 1):
                            strip(
                                u,
                                radial(0.393, a + d * pi / n, end * 0.277),
                                0.021,
                                metal,
                            )
        layer("冷却导轨", (0.41, 0.054, 0))
        for a, c, s in steps(3 + j % 2, 0.164):
            pipe(
                [
                    radial(0.386, a, -0.533),
                    radial(0.557, a + 0.229, -0.217),
                    radial(0.569, a + 0.501, 0.134),
                    radial(0.331, a + 0.769, 0.471),
                ],
                0.039,
                lead,
            )
            pipe(
                [
                    radial(0.453, a, -0.506),
                    radial(0.584, a + 0.224, -0.191),
                    radial(0.597, a + 0.50, 0.141),
                    radial(0.389, a + 0.789, 0.49),
                ],
                0.014,
                color,
            )
        layer("阀盖", (0, 0, 0.362))
        turned(
            [
                (0.058, 0.402),
                (0.245, 0.343),
                (0.381, 0.383),
                (0.42, 0.46),
                (0.408, 0.491),
                (0.269, 0.602),
                (0.117, 0.651),
                (0.044, 0.619),
            ],
            porcelain if j < 6 else navy,
        )
        collar(0.461, n, 0.424, carbon, metal, glow)
        rod((0, 0, 0.638), 0.189, 0.088, metal, n=n)
        rod((0, 0, 0.691), 0.133, 0.051, carbon)
        rod((0, 0, 0.703), 0.077, 0.032, glow)
    return (4.508, -6.161, 3.293)


def compact(j, family, color, glow):
    n = 3 + j % 4
    material = [silver, copper, gilt][family]
    body = [porcelain, steel, indigo][family]
    layer("锁止底盘", (0, 0, -0.343))
    turned(
        [
            (0.146, -0.346),
            (0.521, -0.346),
            (0.613, -0.312),
            (0.683, -0.201),
            (0.698, -0.136),
            (0.442, -0.09),
            (0.212, -0.14),
            (0.146, -0.199),
        ],
        body,
        flutes=n,
        depth=0.023,
    )
    band(0.557, -0.331, 0.041, 0.049, lead)
    collar(-0.222, n * 2, 0.699, carbon, material, glow)
    rod((0, 0, -0.248), 0.234, 0.223, lead, n=8)
    layer("环形高压胆", (0, 0.095, -0.014))
    if family == 0:
        rim((0, 0, 0.025), 0.526, 0.182, color)
        rim((0, 0, -0.069), 0.686, 0.012, glow)
    elif family == 1:
        for z in (-0.064, 0.089):
            rim((0, 0, z), 0.603, 0.103, color)
        rim((0, 0, 0.01), 0.694, 0.013, glow)
        rim((0, 0, 0.091), 0.396, 0.079, lead)
    else:
        turned(
            [
                (0.352, -0.171),
                (0.529, -0.189),
                (0.726, -0.073),
                (0.726, 0.114),
                (0.564, 0.23),
                (0.357, 0.221),
            ],
            color,
            cuts=2 * (n + 2),
        )
        band(0.731, 0.023, 0.021, 0.055, glow, cuts=2 * (n + 2))
    layer("隔断支架", (-0.305, 0.083, 0.159))
    for a, c, s in steps(n):
        pipe(
            [
                radial(0.628, a, -0.235),
                radial(0.74, a, -0.128),
                radial(0.771, a, 0.065),
                radial(0.674, a, 0.212),
                radial(0.354, a, 0.275),
                radial(0.243, a, 0.287),
            ],
            0.043,
            material,
        )
        rod((0.449 * c, 0.449 * s, 0.254), 0.057, 0.054, lead, n=8)
        rod((0.449 * c, 0.449 * s, 0.288), 0.029, 0.025, glow, n=7)
    layer("单向接口", (0, 0, 0.412))
    rod((0, 0, 0.048), 0.324, 0.458, lead, n=14)
    band(0.352, 0.221, 0.158, 0.124, body, flutes=n * 2, depth=0.025)
    band(0.344, 0.298, 0.035, 0.104, material)
    band(0.281, 0.031, 0.587, 0.115, steel)
    rod((0, 0, 0.359), 0.206, 0.09, night, n=6 + j % 4)
    band(0.173, 0.413, 0.029, 0.024, material)
    rod((0, 0, 0.407), 0.13, 0.026, color, n=12)
    for a, c, s in steps(1 + j % 3):
        orb((0.063 * c, 0.063 * s, 0.422), (0.027,) * 3, glow, 2)
    return (3.921, -6.116, 4.893)


def cast(idx):
    assert 8465 <= idx < 8515
    pressure, n = divmod(idx - 8465, 25)
    k = n - 8 if n >= 16 else n % 8
    col, glow = skins[k], light[k]
    if pressure:
        eye = compact(n % 8 if n < 16 else n - 16, n // 8 if n < 16 else 2, col, glow)
    elif n >= 16:
        eye = lattice(n - 16, col, glow)
    else:
        eye = polar(n % 8, col, glow, n >= 8)
    export(idx, eye, (4.41, -6.57, 4.073), base=10000, occlusion=harbor_shadows())
    render(idx, eye, aperture(eye))


if __name__ == "__main__":
    for p in bpy.data.materials:
        p.use_fake_user = True
    scene.cycles.samples = 40
    for idx in map(int, sys.argv[sys.argv.index("--") + 2 :] or range(8465, 8515)):
        cast(idx)
        bpy.data.orphans_purge(
            do_local_ids=True, do_linked_ids=False, do_recursive=True
        )
