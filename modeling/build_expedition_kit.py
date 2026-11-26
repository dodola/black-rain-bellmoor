"""Five-act expedition atlas kit. Rebuild with Blender 4.5 -b -P build_expedition_kit.py."""
from math import cos,sin,pi
from pathlib import Path
import random
import bpy
from mathutils import Vector

root=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
R=random.Random(391285)
TAU=2*pi
wood=(118,94,66); pale=(155,133,93); bark=(86,82,63); reed=(143,137,88); moss=(98,116,78)
coal=(69,69,69);rust=(145,82,60);brick=(154,85,62);hot=(203,128,69);iron=(104,110,105);darkiron=(73,80,83)
stone=(117,125,125);ledge=(147,149,133);sage=(126,141,104);bronze=(157,130,77);gold=(187,154,91)
frost=(158,183,185);ice=(126,166,177);gleam=(196,210,203);deepice=(89,129,146)
tomb=(101,104,111);purple=(124,99,108);bone=(171,159,129);ox=(137,64,67)

mat=bpy.data.materials.new('Expedition / vertex-painted patina')
mat.use_nodes=True
bs=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Roughness'].default_value=.86
paint=mat.node_tree.nodes.new('ShaderNodeVertexColor');paint.layer_name='Pigment'
mat.node_tree.links.new(paint.outputs['Color'],bs.inputs['Base Color'])

def tint(c,m=1,j=.065):
    k=m*R.uniform(1-j,1+j);return tuple(max(0,min(255,round(k*x))) for x in c)

class Geo:
    def __init__(self,name):self.name=name;self.v=[];self.f=[];self.c=[]
    def face(self,pts,col):
        start=len(self.v);self.v.extend(tuple(p) for p in pts);self.f.append(tuple(range(start,len(self.v))));self.c.append(col)
    def bands(self,rings,col,end=True):
        for a,b in zip(rings,rings[1:]):
            for i in range(len(a)):
                j=(i+1)%len(a);self.face([a[i],a[j],b[j],b[i]],tint(col))
        if end:self.face(rings[0][::-1],tint(col,.90));self.face(rings[-1],tint(col,1.04))
    def rod(self,p,q,r,col,r2=None,n=6):
        self.bent([p,q],[r,r if r2 is None else r2],col,n)
    def bent(self,points,rad,col,n=7):
        rings=[];u=None
        for k,pt in enumerate(points):
            d=(Vector(points[min(len(points)-1,k+1)])-Vector(points[max(0,k-1)])).normalized()
            if u is None:u=(Vector((0,1,0)) if abs(d.y)<.91 else Vector((0,0,1))).cross(d).normalized()
            else:u=(u-u.dot(d)*d).normalized()
            v=d.cross(u);p=Vector(pt)
            rings.append([p+rad[k]*(cos(TAU*i/n)*u+sin(TAU*i/n)*v) for i in range(n)])
        self.bands(rings,col)
    def beam(self,p,q,w,d,col):
        a,b=Vector(p),Vector(q);axis=(b-a).normalized()
        u=(Vector((0,0,1)) if abs(axis.z)<.92 else Vector((0,1,0))).cross(axis).normalized();v=axis.cross(u)
        xy=[(.50,.36),(.36,.5),(-.36,.5),(-.5,.36),(-.5,-.36),(-.36,-.5),(.36,-.5),(.5,-.36)]
        self.bands([[c+x*w*u+y*d*v for x,y in xy] for c in [a,b]],col)
    def block(self,x,y,z,w,d,h,col):
        a=w/2;b=d/2;e=min(.08,min(a,b,h)*.23)
        outline=[(a-e,b),(-a+e,b),(-a,b-e),(-a,-b+e),(-a+e,-b),(a-e,-b),(a,-b+e),(a,b-e)]
        self.bands([[(x+u*s,y+v*s,z+hh) for u,v in outline] for s,hh in [(.965,0),(1,e),(1,h-e),(.965,h)]],col)
    def lathe(self,x,y,radii,col,n=10,sy=1):
        self.bands([[(x+r*cos(i*TAU/n),y+r*sy*sin(i*TAU/n),z) for i in range(n)] for r,z in radii],col)
    def rocks(self,x,y,z,rx,ry,h,col,shear=(0,0)):
        n=R.choice([6,7,8]);rot=R.uniform(0,.9);ang=[rot+TAU*k/n+R.uniform(-.13,.13) for k in range(n)];var=[R.uniform(.88,1.09) for _ in ang]
        self.bands([[(x+sx*rx*r*cos(a)+shear[0]*t,y+sx*ry*r*sin(a)+shear[1]*t,z+h*t*(1+.026*sin(i*1.35))) for i,(a,r) in enumerate(zip(ang,var))] for t,sx in [(0,.85),(.21,1),(.75,.87),(1,.52)]],col)
    def wheel(self,pos,axis,radius,minor,col,n=14,start=0,end=TAU):
        p=Vector(pos);ax=Vector(axis).normalized();u=(Vector((0,0,1)) if abs(ax.z)<.95 else Vector((0,1,0))).cross(ax).normalized();v=ax.cross(u)
        rings=[]
        for k in range(n+1):
            a=start+(end-start)*k/n;rad=cos(a)*u+sin(a)*v
            rings.append([p+(radius+minor*cos(TAU*j/6))*rad+minor*sin(TAU*j/6)*ax for j in range(6)])
        self.bands(rings,col,end< TAU-.01)
    def banner(self,points,widths,col):
        for i,(aa,bb) in enumerate(zip(points,points[1:])):
            a,b=Vector(aa),Vector(bb);u=Vector((0,-.025,-widths[i]));v=Vector((.03,-.035,-widths[i+1]))
            self.face([a,b,b+v,a.lerp(b,.43)+(u+v)*.56,a+u],tint(col,1,.095))
    def finish(self,offset=(0,0,0),center=False):
        if center:
            lo=[min(v[i] for v in self.v) for i in range(3)];hi=[max(v[i] for v in self.v) for i in range(3)];offset=((hi[0]+lo[0])*.5,(hi[1]+lo[1])*.5,lo[2])
        me=bpy.data.meshes.new(self.name+' / geometry');me.from_pydata([tuple(v[k]-offset[k] for k in range(3)) for v in self.v],[],self.f);me.materials.append(mat);me.update()
        attr=me.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='CORNER')
        for poly,c in zip(me.polygons,self.c):
            rgba=tuple(q/255 for q in c)+(1.,)
            for idx in poly.loop_indices:attr.data[idx].color_srgb=rgba
        me.color_attributes.active_color=attr;obj=bpy.data.objects.new(self.name,me);bpy.context.collection.objects.link(obj);return obj

def sluice(m):
    for s in [-1,1]:
        x=s*1.64
        m.block(x,0,0,.79,1.12,.37,tint(stone,.81))
        m.beam((x,-.01,.18),(x+s*.07,.05,3.42),.285,.34,wood)
        m.beam((x+s*.56,.67,.05),(x,.05,1.85),.145,.17,bark)
        for z in [.44,2.73,2.97]:m.block(x,0,z,.316,.367,.075,darkiron)
        for y in [-.23,.24]:m.beam((x-s*.19,y,.12),(x-s*.19,y,2.75),.112,.15,tint(pale,.81))
    for z,h in [(2.87,.23),(3.22,.20)]:m.block(0,.01,z,3.96,.39,h,tint(wood,1.10))
    for i in range(8):
        x=-1.36+i*.385;lo=.15+(.30 if i in (2,3) else 0)
        m.beam((x,-.025,lo),(x+.012,-.025,2.15+R.uniform(-.027,.027)),.365,.127,tint(moss,.80,.15))
    for z in [.61,1.65,2.07]:m.block(0,-.126,z,2.98,.089,.095,tint(wood,.92))
    m.beam((-1.27,-.15,.39),(1.27,-.15,1.99),.082,.121,tint(wood,1.07))
    m.rod((-.7,0,2.68),(.76,0,2.68),.146,wood,n=10)
    for x in [-.44,.47]:
        m.rod((x,-.108,2.70),(x,-.112,2.15),.027,pale,n=5)
    m.rod((1.64,-.62,2.84),(1.64,.12,2.84),.071,iron,n=8)
    m.wheel((1.64,-.60,2.84),(0,1,0),.44,.043,bronze)
    for a in range(4):
        t=a*TAU/4;m.rod((1.64,-.60,2.84),(1.64+.42*cos(t),-.60,2.84+.42*sin(t)),.023,bronze,n=5)
    for x,y in [(-2.02,-.37),(1.93,.52)]:m.rocks(x,y,0,.35,.34,.27,tint(moss,.89))

def press(m):
    for s in [-1,1]:
        m.beam((s*1.13,.05,0),(s*1.12,.04,2.65),.24,.27,wood)
        m.beam((s*1.37,.55,.03),(s*1.11,.04,.94),.128,.15,bark)
    m.block(0,.045,2.43,2.84,.39,.29,tint(wood,1.13))
    m.block(0,0,.12,2.77,1.21,.26,tint(stone,.88))
    m.lathe(0,0,[(.81,.40),(.87,.50),(.79,1.16),(.83,1.28)],wood,12,.71)
    for z,r in [(.54,.875),(1.15,.81)]:m.lathe(0,0,[(r,z),(r+.012,z+.062)],darkiron,12,.71)
    for k in range(12):
        t=k*TAU/12;m.rod((.838*cos(t),.59*sin(t),.55),(.80*cos(t),.56*sin(t),1.12),.019,pale,n=4)
    m.lathe(0,0,[(.63,1.27),(.67,1.29),(.63,1.40)],tint(pale,.80),12,.70)
    m.rod((.02,.03,1.4),(.02,.03,3.11),.108,iron,n=9)
    helix=[(.02+.113*cos(k*TAU/8),.03+.113*sin(k*TAU/8),1.48+k*.023) for k in range(50)]
    m.bent(helix,[.024]*len(helix),tint(iron,1.16),5)
    m.rod((-1.47,.13,3.04),(1.32,-.29,3.04),.061,pale,n=8)
    m.lathe(1.12,-.64,[(.22,0),(.29,.11),(.25,.44),(.21,.46)],(102,116,89),8)

def skiff(m):
    stations=[(-1.73,.035,.45),(-1.32,.30,.36),(-.73,.46,.32),(.18,.49,.31),(.91,.42,.36),(1.46,.24,.45),(1.76,.035,.67)]
    for sg in [-1,1]:
        for (x,w,h),(xx,ww,hh) in zip(stations,stations[1:]):
            m.face([(x,sg*.032,.015),(xx,sg*.032,.015),(xx,sg*ww*.8,hh*.54),(x,sg*w*.8,h*.54)],tint(wood,.93))
            m.face([(x,sg*w*.8,h*.54),(xx,sg*ww*.8,hh*.54),(xx,sg*ww,hh),(x,sg*w,h)],tint(pale,.88))
        m.bent([(x,sg*w,h) for x,w,h in stations],[.044]*len(stations),pale,6)
    for x,w in [(-.82,.41),(.28,.45),(.88,.38)]:
        m.beam((x,-w,.26),(x,w,.26),.15,.063,wood)
    m.rod((-.91,-.39,.36),(1.17,.52,.55),.028,pale,n=5)
    m.beam((.85,.37,.52),(1.35,.62,.57),.127,.039,reed)
    m.lathe(-.44,.02,[(.17,.09),(.265,.19),(.233,.48),(.184,.53)],reed,9,.80)
    for i in range(3):m.lathe(-.44,.02,[(.235,.26+i*.065),(.244,.28+i*.065)],tint(reed,.77),9,.8)

def kiln(m):
    # An exposed arched firebox under the cracked shoulders of a brick bottle kiln.
    levels=[(0,1.68),(.32,1.70),(.68,1.62),(1.03,1.57),(1.38,1.48),(1.72,1.31),(2.04,1.17),(2.35,.98),(2.64,.72),(2.89,.49)]
    for course,((z,r),(zz,rr)) in enumerate(zip(levels,levels[1:])):
        cells=max(10,round(r*12))
        for i in range(cells):
            a=(i+(course%2)*.50)*TAU/cells+.011;b=a+TAU/cells-.027
            x=cos((a+b)/2)*r;y=sin((a+b)/2)*r
            if y<0 and abs(x)<.59 and z<1.40-.62*abs(x):continue
            m.bands([[(rad*cos(t),rad*sin(t)*.81,h) for t in [a,b]]+[(rad*.91*cos(t),rad*.91*sin(t)*.81,h) for t in [b,a]] for rad,h in [(r,z),(rr,zz-.018)]],tint(brick,1,.18))
    m.block(0,-.51,.03,1.22,.15,1.18,tint(coal,.46))
    for i in range(11):
        a=i*pi/11;b=(i+1)*pi/11
        xy=[(r*cos(t),.50+r*sin(t)) for r,t in [(.53,a),(.53,b),(.78,b),(.78,a)]]
        m.bands([[(x,y,z) for x,z in xy] for y in [-1.13,-1.28]],tint(brick,1.16,.14))
    for x in [-.56,.56]:m.block(x,-1.14,.0,.23,.40,.55,tint(brick,.82))
    m.lathe(.08,.06,[(.49,2.84),(.46,2.99),(.36,3.02),(.35,3.50),(.41,3.53),(.42,3.64)],coal,10)
    for i in range(5):
        x=-.34+i*.14;m.rod((x,-1.31,.12),(x,-.81,.14),.025,hot,n=5)
    for i in range(8):m.rocks(R.uniform(.92,1.86),R.uniform(-.9,.6),.01,R.uniform(.15,.34),.19,.15,tint(brick,.91))

def gantry(m):
    for x,y in [(-1.48,.49),(-1.47,-.50),(.93,.20)]:
        m.block(x,y,0,.56,.61,.23,tint(coal,1.13))
        m.beam((x,y,.15),(x-.08,y,2.94 if x<0 else 2.66),.208,.219,iron)
    m.beam((-1.77,.02,2.62),(2.12,.01,3.74),.27,.34,tint(iron,.90))
    m.beam((-1.29,.0,.62),(1.72,.0,3.56),.157,.174,rust)
    m.beam((-1.69,.02,2.97),(-.36,.02,2.25),.13,.151,tint(iron,.82))
    m.wheel((1.77,-.18,3.52),(0,1,0),.32,.073,iron,12)
    m.wheel((-.96,-.24,1.14),(0,1,0),.31,.064,rust,12)
    m.rod((-1.14,-.24,1.33),(1.59,-.18,3.74),.027,coal,n=5)
    for yy in [-.17,.15]:
        m.rod((2.02,yy,3.51),(2.02,yy,1.63),.023,coal,n=5)
        m.rod((2.02,yy,1.63),(1.68,yy*.99,1.18),.034,iron,n=5)
        m.rod((2.02,yy,1.63),(2.37,yy*.99,1.18),.034,iron,n=5)
    m.lathe(2.02,.0,[(.22,.58),(.43,1.13),(.46,1.22),(.39,1.22)],rust,8,.83)
    for i in range(4):m.rocks(2.02+R.uniform(-.19,.20),R.uniform(-.15,.15),1.08,.155,.13,.21,coal)

def barrow(m):
    for side in [-1,1]:
        for x in [-.65,.67]:
            m.wheel((x,side*.50,.30),(0,1,0),.25,.055,darkiron,10)
            m.rod((x,side*.51,.30),(x,side*.56,.30),.14,iron,n=8)
    m.bands([[(-w,-d,z),(w,-d,z),(w,d,z),(-w,d,z)] for w,d,z in [(.64,.31,.34),(.81,.46,.68),(.92,.53,.98),(.93,.54,1.06)]],rust,False)
    for sg in [-1,1]:
        m.beam((-.96,sg*.54,1.06),(.95,sg*.54,1.06),.055,.065,darkiron)
        m.rod((.73,sg*.34,.53),(1.34,sg*.38,.62),.059,pale,n=6)
    for i in range(10):
        m.rocks(R.uniform(-.66,.66),R.uniform(-.28,.28),.83,R.uniform(.15,.27),.18,R.uniform(.24,.41),tint(coal,.96,.17))

def lintel(m):
    for sg in [-1,1]:
        xx=sg*1.30
        m.block(xx,.02,0,.98,1.08,.26,tint(stone,.88))
        z=.24
        for i in range(6):
            h=.41 if i%2 else .43
            m.block(xx+R.uniform(-.06,.06),R.uniform(-.05,.04),z,.87-.036*i,.77+R.uniform(-.07,.08),h,tint(stone,1,.14));z+=h-.029
        m.block(xx,0,z,.99,.90,.19,tint(sage,.93))
    m.block(0,.015,2.79,3.81,1.02,.45,ledge);m.block(-.31,.03,3.19,2.81,.77,.25,tint(stone,1.03))
    m.rocks(-.85,.03,3.41,.51,.31,.30,tint(sage,.94));m.rocks(.27,.03,3.41,.33,.24,.22,tint(stone,.94))
    for k,z in enumerate([1.03,1.45,1.88]):
        m.face([(-1.53,-.442,z),(-1.47,-.442,z+.035),(-1.32,-.442,z+.18),(-1.32,-.442,z+.13)],tint(bronze,1.06))
    for x,y in [(-1.89,.12),(1.67,-.52),(.96,.49)]:m.rocks(x,y,.0,.27,.23,.22,tint(stone,.83))

def escarpment(m):
    slabs=[(-1.64,.16,.61,.47,1.15),(-1.06,.31,.83,.49,2.04),(-.38,.53,.86,.49,2.78),(.38,.43,.78,.49,2.39),(1.18,.29,.62,.45,1.71),(1.68,.08,.46,.37,1.06),(-.34,-.56,.64,.30,.93),(.55,-.53,.55,.27,.88)]
    for x,y,rx,ry,h in slabs:
        m.rocks(x,y,0,rx,ry,h,tint((96,111,116),1,.13),(.43*h/2,.14))
        for frac in [.30,.57,.73]:
            xx=x+frac*.23*h;yy=y-ry*.8;zs=frac*h
            m.face([(xx-rx*.48,yy,zs),(xx+rx*.33,yy-.027,zs+.095),(xx+rx*.27,yy-.043,zs+.151),(xx-rx*.45,yy-.01,zs+.054)],tint(ledge,.92))
    for i in range(12):
        x=R.uniform(-1.95,1.97);y=R.uniform(-.87,-.36);m.rocks(x,y,.01,.24,.17,R.uniform(.10,.24),tint(stone,.87))

def dial(m):
    m.lathe(0,0,[(.77,0),(.79,.15),(.61,.24),(.40,.30),(.33,.57),(.27,.83),(.45,.92),(.67,.99),(.70,1.07)],tint(stone,.98),10)
    m.lathe(0,0,[(.61,1.07),(.62,1.095)],bronze,16)
    m.face([(-.32,-.023,1.10),(.30,-.023,1.10),(-.26,-.023,1.66)],tint(bronze,.9))
    m.face([(-.26,-.023,1.66),(.30,-.023,1.10),(.30,.022,1.10),(-.26,.022,1.66)],gold)
    for k in range(12):
        a=k*TAU/12;m.rod((.46*cos(a),.46*sin(a),1.11),(.57*cos(a),.57*sin(a),1.11),.015,ledge,n=5)
    m.rocks(-.65,.35,0,.20,.22,.15,sage)

def crystal(m,x,y,h,r,dx,dy,col):
    n=6;off=R.uniform(.0,.7);rings=[]
    for t,w in [(0,.65),(.19,1),(.73,.76),(.86,.57),(1,.055)]:
        rings.append([(x+t*dx+r*w*cos(k*TAU/n+off),y+t*dy+r*w*.68*sin(k*TAU/n+off),h*t) for k in range(n)])
    m.bands(rings,col)
    a,b=rings[3][0],rings[3][1];tip=rings[-1][0];m.face([a,b,tip],tint(gleam,1.02))

def moon(m):
    m.rocks(0,.04,0,1.04,.66,.67,tint(deepice,.89));m.rocks(-.82,.1,0,.64,.44,.39,tint(ice,.96));m.rocks(.91,.03,0,.58,.42,.52,tint(frost,.94))
    # Thick crescent is cut at a diagonal and split into two jagged tips.
    rings=[]
    for k in range(20):
        t=k/19;a=.58+t*4.94;outer=1.24;inner=outer-.39*(sin(t*pi)**.71)-.045
        rings.append([(rr*cos(a),yy,1.97+rr*sin(a)) for rr,yy in [(inner,-.13),(outer-.035,-.16),(outer,.03),(outer-.08,.17),(inner,.16)]])
    m.bands(rings,tint(ice,1.02))
    crystal(m,-.73,.0,1.46,.29,-.25,.15,frost);crystal(m,.53,.13,1.64,.30,.34,.07,deepice)
    for x,y,h,r,dx in [(-1.36,-.09,.70,.25,-.27),(.86,.03,.95,.28,.34),(.04,-.42,.66,.19,.20)]:
        crystal(m,x,y,h,r,dx,-.08,ice)
    for pts in [[(-.95,2.15),(-.88,1.99),(-1.08,1.81)],[(-.99,1.86),(-.79,1.82),(-.74,1.72)]]:
        for p,q in zip(pts,pts[1:]):m.rod((p[0],-.17,p[1]),(q[0],-.17,q[1]),.020,deepice,n=4)

def icearch(m):
    # Compressed frozen arch with a torn, irregular underside and rock wedged below one foot.
    for k in range(11):
        a=k*pi/11;b=(k+1)*pi/11
        pts=[(rx*cos(t),.23+rz*sin(t)) for rx,rz,t in [(1.49,1.68,a),(1.49,1.68,b),(2.05,2.20,b),(2.05,2.20,a)]]
        m.bands([[(x*(1+(j%2)*.017),y,z+.04*sin(x*4+j)) for x,z in pts] for j,y in enumerate([-.39,-.29,.42])],tint(ice,1,.16))
    for x in [-1.79,1.83]:m.rocks(x,.03,.0,.59,.54,.50,tint(deepice,.86))
    for x in [-1.39,-.92,-.32,.11,.91]:
        h=.25+1.69*max(0,1-(x/1.53)**2)**.5
        m.rod((x,-.31,h+.06),(x+.05,-.30,h-R.uniform(.24,.58)),.095,gleam,.009,6)
    for x,y in [(-2.01,-.28),(1.56,-.47),(.87,.39),(-1.37,.48)]:m.rocks(x,y,0,.47,.33,.24,tint(frost,.97))

def ribs(m):
    m.bent([(-1.56,.08,.09),(-.9,.02,.17),(-.15,.06,.20),(.58,-.02,.15),(1.50,-.18,.08)],[.11,.125,.135,.109,.076],tint(bone,.94),7)
    for i in range(7):
        x=-1.14+i*.36;h=(1-abs(i-3)*.14)*1.22
        for sg in [-1,1]:
            if i in (1,5) and sg<0:continue
            m.bent([(x,.02,.16),(x+.03,sg*.27,.26),(x+.09,sg*.51,.57*h),(x+.15,sg*.48,.86*h),(x+.21,sg*.31,h)],[.10,.103,.085,.061,.019],tint(frost,.94,.11),6)
    for i in [-1,0,1]:m.rocks(i*1.15,-.03,.0,.44,.25,.18,deepice)

def bell(m):
    # A great overturned funerary bell, open end facing the traveller.
    cx=-.28;cz=1.24;n=14
    levels=[(1.14,-.82),(1.19,-.74),(1.13,-.60),(.95,-.49),(.77,-.09),(.61,.57),(.52,.83),(.34,1.02),(.20,1.08)]
    rings=[[(cx+r*cos(k*TAU/n),y+.15*cos(k*TAU/n),cz+r*sin(k*TAU/n)) for k in range(n)] for r,y in levels]
    m.bands(rings,bronze,False)
    m.bands([[(cx+1.02*cos(k*TAU/n),-.75+.15*cos(k*TAU/n),cz+1.02*sin(k*TAU/n)) for k in range(n)],rings[0]],tint(bronze,.79),False)
    m.bands([[(cx+.37*cos(k*TAU/n),.62,cz+.37*sin(k*TAU/n)) for k in range(n)],[(cx+1.02*cos(k*TAU/n),-.75+.15*cos(k*TAU/n),cz+1.02*sin(k*TAU/n)) for k in range(n)]],tint(purple,.64),False)
    m.rod((cx,.54,cz),(cx+.12,-.89,cz-.25),.075,iron,n=8);m.rod((cx+.12,-.93,cz-.25),(cx+.14,-1.10,cz-.28),.14,iron,n=8)
    for r,y in [(.64,.54),(.69,.43),(.97,-.48),(1.125,-.61)]:m.wheel((cx,y,cz),(0,1,0),r,.028,gold,n)
    for x,y,h in [(-1.39,.38,1.99),(1.27,.29,2.89)]:
        m.block(x,y,0,.67,.71,.28,tomb);m.rocks(x,y,.24,.35,.36,h,tomb,(.10,.06))
    m.beam((-.97,.50,2.24),(1.48,.55,2.91),.22,.18,tint(darkiron,.87))
    for x,y,s in [(1.39,-.37,.43),(-1.51,-.17,.34),(.89,-.88,.28)]:m.rocks(x,y,0,s,s*.8,s*.76,tint(tomb,1.08))

def crown(m):
    for s in [-1,1]:
        x=s*1.19
        m.block(x,0,0,.83,.82,.23,tomb)
        m.bands([[(x+r*cos(i*TAU/7),r*.83*sin(i*TAU/7),z) for i in range(7)] for z,r in [(.22,.36),(.41,.40),(2.35,.24),(2.46,.36),(2.59,.38)]],tomb)
        m.block(x,0,2.55,.86,.76,.20,tint(purple,.95))
        m.rod((x,0,2.73),(x+s*.25,0,3.24),.12,bronze,.032,6)
    m.block(0,.04,2.70,3.38,.65,.22,tint(tomb,.89))
    m.wheel((0,0,3.43),(0,1,0),.67,.13,tint(bronze,.90),18)
    for i in range(10):
        a=i*pi/9;px=.71*cos(a);pz=3.43+.71*sin(a);tip=.22 if i%2 else .41
        m.rod((px,0,pz),(px+tip*cos(a),0,pz+tip*sin(a)),.073,gold,.006,5)
    m.banner([(-1.61,-.33,2.88),(-1.34,-.35,2.83),(-1.07,-.33,2.83)], [.85,1.07,.72],ox)
    m.banner([(1.01,-.34,2.85),(1.26,-.34,2.82),(1.50,-.34,2.83)], [.56,.90,.69],ox)
    for x in [-1.69,1.67]:m.rocks(x,.18,0,.36,.32,.47,tint(purple,.83))

def censer(m):
    m.lathe(0,0,[(.76,0),(.75,.12),(.62,.20),(.45,.28)],tomb,9)
    for i in range(3):
        t=i*TAU/3
        m.bent([(.62*cos(t),.62*sin(t),.14),(.53*cos(t),.53*sin(t),.49),(.31*cos(t),.31*sin(t),.74),(.42*cos(t),.42*sin(t),1.02)],[.105,.076,.074,.052],bone,7)
    m.lathe(0,0,[(.23,.80),(.43,.89),(.54,1.02),(.50,1.14),(.44,1.17)],bronze,12)
    m.lathe(0,0,[(.41,1.15),(.38,1.17)],coal,12)
    for i in range(9):
        t=i*TAU/9;m.rod((.44*cos(t),.44*sin(t),1.11),(.49*cos(t),.49*sin(t),1.36+.07*(i%2)),.045,tint(bronze,1.06),.009,5)
    for x in [-.13,.13]:
        m.rod((x,0,1.14),(x+.04,-.02,1.63),.013,gold,n=5)

def chest():
    group=bpy.data.objects.new('ExpeditionChest',None);bpy.context.collection.objects.link(group)
    body=Geo('ChestBody')
    body.block(0,0,0,1.22,.76,.105,tint(wood,.72))
    for side in [-1,1]:
        body.block(side*.568,0,.091,.084,.745,.479,tint(wood,.84))
        body.block(0,side*.346,.091,1.147,.069,.479,tint(wood,.79))
    for i in range(5):
        x=-.48+i*.242;body.block(x,.375,.084,.229,.035,.414,tint(wood,1,.13))
    for x in [-.45,.45]:
        for side in [-1,1]:body.block(x,side*.384,.046,.086,.036,.51,darkiron)
        for z in [.13,.45]:body.rod((x,.409,z),(x,.422,z),.022,bronze,n=7)
    body.block(0,.405,.36,.164,.061,.15,bronze)
    body.block(0,-.014,.105,1.076,.624,.024,tint(wood,.56))
    body_obj=body.finish();body_obj.parent=group
    lid=Geo('ChestLid')
    # Local (0,0,0) is the back hinge. +X turns the lid up in both Blender and Three.js.
    cross=[(0,.00),(.756,.0),(.754,.092),(.707,.189),(.59,.268),(.41,.295),(.22,.277),(.08,.20),(.0,.107)]
    for i,(a,b) in enumerate(zip(cross,cross[1:]+cross[:1])):
        lid.face([(-.618,*a),(.618,*a),(.618,*b),(-.618,*b)],tint(wood,.87 if i==0 else 1.08,.11))
    for s in [-1,1]:lid.face([(s*.619,y,z) for y,z in cross],tint(wood,.82))
    for x in [-.45,.45]:
        for a,b in zip(cross[1:],cross[2:]):
            lid.face([(x-.049,a[0],a[1]+.009),(x+.049,a[0],a[1]+.009),(x+.049,b[0],b[1]+.009),(x-.049,b[0],b[1]+.009)],tint(darkiron,1.08))
    lid.block(0,.743,-.083,.13,.042,.195,bronze)
    for x in [-.46,.46]:lid.rod((x-.08,.0,.018),(x+.08,.0,.018),.046,bronze,n=8)
    lid_obj=lid.finish();lid_obj.parent=group;lid_obj.location=(0,-.379,.575)
    return group

def bag(m):
    m.lathe(0,0,[(.19,0),(.30,.055),(.34,.19),(.30,.34),(.18,.43),(.115,.49)],(137,95,58),10,.82)
    # Gathered leather at the mouth puckers between the stitched folds. A darker
    # recessed mouth and slack cord bow distinguish this from a clay money jar.
    lip=[];inside=[];base=[]
    for i in range(12):
        t=TAU*i/12;r=.190 if i%2 else .128;h=.605 if i%2 else .561
        base.append((.114*cos(t),.086*sin(t),.483))
        lip.append((r*cos(t),r*.79*sin(t),h));inside.append((r*.67*cos(t),r*.52*sin(t),h-.050))
    m.bands([base,lip],(150,107,67),False)
    m.bands([lip,inside],(104,78,52),False)
    m.face([(x*.68,y*.68,z-.031) for x,y,z in inside],(69,59,49))
    for z,r in [(.435,.163),(.455,.137),(.475,.124)]:m.lathe(0,0,[(r,z),(r+.007,z+.012)],gold,10,.82)
    m.bent([(.13,-.07,.45),(.21,-.10,.39),(.22,-.12,.29),(.28,-.115,.24)],[.018,.016,.015,.011],gold,5)
    for sg in [-1,1]:
        m.bent([(.04,-.133,.451),(.04+sg*.089,-.16,.501),(.04+sg*.146,-.16,.489),(.04+sg*.130,-.16,.454),(.04+sg*.07,-.156,.440),(.04,-.133,.451)],[.014]*6,bronze,5)
    for a in [2.98,3.79,4.41,5.25,5.9]:
        m.bent([(.18*cos(a),.82*.18*sin(a),.042),(.32*cos(a),.82*.32*sin(a),.21),(.275*cos(a),.82*.275*sin(a),.32),(.15*cos(a),.82*.15*sin(a),.425)],[.015,.014,.012,.007],(105,77,54),5)
    for x,y,z,r in [(.29,-.20,0,.066),(.365,-.20,0,.060),(.323,-.217,.017,.066),(.423,-.113,0,.067),(.16,-.27,0,.054)]:
        m.lathe(x,y,[(r,z),(r,z+.021)],gold,9)

builders=[('SluiceGate',sluice),('OrchardPress',press),('ReedSkiff',skiff),('ClinkerKiln',kiln),('OreGantry',gantry),('SlagBarrow',barrow),('PilgrimLintel',lintel),('FlintEscarpment',escarpment),('VotiveDial',dial),('MoonShard',moon),('TideIceArch',icearch),('TundraRibs',ribs),('BurialBell',bell),('EclipseCrown',crown),('BoneCenser',censer),('ExpeditionLootBag',bag)]
objects=[]
for key,builder in builders:
    p=Geo(key);builder(p);o=p.finish(center=True);objects.append(o)
    print(key,'vertices',len(p.v),'faces',len(p.f))
objects.append(chest())
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=str(root/'dist'/'assets'/'expedition-kit.glb'),export_format='GLB',use_selection=True,export_vertex_color='MATERIAL',export_yup=True)
# Editing layout only. The exported roots are all identity so any one can be cloned directly.
for i,o in enumerate(objects):
    row=i//3;col=i%3;o.location=((col-1)*6.05,row*5.40,0)
bpy.ops.object.select_all(action='DESELECT')
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.shading.color_type='VERTEX';area.spaces.active.region_3d.view_distance=31
bpy.ops.wm.save_as_mainfile(filepath=str(root/'modeling'/'expedition-kit.blend'))
