# PROPUESTA de sonidos de pergamino (14-dic-2026), pendiente de aprobación: cartas como hojas de pergamino y acciones que hoy no suenan.
# No toca sounds/ ni muestras/ (esas son las vigentes). Uso: python tools/sonido/pergamino.py  ->  tools/sonido/propuesta/*.wav y lista.js
# Para escuchar: tools/sonido/escuchar_propuesta.html
import json, os, zlib
import numpy as np
import sounds as S
from sounds import muestras, ruido, filtro, svf, glis, joroba, decae, poner, impacto, barrido, papel, reverb


def hoja(dur, rng, f0=1400, f1=4200, crujidos=14, pico=0.4, cuerpo=0.5):
    """Una hoja de pergamino que se mueve: aire con grano irregular, el cuerpo grave de la piel y crujidos sueltos."""
    n = muestras(dur)
    grano = np.abs(filtro(ruido(n, rng), "lp", 45))
    grano = 0.25 + 0.75 * grano / (grano.max() + 1e-9)
    env = joroba(dur, pico, 1.6)
    y = svf(ruido(n, rng), glis(f0, f1, dur), 0.9) * grano * env
    y += cuerpo * filtro(ruido(n, rng), "bp", (350, 1100)) * grano * env
    for _ in range(crujidos):
        t = rng.beta(2, 2.4) * dur * 0.85
        d = rng.uniform(0.002, 0.009)
        fc = rng.uniform(1300, 5200)
        poner(y, filtro(ruido(muestras(d), rng), "bp", (fc * 0.7, fc * 1.4)) * decae(d, d * 0.35, 0.0003), t, rng.uniform(0.4, 1.4))
    return y


def coloca(dur, rng, f, peso, crujidos):
    """La hoja se posa sobre la piedra: roce, golpe blando y el borde que termina de asentarse."""
    y = np.zeros(muestras(dur))
    poner(y, hoja(0.14, rng, f, f * 0.55, crujidos, 0.6), 0.0, 0.9)
    poner(y, impacto(0.16, rng, 105, 58, 0.45), 0.10, 0.5 * peso)
    poner(y, filtro(ruido(muestras(0.06), rng), "bp", (300, 1500)) * decae(0.06, 0.016, 0.0008), 0.10, 1.1)
    poner(y, hoja(0.12, rng, f * 0.9, f * 0.6, 5, 0.2, 0.3), 0.15, 0.35)
    return y


def elige(dur, rng, f, sube=1.5):
    """Se toma una hoja de la mano: un roce corto que sube."""
    y = np.zeros(muestras(dur))
    poner(y, hoja(dur * 0.9, rng, f, f * sube, 6, 0.35, 0.35), 0.0, 1.0)
    return y


def abre(rng, sube):
    """Se abre (o se cierra) un pergamino enrollado."""
    y = np.zeros(muestras(0.42))
    a, b = (900, 3800) if sube else (3600, 800)
    poner(y, hoja(0.36, rng, a, b, 22, 0.55), 0.0, 1.0)
    poner(y, impacto(0.1, rng, 140, 80, 0.4), 0.29 if sube else 0.31, 0.35)
    return y


def sello(rng, fuerza=1.0):
    """Sello de lacre: golpe sordo de madera y el papel que cede."""
    y = np.zeros(muestras(0.34))
    poner(y, impacto(0.2, rng, 130, 62, 0.7), 0.0, fuerza)
    poner(y, filtro(ruido(muestras(0.05), rng), "bp", (250, 1400)) * decae(0.05, 0.012, 0.0005), 0.0, 0.8)
    poner(y, hoja(0.2, rng, 1800, 1100, 8, 0.2), 0.05, 0.4)
    return y


def pluma(rng, trazos=2):
    """Una pluma que escribe: trazos cortos y ásperos."""
    y = np.zeros(muestras(0.12 * trazos + 0.12))
    for i in range(trazos):
        poner(y, svf(ruido(muestras(0.1), rng), glis(2600, 3900 if i % 2 else 2100, 0.1), 2.2) * joroba(0.1, 0.4, 1.2)
              * (0.6 + 0.4 * np.sign(np.sin(2 * np.pi * 70 * np.arange(muestras(0.1)) / S.SR))), 0.12 * i, 0.8)
    return y


def aviso(rng):
    """Aviso serio: dos golpes graves de tambor, sin campana."""
    y = np.zeros(muestras(0.5))
    poner(y, impacto(0.25, rng, 95, 52, 0.8), 0.0, 0.8)
    poner(y, impacto(0.28, rng, 82, 44, 0.8), 0.18, 1.0)
    for t, g in ((0.0, 0.7), (0.18, 0.9)):   # la piel del tambor: para que se oiga también en un celular
        poner(y, filtro(ruido(muestras(0.08), rng), "bp", (280, 1100)) * decae(0.08, 0.022, 0.0006), t, g)
    return y


def rasga(rng):
    """Rendirse: el pergamino se rasga."""
    y = np.zeros(muestras(0.75))
    for i, t in enumerate(np.linspace(0.0, 0.42, 26) + rng.uniform(0, 0.008, 26)):
        poner(y, filtro(ruido(muestras(0.014), rng), "bp", (1200 + 40 * i, 5600)) * decae(0.014, 0.004, 0.0003), t, rng.uniform(0.6, 1.2))
    poner(y, hoja(0.5, rng, 1600, 4800, 18, 0.7), 0.0, 0.8)
    poner(y, impacto(0.25, rng, 90, 45, 0.6), 0.46, 0.6)
    return y


def lote(rng, n=3):
    """Varias hojas seguidas (mirar un montón)."""
    y = np.zeros(muestras(0.14 + 0.085 * n))
    for i in range(n):
        poner(y, hoja(0.12, rng, 1500 + 200 * i, 3200 + 200 * i, 5, 0.4), 0.085 * i, 0.9 - 0.12 * i)
    return y


# clave: (función, nivel respecto al de referencia, grupo, cuándo suena, archivo vigente con el que se compara o None)
P = {}
for i, (f, peso, c) in enumerate([(3200, 0.9, 8), (2700, 1.05, 11), (3700, 0.8, 7), (2300, 1.15, 13)], 1):
    P["PLACE_%d" % i] = (lambda r, f=f, w=peso, c=c: coloca(0.34, r, f, w, c), 0, "Colocar una carta (se alternan)", "Variante %d" % i, "sfx-place.wav")
for i, (f, s) in enumerate([(1900, 1.5), (2300, 1.35), (1600, 1.7)], 1):
    P["PICK_%d" % i] = (lambda r, f=f, s=s: elige(0.13, r, f, s), -5, "Elegir una carta de la mano (se alternan)", "Variante %d" % i, "sfx-select.wav")
P["DRAG_BACK"] = (lambda r: elige(0.16, r, 2600, 0.55), -5, "Cartas", "Soltar una carta arrastrada: vuelve a la mano", None)
P["PILE_OPEN"] = (lambda r: lote(r, 3), -4, "Cartas", "Abrir el cementerio o el Destierro", None)
P["EXHUME"] = (lambda r: hoja(0.3, r, 700, 2400, 18, 0.7, 1.0), -2, "Cartas", "Sacar una carta del cementerio al exhumar", None)
P["PANEL_OPEN"] = (lambda r: abre(r, True), -5, "Menús", "Abrir el menú, la ayuda o un panel", None)
P["PANEL_CLOSE"] = (lambda r: abre(r, False), -6, "Menús", "Cerrarlos", None)
P["BUTTON"] = (lambda r: sello(r, 0.7), -5, "Menús", "Pulsar un botón del menú principal", None)
P["HOVER"] = (lambda r: elige(0.07, r, 2600, 1.1), -12, "Menús", "Pasar por un botón del menú (muy suave)", None)
P["DECK_ADD"] = (lambda r: pluma(r, 2), -6, "Mazos", "Añadir una carta al mazo", None)
P["DECK_REMOVE"] = (lambda r: elige(0.16, r, 2800, 0.5), -6, "Mazos", "Quitar una carta del mazo", None)
P["DECK_SAVE"] = (lambda r: sello(r, 1.1), -2, "Mazos", "Guardar o elegir un mazo", None)
P["WARNING"] = (aviso, -3, "Avisos", "Aviso de maná insuficiente", None)
P["SURRENDER"] = (rasga, -2, "Avisos", "Rendirse", None)
P["LESSON_STEP"] = (lambda r: pluma(r, 3), -5, "Avisos", "Paso de una lección superado", None)
P["NET_JOIN"] = (lambda r: np.concatenate([sello(r, 0.8)[:muestras(0.2)], sello(r, 1.1)]), -3, "Avisos", "En red: el rival entra en la sala", None)
P["NET_LOST"] = (lambda r: abre(r, False)[::-1] * 0.6 + abre(r, False), -4, "Avisos", "En red: se pierde la conexión", None)


def main():
    aqui = os.path.dirname(os.path.abspath(__file__))
    out = os.path.join(aqui, "propuesta")
    os.makedirs(out, exist_ok=True)
    lista = []
    for clave, (fn, nivel, grupo, cuando, vigente) in P.items():
        semilla = zlib.crc32(("pergamino" + clave).encode())
        x = reverb(np.asarray(fn(np.random.default_rng(semilla)), float), 0.06, 0.2, semilla % 1000)
        x = S.signal.sosfilt(S.signal.butter(2, 40, "highpass", fs=S.SR, output="sos"), x)
        fin = np.nonzero(np.abs(x) > np.max(np.abs(x)) * 0.004)[0][-1] + 1
        x = x[:fin]
        s = min(muestras(0.02), len(x) // 4)
        x[-s:] *= np.linspace(1, 0, s)
        x[:30] *= np.linspace(0, 1, 30)
        x *= 10 ** ((S.NIVEL_REF + S.NIVEL_GENERAL + nivel - S.nivel_k(x)) / 20)
        pico = 20 * np.log10(np.max(np.abs(x)))
        if pico > S.PICO_MAXIMO:
            x *= 10 ** ((S.PICO_MAXIMO - pico) / 20)
        archivo = "sfx-" + clave.lower().replace("_", "-") + ".wav"
        S.escribir_wav(os.path.join(out, archivo), S.a_wav(x, clave))
        lista.append(dict(clave=clave, archivo=archivo, grupo=grupo, cuando=cuando, vigente=vigente))
        esp = np.abs(np.fft.rfft(x)) ** 2
        print("%-12s %4d ms  pico %6.1f dB  centro %5d Hz" % (clave, 1000 * len(x) / S.SR, 20 * np.log10(np.max(np.abs(x))),
                                                             np.sum(esp * np.fft.rfftfreq(len(x), 1 / S.SR)) / np.sum(esp)))
    with open(os.path.join(out, "lista.js"), "w", encoding="utf-8") as f:
        f.write("// Generado por tools/sonido/pergamino.py\nwindow.PERGAMINO = " + json.dumps(lista, ensure_ascii=False, indent=1) + ";\n")


if __name__ == "__main__":
    main()
