"""Run with Blender -b -P build_props.py to rebuild the moor's environmental art."""
from math import cos, sin, pi, radians
from pathlib import Path
import random
import bpy
from mathutils import Quaternion, Vector

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "dist" / "assets"
ASSETS.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
TAU = pi * 2
R = random.Random(82373)

WOOD = (111,83,57)
BARK = (81,72,58)
DEADWOOD = (129,116,91)
IRON = (66,66,60)
BRONZE = (125,108,66)
PATINA = (76,103,86)
STONE = (111,111,98)
MOSS = (95,103,63)
EARTH = (88,78,56)

def tint(color, brightness=1, noise=0):
    brightness *= 1 + R.uniform(-noise, noise)
    return tuple(max(0, min(255, round(channel*brightness))) for channel in color)

def addv(pos, offset):
    return tuple(Vector(pos) + Vector(offset))

mat = bpy.data.materials.new("Weathered moor / vertex-painted clay, stone and brass")
mat.use_nodes = True
bsdf = next(node for node in mat.node_tree.nodes if node.type == 'BSDF_PRINCIPLED')
bsdf.inputs['Roughness'].default_value = 0.94
paint = mat.node_tree.nodes.new('ShaderNodeVertexColor')
paint.layer_name = "Patina"
mat.node_tree.links.new(paint.outputs['Color'], bsdf.inputs['Base Color'])
mat.use_backface_culling = False

class Piece:
    def __init__(self, name):
        self.name, self.v, self.f, self.c = name, [], [], []
    def vert(self, pt):
        self.v.append(tuple(pt))
        return len(self.v)-1
    def face(self, ids, color):
        self.f.append(tuple(ids))
        self.c.append(color)
    def patch(self, pts, color):
        self.face([self.vert(p) for p in pts], color)
    def rings(self, rings, color, closed=True, caps=True, noise=.065):
        ids = [[self.vert(p) for p in ring] for ring in rings]
        n = len(ids[0])
        for k in range(len(ids)-1):
            for j in range(n if closed else n-1):
                jj = (j+1)%n
                self.face((ids[k][j], ids[k][jj], ids[k+1][jj], ids[k+1][j]), tint(color,1,noise))
        if closed and caps:
            self.face(reversed(ids[0]), tint(color,.88))
            self.face(ids[-1], tint(color,1.07))
    def tube(self, stations, color, sides=8, phase=0, noise=.08):
        # Transport one transverse axis along each bent branch.
        rings=[]
        for i, (pt, radius) in enumerate(stations):
            a = Vector(stations[max(0,i-1)][0])
            b = Vector(stations[min(len(stations)-1,i+1)][0])
            axis=(b-a).normalized()
            ref=Vector((0,1,0)) if abs(axis.y)<.85 else Vector((1,0,0))
            u=ref.cross(axis).normalized()
            v=axis.cross(u)
            rings.append([Vector(pt)+radius*(cos(phase+TAU*j/sides)*u+sin(phase+TAU*j/sides)*v) for j in range(sides)])
        self.rings(rings,color,noise=noise)
    def rod(self, a,b,r, color, sides=8,r2=None):
        self.tube([(a,r),(b,r if r2 is None else r2)],color,sides)
    def xyprofile(self, a,b, dims, color, twist=0):
        # Hewn timber with chamfered corners and long continuous grain planes.
        a,b=Vector(a),Vector(b); d=(b-a).normalized()
        ref=Vector((0,0,1)) if abs(d.z)<.85 else Vector((0,1,0))
        u=ref.cross(d).normalized()
        u=Quaternion(d,twist)@u
        v=d.cross(u)
        x,y = dims[0]/2,dims[1]/2
        g=min(x,y)*.23
        profile=[(x-g,y),(-x+g,y),(-x,y-g),(-x,-y+g),(-x+g,-y),(x-g,-y),(x,-y+g),(x,y-g)]
        rings=[[pt+u*A+v*B for A,B in profile] for pt in (a,b)]
        self.rings(rings,color,noise=.10)
    def torus(self, center, normal, radius, minor, color, segments=16, cross=5):
        n=Vector(normal).normalized(); ref=Vector((0,0,1)) if abs(n.z)<.9 else Vector((0,1,0))
        u=ref.cross(n).normalized(); v=n.cross(u)
        p=Vector(center)
        rings=[]
        for k in range(segments):
            a=TAU*k/segments; radial=cos(a)*u+sin(a)*v
            rings.append([p+(radius+minor*cos(TAU*j/cross))*radial+minor*sin(TAU*j/cross)*n for j in range(cross)])
        self.rings(rings+[rings[0]],color,caps=False)
    def object(self):
        mesh=bpy.data.meshes.new(self.name+" / geometry")
        mesh.from_pydata(self.v, [], self.f); mesh.materials.append(mat); mesh.update()
        color=mesh.color_attributes.new(name="Patina",type='BYTE_COLOR',domain='CORNER')
        for poly,col in zip(mesh.polygons,self.c):
            for index in poly.loop_indices:
                color.data[index].color_srgb=(*[c/255 for c in col],1.)
        mesh.color_attributes.active_color=color
        ob=bpy.data.objects.new(self.name,mesh); bpy.context.collection.objects.link(ob)
        return ob

def stone(p,x,y,z,sx,sy,sz,color,yaw=0,quarried=False):
    # Chipped elliptical stone with a hewn middle, asymmetric crown and subdued moss.
    n=R.choice([6,7,8]); pts=[]
    for i in range(n):
        ang=TAU*i/n+R.uniform(-.105,.105)
        rx=sx*.5*R.uniform(.89,1.10); ry=sy*.5*R.uniform(.89,1.10)
        a,b=cos(ang)*rx,sin(ang)*ry
        pts.append((a*cos(yaw)-b*sin(yaw),a*sin(yaw)+b*cos(yaw)))
    if quarried:
        # Broken slabs on a stacked pasture wall still have broad projecting bearing faces.
        pts=[(a*sx*R.uniform(.93,1.06),b*sy*R.uniform(.88,1.06)) for a,b in
             [(.50,.32),(.31,.5),(-.37,.5),(-.50,.29),(-.50,-.31),(-.27,-.50),(.32,-.50),(.50,-.34)]]
        levels=[(.97,0,0,0),(1.02,.21,0,0),(.985,.80,0,0),(.83,.94,.008*sx,.006*sy)]
    else:
        levels=[(.93,0,0,0),(1.,.32,0,0),(.80,.79,-.04*sx,-.01*sy),(.49,.99,-.10*sx,.06*sy)]
    rings=[]
    for radius,h,dx,dy in levels:
        rings.append([(x+dx+a*radius*R.uniform(.96,1.04),y+dy+b*radius,z+sz*h*(1+R.uniform(-.11,.11))) for a,b in pts])
    p.rings(rings,color,noise=.075)
    if R.random()<.66:
        # Tiny stains follow just the wet edge of one visible facet.
        ids=R.randrange(len(pts)); i2=(ids+1)%len(pts)
        a,b=Vector(rings[-1][ids]),Vector(rings[-1][i2])
        c,d=Vector(rings[-2][ids]),Vector(rings[-2][i2]); dz=Vector((0,0,.005))
        p.patch([a.lerp(b,.12)+dz,a.lerp(b,.85)+dz,b.lerp(d,.48)+dz,a.lerp(c,.22)+dz],tint(MOSS,R.uniform(.85,1.05)))

def leaf(p,base,direction,height,width,bend,palette):
    bx,by,bz=base; u=Vector((cos(direction),sin(direction),0)); v=Vector((-u.y,u.x,0))
    base=Vector(base); mid=base+u*bend*.26+Vector((0,0,height*.52))
    end=base+u*bend+Vector((0,0,height))
    lt=mid-v*width*.65; rt=mid+v*width*.65; spine=mid-u*width*.45
    a=base-v*width; b=base+v*width
    p.patch([a,lt,spine,base],tint(palette,.96,.12))
    p.patch([base,spine,rt,b],tint(palette,.80,.12))
    p.patch([lt,end,spine],tint(palette,1.15,.09))
    p.patch([spine,end,rt],tint(palette,.98,.10))

def build_grass(p):
    for cx,cy in [(-.12,.04),(.015,-.045),(.13,.015),(.065,.08),(-.05,-.12)]:
        for j in range(6):
            ang=R.uniform(0,TAU); off=R.uniform(.01,.08)
            pos=(cx+off*cos(ang),cy+off*sin(ang),0)
            col=R.choice([(106,113,68),(115,114,66),(127,124,75),(89,99,61),(144,132,75)])
            leaf(p,pos,ang+R.uniform(-.4,.4),R.uniform(.14,.33),R.uniform(.012,.024),R.uniform(.09,.18),col)
    for x,y in [(.07,.01),(-.02,-.08)]:
        p.tube([((x,y,0),.01),((x+.024,y,.19),.007),((x+.09,y+.015,.38),.003)],(151,139,91),4)

def build_reeds(p):
    for i in range(17):
        a=R.uniform(0,TAU); r=R.uniform(.03,.27); x,y=r*cos(a),r*sin(a)
        h=R.uniform(.65,1.06); sway=R.uniform(.02,.15)
        p.tube([((x,y,0),.009),((x+.015,y,h*.5),.009),((x+sway,y+.04,h),.005)],(135,125,79),5)
        if i%3!=0:
            p.rod((x+sway*.87,y+.035,h*.88),(x+sway,y+.04,h),.023,R.choice([(88,74,48),(111,91,59)]),7,.018)
        for j in range(2):
            leaf(p,(x,y,.01),a+R.uniform(-.9,.9),h*R.uniform(.44,.75),.024,R.uniform(.08,.28),R.choice([(104,111,68),(142,138,83),(110,117,77)]))

def build_rock(p):
    for x,y,sx,sy,sz,c in [(0,0,.85,.76,.59,STONE),(-.47,-.12,.40,.43,.23,(99,104,95)),(.50,.13,.42,.32,.19,(125,122,105)),(.32,-.34,.17,.16,.11,(116,113,100)),(-.44,.30,.19,.13,.095,STONE)]:
        stone(p,x,y,0,sx,sy,sz,c,R.uniform(-.4,.4))

def build_wall(p):
    x0=-1.76; total=3.52
    for course in range(3):
        n=[6,7,6][course]
        ws=[R.uniform(.65,1.38) for _ in range(n)]; extent=sum(ws); x=x0
        for i,w in enumerate(ws):
            full=w/extent*total
            if not (course==2 and i in (0,4)):
                c=R.choice([(96,99,89),(109,107,93),(125,121,105),(104,110,99),(114,113,100)])
                stone(p,x+full*.5,R.uniform(-.045,.045),course*.235,full*1.06,.52+R.uniform(0,.17),R.uniform(.26,.31),c,quarried=True)
            x+=full
    for i in range(8):
        x=R.uniform(-1.6,1.6); y=R.choice([-1,1])*R.uniform(.24,.41); s=R.uniform(.08,.22)
        stone(p,x,y,0,s,.73*s,s*.45,tint(STONE,.84))

def build_tree(p):
    stem=[((0,0,0),.37),((-.12,.07,.42),.29),((-.07,.13,1.03),.245),((.16,.09,1.69),.205),((.13,.03,2.13),.17),((.36,.09,2.63),.139),((.49,.04,3.24),.11),((.69,.15,3.69),.075),((.68,.23,4.16),.05),((.85,.21,4.58),.015)]
    p.tube(stem,BARK,9,noise=.15)
    branch_paths=[
        [((-.02,.11,1.24),.16),((-.37,.13,1.72),.14),((-.65,.13,2.15),.105),((-1.13,.07,2.37),.075),((-1.48,.11,2.82),.05),((-1.79,.09,2.98),.012)],
        [((.23,.05,2.33),.15),((.71,-.18,2.66),.11),((1.23,-.22,2.8),.08),((1.49,-.35,3.22),.06),((1.68,-.53,3.52),.012)],
        [((.12,.07,1.74),.12),((.22,.50,1.99),.10),((.35,.92,2.18),.07),((.24,1.34,2.46),.038),((.36,1.52,2.76),.013)],
        [((.48,.05,3.14),.092),((.24,-.16,3.51),.075),((-.03,-.36,3.78),.055),((-.32,-.48,4.18),.012)],
        [((-.64,.13,2.13),.078),((-.76,.36,2.58),.057),((-.69,.43,2.91),.038),((-.88,.56,3.25),.009)],
        [((1.22,-.23,2.8),.055),((1.49,-.11,2.89),.046),((1.78,-.05,2.85),.027),((1.97,.02,3.04),.009)],
        [((.67,.20,4),.047),((.99,.33,4.21),.032),((1.20,.51,4.53),.009)],
        [((.15,.03,1.96),.095),((.18,-.43,2.17),.063),((-.04,-.73,2.30),.039),((-.15,-.98,2.54),.012)],
    ]
    for bp in branch_paths:
        p.tube(bp,tint(BARK,R.uniform(.93,1.07)),6,noise=.13)
        for j in [len(bp)-2, len(bp)-1]:
            pt,rad=bp[j]; d=Vector(pt)-Vector(bp[j-1][0]); v=Vector((-d.y+.10,d.x,d.z*.64)); v*=R.uniform(.65,1.25)
            p.tube([(pt,max(.015,rad*.58)),(Vector(pt)+v,.02),(Vector(pt)+v*1.4+Vector((0,0,.13)),.005)],tint(BARK,1.17),5)
    for j in range(8):
        a=TAU*j/8+R.uniform(-.2,.2)
        p.tube([((-.04+.12*cos(a),.04+.12*sin(a),.34),.14),((.32*cos(a),.32*sin(a),.13),.105),((.53*cos(a),.53*sin(a),.035),.068),((.75*cos(a),.75*sin(a),.018),.015)],tint(BARK,.91),6)
    # A few peeled slivers expose the silver-grey interior of storm-damaged wood.
    for x,y,z,h in [(-.16,-.09,.47,.44),(.15,-.11,1.63,.23),(.44,-.052,2.92,.26)]:
        p.patch([(x-.025,y,z),(x+.035,y-.01,z+.02),(x+.041,y,z+h*.7),(x-.01,y,z+h)],tint(DEADWOOD,.92))

    state=R.getstate()
    # One limb sheared in a storm and left splinters, an uneven cap and bare grey wood.
    p.tube([((-.04,.13,1.09),.205),((-.31,-.17,1.29),.18),((-.51,-.34,1.48),.15),((-.63,-.42,1.58),.112)],(91,80,63),8)
    scar_top=Vector((-.66,-.445,1.60)); scar_axis=Vector((-.71,-.48,.53)).normalized()
    su=Vector((0,0,1)).cross(scar_axis).normalized(); sv=scar_axis.cross(su)
    rim=[scar_top+.113*(cos(TAU*k/8)*su+sin(TAU*k/8)*sv)+scar_axis*R.uniform(-.023,.035) for k in range(8)]
    for k in range(8):
        p.patch([rim[k],rim[(k+1)%8],scar_top+scar_axis*.015],tint((165,140,104),1,.10))
        if k in (0,3,4,6):
            p.patch([rim[k],rim[(k+1)%8],rim[k]+scar_axis*R.uniform(.11,.24)],tint(DEADWOOD,1.10,.13))
    # Bark ridges trace the twist of the lower trunk and keep large forms legible from above.
    for j in range(9):
        a=TAU*j/9+.08; track=[]
        for k,(center,rr) in enumerate(stem[:6]):
            ang=a+k*.13
            track.append((addv(center,(cos(ang)*rr*.93,sin(ang)*rr*.93,0)),.042*(1-k*.13)))
        p.tube(track,tint(BARK,R.choice([.77,1.08,1.22])),5)
    # Windward crown is sparse, lee crown extends into an irregular fan of tapering sprays.
    for origin,reach,count in [((1.41,-.30,3.12),(.89,-.27,.38),5),((.53,.08,3.54),(.93,.47,.73),5),((-.78,.38,2.75),(-.51,.44,.39),3),((-.12,-.42,3.93),(.37,-.49,.42),3),((-.98,.11,2.36),(-.67,-.19,.18),2)]:
        a=Vector(origin);d=Vector(reach)
        bend=a+d*.38+Vector((.08,.06,-.09)); end=a+d
        p.tube([(a,.077),(bend,.059),(a+d*.76,.039),(end,.019),(end+Vector((.16,.05,.15)),.008)],tint(BARK,1.13),6)
        for k in range(count):
            f=(k+.55)/(count+1); b=a.lerp(end,f)
            e=b+Vector((d.x*.23+R.uniform(-.13,.17),(-1)**k*R.uniform(.12,.30),R.uniform(.19,.39)))
            p.tube([(b,.028),(b.lerp(e,.6)+Vector((.04,.01,0)),.020),(e,.009),(e+Vector((.09,-.03,.08)),.003)],tint(BARK,1.18,.06),4)
    # An exposed tree on open grassland develops a shared wind direction.
    p.v=[(x+1.40*(max(z-.9,0)/3.7)**1.60,y+.12*max(z-1.9,0),z) for x,y,z in p.v]
    R.setstate(state)

def build_shrine(p):
    for x in [-.90,.90]:
        for j in range(3):
            st=R.uniform(.29,.46)
            stone(p,x+R.uniform(-.19,.19),R.uniform(-.14,.14),0,st,st*.8,.18,STONE)
        p.xyprofile((x*1.06,0,.01),(x,.01,3.32),(.235,.255),WOOD)
        p.xyprofile((x*1.24,-.29,.16),(x*.999,0,1.22),(.094,.13),tint(WOOD,.82))
        p.xyprofile((x*1.25,.28,.15),(x*.999,0,1.20),(.10,.13),tint(WOOD,.88))
        p.xyprofile((x,-.014,2.42),(x*.38,-.012,3.14),(.14,.16),tint(WOOD,1.1))
        for z in [.32,.47,2.51]:
            p.xyprofile((x*1.045,0,z),(x*1.043,0,z+.04),(.252,.28),IRON)
        # Long silver grain and splits are visible against the dark core of the wood.
        for k in range(10):
            z1=R.uniform(.34,2.8); z2=z1+R.uniform(.12,.44)
            dx=R.uniform(-.08,.08); w=R.uniform(.006,.014)
            def grain_pt(z,off):
                return (x*(1.06-.06*z/3.32)+dx+off,.01*z/3.32-.13,z)
            p.patch([grain_pt(z1,0),grain_pt(z1+.06,w),grain_pt(z2,w*.25)],R.choice([(130,102,72),(76,62,50),(147,125,90)]))
    p.xyprofile((-1.18,0,3.18),(1.18,0,3.18),(.30,.29),tint(WOOD,1.16))
    # A narrow pitched rain cap is made of individually chipped, lichen-flecked shakes.
    for i in range(11):
        x=-1.25+i*.23
        for side in [-1,1]:
            zl=3.37+R.uniform(-.04,.02); y=.33*side+R.uniform(-.015,.025)
            coords=[(x-.006,-.01*side,3.65),(x+.222,0,3.65),(x+.23,y,zl+.025),(x+.048,y+.018*side,zl),(x,y,zl+.018)]
            p.patch(coords if side<0 else list(reversed(coords)),tint(DEADWOOD,.81,.12))
            p.patch([coords[2],coords[3],addv(coords[3],(0,0,-.035)),addv(coords[2],(0,0,-.035))],tint(WOOD,.77))
    p.xyprofile((-1.32,0,3.635),(1.33,0,3.635),(.12,.105),tint(DEADWOOD,.88))
    p.rod((0,-.02,3.17),(0,-.02,2.91),.055,IRON)
    p.torus((0,-.02,2.89),(0,1,0),.10,.026,IRON,10)
    p.torus((0,-.02,2.75),(1,0,0),.073,.024,BRONZE,10)
    levels=[(.46,1.61),(.485,1.646),(.464,1.71),(.398,1.765),(.345,1.91),(.29,2.19),(.263,2.43),(.195,2.58),(.13,2.65),(.085,2.69)]
    n=18
    ring=lambda rr,zz:[(rr*cos(TAU*j/n),rr*sin(TAU*j/n)-.02,zz) for j in range(n)]
    p.rings([ring(r,z) for r,z in levels],BRONZE,caps=False,noise=.075)
    p.rings([ring(.417,1.67),ring(.46,1.61)],(76,71,46),caps=False)
    p.rings([ring(.16,2.4),ring(.417,1.67)],(65,67,49),caps=False)
    for z,rad in [(1.707,.462),(1.76,.407),(2.30,.278),(2.34,.274)]:
        p.torus((0,-.02,z),(0,0,1),rad,.014,tint(BRONZE,1.16),18,4)
    for j in range(8):
        ang=TAU*j/8; rr=.305
        def pt(z,r,a):return (r*cos(a),r*sin(a)-.02,z)
        p.patch([pt(2.28,.285,ang-.055),pt(2.27,.29,ang+.055),pt(2.16,rr,ang+.015),pt(2.08,.32,ang-.03)],tint(PATINA,.89,.07))
    p.rod((.01,0,1.55),(0,0,2.21),.034,IRON); p.rod((.01,0,1.52),(.01,0,1.62),.075,IRON,9,.065)
    # Weathered pennon is tied to the near upright and flaps across the span.
    for by in [-.19]:
        path=[(.98,by,3.08),(.99,by-.03,2.88),(.85,by-.035,2.61),(.97,by-.09,2.46),(.88,by-.16,2.24),(.88,by-.20,2.06)]
        for i in range(len(path)-1):
            a,b=path[i],path[i+1]; w=.11 if i<4 else .081
            if i==4:
                p.patch([addv(a,(-w,0,0)),addv(a,(w,0,0)),addv(b,(w*.66,0,0)),addv(b,(-.02,0,.1)),addv(b,(-w,0,0))],(104,49,43))
            else:
                p.patch([addv(a,(-w,0,0)),addv(a,(w,0,0)),addv(b,(w,0,0)),addv(b,(-w,0,0))],tint((124,53,47),1,.11))
    for x in (-.90,.9):
        for z in (2.52,3.20):
            p.rod((x,-.16,z),(x,-.19,z),.042,IRON,8)

def build_cart(p):
    # Broken handcart: two lipped six-spoke wheels, slatted basket with a missing plank.
    for side in [-1,1]:
        x=side*.59
        p.torus((x,0,.48),(1,0,0),.44,.056,tint(DEADWOOD,.87),14,5)
        p.torus((x,0,.48),(1,0,0),.474,.014,IRON,14,4)
        for a in range(6):
            t=TAU*a/6+.14
            p.xyprofile((x,0,.48),(x,.41*cos(t),.48+.41*sin(t)),(.036,.055),WOOD)
        p.rod((x-.10,0,.48),(x+.10,0,.48),.087,tint(WOOD,.79),8)
        p.rod((x+side*.10,0,.48),(x+side*.122,0,.48),.048,IRON,8)
    p.xyprofile((-.68,0,.48),(.68,0,.48),(.088,.11),tint(WOOD,.82))
    for i in range(5):
        x=-.39+i*.19
        p.xyprofile((x,-.61,.53),(x,.73,.72),(.177,.073),tint(WOOD,1,.14))
    for sg in [-1,1]:
        x=sg*.46
        for y,bz in [(-.60,.54),(.67,.72)]:
            p.xyprofile((x,y,bz),(x*1.19,y+.055,bz+.54),(.072,.075),tint(DEADWOOD,.83))
        for h in [.16,.36]:
            x=sg*(.46+h*.15)
            end=.67 if not(sg==-1 and h>.3) else .29
            p.xyprofile((x,-.60,.52+h),(x,end,.625+h+end*.12),(.065,.165),tint(WOOD,.92,.16))
        p.xyprofile((sg*.39,-1.47,.085),(sg*.42,.39,.70),(.082,.089),tint(DEADWOOD,.89))
    for z in [.86,1.03]:
        p.xyprofile((-.53,.70,z),(.55,.70,z),(.075,.142),tint(WOOD,.96))
    for a in range(4):
        x=R.uniform(-.28,.25); y=R.uniform(.18,.45)
        stone(p,x,y,.64,.24,.18,.13,tint(STONE,.91))

def build_briar(p):
    stem_colors=[(98,80,65),(112,89,69),(99,91,71),(120,94,76)]
    leaf_colors=[(96,109,78),(116,116,83),(106,111,79),(137,118,83),(135,84,58),(135,93,67)]
    # A handful of canes loop sideways and root again, giving briars a low scalloped canopy.
    paths=[
        [(-.42,0,.01),(-.39,-.09,.30),(-.12,-.19,.53),(.18,-.25,.56),(.46,-.17,.39),(.61,-.11,.12)],
        [( .08,.09,.01),(.16,.15,.28),(.42,.20,.51),(.63,.13,.47),(.75,.06,.29)],
        [(-.21,.05,0),(-.31,.13,.37),(-.52,.24,.51),(-.66,.12,.45),(-.77,.08,.20)],
        [( .39,-.10,0),(.20,.04,.29),(-.04,.20,.48),(-.28,.32,.39),(-.39,.28,.21)],
        [(-.17,-.18,.01),(-.02,-.31,.35),(.17,-.36,.44),(.37,-.29,.32)],
        [(-.40,.03,.01),(-.26,-.07,.33),(.01,.01,.59),(.19,.08,.60),(.35,.15,.47)],
        [(.41,.03,.01),(.39,-.03,.20),(.23,.00,.44),(.19,.18,.53),(.27,.29,.50)]]
    for idx,points in enumerate(paths):
        pts=list(map(Vector,points)); count=len(pts)
        p.tube([(pt,.034*(1-k/count)+.006) for k,pt in enumerate(pts)],R.choice(stem_colors),6)
        for j in range(1,count-1):
            pt=pts[j]; tangent=(pts[j+1]-pts[j-1]).normalized(); u=Vector((-tangent.y,tangent.x,.3)).normalized()*((-1)**(idx+j))
            twig=pt+u*R.uniform(.11,.19)+Vector((0,0,.06))
            p.rod(pt,twig,.012,tint(stem_colors[idx%4],1.12),5,.004)
            for k in range(3):
                start=pt.lerp(twig,(k+1)/3); side=(-1)**k
                axis=(u*.32+Vector((tangent.x*side,tangent.y*side,R.uniform(-.36,.25)))).normalized()
                normal=Vector((-axis.y,axis.x,-.14)); w=R.uniform(.034,.060); tip=start+axis*R.uniform(.105,.18)
                mid=start.lerp(tip,.5); ridge=mid+Vector((0,0,.023))
                col=R.choice(leaf_colors)
                p.patch([start,mid+normal*w,ridge],tint(col,1.07))
                p.patch([ridge,mid+normal*w,tip],tint(col,1.13))
                p.patch([start,ridge,tip,mid-normal*w],tint(col,.87))
            root=pt.lerp(pts[j+1],.49)
            p.patch([root,root+tangent*.043,root+Vector((-.015,-.008,.061))],tint(DEADWOOD,1.05))

def build_waystone(p):
    base=[(-.39,-.25),(.34,-.26),(.44,-.11),(.40,.18),(.25,.26),(-.38,.22),(-.43,.09),(-.42,-.13)]
    for z,shrink,h,col in [(0,1.,.12,(97,101,91)),(.105,.86,.14,(110,115,103))]:
        p.rings([[(x*shrink,y*shrink,z) for x,y in base],
                 [(x*shrink,y*shrink,z+h*.59) for x,y in base],
                 [(x*shrink*.88,y*shrink*.88,z+h) for x,y in base]],col)
    # The front is an inset chipped ashlar face, with a star-shaped chip on one shoulder.
    outline=[(-.31,.20),(.30,.20),(.306,.87),(.295,1.11),(.207,1.14),(.201,1.23),(.10,1.295),(-.018,1.46),(-.26,1.23),(-.317,1.17),(-.334,.89)]
    def contour(y,scale=1,zscale=1):
        return [(x*scale,y,.72+(z-.72)*zscale) for x,z in outline]
    p.rings([contour(.137,.91,.98),contour(.111),contour(-.123),contour(-.155,.91,.966)],(122,130,122),caps=False)
    p.patch(contour(.137,.91,.98),(101,109,104))
    p.patch(contour(-.155,.91,.966),(126,133,121))
    # Chiselled double-pointed arch, cut with one shaded flank and one catching light.
    outline_groove=[(-.196,.58),(-.199,1.02),(-.11,1.115),(-.005,1.242),(.099,1.115),(.19,1.035),(.19,.60)]
    def incise(line,w=.020):
        for (ax,az),(bx,bz) in zip(line,line[1:]):
            d=Vector((bz-az,-(bx-ax))).normalized()*w
            at=(ax,-.158,az); bt=(bx,-.158,bz)
            p.patch([at,bt,(bx+d.x,-.157,bz+d.y),(ax+d.x,-.157,az+d.y)],(80,89,83))
            p.patch([at,bt,(bx-d.x*.40,-.157,bz-d.y*.40),(ax-d.x*.40,-.157,az-d.y*.40)],(152,151,129))
    incise(outline_groove)
    incise([(-.087,.75),(-.052,.79),(-.045,.903),(-.008,.941),(.038,.909),(.052,.795),(.092,.748),(-.087,.75)],.013)
    incise([(-.025,.721),(.010,.709),(.028,.728)],.009)
    for x,z in [(-.24,.39),(.15,.42),(-.11,.56),(.22,.36),(-.22,1.20),(.15,.99),(-.045,.62)]:
        for q in range(R.randint(3,7)):
            ax=x+R.uniform(-.046,.046);az=z+R.uniform(-.062,.062);w=R.uniform(.011,.033)
            p.patch([(ax,-.160,az),(ax+w,-.160,az+.004),(ax+w*1.5,-.160,az+w*.74),(ax+w*.51,-.160,az+w*1.13),(ax-w*.30,-.160,az+w*.48)],tint(R.choice([(94,113,80),(113,129,87),(126,132,94)]),1,.08))
    for j in range(4):
        x=R.uniform(-.25,.24); z=R.uniform(.43,1.00)
        p.patch([(x,-.156,z),(x+.013,-.156,z+.02),(x+.009,-.156,z-.14)],(108,119,111))
    for x,y in [(-.24,-.24),(.29,.10),(.24,-.20)]:
        for k in range(4):
            leaf(p,(x+R.uniform(-.045,.045),y,0),R.uniform(0,TAU),R.uniform(.10,.18),.016,.08,(108,113,74))

builders={"shrine":build_shrine,"tree":build_tree,"wall":build_wall,"rock":build_rock,"grass":build_grass,"reeds":build_reeds,"cart":build_cart,"briar":build_briar,"waystone":build_waystone}
objects=[]
for name,builder in builders.items():
    p=Piece(name);builder(p)
    top=max(v[2] for v in p.v)
    height_factor=4.64/top if name=="tree" else 1.
    p.v=[(x,y,max(0.,z)*height_factor) for x,y,z in p.v]
    ob=p.object()
    bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob
    bpy.ops.export_scene.gltf(filepath=str(ASSETS/(name+'.glb')),export_format='GLB',use_selection=True,export_yup=True,export_materials='EXPORT',export_vertex_color='MATERIAL')
    objects.append(ob)
    print(f"{name}: {len(ob.data.vertices)} vertices, {len(ob.data.polygons)} faces")

for ob,loc in zip(objects,[(-4,2,0),(.0,2.2,0),(4.2,2,0),(-3.9,-1,0),(-1.6,-1,0),(-.5,-1,0),(2.0,-1,0),(-1.15,-2.5,0),(4.15,-1,0)]):
    ob.location=loc
bpy.ops.object.select_all(action='DESELECT')
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.shading.color_type='VERTEX'
        area.spaces.active.region_3d.view_distance=11
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'modeling'/'props.blend'))
