"""Wearable arms, chapter actors and the field merchant. All coordinates are Blender Z-up."""
import math
from mathutils import Vector as V
from characters import Part,profile,clasp,tattered_cape,STEEL,EDGE,GUN,DARK,MAIL,LEATHER,BRASS,GOLD,OX,VERD,BRONZE


CREAM='#ded5aa'
WAX='#dcb774'
INDIGO='#515e6d'
SAGE='#658077'
MOSS='#586653'
FELT='#736963'
RUST='#9c674c'
CORD='#a28b67'
ASH='#b2ac98'


def plate(part,center,u,v,points,depth,color,edge=None):
    """Convex/extruded profile in any plane, with a narrow visible rim."""
    c=V(center);u=V(u);v=V(v);n=u.cross(v).normalized()
    size=len(points)
    verts=[c+u*x+v*y+n*(k*depth*.5) for k in (-1,1) for x,y in points]
    faces=[tuple(reversed(range(size))),tuple(range(size,2*size))]
    faces.extend((i,(i+1)%size,size+(i+1)%size,size+i) for i in range(size))
    part.solid(verts,faces,[edge or color,color]+[edge or color]*size,.035)


def flame(part,x,y,z,height):
    profile(part,x,y,z,[(0,.19*height,.18*height),(.26*height,.30*height,.25*height),
                       (.65*height,.15*height,.13*height),(height,.009,.009)],'#ffd882',5)


def candle(holder,fire,x,y,z,height,r=.04):
    profile(holder,x,y,z,[(-.01,r*1.45,r*1.45),(.012,r*1.39,r*1.39),(.023,r,r)],BRASS,8)
    profile(holder,x,y,z,[(.018,r,r),(height-.023,r*.95,r*.95),(height,r*.77,r*.78)],WAX,8)
    holder.axis((x-r*.57,y-r*.68,z+height*.61),(x-r*.57,y-r*.68,z+height*.92),r*.22,r*.32,CREAM,5)
    flame(fire,x,y,z+height,r*1.95)


def blade_prism(part,points,basis,w,depth,colors):
    # A raised spine catches light on both faces of a curved, forged blade.
    anchor=V(basis);w=V(w)
    d=V((-.34,-.66,-.34)).normalized()
    n=d.cross(w).normalized()
    pts=[anchor+d*a+w*b for a,b in points]
    center=sum(pts,V((0,0,0)))/len(pts)
    verts=pts+[center+n*depth,center-n*depth]
    f=[]; cs=[]
    for i in range(len(pts)):
        j=(i+1)%len(pts);f.extend(((i,j,len(pts)),(j,i,len(pts)+1)))
        cs.extend((colors[i%len(colors)],colors[(i+1)%len(colors)]))
    part.solid(verts,f,cs,.025)


def hero_options():
    wrist=(-.372,-.108,.914); grip=V((-.375,-.130,.866))
    d=V((-.34,-.66,-.34)).normalized()
    w=d.cross(V((0,0,1))).normalized()
    # This haft and broad crescent make a squat, distinct silhouette at the combat camera.
    axe=Part('WeaponAxe',wrist)
    axe.axis(grip-d*.21,grip+d*.62,.026,.035,'#65492d',8)
    axe.axis(grip-d*.24,grip-d*.18,.045,.038,BRONZE,7)
    for a in (-.09,-.025,.045,.11,.47,.57):
        axe.axis(grip+d*a,grip+d*(a+.024),.034 if a<.4 else .048,.035 if a<.4 else .048,
                 LEATHER if a<.4 else GOLD,7)
    blade_prism(axe,[(.71,-.18),(.65,.04),(.73,.33),(.60,.395),(.37,.34),(.29,.24),(.49,.133),(.47,.02),(.42,-.15)],
                grip,w,.045,[STEEL,BRONZE,EDGE,'#d6d9cb',EDGE,STEEL,GUN])
    axe.joint('AxeBase',grip+d*.32+w*.26)
    axe.joint('AxeTip',grip+d*.70+w*.33)
    # Short grip below the hand balances the long, luminous spear head.
    spear=Part('WeaponGlaive',wrist)
    spear.axis(grip-d*.51,grip+d*.64,.023,.028,'#635642',9)
    spear.axis(grip-d*.56,grip-d*.49,.010,.035,BRASS,7)
    for a in (-.17,-.08,.02,.13,.49,.56,.62):
        spear.axis(grip+d*a,grip+d*(a+.028),.035,.035,BRASS if a>.4 else LEATHER,7)
    blade_prism(spear,[(.57,-.025),(.72,-.045),(.90,-.094),(1.16,-.071),
                       (1.02,.034),(.84,.088),(.68,.065),(.60,.016)],
                grip,w,.030,[BRASS,STEEL,EDGE,'#e5ecda',STEEL,VERD,GUN])
    spear.axis(grip+d*.58-w*.083,grip+d*.58+w*.115,.015,.020,BRASS,6)
    gem=grip+d*.68+w*.055
    spear.axis(gem,gem+d*.075,.028,.014,'#ffcc7b',5)
    spear.joint('GlaiveBase',grip+d*.65+w*.019)
    spear.joint('GlaiveTip',grip+d*1.16-w*.071)
    # The lighter has a swept pointed hood, brass half-mask and cowl lining.
    hood=Part('LighterHood',(0,0,1.40))
    profile(hood,0,.004,0,[(1.332,.145,.139),(1.407,.183,.157),(1.560,.184,.162),
                            (1.656,.151,.145),(1.734,.083,.102)],'#434c47',10)
    hood.rings([(0,.02,1.43,.201,.166),(0,.005,1.585,.218,.192),(.018,.026,1.704,.166,.155),
                (.036,.065,1.78,.122,.129),(.065,.128,1.833,.074,.091),(.101,.245,1.787,.019,.022)],'#6f8978',10)
    plate(hood,(0,-.186,1.51),(1,0,0),(0,0,1),
          [(-.132,.051),(-.091,.099),(.075,.095),(.132,.045),(.076,-.087),(.014,-.127),(-.080,-.088)],.022,DARK)
    for s in (-1,1):
        hood.axis((s*.009,-.208,1.552),(s*.09,-.208,1.572),.014,.016,GOLD,5)
    hood.axis((0,-.208,1.543),(0,-.213,1.439),.014,.020,BRASS,5)
    hood.axis((.133,.021,1.74),(.226,.062,1.874),.018,.004,GOLD,5)
    mantle=Part('LighterMantle',(0,.125,1.30))
    top=[(-.28,-.055,1.29),(-.25,.083,1.346),(-.10,.163,1.36),(.05,.168,1.36),(.24,.081,1.35),(.287,-.014,1.31),(.25,-.106,1.29)]
    mid=[(-.309,.024,1.08),(-.277,.148,1.11),(-.13,.21,1.12),(.052,.21,1.12),(.254,.169,1.13),(.302,.072,1.12),(.30,-.048,1.09)]
    hem=[(-.33,.08,.858),(-.305,.203,.91),(-.152,.295,.835),(.056,.249,.899),(.257,.227,.837),(.327,.166,.919),(.329,.029,.855)]
    tattered_cape(mantle,top,mid,hem,SAGE)
    # Deep amber stripe along its scalloped outer edge.
    for a,b in zip(hem,hem[1:]):
        mantle.axis(a,b,.014,.014,'#bd995c',5)
    tattered_cape(mantle,[(-.265,-.099,1.332),(-.097,-.181,1.368),(.103,-.184,1.36),(.271,-.113,1.343)],
                       [(-.275,-.147,1.268),(-.080,-.225,1.269),(.115,-.222,1.267),(.288,-.157,1.252)],
                       [(-.247,-.175,1.244),(-.065,-.230,1.196),(.118,-.216,1.110),(.278,-.172,1.199)],
                       SAGE,False)
    profile(mantle,.277,-.01,0,[(1.203,.153,.160),(1.253,.158,.158),(1.309,.134,.146),(1.354,.075,.10)],SAGE,9)
    clasp(mantle,-.15,-.21,1.265,.039)
    return [('HandR',wrist,axe),('HandR',wrist,spear),
            ('Head',(0,0,1.40),hood),('Cape',(0,.125,1.30),mantle)]


def shield(p):
    # A battered kite shield with a bronze rim and its original diagonal bell-stripe.
    c=V((.528,-.288,1.585))
    shape=[(x*1.42,z*1.31) for x,z in [(-.25,.25),(-.17,.38),(.16,.38),(.256,.26),(.235,-.13),(.12,-.31),(.005,-.455),(-.17,-.275),(-.245,-.09)]]
    plate(p,c,(1,0,0),(0,0,1),shape,.092,BRASS,BRONZE)
    plate(p,c+V((0,-.056,0)),(1,0,0),(0,0,1),[(x*.916,z*.927) for x,z in shape],.022,INDIGO,GUN)
    plate(p,c+V((0,-.076,0)),(1,0,0),(0,0,1),[(-.191,.21),(-.195,.092),(.173,-.17),(.205,-.08)],.012,'#b99d71')
    p.axis(c+V((0,-.074,.016)),c+V((0,-.13,.016)),.078,.059,BRASS,8)
    for x,z in [(-.25,.30),(.248,.29),(-.225,-.098),(.218,-.101),(0,-.40)]:
        clasp(p,c.x+x,c.y-.075,c.z+z,.018)


def flanged_mace(p):
    a=V((-.54,-.23,1.19));d=V((-.22,-.65,.80)).normalized()
    p.axis(a-d*.17,a+d*.72,.040,.027,LEATHER)
    for z in (-.14,.19,.5,.64):
        p.axis(a+d*z,a+d*(z+.035),.048,.049,BRASS,7)
    u=d.cross(V((0,0,1))).normalized(); v=d.cross(u)
    for j in range(6):
        w=math.cos(j*math.tau/6)*u+math.sin(j*math.tau/6)*v
        plate(p,a,w,d,[(.035,.47),(.103,.49),(.166,.67),(.104,.77),(.035,.79)],.032,STEEL,EDGE)


def wax_staff(p,fire,kind):
    prior=kind=='prior'
    x,y=-.535,-.25
    h=2.86 if prior else 2.27
    p.axis((x,y,.40 if prior else .72),(x,y,h),.031,.036,'#79664d',8)
    for z in (.75,1.18,1.32,h-.18,h-.035):
        profile(p,x,y,z,[(0,.048,.048),(.043,.049,.049)],BRASS,8)
    for j in (-1,0,1):
        xx=x+j*(.177 if prior else .124); zz=h+(.086 if not j else -.04)
        if j:
            p.axis((x,y,h-.16),(xx,y,zz-.035),.018,.021,GOLD,6)
        candle(p,fire,xx,y,zz,.13 if j else .177,.033)
    if prior:
        for s in (-1,1):
            side=V((x+s*.254,y,h-.049))
            p.axis((x,y,h-.35),side,.021,.014,BRASS,6)
            p.axis(side,(x+s*.16,y,h+.24),.016,.008,GOLD,6)


def scale_tree(roots,k):
    def scale(p):
        p.pivot*=k
        p.v=[tuple(x*k for x in coord) for coord in p.v]
        for child in p.children: scale(child)
    for p in roots: scale(p)


def chapter_foe(kind):
    guard=kind=='guard'; prior=kind=='prior'
    cloth=('#614749' if guard else ('#7b4852' if prior else INDIGO))
    metal=('#87776a' if guard else ('#b59d70' if prior else '#8d8577'))
    body=Part('Body',(0,0,1.38));head=Part('Head',(0,0,2.34))
    if guard:
        profile(body,0,0,0,[(1.04,.32,.19),(1.37,.31,.217),(1.52,.29,.19),
                          (1.84,.382,.226),(2.13,.433,.261),(2.29,.38,.197),(2.34,.207,.147)],metal,10)
        for z,r in [(1.12,.321),(1.26,.313),(1.40,.31),(1.54,.302)]:
            profile(body,0,0,z,[(0,r,.204),(.04,r+.017,.216)],GUN,9)
        for s in [-1,1]:
            body.axis((s*.21,-.219,1.78),(s*.30,-.20,2.15),.020,.030,BRONZE,6)
            clasp(body,s*.24,-.179,2.18,.032)
        plate(body,(0,-.207,1.15),(1,0,0),(0,0,1),[(-.12,.27),(.12,.27),(.1,-.22),(.02,-.39),(-.1,-.25)],.025,cloth)
    else:
        profile(body,0,0,0,[(.62,.325,.219),(.99,.34,.218),(1.4,.28,.19),(1.54,.256,.177),
                           (1.90,.307,.20),(2.18,.351,.21),(2.33,.236,.164)],cloth,11)
        for s in (-1,1):
            x=s*.152
            plate(body,(x,-.189,1.54),(1,0,0),(0,0,1),
                  [(-.056,.71),(.067,.73),(.067,-.62),(.007,-.72),(-.067,-.62)],.025,CREAM if prior else CORD)
            for z in (.99,1.07,1.88,2.01):
                body.box((x,-.215,z),(.099,.012,.017),BRASS)
        profile(body,0,0,1.42,[(0,.285,.194),(.064,.282,.195)],LEATHER,9)
        clasp(body,0,-.218,1.47,.039)
    # A separate pleated back piece can lag and recoil at every spell/impact.
    cape=body.joint('Cape',(0,.12,2.24))
    angles=[-.56+i*(math.pi+1.10)/8 for i in range(9)]
    top=[(.39*math.cos(a),.222*math.sin(a),2.23+.035*math.sin(a)) for a in angles]
    mid=[(.394*math.cos(a),.270*math.sin(a)+.041,1.80) for a in angles]
    hem=[(.448*math.cos(a),.315*math.sin(a)+.09,(1.18 if guard else (.64 if prior else .84))+.12*(i%2)) for i,a in enumerate(angles)]
    tattered_cape(cape,top,mid,hem,('#69635a' if guard else ('#72555e' if prior else '#657381')))
    if prior:
        for a,b in zip(hem,hem[1:]): cape.axis(a,b,.014,.014,GOLD,6)
        # Long split skirts follow the body while keeping the stepping feet visible.
        for s in [-1,1]:
            tattered_cape(body,
                [(s*.047,-.168,1.52),(s*.169,-.193,1.52),(s*.259,-.127,1.51)],
                [(s*.086,-.242,.95),(s*.207,-.252,.94),(s*.339,-.168,.97)],
                [(s*.105,-.267,.55),(s*.239,-.266,.389),(s*.383,-.188,.517)],
                '#744550',False)
            body.axis((s*.111,-.271,.561),(s*.243,-.273,.389),.012,.012,CORD,5)
    profile(body,0,0,2.25,[(0,.35,.199),(.084,.31,.20),(.152,.177,.14)],metal if guard else ASH,9)
    if guard:
        # Greathelm, eye bar and copper repairs frame its iron-black face.
        profile(head,0,0,0,[(2.36,.188,.172),(2.47,.226,.212),(2.72,.247,.218),
                       (2.84,.19,.173),(2.925,.055,.063)],GUN,10)
        plate(head,(0,-.202,2.60),(1,0,0),(0,0,1),[(-.17,.137),(.17,.137),(.161,-.075),(.04,-.177),(-.112,-.137)],.038,metal)
        head.box((0,-.231,2.638),(.29,.022,.042),DARK)
        head.box((0,-.245,2.624),(.034,.011,.139),BRASS)
        for j in (-1,0,1):
            head.box((.073+j*.038,-.236,2.547),(.009,.012,.05),DARK)
        head.axis((.066,.032,2.87),(.111,.11,3.035),.048,.010,'#935e50',6)
    else:
        profile(head,0,0,0,[(2.33,.164,.131),(2.49,.23,.198),(2.69,.25,.214),
                            (2.80,.174,.171),(2.87,.066,.079)],'#505051' if prior else INDIGO,9)
        plate(head,(0,-.204,2.59),(1,0,0),(0,0,1),
              [(-.154,.078),(-.092,.153),(.105,.146),(.154,.068),(.105,-.112),
               (.012,-.192),(-.108,-.112)],.038,'#a89977' if prior else '#cbbf9f',CREAM)
        if not prior:
            for s in (-1,1):
                head.axis((s*.027,-.232,2.611),(s*.101,-.232,2.639),.013,.021,DARK,5)
            profile(head,0,0,2.70,[(0,.224,.195),(.031,.215,.19)],BRASS,9)
        else:
            plate(head,(0,-.231,2.56),(1,0,0),(0,0,1),[(-.01,.13),(.02,.10),(.018,-.043),(-.017,-.1)],.014,GOLD)
            profile(head,0,0,2.70,[(0,.255,.218),(.045,.265,.225),(.06,.23,.20)],BRASS,10)
            flames=head.joint('CrownFlames',(0,0,2.73))
            for j in range(8):
                a=j*math.tau/8
                candle(head,flames,.221*math.cos(a),.172*math.sin(a),2.741,.145+.069*(j%3),.029)
    arms=[];legs=[]
    for s,side in [(1,'L'),(-1,'R')]:
        x=s*.36; arm=Part('Arm'+side,(x,0,2.205))
        elbow=(s*.458,-.028,1.81); wrist=(s*.495,-.182,1.46)
        arm.axis((x,0,2.19),elbow,.123,.085,MAIL if guard else cloth,9)
        profile(arm,x,0,0,[(2.017,.145,.151),(2.104,.192,.184),(2.20,.177,.175),
                            (2.27,.120,.135)],metal if guard else cloth,9)
        if guard:
            profile(arm,x,0,2.05,[(0,.167,.163),(.027,.178,.178)],BRASS,9)
        fore=arm.joint('Elbow'+side,elbow)
        fore.axis(elbow,wrist,.089,.081,GUN if guard else cloth)
        fore.axis(V(elbow).lerp(V(wrist),.55),V(elbow).lerp(V(wrist),.82),.098,.093,metal if guard else ASH,8)
        hand=fore.joint('Hand'+side,wrist)
        hand.axis(wrist,(s*.503,-.219,1.307),.075,.049,LEATHER if guard else CORD,7)
        if side=='L' and guard:shield(hand)
        if side=='R' and guard:flanged_mace(hand)
        if side=='R' and not guard:
            fire=hand.joint('StaffFlames',wrist)
            wax_staff(hand,fire,kind)
        if side=='L' and not guard:
            hand.box((.5,-.244,1.37),(.212,.083,.284),BRASS if prior else LEATHER)
            hand.box((.5,-.285,1.37),(.181,.027,.258),INDIGO if prior else RUST)
            hand.box((.5,-.301,1.37),(.147,.017,.029),BRASS)
        arms.append(arm)
        x=s*.176;knee=(s*.205,-.045,.731);ankle=(s*.202,.034,.207)
        leg=Part('Leg'+side,(x,0,1.30))
        leg.axis((x,0,1.32),knee,.142,.105,GUN if guard else cloth,8)
        shin=leg.joint('Knee'+side,knee)
        profile(shin,knee[0],knee[1],knee[2],[(-.084,.089,.105),(0,.139,.14),(.089,.102,.103)],metal if guard else LEATHER,8)
        shin.axis(knee,ankle,.101,.068,GUN if guard else LEATHER,7)
        for v in (.26,.71):
            a=V(knee).lerp(V(ankle),v);b=V(knee).lerp(V(ankle),v+.055)
            shin.axis(a,b,.112-.041*v,.109-.042*v,BRONZE,8)
        foot=shin.joint('Foot'+side,ankle)
        profile(foot,ankle[0],-.039,0,[(0,.112,.196),(.049,.127,.21),(.109,.118,.174),
                                      (.188,.08,.11),(.242,.065,.074)],GUN if guard else LEATHER,8)
        legs.append(leg)
    # Combat-camera dimensions, including the silhouette of ceremonial equipment.
    scale_tree([body,head,*arms,*legs],{'guard':.705,'cantor':.640,'prior':1.025}[kind])
    return body,head,arms,legs


def merchant():
    # Static silhouette: russet stocking cap, silver pointed beard, mended apron
    # and a brass-bound travelling pack with a rolled blanket.
    m=Part('MerchantFigure',(0,0,0))
    for s in (-1,1):
        x=s*.16
        profile(m,x,-.038,0,[(0,.113,.152),(.045,.123,.174),(.124,.107,.137),
                              (.235,.085,.082)],'#534236',8)
        profile(m,x,0,0,[(.195,.088,.081),(.36,.121,.128),(.634,.137,.154),
                         (.812,.124,.135)],'#595953',9)
    profile(m,0,0,0,[(.60,.32,.205),(.79,.348,.254),(1.015,.353,.245),
                        (1.19,.293,.19),(1.324,.276,.172),(1.375,.155,.133)],'#aa7551',10)
    plate(m,(0,-.237,.898),(1,0,0),(0,0,1),[(-.19,.34),(.153,.34),(.242,-.213),
              (.153,-.355),(-.215,-.31)],.027,LEATHER,GUN)
    for x in (-.139,.119):clasp(m,x,-.26,1.196,.017)
    m.axis((-.21,-.111,1.298),(.165,-.218,.903),.031,.035,CORD)
    for s in (-1,1):
        a=(s*.269,0,1.255);b=(s*.349,-.045,1.08);c=(s*.337,-.164,.998 if s<0 else 1.106)
        m.axis(a,b,.132,.109,'#a77a50');m.axis(b,c,.110,.080,'#a78154')
        m.axis(c,(s*.324,-.192,c[2]-.069),.07,.059,'#a78165')
    profile(m,0,-.016,0,[(1.298,.143,.13),(1.372,.159,.141),(1.50,.183,.157),
                          (1.607,.157,.142),(1.64,.116,.113)],'#b18f6c',9)
    # Facial planes and beard break up the coat at isometric scale.
    m.rings([(0,-.106,1.196,.014,.027),(0,-.133,1.281,.09,.064),
             (0,-.126,1.395,.158,.095),(0,-.101,1.47,.151,.095)],'#aba697',8)
    m.axis((0,-.152,1.49),(0,-.20,1.456),.031,.033,'#b38b68',6)
    for s in (-1,1):m.axis((s*.045,-.16,1.512),(s*.111,-.134,1.528),.016,.021,'#c5ba9c',6)
    m.rings([(0,0,1.53,.201,.171),(0,0,1.565,.21,.182),(-.004,.03,1.66,.192,.154),
             (-.041,.053,1.732,.141,.119),(-.092,.100,1.746,.084,.084),(-.156,.113,1.695,.034,.038)],'#9c4d3c',11)
    profile(m,0,0,1.538,[(0,.213,.176),(.038,.211,.179)],'#b89e6e',11)
    m.box((0,.223,1.026),(.444,.23,.467),'#695441')
    m.axis((-.29,.239,1.29),(.29,.239,1.29),.098,.099,'#738077',9)
    for x in (-.177,.177):
        m.axis((x-.024,.239,1.29),(x+.024,.239,1.29),.103,.104,LEATHER,9)
        m.box((x,.347,1.061),(.026,.023,.394),BRONZE)
    m.box((-.232,-.204,.804),(.159,.1,.139),'#997345')
    for i in range(3):
        x=.121+i*.04
        m.axis((x,-.267,.911),(x,-.267,.815-.018*i),.009,.009,BRASS,6)
        m.box((x+.014,-.269,.823-.018*i),(.038,.014,.012),GOLD)
    return m
