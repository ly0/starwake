"""Starwake observatories, slipways and servicing equipment.

All dimensions are in shipyard coordinates.  Front-mounted parts include
their own collars so that there is a closed silhouette even on a proxy.
The Blender collections are part of the editable ship, not decals.
"""

from math import cos, sin, tau

from mathutils import Vector as V
from shipworks import AX, AY, AZ, Batch


def apron(batch, col, center, a, b, mask=None, lip=0.0):
    """Ruled skin between matching polygonal sections, counterclockwise Y,Z.

    The first loop faces aft on an outer bevel, forward on the inner one.
    A small lip leaves space between the fitted metal tiles.
    """
    count = len(a)
    for i, start in enumerate(a):
        if mask is not None and i not in mask:
            continue
        k = (i + 1) % count
        pts = (
            start.lerp(a[k], lip),
            a[k].lerp(start, lip),
            b[k].lerp(b[i], lip),
            b[i].lerp(b[k], lip),
        )
        batch.shape([center + p for p in pts], [(0, 1, 2, 3)], col)


def octagon(x, height, beam, corner):
    return [
        V((x, dy * height, dz * beam))
        for dy, dz in (
            (1, -corner),
            (1, corner),
            (corner, 1),
            (-corner, 1),
            (-1, corner),
            (-1, -corner),
            (-corner, -1),
            (corner, -1),
        )
    ]


def corona(h):
    """Corona's brass eclipse instrument, shutter, twin guide star trackers."""
    body = Batch("06  Eclipse observatory")
    lights = h.light
    center = V((5.046, 0.020, 0))

    def rim(col, start, end, inner, outer, n=32, glow=False):
        b = lights if glow else body
        b.barrel(
            col, (center.y, 0), center.x + start, center.x + end, inner, outer, n=n
        )

    outer = octagon(-0.008, 0.275, 0.32, 0.74)
    gasket = octagon(0.028, 0.272, 0.317, 0.74)
    seat = octagon(0.074, 0.246, 0.285, 0.73)
    bevel = octagon(0.077, 0.233, 0.274, 0.73)
    recess = octagon(0.052, 0.219, 0.255, 0.7)
    apron(body, h.iron, center, outer, gasket)
    apron(body, h.brass, center, gasket, seat)
    apron(body, h.silver, center, seat, bevel)
    apron(body, h.iron, center, bevel, recess)
    apron(body, h.ink, center, recess, octagon(-0.004, 0.21, 0.25, 0.69))
    rim(h.ink, -0.003, 0.027, 0.006, 0.217, 16)
    rim(h.slate, 0.021, 0.046, 0.179, 0.206, 24)
    rim(h.gold, 0.031, 0.058, 0.165, 0.176, 24)
    rim(0x63C9FA, 0.022, 0.042, 0.124, 0.145, 24, True)
    rim(h.iron, 0.011, 0.050, 0.001, 0.096, 16)

    for sign in (-1, 1):
        # Each of the twin pods contains an optical assembly under a visor.
        offset = V((4.095, -0.25, 0.82 * sign))
        tracks = [
            octagon(-0.004, 0.13, 0.145, 0.61),
            octagon(0.036, 0.127, 0.143, 0.61),
            octagon(0.051, 0.117, 0.132, 0.6),
            octagon(0.048, 0.098, 0.117, 0.5),
            octagon(0.016, 0.089, 0.105, 0.54),
        ]
        for col, a, b in zip([h.ink, h.slate, h.mark, h.iron], tracks, tracks[1:]):
            apron(body, col, offset, a, b)
        body.block(h.ink, offset + AX * 0.013, (0.031, 0.171, 0.202))
        body.block(0x234161, offset + AX * 0.03 + AY * 0.017, (0.012, 0.094, 0.165))
        lights.block(0x76DCFF, offset + AX * 0.038 + AY * 0.019, (0.006, 0.021, 0.144))
        lights.block(h.amber, offset + AX * 0.034 - AY * 0.061, (0.008, 0.012, 0.109))
        if h.low:
            continue
        for side in (-1, 1):
            for z in (-0.077, -0.026, 0.026, 0.077):
                body.block(
                    h.silver,
                    offset + AX * 0.047 + AY * 0.092 * side + AZ * z,
                    (0.024, 0.011, 0.022),
                )
            body.block(
                h.basalt,
                offset + AX * 0.047 + AY * 0.019 + AZ * 0.089 * side,
                (0.029, 0.098, 0.011),
            )
            body.block(
                h.slate,
                offset + AX * 0.042 + AY * 0.019 + AZ * 0.058 * side,
                (0.014, 0.098, 0.005),
            )
            lights.block(
                h.arctic,
                offset + AX * 0.044 + AY * 0.039 + AZ * 0.022 * side,
                (0.004, 0.006, 0.031),
            )
        body.block(h.iron, offset + AX * 0.039 - AY * 0.021, (0.03, 0.014, 0.169))
        for j in range(4):
            body.block(
                h.slate,
                offset + AX * 0.04 - AY * 0.059 + AZ * (j - 1.5) * 0.032,
                (0.031, 0.042, 0.009),
            )
        for j in range(3):
            body.block(
                h.slate,
                offset + AX * 0.038 + AY * (0.007 + 0.023 * j),
                (0.017, 0.011, 0.023),
            )
    if h.low:
        return

    # Layered glass, sun shade, brass spider and open, segmented shutter.
    rim(0x18354D, 0.048, 0.064, 0.013, 0.089, 24)
    rim(h.silver, 0.055, 0.072, 0.083, 0.093, 24)
    rim(0x347D9E, 0.063, 0.071, 0.004, 0.067, 24)
    rim(0x4C99BF, 0.07, 0.074, 0.003, 0.049, 24)
    rim(0x24526F, 0.073, 0.076, 0.001, 0.031, 16)
    rim(0xEEA849, 0.03, 0.036, 0.148, 0.159, 32, True)
    for i in range(12):
        angle = i * tau / 12
        u = AY * cos(angle) + AZ * sin(angle)
        v = AX.cross(u)
        # The light shines through the gaps and around the inner edges.
        a, b = angle + 0.031, angle + tau / 12 - 0.031
        body.barrel(
            [h.slate, h.iron, h.iron][i % 3],
            (0.02, 0),
            5.090,
            5.115,
            0.098,
            0.139,
            a,
            b,
            3,
        )
        body.barrel(
            h.basalt if i % 2 else h.brass,
            (0.02, 0),
            5.099,
            5.128,
            0.18,
            0.211,
            a,
            b,
            3,
        )
        body.block(
            h.silver, center + u * 0.189 + AX * 0.072, (0.029, 0.056, 0.012), (AX, u, v)
        )
        if i % 3 == 0:
            body.block(
                h.iron,
                center + u * 0.121 + AX * 0.082,
                (0.018, 0.141, 0.025),
                (AX, u, v),
            )
            body.block(
                h.copper,
                center + u * 0.124 + AX * 0.093,
                (0.011, 0.115, 0.01),
                (AX, u, v),
            )
            lights.block(
                0xFEF4B4,
                center + u * 0.184 + AX * 0.097,
                (0.009, 0.017, 0.009),
                (AX, u, v),
            )
        else:
            lights.block(
                0x71E0FC,
                center + u * 0.157 + AX * 0.065,
                (0.01, 0.028, 0.009),
                (AX, u, v),
            )
    for sign in (-1, 1):
        wing = center + AZ * (0.234 * sign)
        body.block(h.iron, wing + AX * 0.039, (0.064, 0.349, 0.046))
        for idx in range(-4, 5):
            p = wing + AX * 0.072 + AY * 0.036 * idx
            body.block(h.brass if abs(idx) == 4 else h.slate, p, (0.015, 0.025, 0.045))
            lights.block(
                h.arctic if idx == 2 else h.amber, p + AX * 0.01, (0.009, 0.007, 0.02)
            )
        for sy in (-1, 1):
            mount = center + AY * 0.184 * sy + AZ * 0.218 * sign
            body.block(h.basalt, mount + AX * 0.061, (0.044, 0.062, 0.068))
            body.block(h.silver, mount + AX * 0.084, (0.017, 0.034, 0.042))
            lights.block(h.amber, mount + AX * 0.093, (0.006, 0.013, 0.014))
            # Continue the armour onto the sills of the side service rails.
            a = V((5.088, 0.18 * sy, 0.409 * sign))
            b = mount + AX * 0.006
            body.beam(h.brass, a, b, 0.049, 0.035)
            body.beam(h.iron, a + AY * 0.008 * sy, b + AY * 0.023 * sy, 0.014, 0.023)
            lights.block(
                h.ruby if sign < 0 else h.arctic, a + AX * 0.047, (0.012, 0.021, 0.023)
            )


def surround(
    batch, h, center, height, width, corner, step, tint, liner=None, depth=0.72
):
    """Raised protective sill. The inset never clips the original shell."""
    if liner is None:
        liner = h.iron
    for a, b, color in (
        ((-0.1, 1.01), (0.28, 1.02), liner),
        ((0.28, 1.02), (0.9, 0.91), tint),
        ((0.9, 0.91), (1.0, 0.83), h.silver),
        ((1.0, 0.83), (0.64, depth), liner),
        ((0.64, depth), (-0.03, depth * 0.94), h.ink),
    ):

        def profile(q):
            x, s = q
            return octagon(x * step, height * s, width * s, corner)

        apron(batch, color, center, profile(a), profile(b))


def visor(h, batch, xyz, height, width, corner, reach, tint, bays=5):
    """Rangefinder glass, lamp slit and sun visors around a recessed array."""
    p = V(xyz)
    surround(batch, h, p, height, width, corner, reach, tint)

    def place(x, y=0, z=0):
        return p + V((x * reach, y * height, z * width))

    batch.block(0x17344A, place(0.16), (0.34 * reach, height * 0.92, width * 1.21))
    h.light.block(
        0x6FBCE4, place(0.35, 0.14), (0.09 * reach, height * 0.153, width * 0.91)
    )
    if h.low:
        return
    batch.block(h.iron, place(0.43, -0.2), (0.35 * reach, height * 0.097, width * 1.17))
    batch.block(
        h.silver, place(0.56, 0.55), (0.38 * reach, height * 0.067, width * 0.91)
    )
    step = 1.08 / bays
    for bay in range(bays):
        z = (bay - (bays - 1) * 0.5) * step
        lamp = h.amber if bay in (0, bays - 1) else 0x4B91A6
        h.light.block(
            lamp,
            place(0.37, -0.36, z),
            (0.092 * reach, height * 0.093, width * step * 0.64),
        )
        if bay:
            batch.block(
                h.iron,
                place(0.535, 0.117, z - step * 0.5),
                (0.42 * reach, height * 0.56, width * 0.028),
            )
        batch.block(
            h.brass if not bay % 3 else h.slate,
            place(0.63, -0.58, z),
            (0.35 * reach, height * 0.092, width * step * 0.72),
        )
    for s in (-1, 1):
        for v in (-1, 1):
            r = place(0.707, 0.457 * v, 0.572 * s)
            batch.block(h.silver, r, (0.49 * reach, height * 0.15, width * 0.089))
            h.light.block(
                h.arctic if v == 1 else h.ruby,
                r + AX * (reach * 0.25),
                (0.05 * reach, height * 0.063, width * 0.04),
            )


def petrel(h):
    # A slim leading-edge aerial running through the split sapphire visor.
    b = Batch("06  Celestial guidance")
    visor(h, b, (4.76, -0.31, 0), 0.09, 0.125, 0.42, 0.051, h.pearl, 5)
    for s in (-1, 1):
        visor(h, b, (1.77, -0.18, s * 0.44), 0.091, 0.12, 0.55, 0.045, h.mark, 4)
    h.light.block(h.arctic, (2.22, 0.221, 0), (0.014, 0.012, 0.127))
    # The projecting boom ends in a square nav lantern on a ceramic collar.
    b.block(h.slate, (5.105, -0.33, 0), (0.021, 0.114, 0.114))
    b.block(h.ink, (5.117, -0.33, 0), (0.012, 0.081, 0.078))
    h.light.block(h.signal, (5.125, -0.33, 0), (0.012, 0.059, 0.063))
    if not h.low:
        b.block(h.brass, (5.126, -0.33, 0), (0.02, 0.067, 0.008))
        h.light.block(h.arctic, (5.132, -0.324, 0), (0.009, 0.016, 0.054))
    if h.low:
        return
    for s in (-1, 1):
        b.beam(
            h.mark, (4.82, -0.308, s * 0.065), (5.024, -0.327, s * 0.039), 0.019, 0.013
        )
        b.beam(h.iron, (1.42, 0.35, s * 0.165), (2.225, 0.242, s * 0.104), 0.018)
        for i in range(7):
            t = i / 7
            a = V((2.391 + 1.68 * t, -0.24 - 0.082 * t, (0.32 - 0.15 * t) * s))
            b.block(h.slate, a, (0.12, 0.094, 0.025))
            b.block(h.silver, a + AY * 0.01, (0.109, 0.021, 0.031))
            if i % 3 == 0:
                h.light.block(h.arctic, a - AY * 0.016, (0.09, 0.013, 0.032))


def leviathan(h):
    # Mineral handling bay with two horizontal screens and sheet conveyors.
    b = Batch("06  Classifying screens")
    for x, y, z, d, hh, hw in [
        (3.70, -0.60, 0, 0.16, 0.22, 1.27),
        (2.5, -1.21, 0, 0.185, 0.29, 0.74),
    ]:
        p = V((x, y, z))
        surround(b, h, p, hh, hw, 0.7, d, h.slate)
        b.block(h.ink, p + AX * 0.025, (0.07, hh * 1.036, hw * 1.22))
        for s in (-1, 1):
            b.block(
                h.mark,
                p + AX * 0.081 + AY * s * hh * 0.56,
                (0.062, hh * 0.147, hw * 1.13),
            )
            h.light.block(
                h.amber,
                p + AX * 0.089 + AY * s * hh * 0.4,
                (0.043, hh * 0.049, hw * 1.024),
            )
        if h.low:
            continue
        count = round(hw * 18)
        for i in range(count):
            t = (i - (count - 1) * 0.5) * 1.09 / count
            q = p + AZ * t * hw + AX * 0.073
            b.block(h.iron, q, (0.058, 0.78 * hh, 0.042))
            b.block(
                h.silver if i % 3 == 0 else h.slate,
                q + AX * 0.029,
                (0.021, 0.62 * hh, 0.027),
            )
        for s in (-1, 1):
            for v in (-1, 1):
                a = p + AX * d + AZ * hw * s * 0.589 + AY * hh * 0.43 * v
                b.block(h.basalt, a, (0.058, hh * 0.32, hw * 0.086))
                h.light.block(h.arctic, a + AX * 0.036, (0.034, hh * 0.089, hw * 0.046))

    # Separate hatches on the high deck. Keep a sheltered aisle between them.
    q = V((2.44, 0.399, 0))
    b.block(h.iron, q + AX * 0.027, (0.071, 0.383, 1.541))
    for side in (-1, 1):
        center = q + AZ * 0.396 * side
        b.block(h.mark, center + AX * 0.083, (0.106, 0.294, 0.718))
        b.block(h.basalt, center + AX * 0.126, (0.054, 0.243, 0.592))
        h.light.block(h.amber, center + AX * 0.15 + AY * 0.11, (0.03, 0.022, 0.52))
        if h.low:
            continue
        for j in range(8):
            b.block(
                h.slate,
                center + AX * 0.157 + AZ * (j - 3.5) * 0.066,
                (0.06, 0.156, 0.044),
            )
        for row in (-1, 1):
            # Brass teeth and the dark central bore break up the hot dust lamps.
            z = 1.83 * side
            y = 0.136 + row * 0.34
            b.barrel(h.brass, (y, z), 4.628, 4.702, 0.083, 0.149, n=16)
            b.barrel(h.iron, (y, z), 4.69, 4.722, 0.044, 0.081, n=16)
            b.barrel(h.ink, (y, z), 4.695, 4.711, 0.001, 0.042, n=16)
            for j in range(8):
                t = j * tau / 8
                u = AY * cos(t) + AZ * sin(t)
                r = V((4.7, y, z)) + u * 0.156
                b.block(h.basalt, r, (0.07, 0.059, 0.051), (AX, u, AX.cross(u)))
                h.light.block(
                    h.amber, r + AX * 0.039, (0.019, 0.021, 0.042), (AX, u, AX.cross(u))
                )
        for j in range(7):
            q2 = center + AZ * ((j - 3) * 0.09)
            b.block(h.gold, q2 - AY * 0.158 + AX * 0.127, (0.045, 0.036, 0.04))


def parallax(h):
    """Deployable survey mirror, segmented into individually aligned facets."""
    b = Batch("06  Primary mirror")
    b.barrel(h.brass, (0.07, 0), 4.167, 4.192, 0.395, 0.469, n=24)
    b.barrel(h.ink, (0.07, 0), 4.15, 4.172, 0.111, 0.401, n=24)
    for sign in (-1, 1):
        visor(h, b, (0.25, -0.15, 0.5 * sign), 0.14, 0.16, 0.64, 0.064, h.bone)
    if h.low:
        return
    for row in range(2):
        num = 12 if row == 0 else 24
        inner = 0.152 if row == 0 else 0.264
        outer = inner + 0.104

        # Facets rise toward the rim. Their normals point at a common focus.
        def facet(r, t):
            return V((4.191 + r * r * 0.53, 0.07 + r * cos(t), r * sin(t)))

        for i in range(num):
            a, c = (i + 0.032) * tau / num, (i + 0.968) * tau / num
            color = (0x43948A, 0x87A8A5, 0x99BFAE, 0x337790, 0x6CABAE)[(i + row) % 5]
            h.plate(
                color,
                facet(inner, a),
                facet(outer, a),
                facet(outer, c),
                facet(inner, c),
                0.006,
                b,
            )
    for k in range(3):
        t = k * tau / 3
        u = AY * cos(t) + AZ * sin(t)
        a = V((4.187, 0.07, 0)) + u * 0.422
        c = V((4.88, 0.06, 0)) + u * 0.104
        b.beam(h.silver, a, c, 0.026, 0.016)
        h.light.beam(h.signal, a.lerp(c, 0.07), a.lerp(c, 0.16), 0.029)
    b.barrel(h.iron, (0.06, 0), 4.851, 4.951, 0.088, 0.118, n=12)
    b.barrel(h.brass, (0.06, 0), 4.94, 4.964, 0.068, 0.11, n=12)
    b.barrel(0x1C4D63, (0.06, 0), 4.972, 4.976, 0.003, 0.049, n=12)
    b.barrel(h.iron, (0.06, 0), 4.975, 4.982, 0.06, 0.092, n=12)


def springtide(h):
    b = Batch("06  Storm gallery")
    visor(h, b, (2.85, -0.19, 0), 0.29, 0.47, 0.72, 0.148, h.mark, 11)
    visor(h, b, (0.29, 0.61, 0), 0.095, 0.21, 0.64, 0.078, h.basalt)
    for s in (-1, 1):
        x = 5.004 if s > 0 else 4.294
        visor(
            h,
            b,
            (x, -0.32, s * 0.65),
            0.126,
            0.26,
            0.54,
            0.066,
            h.slate if s > 0 else h.pearl,
            7,
        )
        if h.low:
            continue
        a = V((x, -0.32, 0.65 * s))
        b.beam(
            h.iron, a + AZ * (0.247 * s), a - AX * 0.78 + AZ * (0.426 * s), 0.055, 0.031
        )
        b.beam(
            h.mark,
            a + AY * 0.113,
            a - AX * 0.717 + AY * 0.211 + AZ * 0.051 * s,
            0.034,
            0.114,
        )
        for i in range(4):
            b.block(
                h.silver,
                a + V((-0.33 - 0.107 * i, 0.013, s * (0.337 + 0.023 * i))),
                (0.057, 0.073, 0.043),
            )
        h.light.block(
            h.ruby if s < 0 else h.signal,
            a + V((-0.12, 0.0, s * 0.284)),
            (0.167, 0.014, 0.016),
        )


def cairn(h):
    """Cargo locks, container guide rollers, checker lamps and crossing braces."""
    b = Batch("06  Intermodal cargo doors")
    p = V((4.879, 0.32, 0))
    surround(b, h, p, 0.53, 0.75, 0.72, 0.142, h.bone, h.basalt, 0.785)
    b.block(h.ink, p + AX * 0.008, (0.032, 0.71, 0.94))
    for s in (-1, 1):
        c = p + AZ * 0.213 * s
        b.block(0x5A697B, c + AX * 0.032, (0.042, 0.679, 0.386))
        b.block(h.slate, c + AX * 0.068, (0.048, 0.535, 0.31))
        b.block(h.mark, c + AX * 0.061 + AY * 0.318, (0.038, 0.053, 0.355))
        b.block(h.iron, c + AX * 0.077 + AZ * 0.194 * s, (0.083, 0.646, 0.046))
        b.block(h.iron, c + AX * 0.076 - AZ * 0.17 * s, (0.054, 0.665, 0.043))
        h.light.block(h.amber, p + V((0.096, 0.358, 0.204 * s)), (0.021, 0.027, 0.352))
        b.block(h.basalt, p + AZ * 0.507 * s + AX * 0.102, (0.069, 0.544, 0.109))
        if h.low:
            continue
        for j in range(7):
            b.block(
                h.basalt, c + AX * 0.098 + AY * 0.071 * (j - 3), (0.014, 0.032, 0.276)
            )
        # Each hatch is designed to telescope independently. The braces
        # split at the hinge, leaving a visible centre gasket.
        pivot = c + AX * 0.109 + AZ * 0.138 * s
        for t in (-1, 1):
            b.beam(h.silver, pivot, c + V((0.109, 0.238 * t, -0.128 * s)), 0.023, 0.042)
            b.block(h.iron, c + V((0.105, 0.262 * t, 0)), (0.026, 0.032, 0.322))
            b.block(h.silver, c + V((0.114, 0.262 * t, 0)), (0.029, 0.024, 0.114))
            b.block(
                h.brass, c + V((0.113, 0.167 * t, -0.161 * s)), (0.025, 0.116, 0.018)
            )
            q = p + V((0.123, 0.253 * t, 0.511 * s))
            b.block(h.silver, q, (0.047, 0.129, 0.089))
            b.block(h.iron, q + AX * 0.024, (0.017, 0.111, 0.061))
            h.light.block(h.arctic, q + AX * 0.032, (0.01, 0.051, 0.03))
        for i in range(5):
            a = p + V((0.139, (i - 2) * 0.077, 0.505 * s))
            b.block(h.slate, a, (0.024, 0.061, 0.081))
            b.block(h.ink, a + AX * 0.011, (0.019, 0.018, 0.063))
            h.light.block(
                h.amber if i not in (0, 4) else h.ruby,
                a + AX * 0.017 - AY * 0.016,
                (0.008, 0.011, 0.044),
            )
        for i in range(7):
            a = p + V((0.092, -0.359, s * (0.034 + i * 0.063)))
            b.block(h.ink, a, (0.033, 0.038, 0.07))
            b.beam(
                h.mark,
                a + V((0.018, -0.017, -0.014)),
                a + V((0.018, 0.017, 0.014)),
                0.012,
                0.029,
            )
        # Observation lanterns on the tug's two chamfered shoulders.
        for v in (-1, 1):
            a = V((4.896, 0.32 + v * 0.349, s * 0.529))
            tip = V((5.025, 0.32 + v * 0.359, s * 0.492))
            b.beam(h.iron, a, tip, 0.072, 0.104)
            h.light.block(h.arctic if v > 0 else h.amber, tip, (0.013, 0.027, 0.043))


def reliquary(h):
    """Ivory docking boss with protective ring and a pair of recovery skids."""
    b = Batch("06  Recovery locks")
    p = V((5.001, 0.31, 0))
    surround(b, h, p, 0.13, 0.18, 0.39, 0.071, h.pearl)
    b.barrel(h.basalt, (0.31, 0), 5.0, 5.049, 0.002, 0.097, n=12)
    h.light.barrel(0x35AFED, (0.31, 0), 5.028, 5.058, 0.063, 0.086, n=16)
    b.barrel(h.bone, (0.31, 0), 5.047, 5.066, 0.05, 0.063, n=16)
    for s in (-1, 1):
        visor(h, b, (3.44, -0.67, s * 0.65), 0.077, 0.118, 0.64, 0.036, h.mark, 3)
        a = V((3.42, -0.705, s * 0.655))
        b.beam(
            h.silver,
            a + V((-0.07, 0.03, s * 0.083)),
            a - AY * 0.206 + AX * 0.028,
            0.041,
        )
        b.beam(
            h.pearl, a - AY * 0.2 - AX * 0.33, a - AY * 0.19 + AX * 0.127, 0.032, 0.071
        )
        h.light.block(h.signal, a - AY * 0.19 + AX * 0.126, (0.023, 0.021, 0.038))
    if h.low:
        return
    for i in range(8):
        t = i * tau / 8
        u = AY * cos(t) + AZ * sin(t)
        v = AX.cross(u)
        a = p + u * 0.077 + AX * 0.067
        b.block(h.slate, a, (0.014, 0.036, 0.011), (AX, u, v))
        b.block(h.silver, a + u * 0.014, (0.022, 0.027, 0.02), (AX, u, v))
        h.light.block(
            h.amber, a + u * 0.017 + AX * 0.012, (0.003, 0.011, 0.009), (AX, u, v)
        )
    for s in (-1, 1):
        b.block(h.bone, p + AX * 0.06 + AZ * 0.022 * s, (0.019, 0.045, 0.035))
        b.block(h.iron, p + AX * 0.062 + AZ * 0.113 * s, (0.016, 0.122, 0.016))
        for j in range(5):
            h.light.block(
                h.arctic,
                p + V((0.073, (j - 2) * 0.021, 0.112 * s)),
                (0.006, 0.011, 0.008),
            )
