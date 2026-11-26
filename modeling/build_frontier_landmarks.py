"""Build four original frontier landmarks. Run with Blender 4.5 in background mode."""
from math import cos, sin, pi, radians
from pathlib import Path
import random
import bpy
from mathutils import Vector

root=Path(__file__).resolve().parents[1];out=root/'dist'/'assets'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
rng=random.Random(41273);tau=2*pi
oak=(108,82,58);greywood=(140,124,97);split=(159,133,93)
char=(65,63,61);chargrain=(92,80,66);iron=(76,82,84)
bronze=(145,120,74);brass=(176,145,84);sage=(108,124,86)
rock=(112,121,118);lichen=(131,143,103);slate=(83,102,109)

def tint(col,brightness=1,jitter=.06):
    k=brightness*rng.uniform(1-jitter,1+jitter)
    return tuple(max(0,min(255,round(v*k))) for v in col)

def material(name):
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    bs=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Roughness'].default_value=.87
    attr=mat.node_tree.nodes.new('ShaderNodeVertexColor');attr.layer_name='Pigment'
    mat.node_tree.links.new(attr.outputs['Color'],bs.inputs['Base Color']);return mat
paint=material('Frontier / hand-painted patina');dormant=material('DormantWaylight')

class Part:
    def __init__(self,name,mat=paint):
        self.name=name;self.mat=mat;self.v=[];self.f=[];self.c=[]
    def face(self,vertices,col):
        i=len(self.v);self.v.extend(tuple(q) for q in vertices)
        self.f.append(tuple(range(i,len(self.v))));self.c.append(col)
    def span(self,rings,col,caps=True,jitter=.065):
        for aa,bb in zip(rings,rings[1:]):
            for i in range(len(aa)):
                j=(i+1)%len(aa);self.face([aa[i],aa[j],bb[j],bb[i]],tint(col,1,jitter))
        if caps:self.face(rings[0][::-1],tint(col,.88));self.face(rings[-1],tint(col,1.07))
    def log(self,points,radii,col,sides=7):
        last=None;rings=[]
        for k,raw in enumerate(points):
            p=Vector(raw);d=(Vector(points[min(k+1,len(points)-1)])-Vector(points[max(k-1,0)])).normalized()
            if last is None:
                ref=Vector((0,1,0)) if abs(d.y)<.93 else Vector((0,0,1));u=ref.cross(d).normalized()
            else:u=(last-d*last.dot(d)).normalized()
            v=d.cross(u);last=u;rings.append([p+radii[k]*(cos(i*tau/sides)*u+sin(i*tau/sides)*v) for i in range(sides)])
        self.span(rings,col)
    def rod(self,start,end,rad,col,n=7,tip=None):
        self.log([start,end],[rad,rad if tip is None else tip],col,n)
    def timber(self,start,end,width,depth,col,roll=0):
        a,b=Vector(start),Vector(end);d=(b-a).normalized();ref=Vector((0,0,1)) if abs(d.z)<.92 else Vector((0,1,0))
        u=ref.cross(d).normalized();v=d.cross(u);ur=u*cos(roll)+v*sin(roll);vr=-u*sin(roll)+v*cos(roll)
        projected=[(.5,.36),(.36,.5),(-.36,.5),(-.5,.36),(-.5,-.36),(-.36,-.5),(.36,-.5),(.5,-.36)]
        self.span([[pt+ur*(x*width)+vr*(y*depth) for x,y in projected] for pt in (a,b)],col)
    def spindle(self,x,y,levels,col,n=12,yfac=1):
        self.span([[(x+rad*cos(i*tau/n),y+rad*yfac*sin(i*tau/n),z) for i in range(n)] for rad,z in levels],col)
    def boulder(self,x,y,z,rx,ry,h,col):
        n=rng.choice([6,7,8]);ang=[i*tau/n+rng.uniform(-.16,.16) for i in range(n)]
        rand=[rng.uniform(.9,1.09) for _ in range(n)]
        self.span([[(x+rx*rr*cos(a)*rand[k],y+ry*rr*sin(a)*rand[k],z+zz*h*rng.uniform(.94,1.06)) for k,a in enumerate(ang)] for rr,zz in [(.86,0),(1,.26),(.80,.78),(.49,1)]],col)
    def arc(self,cx,cy,cz,radius,thick,depth,t1,t2,col,n=5):
        rings=[]
        for k in range(n+1):
            a=t1+(t2-t1)*k/n
            rings.append([(cx+r*cos(a),cy+y,cz+r*sin(a)) for r,y in [(radius-thick/2,-depth/2),(radius+thick/2,-depth/2),(radius+thick/2,depth/2),(radius-thick/2,depth/2)]])
        self.span(rings,col)
    def mesh(self):
        m=bpy.data.meshes.new(self.name);m.from_pydata(self.v,[],self.f);m.materials.append(self.mat);m.update()
        a=m.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='CORNER')
        for poly,c in zip(m.polygons,self.c):
            rgba=tuple(k/255 for k in c)+(1.,)
            for i in poly.loop_indices:a.data[i].color_srgb=rgba
        m.color_attributes.active_color=a;obj=bpy.data.objects.new(self.name,m);bpy.context.collection.objects.link(obj);return obj

def mill(m):
    # The great wheel still has a second hoop and worn bucket boards; two sections went downstream.
    cx,cy,cz=-.81,-.19,1.82
    for yy in [-.41,.41]:
        for k in range(14):
            if k in (2,3):
                if yy<0:continue
                if k==2:continue
            a=tau*k/14;b=tau*(k+1)/14
            c=greywood if k%4==0 else oak
            m.arc(cx,cy+yy,cz,1.48,.18,.13,a,b,c,2)
            m.arc(cx,cy+yy-.078,cz,1.54,.031,.024,a+.009,b-.01,iron,2)
        for k in range(8):
            a=tau*k/8+.085
            if k==1 and yy<0:continue
            m.timber((cx+.16*cos(a),cy+yy,cz+.16*sin(a)),(cx+1.45*cos(a),cy+yy,cz+1.45*sin(a)),.127,.135,tint(oak,1.06),.21)
    for k in range(14):
        if k in (2,3,10):continue
        a=tau*(k+.10)/14;rr=1.61;px,pz=cx+rr*cos(a),cz+rr*sin(a)
        m.timber((px,cy-.56,pz),(px,cy+.56,pz),.35,.087,tint(greywood,1,.13),a-.39)
        for yy in [-.38,.38]:m.rod((px,cy+yy,pz),(px+.036*cos(a),cy+yy,pz+.036*sin(a)),.031,iron,6)
    m.rod((cx,-1.16,cz),(cx,1.26,cz),.20,oak,12)
    for yy in [-.67,.20,.88]:
        m.rod((cx,yy,cz),(cx,yy+.13,cz),.267,iron,12)
    m.rod((cx,-1.19,cz),(cx,-1.09,cz),.188,greywood,10)
    m.rod((cx,-1.21,cz),(cx,-1.19,cz),.077,bronze,8)
    # A rear axle trestle and a collapsed ferry-stage share the same footprint.
    for sy in [-1.0,1.06]:
        for side in [-1,1]:
            m.timber((cx+side*.51,sy,0),(cx+side*.055,sy,1.82),.18,.205,tint(oak,.91))
        m.timber((cx-.32,sy,1.76),(cx+.31,sy,1.76),.215,.182,greywood)
    for xx,yy,hh in [(.65,.04,1.66),(2.38,-.02,1.15),(.68,1.32,1.8),(2.34,1.31,2.18)]:
        m.log([(xx+.10,yy,.01),(xx,yy+.014,.57),(xx-.028,yy,hh)],[.141,.124,.103],oak,7)
        m.rod((xx,yy,1.01),(xx,yy,1.075),.141,iron,8)
    for y in [0,1.28]:m.timber((.44,y,.815),(2.62,y,.915),.20,.22,tint(oak,1.04))
    for i in range(9):
        if i==6:continue
        x=.44+i*.265;z=.92+i*.012
        m.timber((x,-.15,z),(x+rng.uniform(-.034,.034),1.46-(.35 if i==7 else 0),z+.02),.245,.079,tint(greywood,1,.15))
    m.timber((.60,1.27,1.68),(2.52,1.29,1.87),.10,.115,oak)
    m.timber((2.43,1.29,1.13),(.98,1.28,1.63),.078,.089,oak)
    m.timber((1.20,.13,.14),(2.42,.18,.83),.12,.13,oak)
    # Taut, ragged rope terminates where the missing ferry would have moored.
    m.log([(2.34,1.3,1.74),(2.62,1.16,1.16),(2.70,.79,.46),(2.91,.59,.11)],[.029,.025,.026,.020],(140,125,91),5)
    for x,y,s in [(-1.64,.70,.31),(.17,1.12,.21),(2.41,.04,.25),(-1.51,-.92,.18),(.58,.13,.23)]:
        m.boulder(x,y,0,s,s*.71,s*.69,rock)

def beacon(m):
    # Three charred legs carry the remaining half of a watch platform. The collapsed corner is visible at ground level.
    feet=[(-1.41,-.99),(1.42,-1.06),(1.37,1.08),(-1.41,1.04)]
    top=[(-.94,-.62,3.39),(.91,-.67,2.06),(.99,.73,3.52),(-.87,.78,3.48)]
    for i,((x,y),(tx,ty,h)) in enumerate(zip(feet,top)):
        start=Vector((x,y,0));end=Vector((tx,ty,h))
        a=start.lerp(end,.39);b=start.lerp(end,.72)
        m.log([start,a,b,end],[.185,.159,.136,.112],chargrain,7)
        m.rod(b,end,.14,char,7,.10)
        for t in [.34,.67]:
            p=start.lerp(end,t);q=start.lerp(end,t+.022);m.rod(p,q,.168,iron,7)
        if i==1:
            for j in range(4):
                a=tau*j/4;off=Vector((.067*cos(a),.067*sin(a),0))
                m.rod(end+off,end+off+Vector((-.035,-.014,.18+rng.random()*.12)),.035,split,4,.003)
        m.boulder(x-.10,y+.08,0,.21,.19,.18,rock)
    for (i,j) in [(0,3),(3,2),(0,1),(1,2)]:
        f1=Vector((*feet[i],0));f2=Vector((*feet[j],0));e1=Vector(top[i]);e2=Vector(top[j])
        if i!=1:m.timber(f1.lerp(e1,.13),f2.lerp(e2,.84),.125,.146,chargrain)
        if j!=1:m.timber(f2.lerp(e2,.18),f1.lerp(e1,.82),.112,.13,char)
        m.timber(f1.lerp(e1,.46),f2.lerp(e2,.46),.111,.115,tint(chargrain,.95))
    for yy in [-.63,.73]:m.timber((-.98,yy,3.02),(.96,yy,3.09),.18,.21,char)
    for i in range(8):
        x=-1.03+i*.292;lo=-.89+(.34 if i>=5 else 0);hi=1.02
        if i==7:lo=.02
        m.timber((x,lo,3.15+i*.01),(x+.052,hi,3.18+i*.007),.269,.097,tint(greywood,.70,.14))
    for xx in [-.96,.99]:m.timber((xx,.79,3.23),(xx-.045,.79,3.79),.100,.113,char)
    m.timber((-.99,.82,3.68),(.95,.78,3.75),.085,.087,chargrain)
    # Open iron fire basket. Its charred billets leave a jagged crown against the sky.
    m.spindle(-.16,.13,[(.27,3.21),(.40,3.30),(.46,3.41),(.44,3.49)],iron,10)
    for k in range(9):
        a=tau*k/9;w=1.0 if k not in (1,2) else .67
        m.log([(-.16+.38*cos(a),.13+.38*sin(a),3.35),(-.16+.59*cos(a),.13+.59*sin(a),3.76),(-.16+.67*cos(a),.13+.67*sin(a),3.58+.65*w)],[.047,.041,.029],iron,5)
    for r,z in [(.53,3.66),(.63,3.94)]:
        pts=[(-.16+r*cos(k*tau/9),.13+r*sin(k*tau/9),z) for k in range(10)]
        m.log(pts,[.028]*10,tint(iron,.97),5)
    for i in range(7):
        a=tau*i/7;r=.13+rng.uniform(.01,.15);x=-.16+r*cos(a);y=.13+r*sin(a)
        m.log([(x,y,3.40),(x-.04,y,3.79),(x+.185*cos(a),y+.12*sin(a),4.08+rng.uniform(.04,.42))],[.095,.091,.044],tint(char,.79,.17),6)
    # A sloping ladder remains on the left face rather than obscuring the broken leg.
    a=Vector((-1.81,-.91,.02));b=Vector((-1.01,-.51,3.19))
    for y in [-.22,.22]:
        off=Vector((0,y,0));m.timber(a+off,b+off,.090,.092,chargrain)
    for i in [1,2,3,5,6,7,8]:
        p=a.lerp(b,i/9);m.rod(p+Vector((-.011,-.28,.0)),p+Vector((.0,.28,.0)),.043,tint(greywood,.72),6)
    # The fourth leg hit the mud, still tied to a splinter of rail.
    m.log([(1.41,-1.06,.09),(1.82,-1.39,.17),(2.36,-1.52,.25),(2.64,-1.42,.36)],[.168,.145,.103,.074],chargrain,7)
    for i in range(3):
        m.timber((1.51+i*.15,-1.21,.16+i*.045),(1.72+i*.20,-.68,.10),.13,.065,tint(greywood,.76))

def cairn(m):
    def standing(x,y,h,rx,ry,lean):
        n=8;angles=[tau*k/n+rng.uniform(-.13,.13) for k in range(n)]
        radial=[rng.uniform(.87,1.14) for _ in range(n)]
        rings=[]
        for t,width in [(0,.88),(.13,1),(.51,.91),(.74,.74),(.91,.59),(1,.33)]:
            rings.append([(x+t*lean+rx*width*radial[k]*cos(a),y+ry*width*radial[k]*sin(a)-.05*t,t*h*(1+rng.uniform(-.023,.022))) for k,a in enumerate(angles)])
        m.span(rings,tint(rock,1,.10),jitter=.10)
        # Lichen spreads over the shoulder and creeps down several individual facets.
        for j in range(n):
            a=Vector(rings[-1][j]);b=Vector(rings[-1][(j+1)%n]);c=Vector(rings[-2][j]);d=Vector(rings[-2][(j+1)%n]);offset=Vector((0,0,.014))
            m.face([a+offset,b+offset,b.lerp(d,rng.uniform(.20,.69))+offset,a.lerp(c,rng.uniform(.15,.61))+offset],tint(sage,1,.11))
        m.face([Vector(p)+Vector((0,0,.017)) for p in rings[-1]],tint(lichen,.95))
        # The damper north and front faces have broader moss islands below the summit.
        for idx,height in [(5,3),(6,4),(1,3),(4,4)]:
            a=Vector(rings[height][idx]);b=Vector(rings[height][(idx+1)%n])
            c=Vector(rings[height-1][idx]);d=Vector(rings[height-1][(idx+1)%n])
            out=Vector((cos(angles[idx]+.32),sin(angles[idx]+.32),.11))*.012
            m.face([a.lerp(b,.10)+out,a.lerp(b,.70)+out,b.lerp(d,.41).lerp(c,.16)+out,c.lerp(a,.72)+out],tint(sage,.91,.14))
            m.face([a.lerp(b,.18)+out*1.1,a.lerp(b,.38)+out*1.1,a.lerp(c,.13)+out*1.1],tint(lichen,1.04))
        for idx in [0,4,6]:
            up=Vector(rings[3][idx]);down=Vector(rings[1][idx]);nextup=Vector(rings[3][(idx+1)%n])
            side=(nextup-up)*.12;v=(up-down).normalized()
            m.face([up+v*.05,up+side,down.lerp(up,.36)+side*.37,down.lerp(up,.33)],tint((86,96,93),.98))
    standing(-.93,.29,3.98,.70,.50,-.24)
    standing(.98,.72,3.17,.67,.48,.22)
    standing(.67,-.91,2.20,.60,.46,-.09)
    for i in range(25):
        a=tau*i/25+rng.uniform(-.17,.17);r=rng.uniform(.83,1.55)
        x=1.22*r*cos(a);y=.78*r*sin(a);s=rng.uniform(.19,.48)
        m.boulder(x,y,0,s,s*rng.uniform(.73,.99),s*rng.uniform(.63,1.05),tint(rock,1,.16))
    # Rain-heavy faded vow cloth spans the back two stones and breaks into two hems in the wind.
    trace=[(-1.23,-.12,2.88),(-.90,-.24,2.70),(-.46,-.31,2.42),(-.02,-.28,2.30),(.36,-.13,2.29),(.77,.16,2.43),(1.22,.19,2.51)]
    m.log(trace,[.027]*len(trace),(133,113,79),6)
    for i,(a,b) in enumerate(zip(trace,trace[1:])):
        ax,ay,az=a;bx,by,bz=b;dep=[.19,.35,.32,.67,.28,.18][i]
        m.face([(ax,ay-.02,az),(bx,by-.02,bz),(bx-.02,by-.072,bz-dep*.75),((ax+bx)*.5, (ay+by)*.5-.052,(az+bz)*.5-dep*1.14),(ax+.018,ay-.042,az-dep)],tint((137,57,54),1,.12))
    for j in range(2):
        z=2.72+j*.10
        m.log([(-1.56,.06,z),(-1.40,-.14,z-.09),(-1.06,-.22,z-.12),(-.79,-.15,z-.10)],[.036]*4,(126,57,55),6)
    for x,y,s in [(-1.41,-.48,.39),(.19,-1.21,.25),(1.49,.11,.37)]:
        m.boulder(x,y,.14,s,s*.77,.19,tint(lichen,.85))

def waypoint(m,light):
    n=8
    def wedge(lo,hi,start,end,z0,z1,col):
        rings=[]
        for t in [start,(start+end)/2,end]:
            rings.append([(r*cos(t),r*sin(t),z) for r,z in [(lo,z0),(hi,z0),(hi,z1-.045),(hi-.035,z1),(lo+.032,z1),(lo,z1-.04)]])
        m.span(rings,col)
    # Flush slate centre is traversable. All raised stone is outside a clear .88 m circle.
    m.spindle(0,0,[(.85,.001),(.864,.010)],(89,106,104),16)
    for i in range(n):
        a=tau*i/n;gap=.036
        wedge(.89,1.28,a+gap,a+tau/n-gap,0,.105 if i%2 else .141,tint(slate,1,.11))
        if i%2==0:
            ang=a+pi/8;cx,cy=1.16*cos(ang),1.16*sin(ang)
            hh=[.62,.48,.72,.54][i//2]
            rings=[]
            for f,z in [(1,.10),(1.0,.20),(.73,hh*.72),(.55,hh*.96),(.36,hh)]:
                rings.append([(cx+.158*f*cos(tau*k/6),cy+.154*f*sin(tau*k/6),z*(1+.017*sin(k*1.61+i))) for k in range(6)])
            m.span(rings,tint((104,126,125),1,.09))
            # Reed-thin waylight strip runs down the inward face of each marker.
            inward=Vector((-cos(ang),-sin(ang),0));side=Vector((-sin(ang),cos(ang),0))
            for z,w,d in [(hh*.48,.026,.120),(hh*.67,.040,.107)]:
                p=Vector((cx,cy,z))+inward*d
                light.face([p-side*w,p+side*w,p+side*w+Vector((0,0,.10)),p-side*w*.48+Vector((0,0,.11))],(107,149,137))
        # Narrow bronze intaglio and luminescent core form a broken circuit.
        for dz,ro,ri,part,col in [(.012,1.165,1.087,m,bronze),(.015,1.151,1.100,light,(110,151,138))]:
            pts=7;z=(.105 if i%2 else .141)+dz
            for j in range(pts):
                a0=a+.083+(tau/n-.166)*j/pts;a1=a+.083+(tau/n-.166)*(j+1)/pts
                part.face([(r*cos(t),r*sin(t),z) for r,t in [(ri,a0),(ro,a0),(ro,a1),(ri,a1)]],col)
    # Interior carving is 1.5 cm high and does not block the player's feet.
    for j in range(4):
        a=tau*j/4+pi/4
        p=Vector((cos(a),sin(a),0));u=Vector((-p.y,p.x,0));off=Vector((0,0,.016))
        for d,span in [(.65,.15),(.43,.10)]:
            for sg in [-1,1]:
                start=p*(d-.11)+u*(span*sg)+off;end=p*d+off
                light.face([start,end,end+p*.063,start+p*.043],(112,150,133))
    for i in range(16):
        a=tau*i/16+.014;b=tau*(i+1)/16-.014
        light.face([(r*cos(t),r*sin(t),.017) for r,t in [(.215,a),(.258,a),(.258,b),(.215,b)]],(106,145,131))

objects=[]
for name,build in [('frontier-mill',mill),('frontier-beacon',beacon),('frontier-cairn',cairn),('frontier-waypoint',waypoint)]:
    part=Part('WaypointStone' if name=='frontier-waypoint' else name);parts=[part]
    if name=='frontier-waypoint':
        inlay=Part('RuneInlay',dormant);build(part,inlay);parts.append(inlay)
    else:build(part)
    allverts=[v for p in parts for v in p.v]
    mn=[min(v[k] for v in allverts) for k in range(3)];mx=[max(v[k] for v in allverts) for k in range(3)]
    # Center the footprint pivot for predictable rotation and placement in the world.
    center=[(mn[0]+mx[0])*.5,(mn[1]+mx[1])*.5,mn[2]] if name!='frontier-waypoint' else [0,0,0]
    children=[]
    for p in parts:
        p.v=[tuple(v[k]-center[k] for k in range(3)) for v in p.v]
        children.append(p.mesh())
    bpy.ops.object.select_all(action='DESELECT')
    for o in children:o.select_set(True)
    bpy.context.view_layer.objects.active=children[0]
    bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')),export_format='GLB',use_selection=True,export_yup=True,export_vertex_color='MATERIAL')
    objects.append((name,children,center))
    print(name,'source-pivot',center,'size XYZ',*[round(mx[k]-mn[k],3) for k in range(3)])
for (_,children,_),loc in zip(objects,[(-4.65,.5,0),(.80,2.9,0),(5.85,.85,0),(.20,-2.86,0)]):
    for obj in children:obj.location=loc
bpy.ops.object.select_all(action='DESELECT')
for a in bpy.context.screen.areas:
    if a.type=='VIEW_3D':
        a.spaces.active.shading.color_type='VERTEX';a.spaces.active.region_3d.view_distance=17
bpy.ops.wm.save_as_mainfile(filepath=str(root/'modeling'/'frontier-landmarks.blend'))
