"""Paint the static 64-metre Bellwether Moor albedo. Requires Pillow and NumPy.

The image's upper left corner is world (-32, -32) in X/Z. Run from any directory.
The terrain is designed in world coordinates; trails below match the level layout.
"""

from pathlib import Path
import math
import random

import numpy as np
from PIL import Image, ImageDraw


PIXELS = 1536
METRES = 64
SEED = 798123
OUT = Path(__file__).resolve().parents[1] / "dist" / "assets" / "moor-ground.png"
rng = np.random.default_rng(SEED)
brush = random.Random(SEED)


def field(across, down=None):
    """Continuous signed field of varying spatial frequency."""
    if down is None:
        down = across
    cells = rng.uniform(-1, 1, (down, across)).astype("f")
    plane = Image.fromarray(cells).resize((PIXELS, PIXELS), Image.Resampling.BICUBIC)
    return np.asarray(plane)


def ease(a, b, value):
    t = np.clip((value - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, weight):
    t = weight[..., None]
    return a + (b - a) * t


def smooth_curve(argument, knots):
    # Hermite interpolation with slopes fitted to the adjoining path segments.
    k, v = np.array(knots).T
    slopes = np.gradient(v, k)
    j = np.clip(np.searchsorted(k, argument) - 1, 0, len(k) - 2)
    h = k[j + 1] - k[j]
    t = np.clip((argument - k[j]) / h, 0, 1)
    return ((2*t**3 - 3*t*t + 1)*v[j] + (t**3 - 2*t*t + t)*h*slopes[j]
            + (-2*t**3 + 3*t*t)*v[j+1] + (t**3 - t*t)*h*slopes[j+1])


def color(v):
    return np.asarray(v, dtype="f")


def tone(rgb, offset):
    return tuple(int(max(0, min(255, v + o))) for v, o in zip(rgb, offset))


def main():
    axis = ((np.arange(PIXELS, dtype="f") + .5) / PIXELS - .5) * METRES
    x, z = axis[None, :], axis[:, None]
    heath, meadow, grassbank = field(15), field(37, 58), field(120, 171)
    fleck, earth_grain = field(437, 583), field(977, 822)
    warmth = field(14, 20) * .65 + field(63, 75) * .35
    earth = ease(-.12, .46, heath * .45 + meadow * .24 + grassbank * .2 + fleck * .1)
    moss = ease(.03, .55, -heath * .4 - meadow * .17 + warmth * .23)

    # Organic warm and cool islands keep the grass legible at the game camera distance.
    base = mix(color((68, 73, 45)), color((99, 91, 57)), earth)
    base = mix(base, color((77, 86, 53)), moss * .77)
    pale_grass = ease(.21, .66, warmth * .5 + grassbank * .25 + field(33, 45) * .31)
    base = mix(base, color((129, 118, 74)), pale_grass * .65)
    g = np.floor((grassbank * 4.8 + fleck * 6.7 + earth_grain * 4.1 + meadow * 3.6) / 2) * 2
    base += g[..., None] * color((1, 1, .8))

    # Distances to the two centerlines are in metres.
    main_x = smooth_curve(z, [(-33,-2.5),(-24,1.5),(-19,.2),(-13,1),(-8,2.7),(-4,2),
                              (1,.3),(3,0),(9,0),(15,-2.5),(23,-1.7),(33,2.0)])
    main_dx = np.abs(x - main_x) / np.sqrt(1 + np.gradient(main_x[:, 0], axis)[:, None]**2)
    fork_z = smooth_curve(x, [(-34,-11),(-28,-14),(-22,-12.4),(-17,-9.7),(-11,-5),
                              (-6,-2.8),(-2,1),(0,3),(1,4)])
    fork_dz = np.abs(z - fork_z) / np.sqrt(1 + np.gradient(fork_z[0], axis)[None,:]**2)
    fork_dz = np.where(x > .3, np.sqrt((x - .3)**2 + (z - 3.2)**2), fork_dz)
    wobble = meadow * .26 + grassbank * .12 + fleck * .05
    main_edge = 1 - ease(.9, 1.91, main_dx + wobble * 1.8 + field(24,39)*.19)
    fork_edge = 1 - ease(.72, 1.48, fork_dz + wobble * 2)
    road = np.maximum(main_edge, fork_edge * .91)
    track_main = 1 - ease(.06,.36, np.abs(main_dx - .71 - wobble * .26))
    track_fork = 1 - ease(.06,.28, np.abs(fork_dz - .61 - wobble * .29))
    tread = np.maximum(track_main * main_edge, track_fork * fork_edge)
    median = ease(.29, .02, main_dx + wobble) * ease(-.35,.50, meadow*.58 + field(26,61)*.4)
    center_grass = np.maximum(median, ease(.23, .025, fork_dz + .6*wobble))
    road *= 1 - center_grass * (.63 + .12*grassbank)
    cobble = ease(-.3,.35, field(188,229) * .48 + fleck * .4 + earth_grain * .21)
    dirt = mix(color((88, 72, 53)), color((122, 102, 74)), cobble)
    dirt += ((meadow * 5 + grassbank * 5 + earth_grain * 3)[...,None]
             * color((1,.95,.74)))
    dirt = mix(dirt, color((65, 57, 48)), tread * (.68 + .09*grassbank))
    ridge = (1-ease(.04,.105,np.minimum(abs(main_dx-.94-wobble*.25), abs(fork_dz-.80-wobble*.27)))) * road
    dirt += ((ridge * (5 + np.maximum(fleck,0)*15))[...,None] * color((1,.88,.64)))
    base = mix(base, dirt, road)

    # Dark mud around two low, shallow pools. Break the contours into several lobes.
    pool_distance = np.ones((PIXELS, PIXELS), dtype='f') * 99
    for cx,cz,rx,rz,angle in [(-5.3,6.1,1.96,.99,-.49),(-4.3,6.2,.88,.73,-.2),
                              (7.38,-10.2,2.65,1.01,.32),(6.15,-10.98,.95,.67,-.45),
                              (-12.7,-18.6,1.66,.69,.52),(14,16,2.6,1.68,-.32)]:
        ax,az = x-cx,z-cz
        u = (ax*math.cos(angle)+az*math.sin(angle))/rx
        v = (-ax*math.sin(angle)+az*math.cos(angle))/rz
        pool_distance = np.minimum(pool_distance, np.sqrt(u*u+v*v))
    pool_distance += meadow * .14 + grassbank * .13 + fleck * .035
    muddy = 1-ease(.94,1.48, pool_distance)
    base = mix(base, mix(color((66,65,50)),color((84,77,58)),cobble),muddy*.85)
    pond = 1 - ease(.92,1.01,pool_distance)
    waterlight = ease(-.5,.63,(field(69,127)*.34 + field(54,198)*.36 + field(252,690)*.22
                                - pool_distance*.22 + .08))
    water = mix(color((52,60,56)),color((94,102,94)),waterlight)
    water_edge = (1 - ease(.016,.068,abs(pool_distance-.96))) * (.6+.3*fleck)
    base = mix(base,water,pond)
    base += water_edge[...,None] * color((14,15,10))

    pixels = np.clip(base,0,255).astype(np.uint8)
    image = Image.fromarray(pixels)
    draw = ImageDraw.Draw(image)

    # Clusters of fine directed blades. Every cluster has its own tilt and colour.
    for _ in range(123000):
        i,j = brush.randrange(3,PIXELS-9), brush.randrange(9,PIXELS-4)
        abundance = .5 + .22 * grassbank[j,i] + .22 * meadow[j,i]
        if brush.random() > abundance*(1-road[j,i]*.96)*(1-pond[j,i])*(1-muddy[j,i]*.76):
            continue
        rgb = tuple(map(int,pixels[j,i]))
        ridge_color = (18,18,8) if warmth[j,i] < .25 else (25,21,9)
        shadow = tone(rgb,(-15,-15,-10))
        highlight = tone(rgb,ridge_color)
        mid = tone(rgb,(6,7,2))
        run,rise = brush.randint(2,7),brush.randint(2,6)
        for blade in range(brush.randint(2,5)):
            u,v = i+brush.randint(-3,3),j+brush.randint(-2,2)
            dx,dy = run+brush.randint(-2,2),rise+brush.randint(-1,1)
            draw.line([(u,v),(u+dx//2,v-dy//2+1),(u+dx,v-dy)],fill=shadow)
            draw.line([(u+1,v-1),(u+dx,v-dy-1)],fill=highlight if blade%3 == 0 else mid)

    # Larger organic clusters with subdued shadows, miniature light-facing stone facets.
    for _ in range(1300):
        i,j = brush.randrange(8,PIXELS-8),brush.randrange(8,PIXELS-8)
        if pond[j,i]>.6 or brush.random() > .34 + road[j,i]*.5:
            continue
        for _ in range(brush.randint(2,9)):
            u,v = i + round(brush.gauss(0,5)), j + round(brush.gauss(0,4))
            if not (5<u<PIXELS-5 and 5<v<PIXELS-5):
                continue
            rgb = tuple(map(int,pixels[v,u]))
            width = brush.randint(1,4)
            if brush.random()>.91:
                width += 3
            h = max(1,round(width*.66))
            body = tone(rgb,(11,10,8))
            draw.polygon([(u-width,v),(u-width+1,v-h),(u+1,v-h-1),
                          (u+width,v),(u+width-1,v+h),(u-1,v+h)], fill=body)
            draw.line([(u-width+1,v-1),(u-1,v-h),(u+1,v-h)],fill=tone(body,(19,18,13)))
            draw.line([(u-1,v+h),(u+width-1,v+h-1)],fill=tone(rgb,(-17,-16,-12)))

    # Sparse washes of fallen blades, small yellowing leaves and dry flower heads.
    for _ in range(730):
        i,j = brush.randrange(18,PIXELS-18),brush.randrange(18,PIXELS-18)
        if (road[j,i]>.6 or pond[j,i]>.1 or warmth[j,i]<-.27):
            continue
        for _ in range(brush.randint(5,26)):
            u,v = i+round(brush.gauss(0,7)),j+round(brush.gauss(0,5))
            if not (3<u<PIXELS-5 and 3<v<PIXELS-4):
                continue
            rgb=tuple(map(int,pixels[v,u]))
            dry = tone(rgb,(brush.randint(18,38),brush.randint(11,23),0))
            draw.line([(u,v),(u+1,v-1),(u+3,v-2)],fill=dry)
            if brush.random()<.32:
                draw.point((u,v+1), fill=tone(rgb,(-9,-9,-6)))

    # Sky catches in only a few of the wet ruts; irregular and discontinuous.
    for _ in range(120000):
        i,j=brush.randrange(3,PIXELS-5),brush.randrange(3,PIXELS-5)
        if pond[j,i] > .93 and waterlight[j,i] > .50 and brush.random()<.75:
            rgb = tuple(map(int,pixels[j,i]))
            draw.line([(i,j),(i+brush.choice([1,1,2,3,4]),j-1)],fill=tone(rgb,(19,21,19)))
        elif tread[j,i]>.89 and heath[j,i]<-.24 and brush.random()<.22:
            rgb=tuple(map(int,pixels[j,i]))
            draw.line([(i,j),(i+1,j-2)], fill=tone(rgb,(15,17,16)))
    OUT.parent.mkdir(parents=True,exist_ok=True)
    image.save(OUT,compress_level=8)
    print(f"{OUT}  {image.width}×{image.height}")


if __name__ == "__main__":
    main()
