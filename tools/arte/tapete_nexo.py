#!/usr/bin/env python3
"""Aclara las 4 baldosas Nexo (esquinas) del tapete del tablero.

A partir de img/board-mat-original.jpg (tapete original, intacto) genera img/board-mat.jpg:
las baldosas de las esquinas (casillas Nexo, sin elemento) pasan de piedra gris oscuro a piedra clara gris hueso, conservando
el relieve y los grabados del original (se reescala la luminancia respecto de la media local de la baldosa
y se tiñe con el color objetivo; no es un relleno plano). Se recorta a la forma exacta de la baldosa
(rectángulo de esquinas redondeadas, antialias) y con un margen interior que deja intacto el borde dorado
y el resto de baldosas.

Geometría (idéntica a tools/arte/generar_arte.js, FX.TILE/FX.TILE_RADIUS de js/grafica/fx.js y fitBoardMat de js/juego/main.js):
  imagen 2880 x 1680; la cuadrícula ocupa el 80 % de la altura: GRID = 0,8 * H, P = GRID / 4,
  esquina superior izquierda (X0, Y0) = ((W - GRID) / 2, (H - GRID) / 2); la baldosa (fila, col) está
  centrada en (X0 + (col + 0,5) P, Y0 + (fila + 0,5) P), lado T = 0,93 P y radio de esquina 0,06 P.

Uso (desde cualquier carpeta; requiere pillow y numpy):
  python3 tools/arte/tapete_nexo.py                     # variante "suave" (piedra clara gris hueso; la única variante) -> img/board-mat.jpg
  python3 tools/arte/tapete_nexo.py --color E8DFCC --ganancia 0.9 --contraste 0.8   # a medida
Para volver al tapete original: copiar img/board-mat-original.jpg sobre img/board-mat.jpg.
"""
import argparse
import os
import numpy as np
from PIL import Image

RAIZ = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
CELDAS = 4
TILE, TILE_RADIUS = 0.93, 0.06
NEXO = [(0, 0), (0, 3), (3, 0), (3, 3)]          # (fila, columna): casillas 1, 4, 13, 16
# color objetivo, ganancia (escala del color) y contraste del relieve (1 = el original; menor = piedra más lisa).
# La variante "hueso" (blanco hueso pleno, ganancia 0,95) se ELIMINÓ el 13-nov-2026 por decisión del usuario; para probar otro tono: --color / --ganancia / --contraste
VARIANTES = {
    "suave": ("E8DFCC", 0.66, 0.85),
}
MARGEN = 2.6   # px: el borde dorado del bisel (línea de 2,4 px centrada en el borde) queda fuera de la máscara


def mascara(w, h, x0, y0, t, r, margen):
    """Máscara 0..1 (antialias 4x) de un rectángulo redondeado recortado `margen` px por cada lado."""
    s = 4
    ys, xs = np.mgrid[0:h * s, 0:w * s]
    px, py = (xs + 0.5) / s, (ys + 0.5) / s
    x1, y1, x2, y2 = x0 + margen, y0 + margen, x0 + t - margen, y0 + t - margen
    rr = max(r - margen, 0.5)
    qx = np.maximum(np.maximum(x1 + rr - px, px - (x2 - rr)), 0)
    qy = np.maximum(np.maximum(y1 + rr - py, py - (y2 - rr)), 0)
    dentro = (px >= x1) & (px <= x2) & (py >= y1) & (py <= y2) & (qx * qx + qy * qy <= rr * rr)
    return dentro.reshape(h, s, w, s).mean(axis=(1, 3))


def aclarar(rgb, mask, color, ganancia, contraste):
    lum = rgb.mean(axis=2)
    ref = (lum * mask).sum() / mask.sum()                       # luminancia media de la baldosa
    rel = lum / max(ref, 1e-6)                                  # relieve: 1 = piedra media, <1 grabado/sombra, >1 luz
    rel = np.clip(1.0 + contraste * (rel - 1.0), 0.25, 1.10)
    claro = np.array(color, float)[None, None, :] * ganancia * rel[:, :, None]
    # la textura de color del original (matiz violeta) aporta un poco de variación sutil
    crom = rgb / np.maximum(lum[:, :, None], 1.0)
    claro *= 1.0 + 0.25 * (crom - crom.mean(axis=(0, 1)))
    claro = np.clip(claro, 0, 255)
    return rgb * (1 - mask[:, :, None]) + claro * mask[:, :, None]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--entrada", default=os.path.join(RAIZ, "img", "board-mat-original.jpg"))
    ap.add_argument("--out", default=os.path.join(RAIZ, "img", "board-mat.jpg"))
    ap.add_argument("--variante", choices=sorted(VARIANTES), default="suave")
    ap.add_argument("--color", help="color objetivo hex (p. ej. E8DFCC)")
    ap.add_argument("--ganancia", type=float)
    ap.add_argument("--contraste", type=float)
    ap.add_argument("--calidad", type=int, default=95)
    a = ap.parse_args()
    col, gan, con = VARIANTES[a.variante]
    col = a.color or col
    gan = a.ganancia if a.ganancia is not None else gan
    con = a.contraste if a.contraste is not None else con
    color = tuple(int(col[i:i + 2], 16) for i in (0, 2, 4))

    img = Image.open(a.entrada).convert("RGB")
    W, H = img.size
    arr = np.asarray(img).astype(np.float64)
    grid = H * 0.8
    P = grid / CELDAS
    X0, Y0 = (W - grid) / 2, (H - grid) / 2
    T, R = P * TILE, P * TILE_RADIUS
    for fila, colu in NEXO:
        cx, cy = X0 + (colu + 0.5) * P, Y0 + (fila + 0.5) * P
        bx, by = int(np.floor(cx - T / 2)) - 2, int(np.floor(cy - T / 2)) - 2
        n = int(np.ceil(T)) + 5
        m = mascara(n, n, cx - T / 2 - bx, cy - T / 2 - by, T, R, MARGEN)
        sub = arr[by:by + n, bx:bx + n]
        arr[by:by + n, bx:bx + n] = aclarar(sub, m, color, gan, con)
    out = Image.fromarray(np.clip(arr + 0.5, 0, 255).astype(np.uint8))
    out.save(a.out, quality=a.calidad, subsampling=0, optimize=True)
    print("%s: variante %s color #%s ganancia %.2f contraste %.2f -> %s" % (os.path.basename(a.entrada), a.variante, col, gan, con, a.out))


if __name__ == "__main__":
    main()
