"""Inset pressure doors and launch galleries for the large hull families.

Use the actual last two loft rings. The outer seam is exactly the old lip
and each new vertex lies inside the existing hull envelope. This keeps the
scale and collision registration independent of the optical detail level.
"""

from math import cos, sin, tau
from streamform import V, join


def form_seal(f, skin):
    flight = f.line in ('CV', 'CC', 'SC', 'XC')
    freight = f.line in ('CI', 'IT', 'FT', 'JF', 'HF', 'AR')

    def form(bow, edge, back):
        count = len(edge)
        center = sum(edge, V()) / count
        inset = sum(back, V()) / count
        size = min((point - center).length for point in edge)
        if size < .116:
            return False

        f.section_centers.append(center)
        near = (inset - center).length
        if near < .015:
            return False
        outside = (edge[0] - center).cross(edge[1] - center).dot(center - inset) > 0
        depth = min(.82, size * (.32 if bow else .21) / near)
        # The throat is wide on flight decks and tall on freight holds.
        throat = (.49 if flight else .91 if freight else .74) if bow else .86

        def point(index, r, z, squash=1):
            i = int(index)
            p = edge[i % count].lerp(edge[(i + 1) % count], index - i)
            if squash < 1:
                p.y = center.y + (p.y - center.y) * squash
            return center.lerp(p, r).lerp(inset, z * depth)

        def patch(verts, color, light=False):
            face = tuple(range(len(verts)))
            join(f.glow if light else f.bits, color, verts, [face if outside else face[::-1]])

        def band(a, b, paint, start=0, extent=None, light=False):
            end = start + (extent if extent is not None else count)
            i = start
            while i < end - 1e-5:
                j = min(int(i + 1.00001), end)
                col = paint(int(i)) if callable(paint) else paint
                patch([point(i, *a), point(j, *a), point(j, *b), point(i, *b)], col, light)
                i = j

        def belt(i):
            u = cos((i + .5) * tau / count)
            if u < -.56:
                return f.alloy
            if u > .57:
                return f.trim if bow else skin
            return f.badge if abs(u) < .08 else skin

        def gallery(i):
            altitude = cos((i + .5) * tau / count)
            return f.edge if altitude > .4 else f.alloy if altitude < -.39 else f.metal

        # Interlocking armour, a gasket, a liner and a slanted gallery wall.
        rings = [
            (1., .0, 1, None),
            (.978, .092, 1, f.edge),
            (.936, .128, 1, belt),
            (.921, .167, 1, f.metal),
            (.896, .175, 1, f.dark),
            (.88, .128, 1, f.edge),
            (.783, .137, .96, gallery),
            (.753, .175, .93, f.alloy),
            (.703, .196, .90, f.dark),
            (.65, .103, .92, f.badge if freight else f.edge),
            (.62, .09, .91, belt),
            (.60, .195, .89, f.metal),
            (.57, .257, .88, f.dark),
            (.51, .289, throat, f.alloy),
            (.485, .332, throat, f.trim if bow else f.edge),
            (.473, .412, throat, f.dark),
            (.447, .602, throat, gallery),
            (.434, .724, throat, f.dark),
            (.42, .751, throat, f.edge),
            (.411, .809, throat, f.metal),
            (.397, .896, throat, f.dark),
        ]
        for a, b in zip(rings, rings[1:]):
            band(a[:3], b[:3], b[3])

        # Each shutter segment terminates at the recessed central spindle.
        for i in range(count):
            patch([point(i, *rings[-1][:3]), point(i + 1, *rings[-1][:3]), point(0, 0, .99)],
                  f.metal if i % 3 == 0 else f.dark)
        # Individually cut armoured petals separated by the exposed channel.
        for i in range(0, count, 2):
            color = belt(i)
            band((.884, .091), (.845, .04, .99), f.trim if bow else skin, i + .06, 1.85)
            band((.845, .04, .99), (.801, .05, .971), color, i + .06, 1.85)
            band((.801, .05, .971), (.773, .161, .96), f.metal, i + .06, 1.85)
            # Seat both ends of the petal inside the gasket, including
            # the radial returns visible between consecutive facets.
            for t, reverse in ((i + .06, True), (i + 1.91, False)):
                v = [point(t, *p) for p in ((.884, .16), (.884, .091), (.845, .04, .99),
                     (.801, .05, .971), (.773, .161, .96), (.773, .216, .96))]
                patch(v[::-1] if reverse else v, f.metal)
            band((.884, .168), (.884, .091), f.metal, i + .06, 1.85)
            # Restrict marker lights to two lateral arcs and the lower sill.
            if bow and abs(cos((i + 1) * tau / count)) < .68:
                for step in (.19, .73, 1.27):
                    band((.747, .171, .92), (.709, .17, .91), f.cabin,
                         i + step, .33, True)
        if bow:
            for sign in (1, 3):
                band((.481, .324, throat), (.455, .46, throat), f.ion,
                     count * (sign / 4 - .077), count * .154, True)
            for shift in (-.092, -.053, -.014, .025, .064):
                band((.433, .693, throat), (.394, .776, throat), f.cabin,
                     count * (.5 + shift), count * .028, True)
        return True

    return form


def apron(f, skin, side):
    """SC-74 flight deck numbers. Wrap individual stencils onto both chines."""
    # Mirror the order so the inscription reads 74 when seen from either dock.
    def strip(out, color, x, y, length, height, r, rake=0, rear=None):
        t = .804 + side * .024 * x
        a = side * (1.255 + .331 * y)
        b = a + side * .331 * height
        width = .024 * length
        skin.patch(out, color, t - width / 2, t + width / 2, min(a, b), max(a, b),
                   max(1, round(length * 3)), max(1, round(height * 7)), r,
                   rear, .03 if rear else 0, skew=.024 * rake)

    # Port and starboard lamps sit above an armoured shoulder.
    for v in (0, 1):
        strip(f.bits, f.alloy, -.32 * side, -.28 + v * 1.41, 4.3, .143, 1.115,
              rear=1.05)
        strip(f.bits, f.edge, -.32 * side, -.28 + v * 1.41, 4.28, .038, 1.121)
        for i in range(20):
            hue = f.cabin if (i + v) % 4 else f.ion
            strip(f.glow, hue, -2.26 * side + i * .2 * side,
                  -.193 + v * 1.41, .079 if i % 3 else .14, .021, 1.136)
    # A distinctive slanted seven and open four with two registration bars.
    stencil = [
        (-.59, 0, .69, .181, 0),
        (-.54, .174, .193, .826, -.42),
        (.226, 0, .189, .54, -.283),
        (.557, .043, .201, .952, 0),
        (.455, .537, .91, .165, 0),
        (-1.29 * side, .012, .114, .96, -.41 * side),
        (-1.48 * side, .012, .038, .96, -.41 * side),
    ]
    for k, (x, y, w, h, slant) in enumerate(stencil):
        strip(f.bits, f.trim if k < 5 else f.badge, x, y, w, h, 1.112, slant)
    # Three inset warning bars leading to the forward lock.
    for i in range(3):
        strip(f.bits, f.badge, (1.33 + i * .192) * side, .255, .12, .486,
              1.11, -.154 * side)

