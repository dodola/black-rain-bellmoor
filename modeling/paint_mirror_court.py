"""Sixty-four metre wet-slate courtyard albedo. The clipped pools are shallow and walkable."""
from pathlib import Path
import random,math
import numpy as np
from PIL import Image,ImageDraw

root=Path(__file__).resolve().parent.parent
n=1280; ppm=n/64
pr=random.Random(81917)
nr=np.random.default_rng(81917)
uv=lambda x,z:(round((x+32)*ppm),round((z+32)*ppm))
def line(draw,p,fill,w=1):draw.line([uv(x,z) for x,z in p],fill=fill,width=w)
def field(nx,ny=None):
    m=nr.uniform(-1,1,(ny or nx,nx)).astype('float32')
    return np.asarray(Image.fromarray(m).resize((n,n),Image.Resampling.BICUBIC))
def palette(c,d):
    return tuple(min(255,max(0,int(v+d))) for v in c)
def poly(x,z,w,h,cut):
    return [(x-w+cut,z-h),(x+w-cut,z-h),(x+w,z-h+cut),(x+w,z+h-cut),(x+w-cut,z+h),(x-w+cut,z+h),(x-w,z+h-cut),(x-w,z-h+cut)]
def frame(dr,verts,col,w):
    line(dr,verts+[verts[0]],col,w)
def ease(a,b,v):
    t=np.clip((v-a)/(b-a),0,1);return t*t*(3-2*t)

pic=Image.new('RGB',(n,n),(66,81,86));d=ImageDraw.Draw(pic)
for row in range(-49,49):
    for col in range(-29,29):
        zz=row*.71;xx=col*1.23+(row%2)*.615
        pts=poly(xx,zz,.605,.341,pr.uniform(.05,.13))
        base=pr.choice([(96,111,119),(111,123,126),(103,115,118),(97,115,124),(118,121,118)])
        shade=palette(base,pr.randrange(-12,11))
        d.polygon([uv(*pt) for pt in pts],fill=shade)
        if pr.random()<.63:line(d,pts[0:3],palette(shade,pr.randrange(7,16)))
        if pr.random()<.41:line(d,pts[3:6],palette(shade,-11))
        if pr.random()<.14:
            x=xx+pr.uniform(-.3,.3); z=zz+pr.uniform(-.1,.23)
            line(d,[(x-.13,z-.21),(x-.12,z-.11),(x,z-.07),(x+.072,z+.06)],palette(shade,-18))
# The paved ceremonial way and central lozenges visually lead from the entry to the cracked mirror.
for k in range(-11,12):
    for sg in (-1,1):
        x=sg*(1.38+(.08 if k%2 else 0))
        line(d,[(x,k+.08),(x,k+.74)],(135,135,112),2)
        if k%3==0:line(d,[(x,k+.55),(x+sg*.20,k+.40)],(137,128,91),2)
for cz,sz in [(7.92,.66),(2.83,.52),(-3.2,1.32),(-8.4,.82)]:
    for size,col,width in [(sz,(140,132,99),2),(sz*.70,(140,144,124),1)]:
        frame(d,[(0,cz-size),(.65*size,cz),(0,cz+size),(-.65*size,cz)],col,width)
    for sg in [-1,1]:
        line(d,[(0,cz+sz*sg),(0,cz+sz*sg*1.34)],(142,139,117),2)
axis=(np.arange(n,dtype='float32')+.5)/ppm-32;x,z=axis[None,:],axis[:,None]
coarse,mid,fine=field(17),field(101,163),field(600,544)
base=np.asarray(pic,dtype='float32').copy()
base+=(mid*5.3+fine*3.2+coarse*6.4)[...,None]
wet=ease(.30,.62,field(85,164)*.45+mid*.38+coarse*.24)
base+=(wet[...,None]*np.array([3,8,10]))
edge=ease(9.5,14.9,np.maximum(np.abs(x),np.abs(z)*.88)+mid*.28)
base=base*(1-edge[...,None]*.83)+np.array([42,57,60])*edge[...,None]*.83
pic=Image.fromarray(np.clip(base,0,255).astype('uint8'));d=ImageDraw.Draw(pic)
# Basin coping, bronze corners and a few inlaid reflected light bars. Water geometry will animate on top.
for cx,cz in [(-6.0,-.35),(6.15,.85)]:
    for hw,hh,clip,col,stroke in [(2.05,4.95,.76,(142,148,140),4),(1.90,4.80,.66,(57,72,79),5),(1.77,4.67,.61,(168,151,103),2)]:
        frame(d,poly(cx,cz,hw,hh,clip),col,stroke)
    basin=poly(cx,cz,1.72,4.61,.59)
    d.polygon([uv(*pt) for pt in basin],(81,115,127))
    for sg in [-1,1]:
        for off in [-3.63,-2.25,-.83,.57,1.96,3.35]:
            line(d,[(cx+sg*1.78,cz+off),(cx+sg*2.05,cz+off)],(89,104,108),2)
        for dx,dz in [(1.91,4.0),(1.1,4.85)]:
            line(d,[(cx+sg*dx,cz+dz),(cx+sg*(dx+.15),cz+dz-.10)],(172,148,96),2)
    for i in range(30):
        zz=cz+pr.uniform(-3.68,3.68);xx=cx+pr.uniform(-1.15,.93);l=pr.uniform(.17,.63)
        line(d,[(xx,zz),(xx+l,zz-.035)],pr.choice([(98,133,139),(111,145,152),(79,116,127)]))
for i in range(210):
    xx=pr.uniform(-11,11);zz=pr.uniform(-12,12)
    if min(abs(xx+6),abs(xx-6.15))<2.0:continue
    if pr.random()<.67:
        line(d,[(xx,zz),(xx+pr.uniform(.075,.21),zz-.024)],(126,142,146))
    else:
        line(d,[(xx,zz),(xx+.053,zz-.08)],(95,106,105))
pic.quantize(208,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE).save(root/'dist'/'assets'/'mirror-court-ground.png',optimize=True)
