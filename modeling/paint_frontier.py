"""Paint the 160 m frontier atlas, centred on the original Bellwether Moor.

Run after paint_moor.py. The route and water geometries come from the game's
frontier-data.json. Texture coordinates are +x right, +z down. Uses Pillow
and NumPy only; 20 texels/metre, with tiles to bound working memory.
"""

import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw


PROJECT = Path(__file__).resolve().parents[1]
ASSETS = PROJECT / "dist" / "assets"
SIZE, TILE, PPM = 3200, 400, 20
SEED = 343545
AXIS = (np.arange(SIZE, dtype=np.float32) + .5) / PPM - 80
OLD_TRACKS = [
    [(-2.5,-33),(1.5,-24),(.2,-19),(1,-13),(2.7,-8),(2,-4),(.3,1),
     (0,3),(0,9),(-2.5,15),(-1.7,23),(2,33)],
    [(-34,-11),(-28,-14),(-22,-12.4),(-17,-9.7),(-11,-5),(-6,-2.8),(-2,1),(0,3)],
]


def fade(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def rgb(value):
    return np.array(value, dtype=np.float32)


def blend(a, b, weight):
    return a + (b - a) * weight[..., None]


class Noise:
    """World-anchored smooth lattice fields; no joins between neighbouring tiles."""

    def __init__(self):
        self.lattice = np.random.default_rng(SEED).uniform(-1, 1, (384, 384)).astype("f")

    def __call__(self, x, z, sx, sz, layer):
        a, b = x * sx + layer * 12.35, z * sz + layer * 24.75
        x0, z0 = np.floor(a).astype("i"), np.floor(b).astype("i")
        tx, tz = a - x0, b - z0
        tx, tz = tx * tx * (3 - 2 * tx), tz * tz * (3 - 2 * tz)
        x1, z1 = (x0 + 1) % 384, (z0 + 1) % 384
        x0, z0 = x0 % 384, z0 % 384
        top = self.lattice[z0, x0] * (1 - tx) + self.lattice[z0, x1] * tx
        bottom = self.lattice[z1, x0] * (1 - tx) + self.lattice[z1, x1] * tx
        return (top + (bottom - top) * tz).astype("f")


NOISE = Noise()


def distance_to_roads(x,z,roads):
    """Sweep the exact game polylines with rounded segment connections."""
    closest = np.full((z.shape[0], x.shape[1]), 99., dtype="f")
    for points in roads:
        for a, b in zip(points,points[1:]):
            dx,dz = b[0]-a[0],b[1]-a[1]
            if (max(a[0],b[0])+4 < x[0,0] or min(a[0],b[0])-4 > x[0,-1] or
                max(a[1],b[1])+4 < z[0,0] or min(a[1],b[1])-4 > z[-1,0]):
                continue
            length2 = dx*dx+dz*dz
            if length2 == 0:
                continue
            t = np.clip(((x-a[0])*dx + (z-a[1])*dz) / length2, 0, 1)
            np.minimum(closest, (x-a[0]-dx*t)**2 + (z-a[1]-dz*t)**2, out=closest)
    return np.sqrt(closest)


def distance_to_water(x,z,waters):
    closest = np.full((z.shape[0], x.shape[1]), 15., dtype="f")
    for water in waters:
        cx,cz,rx,rz = (water[k] for k in ('x','z','rx','rz'))
        if abs(x.mean()-cx) > rx*1.8+TILE/(2*PPM) or abs(z.mean()-cz)>rz*1.8+TILE/(2*PPM):
            continue
        np.minimum(closest, np.sqrt(((x-cx)/rx)**2+((z-cz)/rz)**2), out=closest)
    return closest


def paint_tile(left,top,roads,waters):
    x = AXIS[None,left:left+TILE]
    z = AXIS[top:top+TILE,None]
    continental = NOISE(x,z,.091,.065,1)
    drift = NOISE(x,z,.34,.25,2)
    patch = NOISE(x,z,.73,.61,3)
    tuft = NOISE(x+.31*z,z,1.97,2.85,4)
    clod = NOISE(x,z,4.61,3.84,5)
    # Wind-pressed grasses with long axis approximately WSW–ENE.
    blade = NOISE(x+.5*z,z-.48*x,5.3,11.9,6)
    grit = NOISE(x,z,12.,13.4,7)
    change = continental * 2.65 + drift * 1.2
    marsh = fade(-18,-37,x + .10*(z-4) + change - 1.45*np.cos(z*.115))
    ash = fade(-19,-39,z + change + .012*(x+6)**2 + 2.1*np.sin(x*.09))
    upland = fade(18,37,x + change - .09*(z+10) + 1.3*np.sin(z*.09))
    # An uneven transition where the old meadow opens out into a new district.
    core_distance = np.maximum(abs(x),abs(z))
    original = 1-fade(18.0,31.5,core_distance+continental*1.1+patch*.58)

    mat = continental*.42 + patch*.31 + tuft*.23 + blade*.12
    earth = fade(-.03,.42,mat)
    meadow = blend(rgb((67,74,47)),rgb((102,94,62)),earth)
    meadow += (drift*4.1 + tuft*4.9 + blade*5.3 + grit*2.9)[...,None] * rgb((1,1,.79))
    # Fens: deep peat, jade moss, fine windrowed banks, ochre sedge;
    # colour shifts across long fen islands rather than a flat dark green field.
    hummock = fade(-.12,.39,drift*.54 + patch*.25 + tuft*.3 + blade*.1)
    bog = blend(rgb((43,62,56)),rgb((80,88,60)),hummock)
    reedbed = fade(.2,.6,mat + NOISE(x+.5*z,z-.48*x,.7,1.5,8)*.18)
    bog = blend(bog,rgb((107,105,67)),reedbed*.8)
    bog += ((continental*4.4 + tuft*4.3 + blade*6.4 + grit*2.3)[...,None] *
            rgb((.92,1,.97)))
    # Ash district: large cinder islands, silvery ash deposition and iron oxide drifts.
    wash = NOISE(x+2*continental+.5*drift,z,.66,.18,9)
    soot = fade(-.27,.47,continental*.39+wash*.48+tuft*.16+clod*.12)
    burnt = blend(rgb((92,85,73)),rgb((52,50,48)),soot)
    iron = fade(.04,.62,drift*.57+patch*.24 - continental*.29)
    burnt = blend(burnt,rgb((114,79,57)),iron*.88)
    burnt += ((patch*3+clod*6.0+grit*4.9)[...,None] * rgb((1,.93,.87)))
    # High country: patches of turf between exposed beds of layered limestone.
    fold = x*.75+.40*z + 1.65*continental+.57*drift+.17*patch
    slope = np.cos(fold*2.1)
    bed = fade(-.12,.45,.42*continental+.29*drift+.31*patch+.13*tuft+.27*slope)
    highland = blend(rgb((81,81,62)),rgb((129,125,106)),bed)
    seam = (1-fade(.035,.19,abs(np.sin(fold*3.4+clod*.14)))) * bed
    cap = (1-fade(.01,.18,abs(np.sin(fold*3.4-.32+clod*.12)))) * bed
    highland += ((clod*5.8 + grit*4.1 + tuft*5.6 + cap*10 - seam*13)[...,None] *
                 rgb((1,.96,.86)))
    base = blend(blend(blend(meadow,bog,marsh),burnt,ash),highland,upland)

    dist = distance_to_roads(x,z,roads)
    wobble = .22*patch+.14*tuft+.06*blade
    shoulder = 1-fade(.90,1.88,dist+wobble*1.7+drift*.25)
    road = shoulder*(.87+.07*tuft)
    rut = 1-fade(.055,.34,abs(dist - .66-wobble*.24))
    center_growth = (1-fade(.06,.43,dist+.4*wobble)) * fade(-.20,.49,drift*.52+patch*.32+tuft*.21)
    road *= 1-center_growth*.6
    road_soil = blend(rgb((102,84,62)),rgb((77,73,56)),marsh)
    road_soil = blend(road_soil, rgb((124,85,61)),ash)
    road_soil = blend(road_soil, rgb((111,94,73)),upland)
    road_soil += ((clod*7.9+grit*4.0+patch*5.2 + tuft*4.3 - rut*(19+tuft*3.1))[
                 ...,None] * rgb((1,.93,.80)))
    base = blend(base, road_soil, road)

    water_dist = distance_to_water(x,z,waters)
    sharp = water_dist + drift*.048+patch*.06+tuft*.035+blade*.016
    bank = 1-fade(.96,1.36,sharp)
    water = 1-fade(.945,.998,sharp)
    mud = blend(rgb((60,62,47)),rgb((78,74,54)),fade(-.3,.3,clod+patch*.3))
    base = blend(base,mud,bank*.86)
    # Mostly quiet water with elongated reed shadows and bright strips of sky.
    ripple = NOISE(x+.3*z, z-.28*x,1.05,3.25,11)
    silver = fade(-.35,.46,.32*continental+.2*patch+.25*ripple+.12*blade+.1*(1-sharp))
    lake = blend(rgb((42,55,53)),rgb((91,104,97)),silver)
    lip = (1-fade(.008,.045,abs(sharp-.978)))*(.51+.27*ripple)
    sparkle = fade(.56,.83,blade*.75+ripple*.23)*water*silver
    lake += ((sparkle*18+ripple*2.2)[...,None] * rgb((.84,.98,1)))
    base = blend(base,lake,water)
    base += lip[...,None]*rgb((17,18,13))
    pixels = np.clip(base,0,255).astype("B")
    surface = Image.fromarray(pixels)

    # Small albedo brushwork; real tall grass, reeds and stones are separate 3D meshes.
    rng = np.random.default_rng(SEED + left*3011+top*127)
    pen = ImageDraw.Draw(surface)
    def ink(b, delta):
        return tuple(np.clip(b+delta,0,255).astype(int))
    for i,j,p,n in zip(rng.integers(0,TILE,8300),rng.integers(0,TILE,8300),
                       rng.random(8300),rng.integers(1,5,8300)):
        wet = water[j,i]
        if wet>.86:
            if p<.12 and silver[j,i]>.52:
                col = ink(pixels[j,i].astype("i"), (12,15,13))
                pen.line((i,j,i+n,j-1),fill=col)
            continue
        coverage = (.61+.2*tuft[j,i])*(1-.96*road[j,i])*(1-bank[j,i]*.75)
        coverage *= (1-.73*ash[j,i])*(1-.53*upland[j,i]*bed[j,i])
        if p > coverage:
            continue
        col = pixels[j,i].astype("i")
        bright = ink(col,(16+2*n,15+n,7))
        shade = ink(col,(-12,-13,-10))
        for off in range(n):
            a,b = int(i+off-1),int(j+((off*3)%4)-2)
            tip = a+3+int((n+off)%4)
            rise = 2+int((n-off+3)%3)
            pen.line((a,b,a+1,b-2,tip,b-rise), fill=shade)
            pen.line((a+1,b-1,tip,b-rise-1),fill=bright)
    for i,j,p,n in zip(rng.integers(0,TILE,1700),rng.integers(0,TILE,1700),
                       rng.random(1700),rng.integers(1,5,1700)):
        if water[j,i]>.52:
            continue
        col = pixels[j,i].astype("i")
        # Ash fragments and charcoal splinters; limestone shale shards; small road grit.
        if ash[j,i]>.45 and p<ash[j,i]*.51:
            shade = ink(col,(-21,-19,-16))
            pen.line((i-n,j-1,i+n+1,j+n//2),fill=shade,width=2 if n==4 else 1)
            pen.point((i+n,j+n//2),fill=ink(col,(11,9,6)))
        elif upland[j,i]>.33 and p<upland[j,i]*.47 or p<.055+.17*road[j,i]:
            w = int(n)
            pen.polygon([(i-w,j),(i-1,j-1-w//2),(i+w,j-1),(i+1,j+w//2)],
                         fill=ink(col,(13,12,8)))
            pen.line((i-w+1,j,i,j-1-w//2),fill=ink(col,(27,25,19)))
            pen.line((i+1,j+w//2,i+w,j),fill=ink(col,(-12,-11,-9)))
    near_old_water = (np.hypot(x+5,z-6)<4) | (np.hypot(x-7,z+10)<4.7)
    original *= 1 - bank*(~near_old_water)
    return surface, original, road


def main():
    data = json.loads((PROJECT/"src"/"frontier-data.json").read_text(encoding="utf-8-sig"))
    roads = data["roads"]
    waters = data["water"]
    old_span = 64 * PPM
    core = Image.open(ASSETS/"moor-ground.png").convert("RGB").resize(
        (old_span,old_span),Image.Resampling.LANCZOS)
    start=(SIZE-old_span)//2
    atlas=Image.new("RGB",(SIZE,SIZE))
    for top in range(0,SIZE,TILE):
        for left in range(0,SIZE,TILE):
            painted,mask,road = paint_tile(left,top,roads,waters)
            if mask.max()>0:
                old=np.asarray(core.crop((left-start,top-start,left+TILE-start,top+TILE-start)))
                # Maintain the original ground where the road network already exists.
                # Extend new track stubs across grass so all data-defined paths meet.
                old_f=old.astype('f')
                xx,zz=AXIS[None,left:left+TILE],AXIS[top:top+TILE,None]
                new_road = fade(.38,1.32,distance_to_roads(xx,zz,OLD_TRACKS))
                generated=np.asarray(painted).astype('f')
                old_f=blend(old_f,generated,road*new_road)
                completed=blend(generated,old_f,mask)
                painted=Image.fromarray(np.clip(completed,0,255).astype('B'))
            atlas.paste(painted,(left,top))
    # Use one palette for the entire world; no tile-level colour boundaries.
    palette=atlas.resize((800,800),Image.Resampling.NEAREST).quantize(
        colors=256,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE)
    indexed=atlas.quantize(palette=palette,dither=Image.Dither.NONE)
    out=ASSETS/"frontier-ground.png"
    indexed.save(out,optimize=True)
    print(f"{out.name}: {SIZE} x {SIZE}, {out.stat().st_size:,} bytes")


if __name__=="__main__":
    main()
