"""Genera las imágenes de los textos de los bonos de maná, con el MISMO estilo que img/special.png (¡Línea!, ¡Super!...):
la primera letra en blanco sobre un bloque de color y el resto de la palabra en cursiva lila, con contorno oscuro y blanco, degradado y brillo.

Salidas (se reescriben):
  img/bonus-text.png     un cuadro de 1280x256 por texto, apilados (orden = Game.BONUS_ATLAS.textOrder de js/ajustes/settings.js)
  img/bonus-num.png      "+" y cifras 0-9 sueltas (celdas de 176x256), una fila por nivel de cadena (Game.BONUS_ATLAS.levelColors)
  tools/sonido/muestras_textos.png   hoja de contacto para revisar todo de un vistazo (no la usa el juego)

El orden, los textos (Game.BONUS_TEXT, Game.BONUS_ELEMENTAL_TEXT) y los colores (Game.BONUS_COLOR) se LEEN de js/ajustes/settings.js:
si cambias un texto o un color allí, vuelve a correr este script.

Uso:   python3 tools/arte/textos_bonos.py          (desde cualquier carpeta)
       python3 tools/arte/textos_bonos.py --solo-muestras   (solo la hoja de contacto, a partir de los PNG ya hechos)
Requiere: pip install pillow numpy

Fuente: Liberation Serif (Regular e Italic), copiada en tools/arte/fuentes/ con su licencia (SIL Open Font License 1.1, permite
redistribuirla con el juego; ver tools/arte/fuentes/LICENCIA_Liberation_OFL.txt). Si falta esa carpeta se busca en el sistema
(Linux: /usr/share/fonts/truetype/liberation/; Windows: instala Liberation Fonts) o se indica con --fuentes CARPETA.
"""
import argparse
import colorsys
import json
import os
import re
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
SS = 2   # sobremuestreo (se dibuja al doble y se reduce)

LILAC = [(0.0, (214, 206, 246)), (0.45, (150, 140, 210)), (1.0, (74, 64, 150))]   # degradado del texto (igual que special.py)
OUTLINE = (22, 20, 58, 255)
WHITE_EDGE = (240, 240, 252, 255)

# casi todo el color de "¡Línea!" es lila; cada bono lo tiñe un poco con el suyo (0 = lila puro)
TINT_TEXT = 0.30
TINT_NUM = 0.35

# colores propios de los tres niveles de ELEMENTAL (en settings.js comparten un blanco azulado que no sirve de bloque)
ELEMENTAL_COLORS = {'PRISMA': (40, 130, 200), 'AFINIDAD': (30, 150, 120), 'ELEMENTAL': (40, 150, 60)}


# ------------------------------------------------------------------ lectura de js/ajustes/settings.js

def read_settings():
    src = open(os.path.join(ROOT, 'js', 'ajustes', 'settings.js'), encoding='utf8').read()

    def block(name):
        m = re.search(r'Game\.' + name + r'\s*=\s*(\{.*?\n\};|\[.*?\];)', src, re.S)
        if not m:
            sys.exit('No encuentro Game.%s en js/ajustes/settings.js' % name)
        return m.group(1)

    def pairs(txt):
        return dict(re.findall(r'(\w+)\s*:\s*"([^"]*)"', txt))

    text = pairs(block('BONUS_TEXT'))
    color = {k: tuple(int(x) for x in v.split(',')) for k, v in pairs(block('BONUS_COLOR')).items()}
    elem = re.findall(r'"([^"]*)"', block('BONUS_ELEMENTAL_TEXT'))   # [PRISMA, AFINIDAD, ELEMENTAL]
    atlas = block('BONUS_ATLAS')
    order = re.findall(r'"(\w+)"', re.search(r'textOrder:\s*\[(.*?)\]', atlas, re.S).group(1))
    levels = [tuple(int(x) for x in c.split(',')) for c in re.findall(r'"(\d+,\d+,\d+)"', re.search(r'levelColors:\s*\[(.*?)\]', atlas, re.S).group(1))]
    frame = [int(x) for x in re.search(r'textFrame:\s*\[(\d+),\s*(\d+)\]', atlas).groups()]
    cell = [int(x) for x in re.search(r'numCell:\s*\[(\d+),\s*(\d+)\]', atlas).groups()]
    glyphs = re.search(r'numGlyphs:\s*"([^"]*)"', atlas).group(1)
    adv = {k: int(v) for k, v in re.findall(r'(plus|digit):\s*(\d+)', atlas)}
    return dict(text=text, color=color, elem=elem, order=order, levels=levels, frame=frame, cell=cell, glyphs=glyphs, adv=adv)


def display_text(key, cfg):
    """Texto de un cuadro: ¡NEXO! ... (MANA es la palabra suelta MANÁ)."""
    if key == 'MANA':
        return 'MANÁ'
    if key in ('PRISMA', 'AFINIDAD', 'ELEMENTAL'):
        return cfg['elem'][['PRISMA', 'AFINIDAD', 'ELEMENTAL'].index(key)]
    return cfg['text'][key]


def block_color(key, cfg):
    """Color del bloque de un texto: el del bono (Game.BONUS_COLOR) con más saturación y menos brillo para que la letra blanca se lea."""
    if key in ELEMENTAL_COLORS:
        return ELEMENTAL_COLORS[key]
    if key == 'MANA':
        return (60, 120, 220)
    r, g, b = cfg['color'][key]
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    r, g, b = colorsys.hsv_to_rgb(h, max(s, 0.85), 0.80)
    return (int(r * 255), int(g * 255), int(b * 255))


# ------------------------------------------------------------------ fuentes

def find_fonts(folder=None):
    candidates = [folder] if folder else []
    candidates += [os.path.join(HERE, 'fuentes'), '/usr/share/fonts/truetype/liberation', '/usr/share/fonts/truetype/liberation2',
                   'C:/Windows/Fonts', os.path.expanduser('~/Library/Fonts'), '/Library/Fonts']
    for c in candidates:
        if c and os.path.exists(os.path.join(c, 'LiberationSerif-Italic.ttf')) and os.path.exists(os.path.join(c, 'LiberationSerif-Regular.ttf')):
            return os.path.join(c, 'LiberationSerif-Regular.ttf'), os.path.join(c, 'LiberationSerif-Italic.ttf')
    sys.exit('No encuentro LiberationSerif-Regular.ttf / -Italic.ttf (están en tools/arte/fuentes/). Usa --fuentes CARPETA.')


# ------------------------------------------------------------------ dibujo (el estilo de tools/arte/special.py)

def vgrad(w, h, stops):
    ys = np.linspace(0, 1, max(h, 1))
    pos = [s[0] for s in stops]
    ch = [np.interp(ys, pos, [s[1][i] for s in stops]) for i in range(3)]
    arr = np.stack(ch, axis=1)[:, None, :].repeat(w, axis=1)
    return Image.fromarray(arr.astype(np.uint8), 'RGB')


def mix(a, b, t):
    return tuple(int(round(a[i] * (1 - t) + b[i] * t)) for i in range(3))


def lilac_stops(color, amount):
    """Degradado lila de las letras, teñido un poco con `color`."""
    tinted = [mix((255, 255, 255), color, 0.35), mix((0, 0, 0), color, 0.85), mix((0, 0, 0), color, 0.45)]
    return [(p, mix(c, tinted[i], amount)) for i, (p, c) in enumerate(LILAC)]


class Style:
    def __init__(self, fonts, k=1.0):
        self.reg, self.ita = fonts
        self.k = k
        self.box_font = ImageFont.truetype(self.reg, int(205 * SS * k))
        self.it_font = ImageFont.truetype(self.ita, int(172 * SS * k))
        self.box_w, self.box_h = int(129 * SS * k), int(191 * SS * k)
        self.overlap = int(10 * SS * k)
        self.cap = self.it_font.getbbox('E')   # altura de las mayúsculas, para alinear todas las líneas igual


def draw_block(img, x0, y0, st, letter, color):
    """Bloque de color con borde oscuro, sombra y degradado, con la letra blanca centrada."""
    d = ImageDraw.Draw(img)
    k, w, h = st.k, st.box_w, st.box_h
    d.rectangle([x0 + 6 * SS * k, y0 + 6 * SS * k, x0 + w + 6 * SS * k, y0 + h + 6 * SS * k], fill=(10, 10, 30, 150))
    d.rectangle([x0, y0, x0 + w, y0 + h], fill=(20, 18, 40, 255))
    ix0, iy0, ix1, iy1 = int(x0 + 3 * SS * k), int(y0 + 3 * SS * k), int(x0 + w - 3 * SS * k), int(y0 + h - 3 * SS * k)
    g = vgrad(ix1 - ix0, iy1 - iy0, [(0, tuple(min(255, c + 45) for c in color)), (0.5, color), (1, tuple(int(c * 0.72) for c in color))])
    img.paste(g, (ix0, iy0))
    lb = st.box_font.getbbox(letter)
    lx = x0 + (w - (lb[2] - lb[0])) // 2 - lb[0]
    ly = y0 + (h - (lb[3] - lb[1])) // 2 - lb[1]
    d.text((lx, ly), letter, font=st.box_font, fill=(255, 255, 255, 255))


def draw_lilac(img, rx, ry, st, text, color, amount):
    """Texto en cursiva: contorno oscuro, contorno blanco, relleno en degradado y brillo arriba."""
    w, h = img.size
    k = st.k
    outer = Image.new('L', (w, h), 0); ImageDraw.Draw(outer).text((rx, ry), text, font=st.it_font, fill=255, stroke_width=int(7 * SS * k))
    white = Image.new('L', (w, h), 0); ImageDraw.Draw(white).text((rx, ry), text, font=st.it_font, fill=255, stroke_width=int(3 * SS * k))
    core = Image.new('L', (w, h), 0); ImageDraw.Draw(core).text((rx, ry), text, font=st.it_font, fill=255)
    img.paste(Image.new('RGBA', (w, h), OUTLINE), (0, 0), outer)
    img.paste(Image.new('RGBA', (w, h), WHITE_EDGE), (0, 0), white)
    stops = lilac_stops(color, amount)
    top, bottom = ry + st.cap[1], ry + st.cap[3]
    grad = Image.new('RGB', (w, h), stops[0][1])
    grad.paste(vgrad(w, bottom - top, stops), (0, top))
    grad.paste(stops[-1][1], (0, bottom, w, h))
    img.paste(grad, (0, 0), core)
    shine = core.filter(ImageFilter.MinFilter(5)).point(lambda v: int(v * 0.35))
    band = Image.new('L', (w, h), 0); ImageDraw.Draw(band).rectangle([0, top, w, top + (bottom - top) * 0.38], fill=255)
    img.paste(Image.new('RGBA', (w, h), (255, 255, 255, 255)), (0, 0), ImageChops.multiply(shine, band))


def render_text(text, color, fonts, width=1280, height=256, k=1.0):
    """Un texto completo: [¡] + bloque con la primera letra + resto en cursiva. Se encoge solo si no cabe."""
    prefix = '¡' if text.startswith('¡') else ''
    body = text[len(prefix):]
    letter, rest = body[0], body[1:]
    st = Style(fonts, k)
    pre_w = int(st.it_font.getlength(prefix)) if prefix else 0
    rest_bbox = st.it_font.getbbox(rest)
    rest_w = rest_bbox[2] - rest_bbox[0]
    total = pre_w + st.box_w + rest_w - st.overlap
    if total > (width - 70) * SS and k > 0.4:
        return render_text(text, color, fonts, width, height, k * (width - 70) * SS / total)
    w, h = width * SS, height * SS
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    x0 = (w - total) // 2 + pre_w
    y0 = (h - st.box_h) // 2
    ry = y0 + st.box_h // 2 - (st.cap[1] + st.cap[3]) // 2 + int(8 * SS * k)
    if prefix:
        draw_lilac(img, x0 - pre_w - int(4 * SS * k), ry, st, prefix, color, TINT_TEXT)
    draw_block(img, x0, y0, st, letter, color)
    draw_lilac(img, x0 + st.box_w - st.overlap - rest_bbox[0], ry, st, rest, color, TINT_TEXT)
    return img.resize((width, height), Image.LANCZOS)


def render_glyph(ch, color, fonts, cell):
    """Un símbolo de los números: "+" en bloque de color con la cruz blanca; cifras en cursiva lila teñida con el color del nivel."""
    cw, chh = cell
    st = Style(fonts, 1.0)
    w, h = cw * SS, chh * SS
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    y0 = (h - st.box_h) // 2
    ry = y0 + st.box_h // 2 - (st.cap[1] + st.cap[3]) // 2 + int(8 * SS)
    if ch == '+':
        # la cruz es de la fuente regular y más grande que una letra, para que llene el bloque
        big = ImageFont.truetype(st.reg, int(235 * SS))
        st.box_font = big
        x0 = (w - st.box_w) // 2 - 4 * SS
        draw_block(img, x0, y0, st, '+', color)
    else:
        bb = st.it_font.getbbox(ch)
        draw_lilac(img, (w - (bb[2] - bb[0])) // 2 - bb[0], ry, st, ch, color, TINT_NUM)
    return img.resize((cw, chh), Image.LANCZOS)


# ------------------------------------------------------------------ hoja de contacto

def contact_sheet(cfg, text_atlas, num_atlas, path):
    fw, fh = cfg['frame']
    cw, chh = cfg['cell']
    n = len(cfg['order'])
    bg = (22, 24, 34, 255)
    cols = 2
    rows = (n + cols - 1) // cols
    scale = 0.6
    tw, th = int(fw * scale), int(fh * scale)
    pad = 24
    label_font = ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf', 18) if os.path.exists(
        '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf') else ImageFont.load_default()
    # números: "+1".."+9", "+10" y "+25" por cada nivel de cadena
    samples = ['+1', '+2', '+3', '+4', '+5', '+6', '+7', '+8', '+9', '+10', '+25']  # un nivel por fila
    adv_p, adv_d = cfg['adv']['plus'], cfg['adv']['digit']
    ns = 0.4
    row_h = int(chh * ns) + 6
    nl = len(cfg['levels'])
    W = pad * 3 + cols * tw
    H = pad + rows * (th + 30) + pad + 40 + nl * row_h + pad
    sheet = Image.new('RGBA', (W, H), bg)
    d = ImageDraw.Draw(sheet)
    d.text((pad, 4), 'Textos de los bonos (img/bonus-text.png) - fondo oscuro como el tablero', font=label_font, fill=(200, 200, 220, 255))
    for i, key in enumerate(cfg['order']):
        fr = text_atlas.crop((0, i * fh, fw, (i + 1) * fh)).resize((tw, th), Image.LANCZOS)
        x = pad + (i % cols) * (tw + pad)
        y = pad + (i // cols) * (th + 30)
        sheet.alpha_composite(fr, (x, y))
        d.text((x + 4, y + th - 6), '%s  [%s]' % (key, display_text(key, cfg)), font=label_font, fill=(150, 150, 170, 255))
    y = pad + rows * (th + 30) + pad
    d.text((pad, y), 'Numeros por nivel de cadena (img/bonus-num.png): una fila por nivel; "+1" a "+9", "+10" y "+25" ensamblados', font=label_font, fill=(200, 200, 220, 255))
    y += 28
    glyphs = cfg['glyphs']
    for lv in range(nl):
        x = pad + 80
        d.text((pad, y + int(chh * ns) // 2 - 9), 'nivel %d' % (lv + 1), font=label_font, fill=(150, 150, 170, 255))
        for s in range(len(samples)):
            text = samples[s]
            cx = x
            for ch in text:
                gi = glyphs.index(ch)
                g = num_atlas.crop((gi * cw, lv * chh, (gi + 1) * cw, (lv + 1) * chh)).resize((int(cw * ns), int(chh * ns)), Image.LANCZOS)
                sheet.alpha_composite(g, (int(cx), y))
                cx += (adv_p if ch == '+' else adv_d) * ns
            x = cx + 30 * ns
        y += row_h
    sheet.crop((0, 0, W, y + pad)).convert('RGB').save(path)


# ------------------------------------------------------------------ principal

def measure(cfg, num_atlas):
    """Anchos visibles de los símbolos (para elegir numAdvance en settings.js)."""
    cw, chh = cfg['cell']
    res = {}
    for gi, ch in enumerate(cfg['glyphs']):
        bb = num_atlas.crop((gi * cw, 0, (gi + 1) * cw, chh)).getchannel('A').getbbox()
        res[ch] = (bb[2] - bb[0]) if bb else 0
    return res


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--fuentes', help='carpeta con LiberationSerif-Regular.ttf y -Italic.ttf')
    ap.add_argument('--solo-muestras', action='store_true', help='solo regenera tools/sonido/muestras_textos.png desde los PNG existentes')
    args = ap.parse_args()
    cfg = read_settings()
    fw, fh = cfg['frame']
    cw, chh = cfg['cell']
    img_text = os.path.join(ROOT, 'img', 'bonus-text.png')
    img_num = os.path.join(ROOT, 'img', 'bonus-num.png')
    sample_path = os.path.join(HERE, 'muestras_textos.png')
    if not args.solo_muestras:
        fonts = find_fonts(args.fuentes)
        text_atlas = Image.new('RGBA', (fw, fh * len(cfg['order'])), (0, 0, 0, 0))
        for i, key in enumerate(cfg['order']):
            text_atlas.paste(render_text(display_text(key, cfg), block_color(key, cfg), fonts, fw, fh), (0, i * fh))
        text_atlas.save(img_text, optimize=True)
        glyphs = cfg['glyphs']
        num_atlas = Image.new('RGBA', (cw * len(glyphs), chh * len(cfg['levels'])), (0, 0, 0, 0))
        for lv, color in enumerate(cfg['levels']):
            for gi, ch in enumerate(glyphs):
                num_atlas.paste(render_glyph(ch, color, fonts, (cw, chh)), (gi * cw, lv * chh))
        num_atlas.save(img_num, optimize=True)
        print('bonus-text.png:', text_atlas.size, '(%d textos de %dx%d)' % (len(cfg['order']), fw, fh))
        print('bonus-num.png:', num_atlas.size, '(%d símbolos x %d niveles, celdas de %dx%d)' % (len(glyphs), len(cfg['levels']), cw, chh))
        print('anchos visibles de los símbolos (px):', json.dumps(measure(cfg, num_atlas), ensure_ascii=False))
    else:
        text_atlas = Image.open(img_text)
        num_atlas = Image.open(img_num)
    contact_sheet(cfg, text_atlas, num_atlas, sample_path)
    print('muestras_textos.png: hoja de contacto')


if __name__ == '__main__':
    main()
