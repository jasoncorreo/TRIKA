#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
TRIKA — efectos de sonido propios, generados por código.

Nada descargado ni tomado de otros juegos: todo sale de osciladores, tambores, gongs y cuencos de parciales
inarmónicos, colchones de sierras filtradas (cuerdas graves), ruido filtrado, envolventes, barridos de tono
y una reverberación oscura.
Estilo: solemne y místico, de juego de cartas de fantasía: registro grave, golpes con peso, metal y piedra;
sin campanitas agudas ni lluvias de chispas.

La música de fondo (sounds/bgm.mp3) está centrada en Re, con afinación normal (La = 440 Hz). Por eso los
sonidos con altura se apoyan en Re y sus quintas y cuartas (Re, Mi, Sol, La, Do): intervalos abiertos, sin
terceras, que suenan graves y neutros sobre la música. Solo la victoria (Re mayor) y la derrota (Re menor)
usan la tercera.

Uso (desde la carpeta del juego; necesita numpy y scipy):
    python3 tools/sonido/sounds.py --out sounds        genera todos en sounds/: los que usa el JUEGO
    python3 tools/sonido/sounds.py --out sounds PLACE  solo ese (o varios: PLACE CAPTURE)
    python3 tools/sonido/sounds.py                     en tools/sonido/muestras/ (los que lee la página de escucha), para probar
                                                un cambio antes de pasarlo al juego
    python3 tools/sonido/sounds.py --lista             tabla de claves, archivos, duración y nivel (no genera nada)
    python3 tools/sonido/sounds.py --autonoma X.html   además, la página de escucha en un solo archivo (audio incrustado)

Para ajustar un sonido: cambia sus números en SONIDOS (más abajo) y vuelve a generarlo. Cada sonido tiene:
    ms      duración total del archivo; se corta ahí con un fundido
    nivel   volumen en dB respecto a una jugada normal (0); negativo = más suave
    tono    semitonos hacia arriba (+) o hacia abajo (−)
    brillo  1 = normal; menos = más apagado; más = más brillante (BRILLO_GENERAL oscurece o aclara todos a la vez)
    reverb  cantidad de reverberación (0 = seco, 0.15 = ligera, 0.3 = mucha)
    cola    segundos que tarda en apagarse la reverberación
El dibujo de cada sonido (qué notas, qué barridos) está en su función g_... y se puede retocar ahí.

Formato: WAV mono, 44,1 kHz, 16 bits. Sin clics (fundido de entrada y de salida) y sin saturación (pico máximo −1 dBFS).
"""
import argparse
import base64
import json
import os
import sys
import wave
import zlib

import numpy as np
from scipy import signal

SR = 44100

# ----------------------------------------------------------------------------------------------- mezcla
# El nivel de cada sonido se mide como sonoridad: energía con la ponderación K (la del estándar de radio y
# TV, ITU-R BS.1770) en su ventana de 60 ms más fuerte. Con esa misma medida, la música (bgm.mp3 al 60 %,
# como en el juego) está en −26 dB de mediana y −20 dB en sus pasajes fuertes. Una jugada normal (nivel 0)
# queda en NIVEL_REF: con el volumen de efectos del juego (80 %) suena a −27 dB, justo por debajo de la música.
NIVEL_REF = -25.0     # dB (K, 60 ms) del archivo de una jugada normal
NIVEL_GENERAL = 0.0   # súbelo o bájalo para mover TODOS los sonidos a la vez
BRILLO_GENERAL = 0.8  # menos de 1 = todo más oscuro; más de 1 = todo más brillante
PICO_MAXIMO = -1.0    # dBFS

# ----------------------------------------------------------------------------------------------- escala
ESCALA = [2, 4, 7, 9, 12]   # Re, Mi, Sol, La, Do (semitonos desde Do)


def nota(grado, octava=5, tono=0.0):
    """Frecuencia (Hz) de un grado de la escala: nota(0, 3) = Re3, nota(3, 3) = La3, nota(5, 3) = Re4, nota(6, 3) = Mi4."""
    midi = 12 * (octava + 1) + ESCALA[grado % 5] + 12 * (grado // 5) + tono
    return 440.0 * 2 ** ((midi - 69) / 12.0)


# ----------------------------------------------------------------------------------------------- piezas
def muestras(dur):
    return int(round(dur * SR))


def seno(f, dur=None):
    """Seno de frecuencia fija (f número, dur en s) o variable (f = arreglo con la frecuencia de cada muestra)."""
    if np.isscalar(f):
        return np.sin(2 * np.pi * f * np.arange(muestras(dur)) / SR)
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def glis(f0, f1, dur, curva="exp"):
    """Frecuencia que va de f0 a f1 en dur segundos."""
    u = np.linspace(0, 1, muestras(dur), endpoint=False)
    return f0 * (f1 / f0) ** u if curva == "exp" else f0 + (f1 - f0) * u


def decae(dur, tau, ataque=0.002):
    """Envolvente de golpe: sube en `ataque` segundos y se apaga con constante `tau`."""
    n = muestras(dur)
    e = np.exp(-np.arange(n) / SR / tau)
    a = min(muestras(ataque), n)
    if a > 1:
        e[:a] *= 0.5 - 0.5 * np.cos(np.pi * np.arange(a) / a)
    return e


def joroba(dur, pico=0.3, caida=2.0):
    """Envolvente suave: sube hasta `pico` (fracción de la duración) y baja hasta cero."""
    u = np.linspace(0, 1, muestras(dur), endpoint=False)
    sube = np.sin(0.5 * np.pi * np.clip(u / pico, 0, 1)) ** 2
    baja = np.cos(0.5 * np.pi * np.clip((u - pico) / (1 - pico), 0, 1)) ** caida
    return sube * baja


def ruido(n, rng):
    return rng.standard_normal(int(n))


def filtro(x, tipo, fc, orden=2):
    """Filtro fijo: 'lp' pasa bajos, 'hp' pasa altos, 'bp' pasa banda (fc = (desde, hasta))."""
    nombre = {"lp": "lowpass", "hp": "highpass", "bp": "bandpass"}[tipo]
    fc = np.clip(np.asarray(fc, dtype=float), 20, 0.45 * SR)
    return signal.sosfilt(signal.butter(orden, fc, nombre, fs=SR, output="sos"), x)


def svf(x, fc, q=1.0, modo="bp"):
    """Filtro que se mueve (fc = arreglo con la frecuencia de corte de cada muestra): para soplos y barridos."""
    n = len(x)
    g = np.tan(np.pi * np.clip(np.broadcast_to(np.asarray(fc, dtype=float), (n,)), 20, 0.45 * SR) / SR).tolist()
    k = 1.0 / q
    xs = x.tolist()
    out = [0.0] * n
    ic1 = ic2 = 0.0
    for i in range(n):
        gi = g[i]
        a1 = 1.0 / (1.0 + gi * (gi + k))
        a2 = gi * a1
        v3 = xs[i] - ic2
        v1 = a1 * ic1 + a2 * v3
        v2 = ic2 + a2 * ic1 + gi * a2 * v3
        ic1 = 2 * v1 - ic1
        ic2 = 2 * v2 - ic2
        out[i] = k * v1 if modo == "bp" else v2 if modo == "lp" else xs[i] - k * v1 - v2
    return np.array(out)


def poner(destino, x, t0=0.0, ganancia=1.0):
    """Suma x en `destino` a partir del segundo t0 (lo que no cabe se descarta)."""
    i = max(muestras(t0), 0)
    n = min(len(x), len(destino) - i)
    if n > 0:
        destino[i:i + n] += ganancia * x[:n]


# Parciales (frecuencia relativa, fuerza) de cada tipo de campana.
PARCIALES = {
    "cristal": ([1.0, 2.76, 5.40, 8.93], [1.0, 0.42, 0.20, 0.08]),           # barra libre: "ting" limpio
    "copa": ([1.0, 2.32, 4.25, 6.63], [1.0, 0.50, 0.22, 0.09]),              # copa de vidrio: más redondo
    "campana": ([0.5, 1.0, 1.19, 1.5, 2.0, 2.51, 3.0, 4.1], [0.35, 1.0, 0.45, 0.30, 0.50, 0.18, 0.22, 0.10]),
    "madera": ([1.0, 3.98, 9.9], [1.0, 0.30, 0.08]),                         # tecla de madera
    "cuenco": ([1.0, 2.71, 5.15, 8.1], [1.0, 0.55, 0.22, 0.08]),             # cuenco de metal: redondo y largo
    "gong": ([1.0, 1.48, 2.02, 2.67, 3.41, 4.3, 5.1, 6.4], [1.0, 0.6, 0.7, 0.45, 0.4, 0.25, 0.2, 0.1]),   # metal denso
}


def campana(f, dur, tau, brillo=1.0, tipo="cristal", desafina=5.0):
    """Nota de campana: parciales inarmónicos que se apagan antes cuanto más agudos; `desafina` (cents) le da vida."""
    n = muestras(dur)
    t = np.arange(n) / SR
    y = np.zeros(n)
    ratios, fuerzas = PARCIALES[tipo]
    for k, (r, a) in enumerate(zip(ratios, fuerzas)):
        fk = f * r
        if fk > 0.45 * SR:
            continue
        voz = np.sin(2 * np.pi * fk * t)
        if desafina:
            voz = voz + 0.5 * np.sin(2 * np.pi * fk * 2 ** (desafina / 1200.0) * t + 1.0)
        y += a * (brillo ** k) * np.exp(-t / (tau / r ** 0.8)) * voz
    a = min(muestras(0.002), n)
    y[:a] *= 0.5 - 0.5 * np.cos(np.pi * np.arange(a) / a)
    return y


def fm(f, dur, razon, indice, tau_indice, tau):
    """Campana de FM: el timbre empieza rico (índice alto) y se va limpiando."""
    n = muestras(dur)
    t = np.arange(n) / SR
    y = np.sin(2 * np.pi * f * t + indice * np.exp(-t / tau_indice) * np.sin(2 * np.pi * f * razon * t))
    return y * decae(dur, tau, 0.003)


def destellos(dur, cuantos, rng, N, octavas=(6, 7), sube=False):
    """Lluvia de chispas: notas muy cortas y agudas de la escala."""
    y = np.zeros(muestras(dur))
    for i in range(cuantos):
        t0 = (i / cuantos) * dur * 0.8 if sube else rng.uniform(0, dur * 0.7)
        f = N(int(rng.integers(0, 5)), int(rng.integers(octavas[0], octavas[1] + 1)))
        tau = rng.uniform(0.018, 0.05)
        poner(y, campana(f, min(6 * tau, dur - t0), tau, 0.6, "cristal", 0), t0, rng.uniform(0.4, 1.0))
    return y


def gota(f0, f1, dur, tau):
    """Gota o burbuja: un seno que sube de tono muy rápido."""
    return seno(glis(f0, f1, dur, "lin")) * decae(dur, tau, 0.002)


def sierra(f, dur, armonicos=16, cents=0.0):
    """Diente de sierra sin aspereza (suma de pocos armónicos): la materia de los colchones. f puede ser un
    número o un arreglo (tono que cambia)."""
    n = muestras(dur)
    f = np.broadcast_to(np.asarray(f, dtype=float) * 2 ** (cents / 1200.0), (n,))
    fase = 2 * np.pi * np.cumsum(f) / SR
    tope = float(f.max())
    y = np.zeros(n)
    for k in range(1, armonicos + 1):
        if k * tope > 0.4 * SR:
            break
        y += np.sin(k * fase + 0.7 * k) / k
    return y


def colchon(frecs, dur, sube=0.3, brillo=1.0, abre=(300, 1800), desde=0.0):
    """Colchón oscuro (cuerdas graves, metales o coro lejano): por cada nota, tres sierras apenas desafinadas,
    por un filtro que va de abre[0] a abre[1] Hz. "sube" = en qué fracción de la duración llega al máximo.
    "desde" = semitonos desde los que entra la nota (−7 = sube una quinta de un tirón, como un metal)."""
    n = muestras(dur)
    u = np.linspace(0, 1, n, endpoint=False)
    curva = 2 ** (desde / 12.0 * np.clip(1 - u / 0.5, 0, 1) ** 2) if desde else 1.0
    y = np.zeros(n)
    for f in frecs:
        for cents in (-7, 0, 6):
            y += sierra(f * curva, dur, 16, cents)
    y = svf(y, glis(abre[0], abre[1] * brillo, dur), 0.7, "lp")
    return y * joroba(dur, sube, 1.5) / (3.0 * len(frecs))


def metales(frecs, dur, abre=(900, 3600), desde=0.0, mordida=1.2):
    """Acorde de metales que estalla: un colchón de ataque rápido con "mordida" (realce por encima de 1 kHz),
    que es lo que hace que un acorde grave suene brillante y emocione."""
    y = colchon(frecs, dur, 0.05, 1.0, abre, desde)
    return y + mordida * filtro(y, "hp", 1000)


def tambor(f, dur, tau=0.09, golpe=0.5, rng=None):
    """Tambor grave (tipo timbal o taiko): el parche baja de tono al golpearlo. Lleva armónicos para que se
    oiga también en altavoces pequeños; "golpe" = cuánto ruido de baqueta."""
    n = muestras(dur)
    fr = np.full(n, float(f))
    m = min(muestras(0.035), n)
    fr[:m] = glis(f * 1.9, f, 0.035)[:m]
    y = (0.7 * seno(fr) + 0.75 * seno(2 * fr) + 0.45 * seno(3.1 * fr) + 0.2 * seno(4.3 * fr)) * decae(dur, tau, 0.002)
    if rng is not None and golpe > 0:
        y += golpe * filtro(ruido(n, rng), "bp", (150, 1100)) * decae(dur, 0.018, 0.001)
    return y


def papel(dur, rng, f0=2200, f1=4200, q=1.0):
    """Roce de carta: ruido por un filtro que se mueve, con grano irregular."""
    n = muestras(dur)
    grano = 0.7 + 0.3 * np.clip(filtro(ruido(n, rng), "lp", 90) * 8, -1, 1)
    return svf(ruido(n, rng), glis(f0 * 0.8, f1 * 0.8, dur), q) * joroba(dur, 0.45, 1.5) * grano


def subida(dur, rng, f0=300, f1=4500, tono=None):
    """Subida de tensión: aire (y un tono, si se da) que sube y crece hasta cortarse justo antes del golpe."""
    n = muestras(dur)
    u = np.linspace(0, 1, n, endpoint=False)
    y = svf(ruido(n, rng), glis(f0, f1, dur), 2.5) * u ** 2
    if tono:
        y += 0.6 * (seno(glis(tono, tono * 2, dur)) + 0.4 * seno(glis(tono * 1.5, tono * 3, dur))) * u ** 2.5
    y[-muestras(0.004):] *= np.linspace(1, 0, muestras(0.004))
    return y


def filo(dur, rng, f=1500.0, tau=0.07):
    """Filo de metal: parciales densos y agudos que se apagan rápido, con un roce al atacar (acero, no campanita)."""
    y = campana(f, dur, tau, 0.9, "gong", 9) + 0.5 * campana(f * 1.37, dur, tau * 0.8, 0.9, "gong", 9)
    m = min(muestras(0.03), len(y))
    y[:m] += 0.8 * (filtro(ruido(m, rng), "hp", 3500) * decae(0.03, 0.008, 0.0005))[:m]
    return y


def platillo(dur, rng, tau=0.2):
    """Platillo lejano: ruido agudo que se apaga despacio; da aire y energía a los grandes golpes."""
    y = filtro(ruido(muestras(dur), rng), "bp", (3500, 9000)) * decae(dur, tau, 0.004)
    m = len(y) // 3
    y[-m:] *= 0.5 + 0.5 * np.cos(np.pi * np.arange(m) / m)      # se apaga del todo, sin corte
    return y


def reverb(x, mezcla, cola, semilla=7, brillo=2400.0):
    """Reverberación oscura: la señal pasa por una cola de ruido que se apaga (sala grande de piedra)."""
    if mezcla <= 0:
        return x
    rng = np.random.default_rng(semilla)
    n = muestras(cola)
    t = np.arange(n) / SR
    ir = rng.standard_normal(n) * np.exp(-6.9 * t / cola)
    a = muestras(0.006)
    ir[:a] *= np.linspace(0, 1, a)
    ir = filtro(filtro(ir, "lp", brillo), "hp", 300)
    ir /= np.sqrt(np.sum(ir ** 2))
    y = mezcla * signal.fftconvolve(x, ir)
    y[:len(x)] += x
    return y


# ----------------------------------------------------------------------------------------------- sonidos
# Cada función dibuja un sonido. p = sus parámetros (SONIDOS), N(grado, octava) = nota de la escala (ya con
# su `tono`), rng = azar con semilla fija (el mismo archivo cada vez).
#
# Carácter: solemne. Registro grave y medio, tambores con peso, gongs y cuencos en lugar de campanitas,
# colchones oscuros (cuerdas graves / coro lejano), roce de carta y golpe de piedra para la interfaz.
# Sin lluvias de chispas ni arpegios agudos.

def _toque(f, dur, rng, brillo=1.0):
    """Toque apagado, como una ficha de piedra sobre la mesa: sin nota de campana."""
    x = seno(glis(f * 1.3, f, dur)) * decae(dur, dur * 0.16, 0.0008)
    x += 0.45 * filtro(ruido(muestras(dur), rng), "bp", (1100, 3000 * brillo)) * decae(dur, dur * 0.07, 0.0005)
    return x


def g_select(p, N, rng):
    # mover el cursor: un toque apagado y corto; suena muchísimo, así que es mínimo
    return _toque(520, 0.045, rng, p["brillo"])


def g_back(p, N, rng):
    # atrás: dos toques apagados que bajan
    y = np.zeros(muestras(0.10))
    poner(y, _toque(560, 0.05, rng, p["brillo"]), 0.0)
    poner(y, _toque(400, 0.055, rng, p["brillo"]), 0.04, 0.9)
    return y


def g_invalid(p, N, rng):
    # golpe sordo y grave con dos notas pegadas (segunda menor): "no se puede", sin ser estridente
    dur = 0.12
    f1 = glis(N(3, 3), N(3, 3) * 0.93, dur)          # La3 que cae un poco
    f2 = f1 * 2 ** (1 / 12.0)
    cuerpo = lambda f: seno(f) + 0.6 * seno(2 * f) + 0.45 * seno(3 * f) + 0.2 * seno(5 * f)
    x = (cuerpo(f1) + 0.9 * cuerpo(f2)) * decae(dur, 0.030, 0.003)
    x += 0.6 * filtro(ruido(muestras(dur), rng), "bp", (200, 900)) * decae(dur, 0.012, 0.001)
    return filtro(x, "lp", 1800 * p["brillo"])


def g_card(p, N, rng):
    # reparto: solo el roce de la carta al salir
    dur = 0.085
    return svf(ruido(muestras(dur), rng) * decae(dur, 0.016, 0.003), glis(5200, 2200 * p["brillo"], dur), 1.1)


def g_place(p, N, rng):
    # la carta se desliza y cae con peso sobre la losa; debajo resuena un cuenco grave (Re3 y La3)
    b = p["brillo"]
    y = np.zeros(muestras(0.32))
    poner(y, papel(0.07, rng, 3000, 1500), 0.0, 0.3)
    poner(y, tambor(80, 0.22, 0.06, 0.7, rng), 0.045, 0.8)
    poner(y, filtro(ruido(muestras(0.03), rng), "bp", (300, 1500)) * decae(0.03, 0.007, 0.0005), 0.045, 0.6)
    poner(y, campana(N(0, 3), 0.27, 0.09, 0.6 * b, "cuenco", 4), 0.05, 0.5)
    poner(y, campana(N(3, 3), 0.27, 0.08, 0.55 * b, "cuenco", 4), 0.05, 0.3)
    return y


def g_capture(p, N, rng):
    # la carta gira (soplo) y golpea: tambor y un choque de metal oscuro (Re4 con su quinta)
    b = p["brillo"]
    y = np.zeros(muestras(0.40))
    d = 0.17
    poner(y, svf(ruido(muestras(d), rng), glis(400, 2600, d), 2.0) * joroba(d, 0.6), 0.0, 0.8)
    poner(y, tambor(82, 0.2, 0.05, 0.4, rng), 0.15, 0.7)
    poner(y, campana(N(0, 4), 0.25, 0.09, 0.7 * b, "gong", 6), 0.155, 0.4)
    poner(y, campana(N(3, 4), 0.25, 0.08, 0.6 * b, "gong", 6), 0.155, 0.22)
    return y


def g_line(p, N, rng):
    # la línea se sella: la tensión sube un instante, doble golpe de tambor y un acorde de metales que estalla
    # (Re y La en cuatro octavas) con filo de acero y platillo
    b = p["brillo"]
    y = np.zeros(muestras(0.62))
    poner(y, subida(0.12, rng, 300, 4000, N(0, 3)), 0.0, 0.4)
    poner(y, tambor(80, 0.12, 0.04, 0.7, rng), 0.06, 0.55)
    t0 = 0.12
    poner(y, tambor(62, 0.35, 0.10, 0.8, rng), t0, 0.9)
    poner(y, campana(N(0, 3), 0.5, 0.22, 0.6 * b, "gong", 6), t0, 0.5)
    poner(y, metales([N(0, 2), N(0, 3), N(3, 3), N(5, 3), N(8, 3), N(10, 3)], 0.5, (900, 4200)), t0, 1.0)
    poner(y, filo(0.3, rng, 1320, 0.07), t0, 0.4)
    poner(y, platillo(0.45, rng, 0.14), t0, 0.3)
    return y


def g_plus(p, N, rng):
    # "¡más!": 0,2 s después de LINE entra un segundo acorde de metales una quinta arriba (La y Mi), que llega
    # desde abajo de un tirón, con su golpe y su filo
    b = p["brillo"]
    y = np.zeros(muestras(0.52))
    poner(y, tambor(86, 0.2, 0.06, 0.7, rng), 0.0, 0.8)
    poner(y, metales([N(3, 2), N(3, 3), N(6, 3), N(8, 3), N(11, 3)], 0.5, (1000, 4600), desde=-2), 0.0, 1.0)
    poner(y, campana(N(3, 4), 0.5, 0.17, 0.6 * b, "cuenco", 5), 0.0, 0.3)
    poner(y, filo(0.28, rng, 1760, 0.06), 0.0, 0.4)
    poner(y, platillo(0.4, rng, 0.12), 0.0, 0.28)
    return y


def g_elemental(p, N, rng):
    # los elementos se desatan: el viento sube en remolino, el coro crece temblando y todo estalla en un golpe
    b = p["brillo"]
    y = np.zeros(muestras(0.78))
    d = 0.42
    n = muestras(d)
    u = np.linspace(0, 1, n, endpoint=False)
    fc = glis(350, 3200, d) * (1 + 0.25 * np.sin(2 * np.pi * 9 * u * d))
    poner(y, svf(ruido(n, rng), fc, 3.0) * u ** 1.5, 0.0, 0.6)
    coro = colchon([N(0, 3), N(3, 3), N(6, 3)], d, 0.9, b, (300, 2200))
    coro *= 1 + 0.3 * np.sin(2 * np.pi * 8 * u * d)
    coro[-muestras(0.004):] *= np.linspace(1, 0, muestras(0.004))
    poner(y, coro, 0.0, 0.8)
    t0 = d
    poner(y, tambor(60, 0.35, 0.10, 0.8, rng), t0, 0.9)
    poner(y, metales([N(0, 2), N(0, 3), N(3, 3), N(6, 3), N(8, 3)], 0.36, (1000, 4400)), t0, 1.0)
    poner(y, campana(N(0, 3), 0.36, 0.2, 0.6 * b, "gong", 6), t0, 0.4)
    d2 = 0.25
    poner(y, svf(ruido(muestras(d2), rng), glis(5000, 800, d2), 1.5) * joroba(d2, 0.05, 2.0), t0, 0.3)
    poner(y, platillo(0.36, rng, 0.14), t0, 0.35)
    return y


def g_super(p, N, rng):
    # golpe de poder: tres tambores rápidos que suben, los metales trepan una quinta de un tirón y estallan
    # en un acorde alto (Re y La hasta Re5) con filo de acero
    b = p["brillo"]
    y = np.zeros(muestras(0.72))
    for i, (t0, g) in enumerate([(0.0, 0.6), (0.07, 0.7), (0.14, 0.85)]):
        poner(y, tambor(78 + 9 * i, 0.12, 0.035, 0.7, rng), t0, g)
    poner(y, colchon([N(0, 3), N(3, 3)], 0.24, 0.8, 1.0, (400, 2600), desde=-7), 0.0, 0.8)
    t0 = 0.24
    poner(y, tambor(60, 0.4, 0.11, 0.8, rng), t0, 0.9)
    poner(y, metales([N(0, 3), N(3, 3), N(5, 3), N(8, 3), N(10, 3)], 0.48, (1200, 5000)), t0, 1.0)
    poner(y, campana(N(0, 3), 0.48, 0.2, 0.6 * b, "gong", 6), t0, 0.4)
    poner(y, filo(0.3, rng, 1470, 0.07), t0, 0.45)
    poner(y, platillo(0.45, rng, 0.16), t0, 0.35)
    return y


def g_combo(p, N, rng):
    # adrenalina: un redoble que se acelera y sube mientras crece la tensión, y estalla el gran golpe: tambor,
    # gong, metales a pleno (de Re2 a Re5) y platillo; un segundo golpe lo remata
    b = p["brillo"]
    y = np.zeros(muestras(1.25))
    t, paso, i = 0.0, 0.085, 0
    while t < 0.39:
        poner(y, tambor(64 + 5 * i, 0.12, 0.035, 0.7, rng), t, min(0.4 + 0.07 * i, 0.9))
        t += paso
        paso = max(paso * 0.82, 0.03)
        i += 1
    poner(y, subida(0.41, rng, 250, 5000, N(0, 3)), 0.0, 0.45)
    t0 = 0.42
    poner(y, tambor(55, 0.6, 0.16, 0.9, rng), t0, 1.0)
    poner(y, campana(N(0, 3), 0.8, 0.40, 0.65 * b, "gong", 7), t0, 0.6)
    poner(y, metales([N(0, 2), N(0, 3), N(3, 3), N(5, 3), N(6, 3), N(8, 3), N(10, 3)], 0.8, (1200, 5200)), t0, 1.1)
    poner(y, filo(0.35, rng, 1320, 0.08), t0, 0.4)
    poner(y, platillo(0.8, rng, 0.3), t0, 0.45)
    poner(y, tambor(62, 0.4, 0.12, 0.8, rng), t0 + 0.32, 0.7)
    poner(y, metales([N(0, 3), N(3, 3), N(5, 3), N(8, 3)], 0.45, (1000, 3600)), t0 + 0.32, 0.6)
    return y


def g_full(p, N, rng):
    # tablero lleno: gran gong con tambor profundo, metales graves con séptima (Re, La, Do), platillo y un
    # barrido de aire que cae
    b = p["brillo"]
    y = np.zeros(muestras(0.62))
    poner(y, tambor(58, 0.5, 0.16, 0.8, rng), 0.0, 0.8)
    poner(y, campana(N(0, 3), 0.6, 0.25, 0.8 * b, "gong", 7), 0.0, 0.8)
    poner(y, colchon([N(0, 2), N(0, 3), N(3, 3), N(4, 3)], 0.55, 0.06, 1.0, (500, 2400)), 0.0, 0.7)
    d = 0.45
    poner(y, svf(ruido(muestras(d), rng), glis(6000, 500, d), 1.5) * joroba(d, 0.12, 2.0), 0.0, 0.3)
    poner(y, platillo(0.5, rng, 0.2), 0.0, 0.12)
    return y


def g_sacrifice(p, N, rng):
    # el portal se traga la carta: tono y soplo que caen en espiral desde La4 y un "glup" grave al cerrarse
    y = np.zeros(muestras(0.54))
    d = 0.43
    n = muestras(d)
    u = np.linspace(0, 1, n, endpoint=False)
    f = glis(N(3, 4) * 1.1, N(0, 2) * 1.2, d) * (1 + 0.02 * (0.2 + u) * np.sin(2 * np.pi * (9 + 7 * u) * u * d))
    poner(y, (seno(f) + 0.5 * seno(1.5 * f) + 0.3 * seno(2 * f)) * joroba(d, 0.25, 1.2), 0.0, 0.5)
    poner(y, svf(ruido(n, rng), glis(4200 * p["brillo"], 220, d), 3.5) * joroba(d, 0.3, 1.5), 0.0, 0.6)
    poner(y, tambor(52, 0.12, 0.035, 0.3, rng), 0.41, 0.7)
    return y


def g_banish(p, N, rng):
    # destierro sin maná: una nota fría (La4) que se entrecorta y se deshace en polvo; sin golpe ni premio
    y = np.zeros(muestras(0.38))
    d = 0.34
    n = muestras(d)
    u = np.linspace(0, 1, n, endpoint=False)
    f = N(3, 4) * (1 - 0.08 * u)
    x = (seno(f) + seno(f * 2 ** (-35 / 1200.0)) + 0.4 * seno(f * 2.41) + 0.3 * seno(f * 0.5)) * np.exp(-4.5 * u)
    pasos = int(d * 90) + 2
    abierta = (rng.random(pasos) > 0.25 + 0.6 * np.linspace(0, 1, pasos)).astype(float)
    puerta = np.repeat(abierta, SR // 90 + 1)[:n]
    puerta = np.convolve(puerta, np.hanning(muestras(0.003)) / np.hanning(muestras(0.003)).sum(), mode="same")
    polvo = filtro(ruido(n, rng), "hp", 3500 * p["brillo"]) * np.exp(-6 * u) * puerta
    poner(y, x * (0.35 + 0.65 * puerta) * joroba(d, 0.02, 1.0), 0.0, 0.5)
    poner(y, polvo, 0.0, 0.3)
    return y


def g_damage(p, N, rng):
    # golpe a la vida: tambor seco, un chasquido y un acorde grave disonante que se cierra
    b = p["brillo"]
    y = np.zeros(muestras(0.33))
    poner(y, tambor(75, 0.3, 0.07, 0.9, rng), 0.0, 0.8)
    poner(y, filtro(ruido(muestras(0.035), rng), "hp", 1800) * decae(0.035, 0.008, 0.0005), 0.0, 0.5)
    poner(y, colchon([N(0, 3), N(0, 3) * 2 ** (1 / 12.0)], 0.28, 0.03, b, (1400, 500)), 0.005, 0.7)
    return y


def g_mana(p, N, rng):
    # el maná fluye al orbe: las cuerdas se abren y dos cuencos graves suben una quinta (Re3 → La3), con aire
    b = p["brillo"]
    y = np.zeros(muestras(0.44))
    poner(y, colchon([N(0, 3), N(3, 3)], 0.40, 0.55, b, (300, 2400)), 0.0, 0.5)
    poner(y, campana(N(0, 3), 0.30, 0.10, 0.6 * b, "cuenco", 5), 0.05, 0.4)
    poner(y, campana(N(3, 3), 0.26, 0.11, 0.6 * b, "cuenco", 5), 0.17, 0.45)
    d = 0.36
    poner(y, svf(ruido(muestras(d), rng), glis(800, 3600, d), 2.5) * joroba(d, 0.7, 1.2), 0.0, 0.2)
    return y


def g_draw(p, N, rng):
    # la carta sale del mazo: roce que sube y un toque apagado al llegar a la mano
    y = np.zeros(muestras(0.19))
    poner(y, papel(0.14, rng, 1800, 4200), 0.0, 0.7)
    poner(y, _toque(460, 0.05, rng, p["brillo"]), 0.115, 0.5)
    return y


def g_extra(p, N, rng):
    # carta extra: dos roces y dos toques apagados que suben: "una más"
    y = np.zeros(muestras(0.29))
    poner(y, papel(0.12, rng, 1800, 4000), 0.0, 0.6)
    poner(y, _toque(420, 0.05, rng, p["brillo"]), 0.10, 0.5)
    poner(y, papel(0.10, rng, 2200, 4600), 0.12, 0.5)
    poner(y, _toque(560, 0.06, rng, p["brillo"]), 0.20, 0.55)
    return y


def g_turn(p, N, rng):
    # el orbe cambia de lado: cuerdas huecas (Re3, La3, Re4) que florecen y se apagan, con un cuenco lejano
    b = p["brillo"]
    y = np.zeros(muestras(0.40))
    poner(y, colchon([N(0, 3), N(3, 3), N(5, 3)], 0.36, 0.25, b, (350, 1300)), 0.0, 0.8)
    poner(y, campana(N(0, 4), 0.3, 0.10, 0.5 * b, "cuenco", 5), 0.05, 0.22)
    return y


def g_crystal(p, N, rng):
    # el cristal gira para sortear quién inicia: un zumbido de cuenco que se frena durante 1 s (3 vueltas, como
    # la animación) y un golpe de cuenco y gong cuando se detiene y señala
    b = p["brillo"]
    y = np.zeros(muestras(1.5))
    d = 1.0
    n = muestras(d)
    u = np.linspace(0, 1, n, endpoint=False)
    giro = 2 * np.pi * 3 * (1 - (1 - u) ** 2)
    destello = (0.5 + 0.5 * np.cos(2 * giro)) ** 2          # dos caras del cristal por vuelta
    agudo = 1 + 0.015 * (1 - u)                             # un pelo más agudo mientras gira rápido
    tono = seno(N(0, 3) * agudo) + 0.8 * seno(N(3, 3) * agudo) + 0.5 * seno(N(5, 3) * agudo * 1.003) + 0.25 * seno(N(8, 3) * agudo)
    aire = filtro(ruido(n, rng), "bp", (1000, 4000 * b))
    cuerpo = (0.6 * tono + 0.3 * aire) * destello * (0.45 + 0.55 * (1 - u))
    cuerpo[:muestras(0.02)] *= np.linspace(0, 1, muestras(0.02))
    poner(y, cuerpo, 0.0, 0.8)
    poner(y, tambor(60, 0.25, 0.07, 0.4, rng), 1.0, 0.5)
    poner(y, campana(N(0, 4), 0.5, 0.20, 0.7 * b, "cuenco", 6), 1.0, 0.6)
    poner(y, campana(N(3, 4), 0.5, 0.18, 0.65 * b, "cuenco", 6), 1.01, 0.4)
    poner(y, campana(N(0, 3), 0.5, 0.22, 0.6 * b, "gong", 6), 1.0, 0.3)
    return y


def g_start(p, N, rng):
    # empieza la partida: tambor de guerra, gong y cuerdas graves en quintas (Re3, La3, Re4)
    b = p["brillo"]
    y = np.zeros(muestras(0.62))
    poner(y, tambor(60, 0.5, 0.13, 0.8, rng), 0.0, 0.8)
    poner(y, campana(N(0, 3), 0.5, 0.22, 0.7 * b, "gong", 6), 0.0, 0.4)
    poner(y, colchon([N(0, 3), N(3, 3), N(5, 3)], 0.6, 0.12, b, (500, 2400)), 0.0, 0.8)
    poner(y, campana(N(3, 4), 0.5, 0.18, 0.6 * b, "cuenco", 5), 0.06, 0.2)
    return y


def g_win(p, N, rng):
    # victoria: dos golpes de timbal, las cuerdas crecen en suspenso (Re, Sol, La) y resuelven en Re mayor con gong
    b = p["brillo"]
    y = np.zeros(muestras(1.48))
    poner(y, tambor(73, 0.25, 0.07, 0.5, rng), 0.0, 0.6)
    poner(y, tambor(73, 0.25, 0.07, 0.5, rng), 0.16, 0.7)
    poner(y, colchon([N(0, 3), N(2, 3), N(3, 3)], 0.42, 0.5, b, (400, 1800)), 0.0, 0.6)
    t0 = 0.34
    tercera = 2 ** (4 / 12.0)
    poner(y, tambor(60, 0.6, 0.16, 0.8, rng), t0, 0.8)
    poner(y, metales([N(0, 2), N(0, 3), N(0, 3) * tercera, N(3, 3), N(5, 3), N(5, 3) * tercera, N(8, 3)], 1.1, (1000, 4200), 0.0, 0.9), t0, 1.0)
    poner(y, platillo(0.9, rng, 0.35), t0, 0.35)
    poner(y, campana(N(0, 3), 1.0, 0.45, 0.75 * b, "gong", 6), t0, 0.45)
    poner(y, campana(N(5, 4), 0.9, 0.35, 0.6 * b, "cuenco", 6), t0 + 0.02, 0.2)
    poner(y, campana(N(8, 4), 0.9, 0.32, 0.55 * b, "cuenco", 6), t0 + 0.03, 0.12)
    return y


def g_lose(p, N, rng):
    # derrota: cuerdas en Re menor que se cierran, una campana que dobla y el bajo que se hunde
    b = p["brillo"]
    y = np.zeros(muestras(1.38))
    menor = 2 ** (3 / 12.0)
    poner(y, colchon([N(0, 3), N(0, 3) * menor, N(3, 3)], 0.75, 0.15, b, (1500, 500)), 0.0, 0.7)
    poner(y, campana(N(0, 3), 0.7, 0.30, 0.5 * b, "campana"), 0.0, 0.4)
    t0, d = 0.68, 0.68
    u = np.linspace(0, 1, muestras(d), endpoint=False)
    cae = 2 ** (-0.5 * u / 12.0)
    grave = 0.5 * seno(N(0, 2) * cae) + 0.6 * seno(N(3, 2) * cae) + seno(N(0, 3) * cae) + 0.5 * seno(N(0, 3) * menor * cae) + 0.4 * seno(N(3, 3) * cae)
    poner(y, grave * joroba(d, 0.12, 1.4), t0, 0.35)
    poner(y, tambor(58, 0.5, 0.15, 0.6, rng), t0, 0.6)
    poner(y, campana(N(0, 3), 0.68, 0.30, 0.45 * b, "campana"), t0, 0.4)
    return filtro(y, "lp", 2600 * b)


def g_tie(p, N, rng):
    # empate: cuerdas en quintas abiertas (Re3, La3, Mi4) y dos cuencos; queda en suspenso, sin resolver
    b = p["brillo"]
    y = np.zeros(muestras(1.12))
    poner(y, colchon([N(0, 3), N(3, 3), N(6, 3)], 1.0, 0.2, b, (500, 1500)), 0.0, 0.7)
    poner(y, campana(N(3, 4), 0.9, 0.30, 0.6 * b, "cuenco", 6), 0.0, 0.4)
    poner(y, campana(N(6, 4), 0.8, 0.28, 0.55 * b, "cuenco", 6), 0.25, 0.3)
    return y


def g_graveyard(p, N, rng):
    # las cartas caen al cementerio: golpe blando y grave con un poco de polvo
    y = np.zeros(muestras(0.27))
    poner(y, seno(glis(110, 62, 0.16)) * decae(0.16, 0.05, 0.002), 0.0, 0.45)
    poner(y, seno(glis(220, 124, 0.12)) * decae(0.12, 0.035, 0.002), 0.0, 0.4)
    d = 0.2
    poner(y, filtro(ruido(muestras(d), rng), "bp", (200, 1400 * p["brillo"])) * joroba(d, 0.15, 2.0), 0.0, 0.7)
    poner(y, campana(N(0, 3), 0.22, 0.06, 0.4, "campana"), 0.005, 0.3)
    return y


def g_ability(p, N, rng):
    # una runa se enciende: el sonido crece "al revés" y se resuelve en una campana oscura (La4) con gong
    b = p["brillo"]
    y = np.zeros(muestras(0.50))
    d = 0.24
    n = muestras(d)
    u = np.linspace(0, 1, n, endpoint=False)
    crece = (seno(N(0, 4), d) + 0.7 * seno(N(3, 4), d) + 0.5 * seno(N(6, 4), d) + 0.25 * ruido(n, rng)) * u ** 2.2
    crece = svf(crece, glis(400, 3500 * b, d), 0.8, "lp")
    crece[-muestras(0.004):] *= np.linspace(1, 0, muestras(0.004))
    poner(y, crece, 0.0, 0.5)
    poner(y, tambor(66, 0.15, 0.04, 0.3, rng), 0.235, 0.4)
    poner(y, fm(N(0, 4), 0.26, 1.41, 2.4 * b, 0.06, 0.09), 0.235, 0.6)
    poner(y, campana(N(0, 3), 0.26, 0.10, 0.7 * b, "gong", 6), 0.24, 0.4)
    return y


# --- opcional: un acento por elemento cuando la carta cae en su casilla afín (+1), y uno apagado si no (−1) ---

def g_fire(p, N, rng):
    # Fuego: llamarada corta que crepita
    d = 0.26
    n = muestras(d)
    chispas = (rng.random(n) < 0.012).astype(float) * rng.uniform(0.3, 1.0, n)
    crepita = np.convolve(chispas, np.exp(-np.arange(muestras(0.004)) / (0.0012 * SR)))[:n]
    x = filtro(ruido(n, rng), "bp", (1200, 6000 * p["brillo"])) * (0.25 + 1.5 * crepita) * joroba(d, 0.2, 1.5)
    llama = svf(ruido(n, rng), glis(250, 1200, d), 1.5) * joroba(d, 0.35, 1.5)
    tono = seno(glis(N(0, 3), N(2, 3), d)) * joroba(d, 0.3, 1.5)
    return 0.55 * x + 0.6 * llama + 0.3 * np.tanh(2 * tono)


def g_water(p, N, rng):
    # Agua: algo cae en agua honda: una gota grave, la salpicadura y la onda que se aleja
    y = np.zeros(muestras(0.29))
    poner(y, gota(230, 520, 0.11, 0.035), 0.0, 0.9)
    d = 0.2
    poner(y, svf(ruido(muestras(d), rng), glis(3800, 900, d), 1.2) * joroba(d, 0.12, 2.0), 0.02, 0.45)
    poner(y, filtro(ruido(muestras(0.25), rng), "lp", 500) * joroba(0.25, 0.3, 1.5), 0.03, 0.35)
    return y


def g_earth(p, N, rng):
    # Tierra: retumbo grave con unas piedrecitas
    y = np.zeros(muestras(0.28))
    d = 0.25
    poner(y, seno(glis(125, 70, d)) * decae(d, 0.08, 0.003), 0.0, 0.4)
    poner(y, seno(glis(250, 140, d)) * decae(d, 0.06, 0.003), 0.0, 0.45)
    poner(y, seno(glis(375, 210, d)) * decae(d, 0.04, 0.003), 0.0, 0.3)
    poner(y, filtro(ruido(muestras(d), rng), "bp", (150, 700)) * joroba(d, 0.15, 1.5), 0.0, 1.0)
    for _ in range(6):
        piedra = filtro(ruido(muestras(0.008), rng), "bp", (400, 1800 * p["brillo"])) * decae(0.008, 0.002, 0.0005)
        poner(y, piedra, rng.uniform(0.02, 0.18), rng.uniform(0.3, 0.6))
    return y


def g_thunder(p, N, rng):
    # Rayo: chasquido eléctrico que salta de tono y un trueno corto debajo
    y = np.zeros(muestras(0.23))
    d = 0.10
    n = muestras(d)
    f = np.repeat(rng.uniform(500, 1900, n // muestras(0.007) + 2), muestras(0.007))[:n]
    sierra_ = sum(seno(k * f) / k for k in range(1, 7))
    poner(y, sierra_ * decae(d, 0.035, 0.0005), 0.0, 0.6)
    poner(y, filtro(ruido(muestras(0.05), rng), "hp", 2500 * p["brillo"]) * decae(0.05, 0.010, 0.0005), 0.0, 0.4)
    poner(y, tambor(70, 0.2, 0.06, 0.9, rng), 0.03, 0.5)
    return y


def g_ice(p, N, rng):
    # Hielo: el hielo cruje y quedan dos notas frías de cristal (La5, Mi6)
    y = np.zeros(muestras(0.25))
    for t0 in (0.0, 0.018, 0.045):
        poner(y, filtro(ruido(muestras(0.012), rng), "bp", (1800, 6500)) * decae(0.012, 0.003, 0.0003), t0, rng.uniform(0.5, 0.9))
    poner(y, campana(N(8, 4), 0.2, 0.05, 0.8 * p["brillo"], "cristal", 6), 0.02, 0.4)
    poner(y, campana(N(6, 5), 0.18, 0.04, 0.8 * p["brillo"], "cristal", 6), 0.06, 0.28)
    return y


def g_wind(p, N, rng):
    # Viento: ráfaga que pasa
    d = 0.30
    n = muestras(d)
    fc = np.concatenate([glis(400, 1900, d * 0.45), glis(1900, 600, d * 0.55)])
    fc = np.pad(fc, (0, max(n - len(fc), 0)), mode="edge")[:n]
    return svf(ruido(n, rng), fc, 3.0) * joroba(d, 0.45, 1.3) + 0.4 * svf(ruido(n, rng), fc * 2.1 * p["brillo"], 5.0) * joroba(d, 0.5, 1.5)


def g_poison(p, N, rng):
    # Veneno: un siseo y un borboteo grave y espeso
    y = np.zeros(muestras(0.29))
    d = 0.26
    poner(y, filtro(ruido(muestras(d), rng), "hp", 2800 * p["brillo"]) * joroba(d, 0.25, 1.5), 0.0, 0.07)
    for t0, f0, g in [(0.02, 150, 0.9), (0.12, 185, 0.7)]:
        poner(y, gota(f0, f0 * 1.6, 0.10, 0.035), t0, g)
    t = np.arange(len(y)) / SR
    y *= 1 + 0.3 * np.sin(2 * np.pi * 31 * t)
    poner(y, colchon([N(0, 3), N(0, 3) * 2 ** (6 / 12.0)], 0.26, 0.3, 1.0, (300, 900)), 0.0, 0.35)   # tritono: enfermizo
    return y


def g_forest(p, N, rng):
    # Bosque: dos golpes de madera (La3, Re4) y hojas que se mueven
    y = np.zeros(muestras(0.27))
    poner(y, campana(N(3, 3), 0.20, 0.05, 0.8 * p["brillo"], "madera", 0), 0.00, 0.7)
    poner(y, campana(N(0, 4), 0.18, 0.045, 0.8 * p["brillo"], "madera", 0), 0.07, 0.4)
    hojas = filtro(ruido(len(y), rng), "hp", 3000)
    mueve = np.zeros(len(y))
    for t0 in (0.03, 0.09, 0.15):
        poner(mueve, joroba(0.045, 0.3, 1.5), t0)
    poner(y, hojas * mueve, 0.0, 0.25)
    return y


def g_mismatch(p, N, rng):
    # casilla de otro elemento (−1): golpe apagado que cae de tono
    d = 0.18
    x = (seno(glis(230, 150, d)) + 0.55 * seno(glis(460, 300, d)) + 0.3 * seno(glis(690, 450, d))) * decae(d, 0.05, 0.003)
    x += 0.4 * filtro(ruido(muestras(d), rng), "bp", (150, 700)) * decae(d, 0.02, 0.001)
    return filtro(x, "lp", 1100 * p["brillo"])


# ---- efectos de la cadena de bonos (escalada por nivel de cadena; los pide js/sonido/sound.js, ver NEW_CHAIN_SOUNDS)
def g_shimmer(p, N, rng, nivel):
    # capa de cadena (nivel 1..8): brillo grave y oscuro que SUBE despacio. No se transpone por semitonos: cada
    # nivel es su propio archivo, con la nota un paso más arriba de la escala (Re3, Mi3, Sol3, La3, Do4, Re4, Mi4,
    # Sol4), más armónicos y más aire cuanto mayor el nivel. Cuerdas/coro que entran desde una cuarta abajo, un
    # sub que sube un semitono, cuencos desafinados que "laten" (brillo) y un soplo de aire que se abre.
    b = p["brillo"]
    d = p["ms"] / 1000.0 * 0.8
    f = N(nivel - 1, 3)
    y = np.zeros(muestras(d))
    t = np.arange(muestras(d)) / SR
    poner(y, colchon([f, f * 1.5], d, 0.6, b, (220, 700 + 190 * nivel), desde=-5), 0.0, 0.8)
    poner(y, 0.35 * seno(glis(f * 0.5 * 0.94, f * 0.5, d)) * joroba(d, 0.5, 1.4), 0.0)
    latido = 1 + 0.22 * np.sin(2 * np.pi * (4.5 + 0.35 * nivel) * t)          # temblor lento: el "brillo"
    cuencos = campana(2 * f, d, 0.40, 0.55 * b, "cuenco", 13) + 0.7 * campana(3 * f, d, 0.32, 0.5 * b, "cuenco", 16)
    if nivel >= 5:
        cuencos += 0.5 * campana(4 * f, d, 0.26, 0.45 * b, "cuenco", 12)       # más luz en los niveles altos
    poner(y, cuencos * latido, 0.04, 0.55)
    poner(y, svf(ruido(muestras(d), rng), glis(450, 1500 + 110 * nivel, d), 3.0) * joroba(d, 0.7, 1.4), 0.0, 0.10 + 0.01 * nivel)
    return y


def g_chain_finale(p, N, rng):
    # remate de cadena: un redoble corto que se acelera y sube (adrenalina), el impacto (tambor profundo + gong
    # grave con trémolo y metales graves con mordida) y, en la cola larga, un coro oscuro que se alza una octava
    b = p["brillo"]
    y = np.zeros(muestras(2.6))
    t, paso, i = 0.0, 0.07, 0
    while t < 0.30:
        poner(y, tambor(62 + 4 * i, 0.10, 0.03, 0.7, rng), t, min(0.55 + 0.09 * i, 1.0))
        t += paso
        paso = max(paso * 0.80, 0.028)
        i += 1
    poner(y, subida(0.33, rng, 250, 4200, N(0, 3)), 0.0, 0.8)
    poner(y, colchon([N(0, 2), N(3, 2), N(0, 3)], 0.33, 0.95, b, (200, 2200), desde=-5), 0.0, 0.8)
    t0 = 0.34
    poner(y, tambor(54, 0.9, 0.20, 1.0, rng), t0, 0.8)
    poner(y, tambor(70, 0.35, 0.09, 0.9, rng), t0, 0.45)
    dg = 2.0
    tt = np.arange(muestras(dg)) / SR
    wobble = 1 + 0.38 * np.exp(-tt / 1.1) * np.sin(2 * np.pi * 5.6 * tt)       # el trémolo del gong
    gong = campana(N(0, 2), dg, 0.95, 0.65 * b, "gong", 5) + 0.7 * campana(N(0, 3), dg, 0.75, 0.6 * b, "gong", 6)
    poner(y, gong * wobble, t0, 0.6)
    poner(y, metales([N(0, 2), N(0, 3), N(3, 3), N(5, 3), N(8, 3)], 0.7, (1000, 4400)), t0, 1.2)
    poner(y, filo(0.3, rng, 1180, 0.08), t0, 0.5)
    poner(y, platillo(1.5, rng, 0.5), t0, 0.5)
    poner(y, colchon([N(0, 3), N(3, 3), N(5, 3)], 1.5, 0.5, b, (300, 2600), desde=-12), t0 + 0.5, 0.45)
    return y


def g_tick(p, N, rng, grado, octava):
    # tick del contador "+N MANÁ": toque de madera grave y corto, con un cuerpo de cuenco muy breve debajo y un
    # roce apenas audible. Tres variantes (notas distintas de la escala) para que no canse al repetirse.
    b = p["brillo"]
    f = N(grado, octava)
    d = 0.075
    x = campana(f, d, 0.018, 2.2 * b, "madera", 3)
    x += 0.18 * campana(f * 0.5, d, 0.03, 0.5 * b, "cuenco", 0)
    x += 0.5 * filtro(ruido(muestras(d), rng), "bp", (700, 2400 * b)) * decae(d, 0.004, 0.0005)
    return filtro(x, "lp", 3200 * b)


def g_lightning(p, N, rng):
    # crujido eléctrico: un chasquido inicial, una ráfaga de chasquidos cada vez más espaciados (ruido filtrado,
    # no agudo), un zumbido que cae de tono y un retumbo leve debajo
    b = p["brillo"]
    d = 0.32
    y = np.zeros(muestras(d))
    poner(y, filtro(ruido(muestras(0.02), rng), "bp", (500, 3800 * b)) * decae(0.02, 0.005, 0.0004), 0.0, 1.6)
    t = 0.012
    while t < 0.24:
        t += rng.exponential(0.008 + 0.9 * t * 0.12)
        g = 1.6 * rng.uniform(0.3, 0.9) * np.exp(-t / 0.11)
        poner(y, filtro(ruido(muestras(0.007), rng), "bp", (700, 3200 * b)) * decae(0.007, 0.0018, 0.0003), t, g)
    f = np.repeat(rng.uniform(250, 900, muestras(0.12) // muestras(0.009) + 2), muestras(0.009))[:muestras(0.12)]
    f = f * np.linspace(1.0, 0.6, len(f))
    poner(y, filtro(sum(seno(k * f) / k for k in range(1, 6)), "lp", 2400 * b) * decae(0.12, 0.05, 0.0008), 0.0, 0.5)
    poner(y, tambor(66, 0.2, 0.06, 0.3, rng), 0.015, 0.2)
    return filtro(y, "lp", 4200 * b)


# ---- sonidos propios de los bonos de maná (uno por bono; antes compartían sonido). Misma familia tímbrica que el resto:
# tambores, cuencos y gongs graves, colchones oscuros, ruido filtrado. Pensados para subir hasta +9 semitonos con playbackRate:
# sin transitorios agudos (todo pasa por un pasabajos y el ruido se queda por debajo de ~2,5 kHz).
def _escombros(y, rng, t0, t1, cuantos, lo, hi, g, tau=0.004):
    """Granos sueltos de ruido filtrado (piedrecitas, tierra que cae) repartidos entre t0 y t1, cada vez más flojos."""
    for _ in range(cuantos):
        t = rng.uniform(t0, t1)
        d = rng.uniform(0.006, 0.016)
        poner(y, filtro(ruido(muestras(d), rng), "bp", (lo, hi)) * decae(d, tau, 0.0003), t,
              g * rng.uniform(0.4, 1.0) * (1 - 0.7 * (t - t0) / max(t1 - t0, 1e-3)))


def _presencia(y, tope, k=1.2):
    """Cuerpo en los medios (0,45–2,4 kHz): sin él, un sonido hecho de graves se pierde en altavoces pequeños y suena apagado junto a
    los demás; el pasabajos final (`tope`) mantiene el timbre oscuro y evita agudos que se vuelvan estridentes al subir el tono."""
    return filtro(y + k * filtro(y, "bp", (450, 2400)), "lp", tope)


def g_bonus_nexo(p, N, rng):
    # NEXO (pequeño): anclaje de piedra. Dos golpes secos de piedra (Re2 y su quinta, La2) que "encajan" y una resonancia
    # grave de cuenco que queda sosteniendo la casilla
    b = p["brillo"]
    y = np.zeros(muestras(0.5))
    poner(y, tambor(N(0, 2), 0.24, 0.07, 0.6, rng), 0.0, 0.85)
    poner(y, tambor(N(3, 2), 0.2, 0.05, 0.5, rng), 0.085, 0.7)
    poner(y, campana(N(0, 3), 0.45, 0.22, 0.5 * b, "cuenco", 4), 0.02, 0.5)
    poner(y, campana(N(3, 3), 0.40, 0.18, 0.5 * b, "cuenco", 4), 0.10, 0.35)
    poner(y, 0.3 * seno(N(0, 2), 0.4) * decae(0.4, 0.18, 0.01), 0.085, 1.0)
    return _presencia(y, 3600 * b, 1.2)


def g_bonus_templanza(p, N, rng):
    # TEMPLANZA (pequeño, sereno): una inhalación suave de aire y, al soltarla, un cuenco grave (La3) con su quinta
    # que se apaga despacio. Nada percusivo.
    b = p["brillo"]
    y = np.zeros(muestras(0.9))
    d = 0.4
    poner(y, svf(ruido(muestras(d), rng), glis(280, 750, d), 1.5) * joroba(d, 0.6, 1.5), 0.0, 0.32)
    poner(y, colchon([N(0, 3), N(3, 3)], 0.6, 0.4, b, (200, 900)), 0.22, 0.35)
    poner(y, campana(N(3, 3), 0.65, 0.45, 0.7 * b, "cuenco", 8), 0.28, 0.6)
    poner(y, campana(N(0, 3), 0.60, 0.40, 0.6 * b, "cuenco", 6), 0.30, 0.45)
    return _presencia(y, 3200 * b, 0.9)


def g_bonus_furia(p, N, rng):
    # FURIA: golpe sordo de tambor y, debajo, un gruñido grave que sube y se abre (sierra saturada con trémolo rápido)
    b = p["brillo"]
    y = np.zeros(muestras(0.66))
    poner(y, tambor(56, 0.34, 0.11, 0.9, rng), 0.0, 1.0)
    d = 0.52
    t = np.arange(muestras(d)) / SR
    voz = sierra(glis(62, 160, d), d, 20) * (0.55 + 0.45 * np.sin(2 * np.pi * 26 * t))
    voz = np.tanh(2.2 * voz)
    voz = svf(voz, glis(250, 1500 * b, d), 0.9, "lp") * joroba(d, 0.7, 1.2)
    poner(y, voz, 0.05, 0.55)
    poner(y, svf(ruido(muestras(d), rng), glis(200, 900, d), 1.2) * joroba(d, 0.6, 1.4), 0.05, 0.22)
    return _presencia(y, 3000 * b, 1.2)


def g_bonus_exhumar(p, N, rng):
    # EXHUMAR: tierra removida (roce irregular y piedrecitas), un retumbo que SUBE desde el fondo como algo que sale y,
    # al llegar, un golpe hueco con dos ecos graves que se alejan
    b = p["brillo"]
    y = np.zeros(muestras(0.76))
    d = 0.3
    n = muestras(d)
    grano = 0.6 + 0.4 * np.clip(filtro(ruido(n, rng), "lp", 25) * 10, -1, 1)
    poner(y, svf(ruido(n, rng), glis(150, 900 * b, d), 1.2) * joroba(d, 0.4, 1.0) * grano, 0.0, 0.6)
    _escombros(y, rng, 0.02, 0.30, 5, 300, 1500 * b, 0.5)
    d = 0.36
    sub = (seno(glis(52, 84, d)) + 0.5 * seno(glis(104, 168, d))) * joroba(d, 0.5, 1.5)
    poner(y, sub, 0.10, 0.7)
    golpe = filtro(tambor(70, 0.3, 0.09, 0.4, rng), "lp", 400)
    t0 = 0.36
    poner(y, tambor(70, 0.3, 0.09, 0.4, rng), t0, 0.6)
    poner(y, golpe, t0 + 0.20, 0.32)
    poner(y, golpe, t0 + 0.38, 0.14)
    return _presencia(y, 3400 * b, 1.1)


def g_bonus_ofrenda(p, N, rng):
    # OFRENDA: un aliento largo (aire que se desvanece con una nota fina de La3 temblando) y, al agotarse, el "sello":
    # golpe blando y un toque grave de madera con cuenco, como lacre sobre la carta que se va
    b = p["brillo"]
    y = np.zeros(muestras(0.76))
    d = 0.5
    n = muestras(d)
    t = np.arange(n) / SR
    poner(y, svf(ruido(n, rng), glis(1100, 350, d), 1.2) * joroba(d, 0.15, 1.6), 0.0, 0.5)
    f = N(3, 3) * (1 + 0.006 * np.sin(2 * np.pi * 5 * t))
    poner(y, seno(f) * joroba(d, 0.25, 1.5), 0.0, 0.22)
    t0 = 0.40
    poner(y, tambor(110, 0.2, 0.06, 0.6, rng), t0, 0.6)
    poner(y, campana(N(0, 3), 0.3, 0.05, 1.4 * b, "madera", 3), t0, 0.35)
    poner(y, campana(N(0, 3), 0.34, 0.20, 0.5 * b, "cuenco", 4), t0, 0.35)
    return _presencia(y, 3200 * b, 0.9)


def g_bonus_prisma(p, N, rng):
    # PRISMA (nivel 1 elemental): arpegio de tres notas oscuras y de timbre distinto (cuenco Re3, copa La3, campana Mi4), cada una
    # una luz diferente, que se funden en un colchón suave
    b = p["brillo"]
    y = np.zeros(muestras(0.66))
    poner(y, tambor(90, 0.1, 0.03, 0.3, rng), 0.0, 0.4)
    poner(y, campana(N(0, 3), 0.50, 0.24, 0.6 * b, "cuenco", 5), 0.0, 0.6)
    poner(y, campana(N(3, 3), 0.44, 0.22, 0.6 * b, "copa", 5), 0.12, 0.6)
    poner(y, campana(N(6, 3), 0.40, 0.26, 0.6 * b, "campana", 5), 0.24, 0.55)
    poner(y, colchon([N(0, 3), N(3, 3), N(6, 3)], 0.42, 0.5, b, (250, 1300)), 0.20, 0.45)
    return _presencia(y, 3400 * b, 1.1)


def g_bonus_afinidad(p, N, rng):
    # AFINIDAD (nivel 2 elemental): dos voces que parten de notas distintas (Re3 sube, Re4 baja) y se encuentran en el
    # mismo La3: al fundirse laten en unísono y florecen en un cuenco con un gong grave debajo
    b = p["brillo"]
    d = 0.82
    n = muestras(d)
    t = np.arange(n) / SR
    ease = 0.5 - 0.5 * np.cos(np.pi * np.clip(t / 0.34, 0, 1))
    fa = N(0, 3) * (N(3, 3) / N(0, 3)) ** ease
    fb = N(0, 4) * (N(3, 3) / N(0, 4)) ** ease * 2 ** (np.clip(t - 0.34, 0, None) * 5 / 1200.0)
    voz = lambda f: seno(f) + 0.4 * seno(2 * f) + 0.2 * seno(3 * f)
    y = (voz(fa) + voz(fb)) * joroba(d, 0.3, 1.2) * 0.45
    t0 = 0.34
    poner(y, campana(N(3, 3), 0.46, 0.30, 0.6 * b, "cuenco", 4), t0, 0.6)
    poner(y, campana(N(0, 2), 0.46, 0.30, 0.6 * b, "gong", 4), t0, 0.35)
    poner(y, tambor(80, 0.2, 0.07, 0.3, rng), t0, 0.45)
    return _presencia(y, 3000 * b, 1.0)


def g_bonus_dominio(p, N, rng):
    # DOMINIO: acorde de autoridad en dos golpes, "ta-TAAA", de metales graves en quintas abiertas (La2-Re3-La3, y luego Re2 a Sol3) con
    # tambor y gong; sostenido y ancho, sin brillo estridente
    b = p["brillo"]
    y = np.zeros(muestras(0.86))
    poner(y, tambor(70, 0.15, 0.05, 0.5, rng), 0.0, 0.6)
    poner(y, metales([N(3, 2), N(0, 3), N(3, 3)], 0.30, (700, 2400), 0.0, 0.7), 0.0, 0.8)
    t0 = 0.22
    poner(y, tambor(62, 0.36, 0.12, 0.7, rng), t0, 0.9)
    poner(y, metales([N(0, 2), N(3, 2), N(0, 3), N(3, 3), N(5, 3)], 0.64, (800, 2800), 0.0, 0.7), t0, 1.0)
    poner(y, campana(N(0, 2), 0.64, 0.35, 0.6 * b, "gong", 5), t0, 0.5)
    return _presencia(y, 4000 * b, 1.6)


def g_bonus_ultra(p, N, rng):
    # ULTRA (línea de borde a borde): un barrido que cruza todo el espectro, de Re2 a Re5 (tono con ruido, en 0,46 s); llega al otro
    # extremo con el gran golpe (tambor, gong y metales anchos, de Re2 a Re4) y, en la cola, el barrido vuelve de regreso hacia abajo
    b = p["brillo"]
    y = np.zeros(muestras(1.15))
    d = 0.46
    n = muestras(d)
    u = np.linspace(0, 1, n, endpoint=False)
    sube = svf(sierra(glis(N(0, 2), N(0, 4), d), d, 12), glis(300, 2600 * b, d), 0.9, "lp")
    aire = svf(ruido(n, rng), glis(200, 2400 * b, d), 2.2) * u ** 1.3
    barrido = (sube * 0.8 + aire * 0.7) * u ** 1.5
    barrido[-muestras(0.004):] *= np.linspace(1, 0, muestras(0.004))
    poner(y, barrido, 0.0, 0.7)
    t0 = d
    poner(y, tambor(55, 0.7, 0.18, 0.9, rng), t0, 1.0)
    poner(y, campana(N(0, 2), 0.7, 0.40, 0.65 * b, "gong", 6), t0, 0.55)
    poner(y, metales([N(0, 2), N(3, 2), N(0, 3), N(3, 3), N(0, 4)], 0.66, (900, 3000), 0.0, 0.8), t0, 1.0)
    d2 = 0.45
    vuelta = svf(sierra(glis(N(0, 4), N(0, 2), d2), d2, 10), glis(1400 * b, 300, d2), 0.9, "lp") * joroba(d2, 0.15, 1.5)
    poner(y, vuelta, t0 + 0.20, 0.25)
    return _presencia(y, 4000 * b, 1.6)


def g_bonus_humillacion(p, N, rng):
    # HUMILLACIÓN: burla grave y estilizada, no cómica: cuatro "jas" secos que bajan de tono y se espacian (voz de sierra grave con
    # formantes de "a"), y al final un golpe seco con el derrumbe de lo que cae
    b = p["brillo"]
    y = np.zeros(muestras(1.0))
    for i, (t, f) in enumerate([(0.0, N(2, 3)), (0.10, N(1, 3)), (0.215, N(0, 3)), (0.34, N(3, 2))]):
        d = 0.09
        n = muestras(d)
        u = np.linspace(0, 1, n, endpoint=False)
        vib = f * (1 - 0.07 * u) * (1 + 0.012 * np.sin(2 * np.pi * 6 * u * d))
        voz = sierra(vib, d, 20)
        a = svf(voz, 700, 4.0, "bp") + 0.6 * svf(voz, 1050 * b, 4.0, "bp")
        poner(y, a * decae(d, 0.032, 0.006), t, 0.5 * (1 - 0.08 * i))
    t0 = 0.50
    poner(y, tambor(66, 0.32, 0.08, 0.9, rng), t0, 1.0)
    poner(y, filtro(ruido(muestras(0.04), rng), "bp", (200, 1800 * b)) * decae(0.04, 0.01, 0.0005), t0, 0.5)
    poner(y, seno(glis(100, 45, 0.3)) * decae(0.3, 0.12, 0.004), t0, 0.5)
    _escombros(y, rng, t0 + 0.05, 0.95, 12, 200, 1600 * b, 0.6)
    return _presencia(y, 3400 * b, 1.3)


# --- bonos raros (PROPUESTA del 24-nov-2026, pendiente de aprobación): suenan ANTES del sonido propio del bono ---

def g_rare_reveal(p, N, rng):
    # BONO RARO: "revelación". El aire se recoge (soplo que sube y un coro oscuro que se abre desde abajo), un instante de
    # vacío y el golpe: tambor profundo, gong grave y un acorde de coro y metales en quintas que se queda sonando con
    # cuencos graves que laten. Solemne, sin campanitas agudas
    b = p["brillo"]
    y = np.zeros(muestras(1.7))
    d = 0.42
    poner(y, svf(ruido(muestras(d), rng), glis(220, 3200 * b, d), 2.2) * joroba(d, 0.92, 0.9), 0.0, 0.55)
    poner(y, colchon([N(0, 2), N(3, 2), N(0, 3)], d, 1.0, b, (160, 1900), desde=-12), 0.0, 0.65)
    poner(y, seno(glis(45, 70, d)) * joroba(d, 0.9, 1.0), 0.0, 0.35)
    t0 = 0.47   # tras un vacío de ~50 ms
    poner(y, tambor(50, 0.7, 0.18, 1.0, rng), t0, 1.0)
    poner(y, campana(N(0, 2), 1.2, 0.7, 0.6 * b, "gong", 5), t0, 0.5)
    poner(y, metales([N(0, 2), N(3, 2), N(0, 3), N(3, 3)], 0.6, (700, 3000), 0.0, 0.9), t0, 0.9)
    poner(y, colchon([N(0, 3), N(2, 3), N(3, 3), N(0, 4)], 1.1, 0.25, b, (500, 2600), desde=-3), t0 + 0.05, 0.5)
    tt = np.arange(muestras(1.1)) / SR
    late = 1 + 0.35 * np.sin(2 * np.pi * 3.2 * tt)
    poner(y, (campana(N(0, 3), 1.1, 0.55, 0.5 * b, "cuenco", 9) + 0.6 * campana(N(3, 3), 1.1, 0.45, 0.5 * b, "cuenco", 11)) * late, t0 + 0.08, 0.35)
    return _presencia(y, 3600 * b, 1.4)


def g_legendary_reveal(p, N, rng):
    # BONO LEGENDARIO: dos latidos graves que anuncian algo enorme, una subida larga (soplo, sub y coro que se alza una
    # octava), el gran impacto (dos tambores profundos, gong con trémolo, metales anchos con mordida, platillo) y una
    # cola larga donde el coro se abre una octava más arriba: adrenalina, pero oscuro y épico
    b = p["brillo"]
    y = np.zeros(muestras(3.0))
    poner(y, tambor(52, 0.25, 0.07, 0.15, rng), 0.0, 0.9)
    poner(y, tambor(46, 0.25, 0.07, 0.12, rng), 0.17, 0.65)
    d = 0.62
    t1 = 0.30
    poner(y, svf(ruido(muestras(d), rng), glis(180, 4200 * b, d), 2.4) * joroba(d, 0.95, 0.8), t1, 0.6)
    poner(y, colchon([N(0, 2), N(3, 2), N(0, 3), N(3, 3)], d, 1.0, b, (150, 2400), desde=-12), t1, 0.75)
    poner(y, seno(glis(38, 75, d)) * joroba(d, 0.95, 0.8), t1, 0.45)
    t, paso, i = t1 + 0.30, 0.075, 0
    while t < t1 + d - 0.02:   # redoble que se acelera al final de la subida
        poner(y, tambor(64 + 3 * i, 0.09, 0.03, 0.7, rng), t, min(0.4 + 0.08 * i, 0.9))
        t += paso
        paso = max(paso * 0.78, 0.026)
        i += 1
    t0 = t1 + d + 0.03
    poner(y, tambor(44, 1.0, 0.24, 1.0, rng), t0, 1.0)
    poner(y, tambor(62, 0.4, 0.10, 0.9, rng), t0, 0.5)
    dg = 2.0
    tt = np.arange(muestras(dg)) / SR
    wobble = 1 + 0.4 * np.exp(-tt / 1.2) * np.sin(2 * np.pi * 4.8 * tt)
    poner(y, (campana(N(0, 2), dg, 1.0, 0.65 * b, "gong", 5) + 0.7 * campana(N(0, 3), dg, 0.8, 0.6 * b, "gong", 6)) * wobble, t0, 0.6)
    poner(y, metales([N(0, 2), N(3, 2), N(0, 3), N(3, 3), N(5, 3), N(0, 4)], 0.9, (900, 4400), 0.0, 1.3), t0, 1.1)
    poner(y, filo(0.35, rng, 1200, 0.09), t0, 0.45)
    poner(y, platillo(1.6, rng, 0.55), t0, 0.5)
    poner(y, colchon([N(0, 3), N(3, 3), N(5, 3), N(0, 4)], 1.6, 0.55, b, (400, 3000), desde=-12), t0 + 0.35, 0.5)
    return _presencia(y, 4200 * b, 1.5)


# --- suma de maná y alertas: la suma sube paso a paso (estilo Balatro) y el total golpea ---

def g_tally(p, N, rng):
    # un paso de la suma de maná: ficha de piedra, una nota de cuenco con algo de filo y un brillo leve. La nota
    # sube por la escala (Re4 Mi4 Sol4 La4 Do5 Re5 Mi5 Sol5) y cada paso es un poco más brillante
    paso = p["paso"]
    b = p["brillo"] * (0.8 + 0.07 * paso)
    f = N(paso, 4)
    y = np.zeros(muestras(0.20))
    poner(y, tambor(170 + 12 * paso, 0.07, 0.022, 0.6, rng), 0.0, 0.55)
    poner(y, filtro(ruido(muestras(0.012), rng), "bp", (1500, 5000)) * decae(0.012, 0.003, 0.0004), 0.0, 0.5)
    poner(y, campana(f, 0.18, 0.07, 0.7 * b, "cuenco", 4), 0.0, 0.9)
    poner(y, filo(0.09, rng, f * 4.5, 0.03), 0.0, 0.14 + 0.02 * paso)
    poner(y, campana(f * 2, 0.12, 0.035, 0.7 * b, "cristal", 3), 0.004, 0.2 + 0.03 * paso)
    return y


def g_tally_total(p, N, rng):
    # el total golpea: una subida corta, tambor grave fuerte, acorde amplio de metales (Re y La), filo de acero,
    # platillo y un "cling" brillante de cuenco agudo (Re5 y La5) que culmina la suma
    b = p["brillo"]
    y = np.zeros(muestras(0.70))
    poner(y, subida(0.08, rng, 400, 5000, N(0, 4)), 0.0, 0.4)
    t0 = 0.08
    poner(y, tambor(58, 0.4, 0.11, 0.8, rng), t0, 0.95)
    poner(y, campana(N(0, 3), 0.5, 0.22, 0.6 * b, "gong", 6), t0, 0.4)
    poner(y, metales([N(0, 2), N(0, 3), N(3, 3), N(5, 3), N(8, 3)], 0.5, (1000, 4600)), t0, 1.0)
    poner(y, filo(0.3, rng, 1400, 0.07), t0, 0.4)
    poner(y, platillo(0.5, rng, 0.17), t0, 0.32)
    poner(y, campana(N(5, 5), 0.5, 0.2, 0.8 * b, "cuenco", 4), t0 + 0.01, 0.4)
    poner(y, campana(N(3, 5), 0.45, 0.17, 0.8 * b, "cuenco", 4), t0 + 0.02, 0.22)
    return y


def g_mana_fly(p, N, rng):
    # el total vuela al orbe: un soplo que sube de tono, con un leve tono cristalino que sube una quinta (Re5 → La5);
    # termina abierto, sin golpe
    b = p["brillo"]
    d = 0.32
    n = muestras(d)
    y = np.zeros(muestras(d))
    aire = svf(ruido(n, rng), glis(500, 4800 * b, d), 2.5) * joroba(d, 0.7, 1.2)
    poner(y, aire, 0.0, 0.8)
    tono = (seno(glis(N(0, 5), N(3, 5), d)) + 0.3 * seno(glis(N(0, 6), N(3, 6), d))) * joroba(d, 0.65, 1.3)
    poner(y, tono, 0.0, 0.25)
    return y


def g_heartbeat(p, N, rng):
    # latido doble "lub-dub": dos golpes graves (55 y 48 Hz) separados 150 ms, el segundo más suave
    y = np.zeros(muestras(0.42))
    poner(y, tambor(55, 0.2, 0.05, 0.12, rng), 0.0, 1.0)
    poner(y, tambor(48, 0.2, 0.05, 0.1, rng), 0.15, 0.6)
    return filtro(y, "lp", 700)


# ----------------------------------------------------------------------------------------------- estilo «acero»
# (24-nov-2026, PROPUESTA pendiente de aprobación) Pedido del usuario: los sonidos de recompensa aún sonaban algo infantiles; más
# metálicos y sobrios, «como en El Señor de los Anillos». Piezas: coro masculino grave (vocal «a»/«o» con formantes), trompas oscuras
# (sin la mordida aguda de `metales`), tambores de guerra con subgrave, golpe de yunque / choque de espadas, tam-tam y una sala de
# piedra grande. Re menor: Re, Fa, La (la tercera menor da la oscuridad épica); sin cuencos ni campanitas que suben por la escala.

FORMANTES = {"a": [(700, 1.0, 110), (1150, 0.55, 120), (2600, 0.18, 170)],    # (Hz, fuerza, ancho) de una voz grave de hombre
             "o": [(450, 1.0, 90), (800, 0.45, 100), (2830, 0.08, 170)],
             "u": [(330, 1.0, 80), (700, 0.25, 90), (2700, 0.04, 170)]}


def fa(octava):
    """Fa (la tercera menor de Re) de una octava: el grado que la escala abierta no tiene."""
    return nota(0, octava) * 2 ** (3 / 12.0)


def coro(frecs, dur, vocal="a", sube=0.4, voces=4, rng=None, vib=5.2):
    """Coro de hombres: cada nota con varias voces de sierra apenas desafinadas y un vibrato lento, por los formantes de la vocal."""
    n = muestras(dur)
    t = np.arange(n) / SR
    rng = rng if rng is not None else np.random.default_rng(3)
    y = np.zeros(n)
    for f in frecs:
        for v in range(voces):
            c = rng.uniform(-14, 14)
            fv = f * 2 ** (c / 1200.0) * (1 + 0.006 * np.sin(2 * np.pi * (vib + rng.uniform(-0.6, 0.6)) * t + rng.uniform(0, 6.3)))
            y += sierra(fv, dur, 24)
    out = np.zeros(n)
    for fc, g, bw in FORMANTES[vocal]:
        out += g * filtro(y, "bp", (fc - bw, fc + bw), 2)
    out += 0.25 * filtro(y, "lp", 400)
    return out * joroba(dur, sube, 1.4) / (len(frecs) * voces)


def trompas(frecs, dur, sube=0.12, desde=0.0, abre=(260, 1150), rng=None):
    """Trompas graves: sierras filtradas oscuras que se abren un poco al soplar; nada de brillo agudo."""
    n = muestras(dur)
    u = np.linspace(0, 1, n, endpoint=False)
    curva = 2 ** (desde / 12.0 * np.clip(1 - u / 0.35, 0, 1) ** 2) if desde else 1.0
    y = np.zeros(n)
    for f in frecs:
        for cents in (-6, 0, 5):
            y += sierra(f * curva, dur, 20, cents)
    soplo = np.clip(u / max(sube, 1e-3), 0, 1)
    y = filtro(y, "lp", abre[1], 2) * (0.35 + 0.65 * soplo) + filtro(y, "lp", abre[0], 2) * 0.6
    return y * joroba(dur, sube, 1.6) / (3.0 * len(frecs))


def guerra(f, dur, rng, fuerza=1.0):
    """Tambor de guerra (taiko grande): parche que cae de tono, subgrave largo y la piel golpeada."""
    y = tambor(f, dur, 0.16, 0.9, rng)
    y += 0.9 * seno(glis(f * 0.9, f * 0.55, dur)) * decae(dur, 0.28, 0.003)
    return fuerza * y


def yunque(f, dur, rng, tau=0.5, fuerza=1.0):
    """Golpe de yunque / choque de espadas: parciales de acero inarmónicos que vibran, con el chasquido del golpe."""
    n = muestras(dur)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for r, a in [(1.0, 1.0), (2.41, 0.7), (3.87, 0.5), (5.33, 0.32), (6.97, 0.2), (8.8, 0.12)]:
        fk = f * r
        if fk > 0.45 * SR:
            continue
        y += a * np.exp(-t / (tau / r ** 0.7)) * (np.sin(2 * np.pi * fk * t) + 0.4 * np.sin(2 * np.pi * fk * 1.003 * t + 1.3))
    m = min(muestras(0.02), n)
    y[:m] += 1.6 * (filtro(ruido(m, rng), "bp", (2500, 9000)) * decae(0.02, 0.004, 0.0003))[:m]
    return fuerza * y


def tamtam(dur, f=58.0, tau=1.6, rng=None):
    """Tam-tam grande: gong grave que florece (los parciales altos crecen un instante después del golpe)."""
    y = campana(f, dur, tau, 0.8, "gong", 4) + 0.6 * campana(f * 1.5, dur, tau * 0.7, 0.7, "gong", 5)
    if rng is not None:
        nn = muestras(dur)
        y += 0.35 * filtro(ruido(nn, rng), "bp", (300, 2400)) * joroba(dur, 0.08, 3.0)
    return y


def redoble(y, t0, t1, rng, f=60.0, paso=0.09, acelera=0.86, minimo=0.028, g0=0.35, g1=0.95):
    """Redoble de timbal que se acelera y crece entre t0 y t1 (sobre y)."""
    t, i, total = t0, 0, max(t1 - t0, 1e-3)
    while t < t1:
        k = (t - t0) / total
        poner(y, tambor(f * (1 + 0.15 * k), 0.14, 0.05, 0.6, rng), t, g0 + (g1 - g0) * k)
        t += paso
        paso = max(paso * acelera, minimo)
        i += 1


def a_line(p, N, rng):
    # la línea se sella: tambor de guerra, trompas graves en quinta (Re2-La2-Re3) y un golpe de yunque que vibra en la sala
    y = np.zeros(muestras(0.9))
    poner(y, guerra(58, 0.6, rng), 0.0, 1.0)
    poner(y, trompas([N(0, 2), N(3, 2), N(0, 3)], 0.7, 0.06), 0.0, 1.0)
    poner(y, yunque(920, 0.6, rng, 0.45), 0.005, 0.32)
    poner(y, coro([N(0, 3), N(3, 3)], 0.6, "a", 0.1, 3, rng), 0.02, 0.35)
    return y


def a_plus(p, N, rng):
    # «más»: segundo golpe una cuarta arriba (Sol-Re), el acero suena más alto y el coro responde
    y = np.zeros(muestras(0.82))
    poner(y, guerra(64, 0.5, rng), 0.0, 0.95)
    poner(y, trompas([N(2, 2), N(5, 2), N(2, 3)], 0.62, 0.05, desde=-2), 0.0, 1.0)
    poner(y, yunque(1240, 0.5, rng, 0.4), 0.0, 0.36)
    poner(y, coro([N(2, 3), N(5, 3)], 0.55, "a", 0.12, 3, rng), 0.02, 0.4)
    return y


def a_super(p, N, rng):
    # golpe de poder: tres golpes de tambor de guerra que se acercan, las trompas trepan de Re a La y estalla con dos aceros cruzados
    y = np.zeros(muestras(1.0))
    for i, t0 in enumerate([0.0, 0.11, 0.2]):
        poner(y, guerra(70 + 6 * i, 0.25, rng), t0, 0.5 + 0.15 * i)
    poner(y, trompas([N(0, 2), N(0, 3)], 0.28, 0.9, desde=-7), 0.0, 0.7)
    t0 = 0.28
    poner(y, guerra(55, 0.7, rng), t0, 1.0)
    poner(y, trompas([N(0, 2), N(3, 2), N(0, 3), fa(3)], 0.65, 0.05), t0, 1.0)
    poner(y, yunque(1050, 0.6, rng, 0.45), t0, 0.35)
    poner(y, yunque(1530, 0.5, rng, 0.35), t0 + 0.03, 0.22)
    poner(y, coro([N(0, 3), fa(3), N(3, 3)], 0.7, "a", 0.08, 3, rng), t0, 0.45)
    return y


def a_combo(p, N, rng):
    # adrenalina: redoble de timbales que se acelera bajo un coro que crece, y el gran golpe: tambor de guerra, tam-tam, trompas
    # en Re menor y acero; un segundo golpe lo remata
    y = np.zeros(muestras(1.6))
    redoble(y, 0.0, 0.42, rng, 58)
    poner(y, coro([N(0, 2), N(3, 2), N(0, 3)], 0.44, "o", 0.95, 4, rng), 0.0, 0.7)
    t0 = 0.44
    poner(y, guerra(50, 0.9, rng), t0, 1.0)
    poner(y, tamtam(1.1, 55, 1.2, rng), t0, 0.5)
    poner(y, trompas([N(0, 2), fa(2), N(3, 2), N(0, 3)], 0.9, 0.05), t0, 1.0)
    poner(y, yunque(980, 0.7, rng, 0.5), t0, 0.35)
    poner(y, coro([N(0, 3), fa(3), N(3, 3)], 1.0, "a", 0.06, 4, rng), t0, 0.6)
    poner(y, guerra(58, 0.5, rng), t0 + 0.34, 0.75)
    return y


def a_elemental(p, N, rng):
    # los elementos se desatan: el viento se arremolina sobre un coro en «u» que tiembla, y todo cae en un golpe con tam-tam
    y = np.zeros(muestras(1.0))
    d = 0.42
    n = muestras(d)
    u = np.linspace(0, 1, n, endpoint=False)
    poner(y, svf(ruido(n, rng), glis(250, 2200, d) * (1 + 0.25 * np.sin(2 * np.pi * 7 * u * d)), 3.0) * u ** 1.5, 0.0, 0.5)
    poner(y, coro([N(0, 2), N(3, 2), N(0, 3)], d, "u", 0.95, 4, rng, vib=7), 0.0, 0.8)
    t0 = d
    poner(y, guerra(55, 0.6, rng), t0, 1.0)
    poner(y, tamtam(0.6, 62, 0.9, rng), t0, 0.5)
    poner(y, trompas([N(0, 2), N(3, 2), N(0, 3)], 0.55, 0.05), t0, 0.85)
    poner(y, yunque(870, 0.5, rng, 0.4), t0, 0.25)
    return y


def a_mana(p, N, rng):
    # el maná fluye al orbe: un coro grave en «o» se abre (Re-La) y una campana de bronce profunda, sin cuencos agudos
    y = np.zeros(muestras(0.6))
    poner(y, coro([N(0, 2), N(3, 2)], 0.5, "o", 0.45, 3, rng), 0.0, 0.8)
    poner(y, campana(N(0, 3), 0.55, 0.3, 0.5, "campana", 4), 0.03, 0.4)
    d = 0.4
    poner(y, svf(ruido(muestras(d), rng), glis(400, 1600, d), 2.0) * joroba(d, 0.6, 1.2), 0.0, 0.15)
    return y


def a_tally(p, N, rng):
    # un paso de la suma: golpe de tambor de guerra y choque de acero apagado; la tensión sube por la fuerza y por una nota grave
    # de trompa que asciende por Re menor (Re2 Fa2 Sol2 La2 Do3 Re3 Fa3 La3), no por campanitas
    paso = p["paso"]
    notas = [N(0, 2), fa(2), N(2, 2), N(3, 2), N(4, 2), N(0, 3), fa(3), N(3, 3)]
    y = np.zeros(muestras(0.3))
    poner(y, guerra(66 + 3 * paso, 0.22, rng), 0.0, 0.55 + 0.05 * paso)
    poner(y, yunque(700 + 40 * paso, 0.2, rng, 0.08), 0.0, 0.16 + 0.015 * paso)
    poner(y, trompas([notas[paso]], 0.26, 0.05), 0.0, 0.55)
    return y


def a_tally_total(p, N, rng):
    # el total golpea: tambor de guerra a fondo, tam-tam, trompas en Re menor, acero y el coro que remata
    y = np.zeros(muestras(1.0))
    poner(y, subida(0.08, rng, 200, 2500), 0.0, 0.3)
    t0 = 0.08
    poner(y, guerra(50, 0.8, rng), t0, 1.0)
    poner(y, tamtam(0.9, 60, 0.9, rng), t0, 0.4)
    poner(y, trompas([N(0, 2), fa(2), N(3, 2), N(0, 3)], 0.8, 0.04), t0, 1.0)
    poner(y, yunque(1000, 0.6, rng, 0.45), t0, 0.32)
    poner(y, coro([N(0, 3), fa(3), N(3, 3)], 0.8, "a", 0.06, 3, rng), t0, 0.5)
    return y


def a_mana_fly(p, N, rng):
    # el total vuela al orbe: una espada que se desenvaina (roce de acero que sube y canta un instante)
    d = 0.36
    n = muestras(d)
    y = np.zeros(n)
    roce = svf(ruido(n, rng), glis(1800, 5200, d), 6.0) * joroba(d, 0.75, 1.0)
    poner(y, roce, 0.0, 0.7)
    poner(y, yunque(1650, 0.25, rng, 0.12) * 0.5, d - 0.1, 0.2)
    poner(y, svf(ruido(n, rng), glis(300, 1200, d), 1.5) * joroba(d, 0.6, 1.2), 0.0, 0.3)
    return y


def a_tick(p, N, rng, grado, octava):
    # tick del contador: eslabón de cota de malla, seco y grave (tres variantes)
    y = np.zeros(muestras(0.1))
    poner(y, filtro(ruido(muestras(0.04), rng), "bp", (900, 3200)) * decae(0.04, 0.008, 0.0004), 0.0, 0.6)
    poner(y, yunque(480 + 60 * grado, 0.09, rng, 0.03) * 0.5, 0.0, 0.3)
    poner(y, tambor(140, 0.06, 0.02, 0.3, rng), 0.0, 0.4)
    return y


def a_shimmer(p, N, rng, nivel):
    # capa de la cadena por nivel: coro de hombres que sostiene Re menor y gana voces y cuerpo con cada nivel, con un trémolo de
    # cuerdas graves; a partir del 5 se suma una trompa
    d = 0.6 + 0.05 * nivel
    y = np.zeros(muestras(d))
    notas = [N(0, 2), N(3, 2)] + ([fa(3)] if nivel >= 3 else []) + ([N(0, 3)] if nivel >= 5 else [])
    poner(y, coro(notas, d, "a" if nivel >= 4 else "o", 0.35, 2 + min(nivel, 6) // 2, rng), 0.0, 0.8)
    trem = colchon([N(0, 2)], d, 0.3, 0.9, (200, 700)) * (1 + 0.6 * np.sin(2 * np.pi * 11 * np.arange(muestras(d)) / SR))
    poner(y, trem, 0.0, 0.35)
    if nivel >= 5:
        poner(y, trompas([N(0, 2), N(3, 2)], d, 0.3), 0.0, 0.4)
    return y


def a_chain_finale(p, N, rng):
    # remate: redoble de timbales que se acelera bajo un coro que se alza, el gran impacto (dos tambores de guerra, tam-tam,
    # trompas en Re menor y aceros cruzados) y una cola larga donde el coro se abre una octava
    y = np.zeros(muestras(2.6))
    redoble(y, 0.0, 0.36, rng, 56, 0.07, 0.8, 0.026)
    poner(y, coro([N(0, 2), fa(2), N(3, 2)], 0.38, "o", 0.95, 4, rng), 0.0, 0.8)
    t0 = 0.36
    poner(y, guerra(46, 1.1, rng), t0, 1.0)
    poner(y, guerra(60, 0.5, rng), t0, 0.5)
    poner(y, tamtam(2.0, 52, 1.6, rng), t0, 0.6)
    poner(y, trompas([N(0, 2), fa(2), N(3, 2), N(0, 3), fa(3)], 1.2, 0.04), t0, 1.1)
    poner(y, yunque(960, 0.8, rng, 0.55), t0, 0.35)
    poner(y, yunque(1410, 0.6, rng, 0.4), t0 + 0.02, 0.22)
    poner(y, coro([N(0, 3), fa(3), N(3, 3), N(0, 4)], 1.8, "a", 0.25, 4, rng), t0 + 0.1, 0.7)
    return y


def a_rare_reveal(p, N, rng):
    # BONO RARO: el aire se recoge sobre un coro grave que crece, un vacío y el golpe: tambor de guerra, tam-tam, trompas y acero
    y = np.zeros(muestras(1.8))
    d = 0.42
    poner(y, svf(ruido(muestras(d), rng), glis(200, 2400, d), 2.2) * joroba(d, 0.92, 0.9), 0.0, 0.45)
    poner(y, coro([N(0, 2), N(3, 2), N(0, 3)], d, "o", 0.95, 4, rng), 0.0, 0.8)
    t0 = 0.47
    poner(y, guerra(48, 0.9, rng), t0, 1.0)
    poner(y, tamtam(1.3, 55, 1.3, rng), t0, 0.55)
    poner(y, trompas([N(0, 2), fa(2), N(3, 2), N(0, 3)], 1.0, 0.04), t0, 1.0)
    poner(y, yunque(940, 0.7, rng, 0.5), t0, 0.3)
    poner(y, coro([N(0, 3), fa(3), N(3, 3)], 1.2, "a", 0.15, 4, rng), t0 + 0.05, 0.55)
    return y


def a_legendary_reveal(p, N, rng):
    # BONO LEGENDARIO: dos latidos de tambor, un redoble largo bajo un coro que sube, el gran impacto y el coro que se abre arriba
    y = np.zeros(muestras(3.0))
    poner(y, guerra(52, 0.3, rng), 0.0, 0.8)
    poner(y, guerra(46, 0.3, rng), 0.17, 0.6)
    redoble(y, 0.35, 0.95, rng, 54, 0.085, 0.84, 0.026)
    poner(y, coro([N(0, 2), fa(2), N(3, 2), N(0, 3)], 0.62, "o", 0.95, 4, rng), 0.33, 0.85)
    t0 = 0.95
    poner(y, guerra(42, 1.2, rng), t0, 1.0)
    poner(y, guerra(58, 0.5, rng), t0, 0.5)
    poner(y, tamtam(2.0, 48, 1.8, rng), t0, 0.65)
    poner(y, trompas([N(0, 2), fa(2), N(3, 2), N(0, 3), fa(3), N(3, 3)], 1.4, 0.04), t0, 1.15)
    poner(y, yunque(900, 0.9, rng, 0.6), t0, 0.35)
    poner(y, yunque(1350, 0.7, rng, 0.45), t0 + 0.025, 0.25)
    poner(y, coro([N(0, 3), fa(3), N(3, 3), N(0, 4)], 1.9, "a", 0.2, 5, rng), t0 + 0.1, 0.75)
    return y


# --- estilo «acero», segunda tanda (24-nov-2026, aprobada e integrada en sounds/ el mismo día): jugadas, partida, elementos y los sonidos propios de cada bono.
# La interfaz (SELECT, BACK, CARD, DRAW, EXTRA_CARD), HEARTBEAT, LIGHTNING, Tierra, Viento, Veneno y el −1 no cambian: ya son sobrios.

def b_invalid(p, N, rng):
    # «no»: golpe sordo de hierro contra un escudo, con un roce de acero que se ahoga
    y = np.zeros(muestras(0.16))
    poner(y, tambor(95, 0.12, 0.03, 0.8, rng), 0.0, 0.7)
    poner(y, filtro(yunque(380, 0.14, rng, 0.04), "lp", 1400), 0.0, 0.5)
    return y


def b_place(p, N, rng):
    # la carta cae con peso sobre la losa: roce, golpe grave y la resonancia de una placa de hierro (sin cuencos)
    y = np.zeros(muestras(0.34))
    poner(y, papel(0.07, rng, 3000, 1500), 0.0, 0.3)
    poner(y, guerra(84, 0.25, rng, 0.8), 0.045, 1.0)
    poner(y, filtro(ruido(muestras(0.03), rng), "bp", (250, 1300)) * decae(0.03, 0.007, 0.0005), 0.045, 0.6)
    poner(y, filtro(yunque(310, 0.28, rng, 0.12), "lp", 2200), 0.05, 0.3)
    return y


def b_capture(p, N, rng):
    # la carta se voltea: un tajo de aire y una parada de espada (acero contra acero) sobre un golpe de tambor
    y = np.zeros(muestras(0.46))
    d = 0.15
    poner(y, svf(ruido(muestras(d), rng), glis(600, 3800, d), 3.0) * joroba(d, 0.7), 0.0, 0.55)
    poner(y, guerra(78, 0.28, rng, 0.8), 0.14, 0.8)
    poner(y, yunque(1180, 0.3, rng, 0.22), 0.145, 0.42)
    poner(y, yunque(1630, 0.22, rng, 0.15), 0.15, 0.2)
    return y


def b_full(p, N, rng):
    # tablero lleno: tam-tam grande, tambor de guerra y trompas en Re menor que caen; el aire barre el tablero
    y = np.zeros(muestras(1.0))
    poner(y, guerra(50, 0.8, rng), 0.0, 1.0)
    poner(y, tamtam(0.95, 55, 1.0, rng), 0.0, 0.6)
    poner(y, trompas([N(0, 2), fa(2), N(3, 2)], 0.9, 0.04, desde=2), 0.0, 0.9)
    d = 0.5
    poner(y, svf(ruido(muestras(d), rng), glis(3500, 300, d), 1.5) * joroba(d, 0.12, 2.0), 0.0, 0.3)
    return y


def b_sacrifice(p, N, rng):
    # el portal se traga la carta: un coro grave en «u» que cae en espiral con el aire y se cierra con un golpe hondo
    y = np.zeros(muestras(0.62))
    d = 0.46
    n = muestras(d)
    u = np.linspace(0, 1, n, endpoint=False)
    caida = 2 ** (-7 * u / 12.0)
    voz = coro([N(3, 2), N(0, 3)], d, "u", 0.3, 3, rng) * (1 + 0.15 * np.sin(2 * np.pi * (6 + 10 * u) * u * d))
    poner(y, filtro(voz, "lp", 1400), 0.0, 0.7)
    poner(y, seno(N(0, 2) * caida) * joroba(d, 0.3, 1.2), 0.0, 0.4)
    poner(y, svf(ruido(n, rng), glis(2600, 180, d), 3.0) * joroba(d, 0.3, 1.5), 0.0, 0.5)
    poner(y, guerra(46, 0.2, rng, 0.8), 0.44, 0.8)
    return y


def b_banish(p, N, rng):
    # destierro sin maná: un aliento helado y dos voces graves disonantes que se apagan (sin golpe ni premio)
    y = np.zeros(muestras(0.48))
    d = 0.44
    poner(y, coro([N(3, 2), N(3, 2) * 2 ** (1 / 12.0)], d, "u", 0.15, 2, rng), 0.0, 0.6)
    poner(y, svf(ruido(muestras(d), rng), glis(2400, 700, d), 2.0) * joroba(d, 0.2, 1.8), 0.0, 0.35)
    return filtro(y, "lp", 1800)


def b_damage(p, N, rng):
    # golpe a la vida: impacto de espada sobre armadura (tambor seco, chasquido y acero raspado) y un gruñido grave disonante
    y = np.zeros(muestras(0.42))
    poner(y, guerra(70, 0.32, rng, 1.0), 0.0, 0.9)
    poner(y, filtro(ruido(muestras(0.04), rng), "hp", 1500) * decae(0.04, 0.009, 0.0005), 0.0, 0.55)
    poner(y, svf(ruido(muestras(0.16), rng), glis(4200, 1800, 0.16), 5.0) * decae(0.16, 0.05, 0.001), 0.005, 0.35)
    poner(y, trompas([N(0, 2), N(0, 2) * 2 ** (1 / 12.0)], 0.36, 0.03), 0.005, 0.6)
    return y


def b_graveyard(p, N, rng):
    # las cartas caen al cementerio: golpe sordo sobre tierra y polvo; sin campana
    y = np.zeros(muestras(0.3))
    poner(y, seno(glis(100, 52, 0.18)) * decae(0.18, 0.06, 0.002), 0.0, 0.55)
    poner(y, tambor(64, 0.16, 0.05, 0.6, rng), 0.0, 0.4)
    d = 0.24
    poner(y, filtro(ruido(muestras(d), rng), "bp", (150, 1100)) * joroba(d, 0.15, 2.0), 0.0, 0.7)
    return y


def b_ability(p, N, rng):
    # una runa se enciende: el coro crece «al revés» y se resuelve en una campana de bronce grave con un toque de yunque
    y = np.zeros(muestras(0.62))
    d = 0.26
    crece = coro([N(0, 3), N(3, 3)], d, "o", 0.98, 3, rng)
    crece[-muestras(0.004):] *= np.linspace(1, 0, muestras(0.004))
    poner(y, crece, 0.0, 0.7)
    poner(y, tambor(62, 0.18, 0.05, 0.4, rng), 0.255, 0.5)
    poner(y, campana(N(0, 3), 0.36, 0.22, 0.6, "campana", 4), 0.26, 0.5)
    poner(y, yunque(880, 0.25, rng, 0.16), 0.26, 0.18)
    return y


def b_turn(p, N, rng):
    # cambio de turno: una llamada corta de trompa grave (Re-La) que se abre y se apaga
    y = np.zeros(muestras(0.5))
    poner(y, trompas([N(0, 2), N(3, 2)], 0.46, 0.3, abre=(220, 900)), 0.0, 0.85)
    return y


def b_crystal(p, N, rng):
    # el cristal gira: un zumbido de acero que gira y se frena (3 vueltas en 1 s) y, al detenerse, tambor y campana de bronce
    y = np.zeros(muestras(1.6))
    d = 1.0
    n = muestras(d)
    u = np.linspace(0, 1, n, endpoint=False)
    giro = 2 * np.pi * 3 * (1 - (1 - u) ** 2)
    pasa = (0.5 + 0.5 * np.cos(2 * giro)) ** 2
    aire = svf(ruido(n, rng), 600 + 1400 * pasa, 4.0)
    zumbido = coro([N(0, 2), N(3, 2)], d, "u", 0.1, 2, rng)
    poner(y, (0.6 * aire + 0.7 * zumbido) * (0.4 + 0.6 * pasa) * (0.5 + 0.5 * (1 - u)), 0.0, 0.8)
    poner(y, guerra(56, 0.4, rng, 0.8), 1.0, 0.9)
    poner(y, campana(N(0, 3), 0.6, 0.35, 0.6, "campana", 4), 1.0, 0.6)
    poner(y, yunque(900, 0.4, rng, 0.25), 1.0, 0.2)
    return y


def b_start(p, N, rng):
    # empieza la partida: cuerno de guerra (trompas que suben una quinta), dos tambores y el coro
    y = np.zeros(muestras(1.0))
    poner(y, guerra(52, 0.7, rng), 0.0, 1.0)
    poner(y, trompas([N(0, 2), N(3, 2), N(0, 3)], 0.9, 0.12, desde=-5), 0.0, 1.0)
    poner(y, guerra(58, 0.5, rng, 0.8), 0.22, 0.7)
    poner(y, coro([N(0, 3), N(3, 3)], 0.8, "a", 0.2, 3, rng), 0.05, 0.45)
    return y


def b_win(p, N, rng):
    # victoria: dos golpes de tambor, el coro crece en suspenso y resuelve en Re MAYOR con trompas, tam-tam y acero
    y = np.zeros(muestras(1.9))
    poner(y, guerra(66, 0.3, rng, 0.8), 0.0, 0.7)
    poner(y, guerra(66, 0.3, rng, 0.8), 0.17, 0.8)
    poner(y, coro([N(0, 2), N(2, 2), N(3, 2)], 0.4, "o", 0.9, 3, rng), 0.0, 0.6)
    t0 = 0.36
    fas = nota(0, 3) * 2 ** (4 / 12.0)   # Fa# (tercera mayor)
    poner(y, guerra(48, 0.9, rng), t0, 1.0)
    poner(y, tamtam(1.4, 55, 1.4, rng), t0, 0.5)
    poner(y, trompas([N(0, 2), fas / 2, N(3, 2), N(0, 3), fas], 1.4, 0.04), t0, 1.1)
    poner(y, coro([N(0, 3), fas, N(3, 3), N(0, 4)], 1.5, "a", 0.15, 4, rng), t0, 0.7)
    poner(y, yunque(1000, 0.6, rng, 0.5), t0, 0.25)
    return y


def b_lose(p, N, rng):
    # derrota: coro grave en Re menor que se cierra, una campana de bronce que dobla dos veces y el bajo que se hunde
    y = np.zeros(muestras(1.8))
    poner(y, coro([N(0, 2), fa(2), N(3, 2)], 1.6, "u", 0.2, 3, rng), 0.0, 0.8)
    poner(y, campana(N(0, 3), 0.8, 0.5, 0.5, "campana", 3), 0.0, 0.5)
    poner(y, campana(N(0, 3), 0.9, 0.55, 0.45, "campana", 3), 0.75, 0.45)
    d = 0.9
    u = np.linspace(0, 1, muestras(d), endpoint=False)
    poner(y, seno(N(0, 2) * 2 ** (-2 * u / 12.0)) * joroba(d, 0.15, 1.4), 0.75, 0.4)
    poner(y, guerra(50, 0.6, rng, 0.8), 0.75, 0.6)
    return filtro(y, "lp", 2400)


def b_tie(p, N, rng):
    # empate: trompas en quinta abierta (Re-La-Mi) que quedan en suspenso, sin resolver, y un tambor lejano
    y = np.zeros(muestras(1.4))
    poner(y, trompas([N(0, 2), N(3, 2), N(6, 2)], 1.3, 0.25), 0.0, 0.9)
    poner(y, guerra(58, 0.5, rng, 0.6), 0.0, 0.5)
    poner(y, coro([N(3, 3)], 1.2, "o", 0.3, 3, rng), 0.1, 0.35)
    return y


def b_fire(p, N, rng):
    # Fuego: una llamarada que ruge (más grave y con cuerpo) y crepita
    d = 0.32
    n = muestras(d)
    chispas = (rng.random(n) < 0.008).astype(float) * rng.uniform(0.3, 1.0, n)
    crepita = np.convolve(chispas, np.exp(-np.arange(muestras(0.004)) / (0.0012 * SR)))[:n]
    x = filtro(ruido(n, rng), "bp", (900, 4000)) * (0.2 + 1.2 * crepita) * joroba(d, 0.2, 1.5)
    ruge = svf(ruido(n, rng), glis(150, 700, d), 1.2) * joroba(d, 0.3, 1.5)
    return 0.5 * x + 0.9 * ruge + 0.3 * seno(glis(70, 50, d)) * joroba(d, 0.2, 1.5)


def b_water(p, N, rng):
    # Agua: algo pesado cae en agua honda: golpe sordo, salpicadura grave y la onda; sin «gota»
    y = np.zeros(muestras(0.34))
    poner(y, seno(glis(140, 70, 0.16)) * decae(0.16, 0.05, 0.002), 0.0, 0.7)
    d = 0.24
    poner(y, svf(ruido(muestras(d), rng), glis(2600, 500, d), 1.2) * joroba(d, 0.1, 2.0), 0.01, 0.55)
    poner(y, filtro(ruido(muestras(0.3), rng), "lp", 400) * joroba(0.3, 0.3, 1.5), 0.03, 0.4)
    return y


def b_thunder(p, N, rng):
    # Rayo: chasquido seco y un trueno que rueda (más trueno, menos zumbido)
    y = np.zeros(muestras(0.36))
    poner(y, filtro(ruido(muestras(0.05), rng), "hp", 2000) * decae(0.05, 0.01, 0.0005), 0.0, 0.6)
    d = 0.32
    rueda = filtro(ruido(muestras(d), rng), "lp", 260) * joroba(d, 0.12, 1.6) * (1 + 0.5 * np.sin(2 * np.pi * 14 * np.arange(muestras(d)) / SR))
    poner(y, rueda, 0.02, 1.1)
    poner(y, guerra(60, 0.3, rng, 0.7), 0.02, 0.6)
    return y


def b_ice(p, N, rng):
    # Hielo: el hielo cruje y queda un acero frío y grave que vibra (sin notas de cristal)
    y = np.zeros(muestras(0.3))
    for t0 in (0.0, 0.02, 0.05):
        poner(y, filtro(ruido(muestras(0.014), rng), "bp", (1200, 5000)) * decae(0.014, 0.003, 0.0003), t0, rng.uniform(0.5, 0.9))
    poner(y, yunque(720, 0.26, rng, 0.18), 0.02, 0.35)
    poner(y, coro([N(3, 2)], 0.26, "u", 0.2, 2, rng), 0.0, 0.3)
    return y


def b_forest(p, N, rng):
    # Bosque: un tronco hueco golpeado (madera grave), el crujido de una rama y hojas
    y = np.zeros(muestras(0.32))
    poner(y, campana(N(0, 3), 0.24, 0.07, 0.6, "madera", 0), 0.0, 0.8)
    poner(y, tambor(110, 0.18, 0.05, 0.4, rng), 0.0, 0.5)
    for t0 in (0.08, 0.1, 0.13):
        poner(y, filtro(ruido(muestras(0.01), rng), "bp", (500, 2500)) * decae(0.01, 0.003, 0.0003), t0, 0.4)
    hojas = filtro(ruido(len(y), rng), "bp", (2000, 6000)) * joroba(len(y) / SR, 0.4, 1.5)
    poner(y, hojas, 0.0, 0.15)
    return y


def b_bonus_nexo(p, N, rng):
    # NEXO: la losa encaja: dos golpes de piedra y una campana de bronce grave que sostiene
    y = np.zeros(muestras(0.6))
    poner(y, tambor(90, 0.12, 0.03, 0.7, rng), 0.0, 0.6)
    poner(y, guerra(64, 0.3, rng, 0.8), 0.09, 0.8)
    poner(y, campana(N(0, 3), 0.5, 0.3, 0.55, "campana", 3), 0.09, 0.5)
    return y


def b_bonus_templanza(p, N, rng):
    # ¡BONUS! (templanza): una respiración honda y el coro que se asienta en Re
    y = np.zeros(muestras(0.9))
    poner(y, svf(ruido(muestras(0.35), rng), glis(400, 900, 0.35), 2.0) * joroba(0.35, 0.7, 1.2), 0.0, 0.3)
    poner(y, coro([N(0, 2), N(3, 2)], 0.75, "o", 0.35, 3, rng), 0.12, 0.8)
    return y


def b_bonus_furia(p, N, rng):
    # FURIA: golpe sordo y un rugido grave de trompas que sube y se rompe
    y = np.zeros(muestras(0.7))
    poner(y, guerra(56, 0.4, rng), 0.0, 1.0)
    poner(y, np.tanh(2.5 * trompas([N(0, 2), N(0, 2) * 2 ** (1 / 12.0)], 0.6, 0.6, desde=-5)), 0.02, 0.7)
    return y


def b_bonus_exhumar(p, N, rng):
    # EXHUMAR: tierra removida, un retumbo que sube del fondo y un golpe hueco con el coro grave que se lamenta
    y = np.zeros(muestras(0.85))
    poner(y, filtro(ruido(muestras(0.3), rng), "bp", (150, 1200)) * joroba(0.3, 0.4, 1.5), 0.0, 0.6)
    poner(y, seno(glis(40, 75, 0.35)) * joroba(0.35, 0.8, 1.0), 0.0, 0.5)
    poner(y, guerra(52, 0.45, rng, 0.9), 0.32, 0.9)
    poner(y, coro([N(0, 2), fa(2)], 0.5, "u", 0.15, 3, rng), 0.32, 0.5)
    return y


def b_bonus_ofrenda(p, N, rng):
    # OFRENDA: un aliento que se va y un sello: golpe blando y campana de bronce lejana
    y = np.zeros(muestras(0.8))
    d = 0.45
    poner(y, svf(ruido(muestras(d), rng), glis(1500, 300, d), 2.0) * joroba(d, 0.3, 1.5), 0.0, 0.5)
    poner(y, coro([N(3, 2)], d, "u", 0.3, 2, rng), 0.0, 0.35)
    poner(y, guerra(60, 0.3, rng, 0.7), 0.42, 0.7)
    poner(y, campana(N(0, 3), 0.38, 0.25, 0.5, "campana", 3), 0.42, 0.4)
    return y


def b_bonus_prisma(p, N, rng):
    # PRISMA (ELEMENTAL 1): tres golpes distintos (piedra, bronce, acero) que se funden en un acorde grave de coro
    y = np.zeros(muestras(0.75))
    poner(y, tambor(90, 0.14, 0.04, 0.6, rng), 0.0, 0.6)
    poner(y, campana(N(0, 3), 0.3, 0.15, 0.5, "campana", 3), 0.08, 0.5)
    poner(y, yunque(900, 0.25, rng, 0.15), 0.16, 0.3)
    poner(y, coro([N(0, 2), N(3, 2), N(0, 3)], 0.5, "o", 0.2, 3, rng), 0.16, 0.6)
    return y


def b_bonus_afinidad(p, N, rng):
    # AFINIDAD (ELEMENTAL 2): dos voces graves que parten de notas distintas y se encuentran en La; tam-tam al unirse
    y = np.zeros(muestras(0.95))
    d = 0.45
    u = np.linspace(0, 1, muestras(d), endpoint=False)
    for f0 in (N(0, 2), N(0, 3)):   # una voz baja y otra alta que se encuentran en La2
        poner(y, trompas([glis(f0, N(3, 2), d)], d, 0.6), 0.0, 0.45)
    poner(y, coro([N(3, 2), N(3, 3)], 0.8, "a", 0.5, 4, rng), 0.0, 0.7)
    poner(y, guerra(54, 0.5, rng, 0.9), 0.42, 0.9)
    poner(y, tamtam(0.5, 60, 0.7, rng), 0.42, 0.4)
    return y


def b_bonus_dominio(p, N, rng):
    # DOMINIO: el poderoso A cae: dos golpes de autoridad («ta-TAAA») con trompas en Re menor, tam-tam y acero quebrado
    y = np.zeros(muestras(1.0))
    poner(y, guerra(66, 0.2, rng, 0.7), 0.0, 0.7)
    poner(y, trompas([N(3, 2), N(0, 3)], 0.24, 0.05), 0.0, 0.7)
    t0 = 0.22
    poner(y, guerra(48, 0.7, rng), t0, 1.0)
    poner(y, tamtam(0.75, 52, 0.9, rng), t0, 0.5)
    poner(y, trompas([N(0, 2), fa(2), N(3, 2), N(0, 3)], 0.75, 0.04), t0, 1.0)
    poner(y, yunque(1100, 0.5, rng, 0.35), t0, 0.3)
    poner(y, yunque(1100 * 2 ** (1 / 12.0), 0.4, rng, 0.25), t0 + 0.03, 0.2)   # el acero que se quiebra (segunda menor)
    return y


def b_bonus_ultra(p, N, rng):
    # ULTRA: barrido de borde a borde (trompas que suben de Re1 a Re3 con el aire), gran golpe y el coro
    y = np.zeros(muestras(1.2))
    d = 0.4
    poner(y, trompas([N(0, 2)], d, 0.9, desde=-12), 0.0, 0.8)
    poner(y, svf(ruido(muestras(d), rng), glis(200, 3000, d), 2.0) * joroba(d, 0.9, 0.8), 0.0, 0.4)
    t0 = d
    poner(y, guerra(46, 0.8, rng), t0, 1.0)
    poner(y, tamtam(0.8, 55, 1.0, rng), t0, 0.5)
    poner(y, trompas([N(0, 2), fa(2), N(3, 2), N(0, 3)], 0.8, 0.04), t0, 1.0)
    poner(y, coro([N(0, 3), fa(3), N(3, 3)], 0.8, "a", 0.1, 4, rng), t0, 0.55)
    poner(y, yunque(1000, 0.5, rng, 0.4), t0, 0.3)
    return y


def b_bonus_humillacion(p, N, rng):
    # HUMILLACIÓN: el más débil derriba al fuerte: tres golpes de bastón secos que caen, y un derrumbe de armadura
    y = np.zeros(muestras(1.0))
    for i, t0 in enumerate([0.0, 0.11, 0.24]):
        poner(y, tambor(120 - 18 * i, 0.12, 0.03, 0.9, rng), t0, 0.6)
        poner(y, filtro(yunque(600 - 60 * i, 0.1, rng, 0.04), "lp", 2000), t0, 0.25)
    t0 = 0.42
    poner(y, guerra(50, 0.5, rng), t0, 1.0)
    poner(y, trompas([N(0, 2), N(0, 2) * 2 ** (1 / 12.0)], 0.45, 0.03, desde=3), t0, 0.7)
    _escombros(y, rng, t0 + 0.03, 0.95, 16, 300, 3000, 0.6)
    return y


def b_lightning(p, N, rng):
    # (24-nov-2026, aprobado) relámpago de verdad: el latigazo (chasquido seco de banda ancha), el arco eléctrico que chisporrotea
    # un instante (zumbido de 100 Hz con chispas) y el trueno que rueda debajo
    y = np.zeros(muestras(0.7))
    poner(y, filtro(ruido(muestras(0.012), rng), "hp", 1500) * decae(0.012, 0.0025, 0.0002), 0.0, 1.4)
    d = 0.18
    n = muestras(d)
    chispas = (rng.random(n) < 0.02).astype(float) * rng.uniform(0.4, 1.0, n)
    chispas = np.convolve(chispas, np.exp(-np.arange(muestras(0.003)) / (0.0008 * SR)))[:n]
    arco = filtro(sierra(100 * (1 + 0.03 * rng.standard_normal(n).cumsum() / np.sqrt(n)), d, 30), "bp", (500, 4500))
    poner(y, (0.5 * arco + 1.2 * filtro(ruido(n, rng), "bp", (1500, 7000)) * chispas) * decae(d, 0.06, 0.001), 0.004, 0.55)
    dt = 0.62
    nt = muestras(dt)
    tt = np.arange(nt) / SR
    trueno = filtro(ruido(nt, rng), "lp", 180) * joroba(dt, 0.12, 1.4) * (1 + 0.5 * np.sin(2 * np.pi * 9 * tt) * np.exp(-tt / 0.3))
    poner(y, trueno, 0.03, 1.4)
    return y


# ----------------------------------------------------------------------------------------------- estilo «filo»
# (25-nov-2026, aprobado e integrado) Pedido del usuario: «acero» sonaba a campanas de latón. Un set totalmente distinto, sin
# campanas, cuencos, trompas ni coros: barridos de espada (ruido por filtros que se mueven), raspado de acero (ruido por filtros
# de peine, corto, sin resonar), impactos con subgrave y saturación, truenos de verdad, subidas de tensión y un «portal» para el
# Nexo. Las líneas son cortes de espada; los rayos, un trueno potente.

def peine(x, f, g=0.75):
    """Filtro de peine (resonancia metálica sin campana): realza f y sus armónicos."""
    d = max(int(round(SR / f)), 2)
    a = np.zeros(d + 1)
    a[0], a[d] = 1.0, -g
    return signal.lfilter([1.0], a, x)


def barrido(dur, rng, f0=500, f1=3500, f2=1200, q=2.5):
    """Barrido de espada en el aire: el filtro sube hasta f1 y cae a f2 (efecto de paso), con el soplo que crece y se corta."""
    n = muestras(dur)
    u = np.linspace(0, 1, n, endpoint=False)
    fc = np.where(u < 0.6, f0 * (f1 / f0) ** (u / 0.6), f1 * (f2 / f1) ** ((u - 0.6) / 0.4))
    return svf(ruido(n, rng), fc, q) * joroba(dur, 0.62, 1.1)


def raspado(dur, rng, f=2400, tau=0.05):
    """Acero que raspa al cortar: ruido agudo por dos peines (frecuencias no armónicas) que se apaga enseguida."""
    n = muestras(dur)
    x = filtro(ruido(n, rng), "hp", 1800)
    return (peine(x, f, 0.7) + 0.7 * peine(x, f * 1.37, 0.65)) * decae(dur, tau, 0.001) * 0.25


def impacto(dur, rng, f0=110, f1=38, fuerza=1.0):
    """Golpe con cuerpo: subgrave que cae de tono, el chasquido del contacto y saturación (sin nota)."""
    sub = seno(glis(f0, f1, dur)) * decae(dur, 0.13, 0.002)
    golpe = filtro(ruido(muestras(dur), rng), "lp", 1600) * decae(dur, 0.025, 0.0008)
    return np.tanh(1.8 * fuerza * (sub + 0.8 * golpe)) * 0.8


def estruendo(dur, rng, f0=70, f1=26):
    """Estruendo grave y largo (boom de cine): subgrave que se hunde y ruido grave que rueda."""
    sub = seno(glis(f0, f1, dur)) * decae(dur, 0.45, 0.004)
    ruedo = filtro(ruido(muestras(dur), rng), "lp", 220) * decae(dur, 0.35, 0.004)
    return np.tanh(1.6 * (sub + 1.2 * ruedo)) * 0.8


def trueno(dur, rng, potencia=1.0):
    """Trueno de verdad: el latigazo, el desgarro del aire y el retumbo que rueda en oleadas irregulares."""
    n = muestras(dur)
    t = np.arange(n) / SR
    y = np.zeros(n)
    poner(y, filtro(ruido(muestras(0.01), rng), "hp", 1200) * decae(0.01, 0.002, 0.0002), 0.0, 2.2 * potencia)
    poner(y, filtro(ruido(muestras(0.12), rng), "bp", (600, 5000)) * decae(0.12, 0.035, 0.0005), 0.004, 1.0 * potencia)
    olas = np.repeat(rng.uniform(0.2, 1.0, int(dur * 9) + 2), SR // 9 + 1)[:n]
    olas = np.convolve(olas, np.hanning(muestras(0.12)) / np.hanning(muestras(0.12)).sum(), mode="same")
    for fc, g in ((90, 1.6), (220, 1.0), (600, 0.45)):
        y += g * potencia * filtro(ruido(n, rng), "lp", fc) * olas * np.exp(-t / (0.5 * dur)) * np.clip(t / 0.03, 0, 1)
    y += 0.8 * potencia * seno(glis(55, 30, dur)) * decae(dur, 0.4, 0.01)
    return np.tanh(1.3 * y) * 0.9


def tension(dur, rng, f0=200, f1=3000):
    """Subida de tensión sin nota: ruido que sube y crece hasta cortarse."""
    n = muestras(dur)
    u = np.linspace(0, 1, n, endpoint=False)
    y = svf(ruido(n, rng), glis(f0, f1, dur), 3.0) * u ** 2 + 0.5 * filtro(ruido(n, rng), "lp", 120) * u ** 1.5
    y[-muestras(0.004):] *= np.linspace(1, 0, muestras(0.004))
    return y


def tajo(dur, rng, alto=1.0):
    """Corte de espada: el barrido rápido, el acero que muerde y un golpe seco al final."""
    y = np.zeros(muestras(dur))
    d = min(0.2, dur * 0.6)
    poner(y, barrido(d, rng, 500 * alto, 4200 * alto, 1500 * alto, 3.0), 0.0, 0.9)
    poner(y, raspado(dur - d * 0.7, rng, 2300 * alto, 0.06), d * 0.7, 1.0)
    poner(y, impacto(dur - d * 0.75, rng, 140, 50, 0.7), d * 0.75, 0.5)
    return y


def c_line(p, N, rng):
    # la línea se sella con un corte de espada limpio y un golpe con cuerpo
    y = np.zeros(muestras(0.65))
    poner(y, tajo(0.5, rng, 1.0), 0.0, 1.0)
    poner(y, impacto(0.45, rng, 100, 34, 1.0), 0.14, 0.8)
    return y


def c_plus(p, N, rng):
    # «más»: un segundo corte cruzado, más alto y rápido
    y = np.zeros(muestras(0.6))
    poner(y, tajo(0.45, rng, 1.25), 0.0, 1.0)
    poner(y, impacto(0.4, rng, 120, 40, 0.9), 0.12, 0.7)
    return y


def c_super(p, N, rng):
    # golpe de poder: tres cortes seguidos que se aceleran y el impacto final
    y = np.zeros(muestras(0.85))
    for i, t0 in enumerate([0.0, 0.12, 0.21]):
        poner(y, tajo(0.3, rng, 0.9 + 0.15 * i), t0, 0.55 + 0.15 * i)
    poner(y, impacto(0.55, rng, 95, 30, 1.2), 0.32, 1.0)
    poner(y, raspado(0.3, rng, 2800, 0.08), 0.32, 0.6)
    return y


def c_combo(p, N, rng):
    # adrenalina: la tensión sube bajo una ráfaga de cortes que se acelera y estalla un estruendo con trueno
    y = np.zeros(muestras(1.5))
    poner(y, tension(0.45, rng, 150, 3500), 0.0, 0.6)
    t, paso, i = 0.0, 0.11, 0
    while t < 0.42:
        poner(y, barrido(0.12, rng, 700, 4500, 1800, 3.5), t, 0.35 + 0.08 * i)
        t += paso
        paso = max(paso * 0.82, 0.04)
        i += 1
    t0 = 0.45
    poner(y, estruendo(1.0, rng), t0, 1.0)
    poner(y, trueno(1.0, rng, 0.6), t0, 0.6)
    poner(y, tajo(0.5, rng, 1.1), t0 - 0.05, 0.8)
    return y


def c_elemental(p, N, rng):
    # los elementos se desatan: un remolino de aire que gira y sube, y el estruendo
    y = np.zeros(muestras(0.9))
    d = 0.42
    n = muestras(d)
    u = np.linspace(0, 1, n, endpoint=False)
    fc = glis(250, 2600, d) * (1 + 0.35 * np.sin(2 * np.pi * 8 * u * d))
    poner(y, svf(ruido(n, rng), fc, 4.0) * u ** 1.3, 0.0, 0.9)
    poner(y, estruendo(0.5, rng, 80, 30), d, 1.0)
    poner(y, barrido(0.3, rng, 3000, 5000, 600, 2.0), d, 0.4)
    return y


def c_mana(p, N, rng):
    # el maná fluye al orbe: un soplo que entra y un pulso grave al llegar (sin nota)
    y = np.zeros(muestras(0.45))
    d = 0.34
    poner(y, barrido(d, rng, 300, 1800, 900, 1.8), 0.0, 0.6)
    poner(y, impacto(0.2, rng, 80, 40, 0.5), 0.26, 0.6)
    return y


def c_tally(p, N, rng):
    # un paso de la suma: un golpe seco que pega más fuerte (y un pelo más agudo) en cada paso, con el roce del acero
    paso = p["paso"]
    y = np.zeros(muestras(0.25))
    poner(y, impacto(0.22, rng, 120 + 12 * paso, 45 + 3 * paso, 0.7 + 0.08 * paso), 0.0, 0.8)
    poner(y, raspado(0.12, rng, 2000 + 150 * paso, 0.03), 0.0, 0.25 + 0.04 * paso)
    return y


def c_tally_total(p, N, rng):
    # el total golpea: corte en cruz y estruendo
    y = np.zeros(muestras(0.9))
    poner(y, tension(0.08, rng, 300, 3000), 0.0, 0.4)
    poner(y, tajo(0.45, rng, 1.1), 0.0, 0.8)
    poner(y, estruendo(0.8, rng), 0.08, 1.0)
    poner(y, raspado(0.35, rng, 2600, 0.1), 0.08, 0.6)
    return y


def c_mana_fly(p, N, rng):
    # el total vuela al orbe: un barrido rápido que pasa
    y = np.zeros(muestras(0.35))
    poner(y, barrido(0.32, rng, 400, 5000, 2000, 3.0), 0.0, 0.9)
    return y


def c_tick(p, N, rng, grado, octava):
    # tick del contador: un clic seco de cuero y metal
    y = np.zeros(muestras(0.07))
    poner(y, filtro(ruido(muestras(0.025), rng), "bp", (700 + 150 * grado, 3000)) * decae(0.025, 0.005, 0.0003), 0.0, 0.8)
    poner(y, impacto(0.05, rng, 200, 120, 0.4), 0.0, 0.3)
    return y


def c_shimmer(p, N, rng, nivel):
    # capa de la cadena: un rumor grave de tensión (aire y subgrave) que crece con el nivel, sin nota
    d = 0.6 + 0.05 * nivel
    n = muestras(d)
    u = np.linspace(0, 1, n, endpoint=False)
    y = filtro(ruido(n, rng), "lp", 150 + 40 * nivel) * joroba(d, 0.4, 1.4)
    y += 0.4 * svf(ruido(n, rng), glis(300, 900 + 150 * nivel, d), 2.0) * joroba(d, 0.6, 1.2)
    y += 0.3 * seno(38 + 2 * nivel, d) * joroba(d, 0.4, 1.4) * (1 + 0.5 * np.sin(2 * np.pi * (3 + nivel) * u * d))
    return y


def c_chain_finale(p, N, rng):
    # remate: la tensión sube, un trueno potente y el estruendo, con un corte final
    y = np.zeros(muestras(2.4))
    poner(y, tension(0.4, rng, 150, 4000), 0.0, 0.8)
    t0 = 0.4
    poner(y, trueno(1.9, rng, 1.0), t0, 1.0)
    poner(y, estruendo(1.2, rng, 65, 24), t0, 1.0)
    poner(y, tajo(0.5, rng, 1.0), t0 - 0.06, 0.7)
    return y


def c_lightning(p, N, rng):
    # el rayo de los combos: un trueno potente (latigazo, desgarro y retumbo largo)
    return trueno(1.3, rng, 1.0)


def c_nexo(p, N, rng):
    # NEXO (especial): la casilla se abre como un portal: un «vwoom» resonante que sube y baja, tres latidos de subgrave y un
    # soplo que se lo traga; distinto de todo lo demás
    y = np.zeros(muestras(0.95))
    d = 0.7
    n = muestras(d)
    u = np.linspace(0, 1, n, endpoint=False)
    fc = 140 * (900 / 140) ** np.sin(np.pi * np.clip(u / 0.85, 0, 1)) ** 1.5
    voz = svf(ruido(n, rng), fc, 9.0) + 0.6 * svf(ruido(n, rng), fc * 1.5, 9.0)
    poner(y, voz * joroba(d, 0.4, 1.3), 0.0, 1.0)
    for i in range(3):
        poner(y, seno(glis(60, 35, 0.22)) * decae(0.22, 0.08, 0.004), 0.08 + 0.2 * i, 0.9 - 0.2 * i)
    poner(y, barrido(0.35, rng, 2500, 4000, 200, 1.5), 0.55, 0.4)
    return y


def c_capture(p, N, rng):
    # la carta se voltea: una parada (dos aceros que chocan y raspan) sobre un golpe
    y = np.zeros(muestras(0.42))
    poner(y, barrido(0.14, rng, 600, 3500, 1500, 3.0), 0.0, 0.6)
    poner(y, raspado(0.28, rng, 2900, 0.05), 0.12, 1.2)
    poner(y, impacto(0.28, rng, 130, 50, 0.8), 0.12, 0.7)
    return y


def c_place(p, N, rng):
    # la carta cae con peso: roce y golpe seco sobre la piedra
    y = np.zeros(muestras(0.3))
    poner(y, papel(0.07, rng, 3000, 1500), 0.0, 0.3)
    poner(y, impacto(0.25, rng, 120, 55, 0.8), 0.045, 1.0)
    return y


def c_damage(p, N, rng):
    # golpe a la vida: un tajo que entra en la carne/armadura y un impacto sordo y saturado
    y = np.zeros(muestras(0.45))
    poner(y, tajo(0.3, rng, 0.8), 0.0, 0.7)
    poner(y, impacto(0.4, rng, 90, 30, 1.4), 0.08, 1.0)
    return y


def c_rare_reveal(p, N, rng):
    # BONO RARO: la tensión sube, un vacío y el estruendo con un corte
    y = np.zeros(muestras(1.7))
    poner(y, tension(0.44, rng, 150, 3500), 0.0, 0.8)
    t0 = 0.47
    poner(y, estruendo(1.2, rng, 70, 24), t0, 1.0)
    poner(y, tajo(0.5, rng, 1.0), t0 - 0.05, 0.8)
    poner(y, trueno(1.2, rng, 0.5), t0, 0.5)
    return y


def c_legendary_reveal(p, N, rng):
    # BONO LEGENDARIO: dos latidos, una subida larga y el trueno más potente con el estruendo
    y = np.zeros(muestras(2.9))
    poner(y, impacto(0.3, rng, 70, 35, 0.9), 0.0, 0.9)
    poner(y, impacto(0.3, rng, 65, 32, 0.8), 0.17, 0.7)
    poner(y, tension(0.62, rng, 120, 4500), 0.33, 1.0)
    t0 = 0.95
    poner(y, trueno(1.9, rng, 1.2), t0, 1.0)
    poner(y, estruendo(1.6, rng, 60, 22), t0, 1.0)
    poner(y, tajo(0.55, rng, 1.0), t0 - 0.06, 0.8)
    return y


# --- estilo «filo», segunda tanda (26-nov-2026, PROPUESTA): los sonidos que aún llevaban campana, yunque, trompas o coro
# («campanitas», según el usuario) pasan a golpes, cortes, aire, tierra, fuego y subgrave, sin notas.

def latido_grave(f=48.0, dur=0.3):
    return seno(glis(f * 1.2, f, dur)) * decae(dur, 0.09, 0.004)


def d_invalid(p, N, rng):
    # «no»: golpe sordo contra un escudo de madera y cuero
    y = np.zeros(muestras(0.16))
    poner(y, impacto(0.14, rng, 150, 80, 0.7), 0.0, 0.8)
    poner(y, filtro(ruido(muestras(0.05), rng), "bp", (300, 1200)) * decae(0.05, 0.012, 0.0005), 0.0, 0.5)
    return y


def d_full(p, N, rng):
    # tablero lleno: estruendo y el aire que barre el tablero
    y = np.zeros(muestras(1.0))
    poner(y, estruendo(0.9, rng, 70, 26), 0.0, 1.0)
    poner(y, barrido(0.6, rng, 3500, 2000, 250, 1.5), 0.0, 0.5)
    return y


def d_sacrifice(p, N, rng):
    # el portal se traga la carta: un remolino de aire que cae en espiral y un golpe hondo al cerrarse
    y = np.zeros(muestras(0.62))
    d = 0.46
    n = muestras(d)
    u = np.linspace(0, 1, n, endpoint=False)
    fc = glis(2600, 180, d) * (1 + 0.3 * np.sin(2 * np.pi * (6 + 10 * u) * u * d))
    poner(y, svf(ruido(n, rng), fc, 4.0) * joroba(d, 0.3, 1.5), 0.0, 0.9)
    poner(y, seno(glis(90, 40, d)) * joroba(d, 0.3, 1.2), 0.0, 0.4)
    poner(y, impacto(0.18, rng, 70, 35, 0.9), 0.44, 0.9)
    return y


def d_banish(p, N, rng):
    # destierro sin maná: un aliento helado que se deshace en polvo
    y = np.zeros(muestras(0.48))
    d = 0.44
    poner(y, svf(ruido(muestras(d), rng), glis(2400, 600, d), 2.0) * joroba(d, 0.2, 1.8), 0.0, 0.8)
    poner(y, filtro(ruido(muestras(d), rng), "hp", 3000) * joroba(d, 0.5, 2.0), 0.0, 0.15)
    return y


def d_ability(p, N, rng):
    # una runa se enciende: el aire se recoge «al revés» y estalla en un golpe con chispas de fuego
    y = np.zeros(muestras(0.6))
    d = 0.26
    poner(y, tension(d, rng, 300, 2500), 0.0, 0.8)
    poner(y, impacto(0.3, rng, 110, 45, 0.9), d, 0.8)
    poner(y, filtro(ruido(muestras(0.2), rng), "bp", (1500, 6000)) * decae(0.2, 0.05, 0.001) * 0.5, d, 0.5)
    return y


def d_turn(p, N, rng):
    # cambio de turno: un soplo corto y un latido grave
    y = np.zeros(muestras(0.45))
    poner(y, barrido(0.3, rng, 300, 1200, 500, 1.6), 0.0, 0.5)
    poner(y, latido_grave(52, 0.3), 0.12, 0.7)
    return y


def d_crystal(p, N, rng):
    # el cristal gira: aire que gira y se frena (3 vueltas en 1 s) y un golpe seco cuando se detiene
    y = np.zeros(muestras(1.4))
    d = 1.0
    n = muestras(d)
    u = np.linspace(0, 1, n, endpoint=False)
    pasa = (0.5 + 0.5 * np.cos(2 * (2 * np.pi * 3 * (1 - (1 - u) ** 2)))) ** 2
    poner(y, svf(ruido(n, rng), 500 + 1800 * pasa, 4.0) * (0.4 + 0.6 * pasa) * (0.5 + 0.5 * (1 - u)), 0.0, 0.8)
    poner(y, impacto(0.4, rng, 100, 38, 1.0), 1.0, 1.0)
    return y


def d_start(p, N, rng):
    # empieza el duelo: dos golpes de tambor de guerra, la tensión sube y un corte que lo abre
    y = np.zeros(muestras(1.0))
    poner(y, impacto(0.4, rng, 80, 32, 1.0), 0.0, 0.9)
    poner(y, impacto(0.4, rng, 80, 32, 1.0), 0.22, 1.0)
    poner(y, tension(0.3, rng, 200, 3000), 0.22, 0.5)
    poner(y, tajo(0.45, rng, 1.0), 0.48, 0.8)
    poner(y, estruendo(0.5, rng, 70, 30), 0.52, 0.7)
    return y


def d_win(p, N, rng):
    # victoria: la tensión sube, un corte final y el estruendo que retumba largo, con un trueno lejano
    y = np.zeros(muestras(2.0))
    poner(y, tension(0.4, rng, 150, 4000), 0.0, 0.8)
    poner(y, tajo(0.5, rng, 1.1), 0.36, 0.9)
    poner(y, estruendo(1.4, rng, 65, 22), 0.4, 1.0)
    poner(y, trueno(1.5, rng, 0.6), 0.4, 0.6)
    return y


def d_lose(p, N, rng):
    # derrota: un latido que se apaga, el viento y la tierra que se derrumba
    y = np.zeros(muestras(1.8))
    for i, t0 in enumerate([0.0, 0.55, 1.15]):
        poner(y, latido_grave(46 - 3 * i, 0.4), t0, 0.9 - 0.25 * i)
    poner(y, svf(ruido(muestras(1.6), rng), glis(900, 250, 1.6), 2.0) * joroba(1.6, 0.3, 1.5), 0.1, 0.5)
    _escombros(y, rng, 0.6, 1.5, 10, 120, 900, 0.5)
    return filtro(y, "lp", 2400)


def d_tie(p, N, rng):
    # empate: dos golpes iguales que chocan y quedan en el aire
    y = np.zeros(muestras(1.2))
    poner(y, impacto(0.4, rng, 90, 35, 1.0), 0.0, 0.9)
    poner(y, impacto(0.4, rng, 90, 35, 1.0), 0.02, 0.9)
    poner(y, raspado(0.3, rng, 2300, 0.07), 0.0, 0.6)
    poner(y, svf(ruido(muestras(1.0), rng), glis(400, 900, 1.0), 2.0) * joroba(1.0, 0.4, 1.4), 0.1, 0.4)
    return y


def d_ice(p, N, rng):
    # Hielo: el hielo cruje y se astilla (sin notas)
    y = np.zeros(muestras(0.32))
    for t0 in (0.0, 0.015, 0.04, 0.07, 0.11):
        poner(y, filtro(ruido(muestras(0.016), rng), "bp", (1500, 7000)) * decae(0.016, 0.003, 0.0003), t0, rng.uniform(0.5, 1.0))
    poner(y, svf(ruido(muestras(0.25), rng), glis(4000, 1500, 0.25), 2.0) * joroba(0.25, 0.1, 2.0), 0.02, 0.3)
    poner(y, impacto(0.15, rng, 160, 90, 0.5), 0.0, 0.4)
    return y


def d_forest(p, N, rng):
    # Bosque: una rama que cruje y se parte, y las hojas
    y = np.zeros(muestras(0.34))
    for t0 in (0.0, 0.03, 0.05, 0.09):
        poner(y, filtro(ruido(muestras(0.012), rng), "bp", (400, 2500)) * decae(0.012, 0.003, 0.0003), t0, rng.uniform(0.5, 0.9))
    poner(y, impacto(0.2, rng, 130, 70, 0.6), 0.09, 0.6)
    poner(y, filtro(ruido(muestras(0.3), rng), "bp", (2000, 6000)) * joroba(0.3, 0.4, 1.5), 0.0, 0.2)
    return y


def d_bonus_templanza(p, N, rng):
    # ¡BONUS!: una respiración honda y un latido grave que se asienta
    y = np.zeros(muestras(0.8))
    poner(y, svf(ruido(muestras(0.4), rng), glis(400, 900, 0.4), 2.0) * joroba(0.4, 0.7, 1.2), 0.0, 0.6)
    poner(y, latido_grave(50, 0.4), 0.38, 0.9)
    return y


def d_bonus_furia(p, N, rng):
    # FURIA: un golpe sordo y un rugido de fuego que sube y se rompe
    y = np.zeros(muestras(0.7))
    poner(y, impacto(0.4, rng, 85, 30, 1.2), 0.0, 1.0)
    d = 0.5
    poner(y, np.tanh(3 * svf(ruido(muestras(d), rng), glis(150, 900, d), 1.2) * joroba(d, 0.6, 1.2)), 0.03, 0.6)
    return y


def d_bonus_exhumar(p, N, rng):
    # EXHUMAR: tierra removida, un retumbo que sube del fondo y un golpe hueco
    y = np.zeros(muestras(0.8))
    poner(y, filtro(ruido(muestras(0.3), rng), "bp", (150, 1200)) * joroba(0.3, 0.4, 1.5), 0.0, 0.7)
    poner(y, seno(glis(40, 75, 0.35)) * joroba(0.35, 0.8, 1.0), 0.0, 0.5)
    poner(y, impacto(0.4, rng, 75, 32, 1.0), 0.32, 0.9)
    _escombros(y, rng, 0.34, 0.75, 8, 150, 1000, 0.5)
    return y


def d_bonus_ofrenda(p, N, rng):
    # OFRENDA: un aliento que se va y el golpe de un sello sobre la piedra
    y = np.zeros(muestras(0.75))
    d = 0.45
    poner(y, svf(ruido(muestras(d), rng), glis(1500, 300, d), 2.0) * joroba(d, 0.3, 1.5), 0.0, 0.7)
    poner(y, impacto(0.3, rng, 110, 50, 0.9), 0.42, 0.9)
    return y


def d_bonus_prisma(p, N, rng):
    # PRISMA: tres golpes distintos (piedra, madera, acero raspado) que se funden en un soplo
    y = np.zeros(muestras(0.7))
    poner(y, impacto(0.15, rng, 140, 70, 0.7), 0.0, 0.7)
    poner(y, impacto(0.15, rng, 110, 55, 0.7), 0.08, 0.7)
    poner(y, raspado(0.2, rng, 2400, 0.05), 0.16, 0.8)
    poner(y, barrido(0.45, rng, 400, 2200, 800, 2.0), 0.16, 0.5)
    return y


def d_bonus_afinidad(p, N, rng):
    # AFINIDAD: dos ráfagas de aire que se cruzan y se funden en un golpe
    y = np.zeros(muestras(0.9))
    poner(y, barrido(0.42, rng, 300, 2600, 900, 2.5), 0.0, 0.6)
    poner(y, barrido(0.42, rng, 2600, 600, 900, 2.5), 0.0, 0.6)
    poner(y, estruendo(0.5, rng, 75, 30), 0.4, 0.9)
    return y


def d_bonus_dominio(p, N, rng):
    # DOMINIO: el poderoso A cae: dos golpes de autoridad, un corte y el acero que se quiebra
    y = np.zeros(muestras(0.95))
    poner(y, impacto(0.25, rng, 90, 40, 0.9), 0.0, 0.7)
    t0 = 0.22
    poner(y, tajo(0.45, rng, 1.0), t0 - 0.05, 0.8)
    poner(y, estruendo(0.7, rng, 65, 24), t0, 1.0)
    poner(y, raspado(0.3, rng, 1900, 0.04) * 1.2, t0 + 0.04, 0.8)
    return y


def d_bonus_ultra(p, N, rng):
    # ULTRA: un barrido de borde a borde, un corte largo y el estruendo con trueno
    y = np.zeros(muestras(1.2))
    poner(y, barrido(0.4, rng, 200, 5000, 1500, 2.5), 0.0, 0.8)
    poner(y, tajo(0.5, rng, 1.2), 0.35, 0.9)
    poner(y, estruendo(0.8, rng, 62, 22), 0.4, 1.0)
    poner(y, trueno(0.8, rng, 0.5), 0.4, 0.5)
    return y


def d_bonus_humillacion(p, N, rng):
    # HUMILLACIÓN: tres golpes secos de bastón que caen y un derrumbe de armadura
    y = np.zeros(muestras(1.0))
    for i, t0 in enumerate([0.0, 0.11, 0.24]):
        poner(y, impacto(0.12, rng, 160 - 20 * i, 80, 0.8), t0, 0.7)
    t0 = 0.42
    poner(y, estruendo(0.5, rng, 70, 28), t0, 1.0)
    poner(y, raspado(0.3, rng, 2100, 0.06), t0, 0.6)
    _escombros(y, rng, t0 + 0.03, 0.95, 16, 300, 3000, 0.6)
    return y


# --- tercera tanda «filo» (26-nov-2026, aprobada e integrada; pedido del usuario): cada elemento suena a su elemento, el rayo es corriente
# eléctrica, la revelación de los raros es mística y el latido se oye.

def e_fuego(p, N, rng):
    # Fuego: una llamarada que prende (soplo que ruge) y sigue ardiendo con un crepitar denso
    d = 0.55
    n = muestras(d)
    t = np.arange(n) / SR
    chispas = (rng.random(n) < 0.006).astype(float) * rng.uniform(0.3, 1.0, n)
    crepita = np.convolve(chispas, np.exp(-np.arange(muestras(0.003)) / (0.0008 * SR)))[:n]
    llama = svf(ruido(n, rng), 300 + 500 * np.abs(np.sin(2 * np.pi * 3.3 * t)), 0.9) * joroba(d, 0.15, 1.3)
    sopla = svf(ruido(n, rng), glis(200, 900, d), 1.2) * joroba(d, 0.1, 2.0)
    x = filtro(ruido(n, rng), "bp", (1500, 6000)) * crepita * joroba(d, 0.2, 1.2)
    return 0.8 * llama + 0.7 * sopla + 0.9 * x


def e_agua(p, N, rng):
    # Agua: una gota que cae en agua quieta («plic») y la onda que se apaga
    y = np.zeros(muestras(0.42))
    poner(y, filtro(ruido(muestras(0.006), rng), "bp", (800, 3000)) * decae(0.006, 0.0015, 0.0002), 0.0, 0.3)
    poner(y, seno(glis(700, 1500, 0.06, "lin")) * decae(0.06, 0.018, 0.0008), 0.004, 0.9)
    poner(y, seno(glis(900, 1250, 0.09, "lin")) * decae(0.09, 0.03, 0.002), 0.045, 0.35)
    poner(y, filtro(ruido(muestras(0.3), rng), "lp", 600) * joroba(0.3, 0.2, 1.5), 0.02, 0.15)
    return y


def e_tierra(p, N, rng):
    # Tierra: un temblor grave que sacude y rocas que ruedan y chocan
    d = 0.7
    n = muestras(d)
    t = np.arange(n) / SR
    temblor = filtro(ruido(n, rng), "lp", 110) * (1 + 0.6 * np.sin(2 * np.pi * 7 * t)) * joroba(d, 0.15, 1.4)
    y = 1.6 * temblor + 0.6 * seno(glis(48, 34, d)) * joroba(d, 0.2, 1.4)
    for _ in range(14):
        t0 = rng.uniform(0.03, d * 0.8)
        roca = filtro(ruido(muestras(0.03), rng), "bp", (180, rng.uniform(900, 2200))) * decae(0.03, 0.007, 0.0006)
        poner(y, roca, t0, rng.uniform(0.3, 0.8))
    return y


def e_rayo(p, N, rng):
    # Rayo: un trueno corto (latigazo y retumbo)
    return trueno(0.6, rng, 0.9)


def e_hielo(p, N, rng):
    # Hielo: la escarcha se extiende crujiendo (chasquidos finos que se aceleran) y un silbido frío
    d = 0.45
    y = np.zeros(muestras(d))
    t0, paso = 0.0, 0.05
    while t0 < d * 0.85:
        poner(y, filtro(ruido(muestras(0.01), rng), "bp", (2500, 9000)) * decae(0.01, 0.0018, 0.0002), t0, rng.uniform(0.4, 1.0))
        t0 += paso * rng.uniform(0.5, 1.2)
        paso = max(paso * 0.85, 0.008)
    poner(y, filtro(ruido(muestras(d), rng), "hp", 5000) * joroba(d, 0.6, 1.5), 0.0, 0.12)
    poner(y, filtro(ruido(muestras(0.12), rng), "bp", (600, 2500)) * decae(0.12, 0.03, 0.001), d * 0.6, 0.5)
    return y


def e_viento(p, N, rng):
    # Viento: una ventisca que aúlla (ráfagas y un silbido resonante que sube y baja)
    d = 0.75
    n = muestras(d)
    t = np.arange(n) / SR
    rafaga = 0.6 + 0.4 * np.sin(2 * np.pi * 2.1 * t + 0.6) * np.sin(2 * np.pi * 0.9 * t)
    aullido = svf(ruido(n, rng), 520 + 300 * np.sin(2 * np.pi * 1.4 * t), 12.0)
    soplo = svf(ruido(n, rng), 900 + 600 * np.sin(2 * np.pi * 1.1 * t + 1), 1.5)
    nieve = filtro(ruido(n, rng), "hp", 4000) * 0.3
    return (1.2 * aullido + 0.8 * soplo + nieve) * rafaga * joroba(d, 0.35, 1.3)


def e_veneno(p, N, rng):
    # Veneno: un ácido que muerde el material: siseo corrosivo con chisporroteo denso y burbujas espesas
    d = 0.55
    n = muestras(d)
    chispas = (rng.random(n) < 0.03).astype(float) * rng.uniform(0.2, 1.0, n)
    chis = np.convolve(chispas, np.exp(-np.arange(muestras(0.002)) / (0.0005 * SR)))[:n]
    siseo = filtro(ruido(n, rng), "bp", (2500, 9000)) * (0.4 + chis) * joroba(d, 0.08, 1.2)
    y = 0.9 * siseo
    for t0, f0 in [(0.05, 120), (0.17, 150), (0.3, 110)]:
        poner(y, gota(f0, f0 * 1.7, 0.08, 0.025), t0, 0.5)
    return y


def e_bosque(p, N, rng):
    # Bosque: el tronco de un árbol que cruje (fricción de la madera, chasquidos que se aceleran y se frenan) y un último crujido
    d = 0.6
    y = np.zeros(muestras(d))
    t0 = 0.0
    while t0 < d * 0.8:
        u = t0 / (d * 0.8)
        paso = 1.0 / (90 + 110 * np.sin(np.pi * u))   # el crujido acelera y frena
        poner(y, filtro(ruido(muestras(0.006), rng), "bp", (250, 1400)) * decae(0.006, 0.0015, 0.0002), t0, 0.5 + 0.5 * np.sin(np.pi * u))
        t0 += paso
    y = filtro(peine(y, 180, 0.6), "lp", 2500)   # el cuerpo hueco de la madera
    poner(y, filtro(ruido(muestras(0.04), rng), "bp", (300, 2500)) * decae(0.04, 0.008, 0.0005), d * 0.82, 1.2)
    return y


def e_corriente(p, N, rng):
    # LIGHTNING: corriente eléctrica: el chispazo, el zumbido del arco (100 Hz con armónicos) que crepita y se corta
    d = 0.75
    n = muestras(d)
    t = np.arange(n) / SR
    zumbido = sierra(100 * (1 + 0.01 * np.sin(2 * np.pi * 7 * t)), d, 40)
    arco = filtro(zumbido, "bp", (200, 5000)) * (0.6 + 0.4 * (rng.random(n) < 0.97).astype(float))
    chispas = (rng.random(n) < 0.012).astype(float) * rng.uniform(0.4, 1.0, n)
    chis = np.convolve(chispas, np.exp(-np.arange(muestras(0.003)) / (0.0007 * SR)))[:n]
    crepita = filtro(ruido(n, rng), "bp", (2000, 9000)) * chis
    env = np.clip(t / 0.01, 0, 1) * (1 - np.clip((t - d + 0.08) / 0.08, 0, 1))
    y = (0.7 * arco + 1.2 * crepita) * env * (0.75 + 0.25 * np.sin(2 * np.pi * 13 * t))
    poner(y, filtro(ruido(muestras(0.012), rng), "hp", 1500) * decae(0.012, 0.0025, 0.0002), 0.0, 1.6)
    return y


def e_revelacion(p, N, rng):
    # RARE_REVEAL (místico): un susurro de aire que se recoge al revés, un barrido resonante etéreo (como un hechizo que se abre),
    # el golpe hondo y una cola de aire brillante que se desvanece; sin campanas ni coro
    y = np.zeros(muestras(1.8))
    d = 0.47
    n = muestras(d)
    u = np.linspace(0, 1, n, endpoint=False)
    susurro = svf(ruido(n, rng), 600 + 2600 * u ** 2, 6.0) * u ** 2.2
    hechizo = (svf(ruido(n, rng), 300 * (8 ** u), 14.0) + 0.7 * svf(ruido(n, rng), 450 * (8 ** u), 14.0)) * u ** 1.6
    poner(y, susurro, 0.0, 0.6)
    poner(y, hechizo, 0.0, 0.9)
    t0 = d
    poner(y, estruendo(1.0, rng, 60, 24), t0, 0.9)
    m = muestras(1.2)
    cola = svf(ruido(m, rng), glis(5000, 1500, 1.2), 5.0) * decae(1.2, 0.35, 0.01)
    poner(y, cola, t0, 0.35)
    poner(y, svf(ruido(m, rng), glis(700, 300, 1.2), 10.0) * decae(1.2, 0.4, 0.01), t0, 0.5)
    return y


def e_latido(p, N, rng):
    # latido doble «lub-dub» grave y con cuerpo (se oye en altavoces pequeños: armónicos y un golpe de pecho)
    y = np.zeros(muestras(0.45))
    poner(y, impacto(0.22, rng, 62, 40, 1.0), 0.0, 1.0)
    poner(y, impacto(0.2, rng, 55, 36, 0.8), 0.16, 0.7)
    return filtro(y, "lp", 900)


# --- sonidos grabados de bibliotecas libres (26-nov-2026, aprobados por el usuario): la fuente original CC0 está en tools/sonido/fuentes_cc0/
# (con su autor en tools/sonido/fuentes_cc0/CREDITOS.md); aquí solo se recorta, se suaviza y se nivela como los demás.

def _cc0(nombre, desde, dur, entra=0.015, sale=0.3, carpeta="fuentes_cc0"):
    """Tramo [desde, desde+dur] s de un WAV de tools/sonido/<carpeta>, mono a 44,1 kHz, con fundidos de entrada y salida."""
    from scipy.io import wavfile
    sr, x = wavfile.read(os.path.join(os.path.dirname(os.path.abspath(__file__)), carpeta, nombre))
    x = x.astype(float)
    if x.ndim > 1:
        x = x.mean(axis=1)
    x /= (32768.0 if np.max(np.abs(x)) > 2 else 1.0)
    if sr != SR:
        x = signal.resample_poly(x, SR, sr)
    y = x[int(desde * SR):int((desde + dur) * SR)].copy()
    a, b = int(entra * SR), int(sale * SR)
    y[:a] *= np.linspace(0, 1, a)
    y[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return y


def f_fuego_cc0(p, N, rng):
    # Fuego: fuego que crepita, grabado («Fire Crackling», AntumDeluge, CC0, OpenGameArt); 1 s del tramo más vivo
    return _cc0("fire-1.wav", 0.35, 1.0)


def _trueno_grabado(dur, sale=0.3):
    """Trueno cercano grabado que aportó el usuario (16-dic-2026), desde el chasquido. Obra propia del usuario."""
    return _cc0("trueno_cercano.wav", 0.0, dur, 0.001, sale, "fuentes_usuario")


def f_rayo_grabado(p, N, rng):
    # LIGHTNING: el trueno grabado, con el crepitar del arco eléctrico apenas debajo del chasquido
    y = _trueno_grabado(1.4, 0.5)
    poner(y, e_corriente(p, N, rng)[:muestras(0.3)] * decae(0.3, 0.09, 0.002), 0.0, 0.12)
    return y


def f_elem_rayo_grabado(p, N, rng):
    # ELEM_RAYO: el mismo trueno, más corto
    return _trueno_grabado(0.9, 0.4)


# ----------------------------------------------------------------------------------------------- tabla
def S(archivo, grupo, evento, hoy, timbre, funcion, ms, nivel, tono=0, brillo=1.0, reverb=0.0, cola=0.3, hoy_tono=0, paso=0):
    # hoy_tono: semitonos con que suena HOY ese papel (para compararlo en la página de escucha; 0 = sin transponer)
    return dict(archivo=archivo, grupo=grupo, evento=evento, hoy=hoy, timbre=timbre, funcion=funcion,
                ms=ms, nivel=nivel, tono=tono, brillo=brillo, reverb=reverb, cola=cola, hoy_tono=hoy_tono, paso=paso)


# Clave -> archivo, grupo, evento del juego, clave que suena HOY en ese evento (None = hoy no suena),
# timbre, función, y los números para ajustarlo: ms, nivel, tono, brillo, reverb, cola.
SONIDOS = {
    # ---- interfaz (30–120 ms)
    "SELECT": S("sfx-select.wav", "Interfaz", "Mover el cursor, elegir carta o casilla, menús", "SELECT",
                "Toque apagado, como una ficha de piedra; muy suave", g_select, ms=45, nivel=-8),
    "BACK": S("sfx-back.wav", "Interfaz", "Volver a la mano, cancelar", "BACK",
              "Dos toques apagados que bajan", g_back, ms=95, nivel=-5),
    "INVALID": S("sfx-invalid.wav", "Interfaz", "Acción no permitida", "INVALID",
                 "Golpe sordo y grave con dos notas pegadas", g_invalid, ms=115, nivel=-3),
    "CARD": S("sfx-card.wav", "Interfaz", "Cada carta repartida al empezar", "CARD",
              "Roce corto de carta, sin nota", g_card, ms=80, nivel=-5),
    # ---- jugadas (150–600 ms)
    "PLACE": S("sfx-place.wav", "Jugadas", "Colocar una carta en el tablero", "CARD",
               "La carta cae con peso sobre la losa; resuena un cuenco grave (Re3)", g_place, ms=300, nivel=0, reverb=0.16, cola=0.3),
    "CAPTURE": S("sfx-capture.wav", "Jugadas", "Capturas (la carta se voltea)", "TURN",
                 "Soplo del giro, golpe de tambor y choque de metal oscuro", g_capture, ms=400, nivel=0, reverb=0.18, cola=0.35),
    "LINE": S("sfx-line.wav", "Jugadas", "Línea completada", "SPECIAL",
              "Tensión que sube, doble golpe de tambor y acorde de metales que estalla, con filo de acero", g_line, ms=600, nivel=1, reverb=0.22, cola=0.5),
    "FULL": S("sfx-full.wav", "Jugadas", "Tablero lleno", "SPECIAL",
              "Gran gong con tambor profundo, metales graves con séptima y platillo", g_full, ms=600, nivel=2, reverb=0.25, cola=0.5),
    "SACRIFICE": S("sfx-sacrifice.wav", "Jugadas", "La carta entra al portal de Sacrificios", "BACK",
                   "Tono y soplo que caen en espiral y un golpe grave al cerrarse", g_sacrifice, ms=540, nivel=0, reverb=0.18, cola=0.35),
    "BANISH": S("sfx-banish.wav", "Jugadas", "Destierro sin maná", "BACK",
                "Nota fría que se entrecorta y se deshace en polvo", g_banish, ms=380, nivel=-3, reverb=0.15, cola=0.3),
    "DAMAGE": S("sfx-damage.wav", "Jugadas", "Perder vida (número rojo sobre el orbe)", None,
                "Tambor seco, chasquido y acorde grave disonante", g_damage, ms=330, nivel=0, reverb=0.14, cola=0.25),
    "MANA_GAIN": S("sfx-mana-gain.wav", "Jugadas", "Ganar maná por combo o sacrificio", None,
                   "Cuerdas que se abren y dos cuencos graves que suben una quinta", g_mana, ms=440, nivel=-3, reverb=0.2, cola=0.35),
    "GRAVEYARD": S("sfx-graveyard.wav", "Jugadas", "Las cartas llegan al cementerio", None,
                   "Golpe blando y grave con polvo; muy discreto", g_graveyard, ms=270, nivel=-4, reverb=0.12, cola=0.25),
    "ABILITY": S("sfx-ability.wav", "Jugadas", "Se activa una habilidad (mensaje en el cuadro)", None,
                 "Crece «al revés» y se resuelve en una campana oscura con gong", g_ability, ms=500, nivel=0, reverb=0.22, cola=0.4),
    # ---- combos (hasta ~1,5 s; salen en este orden, cada 850 ms)
    "PLUS": S("sfx-plus.wav", "Combos", "Mensaje «Plus!» (línea de más de 3 cartas)", None,
              "Segundo acorde de metales una quinta arriba, con golpe y filo: «¡más!»", g_plus, ms=520, nivel=1, reverb=0.22, cola=0.45),
    "ELEMENTAL": S("sfx-elemental.wav", "Combos", "Mensaje «Elemental!»", None,
                   "El viento sube en remolino, el coro crece y todo estalla en un golpe", g_elemental, ms=780, nivel=1, reverb=0.24, cola=0.5),
    "SUPER": S("sfx-super.wav", "Combos", "Mensaje «Super!» (capturas)", None,
               "Tres tambores rápidos, metales que trepan y estallan en un acorde alto con filo", g_super, ms=720, nivel=1, reverb=0.22, cola=0.5),
    "COMBO": S("sfx-combo.wav", "Combos", "Mensaje «Combo!» (varios bonos)", None,
               "Redoble que se acelera y sube, gran golpe con gong, metales a pleno y platillo; un segundo golpe lo remata", g_combo, ms=1250, nivel=3, reverb=0.28, cola=0.7),
    # ---- turno y cartas
    "TURN_START": S("sfx-turn-start.wav", "Turno y cartas", "Cambio de turno (el orbe cambia de lado)", None,
                    "Cuerdas huecas (Re, La, Re) que florecen y se apagan", g_turn, ms=400, nivel=-3, reverb=0.22, cola=0.4),
    "DRAW": S("sfx-draw.wav", "Turno y cartas", "Robar al inicio del turno", None,
              "Roce de carta y un toque apagado al llegar a la mano", g_draw, ms=190, nivel=-4),
    "EXTRA_CARD": S("sfx-extra-card.wav", "Turno y cartas", "Tomar la carta extra", "SELECT",
                    "Dos roces y dos toques apagados que suben", g_extra, ms=290, nivel=-3, reverb=0.1, cola=0.2),
    # ---- inicio y fin de partida
    "CRYSTAL": S("sfx-crystal.wav", "Inicio y fin de partida", "El cristal gira y sortea quién inicia", "START",
                 "Zumbido de cuenco que se frena 1 s, y golpe de cuenco y gong al señalar", g_crystal, ms=1500, nivel=0, reverb=0.24, cola=0.5),
    "START": S("sfx-start.wav", "Inicio y fin de partida", "Empieza la partida (el cristal ya eligió)", "START",
               "Tambor de guerra, gong y cuerdas graves en quintas", g_start, ms=620, nivel=1, reverb=0.24, cola=0.5),
    "WIN": S("sfx-win.wav", "Inicio y fin de partida", "Victoria", None,
             "Timbales, cuerdas en suspenso que resuelven en Re mayor con gong, metales y platillo", g_win, ms=1480, nivel=2, reverb=0.28, cola=0.8),
    "LOSE": S("sfx-lose.wav", "Inicio y fin de partida", "Derrota", None,
              "Cuerdas en Re menor que se cierran, campana que dobla y bajo que se hunde", g_lose, ms=1380, nivel=1, reverb=0.28, cola=0.7),
    "TIE": S("sfx-tie.wav", "Inicio y fin de partida", "Empate", None,
             "Quintas abiertas y dos cuencos: queda en suspenso", g_tie, ms=1120, nivel=-1, reverb=0.25, cola=0.6),
    # ---- opcional: acento por elemento al colocar (se suma a PLACE)
    "ELEM_FUEGO": S("sfx-elem-fire.wav", "Opcional: elementos", "Carta de Fuego en casilla de Fuego (+1)", None,
                   "Llamarada corta que crepita", g_fire, ms=270, nivel=-4, reverb=0.1, cola=0.2),
    "ELEM_AGUA": S("sfx-elem-water.wav", "Opcional: elementos", "Carta de Agua en casilla de Agua (+1)", None,
                    "Gota grave, salpicadura y la onda que se aleja", g_water, ms=300, nivel=-4, reverb=0.25, cola=0.3),
    "ELEM_TIERRA": S("sfx-elem-earth.wav", "Opcional: elementos", "Carta de Tierra en casilla de Tierra (+1)", None,
                    "Retumbo grave con piedrecitas", g_earth, ms=290, nivel=-4, reverb=0.1, cola=0.2),
    "ELEM_RAYO": S("sfx-elem-thunder.wav", "Opcional: elementos", "Carta de Rayo en casilla de Rayo (+1)", None,
                      "Chasquido eléctrico y trueno corto", g_thunder, ms=240, nivel=-4, reverb=0.14, cola=0.25),
    "ELEM_HIELO": S("sfx-elem-ice.wav", "Opcional: elementos", "Carta de Hielo en casilla de Hielo (+1)", None,
                  "El hielo cruje y quedan dos notas frías", g_ice, ms=260, nivel=-4, reverb=0.18, cola=0.25),
    "ELEM_VIENTO": S("sfx-elem-wind.wav", "Opcional: elementos", "Carta de Viento en casilla de Viento (+1)", None,
                   "Ráfaga de aire que pasa", g_wind, ms=300, nivel=-4, reverb=0.1, cola=0.2),
    "ELEM_VENENO": S("sfx-elem-poison.wav", "Opcional: elementos", "Carta de Veneno en casilla de Veneno (+1)", None,
                     "Siseo y borboteo grave y espeso", g_poison, ms=300, nivel=-4, reverb=0.14, cola=0.25),
    "ELEM_BOSQUE": S("sfx-elem-forest.wav", "Opcional: elementos", "Carta de Bosque en casilla de Bosque (+1)", None,
                     "Dos golpes de madera y hojas", g_forest, ms=280, nivel=-4, reverb=0.14, cola=0.25),
    "ELEM_MISMATCH": S("sfx-elem-mismatch.wav", "Opcional: elementos", "Carta en casilla de otro elemento (−1)", None,
                       "Golpe apagado que cae de tono", g_mismatch, ms=180, nivel=-5),
    # ---- cadena de bonos (escalada por nivel; los usa js/sonido/sound.js salvo Game.settings.NEW_CHAIN_SOUNDS = false)
    "CHAIN_FINALE": S("sfx-chain-finale.wav", "Cadena de bonos (nuevos)", "Remate de una cadena de 4 o más bonos, o ¡COMBO! grande", "COMBO",
                      "Redoble que sube, impacto con gong grave y trémolo, metales con mordida y coro oscuro que se alza en la cola larga",
                      g_chain_finale, ms=2300, nivel=3, reverb=0.3, cola=1.0),
    "LIGHTNING": S("sfx-lightning.wav", "Cadena de bonos (nuevos)", "Rayos entre las cartas y el orbe de maná (desde el nivel 3 de cadena)", None,
                   "Crujido eléctrico: chasquidos de ruido filtrado que se espacian, zumbido que cae y retumbo leve",
                   g_lightning, ms=300, nivel=-2, reverb=0.12, cola=0.25),   # nivel -5 hasta el 24-nov-2026 (ahora suena con cada rayo)
    # ---- suma de maná y alertas
    "TALLY_1": S("sfx-tally-1.wav", "Suma de maná y alertas", "Suma de maná: paso 1 de 8 (cada sumando)", None,
                  "Ficha de piedra y cuenco con filo; nota Re4 de la escala ascendente", g_tally, ms=180, nivel=-4.0, brillo=1.0, reverb=0.06, cola=0.15, paso=0),
    "TALLY_2": S("sfx-tally-2.wav", "Suma de maná y alertas", "Suma de maná: paso 2 de 8 (cada sumando)", None,
                  "Ficha de piedra y cuenco con filo; nota Mi4 de la escala ascendente", g_tally, ms=180, nivel=-3.5, brillo=1.0, reverb=0.06, cola=0.15, paso=1),
    "TALLY_3": S("sfx-tally-3.wav", "Suma de maná y alertas", "Suma de maná: paso 3 de 8 (cada sumando)", None,
                  "Ficha de piedra y cuenco con filo; nota Sol4 de la escala ascendente", g_tally, ms=180, nivel=-3.0, brillo=1.0, reverb=0.06, cola=0.15, paso=2),
    "TALLY_4": S("sfx-tally-4.wav", "Suma de maná y alertas", "Suma de maná: paso 4 de 8 (cada sumando)", None,
                  "Ficha de piedra y cuenco con filo; nota La4 de la escala ascendente", g_tally, ms=180, nivel=-2.5, brillo=1.0, reverb=0.06, cola=0.15, paso=3),
    "TALLY_5": S("sfx-tally-5.wav", "Suma de maná y alertas", "Suma de maná: paso 5 de 8 (cada sumando)", None,
                  "Ficha de piedra y cuenco con filo; nota Do5 de la escala ascendente", g_tally, ms=180, nivel=-2.0, brillo=1.0, reverb=0.06, cola=0.15, paso=4),
    "TALLY_6": S("sfx-tally-6.wav", "Suma de maná y alertas", "Suma de maná: paso 6 de 8 (cada sumando)", None,
                  "Ficha de piedra y cuenco con filo; nota Re5 de la escala ascendente", g_tally, ms=180, nivel=-1.5, brillo=1.0, reverb=0.06, cola=0.15, paso=5),
    "TALLY_7": S("sfx-tally-7.wav", "Suma de maná y alertas", "Suma de maná: paso 7 de 8 (cada sumando)", None,
                  "Ficha de piedra y cuenco con filo; nota Mi5 de la escala ascendente", g_tally, ms=180, nivel=-1.0, brillo=1.0, reverb=0.06, cola=0.15, paso=6),
    "TALLY_8": S("sfx-tally-8.wav", "Suma de maná y alertas", "Suma de maná: paso 8 de 8 (cada sumando)", None,
                  "Ficha de piedra y cuenco con filo; nota Sol5 de la escala ascendente", g_tally, ms=180, nivel=-0.5, brillo=1.0, reverb=0.06, cola=0.15, paso=7),
    "TALLY_TOTAL": S("sfx-tally-total.wav", "Suma de maná y alertas", "El total de la suma golpea", None,
                     "Subida corta, tambor grave, metales en Re y La, filo, platillo y cling de cuenco agudo", g_tally_total, ms=620, nivel=2, reverb=0.2, cola=0.4),
    "MANA_FLY": S("sfx-mana-fly.wav", "Suma de maná y alertas", "El total vuela al orbe de maná", None,
                  "Soplo que sube con un tono cristalino que sube una quinta; termina abierto", g_mana_fly, ms=330, nivel=-5, reverb=0.1, cola=0.25),
    "HEARTBEAT": S("sfx-heartbeat.wav", "Suma de maná y alertas", "Vida crítica: latido (se repite)", None,
                   "Latido doble grave «lub-dub», muy suave", g_heartbeat, ms=420, nivel=-9, reverb=0.04, cola=0.12),
}
# Contador "+N MANÁ": tres ticks de madera grave en notas distintas (se alternan para no cansar)
for _i, (_g, _o) in enumerate([(0, 4), (3, 4), (2, 4)], 1):
    SONIDOS["COUNTER_TICK_%d" % _i] = S(
        "sfx-counter-tick-%d.wav" % _i, "Cadena de bonos (nuevos)", "Cada subida del contador «+N MANÁ» (variante %d de 3)" % _i, None,
        "Toque de madera grave y corto con cuerpo de cuenco; suave", (lambda p, N, rng, g=_g, o=_o: g_tick(p, N, rng, g, o)),
        ms=75, nivel=-11, reverb=0.06, cola=0.12)
# Capa de niveles altos: una variante por nivel de cadena (1..8), sin transponer; sustituye a MANA_GAIN acelerado
for _lv in range(1, 9):
    SONIDOS["CHAIN_SHIMMER_%d" % _lv] = S(
        "sfx-chain-shimmer-%d.wav" % _lv, "Cadena de bonos (nuevos)", "Capa de la cadena en el nivel %d (la pide desde el 4)" % _lv, "MANA_GAIN",
        "Brillo grave que sube despacio: coro oscuro, sub y cuencos que laten; nota %d de la escala" % _lv,
        (lambda p, N, rng, lv=_lv: g_shimmer(p, N, rng, lv)), ms=600 + 45 * _lv, nivel=-3 + 0.25 * _lv, reverb=0.26, cola=0.55,
        hoy_tono=min(_lv - 1, 9) + 7)

# Sonidos propios de los bonos de maná (uno por bono; la columna "hoy" es el sonido que sí suena ahora en ese papel). Los pide
# js/sonido/sound.js (Game.BONUS_SOUND) salvo Game.settings.NEW_BONUS_SOUNDS = false. ELEMENTAL (nivel 3) conserva su sonido; PLUS, SUPER y COMBO, los suyos.
_GB = "Bonos de maná (propios)"
SONIDOS.update({
    "BONUS_NEXO": S("sfx-bonus-nexo.wav", _GB, "¡NEXO! (casilla Nexo): pequeño", "MANA_GAIN",
                    "Dos golpes de piedra (Re2 y La2) que encajan y un cuenco grave que sostiene: anclaje", g_bonus_nexo, ms=480, nivel=-3, reverb=0.2, cola=0.35),
    "BONUS_TEMPLANZA": S("sfx-bonus-templanza.wav", _GB, "¡BONUS! (identificador TEMPLANZA: turno sin acciones de maná): pequeño", "MANA_GAIN",
                         "Inhalación suave y cuenco grave (La3 con su quinta) que se apaga despacio: sereno", g_bonus_templanza, ms=880, nivel=-4, reverb=0.24, cola=0.5),
    "BONUS_FURIA": S("sfx-bonus-furia.wav", _GB, "¡FURIA! (maná por el daño recibido): pequeño pero con peso", "MANA_GAIN",
                     "Golpe sordo de tambor y un gruñido grave que sube y se abre", g_bonus_furia, ms=640, nivel=0, reverb=0.16, cola=0.3),
    "BONUS_EXHUMAR": S("sfx-bonus-exhumar.wav", _GB, "¡EXHUMAR! (sacrificar del cementerio): pequeño", "GRAVEYARD",
                       "Tierra removida con piedrecitas, retumbo que sube desde el fondo y golpe hueco con dos ecos graves", g_bonus_exhumar, ms=740, nivel=-2, reverb=0.2, cola=0.4),
    "BONUS_OFRENDA": S("sfx-bonus-ofrenda.wav", _GB, "¡OFRENDA! (carta del mazo al Destierro): pequeño", "BANISH",
                       "Aliento que se desvanece con una nota fina y, al final, un sello: golpe blando, madera grave y cuenco", g_bonus_ofrenda, ms=740, nivel=-3, reverb=0.22, cola=0.4),
    "BONUS_PRISMA": S("sfx-bonus-prisma.wav", _GB, "¡PRISMA! (ELEMENTAL nivel 1: todos distintos)", "ELEMENTAL",
                      "Arpegio de tres notas oscuras de timbre distinto (cuenco, copa y campana) que se funden en un colchón", g_bonus_prisma, ms=640, nivel=-1, reverb=0.22, cola=0.4),
    "BONUS_AFINIDAD": S("sfx-bonus-afinidad.wav", _GB, "¡AFINIDAD! (ELEMENTAL nivel 2: ≥2 iguales)", "ELEMENTAL",
                        "Dos voces que parten de notas distintas y se encuentran en el mismo La3; laten en unísono y florecen con gong grave", g_bonus_afinidad, ms=820, nivel=0, reverb=0.24, cola=0.45),
    "BONUS_DOMINIO": S("sfx-bonus-dominio.wav", _GB, "¡DOMINIO! (captura con un lado A; desactivado por defecto)", "PLUS",
                       "Acorde de autoridad en dos golpes: metales graves en quintas abiertas, tambor y gong", g_bonus_dominio, ms=860, nivel=0, reverb=0.24, cola=0.5),
    "BONUS_ULTRA": S("sfx-bonus-ultra.wav", _GB, "¡ULTRA! (línea de borde a borde): grande", "COMBO",
                     "Barrido de Re2 a Re5 que cruza todo el espectro, gran golpe con gong y metales anchos y barrido de regreso en la cola", g_bonus_ultra, ms=1150, nivel=2, reverb=0.28, cola=0.6),
    "BONUS_HUMILLACION": S("sfx-bonus-humillacion.wav", _GB, "¡HUMILLACIÓN! (captura con un lado 1): grande", "COMBO",
                           "Cuatro «jas» graves y secos que bajan y se espacian, golpe seco y derrumbe", g_bonus_humillacion, ms=1000, nivel=1, reverb=0.22, cola=0.45),
    # Celebración de los bonos raros (24-nov-2026; aprobados e integrados en sounds/ y js/sonido/sound.js con el estilo «acero»)
    "RARE_REVEAL": S("sfx-rare-reveal.wav", "Bonos raros", "Bono RARO (DOMINIO, HUMILLACIÓN, PLUS ×2): antes de su sonido", "LIGHTNING",
                     "El aire se recoge con un coro oscuro, un vacío y el golpe: tambor profundo, gong, acorde de coro y metales y cuencos graves que laten",
                     g_rare_reveal, ms=1600, nivel=1, reverb=0.28, cola=0.6),
    "LEGENDARY_REVEAL": S("sfx-legendary-reveal.wav", "Bonos raros", "Bono LEGENDARIO (ELEMENTAL puro, ULTRA, PLUS ×3, COMBO grande): antes de su sonido", "CHAIN_FINALE",
                          "Dos latidos, subida larga con redoble, gran impacto con gong y trémolo, metales con mordida y coro que se abre en la cola",
                          g_legendary_reveal, ms=2800, nivel=3, reverb=0.32, cola=1.0),
})

# Estilo «acero» (24-nov-2026, APROBADO e integrado en sounds/ el mismo día): los sonidos de recompensa pasan a coro de hombres, trompas graves, tambores de guerra,
# yunque y tam-tam (ver arriba). `--estilo clasico` genera los de antes.
ESTILO = "filo3"   # 26-nov-2026: «filo» + segunda y tercera tandas aprobadas (encima de «acero»)
_ACERO = {"LINE": (a_line, 850), "PLUS": (a_plus, 780), "SUPER": (a_super, 950), "COMBO": (a_combo, 1500),
          "ELEMENTAL": (a_elemental, 950), "MANA_GAIN": (a_mana, 560), "TALLY_TOTAL": (a_tally_total, 950),
          "MANA_FLY": (a_mana_fly, 360), "CHAIN_FINALE": (a_chain_finale, 2500),
          "RARE_REVEAL": (a_rare_reveal, 1700), "LEGENDARY_REVEAL": (a_legendary_reveal, 2900)}
_ACERO.update({"TALLY_%d" % (_i + 1): (a_tally, 280) for _i in range(8)})
_ACERO.update({"COUNTER_TICK_%d" % _i: ((lambda p, N, rng, g=_g, o=_o: a_tick(p, N, rng, g, o)), 90)
               for _i, (_g, _o) in enumerate([(0, 4), (3, 4), (2, 4)], 1)})
_ACERO.update({"CHAIN_SHIMMER_%d" % _lv: ((lambda p, N, rng, lv=_lv: a_shimmer(p, N, rng, lv)), 600 + 50 * _lv) for _lv in range(1, 9)})


# Segunda tanda (24-nov-2026, aprobada e integrada): (función, ms, reverb, cola); la interfaz y los cortos con poca sala
_ACERO2 = {"INVALID": (b_invalid, 160, 0.06, 0.2), "PLACE": (b_place, 340, 0.12, 0.35), "CAPTURE": (b_capture, 460, 0.16, 0.45),
           "FULL": (b_full, 1000, 0.28, 0.8), "SACRIFICE": (b_sacrifice, 620, 0.2, 0.6), "BANISH": (b_banish, 480, 0.2, 0.6),
           "DAMAGE": (b_damage, 420, 0.14, 0.4), "GRAVEYARD": (b_graveyard, 300, 0.1, 0.3), "ABILITY": (b_ability, 620, 0.22, 0.6),
           "TURN_START": (b_turn, 500, 0.2, 0.5), "CRYSTAL": (b_crystal, 1600, 0.22, 0.6), "START": (b_start, 1000, 0.26, 0.8),
           "WIN": (b_win, 1900, 0.3, 1.0), "LOSE": (b_lose, 1800, 0.3, 1.0), "TIE": (b_tie, 1400, 0.28, 0.9),
           "ELEM_FUEGO": (b_fire, 320, 0.1, 0.3), "ELEM_AGUA": (b_water, 340, 0.1, 0.3), "ELEM_RAYO": (b_thunder, 360, 0.12, 0.35),
           "ELEM_HIELO": (b_ice, 300, 0.12, 0.35), "ELEM_BOSQUE": (b_forest, 320, 0.1, 0.3),
           "BONUS_NEXO": (b_bonus_nexo, 600, 0.22, 0.5), "BONUS_TEMPLANZA": (b_bonus_templanza, 900, 0.24, 0.6),
           "BONUS_FURIA": (b_bonus_furia, 700, 0.18, 0.5), "BONUS_EXHUMAR": (b_bonus_exhumar, 850, 0.22, 0.6),
           "BONUS_OFRENDA": (b_bonus_ofrenda, 800, 0.24, 0.6), "BONUS_PRISMA": (b_bonus_prisma, 750, 0.24, 0.6),
           "BONUS_AFINIDAD": (b_bonus_afinidad, 950, 0.26, 0.7), "BONUS_DOMINIO": (b_bonus_dominio, 1000, 0.28, 0.8),
           "BONUS_ULTRA": (b_bonus_ultra, 1200, 0.3, 0.9),
           "BONUS_HUMILLACION": (b_bonus_humillacion, 1000, 0.24, 0.7)}
# Tercera tanda (24-nov-2026, aprobada e integrada): el relámpago (js/grafica/fx.js lo toca con cada rayo dibujado)
_ACERO3 = {"LIGHTNING": (b_lightning, 650, 0.18, 0.6)}
_ACERO2.update(_ACERO3)


# Estilo «filo» (25-nov-2026, aprobado e integrado en sounds/ el mismo día): (función, ms, reverb, cola). Encima de «acero» (los demás sonidos siguen igual)
_FILO = {"LINE": (c_line, 650, 0.2, 0.6), "PLUS": (c_plus, 600, 0.2, 0.6), "SUPER": (c_super, 850, 0.2, 0.6),
         "COMBO": (c_combo, 1500, 0.25, 0.8), "ELEMENTAL": (c_elemental, 900, 0.22, 0.7), "MANA_GAIN": (c_mana, 450, 0.12, 0.4),
         "TALLY_TOTAL": (c_tally_total, 900, 0.22, 0.7), "MANA_FLY": (c_mana_fly, 350, 0.1, 0.3),
         "CHAIN_FINALE": (c_chain_finale, 2400, 0.25, 0.9), "LIGHTNING": (c_lightning, 1300, 0.2, 0.8),
         "BONUS_NEXO": (c_nexo, 950, 0.3, 0.8), "CAPTURE": (c_capture, 420, 0.14, 0.4), "PLACE": (c_place, 300, 0.1, 0.3),
         "DAMAGE": (c_damage, 450, 0.14, 0.4), "RARE_REVEAL": (c_rare_reveal, 1700, 0.25, 0.8),
         "LEGENDARY_REVEAL": (c_legendary_reveal, 2900, 0.28, 0.9)}
_FILO.update({"TALLY_%d" % (_i + 1): (c_tally, 250, 0.1, 0.3) for _i in range(8)})
_FILO.update({"COUNTER_TICK_%d" % _i: ((lambda p, N, rng, g=_g, o=_o: c_tick(p, N, rng, g, o)), 70, 0.04, 0.12)
              for _i, (_g, _o) in enumerate([(0, 4), (3, 4), (2, 4)], 1)})
_FILO.update({"CHAIN_SHIMMER_%d" % _lv: ((lambda p, N, rng, lv=_lv: c_shimmer(p, N, rng, lv)), 600 + 50 * _lv, 0.2, 0.5) for _lv in range(1, 9)})


# Segunda tanda «filo» (26-nov-2026, aprobada e integrada salvo HUMILLACIÓN): los que aún sonaban a campana, yunque, trompas o coro
_FILO2 = {"INVALID": (d_invalid, 160, 0.06, 0.2), "FULL": (d_full, 1000, 0.25, 0.8), "SACRIFICE": (d_sacrifice, 620, 0.2, 0.6),
          "BANISH": (d_banish, 480, 0.2, 0.6), "ABILITY": (d_ability, 600, 0.2, 0.6), "TURN_START": (d_turn, 450, 0.15, 0.4),
          "CRYSTAL": (d_crystal, 1400, 0.2, 0.6), "START": (d_start, 1000, 0.25, 0.8), "WIN": (d_win, 2000, 0.28, 1.0),
          "LOSE": (d_lose, 1800, 0.28, 1.0), "TIE": (d_tie, 1200, 0.25, 0.8), "ELEM_HIELO": (d_ice, 320, 0.12, 0.35),
          "ELEM_BOSQUE": (d_forest, 340, 0.1, 0.3), "BONUS_TEMPLANZA": (d_bonus_templanza, 800, 0.2, 0.5),
          "BONUS_FURIA": (d_bonus_furia, 700, 0.18, 0.5), "BONUS_EXHUMAR": (d_bonus_exhumar, 800, 0.2, 0.6),
          "BONUS_OFRENDA": (d_bonus_ofrenda, 750, 0.22, 0.6), "BONUS_PRISMA": (d_bonus_prisma, 700, 0.22, 0.6),
          "BONUS_AFINIDAD": (d_bonus_afinidad, 900, 0.24, 0.7), "BONUS_DOMINIO": (d_bonus_dominio, 950, 0.26, 0.8),
          "BONUS_ULTRA": (d_bonus_ultra, 1200, 0.28, 0.9)}
# (26-nov-2026) HUMILLACIÓN se queda con su sonido «acero» (el usuario lo prefirió); d_bonus_humillacion queda sin usar


# Tercera tanda «filo» (26-nov-2026, aprobada e integrada): (función, ms, reverb, cola, nivel o None)
_FILO3 = {"ELEM_FUEGO": (e_fuego, 560, 0.1, 0.3, None), "ELEM_AGUA": (e_agua, 420, 0.14, 0.4, None), "ELEM_TIERRA": (e_tierra, 700, 0.1, 0.3, None),
          "ELEM_RAYO": (e_rayo, 600, 0.12, 0.4, None), "ELEM_HIELO": (e_hielo, 450, 0.12, 0.35, None), "ELEM_VIENTO": (e_viento, 750, 0.1, 0.3, None),
          "ELEM_VENENO": (e_veneno, 550, 0.1, 0.3, None), "ELEM_BOSQUE": (e_bosque, 600, 0.12, 0.35, None),
          "LIGHTNING": (e_corriente, 750, 0.12, 0.4, 0), "RARE_REVEAL": (e_revelacion, 1800, 0.28, 1.0, None),
          "HEARTBEAT": (e_latido, 450, 0.04, 0.12, -3),
          # 26-nov-2026: el fuego grabado (CC0) sustituye al sintetizado e_fuego
          "ELEM_FUEGO": (f_fuego_cc0, 1000, 0.0, 0.1, None),
          # 16-dic-2026: el trueno grabado que aportó el usuario sustituye a e_corriente y e_rayo (sintetizados)
          "LIGHTNING": (f_rayo_grabado, 1400, 0.0, 0.1, 0), "ELEM_RAYO": (f_elem_rayo_grabado, 900, 0.0, 0.1, None)}


def aplicar_estilo(estilo):
    if estilo in ("filo", "filo2", "filo3"):
        aplicar_estilo("acero")
        for clave, (fn, ms, rev, cola) in list(_FILO.items()) + (list(_FILO2.items()) if estilo in ("filo2", "filo3") else []):
            SONIDOS[clave] = dict(SONIDOS[clave], funcion=fn, ms=ms, reverb=rev, cola=cola, timbre="[filo] " + SONIDOS[clave]["timbre"])
        SONIDOS["LIGHTNING"]["nivel"] = 2     # un trueno potente
        SONIDOS["BONUS_NEXO"]["nivel"] = 0    # el Nexo, especial: se oye más
        if estilo == "filo3":
            for clave, (fn, ms, rev, cola, nivel) in _FILO3.items():
                SONIDOS[clave] = dict(SONIDOS[clave], funcion=fn, ms=ms, reverb=rev, cola=cola, timbre="[filo3] " + SONIDOS[clave]["timbre"])
                if nivel is not None:
                    SONIDOS[clave]["nivel"] = nivel
        return
    if estilo != "acero":
        return
    for clave, (fn, ms) in _ACERO.items():
        SONIDOS[clave] = dict(SONIDOS[clave], funcion=fn, ms=ms, reverb=max(SONIDOS[clave]["reverb"], 0.26),
                              cola=max(SONIDOS[clave]["cola"], 0.8), timbre="[acero] " + SONIDOS[clave]["timbre"])
    for clave, (fn, ms, rev, cola) in _ACERO2.items():
        SONIDOS[clave] = dict(SONIDOS[clave], funcion=fn, ms=ms, reverb=rev, cola=cola, timbre="[acero] " + SONIDOS[clave]["timbre"])


# Archivo que suena hoy con cada clave original (para comparar en la página de escucha).
ORIGINALES = {"START": "sound-start.wav", "CARD": "sound-card.wav", "SELECT": "sound-select.wav",
              "INVALID": "sound-invalid.wav", "BACK": "sound-back.wav", "TURN": "sound-turn.wav",
              "SPECIAL": "sound-special.wav"}

# Secuencias de la página de escucha: (clave, milisegundos desde el inicio).
SECUENCIAS = [
    dict(nombre="Secuencia de jugada", nota="colocar → captura → línea → PLUS → maná → daño",
         pasos=[("PLACE", 0), ("CAPTURE", 600), ("LINE", 1200), ("PLUS", 1395), ("MANA_GAIN", 1950), ("DAMAGE", 2500)]),
    dict(nombre="La misma jugada con los tiempos del juego", nota="el daño llega antes que el maná, y entre ambos caen las cartas al cementerio",
         pasos=[("PLACE", 0), ("CAPTURE", 600), ("LINE", 1200), ("PLUS", 1395), ("DAMAGE", 1815), ("GRAVEYARD", 2185), ("MANA_GAIN", 2350)]),
    dict(nombre="Cadena de combos", nota="los mensajes salen cada 850 ms: Línea/Plus → Elemental → Super → Combo",
         pasos=[("LINE", 0), ("PLUS", 195), ("ELEMENTAL", 850), ("SUPER", 1700), ("COMBO", 2550)]),
    dict(nombre="Cadena de bonos con los sonidos nuevos", nota="SUPER → PLUS (nivel 2, ticks del contador) → ELEMENTAL (nivel 3: rayos; capa shimmer del 4 en adelante) → remate",
         pasos=[("SUPER", 0), ("COUNTER_TICK_1", 350), ("PLUS", 700), ("COUNTER_TICK_2", 1000), ("COUNTER_TICK_3", 1045), ("ELEMENTAL", 1400),
                ("LIGHTNING", 1420), ("COUNTER_TICK_1", 1700), ("COUNTER_TICK_2", 1745), ("COMBO", 2050), ("LIGHTNING", 2070),
                ("CHAIN_SHIMMER_4", 2090), ("CHAIN_FINALE", 3000)]),
    dict(nombre="Bonos propios: pequeños y medianos", nota="NEXO → TEMPLANZA → FURIA → EXHUMAR → OFRENDA (cada uno con su sonido; en el juego suben un semitono por nivel de cadena)",
         pasos=[("BONUS_NEXO", 0), ("BONUS_TEMPLANZA", 850), ("BONUS_FURIA", 1900), ("BONUS_EXHUMAR", 2850), ("BONUS_OFRENDA", 3800)]),
    dict(nombre="Bonos propios: de línea y captura", nota="PRISMA → AFINIDAD → ELEMENTAL (nivel 3, el de siempre) → DOMINIO → HUMILLACIÓN → ULTRA",
         pasos=[("BONUS_PRISMA", 0), ("BONUS_AFINIDAD", 850), ("ELEMENTAL", 1850), ("BONUS_DOMINIO", 2850),
                ("BONUS_HUMILLACION", 3850), ("BONUS_ULTRA", 4950)]),
    dict(nombre="Inicio de partida", nota="13 cartas repartidas → el cristal gira → empieza",
         pasos=[("CARD", 200 * i) for i in range(13)] + [("CRYSTAL", 2600), ("START", 4100)]),
    dict(nombre="Un turno", nota="cambio de turno → robo → mover el cursor → colocar en casilla afín",
         pasos=[("TURN_START", 0), ("DRAW", 180), ("SELECT", 900), ("SELECT", 1080), ("SELECT", 1260), ("PLACE", 1700), ("ELEM_AGUA", 1700)]),
    dict(nombre="Sacrificio", nota="la carta entra al portal → llega el maná",
         pasos=[("SACRIFICE", 0), ("MANA_GAIN", 620)]),
    dict(nombre="Suma de maná (estilo Balatro)", nota="cuatro pasos que suben → el total golpea → vuela al orbe → llega el maná",
         pasos=[("TALLY_1", 0), ("TALLY_2", 380), ("TALLY_3", 760), ("TALLY_4", 1140), ("TALLY_TOTAL", 1600),
                ("MANA_FLY", 2150), ("MANA_GAIN", 2480)]),
    dict(nombre="Vida crítica", nota="latido cada 700 ms, 4 veces, y luego cada 450 ms, 4 veces",
         pasos=[("HEARTBEAT", 700 * i) for i in range(4)] + [("HEARTBEAT", 2800 + 450 * i) for i in range(4)]),
]


# ----------------------------------------------------------------------------------------------- acabado
def _filtros_k():
    """Los dos filtros de la ponderación K (ITU-R BS.1770) a 44,1 kHz: realce de agudos y pasa altos de 38 Hz."""
    def coef(b, a):
        return np.array(b) / a[0], np.array(a) / a[0]
    A, w0 = 10 ** (4.0 / 40), 2 * np.pi * 1500.0 / SR
    al, c = np.sin(w0) / (2 * (1 / np.sqrt(2))), np.cos(w0)
    r = 2 * np.sqrt(A) * al
    realce = coef([A * ((A + 1) + (A - 1) * c + r), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - r)],
                  [(A + 1) - (A - 1) * c + r, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - r])
    w0 = 2 * np.pi * 38.0 / SR
    al, c = np.sin(w0) / (2 * 0.5), np.cos(w0)
    graves = coef([(1 + c) / 2, -(1 + c), (1 + c) / 2], [1 + al, -2 * c, 1 - al])
    return realce, graves


_K = _filtros_k()


def nivel_k(x):
    """Sonoridad: energía con ponderación K en la ventana de 60 ms más fuerte (dB)."""
    y = signal.lfilter(_K[1][0], _K[1][1], signal.lfilter(_K[0][0], _K[0][1], x))
    v = muestras(0.06)
    if len(y) <= v:
        return 10 * np.log10(np.sum(y ** 2) / v + 1e-20)
    c = np.cumsum(np.concatenate([[0.0], y ** 2]))
    return 10 * np.log10(np.max(c[v:] - c[:-v]) / v + 1e-20)


def generar(clave):
    """Devuelve (muestras en coma flotante, datos de medición) del sonido ya terminado."""
    p = dict(SONIDOS[clave])
    p["brillo"] = p["brillo"] * BRILLO_GENERAL
    rng = np.random.default_rng(zlib.crc32(clave.encode()))
    N = lambda grado, octava=5: nota(grado, octava, p["tono"])
    x = np.asarray(p["funcion"](p, N, rng), dtype=float)
    x = reverb(x, p["reverb"], p["cola"], zlib.crc32(clave.encode()) % 1000)
    # duración: se corta en `ms` con un fundido (más largo cuanto más largo el sonido)
    n = muestras(p["ms"] / 1000.0)
    x = x[:n]
    x = signal.sosfilt(signal.butter(2, 30, "highpass", fs=SR, output="sos"), x)   # sin componente continua
    entra = min(muestras(0.0015), len(x) // 4)
    sale = min(max(muestras(0.006), int(0.12 * len(x))), muestras(0.08))
    x[:entra] *= 0.5 - 0.5 * np.cos(np.pi * np.arange(entra) / entra)
    x[-sale:] *= 0.5 + 0.5 * np.cos(np.pi * np.arange(sale) / sale)
    # volumen: al nivel pedido, sin pasar del pico máximo
    objetivo = NIVEL_REF + NIVEL_GENERAL + p["nivel"]
    x *= 10 ** ((objetivo - nivel_k(x)) / 20.0)
    pico = 20 * np.log10(np.max(np.abs(x)) + 1e-20)
    limitado = pico > PICO_MAXIMO
    if limitado:
        x *= 10 ** ((PICO_MAXIMO - pico) / 20.0)
    medida = dict(ms=round(1000.0 * len(x) / SR), nivel=round(float(nivel_k(x)), 1),
                  pico=round(float(20 * np.log10(np.max(np.abs(x)) + 1e-20)), 1), limitado=bool(limitado))
    return x, medida


def a_wav(x, clave):
    """Bytes de un WAV mono de 16 bits (con un tramado mínimo para que las colas no suenen granuladas)."""
    rng = np.random.default_rng(zlib.crc32(clave.encode()) + 1)
    tramado = (rng.random(len(x)) - rng.random(len(x))) / 32768.0
    pcm = np.clip(np.round((x + tramado) * 32767.0), -32768, 32767).astype("<i2")
    pcm[0] = 0
    pcm[-1] = 0
    return pcm.tobytes()


def escribir_wav(ruta, datos):
    with wave.open(ruta, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(datos)


def manifiesto(medidas, base):
    """Datos que lee tools/sonido/escuchar_sonidos.html."""
    grupos = []
    for p in SONIDOS.values():
        if p["grupo"] not in grupos:
            grupos.append(p["grupo"])
    lista = []
    aqui = os.path.dirname(os.path.abspath(__file__))
    for clave, p in SONIDOS.items():
        m = medidas.get(clave, {})
        hoy = p["hoy"]
        # "hoy" es una clave original (archivo de _original_ff8) o, para los efectos de cadena, un sonido propio ya en uso
        propio = bool(hoy) and hoy not in ORIGINALES and hoy in SONIDOS
        hoy_archivo = (SONIDOS[hoy]["archivo"] if propio else ORIGINALES.get(hoy)) if hoy else None
        lista.append(dict(clave=clave, archivo=p["archivo"], grupo=p["grupo"], evento=p["evento"], hoy=hoy,
                          hoyArchivo=hoy_archivo, hoyPropio=propio, hoyTono=p["hoy_tono"], timbre=p["timbre"],
                          tieneAnterior=os.path.exists(os.path.join(aqui, "muestras_v2", p["archivo"])),
                          ms=m.get("ms", p["ms"]), nivel=p["nivel"]))
    anterior = "muestras_v2/" if os.path.isdir(os.path.join(aqui, "muestras_v2")) else None
    return dict(base=base, originales="../../sounds/_original_ff8/", musica="../../sounds/bgm.mp3", anterior=anterior, grupos=grupos, sonidos=lista,
                secuencias=[dict(nombre=s["nombre"], nota=s["nota"], pasos=[list(x) for x in s["pasos"]]) for s in SECUENCIAS])


# ----------------------------------------------------------------------------------------------- propuesta: bonos fase 2
# (15-dic-2026) SOLO MUESTRAS. No forma parte de SONIDOS ni de las listas que comprueban las pruebas; no se integra sin aprobación.
# Uso: python3 tools/sonido/sounds.py --propuesta-bonos   (escribe tools/sonido/propuesta_bonos/*.wav y lista.js)
# Mismo vocabulario que «filo»: tajo, impacto, estruendo, barrido, raspado, trueno, tension, latido_grave.

def _golpe_f(dur, rng, f, fuerza=1.0):
    """Impacto con subgrave a la altura f (para que los golpes suban o bajen de tono)."""
    return impacto(dur, rng, f * 1.5, f, fuerza)


def p_triada_a(p, N, rng):
    # tres golpes iguales que se sellan en uno: tres impactos idénticos y un cierre con corte y estruendo
    y = np.zeros(muestras(0.9))
    for t0 in (0.0, 0.13, 0.26):
        poner(y, _golpe_f(0.16, rng, 90, 0.8), t0, 0.75)
        poner(y, raspado(0.1, rng, 2200, 0.03), t0, 0.35)
    poner(y, estruendo(0.55, rng, 75, 28), 0.42, 1.0)
    poner(y, tajo(0.4, rng, 1.0), 0.40, 0.7)
    return y


def p_triada_b(p, N, rng):
    # tres cortes idénticos y un golpe único con filo que los une
    y = np.zeros(muestras(0.9))
    for t0 in (0.0, 0.12, 0.24):
        poner(y, tajo(0.22, rng, 1.0), t0, 0.6)
    poner(y, impacto(0.5, rng, 100, 34, 1.2), 0.40, 1.0)
    poner(y, raspado(0.35, rng, 1900, 0.07), 0.40, 0.7)
    return y


def p_escalera_a(p, N, rng):
    # pasos que suben: cuatro golpes cada vez más agudos y un corte al final
    y = np.zeros(muestras(1.0))
    for i, t0 in enumerate((0.0, 0.14, 0.28, 0.42)):
        f = 62 * 2 ** (i * 3 / 12.0)
        poner(y, _golpe_f(0.2, rng, f, 0.8 + 0.1 * i), t0, 0.7 + 0.1 * i)
        poner(y, raspado(0.08, rng, 1500 * 2 ** (i / 3.0), 0.03), t0, 0.35)
    poner(y, tajo(0.45, rng, 1.2), 0.56, 0.8)
    poner(y, estruendo(0.4, rng, 90, 36), 0.58, 0.6)
    return y


def p_escalera_b(p, N, rng):
    # un barrido de aire que sube por escalones sobre golpes sordos
    y = np.zeros(muestras(0.95))
    for i, t0 in enumerate((0.0, 0.13, 0.26, 0.39)):
        poner(y, barrido(0.16, rng, 400 * 1.35 ** i, 2200 * 1.35 ** i, 900 * 1.35 ** i, 3.0), t0, 0.55)
        poner(y, _golpe_f(0.14, rng, 70 * 1.19 ** i, 0.7), t0 + 0.04, 0.6)
    poner(y, impacto(0.45, rng, 130, 42, 1.1), 0.55, 1.0)
    poner(y, raspado(0.3, rng, 2600, 0.06), 0.55, 0.6)
    return y


def p_venganza_a(p, N, rng):
    # el filo devuelve el golpe: un corte, un instante de silencio y el contragolpe, más alto y con peso
    y = np.zeros(muestras(1.0))
    poner(y, tajo(0.3, rng, 0.85), 0.0, 0.55)
    poner(y, tajo(0.55, rng, 1.35), 0.32, 1.0)
    poner(y, impacto(0.5, rng, 110, 36, 1.2), 0.40, 1.0)
    poner(y, raspado(0.35, rng, 3000, 0.07), 0.40, 0.8)
    return y


def p_venganza_b(p, N, rng):
    # choque de aceros: dos raspados que se cruzan y un golpe seco que devuelve
    y = np.zeros(muestras(0.9))
    poner(y, barrido(0.25, rng, 600, 3800, 900, 3.0), 0.0, 0.8)
    poner(y, barrido(0.25, rng, 3800, 700, 300, 3.0), 0.05, 0.6)
    poner(y, raspado(0.4, rng, 2500, 0.09), 0.26, 1.1)
    poner(y, impacto(0.5, rng, 120, 38, 1.3), 0.27, 1.0)
    return y


def p_asedio_a(p, N, rng):
    # cerco de tambores que se cierra: el redoble se acelera y estalla en un golpe grave
    y = np.zeros(muestras(1.2))
    t, paso, i = 0.0, 0.17, 0
    while t < 0.62:
        poner(y, tambor(70 + 6 * (i % 2), 0.18, 0.07, 0.4, rng), t, 0.5 + 0.05 * i)
        t += paso
        paso = max(paso * 0.82, 0.05)
        i += 1
    poner(y, estruendo(0.65, rng, 68, 24), 0.66, 1.0)
    poner(y, impacto(0.4, rng, 100, 32, 1.2), 0.66, 0.8)
    return y


def p_asedio_b(p, N, rng):
    # tambores desde dos lados que convergen: alternan alto y bajo, y al juntarse cierran con un golpe
    y = np.zeros(muestras(1.15))
    for i, t0 in enumerate((0.0, 0.1, 0.21, 0.31, 0.40, 0.48, 0.55)):
        poner(y, tambor(95 if i % 2 == 0 else 60, 0.2, 0.08, 0.4, rng), t0, 0.45 + 0.08 * i)
    poner(y, estruendo(0.55, rng, 75, 26), 0.62, 1.0)
    poner(y, tajo(0.35, rng, 0.9), 0.6, 0.6)
    return y


def p_racha(p, N, rng, nivel):
    # pulso que crece: nivel+1 golpes que se aceleran; cada nivel sube un tono y suma fuerza (nivel 1..5)
    f = 58 * 2 ** ((nivel - 1) * 2 / 12.0)
    golpes = nivel + 1
    dur = 0.35 + 0.11 * nivel
    y = np.zeros(muestras(dur + 0.4))
    t, paso = 0.0, 0.14
    for i in range(golpes):
        poner(y, _golpe_f(0.2, rng, f * (1 + 0.04 * i), 0.7 + 0.08 * i), t, 0.55 + 0.1 * i)
        t += paso
        paso *= 0.88
    poner(y, estruendo(0.4 + 0.03 * nivel, rng, f * 1.2, f * 0.45), t, 0.8 + 0.06 * nivel)
    poner(y, raspado(0.25, rng, 1800 * 2 ** (nivel / 6.0), 0.05), t, 0.25 + 0.08 * nivel)
    return y


def p_resiliencia_a(p, N, rng):
    # un latido que se rehace en acero: dos latidos graves y un golpe de forja con raspado metálico
    y = np.zeros(muestras(1.1))
    poner(y, latido_grave(46, 0.32), 0.0, 1.0)
    poner(y, latido_grave(46, 0.32), 0.22, 1.2)
    poner(y, impacto(0.5, rng, 120, 40, 1.2), 0.5, 1.0)
    poner(y, raspado(0.5, rng, 2000, 0.12), 0.5, 0.9)
    poner(y, tajo(0.4, rng, 0.9), 0.5, 0.4)
    return y


def p_resiliencia_b(p, N, rng):
    # el latido se endurece: tres latidos cada vez más secos y el temple del acero que sube
    y = np.zeros(muestras(1.1))
    for i, t0 in enumerate((0.0, 0.25, 0.46)):
        poner(y, latido_grave(46 + 6 * i, 0.3), t0, 1.0 + 0.2 * i)
        poner(y, filtro(ruido(muestras(0.04), rng), "bp", (300, 1500)) * decae(0.04, 0.01, 0.0005), t0, 0.3 * i)
    poner(y, barrido(0.45, rng, 700, 4200, 1800, 3.0), 0.5, 0.7)
    poner(y, impacto(0.5, rng, 100, 34, 1.1), 0.6, 1.0)
    return y


def p_ultra_a(p, N, rng):
    # impacto mayor: la tensión sube, un corte largo y estruendo con trueno
    y = np.zeros(muestras(1.4))
    poner(y, tension(0.5, rng, 150, 4000), 0.0, 0.6)
    t0 = 0.5
    poner(y, estruendo(0.9, rng, 62, 22), t0, 1.0)
    poner(y, trueno(0.9, rng, 0.6), t0, 0.5)
    poner(y, tajo(0.5, rng, 1.2), t0 - 0.04, 0.8)
    poner(y, impacto(0.5, rng, 90, 30, 1.3), t0, 0.8)
    return y


def p_ultra_b(p, N, rng):
    # tres golpes cada vez mayores y el cierre con raspado
    y = np.zeros(muestras(1.4))
    for i, t0 in enumerate((0.0, 0.2, 0.42)):
        poner(y, impacto(0.35, rng, 120 - 20 * i, 44 - 6 * i, 1.0 + 0.15 * i), t0, 0.6 + 0.2 * i)
        poner(y, tajo(0.25, rng, 0.9 + 0.15 * i), t0, 0.4 + 0.1 * i)
    poner(y, estruendo(0.8, rng, 60, 22), 0.66, 1.0)
    poner(y, raspado(0.5, rng, 2200, 0.1), 0.66, 0.7)
    poner(y, trueno(0.8, rng, 0.5), 0.68, 0.45)
    return y


def p_mult_a(p, N, rng):
    # «×2» grave: dos golpes de subgrave, el segundo más profundo
    y = np.zeros(muestras(0.9))
    poner(y, impacto(0.35, rng, 90, 34, 1.1), 0.0, 0.8)
    poner(y, estruendo(0.6, rng, 64, 22), 0.22, 1.0)
    poner(y, impacto(0.3, rng, 70, 28, 1.3), 0.22, 0.8)
    return y


def p_mult_b(p, N, rng):
    # un golpe enorme que se duplica en eco grave
    y = np.zeros(muestras(1.0))
    poner(y, estruendo(0.7, rng, 75, 26), 0.0, 1.0)
    poner(y, impacto(0.4, rng, 100, 34, 1.2), 0.0, 0.8)
    poner(y, estruendo(0.6, rng, 60, 22), 0.25, 0.7)
    poner(y, raspado(0.3, rng, 1500, 0.05), 0.0, 0.4)
    return y


# clave: (archivo, bono, variante, descripción, función, ms, nivel dB, reverb, cola)
def _pb(c, bono, var, desc, fn, ms, nivel=0, rev=0.22, cola=0.6):
    return (c, dict(archivo="p-" + c.lower().replace("_", "-") + ".wav", bono=bono, variante=var, desc=desc, funcion=fn, ms=ms, nivel=nivel, reverb=rev, cola=cola))


PROPUESTA_BONOS = dict([
    _pb("TRIADA_A", "Tríada", "A", "Tres impactos iguales y un cierre con estruendo y corte: se sellan en uno.", p_triada_a, 900),
    _pb("TRIADA_B", "Tríada", "B", "Tres cortes de espada idénticos y un golpe único con filo que los une.", p_triada_b, 900),
    _pb("ESCALERA_A", "Escalera", "A", "Cuatro golpes que suben de tono, paso a paso, y un corte al final.", p_escalera_a, 1000),
    _pb("ESCALERA_B", "Escalera", "B", "Barridos de aire que suben por escalones sobre golpes sordos, y un impacto.", p_escalera_b, 950),
    _pb("VENGANZA_A", "Venganza", "A", "Un corte, un instante de silencio y el contragolpe, más agudo y con peso.", p_venganza_a, 1000),
    _pb("VENGANZA_B", "Venganza", "B", "Dos aceros que se cruzan y un golpe seco que devuelve.", p_venganza_b, 900),
    _pb("ASEDIO_A", "Asedio", "A", "Redoble de tambores que se acelera, como un cerco que se cierra, y golpe grave.", p_asedio_a, 1200),
    _pb("ASEDIO_B", "Asedio", "B", "Tambores alternos, alto y bajo, desde dos lados que convergen y cierran con un golpe.", p_asedio_b, 1150),
] + [_pb("RACHA_%d" % n, "Racha", "nivel %d" % n, "Pulso de %d golpes (nivel %d de 5): cada nivel sube un tono, suma un golpe y gana fuerza." % (n + 1, n),
         (lambda p, N, rng, n=n: p_racha(p, N, rng, n)), 600 + 120 * n - 120, nivel=-2 + 0.7 * n, rev=0.18, cola=0.5) for n in range(1, 6)] + [
    _pb("RESILIENCIA_A", "Resiliencia", "A", "Dos latidos graves y un golpe de forja con raspado de acero: el latido se rehace en metal.", p_resiliencia_a, 1100),
    _pb("RESILIENCIA_B", "Resiliencia", "B", "Tres latidos cada vez más secos y un barrido de temple que sube hasta el golpe.", p_resiliencia_b, 1100),
    _pb("ULTRA_A", "Ultra", "A", "Tensión que sube, corte largo, estruendo y trueno: el impacto mayor.", p_ultra_a, 1400, nivel=2, rev=0.28, cola=0.9),
    _pb("ULTRA_B", "Ultra", "B", "Tres golpes cada vez mayores y un cierre con estruendo, raspado y trueno.", p_ultra_b, 1400, nivel=2, rev=0.28, cola=0.9),
    _pb("MULT_A", "Multiplicador ×2", "A", "Dos golpes de subgrave, el segundo más profundo: «por dos».", p_mult_a, 900, nivel=1, rev=0.2, cola=0.6),
    _pb("MULT_B", "Multiplicador ×2", "B", "Un golpe enorme que se duplica en un eco grave.", p_mult_b, 1000, nivel=1, rev=0.2, cola=0.6),
])


# ----------------------------------------------------------------------------------------------- victorias alternativas
# Marcadores de la Tríada: APROBADOS el 16-dic-2026 e integrados (--integrar-victorias). Victorias, 2.ª propuesta: aprobadas e integradas (17-dic-2026)
# NEXOS_F, NEXOS_C, TRIADA_E y TRIADA_F (se alternan); rechazadas NEXOS_D, NEXOS_E, TRIADA_C y TRIADA_D. El usuario
# rechazó la primera (golpes o cortes en serie con remate de trueno, coro, trompas o yunque), así que estas no usan nada de eso.
# Uso: python3 tools/sonido/sounds.py --propuesta-victorias   (escribe tools/sonido/propuesta_victorias/*.wav y lista.js)

def _vwoom(dur, rng, f0, f1, q=9.0):
    """Portal que se abre (la familia del sonido del bono NEXO): soplo resonante que sube de f0 a f1 y vuelve."""
    n = muestras(dur)
    u = np.linspace(0, 1, n, endpoint=False)
    fc = f0 * (f1 / f0) ** np.sin(np.pi * np.clip(u / 0.85, 0, 1)) ** 1.5
    return (svf(ruido(n, rng), fc, q) + 0.6 * svf(ruido(n, rng), fc * 1.5, q)) * joroba(dur, 0.4, 1.3)


def _losa(dur, rng, f=70.0):
    """Losa de piedra que cae en su hueco: golpe sordo, sin metal, y gravilla."""
    y = impacto(dur, rng, f * 1.6, f * 0.6, 1.0) + 0.5 * filtro(ruido(muestras(dur), rng), "bp", (200, 900)) * decae(dur, 0.04, 0.001)
    for _ in range(6):
        poner(y, filtro(ruido(muestras(0.02), rng), "bp", (500, 2600)) * decae(0.02, 0.004, 0.0004), rng.uniform(0.03, dur * 0.5), rng.uniform(0.1, 0.25))
    return y


def _arrastre(dur, rng):
    """Piedra que se arrastra sobre piedra: ruido grave a tirones."""
    n = muestras(dur)
    tirones = np.clip(0.5 + 3.0 * filtro(ruido(n, rng), "lp", 22), 0.1, 1.4)
    return (filtro(ruido(n, rng), "bp", (90, 700)) + 0.25 * filtro(ruido(n, rng), "bp", (900, 2600))) * tirones * joroba(dur, 0.7, 0.8)


def _arco(dur, rng, f=100.0):
    """Arco eléctrico que zumba y crepita (la familia de LIGHTNING)."""
    n = muestras(dur)
    t = np.arange(n) / SR
    chispas = (rng.random(n) < 0.012).astype(float) * rng.uniform(0.4, 1.0, n)
    chis = np.convolve(chispas, np.exp(-np.arange(muestras(0.003)) / (0.0007 * SR)))[:n]
    y = 0.7 * filtro(sierra(f * (1 + 0.01 * np.sin(2 * np.pi * 7 * t)), dur, 40), "bp", (200, 4000)) + 1.1 * filtro(ruido(n, rng), "bp", (2000, 8000)) * chis
    return y * joroba(dur, 0.12, 0.8)


def p_vnexos_c(p, N, rng):
    # cuatro portales: cada esquina abre el suyo, más agudo y encima del anterior; al cuarto se funden en uno enorme
    y = np.zeros(muestras(2.6))
    for i in range(4):
        poner(y, _vwoom(0.75, rng, 110 * 1.22 ** i, 620 * 1.22 ** i), 0.24 * i, 0.55 + 0.13 * i)
        poner(y, seno(glis(62, 36, 0.25)) * decae(0.25, 0.09, 0.004), 0.24 * i + 0.06, 0.7)
    poner(y, _vwoom(1.4, rng, 80, 1100, 7.0), 1.05, 1.5)
    poner(y, seno(glis(58, 29, 1.4)) * decae(1.4, 0.5, 0.06), 1.2, 1.1)
    return y


def p_vnexos_d(p, N, rng):
    # la fortaleza se cierra: la piedra se arrastra, cuatro losas encajan cada vez más cerca y la puerta cae
    y = np.zeros(muestras(2.6))
    poner(y, _arrastre(1.25, rng), 0.0, 0.9)
    for i, t0 in enumerate((0.3, 0.62, 0.9, 1.13)):
        poner(y, _losa(0.4, rng, 74 - 5 * i), t0, 0.5 + 0.1 * i)
    t0 = 1.42
    poner(y, _losa(0.9, rng, 46), t0, 1.3)
    poner(y, filtro(ruido(muestras(1.1), rng), "lp", 150) * decae(1.1, 0.4, 0.01), t0, 1.6)
    return y


def p_vnexos_e(p, N, rng):
    # vacío: todo el aire de la sala se recoge hacia el centro, un instante de silencio y un solo golpe hondo con su onda
    y = np.zeros(muestras(2.6))
    d = 0.95
    n = muestras(d)
    u = np.linspace(0, 1, n, endpoint=False)
    aire = svf(ruido(n, rng), 250 + 2600 * u ** 2, 4.0) * u ** 2.4 + 0.8 * svf(ruido(n, rng), 120 * 5 ** u, 12.0) * u ** 1.6
    aire[-muestras(0.01):] *= np.linspace(1, 0, muestras(0.01))
    poner(y, aire, 0.0, 0.9)
    t0 = 1.12
    poner(y, impacto(0.6, rng, 85, 28, 1.3), t0, 1.2)
    poner(y, seno(glis(50, 27, 1.4)) * decae(1.4, 0.5, 0.004), t0, 1.2)
    poner(y, svf(ruido(muestras(1.3), rng), glis(1800, 200, 1.3), 1.6) * decae(1.3, 0.32, 0.02), t0, 0.7)
    return y


def p_vnexos_f(p, N, rng):
    # cuerdas graves: un acorde oscuro (Re) que gana una voz por esquina y se abre del todo sobre un pulso hondo
    y = np.zeros(muestras(2.8))
    for i, f in enumerate((nota(0, 1), nota(3, 1), nota(0, 2), nota(3, 2))):
        t0 = 0.3 * i
        poner(y, colchon([f], 2.6 - t0, 0.6, 1.0, (160, 1300)), t0, 1.0)
        poner(y, latido_grave(52, 0.3), t0, 0.7 + 0.1 * i)
    poner(y, colchon([nota(0, 2), nota(3, 2), nota(0, 3)], 1.5, 0.12, 1.0, (500, 2000)), 1.2, 1.6)
    poner(y, seno(glis(73.4, 36.7, 1.4)) * decae(1.4, 0.5, 0.01), 1.2, 0.8)
    return y


def p_vtriada_c(p, N, rng):
    # tres trazos: tres pasadas largas de espada en el aire (grave, media, aguda) que se cruzan; el aire vibra y se apaga, sin golpes
    y = np.zeros(muestras(2.3))
    for i, (a, b, c) in enumerate(((200, 1300, 400), (350, 2300, 700), (550, 3800, 900))):
        poner(y, barrido(0.62, rng, a, b, c, 4.0), 0.3 * i, 0.8)
    m = muestras(1.3)
    poner(y, svf(ruido(m, rng), 420 + 60 * np.sin(2 * np.pi * 5 * np.arange(m) / SR), 14.0) * decae(1.3, 0.4, 0.05), 0.95, 0.9)
    poner(y, seno(glis(64, 34, 1.2)) * decae(1.2, 0.4, 0.04), 0.95, 1.0)
    return y


def p_vtriada_d(p, N, rng):
    # hechizo: tres susurros que se recogen al revés, cada uno más alto, y la magia que se abre en una cola larga de aire
    y = np.zeros(muestras(2.5))
    for i in range(3):
        d = 0.38
        n = muestras(d)
        u = np.linspace(0, 1, n, endpoint=False)
        s = svf(ruido(n, rng), 260 * 1.35 ** i * 5 ** u, 13.0) * u ** 1.6 + 0.5 * svf(ruido(n, rng), 700 + 2200 * u ** 2, 6.0) * u ** 2.2
        s[-muestras(0.015):] *= np.linspace(1, 0, muestras(0.015))
        poner(y, s, 0.36 * i, 0.7 + 0.15 * i)
        poner(y, latido_grave(50 + 5 * i, 0.25), 0.36 * i + d, 0.6)
    t0 = 1.1
    m = muestras(1.4)
    poner(y, seno(glis(60, 30, 1.4)) * decae(1.4, 0.45, 0.01), t0, 1.1)
    poner(y, svf(ruido(m, rng), glis(900, 300, 1.4), 11.0) * decae(1.4, 0.5, 0.02), t0, 0.9)
    poner(y, svf(ruido(m, rng), glis(4200, 1400, 1.4), 5.0) * decae(1.4, 0.4, 0.03), t0, 0.35)
    return y


def p_vtriada_e(p, N, rng):
    # circuito: tres arcos eléctricos se encienden y quedan zumbando juntos; el trueno grabado cierra el circuito
    y = np.zeros(muestras(2.2))
    for i, f in enumerate((73.4, 110.0, 146.8)):
        t0 = 0.28 * i
        poner(y, filtro(ruido(muestras(0.015), rng), "hp", 1200) * decae(0.015, 0.003, 0.0002), t0, 1.0)
        poner(y, _arco(1.15 - t0, rng, f), t0, 0.5 + 0.1 * i)
    t0 = 1.12
    poner(y, _trueno_grabado(1.05), t0, 1.6)
    return y


def p_vtriada_f(p, N, rng):
    # cuerdas graves: tres golpes de arco (Re, La, Re) cada vez más abiertos que se quedan sonando en un solo acorde
    y = np.zeros(muestras(2.4))
    for i, f in enumerate((nota(0, 2), nota(3, 2), nota(0, 3))):
        t0 = 0.3 * i
        poner(y, colchon([f / 2, f], 2.2 - t0, 0.06, 1.0, (900 + 300 * i, 350)), t0, 1.0 + 0.15 * i)
        poner(y, impacto(0.25, rng, 90 + 8 * i, 42, 0.6), t0, 0.45)
    poner(y, seno(glis(73.4, 36.7, 1.3)) * decae(1.3, 0.45, 0.01), 0.6, 0.9)
    return y


def p_tenc_b(p, N, rng):
    # forja: golpe de yunque corto sobre un latido grave
    y = np.zeros(muestras(0.6))
    poner(y, latido_grave(54, 0.25), 0.0, 0.9)
    poner(y, yunque(560, 0.4, rng, 0.25), 0.02, 0.35)
    poner(y, raspado(0.2, rng, 2200, 0.05), 0.02, 0.3)
    return y


def p_tapaga_a(p, N, rng):
    # se apaga: el barrido baja y el golpe se hunde, sin brillo
    y = np.zeros(muestras(0.6))
    poner(y, barrido(0.35, rng, 2600, 400, 900, 2.5), 0.0, 0.4)
    poner(y, impacto(0.3, rng, 80, 30, 0.7), 0.06, 0.7)
    return y


PROPUESTA_VICTORIAS = dict([
    _pb("VICTORIA_NEXOS_C", "Victoria por Nexos", "C", "Cuatro portales que se abren uno sobre otro y se funden en uno enorme.", p_vnexos_c, 2600, nivel=1, rev=0.28, cola=1.0),
    _pb("VICTORIA_NEXOS_D", "Victoria por Nexos", "D", "La piedra se arrastra, cuatro losas encajan y la gran puerta se cierra.", p_vnexos_d, 2600, nivel=1, rev=0.3, cola=1.0),
    _pb("VICTORIA_NEXOS_E", "Victoria por Nexos", "E", "Todo el aire se recoge, un instante de silencio y un solo golpe hondo.", p_vnexos_e, 2600, nivel=1, rev=0.25, cola=1.0),
    _pb("VICTORIA_NEXOS_F", "Victoria por Nexos", "F", "Cuerdas graves: el acorde gana una voz por esquina y se abre.", p_vnexos_f, 2800, nivel=1, rev=0.28, cola=1.0),
    _pb("VICTORIA_TRIADA_C", "Victoria por Tríada", "C", "Tres pasadas largas de espada que se cruzan y dejan el aire vibrando, sin golpes.", p_vtriada_c, 2300, nivel=1, rev=0.28, cola=1.0),
    _pb("VICTORIA_TRIADA_D", "Victoria por Tríada", "D", "Hechizo: tres susurros cada vez más altos y la magia que se abre.", p_vtriada_d, 2500, nivel=1, rev=0.3, cola=1.0),
    _pb("VICTORIA_TRIADA_E", "Victoria por Tríada", "E", "Tres arcos eléctricos que quedan zumbando y tu trueno grabado como descarga final.", p_vtriada_e, 2200, nivel=1, rev=0.22, cola=0.8),
    _pb("VICTORIA_TRIADA_F", "Victoria por Tríada", "F", "Cuerdas graves: tres golpes de arco que se quedan sonando en un acorde.", p_vtriada_f, 2400, nivel=1, rev=0.28, cola=1.0),
])
# muestra aprobada -> archivo del juego
VICTORIAS_APROBADAS = dict([
    _pb("TRIADA_ENCIENDE_B", "Marcador de Tríada: se enciende", "B", "Latido grave y golpe corto de yunque.", p_tenc_b, 600, nivel=-2, rev=0.15, cola=0.4),
    _pb("TRIADA_APAGA_A", "Marcador de Tríada: se apaga", "A", "Un barrido que baja y un golpe que se hunde.", p_tapaga_a, 600, nivel=-3, rev=0.15, cola=0.4),
])
ARCHIVOS_VICTORIAS = {"TRIADA_ENCIENDE_B": "sfx-triada-enciende.wav", "TRIADA_APAGA_A": "sfx-triada-apaga.wav",
    "VICTORIA_NEXOS_F": "sfx-victoria-nexos-1.wav", "VICTORIA_NEXOS_C": "sfx-victoria-nexos-2.wav",   # aprobados el 17-dic-2026; se alternan
    "VICTORIA_TRIADA_E": "sfx-victoria-triada-1.wav", "VICTORIA_TRIADA_F": "sfx-victoria-triada-2.wav"}


def generar_propuesta(clave):
    """Igual que generar() (mismo acabado, mismo nivel K, mismo pico), pero con los sonidos de PROPUESTA_BONOS."""
    d = PROPUESTA_BONOS.get(clave) or PROPUESTA_VICTORIAS.get(clave) or VICTORIAS_APROBADAS[clave]
    SONIDOS["_P_" + clave] = dict(S(d["archivo"], "propuesta", "", None, "", d["funcion"], d["ms"], d["nivel"], reverb=d["reverb"], cola=d["cola"]))
    try:
        rng_clave = "_P_" + clave
        return generar(rng_clave)
    finally:
        del SONIDOS["_P_" + clave]


# Sonidos de bonos aprobados por el usuario (15-dic-2026): muestra -> archivo del juego (variantes 1 y 2; RACHA, un archivo por nivel)
BONOS_APROBADOS = dict([("%s_%s" % (b, v), "sfx-bonus-%s-%d.wav" % (n, i)) for b, n in (("TRIADA", "triada"), ("ESCALERA", "escalera"), ("VENGANZA", "venganza"),
    ("ASEDIO", "asedio"), ("RESILIENCIA", "resiliencia"), ("ULTRA", "ultra"), ("MULT", "multiplica")) for i, v in ((1, "A"), (2, "B"))] +
    [("RACHA_%d" % n, "sfx-bonus-racha-%d.wav" % n) for n in range(1, 6)])


def integrar_bonos(aprobados=None):
    """Escribe los sonidos aprobados en sounds/ y su copia en tools/sonido/muestras/ (la misma síntesis que las muestras que oyó el usuario)."""
    aqui = os.path.dirname(os.path.abspath(__file__))
    for clave, archivo in (aprobados or BONOS_APROBADOS).items():
        x, m = generar_propuesta(clave)
        for d in (os.path.join(aqui, "..", "..", "sounds"), os.path.join(aqui, "muestras")):
            escribir_wav(os.path.join(d, archivo), a_wav(x, clave))
        print("%-14s %-30s %5d ms" % (clave, archivo, m["ms"]))


def escribir_propuesta_bonos(carpeta="propuesta_bonos", conjunto=None, cabecera="--propuesta-bonos", variable="PROPUESTA_BONOS"):
    aqui = os.path.dirname(os.path.abspath(__file__))
    out = os.path.join(aqui, carpeta)
    os.makedirs(out, exist_ok=True)
    lista = []
    for clave, d in (conjunto or PROPUESTA_BONOS).items():
        x, m = generar_propuesta(clave)
        escribir_wav(os.path.join(out, d["archivo"]), a_wav(x, clave))
        lista.append(dict(clave=clave, archivo=d["archivo"], bono=d["bono"], variante=d["variante"], desc=d["desc"], ms=m["ms"], nivel=m["nivel"], pico=m["pico"]))
        print("%-14s %-24s %5d ms  nivel %6.1f dB  pico %6.1f dBFS%s" % (clave, d["archivo"], m["ms"], m["nivel"], m["pico"], "  (limitado)" if m["limitado"] else ""))
    with open(os.path.join(out, "lista.js"), "w", encoding="utf-8") as f:
        f.write("// Generado por sounds.py " + cabecera + ": no editar a mano.\nwindow." + variable + " = " + json.dumps(lista, ensure_ascii=False, indent=1) + ";\n")


def main():
    aqui = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser(description="Genera los efectos de sonido de TRIKA.")
    ap.add_argument("claves", nargs="*", help="sonidos a generar (por defecto, todos)")
    ap.add_argument("--out", default=os.path.join(aqui, "muestras"), help="carpeta de salida (por defecto tools/sonido/muestras)")
    ap.add_argument("--lista", action="store_true", help="solo muestra la tabla")
    ap.add_argument("--integrar-bonos", action="store_true", help="escribe los sonidos de bonos aprobados en sounds/ y tools/sonido/muestras/")
    ap.add_argument("--propuesta-bonos", action="store_true", help="genera SOLO las muestras de propuesta de bonos (fase 2) en tools/sonido/propuesta_bonos/")
    ap.add_argument("--integrar-victorias", action="store_true", help="escribe los sonidos aprobados de las victorias alternativas en sounds/ y tools/sonido/muestras/")
    ap.add_argument("--propuesta-victorias", action="store_true", help="genera SOLO las muestras de las victorias alternativas en tools/sonido/propuesta_victorias/")
    ap.add_argument("--autonoma", metavar="HTML", help="escribe la página de escucha en un solo archivo")
    ap.add_argument("--estilo", default=ESTILO, choices=["acero", "filo", "filo2", "filo3", "clasico"], help="acero (24-nov-2026), filo (25-nov-2026), filo2 (26-nov-2026, sin campanas), filo3 (26-nov-2026, propuesta: elementos, corriente, revelación mística, latido) o clasico")
    a = ap.parse_args()
    aplicar_estilo(a.estilo)
    if a.integrar_bonos:
        integrar_bonos()
        return
    if a.integrar_victorias:
        integrar_bonos(ARCHIVOS_VICTORIAS)
        return
    if a.propuesta_bonos:
        escribir_propuesta_bonos()
        return
    if a.propuesta_victorias:
        escribir_propuesta_bonos("propuesta_victorias", PROPUESTA_VICTORIAS, "--propuesta-victorias", "PROPUESTA_VICTORIAS")
        return

    claves = [c.upper() for c in a.claves] or list(SONIDOS)
    desconocidas = [c for c in claves if c not in SONIDOS]
    if desconocidas:
        sys.exit("Clave desconocida: " + ", ".join(desconocidas) + ". Claves: " + ", ".join(SONIDOS))
    if a.lista:
        for clave, p in SONIDOS.items():
            print("%-14s %-22s %5d ms  nivel %+3d  %s" % (clave, p["archivo"], p["ms"], p["nivel"], p["evento"]))
        return

    os.makedirs(a.out, exist_ok=True)
    medidas, datos = {}, {}
    for clave in claves:
        x, m = generar(clave)
        datos[clave] = a_wav(x, clave)
        medidas[clave] = m
        escribir_wav(os.path.join(a.out, SONIDOS[clave]["archivo"]), datos[clave])
        print("%-14s %-22s %5d ms  nivel %6.1f dB  pico %6.1f dBFS%s" % (
            clave, SONIDOS[clave]["archivo"], m["ms"], m["nivel"], m["pico"], "  (limitado)" if m["limitado"] else ""))

    # la lista para la página de escucha (siempre con todos los sonidos)
    base = os.path.relpath(a.out, aqui).replace(os.sep, "/") + "/"
    datos_pagina = manifiesto(medidas, base)
    with open(os.path.join(aqui, "sonidos_lista.js"), "w", encoding="utf-8") as f:
        f.write("// Generado por tools/sonido/sounds.py: no editar a mano.\nwindow.TRIKA_SONIDOS = " +
                json.dumps(datos_pagina, ensure_ascii=False, indent=1) + ";\n")

    if a.autonoma:
        # un solo archivo: los WAV (nuevos y originales) y la música van incrustados
        def incrustar(ruta, tipo):
            if not os.path.exists(ruta):
                return None
            with open(ruta, "rb") as f:
                return "data:" + tipo + ";base64," + base64.b64encode(f.read()).decode("ascii")
        juego = os.path.dirname(os.path.dirname(aqui))
        datos_pagina["incrustado"] = {}
        for s in datos_pagina["sonidos"]:
            datos_pagina["incrustado"][s["archivo"]] = incrustar(os.path.join(a.out, s["archivo"]), "audio/wav")
            if s["hoyArchivo"] and not s["hoyPropio"]:
                datos_pagina["incrustado"][s["hoyArchivo"]] = incrustar(os.path.join(juego, "sounds", "_original_ff8", s["hoyArchivo"]), "audio/wav")
            if datos_pagina["anterior"]:
                datos_pagina["incrustado"]["ant/" + s["archivo"]] = incrustar(os.path.join(aqui, "muestras_v2", s["archivo"]), "audio/wav")
        datos_pagina["incrustado"]["bgm"] = incrustar(os.path.join(juego, "sounds", "bgm.mp3"), "audio/mpeg")
        with open(os.path.join(aqui, "escuchar_sonidos.html"), encoding="utf-8") as f:
            pagina = f.read()
        marca = '<script src="sonidos_lista.js"></script>'
        if marca not in pagina:
            sys.exit("No encuentro " + marca + " en escuchar_sonidos.html")
        pagina = pagina.replace(marca, "<script>window.TRIKA_SONIDOS = " + json.dumps(datos_pagina, ensure_ascii=False) + ";</script>")
        with open(a.autonoma, "w", encoding="utf-8") as f:
            f.write(pagina)
        print("Página en un solo archivo:", a.autonoma)


if __name__ == "__main__":
    main()
