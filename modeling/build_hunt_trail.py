"""Blender 4.5 source for the eastern hunting trail. Axes are Z-up here, Y-up in GLB."""
from math import pi, sin, cos, radians
from pathlib import Path
import random
import bpy
from mathutils import Vector, Matrix

root=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
rng=random.Random(91729);tau=pi*2
wood=(111,88,65);pale=(151,129,93);iron=(100,111,111);edge=(158,163,150)
rust=(130,83,59);bronze=(151,128,78);brass=(184,151,86);rope=(140,117,83)

def shade(rgb,f=1,j=.065):
    n=f*rng.uniform(1-j,1+j)
    return tuple(min(255,max(0,round(v*n))) for v in rgb)

mat=bpy.data.materials.new('Hand-painted weathering')
mat.use_nodes=True
principled=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
principled.inputs['Roughness'].default_value=.84
vertex=mat.node_tree.nodes.new('ShaderNodeVertexColor');vertex.layer_name='Pigment'
mat.node_tree.links.new(vertex.outputs['Color'],principled.inputs['Base Color'])

class Part:
    def __init__(self,name):
        self.name=name;self.vertices=[];self.faces=[];self.colors=[];self.frame=Matrix.Identity(4)
    def face(self,points,col):
        start=len(self.vertices)
        self.vertices.extend(tuple(self.frame@Vector(v)) for v in points)
        self.faces.append(tuple(range(start,len(self.vertices))));self.colors.append(col)
    def bands(self,rings,col,cap=True):
        for b,c in zip(rings,rings[1:]):
            for i in range(len(b)):
                j=(i+1)%len(b);self.face([b[i],b[j],c[j],c[i]],shade(col))
        if cap:self.face(rings[0][::-1],shade(col,.88));self.face(rings[-1],shade(col,1.06))
    def stem(self,path,rads,col,sides=7):
        rings=[];last=None
        for i,pp in enumerate(path):
            p=Vector(pp);d=(Vector(path[min(i+1,len(path)-1)])-Vector(path[max(i-1,0)])).normalized()
            if last is None:
                ref=Vector((0,1,0)) if abs(d.y)<.93 else Vector((0,0,1))
                u=ref.cross(d).normalized()
            else:u=(last-d*d.dot(last)).normalized()
            v=d.cross(u);last=u
            rings.append([p+rads[i]*(cos(k*tau/sides)*u+sin(k*tau/sides)*v) for k in range(sides)])
        self.bands(rings,col)
    def rod(self,a,b,r,col,n=7,r2=None):
        self.stem([a,b],[r,r if r2 is None else r2],col,n)
    def lathe(self,x,y,rz,col,n=12):
        self.bands([[(x+r*cos(k*tau/n),y+r*sin(k*tau/n),z) for k in range(n)] for r,z in rz],col)
    def finish(self):
        mesh=bpy.data.meshes.new(self.name);mesh.from_pydata(self.vertices,[],self.faces);mesh.materials.append(mat);mesh.update()
        attr=mesh.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='CORNER')
        for poly,c in zip(mesh.polygons,self.colors):
            rgba=tuple(q/255 for q in c)+(1.,)
            for i in poly.loop_indices:attr.data[i].color_srgb=rgba
        mesh.color_attributes.active_color=attr
        ob=bpy.data.objects.new(self.name,mesh);bpy.context.collection.objects.link(ob)
        bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob
        bpy.ops.export_scene.gltf(filepath=str(root/'dist'/'assets'/(self.name+'.glb')),export_format='GLB',use_selection=True,export_yup=True,export_vertex_color='MATERIAL')
        return ob

def shield(m):
    # Its large broken kite outline and bull's-eye boss remain legible from the isometric camera.
    m.frame=Matrix.Translation(Vector((0,0,.388)))@Matrix.Rotation(radians(-65),4,'X')@Matrix.Rotation(radians(-9),4,'Y')
    outline=[(-.035,-.72),(.245,-.46),(.456,-.15),(.508,.24),(.464,.43),(.277,.547),(-.07,.604),(-.30,.545),(-.48,.401),(-.506,.275),(-.441,.187),(-.509,.147),(-.49,-.09),(-.335,-.399)]
    def ring(s,y):return [(x*s,y+.062*abs(x/.51),z*s) for x,z in outline]
    m.bands([ring(.94,.064),ring(1.0,.029),ring(1.,-.038),ring(.93,-.047)],iron,False)
    m.face(ring(.94,.064)[::-1],wood)
    for i in range(len(outline)):
        pt=outline[i];nxt=outline[(i+1)%len(outline)]
        c=(94,103,85) if (pt[0]+nxt[0])*.50<-.06 else (127,69,53)
        m.face([(.0,-.124,-.02),(pt[0]*.936,-.046+.062*abs(pt[0]/.51),pt[1]*.936),(nxt[0]*.936,-.046+.062*abs(nxt[0]/.51),nxt[1]*.936)],shade(c,1,.085))
    # Bladed, diagonally split field. Flat-painted chevrons mark old hunting equipment.
    for pts in [[(-.28,-.22),(-.22,-.25),(-.047,.04),(-.09,.11)],[(-.09,.11),(-.047,.04),(.23,.32),(.18,.35)],[(-.03,.09),(.085,.10),(.215,.15),(.25,.20),(.062,.144)]]:
        m.face([(x,-.128+.115*abs(x/.51),z) for x,z in pts],(176,148,99))
    # Low beaten iron dome, bronze collar, and a pale dent.
    for rr,yy,col in [(.160,-.130,bronze),(.141,-.148,iron)]:
        m.bands([[(rr*sc*cos(k*tau/12),y,.015+rr*sc*sin(k*tau/12)) for k in range(12)] for sc,y in [(1,yy),(.98,yy-.018),(.82,yy-.052),(.46,yy-.087)]],col)
    for x,z in outline[1::2]:
        m.rod((x*.967,-.044+.06*abs(x/.51),z*.966),(x*.967,-.058+.06*abs(x/.51),z*.966),.018,shade(edge,1.03),6)
    for i in range(9):
        x=rng.uniform(-.32,.35);z=rng.uniform(-.25,.38)
        m.face([(x,-.129+.113*abs(x/.51),z),(x+.065,-.124+.113*abs((x+.065)/.51),z+.058),(x+.048,-.127+.113*abs((x+.048)/.51),z+.038)],shade(pale,1,.13))
    m.frame=Matrix.Identity(4)
    m.stem([(-.38,-.17,.06),(-.54,-.21,.022),(-.64,-.11,.017),(-.72,-.14,.009)],[.034,.033,.029,.020],(102,76,54),5)
    for x,y in [(-.19,.04),(.24,-.06)]:
        m.lathe(x,y,[(.13,0),(.15,.051),(.124,.12),(.06,.17)],(98,99,84),6)

def stake(m):
    # An intentionally single leaning shaft contrasts with the intact two-upright shrine.
    path=[(-.09,.0,0),(-.045,.01,.28),(.026,.045,.81),(.038,.02,1.31),(.102,.043,1.91),(.173,-.014,2.32),(.19,-.04,2.49)]
    m.stem(path,[.225,.205,.162,.149,.124,.096,.082],wood,8)
    for i in range(6):
        a=tau*i/6;rr=.074
        bx=.19+cos(a)*rr;by=-.04+sin(a)*rr
        m.stem([(bx,by,2.41),(bx+.022,by,2.52),(bx+.048,by+.013,2.53+rng.uniform(.07,.21))],[.042,.030,.004],shade(pale,1,.13),4)
    for z,x in [(.45,-.02),(.52,-.005),(1.80,.08),(1.91,.098)]:
        rr=.164 if z<1 else .131
        m.lathe(x,.028,[(rr,z),(rr+ .012,z+.025),(rr,z+.047)],iron,9)
    m.stem([(.102,.042,1.91),(.29,.046,2.04),(.62,.038,2.12),(.83,.0,2.18)],[.15,.087,.075,.035],shade(wood,1.18),7)
    m.stem([(.02,.04,1.43),(.32,.035,1.69),(.56,.042,2.077)],[.088,.074,.058],shade(wood,1.12),6)
    for k in range(3):
        y=.02;cx=.63; z=2.059-k*.094
        trace=[(cx+cos(tau*j/8)*(.041 if k%2==0 else .019),y+cos(tau*j/8)*(.012 if k%2==0 else .024),z+sin(tau*j/8)*.066) for j in range(9)]
        m.stem(trace,[.013]*9,iron,5)
    m.lathe(.628,.02,[(.248,1.20),(.277,1.236),(.261,1.276),(.20,1.35),(.148,1.53),(.126,1.61),(.096,1.653),(.056,1.676)],(174,144,83),12)
    m.lathe(.628,.02,[(.264,1.265),(.272,1.279),(.25,1.299)],(204,171,100),12)
    m.rod((.628,.02,1.665),(.63,.02,1.815),.028,iron,7);m.rod((.63,.02,1.16),(.63,.02,1.24),.043,iron,7)
    # Frayed long pennant. Two warm strips sway out from the shaft instead of merging into its silhouette.
    for xoff,wide,zoff in [(0,.102,0),(.065,.056,-.02)]:
        path=[(-.02+xoff,-.109,1.90+zoff),(-.12+xoff,-.148,1.73+zoff),(-.32+xoff,-.102,1.61+zoff),(-.42+xoff,-.156,1.48+zoff),(-.47+xoff,-.18,1.29+zoff),(-.60+xoff,-.17,1.20+zoff)]
        for i,(a,b) in enumerate(zip(path,path[1:])):
            w=wide if i<4 else wide*.63
            m.face([a,(a[0]+w,a[1]-.002,a[2]+.028),(b[0]+w*.67,b[1]-.002,b[2]+.045),b],shade((160,84,53),1.07 if i%2==0 else .89))
    for sg in [-1,1]:
        m.stem([(sg*.33,-.13,.02),(sg*.19,-.08,.15),(-.018,0,.62)],[.067,.071,.045],shade(wood,.83),6)
    for x,y,s in [(-.30,.07,.17),(.22,.15,.13),(.28,-.115,.10),(-.18,-.19,.085),(-.32,-.063,.088)]:
        m.lathe(x,y,[(s*.91,0),(s,.033),(s*.83,s*.61),(s*.41,s*.83)],(113,116,96),7)

observed=[]
for name,fn in [('hunt-shield',shield),('hunt-stake',stake)]:
    p=Part(name);fn(p)
    low=min(v[2] for v in p.vertices);p.vertices=[(x,y,z-low) for x,y,z in p.vertices]
    observed.append(p.finish())
observed[0].location.x=-1.3;observed[1].location.x=1.1
bpy.ops.object.select_all(action='DESELECT')
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.shading.color_type='VERTEX'
        area.spaces.active.region_3d.view_distance=5.2
bpy.ops.wm.save_as_mainfile(filepath=str(root/'modeling'/'hunt-trail.blend'))
