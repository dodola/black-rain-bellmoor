"""Build and export the three Bellwether Moor characters with Blender 4.5+.

Usage: blender --background --python modeling/characters.py
Each joint is a mesh in its own pivot space. Models face Blender -Y (glTF +Z).
"""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector


HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode=True
sys.path.insert(0,str(HERE))
from character_motion import create_actions
DEST = HERE.parent / 'dist' / 'assets'
TAU = math.tau
STEEL = '#82919b'
EDGE = '#bfc7c2'
GUN = '#48515a'
DARK = '#22262b'
MAIL = '#454a4e'
LEATHER = '#574433'
BRASS = '#a07840'
GOLD = '#d1a153'
OX = '#873d3c'
VERD = '#57817d'
BRONZE = '#8c7351'
IRON = '#535c63'
RAG = '#606369'
RNG = random.Random(47)


def tint(color, mult=1.0):
    s = [int(color[i:i+2], 16) / 255 for i in (1, 3, 5)]
    return tuple((max(0, min(1, x * mult)) / 12.92 if x * mult < .04045
                  else ((min(1, x * mult) + .055) / 1.055) ** 2.4) for x in s) + (1,)


class Part:
    def __init__(self, name, pivot):
        self.name = name
        self.pivot = Vector(pivot)
        self.v = []
        self.faces = []
        self.colors = []
        self.children = []

    def joint(self,name,pivot):
        segment=Part(name,pivot)
        self.children.append(segment)
        return segment

    def split_mesh(self,name):
        """Retain this animated pivot while storing a replaceable costume below it."""
        child=self.joint(name,self.pivot)
        child.v,self.v=self.v,[]
        child.faces,self.faces=self.faces,[]
        child.colors,self.colors=self.colors,[]
        return child

    def solid(self, coords, faces, color, variation=.075):
        offset = len(self.v)
        self.v.extend(tuple(Vector(p) - self.pivot) for p in coords)
        for i, face in enumerate(faces):
            self.faces.append(tuple(offset + j for j in face))
            c = color if isinstance(color, str) else color[i % len(color)]
            self.colors.append(tint(c, 1 + RNG.uniform(-variation, variation)))

    def rings(self, rows, color, n=10, angle=0):
        # Each row is a horizontal cross section, bottom to top.
        v = [(x + rx*math.cos(angle+i*TAU/n), y + ry*math.sin(angle+i*TAU/n), z)
             for x,y,z,rx,ry in rows for i in range(n)]
        f = [tuple(reversed(range(n)))]
        for j in range(len(rows)-1):
            f.extend((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for i in range(n))
        f.append(tuple((len(rows)-1)*n+i for i in range(n)))
        self.solid(v,f,color)

    def axis(self,a,b,r1,r2,color,n=8):
        a,b = Vector(a), Vector(b)
        direction = (b-a).normalized()
        seed = Vector((0,0,1)) if abs(direction.z)<.86 else Vector((0,1,0))
        u = direction.cross(seed).normalized()
        v = direction.cross(u)
        pts = [p + r*(u*math.cos(i*TAU/n) + v*math.sin(i*TAU/n))
               for p,r in ((a,r1),(b,r2)) for i in range(n)]
        faces = [tuple(reversed(range(n))), tuple(range(n,2*n))]
        faces.extend((i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n))
        self.solid(pts,faces,color)

    def box(self,center,size,color):
        x,y,z = center
        a,b,c = (k/2 for k in size)
        pts=[(x+sx*a,y+sy*b,z+sz*c) for sx,sy,sz in
             ((-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1))]
        self.solid(pts,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],color)

    def instantiate(self,mat,parent):
        mesh=bpy.data.meshes.new(self.name+' • painted geometry')
        mesh.from_pydata(self.v, [], self.faces)
        mesh.update()
        colors=mesh.color_attributes.new(name='Paint',type='BYTE_COLOR',domain='CORNER')
        for poly,col in zip(mesh.polygons,self.colors):
            for loop in poly.loop_indices:
                colors.data[loop].color=col
        mesh.color_attributes.active_color=colors
        # Closed surfaces shade from the outside, including diamond-section blades.
        bm=bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
        bm.to_mesh(mesh)
        bm.free()
        obj=bpy.data.objects.new(self.name,mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent=parent
        obj.location=self.pivot
        obj.data.materials.append(mat)
        return obj


def profile(p,cx,cy,zbase,rows,color,n=10,angle=0):
    p.rings([(cx,cy,zbase+z,rx,ry) for z,rx,ry in rows],color,n,angle)


def clasp(p,x,y,z,size):
    p.axis((x,y,z),(x,y-.025,z),size,size*.93,BRASS,8)
    p.axis((x,y-.027,z),(x,y-.031,z),size*.58,size*.57,GOLD,8)


def tattered_cape(p, top, mid, bottom, color, facing_back=True):
    # A thick two-sided folded cloth sheet. Its vertical creases create bold,
    # readable stripes in the low-resolution orthographic camera.
    rows=[top,mid,bottom]
    v=[point for row in rows for point in row]
    n=len(top)
    sign=1 if facing_back else -1
    v.extend((x,y-sign*.017,z) for x,y,z in v[:])
    f=[]
    for j in range(2):
        for i in range(n-1):
            a=j*n+i
            f.extend(((a,a+1,a+n+1),(a,a+n+1,a+n)))
            f.extend(((3*n+a,3*n+a+n+1,3*n+a+1),(3*n+a,3*n+a+n,3*n+a+n+1)))
    for i in range(n-1):
        for j in (0,2*n):
            f.append((j+i,j+i+1,3*n+j+i+1,3*n+j+i))
    for j in range(2):
        for i in (0,n-1):
            k=j*n+i
            f.append((k,k+n,4*n+k,3*n+k))
    p.solid(v,f,color,.13)


def sword(p,x,y,z):
    # Wrist held low; sword extends forwards, away from the legs.
    h=Vector((x,y,z))
    d=Vector((-.34,-.66,-.34)).normalized()
    w=d.cross(Vector((0,0,1))).normalized()
    normal=w.cross(d).normalized()
    grip=h+d*.13
    p.axis(h-d*.1,grip,.024,.024,LEATHER)
    p.axis(h-d*.12,h-d*.104,.038,.034,BRASS)
    p.axis(grip-w*.135,grip+w*.135,.027,.023,BRASS)
    end=grip+d*.53
    p.joint('BladeBase',grip)
    p.joint('BladeTip',end+d*.13)
    p.joint('SwordBase',grip)
    p.joint('SwordTip',end+d*.13)
    p.solid([grip+w*.052,grip-w*.052,grip+normal*.019,grip-normal*.017,
             end+w*.034,end-w*.034,end+normal*.014,end-normal*.013,end+d*.13],
            [(0,2,6,4),(2,1,5,6),(1,3,7,5),(3,0,4,7),(4,6,8),(6,5,8),(5,7,8),(7,4,8),(0,3,1,2)],
            [EDGE,STEEL,GUN,STEEL,EDGE,STEEL,GUN,STEEL,GUN])


def make_hero():
    body=Part('Body',(0,0,.92))
    head=Part('Head',(0,0,1.40))
    # Segmented trousers, mail skirt and cupped steel cuirass.
    profile(body,0,0,0,[(.64,.26,.17),(.78,.24,.19),(.97,.21,.16)],MAIL)
    profile(body,0,0,0,[(.86,.245,.176),(.90,.24,.183),(.99,.245,.168)],LEATHER)
    profile(body,0,0,0,[(.99,.234,.168),(1.12,.285,.189),(1.29,.304,.185),(1.36,.22,.14)],STEEL,10,math.pi/10)
    profile(body,0,0,0,[(.975,.244,.173),(1.006,.244,.174)],GUN)
    body.box((0,-.18,.93),(.126,.035,.074),BRASS)
    body.box((0,-.201,.93),(.073,.012,.038),LEATHER)
    profile(body,0,0,0,[(1.30,.193,.12),(1.42,.14,.115)],MAIL)
    top=[(-.18,.115,1.33),(-.10,.157,1.34),(.02,.169,1.35),(.16,.15,1.34),(.24,.087,1.35),(.28,.01,1.31),(.275,-.08,1.28)]
    mids=[(-.14,.17,1.05),(-.075,.187,1.06),(.045,.23,1.04),(.18,.198,1.07),(.303,.162,1.03),(.349,.105,1.06),(.344,.023,1.01)]
    hem=[(-.11,.258,.64),(-.037,.236,.69),(.09,.288,.57),(.23,.244,.64),(.361,.23,.61),(.393,.17,.74),(.381,.122,.69)]
    tattered_cape(body.joint('Cape',(0,.125,1.30)),top,mids,hem,OX)
    # The left shoulder folds over the breast at the fastening. This red wedge
    # stays recognizable both from the front and from a high gameplay camera.
    tattered_cape(body,
        [(-.135,-.113,1.337),(.012,-.154,1.346),(.137,-.14,1.359),(.229,-.071,1.354),(.284,-.012,1.31)],
        [(-.096,-.159,1.297),(.024,-.19,1.302),(.132,-.197,1.288),(.235,-.164,1.301),(.301,-.080,1.25)],
        [(-.074,-.169,1.272),(.043,-.201,1.244),(.14,-.206,1.177),(.241,-.174,1.241),(.310,-.084,1.19)],
        '#93443f',False)
    for s in (-1,1):
        body.axis((s*.069,-.179,1.029),(s*.208,-.137,1.092),.007,.010,EDGE,5)
        for z in (1.041,1.084):
            clasp(body,s*.20,-.135,z,.012)
    # A few uneven cuts break up broad plate faces without texture blur.
    body.solid([(-.096,-.18,1.196),(-.027,-.198,1.132),(-.046,-.197,1.131)],
               [(0,1,2)],'#b1b7b0')
    clasp(body,.208,-.132,1.31,.054)
    body.axis((.21,-.14,1.31),(.015,-.177,1.21),.009,.009,BRASS,5)
    # A dark mail curtain shows distinctly below the brim.
    profile(head,0,-.003,0,[(1.33,.134,.127),(1.395,.166,.143),(1.54,.171,.156),(1.60,.157,.141)],MAIL,12)
    for j in range(3):
        for i in range(9):
            a=(-math.pi+.23)+(i+(j%2)*.45)*.34
            x=.161*math.cos(a); y=-.004+.145*math.sin(a)
            head.box((x,y,1.388+j*.041),(.025,.014,.014),GUN)
    profile(head,0,0,0,[(1.50,.285,.241),(1.516,.316,.27),(1.543,.32,.274),
                         (1.563,.278,.233),(1.616,.205,.177),(1.70,.196,.164),(1.773,.135,.115),(1.80,.035,.035)],STEEL,12,math.pi/12)
    profile(head,0,0,0,[(1.521,.318,.273),(1.534,.322,.276)],EDGE,12,math.pi/12)
    head.box((0,-.166,1.648),(.187,.012,.028),DARK)
    for i in range(8):
        a=(i+.48)*TAU/8
        px=.207*math.cos(a); py=.18*math.sin(a)
        head.axis((px,py,1.607),(px,py,1.622),.008,.009,BRASS,5)
    arms=[]; legs=[]
    for s,side in ((1,'L'),(-1,'R')):
        sx=.284*s
        arm=Part('Arm'+side,(sx,0,1.285))
        arms.append(arm)
        upper=(sx,-.003,1.27); elbow=(s*.342,-.018,1.075)
        wrist=(s*.372,-.108,.914)
        arm.axis(upper,elbow,.098,.077,MAIL)
        profile(arm,sx,0,0,[(1.17,.109,.133),(1.193,.144,.144),(1.235,.147,.155),(1.29,.13,.145),(1.34,.065,.082)],OX if side=='L' else STEEL,9)
        profile(arm,sx,0,0,[(1.184,.143,.144),(1.20,.15,.148)],GUN,9)
        fore=arm.joint('Elbow'+side,elbow)
        fore.axis(elbow,wrist,.079,.068,GUN)
        fore.axis(Vector(elbow).lerp(Vector(wrist),.4),Vector(elbow).lerp(Vector(wrist),.52),.085,.081,BRASS)
        hand=fore.joint('Hand'+side,wrist)
        hand.axis(wrist,(s*.375,-.126,.837),.071,.054,LEATHER)
        if side=='R':
            sword(hand.joint('WeaponSword',wrist),s*.375,-.13,.866)
        else:
            # Hexagonal reliquary lantern with lampshade and open tracery.
            x=.384; y=-.126
            arm=hand.joint('Lantern',(x,y,.845))
            for a,b in [((x-.08,y,.746),(x-.055,y,.847)),((x-.055,y,.847),(x+.055,y,.847)),((x+.055,y,.847),(x+.08,y,.746))]:
                arm.axis(a,b,.012,.012,BRASS,6)
            profile(arm,x,y,0,[(.448,.098,.098),(.467,.126,.126),(.50,.119,.119)],BRASS,6)
            profile(arm,x,y,0,[(.679,.129,.129),(.706,.125,.125),(.747,.064,.064),(.765,.031,.031)],BRASS,6)
            for k in range(6):
                a=k*TAU/6; xx=x+.113*math.cos(a); yy=y+.113*math.sin(a)
                arm.axis((xx,yy,.494),(xx,yy,.685),.013,.011,BRASS,5)
            glow=arm.joint('LanternGlass',(x,y,.578))
            profile(glow,x,y,0,[(.50,.102,.102),(.621,.112,.112),(.68,.092,.092)],'#ffc266',6)
        x=.145*s
        leg=Part('Leg'+side,(x,0,.78))
        profile(leg,x,0,0,[(.377,.101,.087),(.55,.118,.113),(.748,.115,.12),(.793,.086,.095)],GUN,8)
        shin=leg.joint('Knee'+side,(x,-.012,.410))
        profile(shin,x,-.012,0,[(.348,.095,.083),(.394,.116,.115),(.452,.118,.105),(.493,.082,.079)],STEEL,8)
        profile(shin,x,0,0,[(.124,.095,.081),(.203,.099,.093),(.336,.087,.081),(.38,.09,.079)],LEATHER,8)
        for z in (.224,.305):
            profile(shin,x,0,z,[(0,.10,.092),(.026,.101,.093)],GUN,8)
        foot=shin.joint('Foot'+side,(x,0,.148))
        profile(foot,x,-.052,0,[(0,.11,.157),(.043,.118,.174),(.083,.115,.171),(.15,.104,.12),(.184,.084,.075)],GUN,8)
        legs.append(leg)
    head.split_mesh('KnightHelm')
    next(part for part in body.children if part.name=='Cape').split_mesh('KnightMantle')
    return body,head,arms,legs


def bronze_bell(p,x,y,z,s,top=False):
    # Cast bronze bands and irregular verdigris atop the crown.
    rows=[(0,.34,.34),(.035,.357,.357),(.075,.349,.349),(.10,.311,.311),
          (.19,.267,.267),(.40,.22,.22),(.49,.197,.197),(.535,.128,.128),(.548,.074,.074)]
    profile(p,x,y,z,[(a*s,b*s,c*s) for a,b,c in rows],
            [BRONZE,'#8c826b','#849082','#9b835e','#778779'],12,math.pi/12)
    for a,r,h,c in [(.025,.355,.021,GOLD),(.096,.319,.019,BRASS),(.397,.226,.024,VERD),(.47,.208,.021,BRASS)]:
        profile(p,x,y,z,[(a*s,r*s,r*s),((a+h)*s,r*s,r*s)],c,12,math.pi/12)
    for i in range(6):
        a=(i+.25)*TAU/6
        xx=x+.263*s*math.cos(a); yy=y+.263*s*math.sin(a)
        p.axis((xx,yy,z+.20*s),(xx,yy,z+.23*s),.019*s,.012*s,VERD,5)
    if not top:
        p.axis((x,y,z-.092*s),(x,y,z),.048*s,.055*s,'#393832')


def make_enemy(boss):
    # Both enemies use the same native joint contract, but very different silhouettes.
    k=1.0 if boss else .56
    body=Part('Body',(0,0,1.40)); head=Part('Head',(0,0,2.34))
    profile(body,0,0,0,[(1.05,.28,.17),(1.30,.243,.165),(1.61,.226,.145),(1.77,.264,.151),(2.1,.345,.205),(2.27,.37,.18),(2.33,.174,.134)],IRON,8)
    for i in range(5):
        width=.24+i*.022; z=1.72+i*.102
        for sign in (-1,1):
            body.axis((sign*.035,-.164,z-.043),(sign*width,-.067,z+.041),.039,.033,BRONZE if boss else GUN,5)
    profile(body,0,0,0,[(1.36,.245,.173),(1.43,.257,.177)],BRONZE,9)
    # Mantle drapes over the back and breaks into pointed tatters down each leg.
    n=10
    top=[]; mid=[]; hem=[]
    for i in range(n):
        a=-.57+i*(math.pi+1.12)/(n-1); c=math.cos(a); s=math.sin(a)
        top.append((.39*c,.20*s,2.26+.075*math.sin(i*1.4)))
        mid.append((.416*c,.267*s+.03,1.83+.035*math.sin(i*1.6)))
        hem.append((.47*c,.335*s+.107,.85+(.45 if i%2 else 0)+.19*math.sin(i*2.1)))
    tattered_cape(body.joint('Cape',(0,.14,2.26)),top,mid,hem,('#626a73' if boss else '#70675b'))
    profile(body,0,0,0,[(2.23,.431,.248),(2.35,.368,.222),(2.42,.194,.132)],'#697078' if boss else '#6d6253',9)
    profile(head,0,-.01,0,[(2.28,.14,.125),(2.5,.205,.175),(2.61,.18,.14)],DARK,9)
    if boss:
        bronze_bell(head,0,-.039,2.45,1.05,True)
        profile(head,0,-.035,0,[(3.017,.07,.07),(3.067,.063,.063),(3.10,.038,.038)],VERD,8)
    else:
        profile(head,0,0,0,[(2.39,.29,.22),(2.52,.289,.234),(2.68,.251,.18),(2.80,.18,.14),(2.89,.054,.078),(2.91,.018,.035)],'#796f5d',8)
        # Deep triangular face aperture and two tiny glints visible from the front.
        head.solid([(-.161,-.207,2.63),(.161,-.207,2.63),(.0,-.235,2.43),(.0,-.234,2.69)],
                   [(0,2,1,3)],DARK)
        for x in (-.052,.052):
            head.box((x,-.236,2.589),(.035,.013,.019),'#dab071')
    arms=[]; legs=[]
    for s,side in ((1,'L'),(-1,'R')):
        sx=.35*s
        arm=Part('Arm'+side,(sx,0,2.21))
        elbow=(s*.478,-.035,1.77); wrist=(s*.503,-.189,1.40)
        arm.axis((sx,0,2.21),elbow,.099,.073,IRON,8)
        fore=arm.joint('Elbow'+side,elbow)
        fore.axis(elbow,wrist,.082,.052,GUN,7)
        profile(arm,sx,.0,0,[(1.982,.15,.13),(2.117,.182,.16),(2.233,.137,.127)],RAG,7)
        for frac in (.17,.68):
            p=Vector(elbow).lerp(Vector(wrist),frac)
            q=Vector(elbow).lerp(Vector(wrist),frac+.08)
            fore.axis(p,q,.086-frac*.026,.088-frac*.026,BRONZE,8)
        hand=fore.joint('Hand'+side,wrist)
        hand.axis(wrist,(s*.50,-.212,1.262),.069,.054,IRON)
        for j in range(3):
            hand.axis((s*(.452+.042*j),-.21,1.28),(s*(.448+.048*j),-.241,1.174+.021*j),.019,.012,BRONZE,6)
        if side=='R':
            # The large handbell hangs forwards, clear of the running legs.
            a=Vector((sx*1.41,-.19,1.32)); b=Vector((s*.73,-.33,1.17)); c=Vector((s*.76,-.35,.99))
            carried=hand.joint('Bell' if boss else 'Censer',a)
            if boss:
                carried.axis(a,b,.021,.025,BRASS,7)
                carried.axis(b,c,.027,.028,BRASS,7)
                bronze_bell(carried,c.x,c.y,.54,.81)
                for u in (.2,.43,.68,.90):
                    v=a.lerp(b,u)
                    carried.box(v,(.057,.032,.059),GOLD)
            else:
                # Rustic censer standard, legible when several servants approach.
                carried.axis((s*.54,-.27,.71),(s*.58,-.26,2.34),.032,.026,LEATHER,6)
                bronze_bell(carried,s*.58,-.26,2.10,.43)
                carried.axis((s*.58,-.26,2.32),(s*.58,-.26,2.49),.033,.009,BRONZE,5)
        arms.append(arm)
        x=.179*s; leg=Part('Leg'+side,(x,0,1.3))
        hip=(x,0,1.33); knee=(s*.217,-.048,.73); ankle=(s*.206,.047,.204)
        leg.axis(hip,knee,.132,.092,GUN,7)
        shin=leg.joint('Knee'+side,knee)
        profile(shin,knee[0],knee[1],knee[2], [(-.09,.086,.10),(0,.145,.134),(.084,.085,.09)],BRONZE if boss else LEATHER,7)
        shin.axis(knee,ankle,.084,.05,IRON,7)
        for j in (.25,.53,.78):
            a=Vector(knee).lerp(Vector(ankle),j); b=Vector(knee).lerp(Vector(ankle),j+.05)
            shin.axis(a,b,.095-j*.04,.095-j*.04,BRONZE,7)
        foot=shin.joint('Foot'+side,ankle)
        profile(foot,ankle[0],-.052,0,[(0,.108,.20),(.044,.117,.223),(.099,.10,.177),(.168,.078,.105),(.218,.048,.06)],GUN,7)
        legs.append(leg)
    if not boss:
        k=1.65/2.91
        def pieces(parts):
            for part in parts:
                yield part
                yield from pieces(part.children)
        for part in pieces([body,head,*arms,*legs]):
            part.pivot*=k
            part.v=[tuple(c*k for c in v) for v in part.v]
    return body,head,arms,legs


def paint_material(glowing=False):
    mat=bpy.data.materials.new('Lit beeswax' if glowing else 'Faceted hand-painted palette')
    mat.use_nodes=True
    p=next(node for node in mat.node_tree.nodes if node.type=='BSDF_PRINCIPLED')
    p.inputs['Metallic'].default_value=.11
    p.inputs['Roughness'].default_value=.78
    node=mat.node_tree.nodes.new('ShaderNodeVertexColor'); node.layer_name='Paint'
    mat.node_tree.links.new(node.outputs['Color'],p.inputs['Base Color'])
    if glowing:
        p.inputs['Emission Color'].default_value=(1,.43,.075,1)
        p.inputs['Emission Strength'].default_value=2.0
    mat.diffuse_color=(.5,.5,.5,1)
    mat.use_backface_culling=False
    return mat


def build(name):
    from chapter_characters import chapter_foe,merchant,hero_options
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    root=bpy.data.objects.new(name.title(),None)
    bpy.context.collection.objects.link(root)
    mat=paint_material()
    nodes={}
    def assemble(part,parent,parent_pivot):
        if part.v:
            glowing=part.name=='LanternGlass' or part.name.endswith('Flames')
            obj=part.instantiate(paint_material(True) if glowing else mat,parent)
        else:
            obj=bpy.data.objects.new(part.name,None)
            obj.empty_display_type='PLAIN_AXES'
            obj.empty_display_size=.055
            bpy.context.collection.objects.link(obj)
            obj.parent=parent
        obj.location=part.pivot-parent_pivot
        nodes[part.name]=obj
        for child in part.children:
            assemble(child,obj,part.pivot)
    if name=='merchant':
        assemble(merchant(),root,Vector((0,0,0)))
    else:
        if name=='hero':
            body,head,arms,legs=make_hero()
        elif name in ('warden','hollow'):
            body,head,arms,legs=make_enemy(name=='warden')
        else:
            body,head,arms,legs=chapter_foe(name)
        hip=Part('Hips',(0,0,legs[0].pivot.z))
        hip.children=[body,*legs]
        body.children.extend([head,*arms])
        assemble(hip,root,Vector((0,0,0)))
        create_actions(name,nodes)
        if name=='hero':
            for parent,origin,piece in hero_options():
                assemble(piece,nodes[parent],Vector(origin))
                # Vanilla viewers see the default knight with the original sword.
                # A non-zero subpixel scale keeps weapon socket matrices invertible.
                nodes[piece.name].scale=(.002,)*3
        # NLA has no active strip on frame zero. Select the first authored
        # idle pose so static glTF viewers also get the correct ground contact.
        bpy.context.scene.frame_set(1)
    # Save a usable studio view in the native source.
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_distance=4.6 if name in ('warden','prior') else 3.0
            area.spaces.active.region_3d.view_location=(0,0,1.4 if name in ('warden','prior') else .9)
            area.spaces.active.region_3d.view_rotation=Vector((3,-5,2.7)).to_track_quat('Z','Y')
            area.spaces.active.shading.color_type='VERTEX'
            area.spaces.active.overlay.show_overlays=False
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/f'{name}.blend'))
    DEST.mkdir(parents=True,exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(DEST/f'{name}.glb'),export_format='GLB',export_yup=True,
                              export_animations=name!='merchant',export_animation_mode='ACTIONS',export_merge_animation='NLA_TRACK',
                              export_force_sampling=False,export_frame_range=False,export_anim_slide_to_zero=True,
                              export_apply=True,export_current_frame=True,export_vertex_color='MATERIAL')


if __name__=='__main__':
    requested=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ()
    for name in requested or ('hero','warden','hollow','guard','cantor','prior','merchant'):
        if name not in ('hero','warden','hollow','guard','cantor','prior','merchant'):
            raise ValueError('Unknown model: '+name)
        build(name)
