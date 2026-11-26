"""Blender 4.5. Rebuild the broken bronze seal dropped by the bell hunter."""
from pathlib import Path
from math import sin,cos,pi,radians
import bpy
from mathutils import Matrix,Vector

root=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
verts=[];faces=[];colors=[]
frame=Matrix.Translation(Vector((.020,0,.247)))@Matrix.Rotation(radians(-43),4,'X')@Matrix.Rotation(radians(-9),4,'Y')

def face(points,col):
    n=len(verts);verts.extend(tuple(frame@Vector(v)) for v in points)
    faces.append(tuple(range(n,len(verts))));colors.append(col)

def tone(col,amt):
    return tuple(min(255,max(0,round(x*amt))) for x in col)

def rod(curve,widths,col,n=6):
    previous=None;rings=[]
    for i,p in enumerate(curve):
        axis=(Vector(curve[min(i+1,len(curve)-1)])-Vector(curve[max(0,i-1)])).normalized()
        if previous is None:
            reference=Vector((0,1,0)) if abs(axis.y)<.90 else Vector((0,0,1));u=reference.cross(axis).normalized()
        else:u=(previous-axis*previous.dot(axis)).normalized()
        v=axis.cross(u);previous=u
        rings.append([Vector(p)+widths[i]*(u*cos(2*pi*j/n)+v*sin(2*pi*j/n)) for j in range(n)])
    for a,b in zip(rings,rings[1:]):
        for i in range(n):
            j=(i+1)%n;face([a[i],a[j],b[j],b[i]],tone(col,.88+(i%3)*.08))
    face(rings[0][::-1],tone(col,.9));face(rings[-1],tone(col,1.09))

# Forged open ring, viewed three-quarters from above. Outer lands, narrow highlights,
# and a dark inside bevel remain distinct after the game's palette reduction.
profile=[(.226,.055),(.296,.062),(.327,.035),(.327,-.026),(.303,-.058),(.242,-.062),(.215,-.036),(.216,.029)]
band=[(134,95,57),(167,114,62),(132,94,60),(193,141,75),(197,149,82),(163,118,67),(104,92,68),(122,91,57)]
rings=[]
for k in range(28):
    a=radians(39+k*(302/27))
    ring=[]
    for j,(radius,y) in enumerate(profile):
        notch=(.026 if j in (2,3,4) else -.019) if k in (0,27) else 0
        angle=a+notch;rr=radius*(1+.014*sin(k*2.43+j*.075))
        ring.append((rr*cos(angle),y,rr*sin(angle)))
    rings.append(ring)
for k,(a,b) in enumerate(zip(rings,rings[1:])):
    for i in range(8):
        j=(i+1)%8;face([a[i],a[j],b[j],b[i]],tone(band[i],.952+.075*(.5+.5*sin(k*1.91+i*.28))))
for end in [rings[0],rings[-1]]:
    centre=sum((Vector(x) for x in end),Vector())/len(end)
    for i in range(8):
        face([end[i],end[(i+1)%8],centre],tone((191,137,77),.80+.17*(i%3)))
# Short stamped wedges alternate with pale bruises along the rim.
for deg in [65,86,114,142,174,216,243,280,312]:
    a=radians(deg)
    face([(r*cos(a+t),-.064,r*sin(a+t)) for r,t in [(.252,-.033),(.292,-.009),(.29,.023),(.267,.006)]],(104,89,61))
    face([(r*cos(a+t),-.065,r*sin(a+t)) for r,t in [(.255,-.031),(.278,-.022),(.293,-.005),(.278,-.012)]],(226,175,101))
# The old bell tongue hangs visibly in the open centre.
loop=[(-.034+.052*cos(j*2*pi/12),-.03,.195+.073*sin(j*2*pi/12)) for j in range(13)]
rod(loop,[.019]*len(loop),(121,101,66),5)
rod([(-.036,-.052,.139),(-.011,-.066,.091),(.019,-.076,.025),(.048,-.082,-.046),(.071,-.086,-.084)],
    [.037,.032,.031,.049,.062],(177,127,65),8)
rod([(.067,-.084,-.072),(.078,-.084,-.092),(.084,-.083,-.132),(.081,-.08,-.151)],
    [.064,.070,.050,.026],(207,155,79),9)
for y in [-.073,-.028]:
    rod([(-.219,y,.22),(-.226,y,.247),(-.204,y,.266)],[.024,.023,.020],(45,57,64),6)
# Wet, blue-black marked hide cords rest on the ground behind the propped ring.
loop_anchor=tuple(frame@Vector((-.216,-.028,.250)))
frame=Matrix.Identity(4)
cord=[loop_anchor,(-.268,.184,.318),(-.287,.199,.235),(-.339,.193,.145),(-.406,.132,.062),(-.413,.047,.032),(-.369,-.041,.026),(-.377,-.101,.026)]
rod(cord,[.036,.038,.037,.035,.032,.030,.026,.015],(60,75,80),7)
for i in [1,2,3,4,5]:
    a,b=Vector(cord[i]),Vector(cord[i+1])
    p=a.lerp(b,.61);v=Vector((.01,-.021,.018));offset=Vector((-.002,-.018,.013))
    face([p+offset-v,p+offset+v,p+offset+v+Vector((.010,-.009,.003)),p+offset-v+Vector((.008,-.009,0))],(107,121,119))
rod([(-.38,-.086,.027),(-.387,-.122,.022),(-.418,-.143,.015)],[.024,.022,.011],(134,107,69),6)

low=min(v[2] for v in verts);verts=[(x,y,z-low) for x,y,z in verts]
mesh=bpy.data.meshes.new('Broken copper ring, bell tongue and hide');mesh.from_pydata(verts,[],faces);mesh.update()
mat=bpy.data.materials.new('Painted copper and wet cord');mat.use_nodes=True
shader=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED');shader.inputs['Roughness'].default_value=.69
pigment=mat.node_tree.nodes.new('ShaderNodeVertexColor');pigment.layer_name='Pigment'
mat.node_tree.links.new(pigment.outputs['Color'],shader.inputs['Base Color']);mesh.materials.append(mat)
attr=mesh.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='CORNER')
for poly,c in zip(mesh.polygons,colors):
    rgba=tuple(v/255 for v in c)+(1,)
    for i in poly.loop_indices:attr.data[i].color_srgb=rgba
mesh.color_attributes.active_color=attr
obj=bpy.data.objects.new('HuntSeal',mesh);bpy.context.collection.objects.link(obj)
obj.select_set(True);bpy.context.view_layer.objects.active=obj
bpy.ops.export_scene.gltf(filepath=str(root/'dist'/'assets'/'hunt-seal.glb'),export_format='GLB',use_selection=True,export_yup=True,export_vertex_color='MATERIAL')
for a in bpy.context.screen.areas:
    if a.type=='VIEW_3D':
        a.spaces.active.shading.color_type='VERTEX';a.spaces.active.region_3d.view_distance=1.65
bpy.ops.wm.save_as_mainfile(filepath=str(root/'modeling'/'hunt-seal.blend'))
