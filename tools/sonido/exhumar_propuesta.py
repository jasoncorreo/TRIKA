# Muestras para ¡EXHUMAR! (pedido del usuario, 17-dic-2026) a partir de «Necromancer spell 3» de Yodguard (Pixabay Content License,
# https://pixabay.com/sound-effects/film-special-effects-necromancer-spell-3-533016/). La licencia permite modificarlo y usarlo en el juego,
# pero no repartirlo suelto tal cual: la fuente (fuentes_pixabay/) no se sube al repositorio y cada muestra lo mezcla con sonidos propios.
# No toca sounds/. Uso: python tools/sonido/exhumar_propuesta.py  ->  propuesta_exhumar/ + lista.js (escuchar_exhumar.html)
import json, os, subprocess
import numpy as np
from scipy import signal
import sounds as S
AQUI = os.path.dirname(os.path.abspath(__file__))
FUENTE = os.path.join(AQUI, "fuentes_pixabay", "necromancer-spell-3-533016.mp3")
TIERRA = os.path.join(os.path.dirname(os.path.dirname(AQUI)), "sounds", "sfx-bonus-exhumar.wav")   # el vigente: tierra y eco grave, propio
SALIDA = os.path.join(AQUI, "propuesta_exhumar")


def lee(ruta, *filtro):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", ruta] + list(filtro) + ["-ac", "1", "-ar", str(S.SR), "-f", "f32le", "-"], capture_output=True, check=True)
    return np.frombuffer(r.stdout, "<f4").astype(float)


def tramo(x, desde, dura, entra, sale):
    """Un trozo con entrada y salida suaves (segundos): la salida en curva, para que el final se apague y no se corte."""
    y = x[S.muestras(desde):S.muestras(desde + dura)].copy()
    a, b = S.muestras(entra), S.muestras(sale)
    y[:a] *= 0.5 - 0.5 * np.cos(np.pi * np.arange(a) / a)
    y[-b:] *= (0.5 + 0.5 * np.cos(np.pi * np.arange(b) / b)) ** 1.5
    return y


def mezcla(*capas):
    """Suma (señal, inicio en s, dB) igualando antes la sonoridad de cada capa."""
    n = max(S.muestras(t) + len(x) for x, t, _ in capas)
    out = np.zeros(n)
    for x, t, db in capas:
        i = S.muestras(t)
        out[i:i + len(x)] += x * 10 ** ((-25 + db - S.nivel_k(x)) / 20)
    return out


def main():
    os.makedirs(SALIDA, exist_ok=True)
    f, tierra = lee(FUENTE), lee(TIERRA)
    grave = lee(FUENTE, "-af", "asetrate=%d,aresample=%d" % (round(44100 * 2 ** (-4 / 12)), S.SR))   # 4 semitonos más grave
    oscuro = signal.sosfilt(signal.butter(2, 2600, "lowpass", fs=S.SR, output="sos"), grave)
    golpe = signal.sosfilt(signal.butter(2, 400, "lowpass", fs=S.SR, output="sos"), tierra)
    M = [
        ("A", "Conjuro corto", "El conjuro casi como lo encontraste, acortado a 1,3 s, con un golpe grave nuestro debajo.", mezcla((tramo(f, 0.35, 1.3, 0.04, 0.6), 0, 0), (golpe, 0.1, -8))),
        ("B", "Conjuro largo", "Igual que A pero de 2 s: se oye mejor cómo crece y se apaga.", mezcla((tramo(f, 0.15, 2.0, 0.08, 0.9), 0, 0), (golpe, 0.35, -8))),
        ("C", "Tierra y conjuro", "La tierra removida del sonido actual y, saliendo de ella, el conjuro. 1,3 s.", mezcla((tierra, 0, 0), (tramo(f, 0.5, 1.15, 0.12, 0.6), 0.15, -2))),
        ("D", "Ultratumba", "El conjuro cuatro semitonos más grave y sin brillo, sobre la tierra removida. 1,6 s, el más oscuro.", mezcla((tramo(oscuro, 0.5, 1.6, 0.08, 0.7), 0, 0), (tierra, 0.05, -5))),
        ("E", "Golpe de alma", "Lo más fuerte del conjuro en 0,8 s: pensado para exhumar varias cartas seguidas sin saturar.", mezcla((tramo(f, 0.8, 0.8, 0.015, 0.5), 0, 0), (golpe, 0, -6))),
    ]
    lista = []
    for letra, nombre, desc, x in M:
        x = signal.sosfilt(signal.butter(2, 35, "highpass", fs=S.SR, output="sos"), x)
        x *= 10 ** ((S.NIVEL_REF - 2 - S.nivel_k(x)) / 20)   # el mismo nivel que el vigente
        x *= min(1, 10 ** (S.PICO_MAXIMO / 20) / np.max(np.abs(x)))
        arch = "p-exhumar-%s.wav" % letra.lower()
        S.escribir_wav(os.path.join(SALIDA, arch), S.a_wav(x, "EXHUMAR_" + letra))
        lista.append(dict(clave="EXHUMAR_" + letra, archivo=arch, bono="Exhumar", variante=letra + ", " + nombre, desc=desc, ms=round(1000 * len(x) / S.SR), nivel=round(float(S.nivel_k(x)), 1)))
        print(letra, nombre, lista[-1]["ms"], "ms", lista[-1]["nivel"], "dB, pico", round(float(20 * np.log10(np.max(np.abs(x)))), 1))
    with open(os.path.join(SALIDA, "lista.js"), "w", encoding="utf-8") as g:
        g.write("// Generado por exhumar_propuesta.py: no editar a mano.\nwindow.PROPUESTA_BONOS = " + json.dumps(lista, ensure_ascii=False, indent=1) + ";\n")


if __name__ == "__main__":
    main()
