"""Coupled short-throw emitter arms for auxiliary ships.

Each bearing rolls a rigid fork and an annular focusing head. The local
+X normal at the working stop is the optical axis of each head. No moving
part, including the lens flare, is part of the navigable hull.
"""

from math import cos, pi, radians, sin, tau

from heatwings import _yoke
from shipworks import Batch, batches
from streamform import X, Y, Z, halo


def fork(d, name, seat, radial, length, aperture, angle, delay, colour):
    axle = X.cross(radial)
    metal = d.layer("09Y  " + name)
    light = Batch("10 ~ " + name, lit=True)
    # A shallow bowl aimed into the hull when closed. Rotation carries the
    # whole optical assembly out, so that the lens looks forward in use.
    n = X * cos(angle) - radial * sin(angle)
    v = X * sin(angle) + radial * cos(angle)
    size = aperture
    at = seat + X * length + radial * 0.055
    head = at + n * (size * 0.082)
    data = dict(name=name, pivot=list(seat), axis=list(axle), sweep=angle, delay=delay,
                lens=[*head, size * 0.697])
    d.f.vanes[metal.name] = d.f.vanes[light.name] = data
    low = d.low
    count = 12 if low else 40
    span = size * 1.34
    # Trunnion sleeves. Double rails leave an open channel to the feed.
    for side in (-1, 1):
        hub = seat + axle * (side * span * 0.188)
        halo(metal, d.slate, hub, (X, radial), 0.104, (0.028, span * 0.154),
             n=8 if low else 28, m=4 if low else 7, e=0.51)
        if not low:
            halo(metal, d.lip, hub+axle*(side*span*0.128), (X, radial), 0.117,
                 (0.022, 0.017), n=24, m=6)
        bar = d.form([
            (0.093, 0.016, side*span*0.185, 0.049, 0.051),
            (0.264, 0.032, side*span*0.217, 0.094, 0.065),
            (length*0.418, 0.098, side*span*0.347, 0.108, 0.089),
            (length*0.736, 0.088, side*size*0.85, 0.08, 0.072),
            (length*0.95, 0.068, side*size*0.919, 0.053, 0.064),
        ], d.iron, 0.604, (X,radial,axle), seat, n=18, m=12, out=metal)
        d.leaf(bar,d.base,0.107,0.928,-1.321,1.347,1.164,0.957,14,5,out=metal)
        if low:
            d.leaf(bar,colour,0.144,0.814,2.959,3.321,1.162,None,12,2,out=light)
            continue
        # A recessed light guide runs between overlapping shrouds. Keep
        # both rails opaque and give the guide a stepped service pattern.
        d.leaf(bar,d.deep,0.093,0.882,2.154,4.088,1.053,0.981,21,6,out=metal)
        for edge in (-1,1):
            start = pi + (0.186 if edge>0 else -0.987)
            for j in range(4):
                u = .122 + j*.182
                d.leaf(bar,d.base if j!=2 else d.pale,u,u+.174,start,start+.801,
                       1.162,1.02,5,3,skew=edge*.015,out=metal)
                centre = pi+edge*.235
                d.leaf(bar,d.lip,u,u+.175,centre-.038,centre+.038,1.201,None,
                       6,1,skew=edge*.015,out=metal)
        for j in range(12):
            u = .143+j*.057
            d.leaf(bar,colour if j%4 else 0xD5FFF8,u,u+.046,3.016,3.268,1.114,None,2,2,out=light)
        for a in (-1.56, 1.56):
            d.leaf(bar,d.lip,0.183,0.664,a-0.091,a+0.091,1.239,0.913,12,3,out=metal)
        for k in range(4):
            u = 0.225 + k*0.109
            d.leaf(bar,d.pale if k==0 else d.slate,u,u+0.065,4.655,7.978,1.252,1.094,3,6,skew=0.021*side,out=metal)
        d.leaf(bar,colour,0.185,0.796,-0.097,0.097,1.289,None,15,1,out=light)
        a = seat + X*0.31 + radial*0.029 + axle*(side*0.061)
        b = at - X*(size*0.464) + axle*(side*size*0.68)
        d.wire(lambda t: a.lerp(b,t)+radial*(sin(t*pi)*0.061),d.pale,0.017,axle,12,6,out=metal)
    # The inner disc has a physical aperture. The lit annulus and its
    # recessed feed share the saddle transform in Blender and in Chrome.
    turns = [(d.deep, 0.842,0.148,0.186,0), (d.pale,0.955,0.099,0.125,-0.059)]
    if not low:
        turns += [(d.lip,0.877,0.029,0.037,0.19),(d.slate,0.583,0.128,0.076,-0.016),
                  (d.lip,0.404,0.033,0.069,-0.021),(d.iron,0.303,0.075,0.072,-0.131)]
    for tone, radius, width, height, depth in turns:
        halo(metal,tone,at+n*(depth*size),(v,axle),size*radius,(width*size,height*size),
             n=count,m=4 if low else 8,e=0.59)
    halo(light,colour,head,(v,axle),size*0.697,(0.033*size,0.042*size),n=count,m=4 if low else 7)
    halo(light,colour,at,(v,axle),size*0.327,(0.074*size,0.097*size),n=count,m=5)
    if low:
        return
    # Instrument rim, retainer blocks and segmented tell-tales. The
    # negative spaces separate the pale enamel from the recessed strip.
    for j in range(24):
        a=tau*j/24
        halo(metal,d.slate if j%3 else d.lip,at+n*size*.169,(v,axle),
             size*.982,(size*.064,size*.066),a,.228,3,5,.511)
        if j%3==0:
            halo(light,0xD2FBFF,at+n*size*.236,(v,axle),
                 size*.98,(size*.036,size*.006),a+.053,.111,3,4)
    for j in range(9):
        a=tau*j/9
        halo(metal,d.base if j%3 else d.tint,at-n*(size*0.153),(v,axle),size*0.868,
             (0.204*size,0.098*size),a,0.529,4,6,0.63)
        halo(light,colour,at-n*(size*0.261),(v,axle),size*0.866,
             (0.034*size,0.011*size),a+0.121,0.235,3,4)
        if j%3==0:
            u=v*cos(a)+axle*sin(a)
            metal.beam(d.slate, at+u*(size*0.304)-n*(size*0.114),at+u*(size*0.787)-n*(size*0.139),0.023)
    halo(light,0xCEFFFF,at+n*(size*0.13),(v,axle),size*0.708,(0.014*size,0.018*size),n=36,m=5)


def arrays(d, rows, colour):
    # Counterparts use the same mechanical drawing and stroke on both
    # optical levels. Measure outside all permanent fittings along the
    # entire swept length. Pivot abscissas are well inside the hull tips.
    steel = [v for b in batches for v in b.verts]
    for bank,(azimuth,x,length,aperture,tilt) in enumerate(rows):
        rays = []
        for side in (-1,1):
            a = radians(azimuth)*side
            r = Y*cos(a)+Z*sin(a)
            h = X.cross(r)
            edge=max((q.dot(r) for q in steel if x-0.354<=q.x<=x+length+aperture*1.36 and
                      abs(q.dot(h))<=aperture*1.5+0.141),default=0.861)
            rays.append((r,side,edge))
        radius=max(1.16,max(row[2] for row in rays)+0.394)
        if d.low:
            radius=d.f.journal_seats[bank]
        else:
            d.f.journal_seats.append(radius)
        length=min(length,4.34-radius-aperture)
        assert 1.001<length<2.87 and radius<3.01,(d.f.k,bank,radius,length)
        for r,side,_ in rays:
            seat=X*x+r*radius
            _yoke(d,seat,r,X.cross(r),aperture*1.34)
            fork(d,f"Focus {bank+1:02d} {'P' if side<0 else 'S'}",seat,r,length,aperture,
                 radians(tilt),bank*0.103,colour)
