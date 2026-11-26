"""Build 40 expedition weapons in Blender, with original grips at each asset origin.

blender -b --python modeling/build_expedition_weapons.py
Gallery placement is on the model roots. Cloning a root and resetting its
transform places the weapon in hand. In glTF, +Z is blade/shot direction.
"""
import math
from pathlib import Path
import sys
import bpy
from mathutils import Vector as V
from mathutils.geometry import tessellate_polygon

HERE=Path(__file__).resolve().parent
sys.dont_write_bytecode=True
sys.path.insert(0,str(HERE))
from characters import Part,paint_material,RNG
from chapter_characters import plate

FAMILIES=('blade','knife','axe','hammer','pole','bow','staff','scepter')
PALETTES=[
    ('#879694','#b7b9a7','#7e6d52','#65533f','#b09562'),
    ('#70918a','#c0c9b2','#a78756','#665548','#83b999'),
    ('#869aab','#d2dce0','#9c9a86','#4b5252','#94c6ce'),
    ('#9f907d','#e0c5a1','#b98a4c','#633f3e','#e4a566'),
    ('#879eac','#e4ecdb','#c0aa6c','#44495b','#8dd6d9')]


def point(length,width=0,depth=0):
    return V((width,-length,depth))


class Weapon:
    def __init__(self,family,tier):
        self.family=family;self.tier=tier;self.name=f'WX_{family.title()}_{tier:02d}'
        self.mesh=Part(self.name+'_Mesh',(0,0,0));self.parts=[];self.markers={}
        self.steel,self.edge,self.brass,self.grip,self.gem=PALETTES[tier-1]
        self.iron='#455356';self.root=None
    def marker(self,key,pos):
        self.markers[key]=V(pos)
    def extra(self,key):
        p=Part(self.name+'_'+key,(0,0,0));self.parts.append(p);return p
    def rod(self,a,b,r1,r2,color,p=None):
        (p or self.mesh).axis(a,b,r1,r2,color,8)
    def band(self,a,b,r,color=None):
        self.rod(point(a),point(b),r,r,color or self.brass)
    def handle(self,tail,top,r=.026,cross=False):
        self.rod(point(-tail),point(top),r*.87,r,self.grip)
        self.band(-tail-.026,-tail+.018,r*1.39)
        for i in range(5):
            v=-min(.105,tail*.82)+i*.044
            if v<top-.027:self.band(v,v+.013,r*1.12,self.iron if i%2 else self.brass)
        self.band(top-.039,top+.019,r*1.29)
        if cross:self.rod(point(top,-.135),point(top,.135),.020,.021,self.brass)
    def plane(self,coords,thick,color=None,side=None,p=None,depth=0):
        # The deep notches between tines / hook and blade remain real holes.
        p=p or self.mesh;coords=[(float(a),float(b)) for a,b in coords]
        flat=[V((a,b,0)) for a,b in coords];tri=tessellate_polygon([flat]);n=len(flat)
        vs=[point(a,b,depth+z) for z in (-thick/2,thick/2) for a,b in coords]
        fs=[];colors=[]
        for ids in tri:
            fs.extend((tuple(reversed(ids)),tuple(n+k for k in ids)))
            colors.extend((color or self.steel,color or self.steel))
        for i in range(n):
            j=(i+1)%n;fs.append((i,j,n+j,n+i));colors.append(side or self.edge)
        p.solid(vs,fs,colors,.035)
    def fang(self,rows):
        # Rows: longitudinal station, offset, left/right width, ridge height.
        v=[];faces=[];colors=[]
        for z,c,l,r,h in rows:
            v.extend([point(z,c-l),point(z,c,h),point(z,c+r),point(z,c,-h*.75)])
        for j in range(len(rows)-1):
            for i,col in enumerate([self.edge,self.steel,self.iron,self.steel]):
                k=j*4;faces.append((k+i,k+(i+1)%4,k+4+(i+1)%4,k+4+i));colors.append(col)
        faces.extend([(3,2,1,0),tuple(range(len(v)-4,len(v)))]);colors.extend([self.brass,self.edge])
        self.mesh.solid(v,faces,colors,.035)
    def jewel(self,pos,r,color=None,p=None):
        pos=V(pos);p=p or self.mesh;verts=[pos+V((0,0,r*.72)),pos-V((0,0,r*.66))]
        verts.extend(pos+V((r*math.cos(i*math.tau/6),r*math.sin(i*math.tau/6),0)) for i in range(6))
        faces=[]
        for i in range(6):faces.extend(((0,2+i,2+(i+1)%6),(1,2+(i+1)%6,2+i)))
        p.solid(verts,faces,color or self.gem,.09)
    def ring(self,center,rx,ry,thickness,p=None,angle0=0,angle1=2*math.pi):
        c=V(center);n=max(4,round(18*(angle1-angle0)/math.tau))
        for i in range(n):
            a=angle0+(angle1-angle0)*i/n;b=angle0+(angle1-angle0)*(i+1)/n
            self.rod(c+V((rx*math.cos(a),ry*math.sin(a),0)),
                     c+V((rx*math.cos(b),ry*math.sin(b),0)),thickness,thickness,self.brass,p)
    def sockets(self,a,b,support=.24):
        self.marker('Base',a);self.marker('Tip',b);self.marker('Support',point(support))
        self.marker('Muzzle',b);self.marker('Aim',V(b)+V((0,-.35,0)))


def swords(w):
    i=w.tier-1;knife=w.family=='knife';length=([.435,.49,.465,.57,.51] if knife else [.77,.85,.94,1.03,.99])[i]
    guard=.074 if knife else .125
    w.handle(.12 if knife else .18,guard,.024 if knife else .03)
    shapes=([[(.00,0,.045,.032),(.32,.004,.053,.035),(.79,.021,.033,.023),(1,.056,.004,.004)],
             [(0,0,.052,.035),(.44,-.035,.057,.045),(.78,-.054,.04,.033),(1,-.019,.003,.003)],
             [(0,0,.04,.03),(.45,.015,.036,.035),(.62,-.018,.056,.063),(.84,.013,.032,.036),(1,-.013,.003,.003)],
             [(0,0,.039,.039),(.22,0,.041,.041),(.83,.003,.023,.017),(1,.003,.003,.003)],
             [(0,0,.052,.031),(.36,.026,.04,.054),(.58,.002,.056,.059),(.83,-.045,.044,.032),(1,-.12,.003,.003)]] if knife else
            [[(0,0,.042,.042),(.20,0,.055,.055),(.78,0,.045,.045),(1,0,.002,.002)],
             [(0,0,.067,.070),(.25,.008,.079,.076),(.62,.032,.081,.072),(.89,.049,.077,.042),(1,.102,.002,.002)],
             [(0,0,.061,.061),(.16,0,.075,.074),(.31,0,.043,.052),(.78,-.008,.056,.053),(1,-.008,.002,.002)],
             [(0,0,.045,.039),(.19,0,.045,.036),(.74,0,.023,.021),(1,0,.002,.002)],
             [(0,0,.077,.070),(.18,0,.062,.06),(.52,0,.053,.046),(.72,.026,.074,.066),(.91,.047,.05,.041),(1,.078,.002,.002)]])[i]
    rows=[(guard+(length-guard)*u,c,l,r,.023 if not knife else .015) for u,c,l,r in shapes]
    w.fang(rows)
    spread=([.062,.089,.101,.091,.11] if knife else [.134,.157,.173,.138,.188])[i]
    for s in (-1,1):
        z=guard+(.045 if i in (1,3) else -.024)
        w.rod(point(guard),point(z,s*spread),.024,.014,w.brass)
        if i in (2,4):w.rod(point(z,s*spread),point(z+.055,s*spread*.83),.015,.008,w.edge)
    if i==3:w.ring(point(guard-.033,spread*.58),spread*.64,.079,.009)
    if i==2 and knife:w.fang([(guard+.05,-.041,.012,.012,.009),(length*.68,-.075,.023,.013,.012),(length*.91,-.107,.002,.002,.003)])
    w.jewel(point(-(.135 if knife else .19)),.029 if knife else .039)
    w.sockets(point(guard+.033),point(length,shapes[-1][1]))


def axes(w):
    i=w.tier-1;length=[.52,.61,.68,.72,.88][i];tail=[.20,.27,.45,.23,.49][i]
    w.handle(tail,length,.032 if i<2 else .038)
    if i==0:poly=[(-.13,-.04),(-.04,-.045),(.055,-.03),(.09,.22),(.012,.25),(-.16,.183),(-.07,.10)]
    elif i==1:poly=[(-.14,-.05),(.061,-.06),(.09,.21),(.014,.30),(-.18,.30),(-.25,.20),(-.095,.14)]
    elif i==2:poly=[(-.085,.01),(.10,.01),(.17,.235),(.06,.31),(-.13,.29),(-.20,.23),(-.07,.10)]
    elif i==3:poly=[(-.11,-.12),(.09,-.10),(.12,.20),(.03,.321),(-.18,.30),(-.24,.23),(-.09,.143)]
    else:poly=[(-.16,-.045),(.12,-.055),(.20,.14),(.21,.255),(.105,.34),(-.13,.38),(-.245,.31),(-.15,.22),(-.066,.17)]
    # Cutting face is on the knight's outside, beside the lamp arm.
    for s in ((1,-1) if i in (2,4) else (1,)):
        coords=[(length+a,-s*b) for a,b in poly];w.plane(coords,.061)
        edge=[(length+a,-s*b) for a,b in poly[2:-1]]
        for a,b in zip(edge,edge[1:]):w.rod(point(*a),point(*b),.0095,.007,w.edge)
    if i in (1,3):w.rod(point(length-.04,.03),point(length-.15,.18),.046,.007,w.iron)
    w.jewel(point(length-.01,0,.044),.039)
    w.sockets(point(length-.115,-.22),point(length+.08,-(.24 if i<2 else .30)),.21)


def hammers(w):
    i=w.tier-1;length=[.50,.57,.74,.83,.87][i]
    w.handle([.19,.26,.44,.47,.50][i],length,.033 if i<2 else .040)
    if i in (0,1,3):
        width=[.30,.37,.37,.55,.40][i]
        w.mesh.box(point(length), (width,.182 if i<2 else .216,.16 if i<2 else .20),w.steel)
        for s in (-1,1):
            w.mesh.box(point(length,s*width*.42),(width*.13,.204 if i<2 else .238,.181 if i<2 else .222),w.edge)
        if i==1:
            for s in (-1,1):w.mesh.box(point(length+.018,s*.073,.091),(.028,.097,.014),w.brass)
        if i==3:
            for s in (-1,1):
                w.rod(point(length+.08,s*.19),point(length+.197,s*.23),.044,.009,w.iron)
    elif i==2:
        w.rod(point(length,-.21),point(length,.17),.108,.114,w.steel)
        for a in [-.194,-.130,.105,.164]:w.rod(point(length,a-.018),point(length,a+.018),.122,.122,w.brass)
        w.rod(point(length,.18),point(length,.30),.105,.031,w.iron)
    else:
        w.rod(point(length,-.22),point(length,.22),.136,.136,w.brass)
        for s in (-1,1):
            w.rod(point(length,s*.19),point(length,s*.30),.136,.172,w.steel)
            w.rod(point(length,s*.29),point(length,s*.324),.175,.15,w.edge)
        w.ring(point(length,0,.088),.10,.105,.017);w.jewel(point(length,0,.094),.080)
    w.band(length-.14,length-.083,.060)
    outer=[.154,.191,.225,.277,.325][i]
    w.sockets(point(length-.073,-outer),point(length+.075,-outer),.20)


def poles(w):
    i=w.tier-1;length=[1.03,1.14,1.21,1.30,1.42][i];neck=length*[.68,.61,.60,.64,.69][i]
    w.handle([.40,.52,.55,.63,.64][i],neck,.026 if i<3 else .032)
    w.fang([(neck,0,.029,.030,.019),(neck+.065,0,.055,.055,.026),
            (length-.10,0,.023,.021,.022),(length,0,.001,.001,.002)])
    if i==1:
        for s in (-1,1):
            w.plane([(neck-.02,0),(neck+.05,s*.082),(length-.19,s*.111),
                     (length-.11,s*.105),(neck+.13,s*.053),(neck+.06,0)],.025)
    elif i==2:
        w.plane([(neck-.044,0),(neck+.12,-.06),(length-.09,-.1),
                 (length-.14,-.19),(length-.29,-.288),(length-.30,-.259),(neck+.15,-.113),(neck+.034,-.049)],.037)
    elif i==3:
        w.plane([(neck-.056,0),(neck+.12,-.032),(length-.17,-.155),(length-.12,-.245),
                 (length-.25,-.26),(neck-.019,-.196),(neck+.05,-.109)],.043)
        w.rod(point(neck+.026,.012),point(neck+.137,.146),.047,.005,w.brass)
    elif i==4:
        for s in (-1,1):
            w.plane([(neck-.12,0),(neck+.02,s*.102),(neck+.154,s*.139),
                     (neck+.076,s*.059),(neck+.12,0)],.034,w.brass)
        w.jewel(point(neck,0,.038),.062)
    w.band(neck-.047,neck+.017,.043)
    w.sockets(point(neck+.026),point(length),.27)


def bows(w):
    i=w.tier-1;span=[.58,.63,.65,.77,.71][i];bend=[.16,.22,.19,.24,.25][i]
    w.rod(V((0,0,-.104)),V((0,0,.104)),.033,.033,w.grip)
    top=bottom=None
    for s,key in [(1,'UpperLimb'),(-1,'LowerLimb')]:
        p=w.extra(key)
        shape=[(0,.093),(-.025,.21),(-.013,.43),(.041,.64),(.102,.81),(bend,1.0)]
        if i==1:shape=[(0,.093),(-.04,.29),(-.052,.47),(.073,.71),(.22,.86),(.179,1)]
        if i==2:shape=[(0,.093),(-.018,.21),(-.025,.38),(.046,.61),(.166,.83),(.175,1)]
        if i==3:shape=[(0,.093),(-.028,.29),(-.008,.51),(.074,.74),(.155,.87),(.24,1)]
        if i==4:shape=[(0,.093),(-.064,.24),(-.078,.48),(.035,.66),(.215,.81),(.214,.91),(.162,1)]
        pts=[V((0,depth,s*(.104 if k==0 else span*f))) for k,(depth,f) in enumerate(shape)]
        for j,(a,b) in enumerate(zip(pts,pts[1:])):
            r=.032-.016*j/(len(pts)-2)
            w.rod(a,b,r,r*.84,w.grip if j<2 else (w.edge if i==2 else w.steel if i==4 else w.grip),p)
            if j in (0,len(pts)-3):
                w.rod(a.lerp(b,.72),a.lerp(b,.91),r*1.19,r*1.13,w.brass,p)
        if i in (2,4):
            a=pts[2];b=pts[3];w.rod(a+V((.031,-.012,0)),b+V((.014,-.015,0)),.013,.006,w.edge,p)
        if s>0:top=pts[-1]
        else:bottom=pts[-1]
        w.marker('StringTop' if s>0 else 'StringBottom',pts[-1])
    nock=(top+bottom)*.5;string=w.extra('RestString');w.rod(top,nock,.005,.005,'#beb294',string);w.rod(nock,bottom,.005,.005,'#beb294',string)
    arrow=w.extra('Arrow')
    w.rod(nock,nock+V((0,-.48,0)),.008,.008,'#bda87d',arrow)
    w.rod(nock+V((0,-.48,0)),nock+V((0,-.57,0)),.026,.001,w.edge,arrow)
    for s in [-1,1]:
        w.rod(nock+V((0,-.075,0)),nock+V((s*.028,-.008,.018)),.013,.006,w.gem,arrow)
    w.marker('Nock',nock);w.sockets(point(-.01),point(.17),0)
    w.marker('Muzzle',V((0,-.085,0)));w.marker('Aim',V((0,-.435,0)))
    if i in (1,3,4):w.jewel(V((.024,-.01,.067)),.030)


def catalysts(w):
    i=w.tier-1;short=w.family=='scepter';head=([.365,.44,.48,.51,.57] if short else [.75,.85,.88,.90,.97])[i]
    w.handle(([.15,.18,.18,.21,.22] if short else [.44,.49,.54,.58,.64])[i],head,.03 if short else .035)
    cap=w.extra('Core');r=([.046,.062,.065,.073,.081] if short else [.061,.071,.088,.093,.104])[i]
    core=point(head+.141);w.jewel(core,r,p=cap)
    if short and i==0:
        w.rod(point(head-.016),point(head+.07),.043,.083,w.brass);w.rod(point(head+.07),core,.083,.039,w.steel)
    elif short and i==1:
        for j in range(5):
            a=j*math.tau/5;v=V((math.cos(a)*.093,0,math.sin(a)*.093))
            w.rod(point(head-.02),point(head+.09)+v,.025,.025,w.brass)
            w.rod(point(head+.09)+v,point(head+.185)+v*.74,.026,.003,w.edge)
    elif short and i==2:
        w.rod(point(head-.017),point(head+.053),.054,.095,w.brass)
        w.rod(point(head+.053),point(head+.085),.103,.112,w.edge)
        w.ring(core,.065,.100,.015)
    elif short and i==3:
        w.ring(point(head+.14,-.031),.104,.116,.016,w.mesh,0,math.pi*1.76)
        w.rod(point(head+.17,-.125),point(head+.256,-.118),.026,.004,w.edge)
    elif short:
        w.rod(point(head-.01),point(head+.06),.056,.109,w.brass)
        for j in range(5):
            a=j*math.tau/5;dx=math.cos(a)*.104;dz=math.sin(a)*.104
            w.rod(point(head+.05,dx*.85,dz*.85),point(head+.233,dx,dz),.024,.004,w.edge)
        w.ring(core,.119,.077,.010)
    elif i==0:
        for s in (-1,1):
            w.rod(point(head-.08),point(head+.103,s*.066),.031,.021,w.grip)
            w.rod(point(head+.103,s*.066),point(head+.215,s*.052),.021,.006,w.brass)
    elif i==1:
        for s in (-1,1):
            w.rod(point(head-.08),point(head+.11,s*.131),.028,.013,w.grip)
            for k in range(3):
                a=head-.012+k*.038
                w.plane([(a,s*(.016+k*.023)),(a+.075,s*(.106+k*.018)),(a+.045,s*(.028+k*.023))],.018,w.steel)
    elif i==2:
        w.ring(core,.143,.157,.020)
        for s in (-1,1):
            w.rod(point(head-.05),point(head+.067,s*.119),.028,.015,w.brass)
    elif i==3:
        for j in [-1,0,1]:
            ax=head+.10+(.042 if not j else 0);x=j*.123
            w.rod(point(head-.026),point(ax,x),.024,.020,w.brass)
            w.rod(point(ax,x),point(ax+.086,x),.025,.022,'#d9c079')
            w.jewel(point(ax+.113,x),.025,p=cap)
    else:
        w.ring(core,.161,.141,.015)
        for s in [-1,1]:
            w.rod(point(head-.056),point(head+.074,s*.143),.026,.014,w.brass)
            w.rod(point(head+.09,s*.137),point(head+.313,s*.061),.018,.004,w.edge)
        w.rod(point(head+.22),point(head+.332),.024,.004,w.edge)
    w.sockets(point(head-.023),core,.21 if not short else .10)


def create():
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.preferences.filepaths.save_version=0
    mat=paint_material();mat.name='Expedition | painted iron, wood and bronze'
    # Forty editable mesh roots, arranged like an armourer's drawer.
    for col,family in enumerate(FAMILIES):
        collection=bpy.data.collections.new(family.title());bpy.context.scene.collection.children.link(collection)
        for tier in range(1,6):
            RNG.seed(1231+col*71+tier)
            w=Weapon(family,tier)
            {'blade':swords,'knife':swords,'axe':axes,'hammer':hammers,'pole':poles,
             'bow':bows,'staff':catalysts,'scepter':catalysts}[family](w)
            root=bpy.data.objects.new(w.name,None);collection.objects.link(root)
            root.empty_display_size=.055;root.location=((col-3.5)*1.28,(tier-3)*2.28,0)
            if family=='bow':root.rotation_euler.y=math.radians(82)
            for p in [w.mesh,*w.parts]:
                obj=p.instantiate(mat,root);obj.location=(0,0,0)
                for c in tuple(obj.users_collection):c.objects.unlink(obj)
                collection.objects.link(obj)
            for key,coord in w.markers.items():
                obj=bpy.data.objects.new(w.name+'_'+key,None);collection.objects.link(obj)
                obj.parent=root;obj.location=coord;obj.empty_display_size=.022
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            v=area.spaces.active;v.region_3d.view_distance=14;v.region_3d.view_location=(0,0,0)
            v.region_3d.view_rotation=V((.1,-.18,1)).to_track_quat('Z','Y')
            v.shading.color_type='VERTEX';v.overlay.show_overlays=False
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'expedition-weapons.blend'))
    target=HERE.parent/'dist'/'assets';target.mkdir(parents=True,exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(target/'expedition-weapons.glb'),export_format='GLB',export_animations=False,
                             export_yup=True,export_apply=True,export_vertex_color='MATERIAL')


if __name__=='__main__':create()
