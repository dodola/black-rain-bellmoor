"""Build the Broken Bell Hunter as a Blender editing file and rigid-joint glTF.

blender -b --python modeling/build_hunter.py
The cast bronze shield and the blade each have two stable gameplay sockets.
All attack and reaction clips are in place. The game owns horizontal travel.
"""
import math
import sys
from pathlib import Path
import bpy
from mathutils import Vector as V
from mathutils.geometry import tessellate_polygon

HERE=Path(__file__).resolve().parent
sys.dont_write_bytecode=True
sys.path.insert(0,str(HERE))
from characters import Part,profile,clasp,tattered_cape,paint_material,STEEL,EDGE,GUN,DARK,MAIL,LEATHER,BRASS,GOLD,VERD
from chapter_characters import plate
from character_motion import Rig,rot,smooth,limit,write_clip,reaction
from hero_combat import curve


BRONZE='#ac8350';TARNISH='#647d72';RUST='#985f44';LINEN='#968361'
WOOL='#55615a';MANTLE='#795442';IRON='#677478';GLINT='#b6cacc'
FPS=100
GAIT=.66
SPEED=2.70
DUTY=.42
DUR={'Idle':2.2,'Run':GAIT,'Guard':1.60,'SweepWind':.56,'Sweep':.58,
     'ChopWind':.74,'Chop':.65,'Pullout':.70,'Stagger':.29,'Fall':.81}


def bell_shell(p,base,h,r,first,last,n,broken=True):
    """A curved shard of a bell. The broken skirt still carries three cast ribs."""
    x,y,z=base
    rings=[(0,1.0),(.052,1.03),(.09,1.0),(.16,.92),(.22,.815),(.53,.69),
           (.78,.60),(.85,.60),(.89,.58),(.96,.48),(1,.31)]
    angles=[math.radians(first+(last-first)*i/n) for i in range(n+1)]
    verts=[]
    for inside in (False,True):
        for j,(level,ratio) in enumerate(rings):
            for i,a in enumerate(angles):
                jag=0
                if broken and j<3:
                    jag=([.00,.06,0,.14,.015,.0,.06][i%7])*(1-j/3)
                rr=r*ratio-(r*.075 if inside else 0)
                verts.append((x+rr*math.cos(a),y+rr*math.sin(a),z+h*(level+jag)))
    faces=[];colors=[];stride=n+1;rows=len(rings);layer=rows*stride
    shades=[GOLD,BRONZE,GOLD,BRONZE,TARNISH,BRONZE,BRASS,GOLD,TARNISH,BRONZE]
    for inner in (0,1):
        for j in range(rows-1):
            for i in range(n):
                k=inner*layer+j*stride+i
                faces.append((k,k+1,k+stride+1,k+stride));colors.append(GUN if inner else shades[j])
    for i in (0,n):
        for j in range(rows-1):
            k=j*stride+i;faces.append((k,k+stride,layer+k+stride,layer+k));colors.append(GLINT)
    for j in (0,rows-1):
        for i in range(n):
            k=j*stride+i;faces.append((k,k+1,layer+k+1,layer+k));colors.append(GOLD)
    p.solid(verts,faces,colors,.055)


def hooked_blade(hand,grip):
    """An elongated billhook cut from a bell yoke; its notch is real silhouette."""
    h=V(grip);d=V((0,-1,0));w=V((1,0,0))
    blade=hand.joint('HookBlade',h)
    blade.axis(h-d*.27,h+d*.35,.027,.031,'#594737',8)
    for t in (-.20,-.13,-.063,.015,.09,.16,.235,.30):
        blade.axis(h+d*t,h+d*(t+.024),.034,.034,BRASS if t in (-.20,.30) else LEATHER,7)
    blade.axis(h-d*.30,h-d*.254,.019,.044,BRONZE,7)
    blade.axis(h+d*.30-w*.112,h+d*.30+w*.095,.023,.017,BRONZE,7)
    points=[(.25,-.037),(.56,-.066),(.97,-.133),(1.105,-.057),(1.112,.089),
            (1.068,.207),(.958,.303),(.774,.338),(.677,.291),(.792,.247),
            (.887,.172),(.951,.086),(.770,.061),(.503,.053),(.26,.044)]
    # Ear clipping preserves the open, concave bill-hook throat in silhouette.
    flat=[V((a,b,0)) for a,b in points];tris=tessellate_polygon([flat])
    surface=[h+d*a+w*b for a,b in points];count=len(surface)
    vertices=[p+V((0,0,.015)) for p in surface]+[p-V((0,0,.015)) for p in surface]
    tip=h+d*1.105+w*.04
    faces=[];palette=[]
    for tri in tris:
        ids=list(tri);faces.extend((tuple(ids),tuple(count+j for j in reversed(ids))))
        x=sum(points[k][0] for k in ids)/3
        palette.extend((GLINT if x>.94 else STEEL,STEEL if x>.88 else GUN))
    for i in range(count):
        j=(i+1)%count;faces.append((i,j,count+j,count+i));palette.append(EDGE)
    blade.solid(vertices,faces,palette,.03)
    for zsign in [-1,1]:
        verts=[h+d*long+w*lat+V((0,0,zsign*height)) for long,lat,height in [
            (.277,-.031,.017),(.956,-.102,.017),(1.095,-.036,.017),(.772,.018,.017),
            (.31,.024,.017),(.756,-.047,.044)]]
        blade.solid(verts,[(0,1,5),(1,2,5),(2,3,5),(3,4,5),(4,0,5)],[IRON,STEEL,EDGE,STEEL,BRONZE])
    blade.joint('BladeBase',h+d*.32)
    blade.joint('BladeTip',tip)


def build_parts():
    hips=Part('Hips',(0,0,.886));body=hips.joint('Body',(0,0,1.044))
    profile(hips,0,0,0,[(.72,.276,.186),(.81,.278,.187),(.959,.225,.164)],WOOL,10)
    profile(hips,0,0,.914,[(0,.268,.183),(.074,.263,.187)],LEATHER,10)
    hips.box((0,-.189,.953),(.125,.03,.057),BRASS)
    profile(body,0,0,0,[(.976,.246,.168),(1.142,.269,.187),(1.343,.321,.189),
                         (1.473,.327,.172),(1.535,.199,.141)],WOOL,10)
    for side,s in [('L',1),('R',-1)]:
        for j in range(3):
            plate(body,(s*(.109+.019*j),-.179,1.15+.093*j),(1,0,0),(0,0,1),
                  [(-.117,.047),(.118,.061),(.102,-.047),(-.078,-.057)],.030,TARNISH if s>0 else IRON,GUN)
    body.axis((-.249,-.115,1.448),(.175,-.180,1.01),.043,.039,LEATHER,6)
    for j in range(3):clasp(body,-.187+j*.107,-.188,1.377-j*.111,.020)
    profile(body,0,0,1.434,[(0,.266,.172),(.08,.257,.17),(.113,.179,.132)],RUST,10)
    cape=body.joint('Cape',(0,.128,1.478))
    top=[(-.316,-.04,1.42),(-.282,.089,1.486),(-.158,.166,1.50),(.025,.183,1.5),(.178,.148,1.474),(.261,.064,1.456)]
    mid=[(-.329,.049,1.19),(-.292,.169,1.18),(-.143,.235,1.199),(.034,.216,1.209),(.198,.175,1.18),(.275,.119,1.213)]
    hem=[(-.342,.080,1.006),(-.306,.217,.822),(-.153,.250,.901),(.04,.296,.684),(.208,.222,.843),(.279,.161,.911)]
    tattered_cape(cape,top,mid,hem,MANTLE)
    # An ochre narrow tail keeps the hunter visually distinct from the knight.
    tattered_cape(cape,[(-.05,.179,1.41),(.024,.18,1.412),(.076,.178,1.412)],
                   [(-.049,.25,1.14),(.04,.272,1.146),(.103,.244,1.146)],
                   [(-.012,.294,.91),(.046,.30,.796),(.122,.283,.86)],LINEN)
    head=body.joint('Head',(0,.004,1.50))
    profile(head,0,0,0,[(1.458,.153,.123),(1.551,.165,.149),(1.721,.174,.151),
                         (1.81,.138,.119)],'#303738',9)
    head.rings([(0,.007,1.59,.211,.177),(-.004,.021,1.74,.222,.181),(-.021,.035,1.855,.169,.153),
                (-.064,.076,1.927,.103,.124),(-.11,.134,1.949,.061,.066),(-.156,.182,1.9,.022,.033)],WOOL,9)
    plate(head,(0,-.172,1.695),(1,0,0),(0,0,1),
          [(-.141,.08),(-.101,.121),(.10,.111),(.136,.075),(.087,-.105),(-.014,-.159),(-.111,-.090)],.037,DARK)
    for s in [-1,1]:
        head.axis((s*.022,-.202,1.731),(s*.103,-.200,1.749),.008,.013,'#c7a867',5)
    plate(head,(0,-.199,1.645),(1,0,0),(0,0,1),
          [(-.091,.037),(.096,.034),(.045,-.079),(-.012,-.105),(-.068,-.059)],.014,GUN)
    for s in [-1,0,1]:
        head.box((s*.037,-.210,1.636),(.011,.006,.046),BRONZE)
    # A split black feather projects behind the hood.
    for j in range(2):
        plate(head,(-.125-j*.027,.039,1.83),(1,0,0),(0,0,1),
              [(-.014,-.02),(.018,0),(-.036,.141+j*.045),(-.077,.182+j*.038),(-.059,.071)],.011,GUN)
    for s,side in [(1,'L'),(-1,'R')]:
        shoulder=(s*.292,.003,1.437);elbow=(s*.361,-.027,1.207);wrist=(s*.403,-.116,1.007)
        arm=body.joint('Arm'+side,shoulder)
        arm.axis(shoulder,elbow,.119,.086,WOOL,8)
        if side=='L':
            bell_shell(arm,(.304,.012,1.347),.246,.189,-147,132,11)
            profile(arm,.30,.012,1.546,[(0,.076,.078),(.047,.06,.057)],BRONZE,7)
        else:
            profile(arm,-.292,.008,0,[(1.326,.109,.131),(1.365,.149,.149),(1.416,.143,.144),
                                     (1.467,.121,.131),(1.5,.082,.093)],IRON,8)
        fore=arm.joint('Elbow'+side,elbow)
        fore.axis(elbow,wrist,.088,.07,GUN,8)
        for u in (.27,.72):
            a=V(elbow).lerp(V(wrist),u);b=V(elbow).lerp(V(wrist),u+.095)
            fore.axis(a,b,.086-(u*.011),.086-(u*.011),BRONZE if u<.6 else LEATHER,7)
        hand=fore.joint('Hand'+side,wrist)
        hand.axis(wrist,(s*.408,-.146,.93),.068,.051,LEATHER,8)
        if side=='R':
            hooked_blade(hand,(-.409,-.147,.959))
        else:
            shield=hand.joint('BellShield',(.412,-.153,1.024))
            # Half of an actual bronze bell; waisted shoulder, broad flared lip,
            # shattered cut edges and the square crown loop remain distinguishable.
            bell_shell(shield,(.42,-.01,.70),.682,.342,-173,-7,14)
            shield.box((.42,-.04,1.403),(.169,.137,.079),BRONZE)
            shield.axis((.38,-.102,1.410),(.38,-.103,1.48),.015,.016,BRASS,7)
            shield.axis((.46,-.102,1.410),(.46,-.103,1.48),.015,.016,BRASS,7)
            shield.axis((.38,-.102,1.48),(.46,-.103,1.48),.016,.016,GOLD,7)
            for x,z in [(.28,.938),(.43,.803),(.581,.941),(.39,1.20)]:
                clasp(shield,x,-.253 if z>.88 else -.315,z,.019)
            shield.joint('ShieldCenter',(.425,-.298,1.031))
            shield.joint('ShieldAim',(.425,-.578,1.031))
        hip=(s*.143,.006,.878);knee=(s*.165,-.026,.463);ankle=(s*.161,.011,.155)
        leg=hips.joint('Leg'+side,hip);leg.axis(hip,knee,.122,.087,WOOL,8)
        shin=leg.joint('Knee'+side,knee)
        profile(shin,knee[0],knee[1],knee[2],[(-.065,.097,.10),(0,.124,.12),(.067,.09,.092)],IRON,8)
        shin.axis(knee,ankle,.092,.07,LEATHER,8)
        for u in (.37,.70):
            a=V(knee).lerp(V(ankle),u);b=V(knee).lerp(V(ankle),u+.08)
            shin.axis(a,b,.091-u*.013,.090-u*.013,BRONZE,7)
        foot=shin.joint('Foot'+side,ankle)
        profile(foot,ankle[0],-.047,0,[(0,.108,.171),(.047,.116,.178),(.092,.112,.163),
                                        (.149,.087,.109),(.174,.071,.073)],GUN,8)
    return hips


# Pelvis offset, chest pitch/roll/yaw, weapon wrist, blade bearing/elevation,
# shield outward yaw, lead boot forward/up and mantle lift. Shared endpoints
# give both authored telegraphs an exact matching release pose.
G=(0,0,-.072, 7,1,-12, -.392,-.231,1.111, -36,10, -5,0,0,5)
SWEPT=(-.105,.04,-.143, 12,-17,-67, -.537,.057,1.205, -108,6, -14,.055,0,3)
LIFT=(-.059,.077,-.060, -13,-11,-28, -.369,-.018,1.765, -18,123, 35,.098,.191,4)
LODGED=(.061,-.197,-.228, 40,11,29, -.098,-.555,.995, 3,-59, 48,.313,0,33)
HUNT={
 'SweepWind':[(0,G),(.22,(-.042,.017,-.113,13,-9,-31,-.461,-.071,1.17,-67,2,-21,.021,.056,0)),
              (.41,(-.095,.040,-.153,14,-18,-63,-.528,.037,1.20,-103,4,-18,.055,0,2)),(.56,SWEPT)],
 'Sweep':[(0,SWEPT),(.066,(-.053,-.012,-.151,18,-12,-47,-.481,-.087,1.21,-91,3,-15,.071,.029,7)),
          (.14,(.007,-.102,-.124,21,3,4,-.251,-.47,1.214,-43,1,1,.16,0,19)),
          (.207,(.067,-.167,-.141,26,8,37,-.073,-.578,1.174,5,-4,25,.17,0,39)),
          (.30,(.086,-.155,-.138,22,13,63,.086,-.447,1.114,56,-13,41,.168,0,47)),
          (.403,(.039,-.058,-.094,11,7,31,-.147,-.373,1.137,64,-7,24,.12,.067,28)),(.58,G)],
 'ChopWind':[(0,G),(.19,(-.057,.046,-.158,18,-8,-37,-.458,-.052,1.19,-56,46,16,0,0,3)),
             (.45,(-.068,.078,-.101,-4,-13,-43,-.469,-.004,1.590,-38,104,28,.041,.107,1)),
             (.66,(-.059,.078,-.06,-13,-11,-28,-.369,-.018,1.759,-18,122,35,.096,.190,4)),(.74,LIFT)],
 'Chop':[(0,LIFT),(.083,(-.022,.012,-.037,-8,-8,-21,-.34,-.056,1.738,-13,114,37,.175,.141,7)),
         (.18,(.036,-.142,-.135,26,3,22,-.121,-.573,1.318,4,-2,42,.297,0,25)),
         (.225,(.059,-.197,-.191,37,9,27,-.097,-.574,1.061,2,-46,46,.313,0,47)),
         (.28,LODGED),(.42,(.061,-.191,-.220,38,11,29,-.098,-.555,.995,3,-59,47,.313,0,37)),(.65,LODGED)],
 'Pullout':[(0,LODGED),(.15,(.026,-.173,-.247,43,7,27,-.098,-.555,.995,3,-59,58,.313,0,22)),
           (.29,(-.047,-.091,-.153,19,-7,-6,-.194,-.401,1.184,-9,-23,41,.276,0,7)),
           (.39,(-.079,.052,-.068,-11,-12,-29,-.434,-.131,1.421,-43,55,22,.216,.068,26)),
           (.53,(-.043,.048,-.093,-3,-8,-26,-.414,-.161,1.303,-49,43,10,.095,.079,22)),(.70,G)]}


def anchor_legs(r,feet):
    lower=0
    for side,s,target,q in feet:
        d=r.world('Leg'+side)[0]-target;length=(r.rest['Knee'+side].length+r.rest['Foot'+side].length)*.994
        lower=max(lower,d.z-math.sqrt(max(.003,length*length-d.x*d.x-d.y*d.y)))
    r.hip.z-=lower;r.ch.clear()
    for side,s,p,q in feet:
        r.two_bone('Leg'+side,'Knee'+side,'Foot'+side,p,(s*.18,-1,.04));r.world_rotation('Foot'+side,q)


def combat(r,pose):
    x,y,z,pitch,roll,yaw,wx,wy,wz,bearing,elev,shield,step,lift,cape=pose
    r.hip+=V((x,y,z));r.local('Hips',rot(pitch*.13,roll*.27,-yaw*.19))
    r.world_rotation('Body',rot(pitch,roll,yaw));r.world_rotation('Head',rot(pitch*.27,roll*.12,yaw*.23))
    feet=[]
    for side,s in [('L',1),('R',-1)]:
        p=r.neutral['Foot'+side].copy()+V((s*.05,-.104*s,0));q=rot(0,0,s*9)
        if s==1:p+=V((step*.12,-step,lift))
        feet.append((side,s,p,q))
    anchor_legs(r,feet)
    r.two_bone('ArmR','ElbowR','HandR',(wx,wy,wz),(-1,.30,-.35))
    a,b=math.radians(bearing),math.radians(elev);v=V((math.sin(a)*math.cos(b),-math.cos(a)*math.cos(b),math.sin(b)))
    edge=(r.neutral['BladeTip']-r.neutral['BladeBase']).normalized()
    r.world_rotation('HandR',edge.rotation_difference(v))
    # The shield covers the chest in guard, but leaves its side exposed on an overcommitted chop.
    arm_pos=V((.20+.0054*max(0,shield),-.435+.0018*abs(shield),1.249+.0022*min(0,shield)))
    r.two_bone('ArmL','ElbowL','HandL',arm_pos,(1,.14,-.30))
    r.world_rotation('BellShield',rot(-4+shield*.16,-5+roll*.19,shield))
    r.local('Cape',rot(cape+3,-roll*.28,-yaw*.23))


def running(r,t):
    u=t/GAIT;a=math.tau*u;w=math.cos(a)
    r.hip+=V((.028*w,-.018,-.122-.036*math.cos(2*a-1.08)))
    r.local('Hips',rot(2*math.sin(2*a),4*w,-13*w))
    r.world_rotation('Body',rot(17+3.5*math.cos(2*a-.9),-4*w,12*math.cos(a-.22)))
    r.world_rotation('Head',rot(5,1.5*w,2*math.cos(a-.4)))
    feet=[]
    for side,s in [('L',1),('R',-1)]:
        v=(u+(0 if s==1 else .5))%1;p=r.neutral['Foot'+side].copy();p.x+=s*.018;toe=0
        stride=SPEED*GAIT*DUTY
        if v<DUTY:p.y+=stride*(v/DUTY-.5)
        else:
            v=(v-DUTY)/(1-DUTY);lift=math.sin(math.pi*v)**1.5
            p.y+=stride*(.5-smooth(v))+SPEED*GAIT*(1-DUTY)*(v-3*v*v+2*v**3)
            p.z+=.184*lift;toe=15*math.sin(math.tau*v)*lift
        feet.append((side,s,p,rot(toe,0,3*s)))
        r.local('Arm'+side,rot(-12+s*(17 if s==1 else 22)*w,-s*12,s*5))
        r.local('Elbow'+side,rot(-25-11*max(0,-s*w),0,s*3))
    anchor_legs(r,feet)
    r.local('HandR',rot(29,3,13))
    r.world_rotation('BellShield',rot(-2+7*math.cos(a-.6),-8,8*math.cos(a-.4)))
    r.local('Cape',rot(22+10*math.cos(2*a-.97),4*w,11*math.cos(a-.81)))


def sample(r,kind,clip,t,duration):
    r.reset()
    if clip=='Run':running(r,t)
    elif clip in HUNT:combat(r,curve(HUNT[clip],t))
    elif clip in ('Guard','Idle'):
        k=math.sin(math.tau*t/duration);v=list(G)
        if clip=='Guard':
            v[2]-=.047;v[3]+=5;v[4]-=4;v[6]-=.034;v[8]+=.045
            v[7]+=.055;v[9]-=9;v[10]+=9;v[11]=-12
        v[0]+=.012*k;v[2]+=.012*k;v[3]+=2*k;v[9]+=3*k;v[14]+=2*k
        combat(r,v)
        if clip=='Guard':
            r.two_bone('ArmL','ElbowL','HandL',(.126,-.455,1.353+.014*k),(1,.1,-.25))
            r.world_rotation('BellShield',rot(-4,2,0))
    else:
        reaction(r,'hunter',t,duration,clip=='Fall')
        r.local('BellShield',rot(2,-5,4))
        if clip=='Fall':
            w=smooth((t/duration-.38)/.55)
            desired=V((0,-1,0)).rotation_difference(V((-.88,-.46,-.05)))
            r.world_rotation('HandR',r.world('HandR')[1].slerp(desired,w));r.ground(.003)


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.preferences.filepaths.save_version=0
    root=bpy.data.objects.new('Hunter',None);bpy.context.collection.objects.link(root)
    cloth=paint_material();cloth.name='Hunter — rain-dark leather and tarnished plate'
    bell=paint_material();bell.name='Bell fragments — bronze and verdigris'
    metal=next(n for n in bell.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    metal.inputs['Metallic'].default_value=.35;metal.inputs['Roughness'].default_value=.48
    nodes={}
    def add(part,parent,origin):
        if part.v:obj=part.instantiate(bell if part.name in ('ArmL','BellShield','HookBlade') else cloth,parent)
        else:
            obj=bpy.data.objects.new(part.name,None);bpy.context.collection.objects.link(obj);obj.parent=parent
            obj.empty_display_type='PLAIN_AXES';obj.empty_display_size=.055
        obj.location=part.pivot-origin;nodes[part.name]=obj
        for child in part.children:add(child,obj,part.pivot)
    add(build_parts(),root,V((0,0,0)))
    rig=Rig(nodes);sc=bpy.context.scene;sc.render.fps=FPS;sc.frame_start=1;start=1
    for clip,duration in DUR.items():
        sc.timeline_markers.new(clip,frame=start)
        for tag,offset in {'Sweep':[('Contact',14),('Centre',20),('End',30)],
                           'Chop':[('Contact',18),('Ground',28)],'Pullout':[('Release',29)]}.get(clip,[]):
            sc.timeline_markers.new(clip+' / '+tag,frame=start+offset)
        write_clip(rig,'hunter',clip,duration,start,sampler=sample,extra_joints=('BellShield',),full_rate=clip!='Idle')
        start+=round(FPS*duration)+10
    sc.frame_end=start-10;sc.frame_set(1)
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_distance=3.4;area.spaces.active.region_3d.view_location=(0,0,1.01)
            area.spaces.active.region_3d.view_rotation=V((2.8,-5,2.7)).to_track_quat('Z','Y')
            area.spaces.active.shading.color_type='VERTEX';area.spaces.active.overlay.show_overlays=False
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'hunter.blend'))
    assets=HERE.parent/'dist'/'assets';assets.mkdir(parents=True,exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(assets/'hunter.glb'),export_format='GLB',export_yup=True,
        export_animations=True,export_animation_mode='ACTIONS',export_merge_animation='NLA_TRACK',
        export_force_sampling=False,export_frame_range=False,export_anim_slide_to_zero=True,
        export_apply=True,export_current_frame=True,export_vertex_color='MATERIAL')


if __name__=='__main__':build()
