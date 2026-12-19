"""First-light generation ship. Run with Blender in background. See README.md."""
from pathlib import Path
from random import Random
import sys
import argparse
import math
import bpy
from mathutils import Vector as V, Euler

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from shipworks import AX, AY, AZ, Batch, batches, bvec
from shipyard import gallery, export

rand = Random(1217)
tau, sin, cos = math.tau, math.sin, math.cos
choose = rand.choice
carbon, slate, steel = 0x1b1d22, 0x3c434e, 0x8b9094
ash, pearl, paint, cream = 0x605e5d, 0xc7bca8, 0xbc4f25, 0xe6dccb
frost, rust, bronze, fire = 0x99e9ff, 0x824434, 0xe3a558, 0xff562f
clad = (pearl, steel, ash, pearl, cream, paint, steel)
dark = (slate, carbon, ash, rust, steel, slate, carbon)
def pol(x,r,a):
    return V((x, r*cos(a), r*sin(a)))

def axes(a):
    return AX,pol(0,1,a),pol(0,1,a+tau/4)

def build():
    core = Batch("01  Spinal truss")
    mantle = Batch("02  Heat shield panels", .006)
    hubs = Batch("03  Generator housings")
    cities = Batch("04  Centrifuges")
    pipes = Batch("05  Life support")
    ribs = Batch("06  Breached hull")
    detail = Batch("07  Cargo decks")
    ruin = Batch("08  Debris field")
    lit = Batch("10  Emergency lights",lit=True)
    # Split the ship at the observatory. Keep the occupied districts on
    # the aft fragment in common coordinates with the silent main drives.
    def drum(x0,x1,r,n,broken):
        core.barrel(slate,(0,0),x0,x1,r*.69,r*.74,n=n)
        for j in range(n):
            a,b = (j+.04)*tau/n,(j+.96)*tau/n
            mid=(a+b)/2
            width=r*tau/n
            if rand.random()<broken:
                length=(x1-x0)*rand.uniform(.13,.84)
                end=pol(x0+length,r*rand.uniform(.81,1.5),mid+.06)
                ribs.beam(choose(dark),pol(x0,r,mid),end,.034,.02)
                if rand.random()<.44:
                    lit.block(fire,end,(.025,.04,.035),axes(mid))
                continue
            t=rand.uniform(.96,1.08)
            hubs.barrel(choose(clad),(0,0),x0,x1,r*.78,r*t,a,b,n=3)
            detail.block(choose(dark),pol((x0+x1)/2,r*t,mid),((x1-x0)*.92,.025,width*.38),axes(mid))
            for k in range(5):
                x=x0+(x1-x0)*(k+.5)/5
                detail.block(choose(clad),pol(x,r*t+.014,mid+.013),((x1-x0)*.146,rand.uniform(.02,.075),width*rand.uniform(.24,.73)),axes(mid))
            pipes.beam(choose(dark),pol(x0,r*t,a),pol(x1,r*t,a),.026)
            if j%3==0:
                lit.block(frost if j%4==0 else fire,pol(x0+.037,r*t+.038,mid-.107),(.014,.017,.081),axes(mid))
    drum(-4.15,-3.32,1.01,16,.085)
    drum(-3.24,-2.19,.771,14,.125)
    drum(-2.06,-.63,.55,13,.23)
    for x,r in [(-4.16,.97),(-3.285,.924),(-2.135,.72),(-1.11,.53),(-.605,.51)]:
        hubs.barrel(slate,(0,0),x-.091,x+.086,.12,r*.98,n=30)
        hubs.barrel(steel,(0,0),x-.025,x+.027,r*.97,r*1.035,n=30)
    for i in range(7):
        a=tau*i/7+.13
        y,z=.65*cos(a),.65*sin(a)
        start=-4.95+rand.random()*.2
        for j in range(7):
            x=start+j*.091
            r=.285-.013*j
            hubs.barrel(choose(dark),(y,z),x,x+.11,r*.8,r,n=14)
        hubs.barrel(carbon,(y,z),start+.12,-4.1,.002,.192,n=14)
        hubs.barrel(steel,(y,z),start-.015,start+.052,.256,.316,n=14)
        if i in [1,2,3]:
            lit.barrel(fire,(y,z),start+.095,start+.117,.16,.252,n=14)
        for k in range(6):
            b=k*tau/6
            v=V((0,y,z))
            pipes.beam(choose(clad),v+pol(start,.293,b),v+pol(-4.14,.214,b),.047)
    # The exposed backbone, buckled struts, sliding blast doors and cables.
    for j in range(16):
        a=j*tau/16
        v=pol(-1.08,.393,a)
        tip=pol(rand.uniform(-.58,.45),rand.uniform(.26,.94),a+.162)
        ribs.beam(choose(dark),v,tip,rand.uniform(.024,.074))
        for k in range(rand.randint(2,6)):
            t=rand.uniform(.42,.97)
            off=pol(.025,.042,a+1.35)
            ribs.beam(choose(dark),v+off,v.lerp(tip,t)+off,.012)
        if rand.random()<.44:
            lit.block(fire,tip,(.058,.013,.018))
    # The two great farm rings have different damage patterns and angular offsets.
    for k,(x,r,w) in enumerate([(-2.65,1.51,.422),(-1.33,2.025,.514)]):
        for j in range(24):
            a=j*tau/24+k*.077
            if (k==1 and (j in [2,8,16,17,18,19,20,21,22])) or (k==0 and j in [2,3,4,5,15]):
                if j%2:
                    ribs.beam(rust,pol(x,r-.12,a-.14),pol(x+.175,r+.32,a+.13),.05)
                continue
            h=tau/48
            cities.barrel(choose(clad),(0,0),x-w*.5,x+w*.5,r-.18,r,a-h+.009,a+h-.009,n=4)
            for side in (-1,1):
                y=x+side*(w*.5+.012)
                cities.barrel(steel if j%3 else bronze,(0,0),y-.021,y+.021,r-.207,r-.125,a-h,a+h,n=4)
                cities.barrel(choose(dark),(0,0),y-.025,y+.025,r-.083,r+.024,a-h,a+h,n=4)
                if rand.random()<.57:
                    lit.barrel(fire if k else frost,(0,0),y-.009,y+.009,r-.105,r-.098,a-h+.024,a+h-.024,n=3)
            if j%2==0:
                for side in (-1,1):
                    v=pol(x+side*.15,r-.167,a)
                    origin=pol(x+side*.414,.5,a-.022)
                    core.beam(ash,v,origin,.066,.079)
                    core.beam(steel,v,pol(x-side*.13,.56,a+.032),.04)
                    for i in range(7):
                        f=(i+.5)/7
                        point=origin.lerp(v,f)
                        detail.block(choose(clad),point,(.179,.072,.099),axes(a))
                if j%4==0:
                    lit.beam(bronze,pol(x,.68,a),pol(x,r-.2,a),.014)
            for i in range(14):
                b=a+rand.uniform(-.106,.106)
                height=rand.uniform(.016,.179)
                u=rand.uniform(-.172,.172)
                detail.block(choose(clad),pol(x+u,r+height*.45,b),(rand.uniform(.063,.136),height,.057),axes(b))
                if i%5==0:
                    lit.block(choose((fire,bronze,frost)),pol(x+u,r+height,b),(.077,.009,.011),axes(b))
    # Jagged access deck at the open bulkhead. Several layers of cables
    # and service pipes terminate at different angles around a torn shell.
    def severed(x,sign):
        for i in range(40):
            a=tau*i/40
            start=pol(x,.47,a)
            tip=pol(x+sign*rand.uniform(.06,.475),rand.uniform(.34,.762),a+rand.uniform(-.08,.08))
            d=pol(0,.041,a+tau*.25)
            v=pol(0,.018,a)
            vertices=[start+d,start-d,tip-d*.34,tip+d*.86]
            ribs.shape(vertices+[c-v for c in vertices],[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],choose(dark))
            for _ in range(5):
                radius=rand.uniform(.087,.439)
                q=pol(x-sign*.19,radius,a)
                p=pol(x+sign*rand.uniform(.074,.339),radius*1.07,a)
                bend=p+pol(sign*rand.uniform(.019,.329),rand.uniform(.009,.206),a+rand.uniform(-2.,2.))
                width=rand.uniform(.009,.04)
                ribs.beam(choose(dark),q,p,width)
                ribs.beam(choose((carbon,slate,bronze,rust)),p,bend,width*.81)
                if rand.random()>.79:
                    lit.block(fire,bend,(.025,.016,.026))
    severed(-.611,1)
    # Pin a second set of objects to the drifting bow. Its deck orientation
    # can subsequently be changed as one unit in Blender.
    start=[len(b.verts) for b in batches]
    drum(.79,1.73,.635,16,.412)
    drum(1.77,2.58,.82,14,.185)
    drum(2.68,3.43,.624,14,.096)
    core.barrel(slate,(0,0),.872,4.814,.074,.35,n=18)
    severed(.788,-1)
    for j in range(23):
        a=tau*j/23
        v=pol(1.03,.54,a)
        tip=pol(rand.uniform(.16,.76),rand.uniform(.26,.84),a-.162)
        ribs.beam(choose(dark),v,tip,rand.uniform(.026,.089))
        if j%4==0: lit.beam(fire,v,tip,.02)
    for i in range(10):
        a=tau*i/10
        left=2.09+rand.uniform(-.2,.3)
        for j in range(5):
            x0=left+(4.79-left)*j/5
            x1=left+(4.79-left)*(j+.97)/5
            r0,r1=.976-.52*(j/5)**1.9,.976-.52*((j+1)/5)**1.9
            points=[pol(x,r*u,a+q) for u in [1.,.9] for x,r,q in [(x0,r0,-.28),(x0,r0,.28),(x1,r1,.28),(x1,r1,-.28)]]
            mantle.shape(points,[(0,1,2,3),(4,7,6,5),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],paint if j==1 else choose(clad))
            detail.beam(choose(dark),pol(x0,r0+.008,a+.158),pol(x1,r1+.008,a+.158),.05)
            for k in range(3):
                v0=pol(x0,r0-.004,a-.037*k)
                v1=pol(x1,r1-.004,a-.037*k)
                detail.beam(choose(clad),v0,v1,.081,.035)
            if (i+j)%3==1:lit.beam(frost,pol(x0,r0+.016,a-.224),pol(x1,r1+.016,a-.224),.012)
        pipes.beam(steel,pol(3.42,.709,a),pol(4.87,.43,a),.038)
    for i in range(7):
        x=4.8+i*.045
        hubs.barrel(choose((ash,slate,bronze)),(0,0),x,x+.04,.013,.452-.042*i,n=24)
    for i in range(16):
        a=tau*i/16
        if i%4>0:continue
        base=pol(2.93,.956,a)
        tip=pol(1.61,1.612,a)
        core.beam(steel,base,tip,.217,.123)
        pipes.beam(pearl,base,tip,.139)
        for j in range(9):
            c=base.lerp(tip,(j+.5)/9)
            detail.block(choose(clad),c,(.354,.161,.253),axes(a))
            lit.block(fire,c+pol(.121,.086,a),(.034,.029,.124),axes(a))
    tr=Euler((-.44,.23,-.124)).to_matrix()
    for b,index in zip(batches,start):
        b.verts[index:]=[tr@v+V((.28,.36,.33)) for v in b.verts[index:]]
    for i in range(400):
        p=V((rand.uniform(-.59,.77),rand.gauss(0,.87),rand.gauss(0,.87)))
        r=.012+rand.random()**4*.148
        mat=Euler((rand.random()*tau,rand.random()*tau,rand.random()*tau)).to_matrix()
        ruin.block(choose(dark if i%3 else clad),p,(r,r*.31,r*rand.uniform(.21,1.66)),[mat@v for v in (AX,AY,AZ)])
    # Material contrast at inspection distance. Do not bevel tiny details.
    for i in range(412):
        a=rand.random()*tau
        x,r=choose([(-3.727,1.083),(-2.698,.82),(-1.36,.58)])
        loc=pol(x+rand.uniform(-.374,.374),r+rand.uniform(.006,.074),a)
        d=rand.uniform(.041,.207)
        detail.block(choose(dark),loc,(d,.018,rand.uniform(.012,.046)),axes(a))
        if i%7==0:lit.block(bronze,loc+pol(0,.012,a),(.02,.01,.012),axes(a))
    for b in batches:
        b.create()

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--from-scene",type=Path)
    parser.add_argument("--image",type=Path)
    parser.add_argument("--out",type=Path)
    opts=parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    if opts.from_scene:
        if not opts.out: parser.error("--from-scene requires --out")
        bpy.ops.wm.open_mainfile(filepath=str(opts.from_scene.resolve()),load_ui=False,use_scripts=False)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        scene=bpy.context.scene
        scene.name="Pilgrim • Aegle"
        build()
        gallery(scene,8400)
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"hangar/Pilgrim.blend"),compress=True)
    scene=bpy.context.scene
    path=opts.out or ROOT.parent.parent/"web/media/pilgrim.bin"
    triangles=export(scene,path.resolve(),-1)
    print("Pilgrim",triangles,"triangles",path,flush=True)
    if opts.image:
        scene.render.resolution_percentage=72
        scene.render.filepath=str(opts.image.resolve())
        bpy.ops.render.render(write_still=True)

if __name__=="__main__":
    main()
