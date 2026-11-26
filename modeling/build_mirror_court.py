"""Blender 4.5. Rebuild the rain court's bronze mirror, broken loggia, and font."""
from pathlib import Path
from math import sin,cos,pi,sqrt
import random
import bpy
from mathutils import Vector

root=Path(__file__).resolve().parent.parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
rng=random.Random(9287);tau=pi*2
gold=(176,139,74);bright=(210,173,96);bronze=(132,108,66);patina=(96,117,101)
slate=(93,111,124);grit=(120,134,139);rim=(149,150,137);dark=(73,89,100)

def color(base,mean=1,jitter=.063):
    f=mean*rng.uniform(1-jitter,1+jitter)
    return tuple(max(0,min(255,int(q*f))) for q in base)

material=bpy.data.materials.new('Rain-darkened patina')
material.use_nodes=True
node=next(n for n in material.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
node.inputs['Roughness'].default_value=.74
paint=material.node_tree.nodes.new('ShaderNodeVertexColor');paint.layer_name='Enamel'
material.node_tree.links.new(paint.outputs['Color'],node.inputs['Base Color'])

class Mesh:
    def __init__(self,name):
        self.name=name;self.v=[];self.f=[];self.colors=[]
    def poly(self,pts,col):
        n=len(self.v);self.v.extend(tuple(p) for p in pts);self.f.append(tuple(range(n,len(self.v))));self.colors.append(col)
    def connect(self,rings,col,end=True):
        for a,b in zip(rings,rings[1:]):
            for i in range(len(a)):
                j=(i+1)%len(a);self.poly([a[i],a[j],b[j],b[i]],color(col))
        if end:self.poly(rings[0][::-1],color(col,.89));self.poly(rings[-1],color(col,1.04))
    def cyl(self,x,y,rings,col,n=10,phase=0):
        self.connect([[(x+r*cos(tau*j/n+phase),y+r*sin(tau*j/n+phase),z) for j in range(n)] for r,z in rings],col)
    def stone(self,x,y,z,w,d,h,col):
        hx=w/2;hy=d/2;c=min(.075,h*.30,min(w,d)*.16)
        outline=[(hx-c,hy),(-hx+c,hy),(-hx,hy-c),(-hx,-hy+c),(-hx+c,-hy),(hx-c,-hy),(hx,-hy+c),(hx,hy-c)]
        self.connect([[(x+u*s,y+v*s,z+zz) for u,v in outline] for s,zz in [(.96,0),(1,c),(1,h-c),(.955,h)]],col)
    def pipe(self,path,r,col,n=7,r2=None):
        rings=[];last=None
        for k,p in enumerate(path):
            pt=Vector(p);d=(Vector(path[min(k+1,len(path)-1)])-Vector(path[max(k-1,0)])).normalized()
            if last is None:
                ref=Vector((0,1,0)) if abs(d.y)<.92 else Vector((0,0,1));u=ref.cross(d).normalized()
            else:u=(last-d*d.dot(last)).normalized()
            v=d.cross(u);last=u
            radius=r if r2 is None else r+(r2-r)*k/(len(path)-1)
            rings.append([pt+radius*(u*cos(tau*j/n)+v*sin(tau*j/n)) for j in range(n)])
        self.connect(rings,col)
    def export(self):
        m=bpy.data.meshes.new(self.name);m.from_pydata(self.v,[],self.f);m.materials.append(material);m.update()
        attr=m.color_attributes.new(name='Enamel',type='BYTE_COLOR',domain='CORNER')
        for face,col in zip(m.polygons,self.colors):
            rgba=tuple(v/255 for v in col)+(1,)
            for loop in face.loop_indices:attr.data[loop].color_srgb=rgba
        m.color_attributes.active_color=attr
        obj=bpy.data.objects.new(self.name,m);bpy.context.collection.objects.link(obj)
        bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
        bpy.ops.export_scene.gltf(filepath=str(root/'dist'/'assets'/(self.name+'.glb')),export_format='GLB',use_selection=True,export_yup=True,export_vertex_color='MATERIAL')
        return obj

def mirror(m):
    m.cyl(0,0,[(.73,0),(.79,.07),(.78,.15),(.67,.19),(.63,.25),(.61,.43),(.66,.48),(.66,.56),(.57,.60)],grit,8,pi/8)
    m.cyl(0,0,[(.635,.42),(.67,.455),(.669,.481)],bronze,8,pi/8)
    # A pair of curled brass trunnions suspend the oval; the gold bezel stands clear of the supports.
    for side in [-1,1]:
        m.cyl(side*.46,0,[(.15,.59),(.127,.65),(.09,.73)],gold,8)
        m.pipe([(side*.46,0,.70),(side*.55,.021,1.04),(side*.76,.02,1.25),(side*.82,.02,1.62),(side*.76,.015,1.74)],.074,bronze,7,.045)
        m.pipe([(side*.83,.01,1.62),(side*.61,.01,1.62)],.083,gold,8)
        m.pipe([(side*.59,.02,1.02),(side*.72,-.08,1.11),(side*.79,-.065,1.21)],.036,patina,6,.012)
    zc=1.68;hw=.63;hh=.82;n=24
    for rr,thick,yy,col in [(1.04,.074,0,bronze),(.985,.052,-.050,bright),(1.065,.036,.006,gold),(.94,.028,-.065,gold)]:
        rings=[]
        for k in range(n+1):
            a=k*tau/n;rings.append([((hw*rr+thick*cos(j*tau/6))*cos(a),yy+thick*sin(j*tau/6),zc+(hh*rr+thick*cos(j*tau/6))*sin(a)) for j in range(6)])
        m.connect(rings,col,False)
    # Faceted bronze mirror, with a soft horizon and a few angular pane highlights. Both sides are finished.
    size=.927
    outline=[(hw*size*cos(i*tau/n),zc+hh*size*sin(i*tau/n)) for i in range(n)]
    for side in [-1,1]:
        for k in range(n):
            a=outline[k];b=outline[(k+1)%n];mid=(a[1]+b[1])/2
            shade=(155,155,115) if mid>zc+.28 else (117,137,126) if mid>zc else (94,110,105)
            m.poly([(0,side*.072,zc),(a[0],side*.059,a[1]),(b[0],side*.059,b[1])],color(shade,1,.05))
        for coords,c in [([(-.50,-.19),(-.22,-.13),(.24,.34),(.25,.46)],(155,164,140)),([(-.27,-.49),(-.13,-.44),(.43,.12),(.42,.21)],(137,152,140))]:
            m.poly([(x,side*.074,zc+h) for x,h in coords],c)
    for k in range(16):
        a=tau*k/16
        m.pipe([(hw*1.03*cos(a),-.076,zc+hh*1.025*sin(a)),(hw*1.03*cos(a),-.090,zc+hh*1.025*sin(a))],.026,bright,5)
    for x,z,dx,dz in [(0,2.53,0,.21),(-.31,2.43,-.08,.17),(.31,2.43,.08,.17)]:
        m.pipe([(x,-.01,z),(x+dx,-.012,z+dz)],.062,gold,5,.004)
    if m.name=='court-cracked-mirror':
        # The inactive ceremonial mirror broke through the gold foil down to black backing.
        for trace,width in [
            ([(-.11,2.41),(-.043,2.17),(-.128,1.98),(.025,1.76),(-.034,1.56),(.15,1.32),(.108,1.11),(.23,.993)],.031),
            ([(.025,1.76),(.253,1.81),(.316,1.92),(.51,2.045)],.022),
            ([(-.034,1.56),(-.212,1.61),(-.346,1.48),(-.495,1.43)],.020)]:
            for (ax,az),(bx,bz) in zip(trace,trace[1:]):
                m.poly([(ax-width,-.084,az),(ax+width*.48,-.084,az),(bx+width*.53,-.084,bz),(bx-width*.80,-.084,bz)],(40,54,58))
                m.poly([(ax+width*.48,-.085,az),(ax+width*.76,-.085,az),(bx+width*.80,-.085,bz),(bx+width*.53,-.085,bz)],(205,184,125))
        for a,b,c in [[(-.35,.18),(-.18,.36),(-.24,.12)],[(.20,-.13),(.45,.06),(.35,-.17)]]:
            m.poly([(x,-.082,zc+z) for x,z in [a,b,c]],(83,87,84))

def loggia(m):
    # Open paired bays; only one arch retains all its voussoirs.
    for xx,cap in [(-2.42,2.29),(0,2.30),(2.42,1.43)]:
        m.stone(xx,0,0,.75,.69,.20,dark)
        m.stone(xx,0,.18,.66,.61,.16,grit)
        m.cyl(xx,0,[(.295,.33),(.26,.48),(.215,.55),(.215,cap-.12),(.28,cap-.04),(.31,cap+.035)],grit,8,pi/8)
        for k in range(4):
            t=k*pi/2+pi/4;m.pipe([(xx+.194*cos(t),.194*sin(t),.56),(xx+.194*cos(t),.194*sin(t),cap-.14)],.042,slate,6)
        m.stone(xx,0,cap+.02,.68,.62,.12,rim)
    for center,damaged in [(-1.21,False),(1.21,True)]:
        for k in range(13):
            if damaged and k<9:continue
            a=k*pi/13;b=(k+1)*pi/13
            pts=[(center+rad*cos(t),2.43+rad*sin(t)*.89) for rad,t in [(1.02,a),(1.02,b),(1.34,b),(1.34,a)]]
            m.connect([[(x,y,z) for x,z in pts] for y in [.28,-.241,-.286]],color(grit,1,.14))
        if not damaged:
            for yy in [-.27,.26]:
                path=[(center+1.365*cos(k*pi/15),yy,2.43+1.365*.89*sin(k*pi/15)) for k in range(16)]
                m.pipe(path,.047,bronze,5)
    for k in range(5):
        x=-2.40+k*.63;m.stone(x,0,3.15,.64,.47,.21,color(slate,1,.12))
        if k<3:m.stone(x,0,3.35,.63,.49,.14,color(rim,1,.10))
    for i in range(13):
        x=rng.uniform(1.34,2.7);y=rng.uniform(-.57,.64);s=rng.uniform(.09,.26)
        m.stone(x,y,0,s*1.44,s,s*.70,color(grit,1,.14))

def font(m):
    m.cyl(0,0,[(.32,0),(.36,.07),(.35,.12),(.22,.16),(.16,.34),(.17,.42),(.37,.53),(.43,.65),(.42,.72),(.36,.76)],slate,12)
    m.cyl(0,0,[(.428,.64),(.438,.665),(.426,.703)],bronze,12)
    m.cyl(0,0,[(.357,.753),(.32,.761),(.16,.771)],(92,130,138),12)
    for a in range(6):
        ang=tau*a/6;m.pipe([(.17*cos(ang),.17*sin(ang),.39),(.28*cos(ang),.28*sin(ang),.50),(.38*cos(ang),.38*sin(ang),.60)],.030,patina,6)

obs=[]
for name,func in [('court-mirror',mirror),('court-arcade',loggia),('court-urn',font),('court-cracked-mirror',mirror)]:
    mesh=Mesh(name);func(mesh);obs.append(mesh.export())
for o,loc in zip(obs,[(-3.0,0,0),(1.45,.80,0),(4.8,-1.,0),(-4.9,.62,0)]):o.location=loc
bpy.ops.object.select_all(action='DESELECT')
for a in bpy.context.screen.areas:
    if a.type=='VIEW_3D':
        a.spaces.active.shading.color_type='VERTEX';a.spaces.active.region_3d.view_distance=10.2
bpy.ops.wm.save_as_mainfile(filepath=str(root/'modeling'/'mirror-court.blend'))
