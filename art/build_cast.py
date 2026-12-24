"""Generate the editable Palma Beach cast and the offline game's skinned meshes."""

import gzip
import math
import struct
from math import cos, exp, pi, sin, sqrt, tau
from pathlib import Path

import bpy
from mathutils import Vector

ART = Path(__file__).resolve().parent
ASSETS = ART.parent / 'src' / 'assets'
ASSETS.mkdir(parents=True, exist_ok=True)

# Vertical measurements use the same hip-relative rest pose as the game.
BONES = [
    ('Spine', (0, 0, 0), (0, .55, 0), None),
    ('Head', (0, .55, 0), (0, .83, 0), 0),
    ('Eyes', (0, .699, 0), (0, .71, -.08), 1),
    ('Smile', (0, .635, 0), (0, .635, -.09), 1),
]
for side, suffix in [(-1, '.L'), (1, '.R')]:
    n = len(BONES)
    arm, leg = side * .185, side * .095
    BONES.extend([
        ('Upper arm' + suffix, (arm, .476, 0), (arm, .212, 0), 0),
        ('Forearm' + suffix, (arm, .212, 0), (arm, -.031, 0), n),
        ('Thigh' + suffix, (leg, 0, 0), (leg, -.416, 0), 0),
        ('Shin' + suffix, (leg, -.416, 0), (leg, -.822, 0), n + 2),
        ('Foot' + suffix, (leg, -.822, 0), (leg, -.876, -.164), n + 3),
    ])

def blender(p):
    return (p[0], -p[2], p[1])

def rgb(value):
    return ((value >> 16) & 255, (value >> 8) & 255, value & 255)

def tint(value, brightness):
    return sum(min(255, max(0, round(n * brightness))) << shift for n, shift in zip(rgb(value), (16, 8, 0)))

def blend(a, b, t):
    return sum(round(x + (y - x) * t) << k for x, y, k in zip(rgb(a), rgb(b), (16, 8, 0)))

def clamp(x):
    return max(0, min(1, x))

def two(a, b, weight):
    return (a, b, clamp(weight))

def mix_at(points, t):
    """Catmull-Rom interpolation of width, centerline and cross-section."""
    p = min(len(points) - 1.000001, t)
    j = int(p)
    u = p - j
    a, b, c, d = (points[max(0, min(len(points)-1, j+i))] for i in (-1, 0, 1, 2))
    return tuple(B + u * .5 * (C-A + u * (2*A-5*B+4*C-D + u*(3*(B-C)-A+D))) for A,B,C,D in zip(a,b,c,d))

class Sculpt:
    def __init__(self):
        self.points = []
        self.faces = []
        self.colors = []
        self.bones = []

    def vert(self, p, c, bone):
        self.points.append(blender(p))
        self.colors.append(c)
        self.bones.append((bone, bone, 0) if isinstance(bone, int) else bone)
        return len(self.points) - 1

    def bridge(self, loops, cap=True):
        for a,b in zip(loops, loops[1:]):
            for i in range(len(a)):
                j = (i + 1) % len(a)
                self.faces.append([a[i], b[i], b[j], a[j]])
        if cap:
            self.faces.extend([loops[0], loops[-1][::-1]])

    def loft(self, rings, col, bone, n=20, steps=2, transform=None, cap=True):
        loops = []
        for k in range((len(rings)-1)*steps+1):
            y, w, depth, z, *shift = mix_at(rings, k/steps)
            loop = []
            for i in range(n):
                a = tau*i/n
                point = (sin(a)*w + (shift[0] if shift else 0), y, z - cos(a)*depth)
                if transform:
                    point = transform(*point, a)
                c = col(*point, a) if callable(col) else col
                b = bone(*point) if callable(bone) else bone
                loop.append(self.vert(point, c, b))
            loops.append(loop)
        self.bridge(loops, cap)

    def oval(self, center, size, col, bone, n=12, m=7, tilt=0):
        x,y,z = center
        w,h,d = size
        rings = []
        for j in range(m+1):
            a = (j/m-.5)*3.1
            rings.append((h*sin(a), w*cos(a), d*cos(a), 0))
        self.loft(rings, col, bone, n, 1, lambda u,v,q,a:(x+u*cos(tilt)-v*sin(tilt),y+u*sin(tilt)+v*cos(tilt),z+q))

    def tube(self, path, radius, col, bone, n=7, steps=2, flatten=1):
        pts = [Vector(mix_at(path, k/steps)) for k in range((len(path)-1)*steps+1)]
        axis = None
        loops = []
        for i,p in enumerate(pts):
            t = i / (len(pts)-1)
            tangent = (pts[min(len(pts)-1,i+1)]-pts[max(0,i-1)]).normalized()
            if axis is None:
                axis = Vector((1,0,0)) if abs(tangent.x)<.9 else Vector((0,1,0))
            axis = (axis-tangent*tangent.dot(axis)).normalized()
            other = axis.cross(tangent)
            r = radius(t) if callable(radius) else radius
            loop = []
            for j in range(n):
                a = tau*j/n
                c = col(t,a) if callable(col) else col
                weight = bone(p) if callable(bone) else bone
                loop.append(self.vert(p + axis*(r*cos(a)) + other*(r*flatten*sin(a)),c,weight))
            loops.append(loop)
        self.bridge(loops)

    def patch(self, cols, rows, sample):
        for j in range(rows+1):
            for i in range(cols+1):
                k = self.vert(*sample(i/cols*2-1, j/rows))
                if j and i:
                    self.faces.append([k-cols-2, k-1, k, k-cols-1])

    def finish(self, name, x):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.points, [], self.faces)
        data.update()
        if data.validate():
            raise ValueError(f'Invalid mesh: {name}')
        data.polygons.foreach_set('use_smooth', [True] * len(data.polygons))
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        obj.location = (x,0,.914)
        obj.data.materials.append(material)
        cols = data.color_attributes.new(name='Palma',type='BYTE_COLOR',domain='POINT')
        for v,c in zip(cols.data, self.colors):
            v.color_srgb = [x/255 for x in rgb(c)] + [1]
        rig = bpy.data.objects.new(name+' rig', bpy.data.armatures.new(name+' bones'))
        bpy.context.collection.objects.link(rig)
        rig.location = obj.location
        rig.hide_render = True
        bpy.context.view_layer.objects.active = rig
        rig.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        groups, bones = [], []
        for label,head,tail,parent in BONES:
            b = rig.data.edit_bones.new(label)
            b.head, b.tail = blender(head),blender(tail)
            if parent is not None:
                b.parent = bones[parent]
            bones.append(b)
        bpy.ops.object.mode_set(mode='OBJECT')
        rig.select_set(False)
        for label,*_ in BONES:
            groups.append(obj.vertex_groups.new(name=label))
        for i,(a,b,w) in enumerate(self.bones):
            if w<1:
                groups[a].add([i],1-w,'REPLACE')
            if w>0:
                groups[b].add([i],w,'REPLACE')
        obj.modifiers.new('Palma motion','ARMATURE').object=rig
        data.calc_loop_triangles()
        tris = data.loop_triangles
        if len(data.vertices)>65535:
            raise ValueError('Mesh exceeds the compact index format')
        print(f'{name}: {len(data.vertices)} verts, {len(tris)} faces')
        out=bytearray(struct.pack('<II',len(data.vertices),len(tris)*3))
        for v,c,(a,b,w) in zip(data.vertices,self.colors,self.bones):
            p,n=v.co,v.normal
            out.extend(struct.pack('<3h3b6Bx', *(round(a*16384) for a in (p.x,p.z,-p.y)),
                *(round(a*127) for a in (n.x,n.z,-n.y)),*rgb(c),a,b,round(w*255)))
        for tri in tris:
            out.extend(struct.pack('<3H', *tri.vertices))
        return out

GOLD, PEARL, DARK = 0xffc151, 0xfff8e7, 0x251d2c

def profile(rings):
    samples = [mix_at(rings, i/8) for i in range(8*(len(rings)-1)+1)]
    def at(y):
        for (a,*lo),(b,*hi) in zip(samples,samples[1:]):
            if y<=b:
                t = clamp((y-a)/(b-a))
                return [x+t*(v-x) for x,v in zip(lo,hi)]
        return samples[-1][1:]
    return at

SKULL = [(.579,.017,.025,-.048),(.59,.041,.051,-.043),(.612,.061,.073,-.027),
         (.64,.077,.089,-.016),(.68,.089,.105,-.002),(.704,.089,.108,0),
         (.732,.091,.11,0),(.767,.087,.103,.007),(.799,.069,.078,.014),
         (.822,.034,.052,.018),(.827,.004,.01,.02)]
skull_at = profile(SKULL)

def head(s, skin, hair, eyes, man, style):
    jaw = [1,1.05,.95,1,.98,1.025,.96,.975,1.055,1.09,1.21,1.13,1.02,1.17,.97,1.24][style]
    bridge = [1,.77,.85,.94,.81,.96,1.09,.89,.86,1.15,1,1.18,.92,.98,.88,1.22][style]
    stubble = {9:.72,13:.16,15:.2}.get(style,.34)
    def width(y):
        return 1+(.047 if man else 0)+(jaw-1)*clamp((.691-y)/.076)
    def shape(x,y,z,a):
        front = max(0,cos(a))**4
        nose = exp(-(x/.012)**2-((y-.679)/.037)**2)*.016 + exp(-(x/.014)**2-((y-.662)/.011)**2)*.013
        nose += exp(-((abs(x)-.013)/.006)**2-((y-.658)/.006)**2)*.008
        socket = exp(-((abs(x)-.038)/.023)**2-((y-.702)/.017)**2)*.007
        cheeks = exp(-((abs(x)-.053)/.034)**2-((y-.672)/.025)**2)*.008
        return (x*width(y),y,z+front*(socket-nose*bridge-cheeks))
    def tone(x,y,z,a):
        cheek = exp(-((abs(x)-.056)/.023)**2-((y-.67)/.021)**2)*max(0,cos(a))
        c = blend(skin,0xe56b59,cheek*(.15 if man else .36))
        shade = exp(-((abs(x)-.039)/.025)**2-((y-.708)/.012)**2)*max(0,cos(a))
        c = blend(c,0x733434,shade*(.2 if man else .32))
        if man:
            beard = clamp((min(.656,.602+abs(x)*.65)-y+.012)/.025)
            c = blend(c,hair,beard*stubble)
        under = exp(-((y-.653)/.003)**2-((abs(x)-.011)/.005)**2)*max(0,cos(a))
        return tint(c,.83+.17*clamp((y-.582)/.071)-under*.21)
    s.loft(SKULL,tone,1,84,6,shape)
    def surface(x,y):
        w,d,z = skull_at(y)
        u = x/width(y)
        a = math.asin(max(-1,min(1,u/w)))
        return shape(u,y,z-d*cos(a),a)[2]
    s.loft([(.468,.087,.076,.003),(.533,.052,.055,.011),(.592,.049,.052,.013),
            (.64,.057,.059,.018)],lambda x,y,z,a:tint(skin,.875+.11*cos(a)),lambda x,y,z:two(0,1,(y-.522)/.088),22)
    brow = blend(hair,DARK,.64)
    for d in (-1,1):
        s.oval((.089*d,.677,.008),(.014,.033,.02),skin,1)
        s.oval((.099*d,.676,.004),(.005,.018,.012),tint(skin,.82),1,8)
        cx = d*(.0365+.0014*sin(style*1.73))
        cy = .697
        def eye(u,v):
            x = cx+.021*u
            span = max(.001,1-u*u)**.78
            y = cy+.0021*u*d+(v*(.0175 if man else .0205)-.0085)*span
            z = surface(x,y)-.0012-.0048*span*(1-(v-.5)**2*2.8)
            r = sqrt((x-cx+.0006*d)**2+(y-cy-.0011)**2)
            c = tint(PEARL,1-.29*v**3-.12*abs(u)**3)
            if r<.0096:
                c = tint(eyes,1.34-.97*v+.13*sin(18*math.atan2(y-cy,x-cx)))
                c = blend(c,DARK,clamp((r-.0073)/.0014))
                c = blend(c,0x130f1e,clamp((.0058-r)/.0011))
            return (x,y,z),c,2
        s.patch(44,18,eye)
        x,y,z = eye(-.13,.7)[0]
        s.oval((x,y,z-.00065),(.00225,.0021,.00065),0xfffdf9,2,9,4)
        arc=[eye(d*(i/5-1),1)[0] for i in range(11)]
        end = arc[-1]
        arc.append((end[0]+d*.005,end[1]+.004,end[2]+.002))
        s.tube(arc,lambda t:.0003+(.00125 if man else .0019)*sin(t*pi)**.7,tint(DARK,.76),2,6)
        s.tube([eye(d*(i/5-1),0)[0] for i in range(11)],.00057,tint(skin,.64),2,5)
        if not man:
            for i in range(3):
                x,y,z=arc[-(i+2)]
                s.tube([(x,y,z),(x+.004*d,y+.004,z-.002)],lambda t:.00092-.00074*t,DARK,2,4,1)
        arch = .723+.0025*cos(style*1.71)
        eyebrow = [(.015,.718),(.03,arch-.002),(.05,arch),(.066,arch-.007)]
        s.tube([(x*d,y,surface(x*d,y)-.0016) for x,y in eyebrow],
               lambda t:(.0036 if man else .0028)*(.33+sin(.36+t*3.07)),brow,1,7,4)
        if style in (0,3,8):
            for j in range(13):
                x = (.023+j*.0028)*d
                y = .673+.006*sin(j*4.2+d)
                s.oval((x,y,surface(x,y)-.00042),(.0009,.00075,.00036),tint(skin,.77),1,6,3)
    lip=blend(skin,0xb72f49 if style%2==0 else 0xa43541,.35 if man else .72)
    def smile(u,v,layer):
        x=(.029 if man else .0275+.0015*cos(style))*u
        y=.632+.006*u*u
        f=max(.001,1-u*u)**.8
        if layer==0:
            h=-.003+.005*v
            c=0x6c2b30
            bulge=.002
            move=1-v
        elif layer==1:
            h=-.0008+.003*v
            c=tint(PEARL,.98-.3*u*u)
            bulge=.003
            move=0
        elif layer==2:
            h=.001+.006*v*(1-.31*exp(-(u/.16)**2))
            c=tint(lip,.83+.17*v)
            bulge=.004+.0026*sin(v*pi)
            move=0
        else:
            h=-.009+.007*v
            c=blend(lip,0xfca38e,.23+.3*sin(v*pi))
            bulge=.004+.0034*sin(v*pi)
            move=1
        y+=h*f
        return (x,y,surface(x,y)-.001-bulge*f),c,two(1,3,move*f)
    for k in range(4):
        s.patch(32,5,lambda u,v:smile(u,v,k))

def hairdo(s, hair, kind, man, style):
    light = blend(hair,0xffce9f,.28)
    root = tint(hair,.69)
    part = -.022 if style in (0,2,3,7,9) else .012
    def fall(p):
        return two(0,1,(p.y-.45)/.205)
    def lock(path,r,shade,flatten=.65,n=9):
        s.tube(path,lambda t:r*(.82+.24*sin(t*3.9))*(1-.94*t**7),
               lambda t,a:blend(shade,light,.04+.34*(cos(a*4+t*1.3)*.5+.5)**3+t*.26),fall,n,4,flatten)
    def cap(x,y,z,a):
        c=cos(a)
        line=.681+.06*c+.027*max(c,0)**3-.009*cos(5*a+.25)
        height=line+(.827-line)*sin(y*pi/2)
        w,d,z0=skull_at(height)
        thickness=(.012+.006*y)*cos(y*pi/2)
        return (sin(a)*(w+thickness),height+.011*y,z0-c*(d+thickness))
    s.loft([(0,1,1,0),(1,1,1,0)],lambda x,y,z,a:blend(root,hair,.7+.19*sin(23*a+y*17)),1,56,15,cap)
    if style>=OFFICER:
        # Tied back or cut short, so nothing pokes through the police cap.
        if kind=='bun':
            s.oval((0,.647,.137),(.043,.04,.034),lambda x,y,z,a:blend(root,light,.34+.24*sin(a*9+y*140)),1,22,12)
            s.tube([(.034*sin(tau*i/14),.65+.032*cos(tau*i/14),.112) for i in range(15)],.0065,DARK,1,6,1)
        elif kind=='ponytail':
            for j in range(5):
                x=(j-2)*.011
                lock([(x*.5,.69,.112),(x*.9,.688,.153),(x*1.3,.633,.183),(x*1.5,.553,.177),(x*1.3+.004*sin(j*2),.478,.156),(x*.7,.431,.147)],
                     .021,root,.9)
            s.tube([(.02*sin(tau*i/12),.69+.02*cos(tau*i/12),.133) for i in range(13)],.0055,DARK,1,6,1)
        return
    if man:
        for j in range(8):
            z=-.094+.019*j
            rise=.775+.049*sin((j+.46)*.38)
            lock([(-.087,rise-.042,z*.69),(-.057,rise-.006,z),(-.012,rise+.014,z),
                  (.048,rise+.006,z+.004),(.084,rise-.032,z*.74+.012)],.019 if style!=10 else .026,root,.84)
        return
    if kind!='braids':
        for i in range(-7,8):
            x=i*.014
            wave=.012*sin(i*1.7+style)
            path=[(x*.38,.815,.024),(x*.74,.768,.11),(x,.645,.126-.23*abs(x)),
                  (x+wave,.514,.122+.014*cos(i*2.6)),(x*1.26-wave,.409,.144+.018*sin(i)),
                  (x*1.37+wave,.325+.04*cos(i*3),.114)]
            if kind=='bob':
                path=path[:4]+[(x*1.28,.437+.017*cos(i),.084)]
            lock(path,.032,root,.89)
    for d in (-1,1):
        if kind=='braids':
            for j in range(3):
                path=[]
                for i in range(12):
                    a=i*1.28+j*tau/3
                    path.append((d*(.094+.013*cos(a)+i*.006),.686-i*.041,-.007-.14*clamp((i-2)/4)+.014*sin(a)))
                lock(path,.014,root,.9,7)
            s.oval((d*.155,.302,-.141),(.024,.011,.025),GOLD,0,9)
            continue
        for j in range(7):
            z = -.09+j*.029
            side = .094+j*.002
            wave = (.031 if kind=='waves' else .009)*sin(j*.97+style*.6)
            front = (d==1 and j<3 or j<2 and kind=='waves') and style not in (3,7)
            length=.258+.018*j+.027*sin(style*4.71+j)
            end = -.135-.008*j if front else .078+.006*j
            y = .77+.058*sin(j*.468)
            path=[(part,y-.017,z-.004),(.045*d,y,z),(.081*d,y-.032,z*.72),
                  (.095*d,.703,z*.66),((side+wave*.41)*d,.63,z*.63),
                  ((.119+wave*.52)*d,.551,end*.54),((.133-wave*.45)*d,.473,end),
                  ((.142+wave)*d,(.457+length)/2,end-.016),((.146-wave)*d,length,end)]
            if kind=='bob':
                path=path[:5]+[(d*.112,.517,z*.8),(d*.098,.46,z*.81)]
            if kind=='waves':
                path[3:]=[(x+.012*d*sin(j*.78+i*2.4),h,q+.009*cos(j*.4+i*2.4)) for i,(x,h,q) in enumerate(path[3:])]
            lock(path,.017+j*.0012,blend(root,hair,.54+.44*cos(j*2.2)),.9,12)
        if kind in ('waves','long'):
            lock([(part,.764,-.092),(.06*d,.76,-.09),(.084*d,.718,-.067),
                  (.086*d,.648,-.054),(.105*d,.595,-.065),(.095*d,.528,-.071)],.008,hair,.68)
    if kind=='braids':
        s.loft([(.74,.109,.129,.006),(.767,.114,.131,.009),(.835,.104,.122,.01),
                (.854,.09,.095,.01),(.857,.005,.01,.01)],PEARL,1,36)
        s.loft([(.733,.148,.164,-.011),(.738,.149,.165,-.011),(.764,.113,.135,.009)],PEARL,1,38)
        s.oval((0,.747,-.006),(.136,.007,.148),PEARL,1,32)
        s.oval((0,.786,-.117),(.016,.015,.006),0xff7693,1,12)
    if style==7:
        for j in range(6):
            a = tau*j/6
            s.oval((.091+.017*cos(a),.727+.017*sin(a),-.069),(.019,.012,.01),0xf63862,1,11,6,a)
        s.oval((.091,.727,-.078),(.01,.01,.008),GOLD,1)

def accessories(s, kind, men, uniform=False):
    if uniform and not men:
        for d in (-1,1):
            s.oval((.095*d,.648,-.003),(.005,.005,.006),GOLD,1,8)
    elif not men:
        for d in (-1,1):
            s.oval((.095*d,.648,-.003),(.006,.006,.008),PEARL,1,8)
            s.tube([(.096*d+.008*cos(tau*i/16),.628+.019*sin(tau*i/16),-.005+.016*cos(tau*i/16)) for i in range(17)],
                   .0022,GOLD,1,5,1)
        s.tube([(-.069,.514,-.03),(-.062,.483,-.091),(0,.453,-.117),(.062,.483,-.091),(.069,.514,-.03)],
               .00155,GOLD,0,5,4)
        s.oval((0,.448,-.118),(.006,.01,.003),GOLD,0)
    if kind in ('shades','crew'):
        c = DARK if men else 0x972d36
        for d in (-1,1):
            s.oval((.043*d,.701,-.111),(.043,.03,.009),c,1,18,8,.089*d)
            s.oval((.043*d,.701,-.115),(.038,.025,.008),0x372e43,1,18,8,.089*d)
            s.tube([(.033*d,.719,-.121),(.056*d,.72,-.121),(.069*d,.713,-.12)],.0021,0x968d9d,1,5)
            s.tube([(.084*d,.712,-.109),(.09*d,.713,-.056),(.099*d,.714,.009)],.0036,c,1)
        s.tube([(-.008,.71,-.112),(0,.713,-.113),(.008,.71,-.112)],.003,c,1)

def limbs(s, skin, outfit, man, uniform=False):
    for d in (-1,1):
        i = 4 if d<0 else 9
        x = .185*d
        def hand_weight(x,y,z):
            if y>.437:
                return two(i,0,(y-.437)*4)
            return two(i,i+1,(.254-y)/.085)
        arm = [(-.136,.013,.017,0),(-.125,.019,.028,0),(-.078,.023,.038,0),(-.041,.021,.029,0),
               (.008,.024,.026,0),(.122,.034,.041,0),(.173,.036,.04,0),(.217,.033,.034,0),
               (.271,.039,.048,0),(.37,.048,.055,0),(.433,.054,.061,0),(.475,.05,.056,0),
               (.505,.032,.042,0),(.515,.003,.01,0)]
        # Under a shirt the arm ends inside the sleeve.
        s.loft([(min(.459,y) if man else y,w*(1.21 if man else 1),r,z,x) for y,w,r,z in arm if y<=(.475 if man else .433 if uniform else 1)],
               skin,hand_weight,14,2)
        if not man and not uniform:
            s.oval((x*.96,.459,0),(.052,.05,.058),skin,two(0,i,.5),14,10)
        for j in range(4):
            z = (j-1.5)*.015
            s.tube([(x,-.111,z),(x,-.142,z*1.12),(x-.006*d,-.19+.011*abs(j-1),z*1.14)],lambda t:.009-.003*t,skin,i+1,6)
        s.tube([(x,-.069,-.021),(x-.001*d,-.092,-.04),(x-.011*d,-.127,-.051)],.011,skin,i+1,7)
        if not uniform:
            for j in range(2):
                s.oval((x,.009+j*.012,0),(.026,.006,.029),GOLD if j else PEARL,i+1,12,4)
        elif d<0:
            s.oval((x,.012,0),(.031 if man else .027,.009,.034 if man else .03),LEATHER,i+1,14,6)
            s.oval((x-(.03 if man else .026),.012,0),(.005,.014,.014),0x9fb1bd,i+1,12,5)
        x=.095*d
        leg=[(-.855,.034,.04,0),(-.799,.029,.034,.009),(-.735,.034,.04,.009),
             (-.61,.052,.066,.016),(-.546,.056,.065,.012),(-.472,.048,.057,0),
             (-.411,.05,.056,-.004),(-.355,.055,.061,0),(-.268,.072,.082,0),
             (-.16,.086,.1,.005),(-.075,.093,.114,.014),(-.014,.089,.117,.009),(.038,.074,.089,.004)]
        def leg_weight(x,y,z):
            if y>-.064:
                return two(i+2,0,(y+.064)/.1)
            if y<-.786:
                return two(i+3,i+4,(-y-.786)/.064)
            return two(i+2,i+3,(-y-.362)/.094)
        if uniform:
            trousers(s,x,d,leg_weight,i,man)
            continue
        s.loft([(y,w,r,z,x) for y,w,r,z in leg],skin,leg_weight,18,2)
        if man:
            s.loft([(-.241,.09,.099,.006,x),(-.136,.097,.108,.006,x),(-.054,.098,.122,.012,x),
                    (.04,.086,.113,.004,x)],0x22364d,leg_weight,16)
            s.loft([(-.914,.049,.127,-.043,x),(-.893,.051,.131,-.05,x),(-.863,.048,.122,-.041,x),
                    (-.805,.046,.072,-.013,x),(-.789,.036,.048,0,x)],PEARL,i+4,18)
        else:
            s.loft([(-.903,.043,.1,-.051,x),(-.889,.044,.109,-.056,x),
                    (-.865,.039,.092,-.039,x),(-.838,.035,.068,-.012,x),(-.806,.027,.038,.005,x)],skin,i+4,17)
            s.oval((x,-.904,-.057),(.048,.012,.123),0xaf7040,i+4,16)
            s.tube([(x-.042,-.896,-.08),(x,-.857,-.082),(x+.042,-.896,-.08)],.006,GOLD,i+4)

def print_on(s, at, a, y, width, height, color, angle=0, tile=False, layer=.0016):
    def pattern(u,v):
        h = height*(2*v-1)*max(.001,1-abs(u) if tile else 1-u*u)**(.5 if not tile else 1)
        x = width*u
        q = y+x*sin(angle)+h*cos(angle)
        w,d,z = at(q)
        theta = a+(x*cos(angle)-h*sin(angle))/w
        return ((w+layer)*sin(theta),q,z-(d+layer)*cos(theta)),color,0
    s.patch(4 if tile else 6,2,pattern)

def trunk(s, skin, cloth, accent, print_type, man):
    if man:
        s.loft([(-.114,.187,.129,0),(.084,.176,.133,0),(.136,.159,.112,0)],0x23344c,0,28)
        shirt=[(.006,.189,.148,0),(.091,.18,.14,0),(.154,.158,.116,0),
                (.251,.17,.118,0),(.364,.207,.143,0),(.458,.211,.12,0),
                (.5,.173,.091,0),(.525,.073,.066,0)]
        s.loft(shirt,cloth,0,44,3)
        fabric=profile(shirt)
        for d in (-1,1):
            s.loft([(.313,.075,.081,0,d*.185),(.436,.081,.084,0,d*.183),(.49,.064,.064,0,d*.172),
                    (.507,.026,.046,0,d*.158)],cloth,4 if d<0 else 9,16)
            s.tube([(.081*d,.51,-.056),(.072*d,.477,-.101),(.043*d,.443,-.121),(0,.41,-.136)],.006,accent,0)
        for row in range(4):
            for j in range(14):
                a=(j+.52*(row%2))*tau/14
                y=.061+row*.099
                for side in (-1,1):
                    print_on(s,fabric,a+side*.048,y+.004*side,.007,.016,accent,-side*.6)
        return
    s.loft([(-.045,.155,.109,.008),(.019,.178,.121,.009),(.12,.147,.103,0),
            (.188,.126,.093,0),(.257,.129,.099,-.002),(.316,.139,.107,-.006),
            (.397,.157,.129,-.012),(.454,.171,.11,-.006),(.477,.188,.09,.001),
            (.5,.158,.078,.003),(.522,.075,.057,.009)],
           lambda x,y,z,a:tint(skin,.955+.045*cos(a)),0,32,3)
    s.oval((0,.156,-.1),(.004,.007,.002),tint(skin,.74),0,9,4)
    shorts=[(-.113,.042,.074,.003),(-.083,.119,.113,.004),(-.02,.187,.138,.009),
            (.043,.185,.135,.008),(.093,.163,.119,.002),(.103,.159,.114,.002)]
    s.loft(shorts,cloth,0,44,3)
    bottom=profile(shorts)
    s.loft([(.088,.168,.122,.002),(.097,.165,.119,.002),(.104,.16,.117,.002)],accent,0,44)
    top=[(.286,.143,.115,-.009),(.309,.154,.124,-.014),(.377,.17,.145,-.021),
         (.42,.171,.135,-.016),(.449,.167,.124,-.011)]
    def neckline(x,y,z,a):
        return (x,y-.026*max(0,cos(a))**15*clamp((y-.408)*26),z)
    s.loft(top,cloth,0,48,4,neckline)
    bust=profile(top)
    for y,w,D,z in [(.294,.148,.119,-.011),(.444,.168,.127,-.012)]:
        s.tube([neckline(sin(a)*w,y,z-D*cos(a),a) for a in [tau*i/48 for i in range(49)]],.004,accent,0,6,1)
    for d in (-1,1):
        s.tube([(.099*d,.426,-.117),(.115*d,.457,-.093),(.112*d,.495,-.056),
                (.109*d,.515,.009),(.099*d,.461,.089),(.096*d,.365,.096)],.007,cloth,0,8)
        for j in range(2):
            s.tube([(.171*d,.077,-.029),((.214+.019*j)*d,.094,-.014),((.199+.016*j)*d,.044,-.028),
                    ((.18+.012*j)*d,.067,-.028)],.004,accent,0,5)
            s.tube([(.184*d,.074,-.026),(.196*d,.023,-.035),((.197+.009*j)*d,-.062+j*.043,-.062)],.0045,accent,0,6)
    if print_type=='rose':
        for at,y in [(bust,.367),(bottom,.032)]:
            for i in range(7):
                a=.4+tau*i/7
                print_on(s,at,a-.21,y-.016,.012,.021,0x247f60,.6)
                for k in range(6):
                    b=k*tau/6
                    print_on(s,at,a+.1*sin(b),y+.016*cos(b),.014,.02,0xf1414b,-b)
                print_on(s,at,a,y,.014,.014,0xa92342,layer=.003)
    elif print_type in ('tile','palm'):
        tile=print_type=='tile'
        for y in (.344,.397,.055):
            at=bust if y>.2 else bottom
            for k in range(22):
                a=k*tau/22
                print_on(s,at,a,y,.019 if tile else .012,.023,accent if k%2 else PEARL,.0 if tile else .68,tile)
                if tile:
                    print_on(s,at,a,y,.01,.013,cloth,0,True,.003)
                else:
                    print_on(s,at,a+.062,y,.007,.019,0x3cb987,-.8,layer=.003)
        if not tile:
            for d in (-1,1):
                s.tube([(.154*d,.071,-.061),(.092*d,.138,-.083),(0,.217,-.105),(-.111*d,.299,-.089)],.0048,accent,0)

# The uniform of the fictional Sunbreak Police: short sleeves, long trousers, duty belt and peaked cap.
NAVY, TROUSER, LEATHER, STRIPE = 0x2b3f6e, 0x1d2743, 0x17171d, 0x4c7fd6
OFFICER = 12

def trousers(s, x, d, weight, i, man):
    k = 1 if man else .94
    def cloth(px,y,z,a):
        seam = clamp((d*sin(a)-.94)/.05)
        crease = clamp((abs(cos(a))-.95)/.05)
        return blend(tint(TROUSER,1+.16*crease),STRIPE,seam)
    s.loft([(-.862,.054*k,.066*k,.0,x),(-.842,.056*k,.068*k,.0,x),(-.78,.056*k,.066*k,.004,x),(-.62,.062*k,.075*k,.011,x),
            (-.46,.066*k,.077*k,.004,x),(-.36,.071*k,.081*k,.0,x),(-.24,.083*k,.096*k,.003,x),(-.12,.0945,.111,.007,x),
            (-.03,.0965,.121,.011,x),(.045,.086,.112,.004,x)],cloth,weight,28,2)
    s.loft([(-.914,.05*k,.126*k,-.043,x),(-.9,.052*k,.13*k,-.048,x),(-.893,.05*k,.128*k,-.048,x),(-.863,.047*k,.118*k,-.039,x),
            (-.82,.046*k,.078*k,-.014,x),(-.78,.045*k,.056*k,.002,x)],LEATHER,i+4,20)

def block(s, center, size, col, bone, turn=0):
    """A small rounded box, for the gear on the duty belt."""
    x,y,z = center
    w,h,d = size
    def shape(u,v,q,a):
        k = sqrt(u*u+q*q)
        u,q = (math.copysign(abs(t)**.34,t)*k*r for t,r in ((sin(a),w),(-cos(a),d)))
        return (x+u*cos(turn)-q*sin(turn),y+v,z+u*sin(turn)+q*cos(turn))
    s.loft([(-h,.84,.84,0),(-h*.86,1,1,0),(h*.86,1,1,0),(h,.84,.84,0)],col,bone,16,1,shape)

def plate(s, at, a, y, width, height, color, layer=.002, taper=0):
    """A flat strip of cloth or metal that follows the surface below it."""
    def sample(u,v):
        q = y+height*(2*v-1)
        w,d,z = at(q)
        theta = a+width*(1-taper*(1-v))*u/w
        return ((w+layer)*sin(theta),q,z-(d+layer)*cos(theta)),color,0
    s.patch(6,4,sample)

def uniform(s, skin, man):
    k = 1 if man else .93
    dark, darker = tint(NAVY,.82), tint(NAVY,.66)
    s.loft([(-.13,.142,.088,.004),(-.1,.172,.114,.005),(-.03,.189,.138,.004),(.06,.179,.137,.002),(.1,.17,.126,0)],TROUSER,0,28)
    if man:
        shirt = [(.05,.178,.135,0),(.1,.178,.137,0),(.154,.165,.123,0),(.251,.174,.123,0),(.364,.207,.144,0),
                 (.458,.211,.121,0),(.5,.173,.091,0),(.525,.073,.066,0)]
    else:
        shirt = [(.05,.171,.129,.003),(.1,.163,.121,.003),(.158,.149,.109,.001),(.25,.153,.115,-.003),(.33,.166,.131,-.011),
                 (.388,.178,.145,-.015),(.45,.188,.122,-.006),(.497,.161,.087,.001),(.522,.07,.063,.005)]
    s.loft(shirt,lambda x,y,z,a:tint(NAVY,.94+.06*cos(a)),0,48,3)
    fabric = profile(shirt)

    for d in (-1,1):
        i = 4 if d<0 else 9
        sleeve = [(.306,.074,.08,0,d*.186),(.436,.08,.084,0,d*.183),(.49,.064,.064,0,d*.172),(.507,.026,.046,0,d*.158)] if man else \
                 [(.314,.062,.068,0,d*.186),(.436,.071,.076,0,d*.182),(.486,.057,.059,0,d*.171),(.503,.024,.042,0,d*.157)]
        s.loft(sleeve,NAVY,i,20,2)
        y,w,r = sleeve[0][:3]
        s.loft([(y-.006,w+.001,r+.001,0,d*.186),(y-.004,w+.004,r+.004,0,d*.186),(y+.014,w+.005,r+.005,0,d*.186),(y+.017,w,r,0,d*.186)],dark,i,20)
        # Shoulder patch: a setting sun over the sea.
        out = d*(.184+(.0805 if man else .0705))
        s.oval((out,.392,0),(.004,.03,.026),GOLD,i,16,8)
        s.oval((out+.0016*d,.392,0),(.004,.025,.0215),0x2467a8,i,16,8)
        s.oval((out+.0032*d,.397,0),(.004,.0125,.0125),0xff8f3a,i,14,6)
        for j in range(2):
            s.oval((out+.0044*d,.386-j*.0085,0),(.0035,.0022,.017-.004*j),PEARL,i,10,4)
        # Shoulder strap and its button.
        s.tube([(.086*d,.527,.004),(.118*d,.522,.002),(.152*d,.514*(1 if man else .994),0),(.185*d,.499*(1 if man else .992),0)],
               .021*k,dark,0,10,3,.3)
        s.oval((.098*d,.5315,.003),(.0065,.0035,.0065),GOLD,0,10,4)
        # Collar.
        s.tube([(.056*d,.53,.034),(.07*d,.523,-.018),(.058*d,.507,-.077),(.034*d,.476,-.114*(1 if man else .97))],
               lambda t:.0175*(1-.3*t),dark,0,8,3,.38)
        # Chest pockets.
        plate(s,fabric,.44*d,.362,.041*k,.035,tint(NAVY,.88),.0022)
        plate(s,fabric,.44*d,.394,.043*k,.0085,darker,.0038)
        px,py,pz = [f*(b+.005) for f,b in zip((sin(.44*d),0,-cos(.44*d)),(fabric(.39)[0],0,fabric(.39)[1]))]
        s.oval((px,.39,pz+fabric(.39)[2]),(.0045,.0045,.0035),GOLD,0,8,4)
    # An open collar with a dark undershirt, then buttons down the front.
    plate(s,fabric,0,.4865,.024,.0165,DARK,.0035,.8)
    plate(s,fabric,0,.283,.0125,.187,tint(NAVY,.88),.0022)
    for j in range(5):
        y = .16+.068*j
        w,r,z = fabric(y)
        s.oval((0,y,z-r-.0038),(.0045,.0045,.0025),GOLD,0,9,4)
    # Badge on the left, name plate on the right.
    for size,layer,c in ((1,.005,GOLD),(.68,.0085,0xfff0b4),(.36,.011,0x2467a8)):
        print_on(s,fabric,-.44,.4305,.0175*size,.0225*size,c,layer=layer)
    plate(s,fabric,.44,.4265,.028,.0062,0xf1dda0,.0045)
    # Radio microphone and its lead.
    w,r,z = fabric(.462)
    block(s,(-.118*k,.474,z-r*.86-.004),(.018,.024,.014),LEATHER,0,.5)
    lead = []
    for y,a in ((.452,-.62),(.39,-.86),(.29,-1.0),(.18,-1.08),(.1,-1.2)):
        w,r,z = fabric(y)
        lead.append(((w+.006)*sin(a),y,z-(r+.006)*cos(a)))
    s.tube(lead,.0034,LEATHER,0,6,4)

    # Duty belt.
    w,r = (.187,.146) if man else (.18,.139)
    s.loft([(.038,w-.006,r-.006,.002),(.043,w,r,.002),(.086,w-.002,r-.002,.002),(.091,w-.008,r-.008,.002)],LEATHER,0,40)
    waist = lambda y:(w,r,.002)
    plate(s,waist,0,.0645,.025,.018,0xd8dbe0,.004)
    plate(s,waist,0,.0645,.017,.011,0x8e939c,.0062)
    def on_belt(a,y,size,col=LEATHER,out=.012):
        block(s,((w+out)*sin(a),y,.002-(r+out)*cos(a)),size,col,0,a)
    for a in (-.52,-.74):
        on_belt(a,.066,(.014,.031,.013))
        on_belt(a,.09,(.0145,.008,.0145),0x26262e)
    on_belt(2.35,.066,(.026,.027,.015))
    on_belt(-2.3,.064,(.021,.036,.018))
    on_belt(-1.45,.072,(.02,.046,.017),0x202129,.014)
    x,z = -(w+.016)*sin(1.45), .002-(r+.016)*cos(1.45)
    s.tube([(x,.115,z),(x-.003,.21,z+.004)],lambda t:.0045-.002*t,LEATHER,0,6,3)
    # Holster with the grip showing above it.
    block(s,(w+.021,-.012,-.002),(.02,.068,.036),LEATHER,0)
    block(s,(w+.02,.062,.0),(.024,.012,.034),0x24242b,0)
    block(s,(w+.024,.085,.017),(.0125,.03,.0155),0x33343c,0)

def police_cap(s):
    k = lambda a:max(0,cos(a))
    s.loft([(.744,.107,.128,.008),(.75,.1125,.133,.008),(.784,.115,.1355,.008),(.79,.112,.133,.008)],0x0f1524,1,48,2)
    crown = [(.786,.113,.134,.008),(.806,.127,.147,.007),(.832,.148,.166,.006),(.843,.1505,.169,.006),
             (.8505,.145,.163,.006),(.8545,.112,.128,.006),(.857,.06,.068,.006),(.858,.004,.005,.006)]
    s.loft(crown,lambda x,y,z,a:tint(NAVY,.82 if y<.84 else .92),1,48,2,
           lambda x,y,z,a:(x,y+.021*k(a)*clamp((y-.786)/.045)*clamp(sqrt((x/.15)**2+((z-.006)/.169)**2)+.25),z))
    rim = [(sin(tau*i/48)*.1512,.8425+.021*k(tau*i/48),.006-cos(tau*i/48)*.1697) for i in range(49)]
    s.tube(rim,.0032,tint(NAVY,.62),1,6,1)
    # The peak has an upper and a lower side so it is visible from below as well.
    for side in (1,-1):
        def peak(u,v):
            a = u*side*1.13
            reach = .058*cos(u*1.42)**.62*v
            w,r = .1135+reach,.1335+reach
            thick = .0032*side*(1-.5*v)
            return (sin(a)*w,.752+thick-.021*v**1.3-.014*(1-cos(a))*v,.008-cos(a)*r),tint(0x1b1c26,1.35-.5*v if side>0 else .7),1
        s.patch(28,6,peak)
    s.tube([(sin(a)*.1165,.763,.008-cos(a)*.1372) for a in [(i/20*2-1)*1.13 for i in range(21)]],.0034,GOLD,1,6,1)
    for d in (-1,1):
        s.oval((d*sin(1.13)*.118,.763,.008-cos(1.13)*.139),(.0065,.0065,.0065),GOLD,1,10,5)
    for size,c in ((1,GOLD),(.66,0xfff0b4),(.34,0x2467a8)):
        s.oval((0,.822,-.153-.004*(1-size)),(.0165*size,.0205*size,.006),c,1,14,7)

def moustache(s, hair):
    for d in (-1,1):
        s.tube([(.002*d,.6485,-.1235),(.014*d,.649,-.119),(.027*d,.6435,-.107),(.034*d,.636,-.0985)],
               lambda t:.0072*(1-.78*t**1.6),tint(hair,.82),1,8,4,.62)

CAST = [
    ('Maya',0xd5946d,0x512c22,0x6b873e,0x17418e,0xffca43,'long','tile'),
    ('Nia',0xac6442,0x2f2023,0x7a4823,0x133d45,0xf4824f,'waves','palm'),
    ('Sofia',0xf1b88e,0x573021,0x563422,0xff9daa,0xc43e65,'waves','plain'),
    ('Skye',0xf3c49d,0xe3b168,0x317896,0x19589c,0xefd49c,'shades','plain'),
    ('June',0xe5ad83,0x4b2e25,0x6b4833,0xf24e93,0xffeda7,'braids','plain'),
    ('Alba',0xf6c9a1,0xd8a85d,0x6c8c93,0x232031,0xddab61,'long','plain'),
    ('Elena',0xd9986e,0x2a1c22,0x4d7a56,0xdbff5a,0x28d0c3,'waves','plain'),
    ('Rosa',0xe3a583,0x39232a,0x583a2f,0xfffaf4,0xffffff,'long','rose'),
    ('Isla',0xf2bf93,0xb77b40,0x497f7f,0xc895fb,0xf1dfef,'bob','plain'),
    ('Kai',0xc78057,0x412826,0x684735,0x159a9b,0xacfff1,'crew','shirt'),
    ('Theo',0x975537,0x26181b,0x513014,0xe58528,0xffeabe,'short','shirt'),
    ('Finn',0xeab28b,0x734429,0x527983,0x245386,0xbdd8fe,'short','shirt'),
    ('Officer Vega',0xcd9064,0x2c1b18,0x64412a,NAVY,GOLD,'bun','patrol'),
    ('Officer Brooks',0x824e33,0x1e1516,0x47291a,NAVY,GOLD,'crop','patrol, man'),
    ('Officer Reed',0xf0c29f,0xa95c33,0x5c8a6b,NAVY,GOLD,'ponytail','patrol'),
    ('Officer Hale',0xe9b48f,0x7a5232,0x5b86a0,NAVY,GOLD,'shades','patrol, man'),
]

bpy.ops.wm.read_factory_settings(use_empty=True)
material=bpy.data.materials.new('Palma | vertex tint')
if material.node_tree is None:
    material.use_nodes=True
tree=material.node_tree
vc=tree.nodes.new('ShaderNodeVertexColor')
vc.layer_name='Palma'
tree.links.new(vc.outputs['Color'], tree.nodes.get('Principled BSDF').inputs['Base Color'])
with gzip.GzipFile(filename=str(ASSETS/'palma.bin'),mode='wb',mtime=0) as archive:
    archive.write(struct.pack('<4sI',b'PAL1',len(CAST)))
    for index,(name,skin,hair,eye,cloth,trim,kind,pattern) in enumerate(CAST):
        character=Sculpt()
        man=pattern in ('shirt','patrol, man')
        police=index>=OFFICER
        head(character,skin,hair,eye,man,index)
        hairdo(character,hair,kind,man,index)
        accessories(character,kind,man,police)
        limbs(character,skin,cloth,man,police)
        if police:
            uniform(character,skin,man)
            police_cap(character)
            if index==15:
                moustache(character,hair)
        else:
            trunk(character,skin,cloth,trim,pattern,man)
        archive.write(character.finish(name,(index-5.5)*.88))
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ART/'Beach Cast.blend'),compress=True)
