"""Paint the two 64-metre floor albedos in X/Z world coordinates, north at the top."""
from pathlib import Path
import random,math
import numpy as np
from PIL import Image, ImageDraw

out=Path(__file__).resolve().parents[1]/'dist'/'assets'
N=1280
scale=N/64
pr=random.Random(47129)
nr=np.random.default_rng(47129)
ax=(np.arange(N,dtype=np.float32)+.5)/scale-32
x,z=ax[None,:],ax[:,None]

def field(w,h):
    source=nr.uniform(-1,1,(h,w)).astype('float32')
    return np.asarray(Image.fromarray(source).resize((N,N),Image.Resampling.BICUBIC))

def mix(a,b,k):
    k=np.clip(k,0,1)[...,None]
    return a*(1-k)+np.asarray(b)*k

def smooth(a,b,v):
    t=np.clip((v-a)/(b-a),0,1);return t*t*(3-2*t)

def uv(wx,wz):
    return (int((wx+32)*scale),int((wz+32)*scale))

def save(arr,file):
    pic=Image.fromarray(np.clip(arr,0,255).astype('uint8')).quantize(208,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE)
    pic.save(out/file,optimize=True)

def camp():
    coarse,medium,extra,fine=field(22,19),field(66,63),field(165,162),field(530,593)
    source=np.array(Image.open(out/'moor-ground.png').convert('RGB').resize((N,N),Image.Resampling.LANCZOS),dtype='f')
    # Woodland duff to the periphery; a warm, naturally trodden apron leads from the fire to the gate.
    base=mix(source,[56,67,51],.25+coarse*.16)
    dist=np.sqrt(((x+.50)/7.4)**2+((z+.50)/6.05)**2)
    apron=(1-smooth(.7,1.32,dist+extra*.07+medium*.11))
    trail1=1-smooth(.38,1.25,np.abs(x-.42*z+.5)-extra*.38)
    trail2=(1-smooth(.39,1.09,np.abs(z+.82*x+.30)-medium*.21))*(smooth(-2,4,x))
    bare=np.maximum(apron,.69*np.maximum(trail1,trail2))
    mud=np.zeros_like(base)+[99,83,64]
    mud+=(coarse*8+medium*13+extra*9+fine*6)[...,None]
    # A handcart once skirted the fire; its interrupted twin ruts run through the clearing.
    cartline=x+1.72-.19*z-.33*np.sin(z*.54)
    ruts=np.exp(-((np.abs(cartline)-.37)/.085)**2)*smooth(-6,-3,z)*(1-smooth(4,7,z))*(.59+extra*.34)
    mud=mix(mud,[68,63,53],ruts*.84)
    r=np.hypot(x-.16,z+.20)
    mud=mix(mud,[104,101,85],.34*(1-smooth(.95,2.35,r)))
    # Avoid the artificial green patches inside the settlement.
    base=mix(base,mud,bare*.97)
    pic=Image.fromarray(np.clip(base,0,255).astype('uint8'));dr=ImageDraw.Draw(pic)
    for _ in range(4800):
        xx,zz=pr.uniform(-10,10),pr.uniform(-10,10);px,pz=uv(xx,zz)
        if bare[pz,px]<pr.uniform(.08,.95):continue
        c=tuple(int(t*pr.uniform(.85,1.07)) for t in pic.getpixel((px,pz)))
        if pr.random()<.27:
            dr.line([(px,pz),(px+pr.randint(1,3),pz+pr.choice([-1,0,1]))],fill=(c[0]+8,c[1]+7,c[2]+3))
        else:dr.point((px,pz),fill=c)
    # Scattered chips, small short sticks, cinders and half-buried clumps.
    for _ in range(132):
        xx,zz=pr.uniform(-8,8),pr.uniform(-7.6,6.8);px,pz=uv(xx,zz)
        dr.line([(px,pz),(px+pr.randint(-3,3),pz+pr.randint(1,5))],fill=pr.choice([(92,86,68),(119,101,74),(104,91,68),(91,80,62)]))
    save(np.asarray(pic),'camp-ground.png')

def chapel():
    pic=Image.new('RGB',(N,N),(55,64,68));d=ImageDraw.Draw(pic)
    # Long limestone slabs, hand-chipped corners and dark narrow grout at the walking scale.
    for j in range(-32,33):
        zz=j*.81
        for i in range(-25,26):
            xx=i*1.53+(j%2)*.765; hh=pr.uniform(.735,.795); ww=pr.uniform(1.445,1.488)
            gx,gz=uv(xx,zz); ex,ez=uv(xx+ww,zz+hh)
            chip=pr.choice([1,1,1,2,3]);shade=pr.uniform(.82,1.16)
            c=tuple(int(v*shade) for v in pr.choice([(96,103,107),(108,111,110),(92,101,111),(104,108,106),(104,113,115)]))
            pts=[(gx+chip,gz),(ex-2,gz),(ex,gz+2),(ex,ez-1),(ex-1,ez),(gx+1,ez),(gx,ez-2),(gx,gz+chip)]
            d.polygon(pts,fill=c)
            d.line(pts[:3],fill=tuple(min(255,k+10) for k in c))
            d.line(pts[3:7],fill=tuple(max(0,k-11) for k in c))
            if pr.random()<.16:
                pt=(pr.randint(gx+3,ex-2),gz+2)
                d.line([pt,(pt[0]+2,pt[1]+5),(pt[0]+1,pt[1]+7),(pt[0]+4,pt[1]+9)],fill=tuple(k-16 for k in c))
    # Segmented inlaid bronze ring, set into the stone rather than floating over the floor.
    for rad in [3.90,4.075,4.29]:
        box=[uv(-rad,-rad),uv(rad,rad)]
        for j in range(36):
            if pr.random()<.07:continue
            d.arc(box,j*10+.9,j*10+9.6,fill=pr.choice([(165,132,74),(175,147,91),(151,133,82)]),width=2 if rad!=4.075 else 3)
    for j in range(32):
        a=tau*j/32
        pt1=uv(3.96*math.cos(a),3.96*math.sin(a));pt2=uv((4.21 if j%4==0 else 4.11)*math.cos(a),(4.21 if j%4==0 else 4.11)*math.sin(a))
        d.line([pt1,pt2],fill=(158,142,97),width=2)
    # Frayed ecclesiastical runner behind the arena, leaving its whole centre available to combat.
    for k in range(18):
        cz=-9.3+k*.26;wx=.035*math.sin(k*.72)+1
        d.rectangle([uv(wx-.69,cz),uv(wx+.69,cz+.32)],fill=pr.choice([(103,60,64),(99,59,63),(108,64,64)]))
        for side in [-.58,.58]:
            d.line([uv(wx+side,cz),uv(wx+side,cz+.27)],fill=(144,118,89),width=2)
    coarse,medium,fine=field(19,22),field(115,213),field(632,593)
    a=np.asarray(pic,dtype='float32').copy()
    a+=(medium*5+coarse*6+fine*3.7)[...,None]
    # The stained lancet casts a narrow broken fan across the northwest side of the nave.
    u=(x+2.35)*.90+(z+2.65)*.436
    v=-(x+2.35)*.436+(z+2.65)*.90
    fall=(1-smooth(.38,1.50,np.abs(v))) * (1-smooth(2.4,4.78,np.abs(u)))
    lattice=(np.abs(((u*.66+v*1.13)%1)-.5)>.039)&(np.abs(((u*.66-v*1.13)%1)-.5)>.039)
    checker=(np.floor((u*.66+v*1.13)+.5)+np.floor((u*.66-v*1.13)+.5)).astype('int')%5
    for i,c in enumerate([[97,152,173],[172,109,135],[205,159,91],[118,155,147],[99,130,173]]):
        a=mix(a,c,fall*lattice*(checker==i)*.77)
    a+=(fall*.8)[...,None]*np.array([4,7,9])
    # Ruined masonry falls through the outer edge of the roofed room into unlit rubble.
    outside=smooth(7.5,13.5,abs(x)+medium*.35)+smooth(9.3,16,abs(z)+medium*.83)
    a=mix(a,[41,49,53],np.minimum(1,outside)*.91)
    save(a,'chapel-ground.png')

tau=math.pi*2
camp();chapel()
