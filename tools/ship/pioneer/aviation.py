"""Flight galleries for the four carrier lines, in the same frame as deckVector.

Apertures and runway centre lines are exported with the rigid ship. A bay
is numbered in the order the server assigns its tube. Each runway has a
real recessed space, touchdown lamps, a nose chevron and an arresting bed.
"""

from math import asin, copysign

from arsenal import Detail
from shipworks import Batch, bvec
from streamform import V, X, Y, Z, aperture

# +X nose, +Y dorsal, +Z starboard. Validated independently at both LODs.
routes = ((0.62, 0.12, 1), (0.62, 0.12, -1), (-0.48, -0.08, 1), (-0.48, -0.08, -1), (1, 0.3, 0))


class Airfield(Detail):
    def bell(self, x, y, z, r, depth=2.58, petals=11):
        # Expose each complete drive in Blender as a vertex group. Keep
        # fixed suspension steel separate for the bearing survey.
        start = len(self.motor.verts)
        super().bell(x, y, z, r, depth, petals)
        self.f.bearers.append(range(start, len(self.motor.verts)))

    def gallery(self, tube, tip, size=1.0, reach=1.35, crown=None, lip=None):
        """Raked, open launch deck. Sidewalls continue aft into their sponson.
        The thrust baffles tuck below the sill to leave the corridor empty.
        """
        p = V(tip)
        a = V(routes[tube - 1]).normalized()
        b = Y.cross(a).normalized()
        u = a.cross(b)
        assert tube not in self.f.lanes
        self.f.lanes[tube] = (p, a.copy(), size)
        a *= size
        b *= size
        u *= size
        pale = crown or self.pale
        marker = lip or self.lip
        floor = self.bays

        def at(x, y, z=0):
            return p + x * a + y * u + z * b

        # Forward pressure seal at x=-.44, two rows of index lighting inside.
        aperture(
            floor,
            self.light,
            p,
            b * 0.445,
            u * 0.241,
            0.518 * size,
            (self.iron, self.slate, pale, marker, self.deep, self.ice, self.warm),
            8 if self.low else 32,
            0.465,
        )
        if not self.low:
            for j in range(9):
                t = 0.034 * j
                self.light.beam(
                    self.ice if j % 3 else self.warm,
                    at(-0.398 + t, -0.113 - 0.125 * t, -0.186),
                    at(-0.398 + t, -0.113 - 0.125 * t, 0.186),
                    0.0052 * size,
                )

        # The two smooth armour brows meet the hull behind the launch
        # mechanism, supporting the gantry along the full length of the bay.
        for hand in (-1, 1):
            skin = self.form(
                [
                    (-reach, -0.035, 0.211, 0.217, 0.186),
                    (-reach * 0.73, -0.007, 0.316, 0.341, 0.269),
                    (-0.55, -0.002, 0.474, 0.298, 0.203),
                    (-0.193, -0.028, 0.492, 0.258, 0.131),
                    (0.053, -0.076, 0.485, 0.162, 0.083),
                    (0.366, -0.188, 0.474, 0.089, 0.057),
                    (0.48, -0.207, 0.469, 0.024, 0.029),
                ],
                self.iron,
                0.68,
                (a, u, b * hand),
                p,
                n=19,
                m=16,
                out=floor,
            )
            self.leaf(skin, pale, 0.092, 0.68, -0.352, 1.064, r=1.1, n=11, skew=-0.065, taper=0.41, out=floor)
            self.leaf(skin, self.base, 0.167, 0.892, 1.19, 1.979, n=13, curl=-0.053, out=floor)
            if self.low:
                continue
            self.leaf(skin, marker, 0.623, 0.934, 0.153, 1.132, n=8, curl=0.05, r=1.119, out=floor)
            self.panes(skin, 2.191, 0.19, 0.314, 0.774, 13, 1.057)
            self.run(skin, self.tint, 0.384, 0.511, 0.617, 0.17, 1.134, 5)
            self.louvres(skin, 0.413, 0.703, 2.493, 3.08, 7)
            self.seams(skin, 0.213, 0.664, 1.234, 1.875, 6, 3, 1.1, shade=(self.slate, self.base, self.slate))
            self.run(skin, self.ice, 0.649, 0.871, 1.107, 0.041, 1.147, 9, True)
            self.run(skin, self.lip, 0.149, 0.857, 1.594, 0.046, 1.135, 13)
            self.panes(skin, 0.797, 0.102, 0.232, 0.581, 18, 1.159)
            self.panes(skin, 1.931, 0.041, 0.401, 0.791, 13, 1.137)

        # Sill projected slightly past the bow. Markings are individual metal
        # faces and embedded lights. No component is transparent or a decal.
        bed = self.form(
            [
                (-reach, -0.234, 0, 0.191, 0.427),
                (-0.661, -0.246, 0, 0.141, 0.52),
                (-0.211, -0.244, 0, 0.081, 0.554),
                (0.176, -0.235, 0, 0.06, 0.482),
                (0.449, -0.243, 0, 0.047, 0.451),
                (0.544, -0.249, 0, 0.011, 0.361),
            ],
            self.slate,
            0.4,
            (a, u, b),
            p,
            n=18,
            m=16,
            out=floor,
        )
        self.leaf(bed, self.iron, 0.48, 0.96, -0.87, 0.87, n=13, m=6, r=1.084, out=floor)
        if self.low:
            return
        self.leaf(bed, self.base, 0.216, 0.936, 2.217, 4.065, n=11, m=6, r=1.06, out=floor)

        # Keep markings on the machined sill. Use the skin's cross
        # section and actual local half-width, even for a short runway.
        def deck(x, z):
            t = (x + reach) / (reach + 0.544)
            w = bed.frame(t)[2].length / size
            r = 1.103
            ang = asin(copysign((abs(z) / (w * r)) ** (1 / bed.e), z))
            return bed.point(t, ang, r)

        for side in [-1, 1]:
            for j in range(7):
                x = 0.063 * j - 0.007
                floor.beam(pale, deck(x, side * 0.316), deck(x + 0.051, side * 0.313), 0.009 * size)
                self.light.beam(self.ice, deck(x, side * 0.241), deck(x + 0.029, side * 0.241), 0.005 * size)
                self.light.beam(
                    self.warm if j % 3 == 0 else self.ice,
                    deck(x, side * 0.383),
                    deck(x + 0.037, side * 0.383),
                    0.01 * size,
                )
            for j in range(4):
                x = 0.103 * j
                floor.beam(marker, deck(x + 0.016, side * 0.059), deck(x + 0.063, side * 0.009), 0.009 * size)
            self.run(bed, self.deep, 0.748, 0.922, side * 0.116, 0.017, 1.121, 9)
            self.run(bed, self.deep, 0.748, 0.921, side * 0.259, 0.015, 1.121, 9)
            self.run(bed, self.lip, 0.68, 0.927, side * 0.365, 0.033, 1.121, 11)
        self.louvres(bed, 0.438, 0.816, 2.819, 3.456, 15, self.slate, 1.157, 1.089)
        self.panes(bed, -2.586, 0.138, 0.456, 0.891, 18, 1.129)
        self.panes(bed, 2.586, 0.138, 0.456, 0.891, 18, 1.129)

        # An engraved station numeral on the approach cap, read from
        # directly in front of the port. Local right is +b for all five.
        cap = self.form(
            [
                (-reach, 0.18, 0, 0.138, 0.408),
                (-0.619, 0.244, 0, 0.149, 0.479),
                (-0.393, 0.246, 0, 0.131, 0.427),
                (-0.174, 0.264, 0, 0.098, 0.301),
                (-0.093, 0.26, 0, 0.064, 0.207),
            ],
            self.iron,
            0.476,
            (a, u, b),
            p,
            n=12,
            m=16,
            out=floor,
        )
        self.leaf(cap, self.base, 0.127, 0.834, -1.162, 1.162, m=7, n=9, taper=0.16, r=1.121, out=floor)
        self.run(cap, self.tint, 0.383, 0.837, 0, 0.132, 1.151, 11)
        self.seams(cap, 0.319, 0.728, 0.374, 1.081, 6, 3, 1.151, 0.018, shade=(self.base, self.slate, self.lip))
        self.panes(cap, 0.278, 0.083, 0.241, 0.826, 21, 1.178)
        self.race(cap, -0.376, 0.119, 0.216, 0.744, 7, 1.133)
        self.louvres(cap, 0.359, 0.637, -1.47, -0.595, 7, marker, r=1.18, base=1.126)
        seg = (
            (-0.5, 1, 0.5, 1),
            (0.5, 1, 0.5, 0),
            (0.5, 0, 0.5, -1),
            (0.5, -1, -0.5, -1),
            (-0.5, 0, -0.5, -1),
            (-0.5, 1, -0.5, 0),
            (-0.5, 0, 0.5, 0),
        )

        # A projecting, faceted headboard keeps both digits forward of
        # the bright outside rim. Local +b reads as right from the approach.
        def plate(x, y, z, width, height, chamfer, depth, colour):
            w, h = width * 0.5, height * 0.5
            c = chamfer
            rim = [
                (-w + c, -h),
                (w - c, -h),
                (w, -h + c),
                (w, h - c),
                (w - c, h),
                (-w + c, h),
                (-w, h - c),
                (-w, -h + c),
            ]
            points = [at(x + k, y + j * r, z + i * r) for k, r in ((-depth, 1.0), (0, 0.956)) for i, j in rim]
            faces = [tuple(range(7, -1, -1)), tuple(range(8, 16))]
            faces.extend((i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i) for i in range(8))
            floor.shape(points, faces, colour)

        lamp = self.light

        def strip(x, y, z, width, height, colour, slope=0):
            # Flush, correctly ordered emitting faces. Thin paint strokes
            # don't need four extrusion walls on a shallow cover.
            lamp.shape(
                [
                    at(x, y + j * height, z + i * width + j * slope)
                    for i, j in ((-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5))
                ],
                [(0, 1, 2, 3)],
                colour,
            )

        plate(0.037, 0.26, 0, 0.453, 0.118, 0.039, 0.153, self.iron)
        plate(0.046, 0.26, 0, 0.401, 0.108, 0.028, 0.018, marker)
        plate(0.048, 0.26, 0, 0.379, 0.098, 0.021, 0.007, 0x17202D)
        for digit, offset in ((0, -0.027), (tube, 0.027)):
            for i in ("012345", "12", "01643", "01623", "5612", "05623")[digit]:
                l, k, r, j = seg[int(i)]
                strip(
                    0.049,
                    0.26 + 0.016 * (k + j),
                    offset + 0.016 * (l + r),
                    0.028 if k == j else 0.006,
                    0.006 if k == j else 0.028,
                    0xCAFAFF,
                )
        for h in (-1, 1):
            plate(0.051, 0.26, h * 0.119, 0.111, 0.062, 0.014, 0.008, self.deep)
            for j in range(4):
                strip(0.052, 0.26, h * (0.086 + 0.022 * j), 0.011, 0.04, self.warm if j == 0 else self.ice, 0.014 * h)
            # Two inset rows of traffic-control windows overlook the sill.
            plate(-0.027, 0.023, h * 0.371, 0.063, 0.184, 0.009, 0.126, self.iron)
            for j in range(8):
                strip(-0.025, 0.088 - 0.019 * j, h * 0.371, 0.033, 0.004, self.warm if j in (1, 6) else self.ice)

        # Twin pressure doors. Their front relief stays behind the start
        # of the launch corridor at -.307. The keel rests on the crossbar.
        plate(-0.441, 0.004, 0, 0.555, 0.311, 0.039, 0.141, 0x080E18)
        # Interior approach beacons behind the moving leaves.
        for h in (-1, 1):
            for j in range(3):
                z = h * (0.196 - 0.018 * j)
                x = -0.436 + 0.004 * j
                strip(x, 0, z, 0.002, 0.186 - 0.024 * j, self.ice if not j else 0x29526C)
                strip(x, 0.093 - 0.012 * j, h * abs(z) * 0.56, abs(z) * 0.89, 0.002, 0x355F76)
                strip(x, -0.093 + 0.012 * j, h * abs(z) * 0.56, abs(z) * 0.89, 0.003, self.ice)
        for h in (-1, 1):
            # Export the steel and luminous insets of each moving leaf as
            # contiguous draw ranges. A positive travel opens the right.
            label = f"Lock {tube:02d} " + ("L" if h < 0 else "R")
            floor = self.layer("09Q " + label)
            lamp = Batch("10 } " + label, lit=True)
            slide = {"tube": tube, "travel": list(b * (h * 0.24))}
            self.f.shutters[floor.name] = self.f.shutters[lamp.name] = slide
            plate(-0.409, 0.004, h * 0.135, 0.263, 0.279, 0.025, 0.022, self.slate)
            plate(-0.402, 0.004, h * 0.133, 0.244, 0.261, 0.02, 0.015, self.iron)
            for j in range(6):
                y = -0.101 + j * 0.042
                plate(-0.398, y, h * 0.135, 0.204, 0.037, 0.008, 0.008, self.slate if j % 2 else self.base)
                for k in (-1, 1):
                    strip(-0.397, y, h * (0.135 + k * 0.083), 0.009, 0.003, self.ice)
            plate(-0.381, 0.003, h * 0.022, 0.031, 0.267, 0.007, 0.039, self.deep)
            strip(-0.38, 0.005, h * 0.021, 0.003, 0.223, self.ice)
            plate(-0.387, 0.004, h * 0.225, 0.043, 0.258, 0.007, 0.024, self.iron)
            for j in range(10):
                strip(-0.386, -0.099 + 0.023 * j, h * 0.225, 0.021, 0.006, self.warm, 0.007 * h)
            for y in (-0.073, 0.075):
                plate(-0.367, y, h * 0.056, 0.109, 0.028, 0.008, 0.041, self.iron)
                strip(-0.366, y, h * 0.041, 0.031, 0.006, self.warm)

        floor, lamp = self.bays, self.light
        # Outboard restraints, rail dividers and centreline dash lights.
        # Even the clearance box for a full support wing passes inside.
        for hand in (-1, 1):
            for j in range(6):
                x = 0.033 + 0.066 * j
                for z in (0.142, 0.206):
                    self.runway_mark(deck, size, x, hand * z, 0.047, self.deep)
                self.runway_mark(deck, size, x + 0.005, hand * 0.156, 0.023, self.lip)
                self.runway_mark(deck, size, x + 0.007, hand * 0.174, 0.016, self.base)
            for j in range(9):
                x = 0.036 + 0.044 * j
                self.light.beam(self.ice, deck(x, hand * 0.108), deck(x + 0.013, hand * 0.108), 0.0028 * size)
        # Split end fascia, with two industrial marker lights and a
        # seam between the arrestor bed and the service gantry below.
        for h in (-1, 1):
            plate(0.523, -0.249, 0.216 * h, 0.319, 0.046, 0.016, 0.086, self.iron)
            strip(0.524, -0.248, 0.117 * h, 0.087, 0.005, self.warm)
            for j in range(7):
                strip(0.524, -0.248, (0.199 + j * 0.021) * h, 0.005, 0.012, self.ice, 0.004 * h)

    def runway_mark(self, deck, size, x, z, length, colour):
        self.bays.beam(colour, deck(x, z), deck(x + length, z), 0.006 * size)

    def arm(self, knots, hand, paint=None, rim=None, ribs=7, e=0.655):
        """Arched hangar strut, in half-ship coordinates."""
        s = self.form(knots, self.iron, e, axes=(Z * hand, Y, X), n=22, m=20, out=self.ribs)
        self.leaf(s, paint or self.base, 0.047, 0.927, -0.833, 0.841, n=15, m=6, skew=0.083)
        self.leaf(s, rim or self.slate, 0.176, 0.927, 2.016, 4.242, n=11, m=7, taper=0.284, arch=-0.065)
        self.panes(s, 1.287, 0.215, 0.296, 0.812, 19)
        self.louvres(s, 0.238, 0.89, -1.947, -1.026, ribs, mat=rim, r=1.107)
        if not self.low:
            self.leaf(s, rim or self.lip, 0.669, 0.729, -0.92, 0.846, n=2, m=8, skew=0.086, r=1.106, base=1.031)
            self.seams(s, 0.133, 0.586, -0.637, 0.481, 4, 3, 1.089, shade=(paint or self.base, self.slate))
            self.run(s, self.tint, 0.199, 0.584, 0.567, 0.072, 1.126, 14)
        return s


def finish_shutters(scene, parts, factor, save):
    """Preserve independent tracks in the editable scene, at 24 fps."""
    result = []
    for name, spec in parts.items():
        if spec not in result:
            assert "light" in spec and "steel" in spec
            spec["travel"] = [round(factor * t, 7) for t in spec["travel"]]
            result.append(spec)
        if save:
            mesh = scene.objects[name]
            mesh["tube"] = spec["tube"]
            move = bvec(spec["travel"])
            for frame, state in ((1, 0), (27, 1), (72, 1), (98, 0)):
                mesh.location = move * state
                mesh.keyframe_insert(data_path="location", frame=frame)
    if save:
        scene.render.fps = 24
        scene.frame_start = 1
        scene.frame_end = max(scene.frame_end, 98)
        scene.frame_set(1)
    return result
