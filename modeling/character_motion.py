"""Author rigid-joint animation in Blender. Distances are in metres, angles in degrees.

The clip tables store animator poses, not engine movement. Planted ankles are solved in
model space. Combat hands have explicit pose targets, which keeps the bell or blade
clear of the chest even when the waist twists sharply. All exported channels are
regular per-object Blender Actions in clearly named NLA tracks.
"""
from math import sin,cos,pi,radians,sqrt,ceil
import math
import bpy
from mathutils import Vector,Quaternion,Euler
from hero_combat import READY,TAKES,curve


V=Vector
I=Quaternion((1,0,0,0))
FPS=100
# Clip cycle (s), single-foot support fraction, game movement speed (m/s).
GAITS={'hero':(.56,.34,4.10),'hollow':(.50,.38,2.15),'warden':(.82,.46,2.05),
       'guard':(.66,.43,2.05),'cantor':(.63,.43,1.85),'prior':(.86,.45,2.00)}


def rot(x=0,y=0,z=0):
    return Euler(tuple(map(radians,(x,y,z))),'XYZ').to_quaternion()


def limit(x,lo=0,hi=1):
    return min(hi,max(lo,x))


def smooth(x):
    x=limit(x)
    return x*x*(3-2*x)


def between(keys,t):
    if t<=keys[0][0]: return keys[0][1]
    for (a,va),(b,vb) in zip(keys,keys[1:]):
        if t<=b:
            u=smooth((t-a)/(b-a))
            return tuple(i+(j-i)*u for i,j in zip(va,vb))
    return keys[-1][1]


class Rig:
    def __init__(self,nodes):
        self.nodes=nodes
        self.rest={n:o.location.copy() for n,o in nodes.items()}
        self.parents={n:(o.parent.name if o.parent and o.parent.name in nodes else None) for n,o in nodes.items()}
        self.support={}
        for name,o in nodes.items():
            if o.type=='MESH':
                self.support[name]=[v.co.copy() for v in o.data.vertices]
        self.reset()
        self.neutral={n:self.world(n)[0] for n in nodes}

    def reset(self):
        self.q={n:I.copy() for n in self.nodes}
        self.hip=self.rest['Hips'].copy()
        self.ch={}

    def world(self,n):
        if n not in self.ch:
            p=self.parents[n]
            xyz=self.hip if n=='Hips' else self.rest[n]
            if p:
                origin,orient=self.world(p)
                self.ch[n]=(origin+orient@xyz,orient@self.q[n])
            else:
                self.ch[n]=(xyz.copy(),self.q[n].copy())
        return self.ch[n]

    def local(self,n,q):
        self.q[n]=q
        self.ch.clear()

    def world_rotation(self,n,q):
        parent=self.parents[n]
        self.local(n,self.world(parent)[1].inverted()@q if parent else q)

    def two_bone(self,a,b,c,target,pole):
        """Reach with fixed link lengths and a deliberately posed elbow/knee plane."""
        origin,parent_q=self.world(a)[0],self.world(self.parents[a])[1]
        target=V(target); pole=V(pole)
        ra,rb=self.rest[b],self.rest[c]
        la,lb=ra.length,rb.length
        axis=(target-origin).normalized()
        dist=limit((target-origin).length,abs(la-lb)+.0001,la+lb-.00005)
        j=(la*la-lb*lb+dist*dist)/(2*dist)
        bend=pole-axis*axis.dot(pole)
        if bend.length<.0001:
            bend=axis.orthogonal()
        elbow=origin+axis*j+bend.normalized()*sqrt(max(0,la*la-j*j))
        qa=ra.rotation_difference(parent_q.inverted()@(elbow-origin))
        self.local(a,qa)
        qb=rb.rotation_difference(self.world(a)[1].inverted()@(origin+axis*dist-elbow))
        self.local(b,qb)

    def bottom(self,n):
        pos,q=self.world(n)
        vertical=q.inverted()@V((0,0,1))
        return pos.z+min(vertical.dot(v) for v in self.support[n])

    def ground(self,extra=0):
        lowest=99
        for n in self.support:
            lowest=min(lowest,self.bottom(n))
        self.hip.z+=extra-lowest
        self.ch.clear()


def common(rig,kind,t,run=False):
    boss=kind in ('warden','prior'); hero=kind=='hero'
    cycle=GAITS[kind][0] if run else (2.4 if hero else (3.2 if boss else 2.0))
    phase=t/cycle*2*pi
    scale=rig.neutral['Hips'].z/.78
    k=sin(phase); c=cos(phase)
    if run:
        # Weight compresses after heel contact and rises into each flight.
        drop=(-.148 if hero else (-.105 if boss else -.11))-.038*cos(2*phase-1.08)
        rig.hip+=V((.024*k,-.015,drop))*scale
        rig.local('Hips',rot(0,3*k,-7*k))
        rig.local('Body',rot(14 if hero else (19 if not boss else 11),-4*k,12*k))
        rig.local('Head',rot(-9,2*k,-4*k))
        if hero:
            # The left hip moves forwards as the right shoulder and arm drive.
            # The breastplate and belt cross on different frames.
            weight=cos(phase-.15)
            rig.hip.x+=.021*weight
            rig.hip.y+=.018*sin(2*phase-.2)
            rig.local('Hips',rot(2.5*sin(2*phase-.35),5.0*weight,-16*weight))
            rig.world_rotation('Body',rot(18+5*cos(2*phase-1.1),-5*cos(phase-.28),18*cos(phase-.34)))
            rig.world_rotation('Head',rot(3+1.9*cos(2*phase-1.52),1.8*cos(phase-.49),3*cos(phase-.52)))
    else:
        rig.hip+=V((.008*k,0,-.056+.012*(1-c)))*scale
        rig.local('Body',rot(5-1.8*c,1.5*k,-6+2*k))
        rig.local('Head',rot(-4+1.1*c,0,5-3*k))
    targets=[]
    for side,s in [('L',1),('R',-1)]:
        u=(t/cycle+(0 if side=='L' else .5))%1
        ankle=rig.neutral['Foot'+side].copy()
        toe=0
        if run:
            _,duty,speed=GAITS[kind]
            stride=speed*cycle*duty
            if u<duty:
                # Exactly -movementSpeed in a running instance's ground frame.
                ankle.y+=stride*(u/duty-.5)
            else:
                swing=(u-duty)/(1-duty)
                lift=sin(pi*swing)**1.45
                # Hermite swing keeps the takeoff/landing horizontal velocity at
                # belt speed while the boot passes under the pelvis.
                tangent=speed*cycle*(1-duty)*(swing-3*swing*swing+2*swing**3)
                ankle.y+=stride*(.5-smooth(swing))+tangent
                ankle.z+=(.175 if boss else .242)*scale*lift
                toe=(13 if boss else 20)*sin(2*pi*swing)*lift
        else:
            ankle.y+=-.06*scale*s
            ankle.x+=.018*scale*s
        targets.append((side,s,ankle,toe))
        if run:
            swing=(25 if hero else (16 if boss else 30))*sin(phase+(0 if side=='R' else pi))
            rig.local('Arm'+side,rot(-10+swing,-s*9,s*5))
            rig.local('Elbow'+side,rot(-27-14*max(0,-swing/30),0,0))
            if hero:
                arm_phase=cos(phase-.37)*(1 if side=='R' else -1)
                rig.local('Arm'+side,rot(-18-(30 if side=='R' else 23)*arm_phase,
                                         -s*(13+4*arm_phase),s*(7+5*arm_phase)))
                rig.local('Elbow'+side,rot(-33-(21 if side=='R' else 13)*max(0,arm_phase),
                                           0,s*(3+6*arm_phase)))
                if side=='R':
                    rig.local('HandR',rot(10+9*arm_phase,8+5*arm_phase,-6*arm_phase))
        else:
            rig.local('Arm'+side,rot(-6+1.8*k,-s*8,0))
            rig.local('Elbow'+side,rot(-10-3*(1-c),0,0))
    if run:
        # Keep both intended ankle targets inside the two-link reach envelope
        # even at maximum stride, so the support foot never creeps at toe-off.
        lower=0
        for side,s,ankle,toe in targets:
            d=rig.world('Leg'+side)[0]-ankle
            reach=(rig.rest['Knee'+side].length+rig.rest['Foot'+side].length)*.992
            max_z=sqrt(max(.001,reach**2-d.x**2-d.y**2))
            lower=max(lower,d.z-max_z)
        rig.hip.z-=lower
        rig.ch.clear()
    for side,s,ankle,toe in targets:
        rig.two_bone('Leg'+side,'Knee'+side,'Foot'+side,ankle,(.09*s,-1,.05))
        rig.world_rotation('Foot'+side,rot(toe))
    rig.local('Cape',rot((15 if run else 5)+(7 if run else 4)*sin(phase-.8),
                          0,(6 if run else 3)*sin(phase-1.1)))
    if hero:
        if run:
            rig.local('Cape',rot(23+14*cos(2*phase-1.36),5*cos(phase-1.05),13*cos(phase-1.23)))
        lamp_world=rot((17*cos(phase-1.05) if run else 3*k),6*sin(phase-.8) if run else 0,
                       9*cos(phase-1.20) if run else 2*k)
        rig.world_rotation('Lantern',lamp_world)
    elif kind=='warden':
        rig.world_rotation('Bell',rot(12*sin(phase-.75) if run else 4*k,-7 if run else 0,0))
    if kind=='guard':
        rig.local('ArmL',rot(-24+(6*k if run else 0),-13,10))
        rig.local('ElbowL',rot(-32,0,2))
    if kind in ('prior','cantor'):
        # The weighted candelabra remains legible while the elbow absorbs the gait.
        rig.local('ArmR',rot(-13+(6*k if run else 0),12,-4))
        rig.local('ElbowR',rot(-16-3*c,0,0))
        rig.world_rotation('HandR',rot(6+(5*k if run else 1.5*c),4,0))
        rig.local('ArmL',rot(-23+(5*k if run else 0),-8,5))
        rig.local('ElbowL',rot(-39-2*k,-2,6))


def hero_guard(rig,v):
    x,y,z,pitch,roll,yaw,wx,wy,wz,bearing,elev,fabric=v
    rig.hip+=V((x,y,z))
    rig.local('Hips',rot(0,roll*.32,yaw*.25))
    rig.local('Body',rot(pitch,roll,yaw*.75))
    rig.local('Head',rot(-pitch*.55,-roll*.55,-yaw*.68))
    for s,side in ((1,'L'),(-1,'R')):
        ankle=rig.neutral['Foot'+side].copy()
        ankle+=V((s*.052,-.096*s,0))
        rig.two_bone('Leg'+side,'Knee'+side,'Foot'+side,ankle,(s*.14,-1,.07))
        rig.world_rotation('Foot'+side,rot(0,0,s*10))
    rig.two_bone('ArmR','ElbowR','HandR',(wx,wy,wz),(-1,.28,-.38))
    a,b=map(radians,(bearing,elev))
    direction=V((sin(a)*cos(b),-cos(a)*cos(b),sin(b)))
    # Give the cutting edge a small pronation into the swing, independent of shoulder rotation.
    hold=V((-.34,-.66,-.34)).normalized().rotation_difference(direction)
    rig.world_rotation('HandR',Quaternion(direction,radians(yaw*.26))@hold)
    rig.local('ArmL',rot(-12+pitch*.65,-12-max(0,yaw)*.20,4-yaw*.18))
    rig.local('ElbowL',rot(-27-fabric*.45,0,3))
    rig.world_rotation('Lantern',rot(-1+fabric*.59,-yaw*.19,0))
    rig.local('Cape',rot(fabric+3,-roll*.38,-yaw*.20))


def hero_attack(rig,clip,t):
    action=TAKES[clip]
    x,y,z,pitch,roll,yaw,wx,wy,wz,bearing,elev,fabric=curve(action.keys,t)
    before=curve(action.keys,t-.045)
    after=curve(action.keys,t+.034)
    # The pelvis loads against the shoulders, then leads the release.
    # The head compensates separately to keep attention on the current target.
    rig.hip+=V((x,y,z))
    pelvis_yaw=limit(-yaw*.25+(after[5]-before[5])*.35,-24,31)
    rig.local('Hips',rot(pitch*.22,roll*.35,pelvis_yaw))
    rig.world_rotation('Body',rot(pitch,roll,yaw))
    rig.world_rotation('Head',rot(pitch*.36,-roll*.28,yaw*.22))
    toe_off=action.contact*.13
    heel_down=action.contact-.025
    release=action.end+(action.seconds-action.end)*.11
    settle=action.seconds-.040
    # Planted support and a lifted recovery foot let the shift in weight read
    # in silhouette. No root translation has to be added to engine navigation.
    leg_targets=[]
    for side,s in [('L',1),('R',-1)]:
        lead=side==action.lead
        pos=rig.neutral['Foot'+side].copy()+V((s*.052,-.096*s,0))
        lift=0;travel=0
        if lead:
            if t<heel_down:
                u=limit((t-toe_off)/(heel_down-toe_off))
                travel=smooth(u);lift=sin(pi*u)**1.3
            elif t<release:
                travel=1
            else:
                u=limit((t-release)/(settle-release))
                travel=1-smooth(u);lift=.73*sin(pi*u)**1.3
            pos.x+=s*action.stride*.15*travel
            pos.y-=action.stride*travel
            pos.z+=action.rise*lift
        # The rear foot rotates around a fixed ball-of-foot contact, raising
        # the heel during the reach; the ankle does not slide to fake push-off.
        press=limit(-y/.22)
        foot_yaw=s*(10+5*travel)
        toe_pitch=9*lift if lead else 23*press
        frot=rot(toe_pitch,0,foot_yaw)
        toe=V((0,-.209,-.148))
        if not lead:
            pos+=rot(0,0,foot_yaw)@toe-frot@toe
        leg_targets.append((side,s,pos,frot))
    lower=0
    for side,s,ankle,frot in leg_targets:
        d=rig.world('Leg'+side)[0]-ankle
        reach=(rig.rest['Knee'+side].length+rig.rest['Foot'+side].length)*.994
        lower=max(lower,d.z-sqrt(max(.003,reach**2-d.x**2-d.y**2)))
    rig.hip.z-=lower
    rig.ch.clear()
    for side,s,ankle,frot in leg_targets:
        rig.two_bone('Leg'+side,'Knee'+side,'Foot'+side,ankle,(s*.18,-1,.045))
        rig.world_rotation('Foot'+side,frot)
    rig.two_bone('ArmR','ElbowR','HandR',(wx,wy,wz),(-1,.37,-.36))
    a,b=radians(bearing),radians(elev)
    axis=V((sin(a)*cos(b),-cos(a)*cos(b),sin(b)))
    direction=V((-.34,-.66,-.34)).normalized().rotation_difference(axis)
    twist=yaw*.26+(17 if clip.startswith('Axe') else -8 if clip.startswith('Spear') else 4)*sin(pi*t/action.seconds)
    rig.world_rotation('HandR',Quaternion(axis,radians(twist))@direction)
    # The lamp arm counters the tool hand and lets the flame trail the torso.
    delayed=curve(action.keys,t-.073)
    rig.local('ArmL',rot(-17+pitch*.80,-16-max(0,yaw)*.29,8-yaw*.28))
    rig.local('ElbowL',rot(-29-fabric*.55,0,4+roll*.37))
    rig.world_rotation('Lantern',rot(-3+delayed[11]*.64+(delayed[3]-pitch)*.35,
                                     -delayed[4]*.55,-delayed[5]*.23))
    rig.local('Cape',rot(5+delayed[11]*1.08,-before[4]*.55,-before[5]*.34))
    edge=min(smooth(t/.045),smooth((action.seconds-t)/.061))
    if edge<1:
        hips=rig.hip.copy(); local={n:q.copy() for n,q in rig.q.items()}
        rig.reset()
        hero_guard(rig,READY)
        rig.hip=rig.hip.lerp(hips,edge)
        rig.q={n:q.slerp(local[n],edge) for n,q in rig.q.items()}
        rig.ch.clear()


def make_roll(rig,t):
    # pelvis turn angle, crouch and carry. The pivot follows the feet/shoulder/feet
    # support sequence; horizontal travel is applied by the game.
    angle,tuck=between([(0,(0,.10)),(.045,(10,.62)),(.12,(93,1.0)),
                        (.204,(205,1)),(.287,(319,.83)),(.33,(350,.42)),(.37,(360,.10))],t)
    rig.local('Hips',rot(angle,0,0))
    rig.local('Body',rot(4+32*tuck,-7*tuck,7*tuck))
    rig.local('Head',rot(3+25*tuck,-4*tuck,1))
    for s,side in ((1,'L'),(-1,'R')):
        rig.local('Leg'+side,rot(-8-(80+7*s)*tuck,-s*6*tuck,0))
        rig.local('Knee'+side,rot(13+100*tuck,0,0))
        rig.local('Foot'+side,rot(-5-21*tuck,0,0))
        rig.local('Arm'+side,rot(-13-(60+8*s)*tuck,-s*(10+18*tuck),s*9*tuck))
        rig.local('Elbow'+side,rot(-16-(73 if s==1 else 46)*tuck,0,s*8*tuck))
    rig.local('HandR',rot(16*tuck,-20*tuck,-15*tuck))
    blade=V((-.34,-.66,-.34)).normalized()
    lateral_hold=rig.world('Hips')[1]@blade.rotation_difference(V((-.92,-.35,.16)))
    rig.world_rotation('HandR',rig.world('HandR')[1].slerp(lateral_hold,tuck))
    rig.local('Lantern',rot(32*tuck,7*tuck,0))
    rig.local('Cape',rot(4+26*tuck,0,10*tuck))
    rig.ground(.008)


def enemy_strike(rig,kind,u):
    # Wind and Smash meet at exactly u=1; u=2 is the impact. Warden has a slow
    # two-handed-looking counterbalance; the smaller servant lunges with a censer.
    boss=kind=='warden'
    poses=[(0,(0,0,-.07,8,0,-5, -7,-9,-10, -5,6)),
           (.42,(-.034,.04,-.16,17,-9,-23, -24,14,-31, -9,15)),
           (1,(-.076,.065,-.105,-8,-14,-41, -128,36,-37, -52,4)),
           (2,(.071,-.104,-.215,39,10,34, -64,10,-3, 43,37)),
           (2.38,(.057,-.085,-.191,30,7,26, -56,16,-20, 17,24)),
           (3,(0,0,-.07,8,0,-5, -7,-9,-10, -5,6))]
    x,y,z,bp,br,by,arm,spread,bend,wgt,cp=between(poses,u)
    scale=rig.neutral['Hips'].z/.78
    rig.hip+=V((x,y,z))*scale
    rig.local('Hips',rot(0,br*.3,by*.25))
    rig.local('Body',rot(bp,br,by*.75))
    rig.local('Head',rot(-bp*.56,-br*.3,-by*.62))
    rig.local('ArmR',rot(arm,spread+15,11 if boss else -3))
    rig.local('ElbowR',rot(bend,0,-4))
    rig.local('HandR',rot(9 if boss else 10,wgt*.28,0))
    rig.local('ArmL',rot(-8+arm*.31,-16-abs(by)*.42,-by*.42))
    rig.local('ElbowL',rot(-18-max(0,-arm)*.18,0,0))
    rig.local('Cape',rot(cp,br*.3,-by*.13))
    if boss:
        rig.local('Bell',rot(-wgt,0,by*.3))
    else:
        rig.local('Censer',rot(-wgt*.7,2,0))
    item='Bell' if boss else 'Censer'
    control=between([(0,(0,)),(1,(0,)),(1.48,(.43,)),(2,(1,)),(2.32,(.9,)),(3,(0,))],u)[0]
    if control:
        # The free mass leads the wrist by impact, then hangs under its own weight.
        weight=V((-.267,-.16,-.78) if boss else (-.087,-.07,1.04))
        down=V((.04,-.27,-1.0) if boss else (-.15,-.61,-.86))
        orient=rig.world(item)[1].slerp(weight.rotation_difference(down),control)
        rig.world_rotation(item,orient)
        ground_weight=between([(0,(0,)),(1.56,(0,)),(2,(1,)),(2.19,(.65,)),(2.38,(0,)),(3,(0,))],u)[0]
        rig.hip.z-=ground_weight*(rig.bottom(item)-.012)
        rig.ch.clear()
    for side,s in [('L',1),('R',-1)]:
        foot=rig.neutral['Foot'+side].copy()+V((s*.06,-s*.105,0))*scale
        rig.two_bone('Leg'+side,'Knee'+side,'Foot'+side,foot,(s*.18,-1,0))
        rig.world_rotation('Foot'+side,rot(0,0,6*s))


def reaction(rig,kind,t,duration,fall=False):
    u=t/duration
    if fall:
        back,side,collapse,flail=between([(0,(0,0,0,0)),(.13,(-10,5,.24,.42)),
              (.42,(-33,14,.65,1)),(.71,(-86,17,1,.78)),(.82,(-79,16,.94,.58)),
              (1,(-85,17,1,.52))],u)
    else:
        back,side,collapse,flail=between([(0,(0,0,0,0)),(.27,(-15,10,.5,1)),
              (.48,(-13,8,.58,.78)),(1,(0,0,0,0))],u)
    rig.local('Hips',rot(back,side,4*flail))
    rig.local('Body',rot(6+(10 if fall else -7)*collapse,-side*.45,9*flail))
    rig.local('Head',rot(-5-14*flail,-4*flail,-12*flail))
    for s,side_name in ((1,'L'),(-1,'R')):
        rig.local('Leg'+side_name,rot(-5-(24+12*s)*collapse,-s*6,0))
        rig.local('Knee'+side_name,rot(10+(41-15*s)*collapse,0,0))
        rig.local('Foot'+side_name,rot(-4-9*collapse,0,0))
        rig.local('Arm'+side_name,rot(-9-(33+12*s)*flail,-s*(8+39*flail),4*s))
        rig.local('Elbow'+side_name,rot(-14-24*flail,0,0))
    rig.local('Cape',rot(5+24*flail,0,-6*flail))
    if kind=='hero': rig.local('Lantern',rot(29*flail,-8*flail,0))
    if kind=='warden': rig.local('Bell',rot(-29*flail,3*flail,0))
    if fall:
        rest=smooth((u-.48)/.45)
        for s,n in [(1,'L'),(-1,'R')]:
            for joint,goal in [('Arm',rot(5,-s*(32+6*s),s*4)),
                               ('Elbow',rot(-7,0,s*7)),('Leg',rot(7+5*s,-s*11,0)),
                               ('Knee',rot(3+3*s,0,0)),('Foot',rot(2,0,s*7))]:
                node=joint+n
                rig.local(node,rig.q[node].slerp(goal,rest))
        if kind=='hero':
            direction=V((-.34,-.66,-.34)).rotation_difference(V((-.87,-.44,-.11)))
            rig.world_rotation('HandR',rig.world('HandR')[1].slerp(direction,rest))
            rig.world_rotation('Lantern',rig.world('Lantern')[1].slerp(rot(70,16,6),rest))
        if kind=='warden':
            rig.world_rotation('Bell',rig.world('Bell')[1].slerp(rot(76,21,-18),rest))
    rig.ground(.002)


def chapter_strike(rig,kind,u):
    guard=kind=='guard';prior=kind=='prior'
    power=.98 if prior else (.83 if guard else .62)
    # The shield guard plants and clubs. Cantors extend their candelabra as a
    # casting focus; the prior opens both arms like a conductor over the choir.
    pitch,turn,tilt,drop,offset=between([
        (0,(6,-5,0,-.065,0)),(.48,(12,-17,-5,-.097,0)),
        (1,(-9,-39,-13,-.103,.038)),(2,(29,34,8,-.177,-.079)),
        (2.27,(24,25,6,-.142,-.064)),(3,(6,-5,0,-.065,0))],u)
    scale=rig.neutral['Hips'].z/.78
    rig.hip+=V((turn*.0012,offset,drop))*scale*power
    rig.local('Hips',rot(0,tilt*.28,turn*.22))
    rig.local('Body',rot(pitch*power,tilt*.85,turn*.78))
    rig.local('Head',rot(-pitch*.59,-tilt*.35,-turn*.54))
    for s,side in [(1,'L'),(-1,'R')]:
        foot=rig.neutral['Foot'+side].copy()+V((s*.048,-s*.098,0))*scale
        rig.two_bone('Leg'+side,'Knee'+side,'Foot'+side,foot,(s*.15,-1,.03))
        rig.world_rotation('Foot'+side,rot(0,0,s*8))
    if guard:
        shoulder,wide,elbow,she,fore,hand=between([
            (0,(-8,12,-11,-25,-27,-3)),(.55,(-47,25,-25,-37,-35,-8)),
            (1,(-122,40,-40,-23,-29,-16)),(2,(-55,12,-12,-39,-47,17)),
            (2.30,(-46,17,-18,-33,-39,5)),(3,(-8,12,-11,-25,-27,-3))],u)
        rig.local('ArmR',rot(shoulder,wide,11))
        rig.local('ElbowR',rot(elbow,-4,3));rig.local('HandR',rot(hand,4,0))
        rig.local('ArmL',rot(she,-13,12));rig.local('ElbowL',rot(fore,0,8))
    else:
        raise_arm,open_arm,elbow,cast,open_left=between([
            (0,(-14,11,-16,5,-8)),(.5,(-42,23,-34,15,-20)),
            (1,(-91,47,-38,-11,-72)),(2,(-71,14,-4,48,-29)),
            (2.32,(-55,17,-15,37,-21)),(3,(-14,11,-16,5,-8))],u)
        rig.local('ArmR',rot(raise_arm,open_arm+(9 if prior else 0),8))
        rig.local('ElbowR',rot(elbow,-4,0))
        rig.world_rotation('HandR',rot(-cast,5,11*power))
        rig.local('ArmL',rot(-22-abs(turn)*.25,open_left if prior else .48*open_left,14))
        rig.local('ElbowL',rot(-39+(16 if prior else -8)*abs(turn)/40,-2,6))
    rig.local('Cape',rot(5+max(0,pitch)*.73,-tilt*.38,-turn*.14))


def hero_transition(r,clip,t,duration):
    """Four short in-place transitions. The game owns facing and displacement."""
    u=t/duration
    if clip=='Deflect':
        poses=((0,(.035,-.101,-.117, 18,5,23, -.14,-.49,1.207, 4,-5,21)),
               (.13,(-.012,-.075,-.139, 6,-7,-4, -.31,-.34,1.37, -37,46,24)),
               (.32,(-.093,.059,-.167, -14,-15,-49, -.53,-.109,1.441, -101,68,49)),
               (.54,(-.083,.074,-.134, -7,-12,-39, -.486,-.112,1.35, -96,50,31)),
               (.77,(-.030,.03,-.089, 3,-4,-19, -.402,-.154,1.167, -55,25,13)),(1,READY))
        v=curve(poses,u);hero_guard(r,v)
        lag=math.sin(math.pi*limit((u-.03)/.92))**1.4
        r.world_rotation('Lantern',rot(18*lag,-11*lag,7*lag))
        return
    sign=1 if clip=='PivotL' else -1
    if clip=='Brake':
        phase=curve(((0,(.017,-.025,-.141,17,0,-7,.025)),
                     (.22,(.051,.049,-.225,-7,-8,-20,.106)),
                     (.48,(.031,.093,-.199,-13,-6,-12,.125)),
                     (.73,(.010,.038,-.118,0,-2,-3,.064)),
                     (1,(0,0,-.055,6,0,-8,0))),u)
    else:
        phase=curve(((0,(0,0,-.055,6,0,-8,0)),
                     (.18,(-.036*sign,.016,-.098,11,-8*sign,20*sign,.047)),
                     (.46,(.049*sign,-.061,-.150,19,13*sign,54*sign,.122)),
                     (.70,(.061*sign,-.047,-.121,13,7*sign,29*sign,.074)),
                     (1,(0,0,-.055,6,0,-8,0))),u)
    x,y,z,pitch,roll,yaw,amplitude=phase
    v=list(READY);v[:6]=[x,y,z,pitch,roll,yaw];v[6]+=.8*x;v[7]+=.53*y
    v[8]+=amplitude*.54;v[9]+=yaw*.36+2.88;v[10]+=amplitude*93;v[11]+=amplitude*169
    hero_guard(r,v)
    r.local('Hips',rot(pitch*.16,roll*.36,(-.37*yaw if clip!='Brake' else -.22*yaw)*math.sin(math.pi*u)-2*(1-math.sin(math.pi*u))))
    r.local('Body',rot(pitch,roll,yaw*.86))
    for s,side in [(1,'L'),(-1,'R')]:
        p=r.neutral['Foot'+side].copy()+V((s*.052,-s*.096,0))
        if clip=='Brake':
            p.y+=(-.93 if s==1 else .63)*amplitude
            p.z+=.050*(math.sin(math.pi*limit((u-.44)/.49))**1.3) if s<0 else 0
            q=rot(0,0,s*10)
        else:
            inside=s==sign
            if not inside:
                p.x+=sign*.91*amplitude;p.y-=.98*amplitude
                p.z+=.081*math.sin(math.pi*limit((u-.09)/.75))**1.3
            q=rot(0,0,s*10+yaw*(.18 if inside else .63)*math.sin(math.pi*u))
        r.two_bone('Leg'+side,'Knee'+side,'Foot'+side,p,(s*.15,-1,.04));r.world_rotation('Foot'+side,q)
    if u>.82:
        # Finish in exactly the same guard stance as the regular clips.
        ease=smooth((u-.82)/.18);qs=r.q.copy();xyz=r.hip.copy();r.reset();hero_guard(r,READY)
        r.hip=xyz.lerp(r.hip,ease);r.q={n:qs[n].slerp(q,ease) for n,q in r.q.items()};r.ch.clear()


def evaluate(r,kind,clip,t,duration):
    r.reset()
    if clip=='Run' or (clip=='Idle' and kind!='hero'):
        common(r,kind,t,clip=='Run')
    elif clip=='Idle':
        v=list(READY); k=sin(2*pi*t/duration)
        v[2]+=.011*k; v[3]+=1.7*k; v[8]+=.017*k; v[9]+=2*k; v[11]+=2*k
        hero_guard(r,v)
    elif clip in TAKES:
        hero_attack(r,clip,t)
    elif clip in ('Brake','PivotL','PivotR','Deflect'):
        hero_transition(r,clip,t,duration)
    elif clip=='Roll':
        make_roll(r,t)
    elif clip=='Stagger' or clip=='Fall':
        reaction(r,kind,t,duration,clip=='Fall')
    elif clip=='Wind':
        (chapter_strike if kind in ('guard','cantor','prior') else enemy_strike)(r,kind,t/duration)
    elif clip=='Smash':
        u=between([(0,(1,)),(.075,(1.09,)),(.18,(2,)),(.24,(2.15,)),(.33,(2.38,)),(duration,(3,))],t)[0]
        (chapter_strike if kind in ('guard','cantor','prior') else enemy_strike)(r,kind,u)
    elif clip=='Flare':
        f=between([(0,(0,)),(.09,(.2,)),(.20,(1,)),(.27,(1,)),(.42,(0,))],t)[0]
        v=list(READY); v[3]-=7*f; v[5]+=13*f; v[2]-=.052*f
        hero_guard(r,v)
        r.local('ArmL',rot(-12-99*f,-13-16*f,6+11*f))
        r.local('ElbowL',rot(-24-18*f,3,0))
        r.world_rotation('Lantern',rot(-2-11*f,5*f,0))


def write_clip(rig,kind,clip,duration,start,sampler=evaluate,extra_joints=(),full_rate=False):
    length=round(FPS*duration)
    sample_step=1 if full_rate or clip in TAKES or clip in ('Roll','Smash','Run','Brake','PivotL','PivotR','Deflect') else 2
    frames=sorted(set([*range(0,length+1,sample_step),length]))
    joints={'Hips','Body','Head','Cape','Lantern','Bell','Censer',
            *(joint+side for joint in ('Arm','Elbow','Hand','Leg','Knee','Foot') for side in ('L','R'))}
    tracks={n:[] for n in rig.nodes if n in joints or n in extra_joints}
    xyz=[]
    for frame in frames:
        sampler(rig,kind,clip,frame/FPS,duration)
        xyz.append(tuple(rig.hip))
        for n,keys in tracks.items():
            q=rig.q[n].normalized()
            if keys and q.dot(Quaternion(keys[-1]))<0: q.negate()
            keys.append(tuple(q))
    for n,values in tracks.items():
        obj=rig.nodes[n]
        obj.rotation_mode='QUATERNION'
        action=bpy.data.actions.new(clip+' • '+n)
        slot=action.slots.new('OBJECT',n)
        layer=action.layers.new('Pose')
        segment=layer.strips.new(type='KEYFRAME')
        bag=segment.channelbag(slot,ensure=True)
        def curves(path,rows):
            for index in range(len(rows[0])):
                fc=bag.fcurves.new(path,index=index)
                vals=[r[index] for r in rows]
                indices=range(len(vals)) if any(max(v[i] for v in rows)-min(v[i] for v in rows)>.000001
                                                for i in range(len(rows[0]))) else [0,len(vals)-1]
                fc.keyframe_points.add(len(indices))
                for key,i in zip(fc.keyframe_points,indices):
                    key.co=(frames[i],vals[i]);key.interpolation='LINEAR'
                fc.update()
        curves('rotation_quaternion',values)
        if n=='Hips': curves('location',xyz)
        anim=obj.animation_data_create()
        tr=anim.nla_tracks.new();tr.name=clip
        strip=tr.strips.new(clip,start,action)
        strip.action_slot=slot
        strip.extrapolation='NOTHING'
        strip.use_auto_blend=False


def create_actions(kind,nodes):
    common_lengths={'Idle':2.4 if kind=='hero' else (3.2 if kind in ('warden','prior') else 2.0),
                    'Run':GAITS[kind][0]}
    if kind=='hero':
        lengths={**common_lengths,**{n:a.seconds for n,a in TAKES.items()},
                 'Roll':.37,'Stagger':.24,'Fall':.75,'Flare':.42,
                 'Brake':.24,'PivotL':.30,'PivotR':.30,'Deflect':.31}
    else:
        wind,smash,stagger,fall={'warden':(.97,.68,.28,.9),'hollow':(.60,.57,.23,.64),
                                'guard':(.82,.65,.26,.76),'cantor':(.92,.70,.27,.70),
                                'prior':(1.22,.81,.31,.95)}[kind]
        lengths={**common_lengths,'Wind':wind,'Smash':smash,'Stagger':stagger,'Fall':fall}
    rig=Rig(nodes); start=1
    scene=bpy.context.scene
    scene.render.fps=FPS
    scene.frame_start=0
    for name,duration in lengths.items():
        scene.timeline_markers.new(name,frame=start)
        if name in TAKES or name=='Smash':
            hit=TAKES[name].contact if name in TAKES else .18
            scene.timeline_markers.new(name+' / Contact',frame=start+round(hit*FPS))
            if name in TAKES:
                scene.timeline_markers.new(name+' / End sweep',frame=start+round(TAKES[name].end*FPS))
        write_clip(rig,kind,name,duration,start)
        start+=round(duration*FPS)+10
    scene.frame_end=start-10
    # Frame zero is the pristine bind pose. In Blender play from frame one to
    # inspect a labelled sequence of moves, or solo tracks to re-time them.
    scene.frame_set(0)
