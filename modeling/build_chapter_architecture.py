"""Blender 4.5 environment kit for the camp and chapel. Units are metres."""
from pathlib import Path
import math
import random
import bpy
from mathutils import Vector

root=Path(__file__).resolve().parent.parent
out=root/'dist'/'assets'
out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
rng=random.Random(7331)
tau=2*math.pi
wood=(105,82,60)
grain=(136,114,81)
iron=(80,79,73)
rope=(145,124,84)
stone=(128,141,145)
shadow=(86,99,110)
edge=(157,162,153)
gold=(153,131,80)
cloth=(128,55,52)
linen=(160,145,109)
sage=(96,110,87)

def tone(c,f=1,jitter=.06):
    v=f*(1+rng.uniform(-jitter,jitter));return tuple(max(0,min(255,int(v*x))) for x in c)

mat=bpy.data.materials.new("Weathered paint")
mat.use_nodes=True
bs=next(n for n in mat.node_tree.nodes if n.type=="BSDF_PRINCIPLED")
bs.inputs['Roughness'].default_value=.91
vcol=mat.node_tree.nodes.new('ShaderNodeVertexColor');vcol.layer_name='Pigment'
mat.node_tree.links.new(vcol.outputs['Color'],bs.inputs['Base Color'])
glass=mat.copy();glass.name="Translucent glass colours"
gbs=next(n for n in glass.node_tree.nodes if n.type=="BSDF_PRINCIPLED")
gcol=next(n for n in glass.node_tree.nodes if n.type=="VERTEX_COLOR")
glass.node_tree.links.new(gcol.outputs['Color'],gbs.inputs["Emission Color"])
gbs.inputs["Emission Strength"].default_value=.75

class Asset:
    def __init__(self,name):
        self.name=name;self.vertices=[];self.faces=[];self.colors=[];self.slots=[]
    def face(self,pts,col,emiss=False):
        idx=len(self.vertices);self.vertices.extend(tuple(p) for p in pts)
        self.faces.append(tuple(range(idx,len(self.vertices))));self.colors.append(col);self.slots.append(int(emiss))
    def rings(self,rings,col,cap=True):
        for a,b in zip(rings,rings[1:]):
            for i in range(len(a)):
                j=(i+1)%len(a);self.face([a[i],a[j],b[j],b[i]],tone(col))
        if cap:
            self.face(rings[0][::-1],tone(col,.86));self.face(rings[-1],tone(col,1.07))
    def tube(self,a,b,r1,r2,col,n=7):
        a,b=Vector(a),Vector(b);d=(b-a).normalized()
        u=(Vector((0,1,0)) if abs(d.y)<.85 else Vector((0,0,1))).cross(d).normalized()
        v=d.cross(u)
        self.rings([[p+rad*(math.cos(i*tau/n)*u+math.sin(i*tau/n)*v) for i in range(n)] for p,rad in [(a,r1),(b,r2)]],col)
    def beam(self,a,b,width,depth,col):
        a,b=Vector(a),Vector(b);d=(b-a).normalized()
        ref=Vector((0,0,1)) if abs(d.z)<.9 else Vector((0,1,0))
        u=ref.cross(d).normalized()*width/2;v=d.cross(u).normalized()*depth/2
        self.rings([[pt+u*x+v*y for x,y in [(1,.72),(.77,1),(-.77,1),(-1,.72),(-1,-.72),(-.77,-1),(.77,-1),(1,-.72)]] for pt in [a,b]],col)
    def box(self,x,y,z,w,d,h,col,b=.06):
        hw=w/2;hd=d/2;bev=min(b,hw*.43,hd*.43);bh=min(h*.20,bev)
        ring=[(hw-bev,hd),(-hw+bev,hd),(-hw,hd-bev),(-hw,-hd+bev),(-hw+bev,-hd),(hw-bev,-hd),(hw,-hd+bev),(hw,hd-bev)]
        self.rings([[(x+a*f,y+c*f,z+k) for a,c in ring] for f,k in [(.965,0),(1,bh),(1,h-bh),(.966,h)]],col)
    def lathe(self,x,y,levels,color,sides=10):
        self.rings([[(x+r*math.cos(i*tau/sides),y+r*math.sin(i*tau/sides),z) for i in range(sides)] for r,z in levels],color)
    def stone(self,x,y,z,rad,h,col):
        n=rng.choice([6,7]);aa=[i*tau/n+rng.uniform(-.18,.18) for i in range(n)]
        self.rings([[(x+rad*f*math.cos(a)*rng.uniform(.91,1.09),y+rad*.83*f*math.sin(a),z+h*k*rng.uniform(.93,1.07)) for a in aa] for f,k in [(.83,0),(1,.24),(.86,.76),(.59,1)]],col)
    def output(self):
        m=bpy.data.meshes.new(self.name);m.from_pydata(self.vertices,[],self.faces);m.materials.append(mat)
        if any(self.slots):m.materials.append(glass)
        m.update()
        c=m.color_attributes.new(name="Pigment",type="BYTE_COLOR",domain="CORNER")
        for poly,col,idx in zip(m.polygons,self.colors,self.slots):
            poly.material_index=idx
            rgba=tuple(v/255 for v in col)+(1,)
            for i in poly.loop_indices:c.data[i].color_srgb=rgba
        m.color_attributes.active_color=c;o=bpy.data.objects.new(self.name,m)
        bpy.context.collection.objects.link(o);bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
        bpy.ops.export_scene.gltf(filepath=str(out/(self.name+'.glb')),use_selection=True,export_format="GLB",export_yup=True,export_vertex_color='MATERIAL')
        return o

def rope_line(a,p1,p2):
    p1,p2=Vector(p1),Vector(p2);mid=(p1+p2)/2+Vector((0,0,-.055))
    a.tube(p1,mid,.012,.016,rope,5);a.tube(mid,p2,.016,.012,rope,5)

def tent(a):
    # Hand-sewn peaked canvas with an open triangular door and separate rolled flap.
    for yy in [-1.24,1.26]:
        a.beam((0,yy,.01),(0,yy,2.50),.091,.10,wood)
    for sg in [-1,1]:
        for yi in [-1.22,-.81,-.40,.04,.46,.87]:
            yj=yi+.43
            for xa,xb,za,zb in [(0,.51,2.36,1.72),(.51,1.05,1.72,.86),(1.05,1.39,.86,.13)]:
                off=rng.uniform(-.022,.022)
                a.face([(sg*xa,yi,za),(sg*xb,yi,zb),(sg*(xb+off),yj,zb+.016),(sg*(xa+off),yj,za+.011)],tone((139,107,77),1,.11))
            a.tube((0,yi,2.37),(sg*1.40,yi,.135),.014,.012,rope,4)
        a.face([(0,1.30,2.35),(sg*1.39,1.30,.13),(sg*.10,1.30,.14)],tone((114,85,65)))
        a.face([(0,-1.24,2.37),(sg*.74,-1.26,.07),(sg*1.39,-1.22,.11)],tone((151,112,80)))
        for k in range(4):
            y=-1.2+k*.82; x=1.40*sg
            rope_line(a,(x,y,.45),(1.75*sg,y-.13,.08));a.tube((sg*1.75,y-.13,.01),(sg*1.77,y-.14,.21),.027,.019,grain,5)
    a.tube((-.004,-1.34,2.40),(.00,1.42,2.39),.059,.053,grain)
    a.box(0,-.59,.015,1.02,1.31,.085,sage);a.tube((-.32,-.99,.15),(.31,-.99,.15),.14,.14,(125,111,81))
    a.lathe(.81,-1.29,[(.20,.0),(.26,.095),(.27,.40),(.21,.49),(.10,.52)],(122,112,86),9)

def stall(a):
    # Market canvas dips in the middle, alternating panels and a patched lower hem.
    for x in [-1.37,1.37]:
        for y,h in [(-.69,2.08),(.73,2.63)]:
            a.beam((x,y,0),(x*.985,y,h+.14),.114,.125,wood)
            a.tube((x*.985,y,h-.075),(x*.985,y,h+.068),.087,.083,rope)
            rope_line(a,(x,y,h-.11),(x*1.23,y+math.copysign(.28,y),.10))
    for k in range(8):
        x=-1.55+k*.39;x1=x+.39; dip=(1-(abs(x+.19)/1.65)**2)*.13
        color=cloth if k in [0,1,3,4,6,7] else (139,120,87)
        for front,back,h1,h2 in [(-.83,-.11,2.08,2.20),(-.11,.84,2.20,2.65)]:
            a.face([(x,front,h1-dip),(x1,front,h1-dip+.015),(x1,back,h2-dip),(x,back,h2-dip)],tone(color))
        a.face([(x,-.827,2.08-dip),(x1,-.827,2.09-dip),(x1-.028,-.85,1.94-dip),(x+.18,-.86,1.85-dip),(x+.035,-.84,1.94-dip)],tone(color,.91))
    a.beam((-1.48,-.74,2.02),(1.48,-.74,2.02),.073,.099,wood)
    for hh in [.33,.93,1.59]:
        a.box(.04,.37,hh,2.48,.54,.085,tone(wood,1.09))
    for x in [-1.14,1.19]:
        a.beam((x,.36,.02),(x,.36,1.74),.084,.10,wood)
    for xx,yy,zz,rad,col in [(-.88,.31,.42,.21,(118,84,60)),(-.37,.30,.42,.17,sage),(.32,.31,.42,.18,(140,110,73)),(-.92,.31,1.02,.12,(94,116,109)),(-.54,.31,1.02,.15,(141,101,75)),(.46,.33,1.02,.12,(102,126,116)),(.83,.32,1.02,.10,(120,117,82))]:
        a.lathe(xx,yy,[(rad*.62,zz),(rad,zz+.10),(rad*.92,zz+rad*1.7),(rad*.39,zz+rad*2.),(rad*.48,zz+rad*2.28)],col,9)
    a.box(.16,-.54,.11,1.66,.65,.59,wood)
    for k in range(6):
        a.box(-.51+k*.268,-.54,.7,.259,.74,.055,tone(grain,1,.13))
    for x in [-.30,.20,.53]:
        a.tube((x,-.77,.83),(x,-.38,.83),.102,.096,rng.choice([sage,cloth,linen]),8)
    for x in [-.51,.84]:
        a.box(x,-.884,.14,.055,.037,.53,iron)

def fence(a):
    for x in [-1.44,1.13]:
        a.beam((x,0,.00),(x+.055,.013,1.16 if x<0 else .91),.135,.14,wood)
        a.tube((x+.05,.012,1.13 if x<0 else .86),(x+.058,.012,1.29 if x<0 else 1.01),.078,.013,grain,5)
    a.beam((-1.62,-.021,.41),(1.41,-.04,.32),.08,.128,tone(wood,.96))
    a.beam((-1.51,-.01,.89),(.45,-.012,.71),.077,.132,grain)
    a.beam((.71,-.012,.15),(1.38,-.012,.69),.076,.130,wood)
    for x in [-1.39,1.12]:
        a.tube((x,-.11,.33),(x,-.111,.39),.032,.029,iron,5)

def firepit(a):
    a.lathe(0,0,[(.50,.01),(.68,.036),(.61,.055)],(64,57,52),15)
    for i in range(11):
        t=tau*i/11;a.stone(math.cos(t)*.68,math.sin(t)*.67,0,rng.uniform(.18,.25),rng.uniform(.16,.27),rng.choice([shadow,stone,(123,115,98)]))
    for k in range(6):
        t=k*.92;r=.51
        a.tube((r*math.cos(t),r*math.sin(t),.11),(-r*.58*math.cos(t),-r*.58*math.sin(t),.21),.086,.084,(88,69,55),7)
    for k in range(18):
        t=rng.uniform(0,tau);rad=rng.uniform(.04,.46)
        x,y=rad*math.cos(t),rad*math.sin(t)
        a.face([(x-.044,y-.028,.209),(x+.039,y-.021,.215),(x+.030,y+.031,.224),(x-.037,y+.020,.223)],rng.choice([(224,95,41),(249,150,52),(184,76,46)]),True)
    # Blacksmith's hanging pot renders as a dark silhouette against the flame.
    for v in [(-.42,.49),(.43,.46)]:
        a.tube((v[0],v[1],.02),(v[0],v[1],1.04),.033,.028,iron,6)
    a.tube((-.48,.48,1.035),(.52,.47,1.035),.033,.028,iron,6)
    a.tube((.13,.47,1.035),(.13,.45,.70),.016,.019,iron,5)
    a.lathe(.13,.44,[(.09,.42),(.18,.48),(.18,.65),(.13,.70)],(84,87,84),10)

def pillar(a,x,y,height):
    for z,w,d,h,col in [(0,.85,.72,.21,shadow),(.18,.71,.65,.14,stone),(.31,.60,.55,.15,edge)]:
        a.box(x,y,z,w,d,h,col)
    zz=.45
    while zz<height-.06:
        h=min(.52,height-zz)
        a.box(x,y,zz,.50,.46,h,tone(stone,1,.085),.064)
        for dx in [-.18,.18]:
            a.tube((x+dx,y-.25,zz+.006),(x+dx,y-.25,zz+h-.01),.071,.071,tone(stone,1.03,.04),7)
        zz+=h
    a.box(x,y,height-.055,.69,.65,.11,edge)

def arch(a,center,width,spring,thick,depth,variant="whole"):
    for sg in [-1,1]:
        for j in range(7):
            if variant=="fallen" and ((sg==1 and j>=2) or (sg==-1 and j>=5)):continue
            pts=[]
            for rr,step in [(2*width,j),(2*width,j+1),(2*width+thick,j+1),(2*width+thick,j)]:
                t=(step/7)*math.pi/3
                pts.append((center+sg*(rr*math.cos(t)-width),spring+rr*math.sin(t)))
            a.rings([[(x,y,z) for x,z in pts] for y in [depth*.5,-depth*.45,-depth*.51]],tone(stone,1,.12))

def broken_arch(a):
    for pos,h in [(-1.7,2.56),(1.7,2.56)]:pillar(a,pos,0,h)
    arch(a,0,1.53,2.57,.30,.54,"fallen")
    for x,z in [(-1.4,.03),(1.64,.06),(1.21,.02)]:
        a.stone(x,-.53,z,.26,.23,edge)

def window(a):
    # Deep wall bay with a lower stone sill and a perforated pair of lancets.
    for x in [-1.50,1.50]:
        pillar(a,x,.0,3.18)
        for k in range(6):
            a.box(x+math.copysign(.23,x),.14,.48*k,.39,.61,.48,tone(shadow,1,.09),.051)
    a.box(0,.15,.03,3.53,.55,.66,shadow)
    for k in range(5):
        a.box(-1.37+.68*k,-.019,.11,.66,.60,.38,tone(stone,.89),.049)
    a.box(0,-.025,.63,3.50,.70,.16,edge);a.box(0,.07,.79,2.93,.37,.12,stone)
    arch(a,0,1.37,3.18,.33,.63)
    for xx in [-.69,.69]:
        arch(a,xx,.63,2.72,.088,.31)
    a.beam((0,-.075,.86),(0,-.075,2.83),.103,.185,edge)
    # Glass panels alternate pale blue, viridian, russet and tiny amber knots.
    def inside(x,z):
        return abs(x)<1.36 and z>.85 and (z<3.18 or (abs(x)+1.37)**2+(z-3.18)**2 < 2.70**2)
    def pane(points,c):
        if all(inside(x,z) for x,z in points):a.face([(x,.095,z) for x,z in points],c,True)
    for row in range(17):
        for col in range(9):
            x=(col-4)*.335+(.168 if row%2 else 0);z=.91+row*.277
            radius=math.hypot(x,(z-3.87)*.98)
            if radius<.54:color=rng.choice([(187,148,70),(191,162,93),(163,90,75)])
            elif radius<.82:color=rng.choice([(112,146,142),(85,113,142)])
            elif abs(x)<.50 and z<2.55:color=rng.choice([(108,69,85),(169,100,76),(119,90,107)])
            else:color=rng.choice([(68,95,121),(81,112,139),(91,130,131),(104,126,141)])
            points=[(x,z-.258),(x+.162,z),(x,z+.258),(x-.162,z)]
            pane(points,color)
    for x in [-.70,.70]:
        a.beam((x,-.045,.88),(x,-.045,3.17),.045,.071,iron)
    # Raised bronze floral boss at centre.
    a.tube((0,.10,3.91),(0,-.12,3.91),.124,.124,gold,10)

def altar(a):
    for z,w,d,h,c in [(0,3.53,1.61,.15,shadow),(.15,3.20,1.36,.14,stone),(.29,2.75,1.08,.18,edge)]:
        a.box(0,.0,z,w,d,h,c,.13)
    for x in [-.98,.96]:
        a.box(x,.04,.46,.56,.76,.60,shadow);a.box(x,0,.92,.68,.85,.11,edge)
        for dx in [-.14,.12]:a.beam((x+dx,-.34,.48),(x+dx,-.34,.96),.066,.074,stone)
    a.box(0,-.01,1.02,3.04,1.18,.24,tone(stone,1.08),.11)
    a.face([(-.51,-.65,1.265),(.66,-.65,1.265),(.66,.52,1.265),(-.51,.52,1.265)],cloth)
    a.face([(-.51,-.65,1.27),(.66,-.65,1.27),(.66,-.67,.59),(.43,-.68,.64),(.30,-.68,.51),(.10,-.67,.55),(-.17,-.66,.58),(-.51,-.66,.56)],tone(cloth,.88))
    for x in [-.43,.57]:
        a.face([(x,-.676,.60),(x+.033,-.676,.60),(x+.033,-.676,1.25),(x,-.676,1.25)],gold)
    a.lathe(.04,-.02,[(.21,1.27),(.16,1.31),(.065,1.36),(.09,1.48),(.21,1.55),(.29,1.70),(.29,1.75)],(150,130,83))
    candles(a,.97,.10,1.26,.76)

def candles(a,x=0,y=0,z=0,scale=1):
    a.lathe(x,y,[(.29*scale,z),(.28*scale,z+.07*scale),(.20*scale,z+.11*scale)],(113,102,78),10)
    for dx,dy,h,s in [(-.125,-.035,.39,.065),(.032,.085,.52,.065),(.145,-.075,.30,.052)]:
        x1=x+dx*scale;y1=y+dy*scale;base=z+.10*scale;h*=scale
        a.lathe(x1,y1,[(s*scale,base),(s*scale,base+h*.89),(s*.93*scale,base+h)],(205,180,125),8)
        a.tube((x1,y1,base+h),(x1+.018*scale,y1,base+h+.105*scale),.031*scale,.004,(242,171,63),6)
        a.face([(x1-.024*scale,y1-.013,base+h),(x1+.026*scale,y1-.01,base+h),(x1+.017*scale,y1,base+h+.112*scale)],(255,215,112),True)
    if scale==1:
        for i in range(4):
            r=rng.uniform(.22,.27);t=rng.uniform(0,tau);a.stone(x+math.cos(t)*r,y+math.sin(t)*r,z,.057,.04,stone)

def pier(a):
    pillar(a,0,0,1.45)
    for x,y,z,rad in [(-.15,.07,1.41,.18),(.09,.07,1.43,.18),(.33,.31,0,.23),(-.35,-.22,0,.21)]:
        a.stone(x,y,z,rad,.25,stone)

def chancel_wall(a):
    for course in range(4):
        x=-1.65;count=4 if course%2==0 else 5
        widths=[rng.uniform(.76,1.20) for _ in range(count)];ratio=3.3/sum(widths)
        for n,w in enumerate(widths):
            w*=ratio
            if not (course==3 and n in [1,count-1]):
                a.box(x+w*.50,.0,course*.245,w*.996,.63+rng.uniform(-.04,.04),.263,tone(stone,.83,.14),.061)
            x+=w

builders={'camp-tent':tent,'camp-stall':stall,'camp-fence':fence,'camp-firepit':firepit,'chapel-window':window,'chapel-arch':broken_arch,'chapel-altar':altar,'chapel-candles':candles,'chapel-pier':pier,'chapel-wall':chancel_wall}
obs=[]
for name,build in builders.items():
    obj=Asset(name);build(obj);obs.append(obj.output())
for i,o in enumerate(obs):o.location=((i%5-2)*4.4,i//5*5.5,0)
bpy.ops.object.select_all(action='DESELECT')
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.shading.color_type='VERTEX'
        area.spaces.active.region_3d.view_distance=20
bpy.ops.wm.save_as_mainfile(filepath=str(root/'modeling'/'chapter-architecture.blend'))
