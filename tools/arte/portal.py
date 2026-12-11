"""Genera img/portal.png: el agujero negro del cuadro "Destierro" (cuadros apilados en una columna, bucle perfecto).
Requiere: pip install pillow numpy      Uso: python tools/arte/portal.py
"""
import math, os
import numpy as np
from PIL import Image

F = 160      # tamaño de cada cuadro
S = 3        # supermuestreo
N = 32       # cuadros por ciclo
K = 3        # brazos de la espiral (el bucle gira 1/K de vuelta)

def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

def render(frame):
    w = F * S
    ys, xs = np.mgrid[0:w, 0:w].astype(np.float32)
    X = (xs + 0.5) / S - F / 2; Y = (ys + 0.5) / S - F / 2
    r = np.sqrt(X * X + Y * Y) + 1e-6
    ang = np.arctan2(Y, X)
    phi = 2 * math.pi * frame / N                      # una vuelta de 2π del patrón = 1/K de vuelta real
    Rh, Ro = 17.0, 72.0                                # horizonte de sucesos y borde del disco
    # espiral logarítmica que gira y "se traga" hacia el centro
    arms = 0.5 + 0.5 * np.cos(K * (ang + 3.2 * np.log(r / Rh)) - phi)
    arms2 = 0.5 + 0.5 * np.cos(2 * K * (ang + 2.1 * np.log(r / Rh)) - 2 * phi + 1.3)
    env = smooth(Rh * 0.95, Rh * 1.9, r) * (1 - smooth(Ro * 0.55, Ro, r))
    inten = env * (0.28 + 0.62 * arms ** 2 + 0.22 * arms2)
    q = np.clip((r - Rh) / (Ro - Rh), 0, 1)
    # color según el radio: casi blanco junto al horizonte, magenta, violeta y azul hacia afuera
    c_hot = np.array([255, 225, 255]); c_mag = np.array([220, 70, 255]); c_vio = np.array([110, 40, 220]); c_blue = np.array([40, 60, 200])
    def lerp(a, b, t): return a[None, None, :] * (1 - t[..., None]) + b[None, None, :] * t[..., None]
    col = np.where((q < 0.18)[..., None], lerp(c_hot, c_mag, q / 0.18),
          np.where((q < 0.55)[..., None], lerp(c_mag, c_vio, (q - 0.18) / 0.37), lerp(c_vio, c_blue, (q - 0.55) / 0.45)))
    a = np.clip(inten * 1.25, 0, 1)
    # halo exterior suave
    halo = 0.35 * np.exp(-((r - Ro * 0.8) / (Ro * 0.22)) ** 2) * (1 - smooth(Ro * 0.98, F / 2 - 1, r)) * (0.85 + 0.15 * math.sin(phi))
    rgb = col * a[..., None] + np.array([120, 50, 230])[None, None, :] * halo[..., None] * (1 - a[..., None])
    alpha = a + halo * (1 - a)
    # partículas que caen en espiral hacia el centro (fase periódica: bucle perfecto)
    for j in range(12):
        p = ((frame / N) + j / 12.0) % 1.0
        rr = Rh + (Ro * 0.95 - Rh) * (1 - p) ** 0.85
        th = j * 2.39996 - 2 * math.pi * 1.2 * p
        px, py = rr * math.cos(th), rr * math.sin(th)
        d2 = (X - px) ** 2 + (Y - py) ** 2
        v = np.exp(-d2 / (2 * (1.3 + 0.8 * (1 - p)) ** 2)) * math.sin(math.pi * p) * 0.95
        rgb = rgb * (1 - v[..., None]) + np.array([255, 235, 255])[None, None, :] * v[..., None]
        alpha = np.clip(alpha + v, 0, 1)
    # anillo de fotones y horizonte negro
    ring = np.exp(-((r - Rh * 1.12) / 1.4) ** 2) * (0.85 + 0.15 * np.cos(ang * 2 - phi))
    rgb = rgb * (1 - ring[..., None]) + np.array([255, 240, 255])[None, None, :] * ring[..., None]
    alpha = np.clip(alpha + ring, 0, 1)
    hole = 1 - smooth(Rh - 1.2, Rh + 0.6, r)
    rgb = rgb * (1 - hole[..., None]); alpha = alpha * (1 - hole) + hole
    # premultiplicado, reducción y desmultiplicado
    pm = np.concatenate([rgb / 255.0 * alpha[..., None], alpha[..., None]], axis=2)
    pm = pm.reshape(F, S, F, S, 4).mean(axis=(1, 3))
    a2 = pm[..., 3:4]
    out = np.where(a2 > 1e-4, pm[..., :3] / np.maximum(a2, 1e-4), 0)
    rgba = np.concatenate([np.clip(out, 0, 1), np.clip(a2, 0, 1)], axis=2)
    return Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), 'RGBA')

if __name__ == '__main__':
    frames = [render(f) for f in range(N)]
    sheet = Image.new('RGBA', (F, F * N), (0, 0, 0, 0))
    for i, f in enumerate(frames): sheet.paste(f, (0, i * F))
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'img', 'portal.png')
    sheet.save(out, optimize=True)
    print(N, 'cuadros', sheet.size, '->', out)
