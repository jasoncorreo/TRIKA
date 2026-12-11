"""Genera img/special.png: LÍNEA!, SUPER!, SACRIFICIO!, LLENO!, PLUS!, ELEMENTAL! y COMBO! (7 cuadros de 1024x256, en ese orden),
primera letra blanca en un bloque de color y el resto en cursiva lila con contorno blanco y oscuro.
Uso: python tools/arte/special.py   (reescribe img/special.png)
Requiere: pip install pillow numpy
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, SS = 1024, 256, 2
FONTS = '/usr/share/fonts/truetype/liberation/'
MESSAGES = [  # (letra del bloque, resto, color del bloque)
    ('L', 'ÍNEA!', (236, 132, 0)),
    ('S', 'UPER!', (196, 28, 196)),
    ('S', 'ACRIFICIO!', (92, 28, 160)),
    ('L', 'LENO!', (20, 140, 150)),      # tablero lleno sin líneas
    ('P', 'LUS!', (30, 110, 220)),       # Línea Plus
    ('E', 'LEMENTAL!', (40, 150, 60)),   # línea elemental
    ('C', 'OMBO!', (210, 40, 40)),       # combo múltiple
]

def vgrad(w, h, stops):
    ys = np.linspace(0, 1, h)
    pos = [s[0] for s in stops]
    ch = [np.interp(ys, pos, [s[1][i] for s in stops]) for i in range(3)]
    arr = np.stack(ch, axis=1)[:, None, :].repeat(w, axis=1)
    return Image.fromarray(arr.astype(np.uint8), 'RGB')

def render(letter, rest, color, scale_hint=1.0):
    w, h = W * SS, H * SS
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    # tamaños (como el original: bloque de ~129x191 px y letras en cursiva de ~120 px de alto)
    k = scale_hint
    box_font = ImageFont.truetype(FONTS + 'LiberationSerif-Regular.ttf', int(205 * SS * k))
    it_font = ImageFont.truetype(FONTS + 'LiberationSerif-Italic.ttf', int(172 * SS * k))
    box_w, box_h = int(129 * SS * k), int(191 * SS * k)
    rest_bbox = it_font.getbbox(rest)
    rest_w = rest_bbox[2] - rest_bbox[0]
    overlap = int(10 * SS * k)
    total = box_w + rest_w - overlap
    if total > (W - 70) * SS and k > 0.5:
        return render(letter, rest, color, k * (W - 70) * SS / total)
    x0 = (w - total) // 2
    y0 = (h - box_h) // 2
    d = ImageDraw.Draw(img)
    # bloque de color con borde oscuro y un poco de relieve
    d.rectangle([x0 + 6 * SS, y0 + 6 * SS, x0 + box_w + 6 * SS, y0 + box_h + 6 * SS], fill=(10, 10, 30, 150))
    d.rectangle([x0, y0, x0 + box_w, y0 + box_h], fill=(20, 18, 40, 255))
    inner = [x0 + 3 * SS, y0 + 3 * SS, x0 + box_w - 3 * SS, y0 + box_h - 3 * SS]
    g = vgrad(inner[2] - inner[0], inner[3] - inner[1], [(0, tuple(min(255, c + 45) for c in color)), (0.5, color), (1, tuple(int(c * 0.72) for c in color))])
    img.paste(g, (inner[0], inner[1]))
    # letra blanca centrada en el bloque
    lb = box_font.getbbox(letter)
    lx = x0 + (box_w - (lb[2] - lb[0])) // 2 - lb[0]
    ly = y0 + (box_h - (lb[3] - lb[1])) // 2 - lb[1]
    d.text((lx, ly), letter, font=box_font, fill=(255, 255, 255, 255))
    # resto de la palabra: contorno oscuro, contorno blanco y relleno lila degradado
    rx = x0 + box_w - overlap - rest_bbox[0]
    cap = it_font.getbbox('E')
    ry = y0 + box_h // 2 - (cap[1] + cap[3]) // 2 + int(8 * SS * k)
    outer = Image.new('L', (w, h), 0); ImageDraw.Draw(outer).text((rx, ry), rest, font=it_font, fill=255, stroke_width=int(7 * SS * k))
    white = Image.new('L', (w, h), 0); ImageDraw.Draw(white).text((rx, ry), rest, font=it_font, fill=255, stroke_width=int(3 * SS * k))
    core = Image.new('L', (w, h), 0); ImageDraw.Draw(core).text((rx, ry), rest, font=it_font, fill=255)
    img.paste(Image.new('RGBA', (w, h), (22, 20, 58, 255)), (0, 0), outer)
    img.paste(Image.new('RGBA', (w, h), (240, 240, 252, 255)), (0, 0), white)
    top = ry + cap[1]; bottom = ry + cap[3]
    grad = Image.new('RGB', (w, h), (0, 0, 0))
    gh = vgrad(w, bottom - top, [(0, (214, 206, 246)), (0.45, (150, 140, 210)), (1, (74, 64, 150))])
    grad.paste((214, 206, 246), (0, 0, w, top)); grad.paste(gh, (0, top)); grad.paste((74, 64, 150), (0, bottom, w, h))
    img.paste(grad, (0, 0), core)
    # brillo en la parte superior de las letras
    shine = core.filter(ImageFilter.MinFilter(5)).point(lambda v: int(v * 0.35))
    band = Image.new('L', (w, h), 0); ImageDraw.Draw(band).rectangle([0, top, w, top + (bottom - top) * 0.38], fill=255)
    from PIL import ImageChops
    img.paste(Image.new('RGBA', (w, h), (255, 255, 255, 255)), (0, 0), ImageChops.multiply(shine, band))
    return img.resize((W, H), Image.LANCZOS)

if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    path = os.path.join(here, '..', '..', 'img', 'special.png')
    sheet = Image.new('RGBA', (W, H * len(MESSAGES)), (0, 0, 0, 0))
    for i, (letter, rest, color) in enumerate(MESSAGES):
        sheet.paste(render(letter, rest, color), (0, H * i))
    sheet.save(path)
    print('special.png:', sheet.size, '(Línea!, Super!, Sacrificio!, Lleno!, Plus!, Elemental!, Combo!)')
