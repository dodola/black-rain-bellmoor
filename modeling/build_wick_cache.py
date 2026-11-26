"""Blender 4.5 source for the fallen lamplighter's case and its collectible wick."""
import math
import random
from pathlib import Path
import bpy
from mathutils import Matrix, Vector

root=Path(__file__).resolve().parent.parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
rng=random.Random(11239)
tau=2*math.pi

def shade(col,f=1,j=.055):
    k=f*rng.uniform(1-j,1+j)
    return tuple(min(255,max(0,round(x*k))) for x in col)

mat=bpy.data.materials.new('Oxidised copper, worn timber and cord');mat.use_nodes=True
bs=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
bs.inputs['Roughness'].default_value=.77
colors=mat.node_tree.nodes.new('ShaderNodeVertexColor');colors.layer_name='Paint'
mat.node_tree.links.new(colors.outputs['Color'],bs.inputs['Base Color'])

class Part:
    def __init__(self,name):
        self.name=name;self.verts=[];self.faces=[];self.colors=[];self.frame=Matrix.Identity(4)
    def face(self,points,col):
        start=len(self.verts);self.verts.extend(tuple(self.frame@Vector(pt)) for pt in points)
        self.faces.append(list(range(start,len(self.verts))));self.colors.append(col)
    def rings(self,rings,col):
        for a,b in zip(rings,rings[1:]):
            for i in range(len(a)):
                nxt=(i+1)%len(a)
                self.face([a[i],a[nxt],b[nxt],b[i]],shade(col))
        self.face(rings[0][::-1],shade(col,.83));self.face(rings[-1],shade(col,1.08))
    def box(self,x,y,z,w,d,h,col):
        a=w*.5;b=d*.5;cut=min(a,b)*.19
        xy=[(a-cut,b),(-a+cut,b),(-a,b-cut),(-a,-b+cut),(-a+cut,-b),(a-cut,-b),(a,-b+cut),(a,b-cut)]
        bevel=min(w,d,h)*.16
        self.rings([[(x+u*f,y+v*f,z+s) for u,v in xy] for s,f in [(0,.957),(bevel,1),(h-bevel,1),(h,.957)]],col)
    def pipe(self,path,r,col,sides=6):
        rings=[];prev=None
        for i,point in enumerate(path):
            p=Vector(point);axis=(Vector(path[min(len(path)-1,i+1)])-Vector(path[max(0,i-1)])).normalized()
            if prev is None:
                ref=Vector((0,1,0)) if abs(axis.y)<.90 else Vector((0,0,1));u=ref.cross(axis).normalized()
            else:u=(prev-axis*axis.dot(prev)).normalized()
            v=axis.cross(u);prev=u
            rings.append([p+r*(math.cos(tau*j/sides)*u+math.sin(tau*j/sides)*v) for j in range(sides)])
        self.rings(rings,col)
    def mesh(self,parent=None):
        mesh=bpy.data.meshes.new(self.name);mesh.from_pydata(self.verts,[],self.faces);mesh.materials.append(mat);mesh.update()
        paint=mesh.color_attributes.new(name='Paint',type='BYTE_COLOR',domain='CORNER')
        for poly,color in zip(mesh.polygons,self.colors):
            rgba=(*[c/255 for c in color],1.)
            for i in poly.loop_indices:paint.data[i].color_srgb=rgba
        mesh.color_attributes.active_color=paint
        ob=bpy.data.objects.new(self.name,mesh);bpy.context.collection.objects.link(ob);ob.parent=parent;return ob

oak=(112,77,50);ash=(141,111,75);brass=(153,126,73);patina=(92,108,88);iron=(73,68,59)
chest=Part('SpilledLanternCase')
# Tip the open case on one front corner; its inner slats and caps remain readable from above.
chest.frame=Matrix.Translation(Vector((-.16,.055,.102)))@Matrix.Rotation(math.radians(11),4,'Z')@Matrix.Rotation(math.radians(-16),4,'X')
for i in range(5):
    chest.box(-.32+i*.16,0,.0,.155,.47,.042,shade(oak,.94,.15))
for h in [0,.135,.27]:
    for s in [-1,1]:
        chest.box(s*.396,0,h,.044,.52,.129,shade(oak,.99,.16))
    chest.box(0,.246,h,.825,.044,.128,shade(oak,.95,.13))
    if h<.20: chest.box(0,-.247,h,.825,.039,.128,shade(oak,.99,.12))
for x in [-.325,.325]:
    chest.box(x,-.267,.007,.066,.029,.259,patina)
    chest.box(x,.255,.004,.065,.035,.387,patina)
    for z in [.050,.214]:chest.pipe([(x,-.282,z),(x,-.29,z)],.012,brass,7)
for side in [-1,1]:
    chest.box(side*.395,0,.393,.060,.53,.029,shade(ash,1.06))
chest.box(0,-.268,.116,.090,.035,.118,brass)
chest.box(0,-.290,.153,.021,.008,.037,iron)
# Open lid, with split boards, field-repaired straps and bright hinges.
chest.frame=chest.frame@Matrix.Translation(Vector((0,.245,.409)))@Matrix.Rotation(math.radians(32),4,'X')
for i in range(4):
    chest.box(0,.058+i*.107,0,.822,.105,.031,shade(ash,.91,.15))
for x in [-.321,.322]:
    chest.box(x,.208,.031,.048,.429,.012,patina)
    chest.pipe([(x-.045,-.012,.025),(x+.045,-.012,.025)],.022,brass)
for j in range(11):
    x=rng.uniform(-.35,.24);y=rng.uniform(.035,.40)
    chest.face([(x,y,.034),(x+rng.uniform(.045,.12),y+.002,.034),(x+.027,y+.006,.034)],shade(oak,.79))
chest.mesh()

group=bpy.data.objects.new('WickBundle',None);bpy.context.collection.objects.link(group)
group.empty_display_type='PLAIN_AXES';group.empty_display_size=.14
wick=Part('CopperBoundWick')
# The axis lies across the open mouth of the box, with the cut end turned toward the camera.
wick.frame=Matrix.Translation(Vector((.337,-.17,.212)))@Matrix.Rotation(math.radians(28),4,'Z')@Matrix.Rotation(math.radians(8),4,'Y')
def spoolring(xx,r):
    return [(xx,r*math.sin(tau*i/16),r*math.cos(tau*i/16)) for i in range(16)]
for side in [-1,1]:
    wick.rings([spoolring(side*.189,.165),spoolring(side*.193,.193),spoolring(side*.207,.193),spoolring(side*.214,.163)],shade(ash,1.16))
    wick.rings([spoolring(side*.215,.058),spoolring(side*.222,.050)],brass)
    wick.rings([spoolring(side*.223,.023),spoolring(side*.224,.021)],iron)
wick.rings([spoolring(-.189,.154),spoolring(.189,.154)],(159,113,56))
# Six raised turns of a single copper-bound wick. Large stepped ridges stay distinct at game scale.
helix=[]
steps=84
for i in range(steps+1):
    t=i/steps;a=t*tau*6+.22
    helix.append((-.174+t*.349,.154*math.sin(a),.154*math.cos(a)))
wick.pipe(helix,.027,(210,151,68),7)
for j in range(5):
    start=10+j*14
    wick.pipe([(u,v+.001,h+.019) for u,v,h in helix[start:start+3]],.011,(232,184,96),5)
wick.frame=Matrix.Identity(4)
wick.pipe([(.43,-.19,.15),(.52,-.29,.105),(.51,-.363,.039),(.395,-.415,.022),(.25,-.459,.018),(.176,-.458,.022),(.133,-.428,.020)],.015,(186,130,59),6)
wick.pipe([(.145,-.43,.020),(.112,-.411,.017),(.09,-.414,.014)],.008,(223,180,100),5)
wick.mesh(group)

# Rest the lowest wooden corner on the ground and preserve the mesh origins when exporting.
for ob in bpy.context.scene.objects:
    if ob.type=='MESH':
        for vertex in ob.data.vertices:
            vertex.co.x*=.93
            vertex.co.y*=.91
            vertex.co.z=max(0.,vertex.co.z-(.023 if ob.name=='SpilledLanternCase' else 0))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=str(root/'dist'/'assets'/'wick-cache.glb'),export_format='GLB',export_yup=True,export_vertex_color='MATERIAL')
bpy.ops.object.select_all(action='DESELECT')
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.shading.color_type='VERTEX';area.spaces.active.region_3d.view_distance=2.4
bpy.ops.wm.save_as_mainfile(filepath=str(root/'modeling'/'wick-cache.blend'))
