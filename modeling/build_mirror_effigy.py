"""Blender 4.5+ source for the Mirror Effigy.

blender -b --python modeling/build_mirror_effigy.py
Feet on Z=0, sculpture faces Blender -Y (glTF +Z). Rigid joint meshes are
independently animatable after a normal Three.js clone. The two mirror sockets
define the broken mirror's true optical normal, including during casting.
"""
import math
import sys
from pathlib import Path
import bpy
from mathutils import Vector as V

HERE=Path(__file__).resolve().parent
sys.dont_write_bytecode=True
sys.path.insert(0,str(HERE))
from characters import Part,paint_material
from chapter_characters import plate
from character_motion import Rig,rot,limit,smooth,between
from hero_combat import curve


SHALE='#58676a'
GRANITE='#788383'
COLD='#89908b'
SHADOW='#363f43'
GRAVEL='#6a716b'
CHALK='#b9bdb0'
SILVER='#c8d2c8'
GLASS='#80a6ac'
GLINT='#c3d8d5'
GOLD='#b49a61'
LAPIS='#5eacba'
BRASS='#8b805c'
FPS=100
GAIT=.88
SPEED=1.80
DUTY=.46
CLIPS={'Idle':2.80,'Run':GAIT,'Wind':.85,'Smash':.72,'Stagger':.30,'Fall':.96}


def ashlar(p,center,dim,color,bevel=.16,shear=0,turn=0):
    """A chipped block: offset octagonal bevels catch light from the high camera."""
    x,y,z=center;w,d,h=dim
    outline=[(-.5+bevel,-.5),(.5-bevel*.73,-.5),(.5,-.5+bevel),
             (.5,.5-bevel),(.5-bevel*1.35,.5),(-.5+bevel,.5),
             (-.5,.5-bevel),(-.5,-.5+bevel*.8)]
    a=math.radians(turn);c=math.cos(a);s=math.sin(a);verts=[]
    for level,k in [(-.5,.79),(-.32,1),(.30,.99),(.5,.76)]:
        for u,v in outline:
            xx=w*u*k;yy=d*v*k
            verts.append((x+c*xx-s*yy+shear*level,y+s*xx+c*yy,z+h*level))
    faces=[tuple(reversed(range(8)))]
    for row in range(3):
        faces.extend((row*8+i,row*8+(i+1)%8,(row+1)*8+(i+1)%8,(row+1)*8+i) for i in range(8))
    faces.append(tuple(range(24,32)))
    p.solid(verts,faces,color,.069)


def seam(p,path,r=.011,color=LAPIS):
    for a,b in zip(path,path[1:]):
        p.axis(a,b,r,r*.78,color,5)


def slab_arm(p,a,b,w,d,col):
    # Cross section is wider on the outside of the segment and has a flat face
    # towards the player, unlike a smooth round limb.
    a,b=V(a),V(b);axis=(b-a).normalized()
    bx=axis.cross(V((0,-1,0))).normalized();by=axis.cross(bx).normalized()
    ring=[(-.34,-.5),(.29,-.5),(.5,-.28),(.5,.32),(.3,.5),(-.36,.5),(-.5,.23),(-.5,-.31)]
    verts=[]
    for t,k in [(0,.69),(.12,.94),(.27,1),(.83,.89),(1,.62)]:
        origin=a.lerp(b,t)
        verts.extend(origin+bx*(w*u*k)+by*(d*v*k) for u,v in ring)
    faces=[tuple(reversed(range(8)))]
    for row in range(4):
        faces.extend((8*row+i,8*row+(i+1)%8,8*(row+1)+(i+1)%8,8*(row+1)+i) for i in range(8))
    faces.append(tuple(range(32,40)));p.solid(verts,faces,col,.08)


def mirror_fragment(p,xyz,points,colors,depth=.021):
    """Split each silver shard into separate hard facets with a ridged face."""
    c=V(xyz);corners=[c+V((x,0,z)) for x,z in points]
    n=len(corners);verts=corners+[v+V((0,depth,0)) for v in corners]
    hub=sum(corners,V((0,0,0)))/n+V((.006,-.014,.002))
    verts.append(hub); faces=[];palette=[]
    for i in range(n):
        faces.append((i,(i+1)%n,2*n));palette.append(colors[i%len(colors)])
        faces.append((i,n+i,n+(i+1)%n,(i+1)%n));palette.append(SHALE)
    faces.append(tuple(reversed(range(n,2*n))));palette.append(GLASS)
    p.solid(verts,faces,palette,.022)


def frame_piece(p,center,a,b,rx,rz,thickness):
    """A cast silver section with a raised lip, inset dark band and chipped ends."""
    x,y,z=center
    steps=max(2,math.ceil((b-a)/9))
    angles=[math.radians(a+(b-a)*i/steps) for i in range(steps+1)]
    shape=[(-thickness,.037),(.008,.043),(.024,.01),(.015,-.023),
           (0,-.043),(-.016,-.033),(-thickness*.49,-.017),(-thickness+.006,-.031),(-thickness-.009,-.008)]
    verts=[]
    for angle in angles:
        for offset,depth in shape:
            verts.append((x+(rx+offset)*math.cos(angle),y+depth,z+(rz+offset)*math.sin(angle)))
    n=len(shape);faces=[];colors=[]
    for j in range(steps):
        for i,col in enumerate([GRAVEL,CHALK,SILVER,GLINT,SILVER,'#7f8e91','#4c6167',SILVER,GLASS]):
            faces.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i));colors.append(col)
    faces.extend((tuple(reversed(range(n))),tuple(n*steps+i for i in range(n))))
    colors.extend([CHALK,GRAVEL]);p.solid(verts,faces,colors,.03)


def build_body():
    hips=Part('Hips',(0,0,1.09));body=hips.joint('Body',(0,0,1.19))
    ashlar(hips,(0,.012,1.10),(.54,.375,.235),SHALE,.19)
    ashlar(hips,(0,0,1.013),(.63,.394,.092),GRANITE,.21)
    for x,y,z,d in [(-.206,-.122,.979,.243),(.05,-.151,1,.23),(.216,.088,1.024,.192)]:
        ashlar(hips,(x,y,z),(d,.179,.166),GRAVEL,.22,shear=.024)
    body.axis((0,0,1.078),(0,0,1.394),.159,.178,SHADOW,8)
    ashlar(body,(0,.005,1.336),(.46,.36,.15),GRANITE,.18,shear=-.038)
    ashlar(body,(0,.006,1.467),(.56,.41,.145),SHALE,.19,shear=.025)
    ashlar(body,(0,.007,1.655),(.71,.45,.267),GRANITE,.22,shear=.035)
    ashlar(body,(.014,.021,1.844),(.79,.484,.198),COLD,.18,shear=-.027)
    ashlar(body,(-.018,.024,1.946),(.54,.346,.116),GRAVEL,.22)
    plate(body,(.027,-.232,1.717),(1,0,0),(0,0,1),
          [(-.204,.129),(.174,.154),(.221,.054),(.132,-.099),(-.043,-.167),(-.218,-.051)],.026,COLD,SHALE)
    # Lapis-filled fractures continue between separate torso plates.
    inlay=body.joint('ChestInlay',(0,-.24,1.7))
    seam(inlay,[(-.206,-.249,1.932),(-.112,-.255,1.849),(-.138,-.257,1.79),(-.043,-.259,1.747),
                (-.084,-.261,1.662),(.034,-.25,1.581),(.001,-.223,1.523)],.016)
    seam(inlay,[(-.043,-.261,1.747),(.023,-.257,1.781),(.112,-.254,1.755)],.010,GOLD)
    seam(inlay,[(-.083,-.253,1.664),(-.145,-.249,1.632),(-.201,-.244,1.64)],.008)
    seam(inlay,[(.21,.225,1.918),(.105,.251,1.855),(.122,.248,1.791),
                (.038,.244,1.72),(.071,.226,1.667)],.012)
    for h in (1.31,1.434,1.924):
        body.axis((.11,-.19,h),(.222,-.151,h+.009),.008,.006,GOLD,5)
    head=body.joint('Head',(-.034,.018,1.953))
    ashlar(head,(-.035,.01,2.002),(.26,.258,.12),SHADOW,.16)
    ashlar(head,(-.047,.03,2.226),(.36,.326,.466),SHALE,.2,shear=-.074)
    # A pale stone face polished completely blank; the forehead and chin have
    # only broad uninterrupted planes, with no sockets or facial features.
    mask=[(-.142,.145),(-.069,.195),(.093,.183),(.160,.109),(.149,-.075),
          (.061,-.205),(-.002,-.228),(-.109,-.145),(-.158,-.013)]
    plate(head,(-.048,-.117,2.24),(1,0,0),(0,0,1),[(x*1.09,z*1.056) for x,z in mask],.081,SHADOW)
    mirror_fragment(head,(-.048,-.176,2.24),mask,[CHALK,'#c8c8ba','#bcc1b4','#b4bbaf',
                                                          '#a5b0a6','#aeb5aa','#b7bdb0'],.042)
    ashlar(head,(-.067,.060,2.447),(.301,.281,.087),COLD,.22,shear=-.037)
    for k in range(2):
        ashlar(head,(.104,.014+k*.094,2.32-k*.05),(.082,.084,.18),GRAVEL,.22,turn=16)
    for side,s in [('L',1),('R',-1)]:
        sx=.355*s;shoulder=(sx,.005,1.856)
        elbow=(s*(.468 if s>0 else .486),-.016,1.499)
        wrist=(s*(.537 if s>0 else .565),-.102,1.173)
        arm=body.joint('Arm'+side,shoulder)
        slab_arm(arm,shoulder,elbow,.237 if s>0 else .268,.228,GRANITE)
        ashlar(arm,(sx,.012,1.861),(.322,.329,.216),COLD,.22,shear=s*.036,turn=s*7)
        ashlar(arm,(sx+s*.026,.011,1.755),(.31,.286,.086),SHALE,.18,turn=-s*7)
        fore=arm.joint('Elbow'+side,elbow)
        fore.axis((elbow[0],elbow[1],elbow[2]+.051),(elbow[0],elbow[1],elbow[2]-.072),.101,.097,SHADOW,8)
        slab_arm(fore,V(elbow).lerp(V(wrist),.075),wrist,.236 if s>0 else .298,.246 if s>0 else .279,
                 COLD if s<0 else GRANITE)
        ashlar(fore,(s*.523,-.065,1.292),(.247 if s>0 else .315,.261,.081),SHALE,.21)
        if s<0:
            seam(fore,[(-.481,-.135,1.432),(-.515,-.172,1.382),(-.496,-.182,1.344),(-.555,-.194,1.293)],.012)
        hand=fore.joint('Hand'+side,wrist)
        ashlar(hand,(wrist[0],-.125,1.111),(.199 if s>0 else .236,.196,.156),GRANITE,.18)
        for j in range(3):
            xx=wrist[0]+(j-1)*.061
            ashlar(hand,(xx,-.16,1.033+.024*abs(j-1)),(.056,.075,.131),GRAVEL,.19,shear=s*.012)
        ashlar(hand,(wrist[0]-s*.101,-.147,1.082),(.080,.097,.085),COLD,.22)
        hip=(s*.159,.004,1.066);knee=(s*.205,-.043,.593);ankle=(s*.211,.036,.170)
        leg=hips.joint('Leg'+side,hip)
        slab_arm(leg,hip,knee,.252,.262,GRANITE)
        ashlar(leg,(s*.184,-.019,.858),(.256,.265,.099),SHALE,.21)
        shin=leg.joint('Knee'+side,knee)
        ashlar(shin,(knee[0],-.075,.587),(.259,.286,.19),COLD,.18,shear=.027*s)
        slab_arm(shin,V(knee).lerp(V(ankle),.13),ankle,.219,.223,GRAVEL)
        ashlar(shin,(s*.212,.012,.292),(.210,.224,.092),SHALE,.16)
        seam(shin,[(s*.204,-.135,.522),(s*.169,-.118,.467),(s*.194,-.107,.432)],.010,
             LAPIS if s<0 else GOLD)
        foot=shin.joint('Foot'+side,ankle)
        ashlar(foot,(ankle[0],-.058,.077),(.264,.40,.154),GRANITE,.19,shear=.016*s)
        ashlar(foot,(ankle[0],.002,.15),(.208,.249,.084),SHALE,.18)
        if side=='L':
            # Broken silver frame keys into the pauldron instead of a hand.
            mp=(.408,-.015,1.85);mirror=arm.joint('Mirror',mp)
            center=(.535,-.077,2.124)
            ashlar(mirror,(.512,-.050,1.859),(.247,.166,.187),BRASS,.23,turn=-11)
            for a,b in [(-83,-31),(-27,39),(52,119),(135,185),(190,214)]:
                frame_piece(mirror,center,a,b,.365,.424,.063)
            glass=mirror.joint('MirrorSilver',center)
            mirror_fragment(glass,center,[(.241,.250),(.118,.302),(.083,.181),(.161,.062),(.227,.116)],
                            [GLINT,'#9bb9bc',GLASS,'#627f86'])
            mirror_fragment(glass,center,[(.272,-.023),(.303,.121),(.216,.082),(.163,.004),(.240,-.126)],
                            ['#93b7bb',SILVER,GLASS])
            mirror_fragment(glass,center,[(-.228,.264),(-.110,.322),(-.156,.221),(-.236,.14)],
                            [GLASS,'#b8d2cf','#78939b'])
            mirror_fragment(glass,center,[(.14,-.270),(.205,-.227),(.195,-.142),(.124,-.191)],
                            [GLASS,GLINT,'#81989a'])
            for a in (-50,16,85,157):
                angle=math.radians(a)
                px=center[0]+.335*math.cos(angle);pz=center[2]+.395*math.sin(angle)
                mirror.axis((px,-.083,pz),(px,-.129,pz),.016,.019,GOLD,6)
            mirror.joint('MirrorFocus',(.535,-.13,2.124))
            mirror.joint('MirrorAim',(.535,-.43,2.124))
    return hips


def planted(r,feet):
    lower=0
    for s,name,p,rotation in feet:
        d=r.world('Leg'+name)[0]-p
        max_reach=(r.rest['Knee'+name].length+r.rest['Foot'+name].length)*.992
        lower=max(lower,d.z-math.sqrt(max(.001,max_reach**2-d.x**2-d.y**2)))
    r.hip.z-=lower
    r.ch.clear()
    for s,name,p,rotation in feet:
        r.two_bone('Leg'+name,'Knee'+name,'Foot'+name,p,(.21*s,-1,.04))
        r.world_rotation('Foot'+name,rotation)


def gait(r,t,run):
    u=t/(GAIT if run else CLIPS['Idle']);a=math.tau*u;w=math.cos(a)
    if run:
        r.hip+=V((.048*w,-.015,-.124-.035*math.cos(2*a-1.1)))
        r.local('Hips',rot(2.5*math.sin(2*a),4*w,-10*w))
        r.world_rotation('Body',rot(12+3.2*math.cos(2*a-.8),-5*math.cos(a-.2),10*math.cos(a-.31)))
        r.world_rotation('Head',rot(4+2*math.cos(2*a-.9),-2*w,2*math.cos(a-.35)))
    else:
        r.hip+=V((.009*math.sin(a),0,-.052+.009*math.sin(a)))
        r.local('Body',rot(3+1.7*math.sin(a),-2.5+1.4*math.sin(a-.3),-5+3*math.sin(a-.2)))
        r.local('Head',rot(-2+1.1*math.sin(a-.5),1.4,6-2.9*math.sin(a-.42)))
    feet=[]
    for side,s in [('L',1),('R',-1)]:
        p=r.neutral['Foot'+side].copy();toe=0;p.x+=s*.021
        if run:
            q=(u+(0 if s==1 else .5))%1;stride=SPEED*GAIT*DUTY
            if q<DUTY:
                p.y+=stride*(q/DUTY-.5)
            else:
                v=(q-DUTY)/(1-DUTY);rise=math.sin(math.pi*v)**1.45
                p.y+=stride*(.5-smooth(v))+SPEED*GAIT*(1-DUTY)*(v-3*v*v+2*v**3)
                p.z+=.195*rise;toe=16*math.sin(math.tau*v)*rise
        else:
            p.y-=s*.059
        feet.append((s,side,p,rot(toe,0,s*4)))
        swing=(w if s>0 else -w)*(.62 if s>0 else 1)
        r.local('Arm'+side,rot(-9+(18*swing if run else 2*math.sin(a)),-s*(14+(4*w if run else 1)),4*s))
        r.local('Elbow'+side,rot(-17-(11*max(0,-swing) if run else 2*math.sin(a-.25)),0,3*s))
        r.local('Hand'+side,rot(5,-2*s,3*s))
    planted(r,feet)
    r.world_rotation('Mirror',rot(-7+(3*math.cos(2*a-.82) if run else 2*math.sin(a-.45)),
                                  13+3*math.cos(a-.5),-24+4*math.sin(a-.54)))


# x,y,z pelvis; ribcage angles; left shoulder and elbow; right shoulder and
# elbow; mirror world pitch, roll and yaw. Wind's final pose and Smash's
# opening pose are the same sample.
PREP=[
 (0,(0,0,-.052, 3,-2,-5, -9,-16,-17, -9,15,-17, -7,13,-24)),
 (.46,(-.05,.025,-.12, 15,-13,-24, -26,-27,-36, 12,23,-13, 8,31,-46)),
 (1,(-.082,.055,-.153, -5,-16,-37, -77,-36,-38, 20,29,-33, -9,19,-14)),
 (1.42,(-.019,.005,-.130, 7,-8,-16, -91,-27,-29, 3,31,-22, -5,8,-7)),
 (2,(.071,-.145,-.175, 31,12,35, -107,-12,-12, -41,25,-13, 0,0,0)),
 (2.29,(.078,-.128,-.170, 26,13,43, -99,-15,-16, -34,24,-17, 5,-7,7)),
 (2.64,(.021,-.055,-.107, 13,6,18, -54,-22,-28, -16,20,-20, 2,8,-2)),
 (3,(0,0,-.052, 3,-2,-5, -9,-16,-17, -9,15,-17, -7,13,-24))]


def cast(r,u):
    x,y,z,pitch,roll,yaw,al,awl,el,ar,awr,er,mp,mr,my=curve(PREP,u)
    r.hip+=V((x,y,z));r.local('Hips',rot(pitch*.2,roll*.25,-yaw*.17))
    r.world_rotation('Body',rot(pitch,roll,yaw));r.world_rotation('Head',rot(.31*pitch,-.15*roll,.19*yaw))
    r.local('ArmL',rot(al,awl,-8));r.local('ElbowL',rot(el,0,3));r.local('HandL',rot(11,0,-8))
    r.local('ArmR',rot(ar,awr,13));r.local('ElbowR',rot(er,-3,-3));r.local('HandR',rot(-7,0,4))
    r.world_rotation('Mirror',rot(mp,mr,my))
    feet=[]
    for side,s in [('L',1),('R',-1)]:
        p=r.neutral['Foot'+side].copy()+V((s*.039,-s*.090,0))
        feet.append((s,side,p,rot(0,0,s*7)))
    planted(r,feet)


def react(r,t,duration,fall):
    u=t/duration
    keys=[(0,(0,0,0)),(.15,(-13,9,.34)),(.42,(-41,18,.80)),(.70,(-88,21,1)),
          (.82,(-77,20,.76)),(1,(-85,18,.59))] if fall else [
              (0,(0,0,0)),(.26,(-18,-13,.78)),(.53,(-12,-7,.57)),(1,(0,0,0))]
    pitch,bank,f=curve(keys,u)
    r.local('Hips',rot(pitch,bank,5*f));r.local('Body',rot(4-8*f,-bank*.35,-9*f))
    r.local('Head',rot(-3-9*f,0,10*f))
    for side,s in [('L',1),('R',-1)]:
        r.local('Arm'+side,rot(-8-(30+9*s)*f,-s*(13+34*f),s*7))
        r.local('Elbow'+side,rot(-17-16*f,0,s*4))
        r.local('Hand'+side,rot(4+8*f,0,s*4))
        r.local('Leg'+side,rot(-7-(20+6*s)*f,-s*7*f,0))
        r.local('Knee'+side,rot(10+(36-11*s)*f,0,0))
        r.local('Foot'+side,rot(-4-8*f,0,s*3))
    r.local('Mirror',rot(-3+8*f,11+5*f,-16+12*f))
    if fall:
        k=smooth((u-.46)/.44)
        for side,s in [('L',1),('R',-1)]:
            for n,goal in [('Leg',rot(6+4*s,-s*9,0)),('Knee',rot(5,0,0)),
                           ('Foot',rot(0,0,s*9)),('Arm',rot(5,-s*(30+4*s),s*4)),
                           ('Elbow',rot(-5,0,s*8))]:
                joint=n+side;r.local(joint,r.q[joint].slerp(goal,k))
    r.ground(.003)


def sample(r,name,t):
    r.reset()
    if name in ('Idle','Run'):gait(r,t,name=='Run')
    elif name=='Wind':cast(r,t/.85)
    elif name=='Smash':
        # Begin precisely at the held wind pose, reach the optical normal on
        # the release marker, then absorb recoil before lowering the frame.
        u=curve([(0,(1,)),(.065,(1.12,)),(.12,(1.54,)),(.18,(2,)),(.26,(2.29,)),
                 (.43,(2.64,)),(.72,(3,))],t)[0]
        cast(r,u)
    else: react(r,t,CLIPS[name],name=='Fall')


def create_effigy_clips(nodes):
    rig=Rig(nodes);scene=bpy.context.scene;scene.render.fps=FPS
    joints=[n for n in nodes if n in ('Hips','Body','Head','Mirror') or
            any(n==prefix+side for prefix in ('Arm','Elbow','Hand','Leg','Knee','Foot') for side in ('L','R'))]
    start=1
    for name,duration in CLIPS.items():
        length=round(duration*FPS);step=1 if name in ('Run','Smash') else 2
        frames=sorted(set([*range(0,length+1,step),length]))
        rotations={j:[] for j in joints};translations=[]
        for f in frames:
            sample(rig,name,f/FPS);translations.append(tuple(rig.hip))
            for j in joints:
                q=rig.q[j].normalized();arr=rotations[j]
                if arr and sum(i*k for i,k in zip(q,arr[-1]))<0:q.negate()
                arr.append(tuple(q))
        for j in joints:
            obj=nodes[j];obj.rotation_mode='QUATERNION'
            action=bpy.data.actions.new(name+' • '+j);slot=action.slots.new('OBJECT',j)
            bag=action.layers.new('Carved poses').strips.new(type='KEYFRAME').channelbag(slot,ensure=True)
            paths=[('rotation_quaternion',rotations[j])]
            if j=='Hips':paths.append(('location',translations))
            for path,values in paths:
                animated=any(max(val[i] for val in values)-min(val[i] for val in values)>.000001 for i in range(len(values[0])))
                sample_ids=range(len(frames)) if animated else [0,len(frames)-1]
                for i in range(len(values[0])):
                    fc=bag.fcurves.new(path,index=i);fc.keyframe_points.add(len(sample_ids))
                    for p,k in zip(fc.keyframe_points,sample_ids):p.co=(frames[k],values[k][i]);p.interpolation='LINEAR'
                    fc.update()
            track=obj.animation_data_create().nla_tracks.new();track.name=name
            strip=track.strips.new(name,start,action);strip.action_slot=slot;strip.extrapolation='NOTHING'
        scene.timeline_markers.new(name,frame=start)
        if name=='Smash':scene.timeline_markers.new('Smash / Mirror release',frame=start+18)
        start+=length+10
    scene.frame_start=1;scene.frame_end=start-10;scene.frame_set(1)


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.preferences.filepaths.save_version=0
    root=bpy.data.objects.new('Effigy',None);bpy.context.collection.objects.link(root)
    stone=paint_material();stone.name='Carved rainstone'
    silver=paint_material();silver.name='Tarnished silver, broken mirror glass'
    ink=paint_material();ink.name='Lapis and gold in the fractures'
    for mat,metal,rough in [(stone,.06,.86),(silver,.47,.32),(ink,.2,.52)]:
        shader=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        shader.inputs['Metallic'].default_value=metal;shader.inputs['Roughness'].default_value=rough
        if mat==ink:
            shader.inputs['Emission Color'].default_value=(.037,.15,.16,1)
            shader.inputs['Emission Strength'].default_value=.58
    nodes={}
    def assemble(part,parent,origin):
        if part.v:
            mat=silver if part.name in ('Mirror','MirrorSilver') else (ink if part.name=='ChestInlay' else stone)
            obj=part.instantiate(mat,parent)
        else:
            obj=bpy.data.objects.new(part.name,None);obj.empty_display_type='PLAIN_AXES';obj.empty_display_size=.053
            bpy.context.collection.objects.link(obj);obj.parent=parent
        obj.location=part.pivot-origin;nodes[part.name]=obj
        for child in part.children:assemble(child,obj,part.pivot)
    sculpture=build_body()
    def height(part):
        part.pivot.z*=1.0375
        part.v=[(x,y,z*1.0375) for x,y,z in part.v]
        for child in part.children:height(child)
    height(sculpture)
    assemble(sculpture,root,V((0,0,0)))
    create_effigy_clips(nodes)
    for a in bpy.context.screen.areas:
        if a.type=='VIEW_3D':
            a.spaces.active.region_3d.view_distance=4.0;a.spaces.active.region_3d.view_location=(0,0,1.29)
            a.spaces.active.region_3d.view_rotation=V((3,-5,2.6)).to_track_quat('Z','Y')
            a.spaces.active.shading.color_type='VERTEX';a.spaces.active.overlay.show_overlays=False
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'effigy.blend'))
    assets=HERE.parent/'dist'/'assets';assets.mkdir(exist_ok=True,parents=True)
    bpy.ops.export_scene.gltf(filepath=str(assets/'effigy.glb'),export_format='GLB',export_yup=True,
        export_animations=True,export_animation_mode='ACTIONS',export_merge_animation='NLA_TRACK',
        export_force_sampling=False,export_frame_range=False,export_anim_slide_to_zero=True,
        export_apply=True,export_current_frame=True,export_vertex_color='MATERIAL')


if __name__=='__main__':build()
