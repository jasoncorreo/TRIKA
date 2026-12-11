"""Genera img/element.png: la animación de cada elemento (cuadros apilados en una columna).
Orden de los elementos: TIERRA, FUEGO, BOSQUE, HIELO, VENENO, RAYO, AGUA, VIENTO.
Requiere: pip install pillow numpy
Uso:  python tools/arte/elements.py
"""
import math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

F = 96            # tamaño de cada cuadro (px)
S = 4             # supermuestreo
C = F * S
N = 12            # cuadros por elemento (la animación es un bucle perfecto)
TAU = 2 * math.pi


# ---------------------------------------------------------------- utilidades
def P(x, y): return (x * C, y * C)
def new(): return Image.new('RGBA', (C, C), (0, 0, 0, 0))
def blur(img, r): return img.filter(ImageFilter.GaussianBlur(r * C))
def lerp(a, b, t): return a + (b - a) * t
def mixc(c1, c2, t): return tuple(int(lerp(c1[i], c2[i], t)) for i in range(len(c1)))
def clamp(v, a=0.0, b=1.0): return max(a, min(b, v))

def glow(img, cx, cy, rx, ry, color, alpha, bl):
    layer = new(); d = ImageDraw.Draw(layer)
    d.ellipse([(cx - rx) * C, (cy - ry) * C, (cx + rx) * C, (cy + ry) * C], fill=tuple(color[:3]) + (int(clamp(alpha, 0, 255)),))
    img.alpha_composite(blur(layer, bl))

def mask_poly(pts):
    m = Image.new('L', (C, C), 0)
    ImageDraw.Draw(m).polygon([P(*p) for p in pts], fill=255)
    return m

def mask_ellipse(cx, cy, rx, ry):
    m = Image.new('L', (C, C), 0)
    ImageDraw.Draw(m).ellipse([(cx - rx) * C, (cy - ry) * C, (cx + rx) * C, (cy + ry) * C], fill=255)
    return m

def vgrad(stops, y0, y1):
    """degradado vertical RGBA (stops: lista de (pos 0..1, (r,g,b[,a])) entre y0 e y1, en fracción del cuadro)"""
    ys = (np.arange(C) + 0.5) / C
    t = np.clip((ys - y0) / max(y1 - y0, 1e-6), 0, 1)
    pos = [s[0] for s in stops]
    cols = [tuple(s[1]) + ((255,) if len(s[1]) == 3 else ()) for s in stops]
    ch = [np.interp(t, pos, [c[i] for c in cols]) for i in range(4)]
    arr = np.stack(ch, axis=1)[:, None, :].repeat(C, axis=1)
    return Image.fromarray(arr.astype(np.uint8), 'RGBA')

def rgrad(cx, cy, r, stops):
    """degradado radial RGBA (centro cx,cy; radio r; stops: (pos 0..1, color))"""
    ys, xs = np.mgrid[0:C, 0:C]
    d = np.sqrt((xs + 0.5 - cx * C) ** 2 + (ys + 0.5 - cy * C) ** 2) / (r * C)
    pos = [s[0] for s in stops]
    cols = [tuple(s[1]) + ((255,) if len(s[1]) == 3 else ()) for s in stops]
    ch = [np.interp(np.clip(d, 0, 1), pos, [c[i] for c in cols]) for i in range(4)]
    return Image.fromarray(np.stack(ch, axis=2).astype(np.uint8), 'RGBA')

def paint(img, mask, fill, alpha=1.0):
    if alpha < 1.0:
        mask = mask.point(lambda v: int(v * alpha))
    layer = new(); layer.paste(fill, (0, 0), mask); img.alpha_composite(layer)

def solid(color): return Image.new('RGBA', (C, C), tuple(color[:3]) + ((color[3] if len(color) > 3 else 255),))

def grow(mask, px):
    k = int(2 * px * S) + 1
    return mask.filter(ImageFilter.MaxFilter(k if k % 2 == 1 else k + 1))

def shrink(mask, px):
    k = int(2 * px * S) + 1
    return mask.filter(ImageFilter.MinFilter(k if k % 2 == 1 else k + 1))

def shape(img, mask, fill, outline=None, ow=1.0):
    if outline is not None:
        paint(img, grow(mask, ow), solid(outline))
    paint(img, mask, fill)

def sparkle(img, cx, cy, r, alpha, color=(255, 255, 255)):
    if alpha <= 1: return
    layer = new(); d = ImageDraw.Draw(layer)
    pts = []
    for i in range(8):
        a = math.pi / 4 * i
        rr = r if i % 2 == 0 else r * 0.2
        pts.append((cx * C + rr * C * math.cos(a), cy * C + rr * C * math.sin(a)))
    d.polygon(pts, fill=tuple(color) + (int(clamp(alpha, 0, 255)),))
    img.alpha_composite(blur(layer, 0.002))

def finish(img):
    return img.resize((F, F), Image.LANCZOS)

def rot(p, a, c=(0.5, 0.5)):
    x, y = p[0] - c[0], p[1] - c[1]
    ca, sa = math.cos(a), math.sin(a)
    return (c[0] + x * ca - y * sa, c[1] + x * sa + y * ca)


# ---------------------------------------------------------------- TIERRA: una roca
def icosa():
    t = (1 + 5 ** 0.5) / 2
    v = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t),
         (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2),
         (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5),
         (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    out = []
    for x, y, z in v:
        l = math.sqrt(x * x + y * y + z * z); out.append((x / l, y / l, z / l))
    return out, f

def subdivide(verts, faces):
    verts = list(verts); cache = {}
    def mid(a, b):
        key = (min(a, b), max(a, b))
        if key not in cache:
            x = [(verts[a][i] + verts[b][i]) / 2 for i in range(3)]
            l = math.sqrt(sum(c * c for c in x)); verts.append(tuple(c / l for c in x)); cache[key] = len(verts) - 1
        return cache[key]
    out = []
    for a, b, c in faces:
        ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
        out += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
    return verts, out

ICO_V, ICO_F = subdivide(*icosa())     # 80 caras: una roca más natural
def ry(p, a): x, y, z = p; c, s = math.cos(a), math.sin(a); return (c * x + s * z, y, -s * x + c * z)
def rx_(p, a): x, y, z = p; c, s = math.cos(a), math.sin(a); return (x, c * y - s * z, s * y + c * z)
def sub3(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def cross3(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def dot3(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def norm3(a):
    l = math.sqrt(dot3(a, a)) or 1; return (a[0] / l, a[1] / l, a[2] / l)

def rock(img, cx, cy, size, angle, tilt, seed, light=(-0.5, 0.65, 0.6)):
    rnd = random.Random(seed)
    verts = []
    for (x, y, z) in ICO_V:
        k = 1.0 + 0.20 * rnd.uniform(-1, 1) + 0.10 * math.sin(3.1 * x + 2.3 * z) + 0.08 * math.sin(4.7 * y - 1.3 * x)
        verts.append((x * k * 1.08, y * k * 0.84, z * k))
    base = [mixc((104, 80, 56), (196, 168, 126), rnd.random() ** 1.3) for _ in ICO_F]
    L = norm3(light)
    tv = [rx_(ry(v, angle), tilt) for v in verts]
    faces = []
    for fi, f in enumerate(ICO_F):
        pts = [tv[i] for i in f]
        n = norm3(cross3(sub3(pts[1], pts[0]), sub3(pts[2], pts[0])))
        cen = tuple(sum(p[j] for p in pts) / 3 for j in range(3))
        if dot3(n, cen) < 0: n = (-n[0], -n[1], -n[2])
        faces.append((cen[2], fi, pts, n))
    faces.sort(key=lambda t: t[0])
    layer = new(); d = ImageDraw.Draw(layer)
    for depth, fi, pts, n in faces:
        diff = max(0.0, dot3(n, L))
        col = tuple(int(clamp(base[fi][i] * (0.38 + 0.92 * diff), 0, 255)) for i in range(3))
        sp = [(cx * C + p[0] * size * C, cy * C - p[1] * size * C) for p in pts]
        d.polygon(sp, fill=col + (255,))
        d.line(sp + [sp[0]], fill=(70, 52, 36, 255), width=max(1, int(S * 0.5)))
        if False and n[2] > 0.2 and diff > 0.55:   # (sin brillo interno: la roca es mate)
            mid = (sum(p[0] for p in sp) / 3, sum(p[1] for p in sp) / 3)
            inner = [(mid[0] + (p[0] - mid[0]) * 0.5, mid[1] + (p[1] - mid[1]) * 0.5) for p in sp]
            d.polygon(inner, fill=mixc(col, (255, 245, 220), 0.25) + (255,))
    m = layer.split()[3]
    paint(img, grow(m, 1.0), solid((38, 26, 18)))
    img.alpha_composite(layer)

def frame_tierra(k):
    t = TAU * k / N
    img = new()
    # polvo cálido detrás
    glow(img, 0.5, 0.55, 0.30, 0.22, (190, 140, 70), 70 + 20 * math.sin(t), 0.06)
    bob = 0.014 * math.sin(t)
    # guijarros que orbitan: los de atrás antes que la roca, los de delante después
    pebbles = []
    for j in range(3):
        psi = t + j * TAU / 3
        x = 0.5 + 0.375 * math.cos(psi)
        y = 0.52 + 0.11 * math.sin(psi) + bob * 0.5
        pebbles.append((math.sin(psi), x, y, 11 + j))
    for depth, x, y, seed in sorted(pebbles):
        if depth <= 0: rock(img, x, y, 0.055 + 0.01 * depth, t * 2 + seed, 0.35, seed)
    rock(img, 0.5, 0.5 + bob, 0.315, t, math.radians(22), 7)
    for depth, x, y, seed in sorted(pebbles):
        if depth > 0: rock(img, x, y, 0.055 + 0.01 * depth, t * 2 + seed, 0.35, seed)
    return finish(img)


# ---------------------------------------------------------------- FUEGO: una llama
def flame_poly(cx, base_y, height, width, t, phase, sway, n=44):
    left, right = [], []
    hk = 1 + 0.07 * math.sin(t + phase * 1.3)
    for i in range(n + 1):
        y = i / n
        c = sway * (y ** 1.5) * math.sin(t + phase + 2.4 * y)
        hw = width * ((1 - y) ** 0.78) * (1 + 0.11 * math.sin(2 * t + phase + 5 * y))
        if y < 0.2:
            hw *= math.sqrt(max(0.0, 1 - (1 - y / 0.2) ** 2))
        yy = base_y - y * height * hk
        left.append((cx + c - hw, yy)); right.append((cx + c + hw, yy))
    return left + right[::-1]

def frame_fuego(k):
    t = TAU * k / N
    img = new()
    pulse = 0.5 + 0.5 * math.sin(t)
    glow(img, 0.5, 0.62, 0.34, 0.30, (255, 110, 20), 95 + 40 * pulse, 0.08)
    glow(img, 0.5, 0.70, 0.18, 0.15, (255, 210, 80), 90 + 30 * pulse, 0.05)
    base_y = 0.90
    # lenguas laterales
    for sgn, ph in ((-1, 1.6), (1, 3.9)):
        pts = flame_poly(0.5 + sgn * 0.15, base_y - 0.02, 0.36 + 0.03 * math.sin(t + ph), 0.075, t, ph, 0.05 * sgn)
        m = mask_poly(pts)
        shape(img, m, vgrad([(0, (255, 215, 60)), (0.5, (255, 130, 20)), (1, (225, 55, 10))], base_y - 0.38, base_y), (120, 25, 0), 0.6)
    layers = [
        (0.185, 0.66, (120, 25, 0), [(0, (255, 120, 20)), (0.55, (255, 80, 15)), (1, (205, 35, 8))]),
        (0.135, 0.52, None, [(0, (255, 225, 90)), (0.5, (255, 165, 30)), (1, (255, 105, 20))]),
        (0.085, 0.37, None, [(0, (255, 250, 190)), (0.5, (255, 230, 90)), (1, (255, 180, 40))]),
        (0.045, 0.22, None, [(0, (255, 255, 250)), (1, (255, 245, 170))]),
    ]
    for i, (w, h, outline, stops) in enumerate(layers):
        pts = flame_poly(0.5, base_y, h, w, t, 0.0 + 0.35 * i, 0.055 * (1 - 0.12 * i))
        m = mask_poly(pts)
        shape(img, m, vgrad(list(reversed([(1 - s[0], s[1]) for s in stops])), base_y - h, base_y), outline, 0.6)
    # chispas que suben
    for j in range(5):
        ph = (k / N + j / 5.0) % 1.0
        x = 0.5 + 0.13 * math.sin(TAU * (ph * 1.5 + j / 5.0)) * (0.4 + ph)
        y = 0.62 - ph * 0.5
        a = 255 * (1 - ph) ** 0.8
        r = 0.022 * (1 - 0.6 * ph) + 0.006
        layer = new(); ImageDraw.Draw(layer).ellipse([(x - r) * C, (y - r) * C, (x + r) * C, (y + r) * C], fill=(255, 215, 90, int(a)))
        img.alpha_composite(blur(layer, 0.003))
    return finish(img)


# ---------------------------------------------------------------- BOSQUE: una hoja
def frame_bosque(k):
    t = TAU * k / N
    img = new()
    pulse = 0.5 + 0.5 * math.sin(t)
    # aura dorada y rayos de luz que giran (simetría de 8: 45° por ciclo)
    glow(img, 0.5, 0.5, 0.40, 0.40, (255, 238, 140), 80 + 55 * pulse, 0.09)
    rays = new(); d = ImageDraw.Draw(rays)
    for r_i in range(8):
        a = r_i * TAU / 8 + (k / N) * TAU / 8
        w = 0.05
        pts = [P(0.5, 0.5),
               P(0.5 + 0.46 * math.cos(a - w), 0.5 + 0.46 * math.sin(a - w)),
               P(0.5 + 0.46 * math.cos(a + w), 0.5 + 0.46 * math.sin(a + w))]
        d.polygon(pts, fill=(255, 245, 170, 55))
    img.alpha_composite(blur(rays, 0.004))
    # hoja
    length, width = 0.58, 0.215
    bend = 0.55 * math.sin(t + 0.6)
    n = 40
    left, right, mid = [], [], []
    for i in range(n + 1):
        s = i / n
        mx = bend * (s ** 2) * length * 0.5
        my = -s * length
        hw = width * (math.sin(math.pi * s ** 0.85)) ** 0.9 * (1 - 0.22 * s)
        left.append((mx - hw, my)); right.append((mx + hw, my)); mid.append((mx, my))
    sway = math.radians(17) * math.sin(t)
    off = (0.5 - 0.02 * math.sin(t), 0.80 + 0.012 * math.sin(2 * t))
    def tr(p): return rot((p[0] + off[0], p[1] + off[1]), sway, c=(0.5, 0.5))
    outline_pts = [tr(p) for p in left + right[::-1]]
    m = mask_poly(outline_pts)
    shape(img, m, vgrad([(0, (190, 255, 120)), (0.5, (70, 205, 70)), (1, (22, 135, 55))], 0.22, 0.82), (8, 78, 36), 1.1)
    # brillo de la mitad izquierda
    half = mask_poly([tr(p) for p in left + mid[::-1]])
    paint(img, ImageChops_multiply(half, shrink(m, 1.2)), solid((235, 255, 190)), 0.28)
    # nervaduras
    vl = new(); d = ImageDraw.Draw(vl)
    pts = [P(*tr(p)) for p in mid]
    d.line(pts, fill=(225, 255, 175, 230), width=int(0.014 * C), joint='curve')
    for s_i in (0.2, 0.34, 0.48, 0.62, 0.76):
        i = int(s_i * n); j = min(n, i + 5)
        for side in (left, right):
            a = tr(mid[i]); b = tr(side[j])
            d.line([P(*a), P(*b)], fill=(225, 255, 175, 170), width=int(0.008 * C))
    # rabito
    stem = [tr((0.0, 0.0)), tr((-0.01, 0.07)), tr((-0.03, 0.11))]
    d.line([P(*p) for p in stem], fill=(20, 110, 45, 255), width=int(0.018 * C))
    img.alpha_composite(vl)
    # destellos de luz sagrada
    for j, (x, y) in enumerate(((0.26, 0.28), (0.76, 0.34), (0.68, 0.74), (0.30, 0.66))):
        a = (math.sin(t + j * 1.6) * 0.5 + 0.5) ** 2
        sparkle(img, x, y, 0.045 + 0.03 * a, 255 * a, (255, 250, 200))
    return finish(img)

def ImageChops_multiply(a, b):
    from PIL import ImageChops
    return ImageChops.multiply(a, b)


# ---------------------------------------------------------------- HIELO: un copo de nieve
def snowflake_mask(angle, R, wmain):
    m = Image.new('L', (C, C), 0); d = ImageDraw.Draw(m)
    cx, cy = 0.5 * C, 0.5 * C
    def line(p, q, w):
        d.line([p, q], fill=255, width=max(1, int(w * C)))
        r = w * C / 2
        for (x, y) in (p, q): d.ellipse([x - r, y - r, x + r, y + r], fill=255)
    for arm in range(6):
        a = angle + arm * TAU / 6
        ux, uy = math.cos(a), math.sin(a)
        tip = (cx + ux * R * C, cy + uy * R * C)
        line((cx, cy), tip, wmain)
        for pos, ln in ((0.34, 0.30), (0.56, 0.26), (0.77, 0.18)):
            bx, by = cx + ux * R * pos * C, cy + uy * R * pos * C
            for side in (-1, 1):
                ba = a + side * math.radians(55)
                bl = R * ln * C
                be = (bx + math.cos(ba) * bl, by + math.sin(ba) * bl)
                line((bx, by), be, wmain * 0.72)
                # rama secundaria
                mx, my = (bx + be[0]) / 2, (by + be[1]) / 2
                sa = ba + side * math.radians(40)
                sb = (mx + math.cos(sa) * bl * 0.38, my + math.sin(sa) * bl * 0.38)
                line((mx, my), sb, wmain * 0.45)
        # punta en rombo
        for da in (-1, 1):
            pa = a + da * math.radians(90)
            d.polygon([tip, (cx + ux * R * 0.9 * C + math.cos(pa) * 0.028 * C, cy + uy * R * 0.9 * C + math.sin(pa) * 0.028 * C),
                       (cx + ux * R * 1.07 * C, cy + uy * R * 1.07 * C)], fill=255)
    hexr = R * 0.2 * C
    d.polygon([(cx + hexr * math.cos(angle + i * TAU / 6), cy + hexr * math.sin(angle + i * TAU / 6)) for i in range(6)], fill=255)
    return m

def frame_hielo(k):
    t = TAU * k / N
    img = new()
    pulse = 0.5 + 0.5 * math.sin(2 * t)
    glow(img, 0.5, 0.5, 0.40, 0.40, (140, 215, 255), 75 + 50 * pulse, 0.08)
    angle = math.radians(120) * k / N        # 120° por ciclo: la figura tiene simetría de 60°, el bucle es perfecto
    R = 0.385 * (1 + 0.025 * math.sin(2 * t))
    m = snowflake_mask(angle, R, 0.034)
    paint(img, grow(m, 1.0), solid((18, 48, 120)))
    paint(img, m, rgrad(0.5, 0.5, 0.42, [(0, (255, 255, 255)), (0.55, (205, 240, 255)), (1, (120, 190, 235))]))
    inner = shrink(m, 0.9)
    paint(img, inner, rgrad(0.46, 0.44, 0.40, [(0, (255, 255, 255)), (1, (225, 248, 255))]), 0.55)
    # destellos giratorios en las puntas
    for arm in range(6):
        a = angle + arm * TAU / 6
        tw = (math.sin(t + arm * 1.05) * 0.5 + 0.5) ** 3
        sparkle(img, 0.5 + math.cos(a) * R * 1.02, 0.5 + math.sin(a) * R * 1.02, 0.04 + 0.04 * tw, 235 * tw)
    sparkle(img, 0.5, 0.5, 0.05 + 0.03 * pulse, 190 * (0.5 + 0.5 * pulse))
    return finish(img)


# ---------------------------------------------------------------- VENENO: burbujas de veneno
BUBBLES = [(0.35, 0.00, 0.125), (0.65, 0.17, 0.105), (0.50, 0.33, 0.135), (0.25, 0.50, 0.085),
           (0.75, 0.67, 0.095), (0.44, 0.83, 0.075)]

def blur_mask(m, r): return m.filter(ImageFilter.GaussianBlur(r * C))

def bubble(img, x, y, r, alpha=1.0):
    m = mask_ellipse(x, y, r, r)
    paint(img, grow(m, 0.8), solid((70, 30, 120)), alpha)
    fill = rgrad(x - r * 0.25, y - r * 0.3, r * 1.35, [(0, (150, 90, 235, 215)), (0.7, (95, 40, 190, 235)), (1, (55, 20, 130, 250))])
    paint(img, m, fill, alpha)
    g = mask_ellipse(x + r * 0.35, y + r * 0.45, r * 0.42, r * 0.22)       # reflejo verde tóxico
    paint(img, ImageChops_multiply(g, m), solid((140, 255, 140)), 0.45 * alpha)
    h = mask_ellipse(x - r * 0.38, y - r * 0.42, r * 0.34, r * 0.2)         # brillo
    paint(img, blur_mask(h, 0.004), solid((255, 255, 255)), 0.85 * alpha)
    h2 = mask_ellipse(x + r * 0.22, y - r * 0.55, r * 0.09, r * 0.09)
    paint(img, h2, solid((255, 255, 255)), 0.7 * alpha)

def frame_veneno(k):
    t = TAU * k / N
    img = new()
    pulse = 0.5 + 0.5 * math.sin(t)
    glow(img, 0.5, 0.52, 0.34, 0.36, (130, 60, 220), 40 + 25 * pulse, 0.09)
    # charco tóxico del que salen las burbujas
    pool = mask_ellipse(0.5, 0.885, 0.31, 0.075)
    paint(img, grow(pool, 1.0), solid((40, 14, 84)))
    paint(img, pool, vgrad([(0, (120, 70, 205)), (1, (58, 24, 120))], 0.81, 0.96))
    shine = mask_ellipse(0.5, 0.865, 0.24, 0.032)
    paint(img, ImageChops_multiply(blur_mask(shine, 0.006), pool), solid((150, 255, 150)), 0.35 + 0.2 * pulse)
    for off in (0.0, 0.5):                       # ondas del charco
        ph = ((k / N) + off) % 1.0
        r = 0.05 + 0.22 * ph
        ring = new(); d = ImageDraw.Draw(ring)
        d.ellipse([(0.5 - r) * C, (0.885 - r * 0.24) * C, (0.5 + r) * C, (0.885 + r * 0.24) * C], outline=(190, 150, 255, int(150 * (1 - ph))), width=max(1, int(0.01 * C)))
        img.alpha_composite(ring)
    items = []
    for j, (x0, off, r0) in enumerate(BUBBLES):
        ph = ((k / N) + off) % 1.0
        y = 0.84 - ph * 0.62
        x = x0 + 0.035 * math.sin(TAU * (ph * 2 + j / 6.0))
        items.append((y, j, ph, x, r0))
    for y, j, ph, x, r0 in sorted(items, reverse=True):
        if ph < 0.86:
            grow_k = clamp(ph * 3.0)
            r = r0 * (0.35 + 0.65 * grow_k) * (1 + 0.04 * math.sin(t * 2 + j))
            a = 1.0 if ph < 0.7 else clamp(1 - (ph - 0.7) / 0.16) * 0.5 + 0.5
            bubble(img, x, y, r, a)
        else:   # explota: anillo que se expande y gotitas
            q = (ph - 0.86) / 0.14
            r = r0 * (1 + 0.6 * q)
            ring = new(); d = ImageDraw.Draw(ring)
            d.ellipse([(x - r) * C, (y - r) * C, (x + r) * C, (y + r) * C], outline=(190, 140, 255, int(230 * (1 - q))), width=max(1, int(0.014 * C * (1.4 - q))))
            img.alpha_composite(blur(ring, 0.0015))
            for dr in range(6):
                a2 = TAU * dr / 6 + j
                px, py = x + math.cos(a2) * r * (1.0 + 0.9 * q), y + math.sin(a2) * r * (1.0 + 0.9 * q) + 0.03 * q * q
                rr = r0 * 0.14 * (1 - 0.6 * q)
                dl = new(); ImageDraw.Draw(dl).ellipse([(px - rr) * C, (py - rr) * C, (px + rr) * C, (py + rr) * C], fill=(170, 110, 240, int(230 * (1 - q))))
                img.alpha_composite(dl)
    return finish(img)


# ---------------------------------------------------------------- RAYO: un rayo
_BOLT = [(0.60, 0.03), (0.27, 0.55), (0.47, 0.55), (0.37, 0.97), (0.75, 0.39), (0.55, 0.39), (0.69, 0.03)]
BOLT = [(0.5 + (x - 0.51) * 0.90, 0.5 + (y - 0.50) * 0.86) for x, y in _BOLT]   # con margen para el resplandor y la vibración
BOLT_FLASH = [1.0, 0.85, 1.0, 0.6, 0.38, 0.55, 0.85, 0.5, 0.36, 0.7, 1.0, 0.8]

def frame_rayo(k):
    rnd = random.Random(100 + k)
    inten = BOLT_FLASH[k % N]
    img = new()
    glow(img, 0.5, 0.5, 0.32, 0.36, (110, 175, 255), 55 + 135 * inten, 0.07)
    glow(img, 0.5, 0.5, 0.2, 0.3, (225, 238, 255), 25 + 125 * inten, 0.05)
    jit = 0.016
    pts = [(x + rnd.uniform(-jit, jit), y + rnd.uniform(-jit * 0.6, jit * 0.6)) for x, y in BOLT]
    arcs = new(); d = ImageDraw.Draw(arcs)        # ramificaciones eléctricas
    for _ in range(4):
        vx, vy = pts[rnd.randrange(len(pts))]
        a = rnd.uniform(0, TAU); cur = (vx, vy); seg = []
        for i in range(4):
            a += rnd.uniform(-0.9, 0.9)
            cur = (clamp(cur[0] + math.cos(a) * 0.045, 0.08, 0.92), clamp(cur[1] + math.sin(a) * 0.045, 0.08, 0.92))
            seg.append(P(*cur))
        d.line([P(vx, vy)] + seg, fill=(235, 245, 255, int(80 + 175 * inten)), width=max(1, int(0.012 * C)), joint='curve')
    img.alpha_composite(blur(arcs, 0.0015))
    m = mask_poly(pts)
    paint(img, grow(m, 1.3), solid((140, 95, 0)))
    top = mixc((255, 190, 20), (255, 255, 130), inten); mid = mixc((255, 160, 0), (255, 228, 40), inten); bot = mixc((245, 130, 0), (255, 195, 0), inten)
    paint(img, m, vgrad([(0, top), (0.5, mid), (1, bot)], 0.03, 0.97))
    cx = sum(p[0] for p in pts) / len(pts); cy = sum(p[1] for p in pts) / len(pts)
    core = mask_poly([(cx + (x - cx) * 0.52, cy + (y - cy) * 0.52) for x, y in pts])
    paint(img, core, solid(mixc((255, 215, 120), (255, 255, 245), inten)))
    for _ in range(7):                            # chispas
        x = rnd.uniform(0.16, 0.84); y = rnd.uniform(0.14, 0.84)
        a = inten * rnd.uniform(0.3, 1.0)
        sparkle(img, x, y, 0.018 + 0.028 * a, 230 * a, (255, 250, 190))
    return finish(img)


# ---------------------------------------------------------------- AGUA: una gota
def drop_pts(cx, cy, rx, ry, sx, sy, n=64, tilt=0.0):
    pts = []
    for i in range(n):
        t = TAU * i / n
        x = math.sin(t) * (math.sin(t / 2) ** 1.25)
        y = math.cos(t)
        pts.append((cx + (x + tilt * (y + 1) * 0.5) * rx * sx, cy - y * ry * sy))
    return pts

def frame_agua(k):
    t = TAU * k / N
    img = new()
    # ondas en la superficie (dos anillos desfasados medio ciclo)
    for off in (0.0, 0.5):
        ph = ((k / N) + off) % 1.0
        r = 0.08 + 0.30 * ph
        a = int(190 * (1 - ph) ** 1.3)
        ring = new(); d = ImageDraw.Draw(ring)
        d.ellipse([(0.5 - r) * C, (0.88 - r * 0.26) * C, (0.5 + r) * C, (0.88 + r * 0.26) * C], outline=(150, 215, 255, a), width=max(1, int(0.014 * C * (1.3 - ph))))
        img.alpha_composite(blur(ring, 0.0015))
    glow(img, 0.5, 0.52, 0.30, 0.34, (60, 150, 255), 60 + 30 * (0.5 + 0.5 * math.sin(t)), 0.08)
    sq = math.sin(t)
    sx, sy = 1 + 0.075 * sq, 1 - 0.075 * sq
    cy = 0.50 + 0.012 * math.sin(t + 1.0)
    pts = drop_pts(0.5, cy + 0.02, 0.25, 0.345, sx, sy, tilt=0.03 * math.sin(t))
    m = mask_poly(pts)
    shape(img, m, vgrad([(0, (150, 225, 255)), (0.42, (45, 135, 235)), (1, (10, 45, 150))], cy - 0.33, cy + 0.38), (8, 28, 100), 1.0)
    # luz interior que ondula
    c = mask_ellipse(0.5 + 0.03 * math.sin(t), cy + 0.15 + 0.01 * math.cos(t), 0.13, 0.08)
    paint(img, ImageChops_multiply(blur_mask(c, 0.01), shrink(m, 1.0)), solid((120, 215, 255)), 0.55)
    # luz de borde (abajo) y brillos
    rim = mask_ellipse(0.5, cy + 0.31, 0.18, 0.045)
    paint(img, ImageChops_multiply(blur_mask(rim, 0.004), shrink(m, 0.7)), solid((190, 240, 255)), 0.7)
    hl = new(); d = ImageDraw.Draw(hl)
    hx, hy = 0.5 - 0.10 + 0.012 * math.sin(t), cy - 0.01
    d.polygon([P(hx, hy - 0.13), P(hx - 0.052, hy), P(hx - 0.035, hy + 0.115), P(hx + 0.006, hy + 0.045), P(hx + 0.006, hy - 0.045)], fill=(255, 255, 255, 215))
    img.alpha_composite(blur(hl, 0.003))
    ds = (math.sin(t * 2) * 0.5 + 0.5)
    sparkle(img, hx + 0.13, cy - 0.15, 0.035 + 0.035 * ds, 255 * ds)
    return finish(img)


# ---------------------------------------------------------------- VIENTO: un tornado
def frame_viento(k):
    t = TAU * k / N
    img = new()
    top, bot = 0.23, 0.84
    def radius(h): return 0.285 * (1 - h) ** 1.45 + 0.03
    def center(h): return 0.5 + 0.075 * math.sin(t - 3.4 * h) * (h ** 0.9)
    def ypos(h): return top + h * (bot - top)
    glow(img, 0.5, 0.55, 0.30, 0.38, (175, 215, 235), 45 + 20 * (0.5 + 0.5 * math.sin(t)), 0.08)
    # polvo en la base
    for j in range(3):
        a0 = t + j * TAU / 3
        glow(img, center(1.0) + 0.08 * math.cos(a0), bot + 0.02 + 0.015 * math.sin(a0), 0.09, 0.035, (178, 150, 112), 115, 0.02)
    glow(img, center(1.0), bot + 0.015, 0.14, 0.04, (190, 165, 130), 90, 0.025)
    # cuerpo del embudo
    hs = [i / 48 for i in range(49)]
    left = [(center(h) - radius(h), ypos(h)) for h in hs]
    right = [(center(h) + radius(h), ypos(h)) for h in hs]
    body = mask_poly(left + right[::-1])
    paint(img, grow(body, 1.0), solid((38, 52, 66)))
    paint(img, body, vgrad([(0, (212, 226, 234)), (0.45, (150, 172, 188)), (1, (96, 118, 134))], top, bot))
    # bandas en espiral claras y oscuras; la fase avanza una vuelta por ciclo
    bands = new(); d = ImageDraw.Draw(bands)
    nb = 12
    for i in range(nb):
        h = (i + 0.5) / nb
        rx_ = radius(h); ry_ = rx_ * 0.32
        cx = center(h); cy = ypos(h)
        th0 = t + i * 0.95
        wid = max(2, int((0.012 + 0.020 * (1 - h)) * C))
        for seg in range(2):
            a0 = th0 + seg * math.pi
            for (da, col) in ((0.0, (36, 52, 70, 190)), (0.62, (248, 252, 255, 235))):
                pts = [(cx + rx_ * math.cos(a0 + da + 1.15 * s / 10), cy + ry_ * math.sin(a0 + da + 1.15 * s / 10)) for s in range(11)]
                front = sum(p[1] for p in pts) / 11 >= cy
                c2 = col if front else (col[0], col[1], col[2], int(col[3] * 0.45))
                d.line([P(*p) for p in pts], fill=c2, width=wid, joint='curve')
    img.alpha_composite(ImageChops_apply(bands, body))
    # nube de tormenta en la cima
    cloud = new()
    puffs = [(-0.20, 0.02, 0.15, 0.075), (0.0, -0.02, 0.19, 0.095), (0.21, 0.02, 0.15, 0.075), (-0.08, 0.06, 0.16, 0.06), (0.10, 0.06, 0.16, 0.06)]
    for dx, dy, rx_, ry_ in puffs:
        cxp = center(0.0) + dx + 0.012 * math.sin(t + dx * 9)
        m = mask_ellipse(cxp, top - 0.005 + dy, rx_, ry_)
        paint(cloud, grow(m, 0.9), solid((40, 50, 66)))
        paint(cloud, m, vgrad([(0, (128, 142, 160)), (1, (72, 84, 104))], top - 0.1 + dy, top + 0.07 + dy))
    img.alpha_composite(cloud)
    # escombros que giran alrededor
    deb = [(0.25, 0.0, (170, 215, 110)), (0.42, 2.1, (255, 255, 255)), (0.58, 4.0, (205, 190, 150)), (0.74, 1.0, (170, 215, 110)), (0.34, 3.4, (255, 255, 255)), (0.88, 5.2, (205, 190, 150))]
    for h, ph, col in deb:
        a = t + ph
        rr = radius(h) * 1.30 + 0.025
        x = center(h) + rr * math.cos(a); y = ypos(h) + rr * 0.32 * math.sin(a)
        r = 0.021
        layer = new(); ImageDraw.Draw(layer).ellipse([(x - r) * C, (y - r) * C, (x + r) * C, (y + r) * C], fill=col + (240,), outline=(40, 56, 60, 255), width=int(0.005 * C))
        if math.sin(a) < 0:
            layer.putalpha(layer.split()[3].point(lambda v: int(v * 0.5)))
        img.alpha_composite(layer)
    return finish(img)


def ImageChops_apply(layer, mask):
    """deja pasar la capa solo donde hay máscara"""
    out = new(); out.paste(layer, (0, 0), mask); return out


# ---------------------------------------------------------------- hoja completa
ORDER = [('TIERRA', frame_tierra), ('FUEGO', frame_fuego), ('BOSQUE', frame_bosque), ('HIELO', frame_hielo),
         ('VENENO', frame_veneno), ('RAYO', frame_rayo), ('AGUA', frame_agua), ('VIENTO', frame_viento)]

def build(only=None):
    frames = []
    for name, fn in ORDER:
        if only and name not in only: continue
        for k in range(N):
            frames.append(fn(k))
    return frames

if __name__ == '__main__':
    only = sys.argv[1].split(',') if len(sys.argv) > 1 else None
    fr = build(only)
    sheet = Image.new('RGBA', (F, F * len(fr)), (0, 0, 0, 0))
    for i, f in enumerate(fr): sheet.paste(f, (0, i * F))
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'img', 'element.png') if not only else '/tmp/element_partial.png'
    sheet.save(out)
    print(len(fr), 'cuadros', sheet.size, '->', out)
