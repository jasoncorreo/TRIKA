"""Genera img/cursor.png: el cursor ORIGINAL de TRIKA, 190 x 110 px, fondo transparente.

Estilo "flechas azules etereas": punteros angulares facetados en degradado azul (de azul medio a cian claro), biseles
claros, halo azul suave y pequenos acentos dorados y cian (piezas sueltas, triangulos internos). Disenos propios,
inspirados solo en la paleta / el glow / el facetado de un estilo de punteros de videojuego; ninguna forma esta calcada.

Mismo tamano y mismo punto de anclaje que los cursores anteriores, para no tocar main.js (drawCentered / drawAt):
  - lienzo 190 x 110;
  - la PUNTA apunta a la derecha y esta en (187, 30);
  - el dibujo ocupa aprox. y 3..58 (mitad superior del lienzo); el resto queda transparente;
  - el halo se desvanece hacia los bordes del lienzo (nunca se recorta en seco).

Variantes (--variante):
  a  puntero facetado: cometa de dos facetas con nucleo cian, triangulo dorado interno y esquirlas sueltas detras.
  b  flecha eterea: cabeza facetada fina, hoja central y estela de segmentos que se desvanecen (uno dorado).
  c  puntero con gema: escudo apuntado con marco biselado, gema cian de cuatro facetas, rombo dorado y remaches.

Sin aleatoriedad: la salida es siempre la misma.

Animacion (--animado, solo variante a; 13-nov-2026): genera img/cursor-anim.png, una tira horizontal de N fotogramas (por defecto 20,
--fotogramas 16..24) de 190 x 110 cada uno, con el MISMO anclaje (punta fija en 187,30) y el cuerpo del puntero sin moverse. En bucle
perfecto (el fotograma N equivaldria al 0: todo va con senos de numero entero de ciclos y las chispas con vida que divide el ciclo):
  - las tres esquirlas de la cola derivan en una elipse de ~1,3 x 1,6 px, desfasadas un tercio de ciclo entre si, y giran +-5..8 grados;
  - el halo respira +-9 % de intensidad (un ciclo);
  - un destello blanco tenue recorre la faceta superior una vez por ciclo (en el 25 % central del ciclo);
  - dos chispas diminutas nacen en la cola, derivan hacia atras/arriba y se desvanecen (medio ciclo de vida, desfasadas).
Fotograma = floor(tiempo * fps) % N; con CURSOR_FPS 12 y 20 fotogramas el ciclo dura ~1,67 s (js/ajustes/settings.js, FX.CURSOR_FPS).
img/cursor.png (variante estatica) se conserva como respaldo (REDUCED_FX o si la tira no carga).

Uso: python3 tools/arte/cursor.py [--variante a|b|c] [salida.png]      (por defecto variante a, reescribe img/cursor.png)
     python3 tools/arte/cursor.py --animado [--fotogramas 20] [salida.png]     (por defecto img/cursor-anim.png)
Requiere: pip install pillow numpy scipy
"""
import argparse
import os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

W, H, SS = 190, 110, 6          # tamano final y factor de supersampling (antialias)
TIP = (187.0, 30.0)             # punta (anclaje visual); no mover si se quiere encajar con main.js
DEFAULT = 'a'

NAVY = (6, 20, 66)              # contorno exterior: separa de fondos claros y de la carta azul
BLUE_LO = (28, 78, 214)
BLUE = (48, 120, 240)
BLUE_HI = (90, 180, 255)
CYAN = (96, 232, 255)
CYAN_HI = (190, 250, 255)
RIM = (160, 232, 255)
GOLD = (255, 205, 60)
GOLD_HI = (255, 238, 150)
GOLD_LO = (222, 150, 20)
GLOW = (60, 150, 255)

XS, YS = np.meshgrid(np.arange(W * SS) / SS, np.arange(H * SS) / SS)   # coordenadas en pixeles finales


def T(pts):
    """Puntos relativos a la punta (x hacia atras es negativo) -> pixeles finales absolutos."""
    return [(TIP[0] + x, TIP[1] + y) for x, y in pts]


def mask(pts):
    im = Image.new('L', (W * SS, H * SS), 0)
    ImageDraw.Draw(im).polygon([(x * SS, y * SS) for x, y in T(pts)], fill=255)
    return np.array(im) > 127


def new():
    return np.zeros((H * SS, W * SS, 4), np.float32)


def over(dst, src):
    """Composicion alfa 'over' de src sobre dst (rgb sin premultiplicar, alfa 0..1)."""
    sa = src[..., 3:4]
    da = dst[..., 3:4]
    oa = sa + da * (1 - sa)
    dst[..., :3] = (src[..., :3] * sa + dst[..., :3] * da * (1 - sa)) / np.maximum(oa, 1e-6)
    dst[..., 3:4] = oa
    return dst


def paint(layer, m, color, alpha=1.0):
    src = new()
    src[..., :3] = color
    src[..., 3] = m.astype(np.float32) * alpha
    over(layer, src)


def gradient(layer, m, c0, c1, a, b, alpha=1.0):
    """Degradado lineal c0 -> c1 entre los puntos relativos a y b, dentro de la mascara m."""
    (ax, ay), (bx, by) = T([a])[0], T([b])[0]
    dx, dy = bx - ax, by - ay
    t = np.clip(((XS - ax) * dx + (YS - ay) * dy) / (dx * dx + dy * dy), 0, 1)[..., None]
    src = new()
    src[..., :3] = np.array(c0) * (1 - t) + np.array(c1) * t
    src[..., 3] = m.astype(np.float32) * alpha
    over(layer, src)


def dist_in(m):
    return ndimage.distance_transform_edt(m) / SS


def dist_out(m):
    return ndimage.distance_transform_edt(~m) / SS


def rim(layer, m, w, color, alpha=1.0):
    paint(layer, m & (dist_in(m) <= w), color, alpha)


def ring(layer, m, w, color, alpha=1.0):
    paint(layer, (~m) & (dist_out(m) <= w), color, alpha)


def line(layer, pts, w, color, alpha=1.0):
    im = Image.new('L', (W * SS, H * SS), 0)
    ImageDraw.Draw(im).line([(x * SS, y * SS) for x, y in T(pts)], fill=255, width=max(1, int(w * SS)))
    paint(layer, np.array(im) > 127, color, alpha)


def facet(layer, pts, c0, c1, a, b, rim_color=None, rim_w=1.0, edge=NAVY, edge_w=0.7, alpha=1.0):
    """Pieza con degradado, filo claro interior opcional y fino borde oscuro exterior."""
    m = mask(pts)
    if edge:
        ring(layer, m, edge_w, edge, 0.85 * alpha)
    gradient(layer, m, c0, c1, a, b, alpha)
    if rim_color:
        rim(layer, m, rim_w, rim_color, 0.9 * alpha)
    return m


# ---------------------------------------------------------------- variantes
# Cada una devuelve (siluetas, dibujo, fantasmas): las siluetas (piezas exteriores) alimentan contorno y halo;
# el dibujo se pinta encima; los fantasmas son piezas desvanecidas (mascara, color, alfa) de la estela.

def _mueve(pts, dx, dy, ang):
    """Gira los puntos (relativos a la punta) ang grados alrededor de su centro y los desplaza (dx, dy)."""
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    c, s_ = np.cos(np.radians(ang)), np.sin(np.radians(ang))
    return [(cx + (x - cx) * c - (y - cy) * s_ + dx, cy + (x - cx) * s_ + (y - cy) * c + dy) for x, y in pts]


# deriva de las esquirlas: (amplitud x, amplitud y, giro en grados, desfase en ciclos); en elipse, un ciclo completo
DERIVA = ((1.1, 1.5, 6.0, 0.0), (1.3, 1.6, 8.0, 1 / 3), (1.2, 1.4, 5.0, 2 / 3))
# chispas: (x, y inicial relativos a la punta, deriva x, deriva y, desfase en ciclos, color); viven medio ciclo
CHISPAS = ((-96.0, -4.0, -9.0, -7.0, 0.0, CYAN_HI), (-110.0, 12.0, -8.0, -6.0, 0.5, GOLD_HI))
CHISPA_VIDA = 0.5


def variante_a(fase=None):
    """fase=None: variante estatica (cursor.png). fase en [0, 1): fotograma de la animacion (ver cabecera)."""
    body = [(0, 0), (-76, -26), (-57, 0), (-70, 28)]
    up = [(0, 0), (-76, -26), (-57, 0)]
    lo = [(0, 0), (-57, 0), (-70, 28)]
    # esquirlas sueltas detras (cian, dorada, cian)
    s1 = [(-84, -14), (-100, -21), (-94, -10)]
    s2 = [(-86, 6), (-100, 3), (-93, 14), (-84, 17)]
    s3 = [(-106, 22), (-122, 20), (-114, 27)]
    if fase is not None:
        w = 2 * np.pi
        s1, s2, s3 = [_mueve(sh, ax * np.cos(w * (fase + o)), ay * np.sin(w * (fase + o)), g * np.sin(w * (fase + o)))
                      for sh, (ax, ay, g, o) in zip((s1, s2, s3), DERIVA)]
    sil = [mask(body), mask(s1), mask(s2), mask(s3)]
    d = new()
    for m in sil:
        ring(d, m, 1.5, NAVY, 0.95)
    gradient(d, mask(up), (70, 160, 255), CYAN_HI, (-70, 10), (0, -4))
    gradient(d, mask(lo), BLUE_LO, (60, 150, 250), (-70, 24), (-4, 0))
    rim(d, mask(body), 1.5, RIM, 0.95)
    line(d, [(-3, 0), (-56, 0)], 0.9, CYAN_HI, 0.8)           # arista entre facetas
    # nucleo cian: cometa interior de dos facetas
    facet(d, [(-17, 0), (-47, -12), (-40, 0)], CYAN, CYAN_HI, (-45, 6), (-20, -4), edge=(12, 50, 150), edge_w=1.0)
    facet(d, [(-17, 0), (-40, 0), (-48, 13)], (20, 90, 220), CYAN, (-46, 14), (-18, 0), edge=(12, 50, 150), edge_w=1.0)
    # acento dorado: triangulo interno junto a la muesca
    facet(d, [(-53, -7), (-66, -17), (-62, -3)], GOLD_HI, GOLD_LO, (-54, -14), (-62, -2), edge=(90, 50, 0), edge_w=0.6)
    facet(d, s1, CYAN_HI, BLUE_HI, (-84, -14), (-100, -21), edge=None)
    facet(d, s2, GOLD_HI, GOLD_LO, (-86, 6), (-93, 17), edge=None)
    facet(d, s3, CYAN, BLUE, (-106, 22), (-122, 27), edge=None)
    line(d, [(-4, -1.2), (-40, -12)], 0.9, (255, 255, 255), 0.85)    # brillo del filo superior
    if fase is not None:
        _destello(d, mask(up), fase)
        _chispas(d, fase)
    return sil, d, []


def _destello(d, m_up, fase):
    """Banda blanca tenue que cruza la faceta superior (de la cola a la punta) en el 25 % central del ciclo."""
    t = (fase - 0.40) / 0.25
    if not 0 <= t <= 1:
        return
    cx = -72 + 70 * t                                    # centro de la banda (x relativa a la punta)
    ax = TIP[0] + cx
    u = (XS - ax) + (YS - TIP[1]) * 0.55                 # banda oblicua
    banda = np.exp(-(u / 3.2) ** 2) * np.sin(np.pi * t) ** 1.5
    src = new()
    src[..., :3] = (255, 255, 255)
    src[..., 3] = banda * m_up * 0.55
    over(d, src)


def _chispas(d, fase):
    """Chispas diminutas (rombos de ~2 px) que nacen en la cola, derivan hacia atras y arriba, y se desvanecen."""
    for x, y, vx, vy, o, col in CHISPAS:
        t = ((fase - o) % 1.0) / CHISPA_VIDA
        if t >= 1:
            continue
        al = np.sin(np.pi * t) ** 1.2 * 0.9               # nace y muere en 0: sin saltos en el bucle
        r = 2.4 * (1 - 0.4 * t)
        px, py = x + vx * t, y + vy * t
        m = mask([(px, py - r), (px + r * 0.7, py), (px, py + r), (px - r * 0.7, py)])
        paint(d, (~m) & (dist_out(m) <= 1.0), GLOW, al * 0.5)
        paint(d, m, col, al)


def variante_b():
    head = [(0, 0), (-44, -17), (-34, 0), (-44, 17)]
    h_up = [(0, 0), (-44, -17), (-34, 0)]
    h_lo = [(0, 0), (-34, 0), (-44, 17)]
    blade = [(-40, 0), (-52, -6), (-96, 0), (-52, 6)]
    # estela: segmentos oblicuos que se achican y desvanecen
    fantasmas = []
    x = -104
    ws = (14, 12, 10, 8, 6, 5)
    cols = (CYAN, BLUE_HI, CYAN, GOLD, BLUE_HI, CYAN)
    for i, w in enumerate(ws):
        hh = 5.0 - i * 0.5
        fantasmas.append((mask([(x, -hh), (x - w, -hh), (x - w - 3, hh), (x - 3, hh)]), cols[i], 1.0 - i * 0.16))
        x -= w + 6
    sil = [mask(head), mask(blade)]
    d = new()
    for m in sil:
        ring(d, m, 1.4, NAVY, 0.95)
    gradient(d, mask(h_up), (80, 170, 255), CYAN_HI, (-40, 14), (0, -2))
    gradient(d, mask(h_lo), BLUE_LO, (60, 150, 250), (-40, 16), (-2, 0))
    rim(d, mask(head), 1.4, RIM, 0.95)
    gradient(d, mask(blade), BLUE, CYAN, (-96, 0), (-40, 0))
    rim(d, mask(blade), 1.0, RIM, 0.8)
    line(d, [(-40, 0), (-92, 0)], 0.8, CYAN_HI, 0.8)
    facet(d, [(-12, 0), (-31, -8), (-27, 0)], CYAN_HI, CYAN, (-30, -6), (-12, 0), edge=(12, 50, 150), edge_w=0.8)
    facet(d, [(-27, 3), (-33, 12), (-22, 7)], GOLD_HI, GOLD_LO, (-32, 4), (-24, 12), edge=(90, 50, 0), edge_w=0.6)
    line(d, [(-3, -1), (-34, -13)], 0.9, (255, 255, 255), 0.85)
    return sil, d, fantasmas


def variante_c():
    shield = [(0, 0), (-58, -25), (-82, -11), (-82, 13), (-58, 25)]
    panel = [(-9, 0), (-54, -18), (-72, -8), (-72, 9), (-54, 18)]
    gem_up = [(-24, 0), (-44, -13), (-56, 0)]
    gem_lo = [(-24, 0), (-56, 0), (-44, 13)]
    gem_rt = [(-24, 0), (-44, -13), (-44, 13)]
    fl = [(-98, 0), (-106, -6), (-114, 0), (-106, 6)]
    sil = [mask(shield), mask(fl)]
    d = new()
    ring(d, sil[0], 1.5, NAVY, 0.95)
    ring(d, sil[1], 1.4, NAVY, 0.95)
    gradient(d, sil[0], BLUE_LO, CYAN, (-70, 24), (-8, -18))
    rim(d, sil[0], 1.6, RIM, 0.95)
    mp = mask(panel)
    ring(d, mp, 0.8, NAVY, 0.8)
    gradient(d, mp, (14, 40, 130), (34, 96, 220), (-74, 20), (-10, -18))
    rim(d, mp, 0.8, BLUE_HI, 0.7)
    facet(d, gem_up, CYAN_HI, CYAN, (-50, -12), (-26, 0), edge=NAVY, edge_w=0.8)
    facet(d, gem_lo, BLUE, (60, 190, 255), (-50, 12), (-26, 0), edge=None)
    facet(d, gem_rt, (150, 245, 255), CYAN, (-26, 0), (-44, 8), edge=None)
    rim(d, mask([(-24, 0), (-44, -13), (-56, 0), (-44, 13)]), 0.9, (220, 252, 255), 0.9)
    facet(d, [(-32, 0), (-40, -5), (-48, 0), (-40, 5)], GOLD_HI, GOLD_LO, (-40, -5), (-40, 5), edge=(90, 50, 0), edge_w=0.6)
    for (x, y) in ((-62, -20), (-62, 20), (-77, 0)):                 # remaches dorados
        facet(d, [(x, y - 3), (x + 3, y), (x, y + 3), (x - 3, y)], GOLD_HI, GOLD_LO, (x, y - 3), (x, y + 3), edge=None)
    facet(d, fl, GOLD_HI, GOLD_LO, (-106, -6), (-106, 6), edge=None)  # rombo flotante detras
    line(d, [(-3, -1), (-54, -22)], 0.9, (255, 255, 255), 0.8)
    return sil, d, []


VARIANTES = {'a': variante_a, 'b': variante_b, 'c': variante_c}
FOTOGRAMAS = 20


def edge_fade():
    """1 en el interior, 0 en el borde del lienzo (el halo no se recorta en seco)."""
    dx = np.minimum(XS, W - XS)
    dy = np.minimum(YS, H - YS)
    return np.clip(np.minimum(dx, dy) / 10.0, 0, 1) ** 1.5


def render(variante, fase=None):
    sil, body, fantasmas = VARIANTES[variante]() if fase is None else VARIANTES[variante](fase)
    union = np.zeros_like(sil[0])
    for m in sil:
        union |= m
    for m, _, _ in fantasmas:
        union |= m
    # halo azul etereo: dos radios (amplio tenue + cercano mas vivo)
    f = union.astype(np.float32)
    g1 = ndimage.gaussian_filter(f, 7 * SS)
    g2 = ndimage.gaussian_filter(f, 2.6 * SS)
    out = new()
    out[..., :3] = GLOW
    respira = 1.0 if fase is None else 1.0 + 0.09 * np.sin(2 * np.pi * fase)      # el halo respira +-9 %
    out[..., 3] = np.clip((g1 * 2.4 + g2 * 1.3) * respira, 0, 0.9) * edge_fade()
    for m, col, al in fantasmas:                                     # estela desvanecida
        paint(out, (~m) & (dist_out(m) <= 1.2), NAVY, al * 0.9)
        paint(out, m, col, al)
        paint(out, m & (dist_in(m) <= 0.8), RIM, al * 0.7)
    over(out, body)
    out[..., 3] *= (XS <= 188.5) * 255.0
    im = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGBA')
    return im.resize((W, H), Image.LANCZOS)


def main_animado(out, n):
    """Tira horizontal de n fotogramas (190 x 110 cada uno) del puntero A en bucle."""
    tira = Image.new('RGBA', (W * n, H), (0, 0, 0, 0))
    for k in range(n):
        tira.paste(render('a', k / n), (k * W, 0))
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    tira.save(out, optimize=True)
    print('guardado', out, tira.size, n, 'fotogramas de', W, 'x', H)


def main(out, variante):
    final = render(variante)
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    final.save(out, optimize=True)
    a = np.array(final)[..., 3]
    ys, xs = np.where(a > 128)
    borde = (int(a[:2].max()), int(a[:, :2].max()), int(a[-2:].max()), int(a[:, -2:].max()))
    print('guardado', out, final.size, 'variante', variante, 'bbox opaco x %d-%d y %d-%d' % (xs.min(), xs.max(), ys.min(), ys.max()),
          'alfa max en bordes (sup, izq, inf, der):', borde)


if __name__ == '__main__':
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
    ap = argparse.ArgumentParser(description='Genera el cursor de TRIKA (190x110, punta en 187,30).')
    ap.add_argument('--variante', choices=sorted(VARIANTES), default=DEFAULT)
    ap.add_argument('--animado', action='store_true', help='tira de fotogramas img/cursor-anim.png (solo variante a)')
    ap.add_argument('--fotogramas', type=int, default=FOTOGRAMAS, choices=range(16, 25), metavar='16-24')
    ap.add_argument('salida', nargs='?')
    args = ap.parse_args()
    if args.animado:
        main_animado(args.salida or os.path.join(root, 'img', 'cursor-anim.png'), args.fotogramas)
    else:
        main(args.salida or os.path.join(root, 'img', 'cursor.png'), args.variante)
