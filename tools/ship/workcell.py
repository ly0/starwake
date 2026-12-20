"""Starwake | tools of the far harbours.
Run Blender with -- DEST [stock numbers]. Separate sections are selectable
and explode along each machine's own mounting and servicing axes.
"""

import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_module import pipe
from breakwater import (
    PRODUCTS,
    align,
    aperture,
    band,
    bpy,
    carbon,
    cobalt,
    copper,
    export,
    gilt,
    harbor_shadows,
    ice,
    indigo,
    lake,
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
from optics import biscuit, casing, enamel, mint, ruby, violet

# The work opening, not a label texture, identifies the series.
# Small workpieces take a tight collet. Long assemblies require a
# wide guide and fewer claws. Research heads use optical channels.
profile = {
    "equipment": (5, 0.207, porcelain, ice),
    "ammo": (8, 0.125, indigo, sun),
    "flight": (3, 0.195, sage, mint),
    "small": (4, 0.164, cobalt, ice),
    "medium": (5, 0.251, enamel, ice),
    "large": (6, 0.324, indigo, ice),
    "advancedSmall": (3, 0.184, porcelain, violet),
    "advancedMedium": (4, 0.276, lilac, violet),
    "advancedLarge": (5, 0.346, navy, violet),
    "capital": (4, 0.387, biscuit, sun),
    "advancedPart": (6, 0.162, lilac, mint),
    "capitalPart": (4, 0.296, biscuit, sun),
    "structure": (3, 0.335, sage, sun),
    "invent": (3, 0.23, cobalt, violet),
    "researchMaterial": (4, 0.215, porcelain, mint),
    "researchTime": (5, 0.2, lilac, ruby),
    "copy": (6, 0.187, enamel, ice),
    "composite": (3, 0.21, biscuit, sun),
    "hybrid": (4, 0.187, porcelain, ice),
    "biochemical": (5, 0.163, sage, mint),
}


def housing(x, y, z, w, l, h, paint, rot=0, **opts):
    casing((x, y, z), w, l, h, paint, yaw=rot, **opts)


def crown(r, z, teeth, paint, lit, height=0.072):
    for i, (t, c, s) in enumerate(steps(teeth)):
        band(
            r,
            z,
            height,
            0.076,
            paint if i % 2 else steel,
            segments=8,
            start=t + 0.025,
            sweep=m.tau / teeth - 0.05,
        )
        if i % 2 == 0:
            band(
                r + 0.003,
                z + 0.005,
                0.016,
                0.013,
                lit,
                segments=5,
                start=t + 0.04,
                sweep=1.26 / teeth,
            )


def die(n, r, shell, trim, lit, grade):
    # Two halves of a quick-setting chuck with a continuous central bore.
    layer("承压螺母", (0, 0, -0.43))
    turned(
        [
            (r, -0.51),
            (0.412, -0.51),
            (0.514, -0.43),
            (0.524, -0.286),
            (0.479, -0.247),
            (r, -0.247),
        ],
        steel,
        cuts=64,
    )
    band(0.508, -0.332, 0.113, 0.12, shell, flutes=n, depth=0.044)
    band(0.43, -0.487, 0.027, 0.044, trim)
    layer("滚珠定盘", (0, 0, -0.18), (0, 0, -0.16), spin=0.163)
    band(0.695, -0.181, 0.139, 0.694 - r, navy, flutes=2 * n, depth=0.026, cuts=88)
    crown(0.703, -0.176, 2 * n, trim, lit)
    band(r + 0.036, -0.116, 0.168, 0.039, trim)
    layer("连动导爪", (0, 0, 0.106))
    for t, c, s in steps(n, -m.pi * 0.5):
        # A narrow neck beneath an independently milled cap.
        reach = 0.672 - r
        x, y = (r + 0.5 * reach) * c, (r + 0.5 * reach) * s
        angle = t - m.pi / 2
        width = min(0.252, 1.7 * (r + 0.13) / n)
        housing(
            x,
            y,
            0.016,
            width,
            reach * 0.562,
            0.146,
            shell,
            angle,
            crown=0.055,
            waist=0.72,
            sides=18,
        )
        housing(
            x,
            y,
            0.153,
            width * 0.615,
            reach * 0.421,
            0.042,
            trim,
            angle,
            crown=0.022,
            sides=14,
        )
        housing(x, y, 0.19, 0.019, reach * 0.291, 0.021, lit, angle, sides=10)
    layer("内规芯套", (0, 0, 0.416))
    band(r + 0.07, 0.069, 0.284, 0.071, steel)
    band(r + 0.043, 0.221, 0.039, 0.042, lit)
    band(r + 0.088, 0.263, 0.059, 0.094, trim, flutes=n, depth=0.025)
    if grade > 1:
        layer("光栅测距环", (0, 0, 0.68), (0, 0, 0.347), spin=-0.253)
        crown(0.46, 0.328, n, shell, lit, 0.093)
        band(0.437, 0.302, 0.056, 0.083, copper)
        for t, c, s in steps(3, -0.25):
            rod((c * 0.408, s * 0.408, 0.209), 0.031, 0.164, steel, n=12)
    return (4.1, -6.7, 6.448)


def flywheel(n, r, shell, trim, lit, grade):
    layer("托架", (-0.09, 0, -0.419))
    for sign in (-1, 1):
        housing(sign * 0.424, 0.009, -0.425, 0.177, 0.588, 0.184, shell, lean=0.075)
        housing(sign * 0.424, -0.006, -0.513, 0.187, 0.483, 0.104, navy)
        pipe(
            [
                (sign * 0.42, 0.46, -0.35),
                (sign * 0.529, 0.574, -0.12),
                (sign * 0.556, 0.41, 0.15),
                (sign * 0.477, 0.18, 0.25),
                (sign * 0.321, 0.09, 0.2),
            ],
            0.035,
            copper,
        )
    housing(0, 0.128, -0.437, 0.239, 0.58, 0.135, steel, m.pi / 2)
    with align((0, 0, 0.087), m.pi / 2):
        layer("传动轴", (0, 0.479, 0))
        rod((0, 0, -0.211), r + 0.022, 0.542, navy)
        band(
            0.426,
            -0.272,
            0.253,
            0.41 - r * 0.62,
            shell,
            cuts=78,
            flutes=n * 2,
            depth=0.047,
        )
        band(0.424, -0.153, 0.041, 0.089, trim)
        layer("惯性鼓", (0, 0.1, 0.09), (0, 0, 0.087), (0, 1, 0), spin=0.324)
        turned(
            [
                (0.082, -0.134),
                (0.523, -0.134),
                (0.603, -0.046),
                (0.625, 0.098),
                (0.561, 0.124),
                (0.091, 0.124),
            ],
            steel,
            cuts=74,
        )
        for z in (-0.062, 0.001, 0.064):
            band(0.648, z, 0.041, 0.031, trim if z else lit)
        layer("配重叶栅", (0, -0.276, 0.038), (0, 0, 0.087), (0, 1, 0), spin=-0.272)
        for t, c, s in steps(n):
            band(
                0.586,
                0.185,
                0.163,
                0.575 - r,
                shell,
                segments=13,
                start=t + 0.058,
                sweep=m.tau / n - 0.116,
                twist=0.915,
                taper=0.041,
            )
            band(
                0.541,
                0.272,
                0.037,
                0.127,
                trim,
                segments=8,
                start=t + 0.31,
                sweep=m.tau / n - 0.179,
                twist=-0.48,
                taper=0.027,
            )
        layer("轴心光圈", (0, -0.576, 0))
        band(r + 0.042, 0.235, 0.279, 0.094, trim)
        rod((0, 0, 0.344), r - 0.042, 0.08, carbon)
        orb((0, 0, 0.378), (r - 0.06, r - 0.06, 0.064), lake)
        band(r - 0.043, 0.389, 0.018, 0.024, lit)
        if grade > 1:
            crown(0.619, 0.121, n * 2, shell, lit, 0.096)
            band(r + 0.062, 0.308, 0.035, 0.087, copper)
    return (4.711, -6.3, 3.555)


def arch(n, r, shell, trim, lit, grade):
    layer("进给台", (0, 0, -0.422))
    housing(0, 0, -0.465, 0.57, 0.713, 0.151, navy, waist=0.95)
    housing(0, 0, -0.33, 0.504, 0.669, 0.102, shell)
    for side in (-1, 1):
        with align((side * 0.23, 0.006, -0.223), m.pi / 2):
            rod((0, 0, 0), 0.064, 1.156, trim, n=24)
            rod((0, 0, 0.584), 0.041, 0.029, lit, n=16)
        housing(side * 0.446, -0.037, -0.306, 0.064, 0.54, 0.061, trim)
    layer("滑座", (0, -0.514, -0.08))
    housing(0, -0.117, -0.181, 0.365, 0.263, 0.059, steel)
    band(0.303, -0.104, 0.113, 0.132, copper)
    rod((0, 0, -0.111), 0.182, 0.081, carbon)
    for st in (-1, 1):
        layer("左承力拱" if st < 0 else "右承力拱", (st * 0.49, 0.055, 0.084))
        # The two arched trusses bridge the rails and the travelling head.
        with align((0, -0.006, 0.044), m.pi / 2):
            start = -0.761 if st > 0 else m.pi / 2 - 0.238
            for z in (-0.178, 0.178):
                band(
                    0.638,
                    z,
                    0.152,
                    0.141,
                    shell,
                    cuts=82,
                    start=start,
                    sweep=m.pi / 2 + 0.981,
                    taper=0.06,
                )
                band(
                    0.655,
                    z,
                    0.047,
                    0.057,
                    trim,
                    start=start + 0.127,
                    sweep=m.pi / 2 + 0.77,
                )
            band(
                0.613,
                0,
                0.336,
                0.081,
                steel,
                start=start + 0.094,
                sweep=m.pi / 2 + 0.773,
            )
            for ix in range(n):
                angle = start + 0.199 + ix * 1.88 / (n - 1)
                band(
                    0.648,
                    0,
                    0.225,
                    0.082,
                    lit if ix == 0 else trim,
                    segments=4,
                    start=angle,
                    sweep=0.086,
                )
    layer("压头", (0, 0.045, 0.546))
    rod((0, 0, 0.426), r * 0.781, 0.43, trim, n=32)
    band(r + 0.043, 0.428, 0.235, 0.36 * r + 0.071, navy)
    band(r + 0.051, 0.333, 0.044, 0.143, lit)
    band(r + 0.05, 0.57, 0.116, 0.11, shell, flutes=n, depth=0.031)
    crown(r + 0.115, 0.645, n, trim, lit)
    if grade > 1:
        layer("测力仪", (0, -0.438, 0.325))
        with align((0, -0.249, 0.466), m.pi / 2):
            rod((0, 0, 0), 0.14, 0.212, navy)
            band(0.147, 0.086, 0.126, 0.084, trim)
            orb((0, 0, 0.144), (0.084, 0.084, 0.035), lit)
    return (4.014, -7.5, 3.52)


def furnace(n, r, shell, trim, lit, grade):
    layer("供液干管", (0, 0, -0.415))
    band(0.546, -0.421, 0.183, 0.279, navy, flutes=n, depth=0.023)
    band(0.52, -0.507, 0.034, 0.23, trim)
    layer("换热芯", (0, 0, -0.124))
    rod((0, 0, 0.002), 0.198, 0.914, navy)
    turned(
        [
            (0.161, -0.412),
            (0.243, -0.411),
            (0.26, -0.288),
            (0.235, 0.107),
            (0.164, 0.41),
            (0.123, 0.411),
        ],
        trim,
        cuts=52,
        flutes=12,
        depth=0.013,
    )
    for i in range(5):
        band(0.275, 0.08 * i - 0.26, 0.037, 0.08, steel, cuts=32)
    layer("磁约束腔", (0, -0.17, 0.169))
    rc = 0.446
    for i, (t, c, s) in enumerate(steps(n, -m.pi / 2)):
        with align((rc * c, rc * s, 0.017)):
            turned(
                [
                    (0.051, -0.416),
                    (r * 0.85, -0.355),
                    (r, -0.245),
                    (r, 0.21),
                    (r * 0.6, 0.331),
                    (0.05, 0.357),
                ],
                shell,
                cuts=32,
                flutes=6,
                depth=0.011,
            )
            band(r + 0.01, 0.006, 0.252, 0.039, trim, cuts=32)
            for z in (-0.151, 0.151):
                band(r + 0.006, z, 0.04, 0.047, lit, cuts=32)
            band(r * 0.74, 0.315, 0.098, 0.061, steel, cuts=24)
            pipe(
                [
                    (0, 0, 0.346),
                    (-0.038 * c, -0.038 * s, 0.532),
                    (-0.281 * c, -0.281 * s, 0.573),
                    (-rc * c, -rc * s, 0.51),
                ],
                0.032,
                copper,
            )
    layer("压力调节帽", (0, 0, 0.533))
    band(0.288, 0.514, 0.15, 0.143, shell)
    band(0.275, 0.614, 0.069, 0.099, trim)
    rod((0, 0, 0.618), 0.182, 0.063, navy)
    orb((0, 0, 0.644), (0.117, 0.117, 0.052), lit)
    if grade > 1:
        layer("旁路集流环", (0, -0.339, -0.21))
        crown(0.724, -0.291, 2 * n, shell, lit, 0.116)
        band(0.71, -0.351, 0.038, 0.138, trim)
    return (4.4, -6.76, 4.03)


def optics(n, r, shell, trim, lit, grade, accelerator):
    layer("样品座", (0, 0, -0.43))
    turned(
        [
            (0.136, -0.52),
            (0.481, -0.52),
            (0.576, -0.403),
            (0.464, -0.24),
            (0.194, -0.24),
        ],
        navy,
        cuts=54,
    )
    band(0.559, -0.397, 0.171, 0.113, shell, cuts=68, flutes=n, depth=0.036)
    crown(0.498, -0.295, 2 * n, trim, lit)
    layer("冷光源", (0, 0.31, -0.147))
    band(0.269, -0.132, 0.252, 0.082, trim)
    orb((0, 0, 0.002), (0.218, 0.218, 0.277), lake)
    band(0.227, -0.044, 0.037, 0.023, lit)
    layer("分光棱镜", (0, -0.293, 0.275), (0, 0, 0.125), spin=0.28)
    for t, c, s in steps(n, 0.18):
        with align((0.374 * c, 0.374 * s, 0.007)):
            rod((0, 0, 0.028), r * 0.331, 0.441, steel, n=12)
            band(r * 0.455, 0.222, 0.188, 0.044, trim, cuts=26)
            orb((0, 0, 0.316), (0.081, 0.081, 0.077), lit)
    layer("扫描环", (0, 0, 0.494), (0, 0, 0.112), spin=0.181)
    if accelerator:
        with align((0, 0, 0.116), 0.6):
            band(0.62, 0.031, 0.115, 0.094, shell, flutes=n, depth=0.015)
            band(0.629, 0.008, 0.043, 0.081, trim)
            crown(0.664, -0.059, n * 2, trim, lit)
    else:
        for t, c, s in steps(n, 0.026):
            band(
                0.54,
                0.06,
                0.458,
                0.093,
                shell,
                start=t,
                sweep=2.26 / n,
                twist=1.36,
                taper=0.042,
            )
            band(
                0.548,
                0.058,
                0.193,
                0.042,
                trim,
                start=t + 0.068,
                sweep=1.44 / n,
                twist=1.36,
            )
    layer("顶置透镜", (0, 0, 0.851))
    band(0.378, 0.362, 0.109, 0.178, shell)
    band(0.36, 0.417, 0.041, 0.16, trim)
    orb((0, 0, 0.429), (0.283, 0.283, 0.073), lake)
    band(0.35, 0.449, 0.033, 0.033, lit)
    if grade > 1:
        for t, c, s in steps(n):
            band(
                0.417,
                0.521,
                0.196,
                0.081,
                shell,
                start=t + 0.046,
                sweep=m.tau / n - 0.256,
                segments=9,
                taper=0.042,
            )
    return (3.9, -6.71, 4.8)


def kit(stock):
    article = PRODUCTS[stock - 5000]
    data = article["stats"]
    assert stock == article["art"]
    domain, size, grade = data["domain"], data["size"], article["tier"]
    jobs = article["applies"]
    lab = jobs[0] in {"invent", "researchMaterial", "researchTime", "copy"}
    n, r, shell, lit = profile[jobs[0]]
    trim = silver if grade == 1 else gilt
    if grade == 4:
        shell, trim, lit = navy, copper, ruby
    if size == 4:
        n, r = ({50: (4, 0.218), 51: (3, 0.289), 52: (6, 0.202), 53: (7, 0.171)})[
            domain
        ]
    args = (n, r, shell, trim, lit, grade)
    if article["role"] == "react":
        if size == 3:
            args = 6, 0.142, cobalt, violet if grade == 1 else gilt, mint, grade
        eye = furnace(*args)
        if "material" in data:
            layer("计量歧管", (0, 0.36, 0.354))
            band(0.595, 0.416, 0.113, 0.132, shell, flutes=n, depth=0.036)
            crown(0.602, 0.47, n, trim, lit, 0.066)
    elif lab:
        eye = optics(*args, "time" in data)
        if "cost" in data and "time" in data:
            layer("复式读写台", (0.514, 0, 0))
            for sign in (-1, 1):
                housing(
                    sign * 0.578, 0, 0, 0.183, 0.424, 0.222, shell, lean=sign * 0.65
                )
                housing(
                    sign * 0.578, 0, 0.194, 0.052, 0.33, 0.081, trim, lean=sign * 0.65
                )
    elif size >= 3:
        eye = arch(*args)
    elif "time" in data:
        eye = flywheel(*args)
    else:
        eye = die(*args)
    if size == 4:
        layer("回转工位台", (0, 0, -0.836), (0, 0, -0.627), spin=-0.232)
        band(0.868, -0.631, 0.157, 0.594, navy, cuts=65)
        crown(0.892, -0.649, 12, shell, lit, 0.115)
        for t, c, s in steps(8, -0.331):
            rod((c * 0.741, s * 0.741, -0.547), 0.057, 0.056, trim, n=16)
    if grade == 4:
        layer("特制稳流背板", (-0.561, 0.3, 0))
        for side in (-1, 1):
            for i in range(3):
                housing(
                    side * (0.557 + i * 0.066),
                    0.123,
                    0.036,
                    0.033,
                    0.397 - i * 0.031,
                    0.255,
                    trim,
                    lean=0.465,
                )
    span = aperture(eye)
    export(stock, eye, (4.33, -6.82, 4.16), base=10000, occlusion=harbor_shadows())
    render(stock, eye, span)


if __name__ == "__main__":
    for p in bpy.data.materials:
        p.use_fake_user = True
    scene.cycles.samples = 36
    args = sys.argv[sys.argv.index("--") + 2 :]
    for key in map(int, args or [a["id"] for a in PRODUCTS if a.get("applies")]):
        kit(key)
        bpy.data.orphans_purge(
            do_local_ids=True, do_linked_ids=False, do_recursive=True
        )
