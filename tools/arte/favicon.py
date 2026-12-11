#!/usr/bin/env python3
"""Genera el favicon de TRIKA (emblema propio, sin material con derechos).

Emblema: trébol de tres lóbulos (tres círculos entrelazados, el motivo del dorso de carta de TRIKA,
img/card-back.png) en dorado sobre un cuadrado redondeado violeta/azul oscuro con borde dorado y una gema
azul en el centro. Se dibuja a 1024 px (supermuestreo) y se reduce con LANCZOS; el trazo es grueso para
que se lea a 16 y 32 px.

Uso (requiere pillow):  python3 tools/arte/favicon.py [--out DIRECTORIO]
Genera favicon.png (32x32) y favicon-128.png (alta densidad) en la raíz del proyecto (o en --out).
"""
import argparse, math, os
from PIL import Image, ImageDraw, ImageFilter

S = 1024
ORO = (233, 201, 138, 255)
ORO_OSC = (168, 128, 58, 255)
GEMA = (111, 200, 255, 255)

def emblema():
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    r = 190  # radio de esquina
    # fondo: degradado vertical violeta -> azul noche, dentro de un cuadrado redondeado
    fondo = Image.new("RGBA", (S, S))
    px = fondo.load()
    for y in range(S):
        t = y / (S - 1)
        c = (int(58 - 30 * t), int(34 - 12 * t), int(112 - 40 * t), 255)
        for x in range(S):
            px[x, y] = c
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, S - 1, S - 1), r, fill=255)
    im.paste(fondo, (0, 0), mask)
    # borde dorado doble (grueso fuera, fino dentro)
    d.rounded_rectangle((20, 20, S - 21, S - 21), r - 14, outline=ORO, width=52)
    d.rounded_rectangle((100, 100, S - 101, S - 101), r - 80, outline=ORO_OSC, width=14)
    # trébol: tres círculos entrelazados con trazo grueso
    cx, cy = S / 2, S / 2 + 40
    R, dist, w = 205, 150, 62
    capa = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    dc = ImageDraw.Draw(capa)
    for k in range(3):
        a = math.radians(-90 + 120 * k)
        x, y = cx + dist * math.cos(a), cy + dist * math.sin(a)
        dc.ellipse((x - R, y - R, x + R, y + R), outline=ORO, width=w)
    sombra = capa.filter(ImageFilter.GaussianBlur(14))
    sombra = Image.eval(sombra, lambda v: v)  # solo suaviza; el tono se oscurece abajo
    oscuro = Image.new("RGBA", (S, S), (10, 6, 30, 255))
    oscuro.putalpha(sombra.split()[3].point(lambda v: int(v * 0.7)))
    im.alpha_composite(oscuro)
    im.alpha_composite(capa)
    # gema central
    g = 78
    d = ImageDraw.Draw(im)
    d.ellipse((cx - g - 22, cy - g - 22 + 0, cx + g + 22, cy + g + 22), fill=ORO)
    d.ellipse((cx - g, cy - g, cx + g, cy + g), fill=GEMA)
    d.ellipse((cx - g * 0.45, cy - g * 0.6, cx + g * 0.05, cy - g * 0.1), fill=(235, 250, 255, 255))
    return im

def muestra(fav32, fav128, out):
    """Hoja de muestra: 16, 32 y x8 (256) sobre fondo oscuro y claro."""
    W, H = 900, 330
    hoja = Image.new("RGB", (W, H), (18, 20, 31))
    mitad = Image.new("RGB", (W // 2 - 0, H), (235, 235, 240))
    f16 = fav128.resize((16, 16), Image.LANCZOS)
    f32 = fav32
    f256 = f32.resize((256, 256), Image.NEAREST)
    f256b = fav128.resize((256, 256), Image.LANCZOS)
    for (x0, fondo) in ((0, None), (W // 2, mitad)):
        if fondo is not None:
            hoja.paste(fondo, (x0, 0))
        hoja.paste(f16, (x0 + 20, 20), f16)
        hoja.paste(f32, (x0 + 60, 20), f32)
        hoja.paste(f256, (x0 + 20, 62), f256)
        hoja.paste(f256b.resize((128, 128), Image.LANCZOS), (x0 + 290, 62), f256b.resize((128, 128), Image.LANCZOS))
    hoja.save(out)

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
    ap.add_argument("--muestra", default=None, help="ruta de la hoja de muestra (16, 32 y x8)")
    a = ap.parse_args()
    base = emblema()
    f32 = base.resize((32, 32), Image.LANCZOS)
    f128 = base.resize((128, 128), Image.LANCZOS)
    f32.save(os.path.join(a.out, "favicon.png"), optimize=True)
    f128.save(os.path.join(a.out, "favicon-128.png"), optimize=True)
    print("favicon.png 32x32 y favicon-128.png generados en", os.path.abspath(a.out))
    if a.muestra:
        muestra(f32, f128, a.muestra)
        print("muestra:", a.muestra)
