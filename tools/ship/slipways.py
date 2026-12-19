"""Dockable industrial complexes. Working drawings in rigid Z-up casting space.

The workboat approaches, navigation lights, landing throat and beam sockets
are exported together. Avoid attaching a socket to a spinning pressure ring.
"""
from math import pi, sin, cos, tau
from random import Random

from bench_module import layers, parts
from harbor_foundry import harbor_city, axis, iron, alloy, char, solar
from crownworks import bone, aqua, claret, jade, lapis, lamp, glaze, ember, basalt, flare
from spindle import Foundry, Pour, basis, tungsten, ceramic, gilt, day, bridge, window
from streamform import Z, halo, tube, smooth_metal


class Slip(Foundry):
    def __init__(self, key):
        self.key = key
        self.roll = Random(key * 133 + 31)
        self.ports = []
        self.lasers = []
        self.suit, self.trim, self.light = {
            5341: (jade, ceramic, aqua),
            5342: (bone, claret, lamp),
            5343: (glaze, lapis, window),
            5344: (bone, gilt, lamp),
            5345: (claret, solar, ember),
        }[key]

    def approach(self, a, r, z, width, depth, side=0, lift=0):
        self.pier(len(self.ports), a, r, z, width, depth, side, lift)

    def hoops(self, a, size, side):
        # Each horseshoe is an induction winding with insulating collars,
        # earthed outer ribs and a live strip along its inner face.
        out, across = basis(a)
        for i in range(2 if size == 3 else 4):
            at = 1.09 + (1.42 if size == 3 else 0.572) * i
            width = 0.673 + 0.137 * (size - 3) - 0.052 * i
            center = out * at + Z * 0.255
            g = Pour('感应门 %s-%d' % (side, i+1), 0.7 - i * 0.154)
            angle = -0.271 - 0.039 * i
            arc = pi - 2 * angle
            rim = halo(g, tungsten, center, (across, Z), (width, 1.375 * width),
                       (0.061, 0.104), angle, arc, n=50, m=10, e=0.681)
            for j in range(13):
                color = self.trim if j in (0, 6, 12) else self.suit
                rim.patch(g, color, (j + 0.024)/13, (j + 0.971)/13, -1.75, 1.79, 4, 6, 1.23, 0.97, skew=0.008)
                rim.patch(g, day if j % 2 else self.light, (j+0.1)/13, (j+0.91)/13, 2.913, 3.35, 4, 2, 1.08)
            for sign in (-1,1):
                start = center + across * sign * (0.395 + size * 0.023)
                end = center + across * sign * width * 0.834 + Z * (0.757 * width)
                bridge(g, alloy, start, end, 0.167 * sign, 0.055, 0.058, up=out)
                halo(g, self.light, center + out * sign * 0.105, (across, Z),
                     (width, 1.375 * width), (0.008,0.011), angle, arc, n=40, m=5)
            g.commit()

    def yard(self, a, size):
        for side in range(2):
            direction = a + side * pi
            self.approach(direction, 2.79 + size * 0.104, 0.208, 0.89 + 0.1 * size, 1.92)
            if size >= 3:
                self.hoops(direction, size, side)
            # The underside is a continuous freight rail. It remains clear
            # of the lift cage and the hydraulic cross members above it.
            g = Pour('龙骨栈轨 %d' % (side + 1), -0.31)
            out, across = basis(direction)
            for sign in (-1, 1):
                f = across * sign * 0.284
                p = f + out * 0.624 - Z * 0.143
                q = f + out * (2.61 + 0.116 * size) - Z * 0.102
                path = bridge(g, tungsten, p, q, -0.24, 0.072, 0.133)
                for j in range(9):
                    path.patch(g,self.trim if j%4==2 else ceramic, (j+0.02)/9, (j+0.939)/9,
                               3.41, 6.478, 4, 5, 1.134, skew=0.014)
                    path.patch(g,self.light, (j+0.02)/9,(j+0.87)/9, 2.74,2.819,4,2,1.094)
            g.commit()
        for i in range(2):
            direction = a + (i+0.5) * pi
            if size == 2:
                self.approach(direction, 1.945, -0.103, 0.748, 1.62)
                self.fan('薄膜热翼 %d' % (i+1), direction, 1.66, 0.36, -0.225, 0.229, 1 if i else -1, 5)
            elif size == 3:
                self.approach(direction, 2.095, -0.09, 0.77, 1.61)
                self.arcology('换班舱 %d' % (i+1), direction, 1.64, 1.57, 0.07, 0.218, 0.184, n=12)
            else:
                for side in (-1,1):
                    offset = side * 0.493
                    self.approach(direction+offset, 2.414, -0.078, 0.892, 1.873)
                self.needle(direction, 1.516, 0, 0.159, 1.781, 0.242, '调度塔 %d' % (i+1))
                self.arcology('环港车站 %d' % (i+1), direction, 1.989, 1.52, 0.206, 0.289, 0.17, n=13)
        if size == 3:
            self.approach(a+pi/2, 1.792, -0.734, 0.694, 1.58, lift=-0.35)

    def cooling(self, a, size):
        # Horizontal docking breakwaters sit between tower groups. The
        # upper and lower temperature collectors have different flow paths.
        n = 3 if size == 2 else 5
        for j in range(n):
            direction = a + tau * j/n
            self.approach(direction, 1.936 + 0.103 * size, 0.052, 0.795, 1.254)
            theta = direction + pi/n
            out, across = basis(theta)
            p = out * 1.229
            q = out * (1.924 + 0.184 * size)
            g = Pour('热管辐射器 %02d' % (j+1), 0.51)
            for side in (-1,1):
                start = p + across * side * 0.243 + Z * 0.073
                end = q + across * side * 0.127 + Z * (0.89 if size == 2 else 1.111)
                spine = bridge(g, tungsten, start, end, -0.221, 0.074, 0.069, lateral=side * 0.079)
                for i in range(8):
                    spine.patch(g, self.suit if i%3 else self.trim, (i+.012)/8,(i+.957)/8,
                                -1.315,2.41,4,7,1.211,0.987,skew=0.049)
                tube(g, self.light, lambda t: start.lerp(end,t)-Z*(0.171*sin(pi*t)),0.012,18)
            for i in range(11):
                u = 0.085+i*.086
                point = p.lerp(q,u) + Z * (0.073 + (0.817 if size == 2 else 1.038)*u - 0.192*sin(pi*u))
                spread = 0.24-0.109*u+0.065*sin(pi*u)
                bridge(g, alloy if i%3 else basalt, point-across*spread,point+across*spread,
                       -0.07,0.034,0.045,up=Z,n=5)
            g.commit()
            if size==3:
                self.furnace(theta, 1.569, -0.151, 1.663, 0.311, '熔芯塔 %d' % (j+1), self.trim)
        if size==3:
            self.flywheel(1.57, -1.23, '集热总管', 0.013, 14)


def complex_casting(k,b,r,stats,paint,vein,glow):
    design = Slip(k)
    size = stats['size']
    angle = k * 0.05 % 1
    first = len(parts)
    harbor_city(k,b,r,stats,design.suit,vein,glow)
    for shell in parts[first:]:
        # Smooth the barrel and all shallow shoulders. Preserve the square
        # edges of the rails, access slots and edges of truss members.
        smooth_metal(shell.data, 0.84)
    if b=='works':
        design.yard(angle,size)
    else:
        design.cooling(angle,size)
    layers[0]['ports'] = design.ports
    layers[0]['emitters'] = design.lasers
    return (6.34, -6.93, 3.652 if b=='works' else 3.312)

