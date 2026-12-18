# Muestras para ¡RETORNO! (pedido del usuario, 17-dic-2026: «un sonido que evoque la resurrección»). Parte de «Necromancer spell 3» de Yodguard
# (Pixabay Content License) invertido —el alma que se fue vuelve— y lo mezcla con coro, trompas y golpes propios; la fuente no se sube al repositorio.
# No toca sounds/. Uso: python tools/sonido/retorno_propuesta.py  ->  propuesta_retorno/ + lista.js (escuchar_retorno.html)
import json, os
import numpy as np
from scipy import signal
import sounds as S
from exhumar_propuesta import lee, tramo, mezcla, FUENTE
AQUI = os.path.dirname(os.path.abspath(__file__))
SALIDA = os.path.join(AQUI, "propuesta_retorno")
RE, LA, RE2, FA, LA2, RE3 = 73.42, 110.0, 146.83, 174.61, 220.0, 293.66   # Re menor, la tonalidad de los demás sonidos
FAS = 185.0   # fa sostenido: el acorde pasa a Re mayor (de la muerte a la vida)


def pasa(x, f, tipo):
    return signal.sosfilt(signal.butter(2, f, tipo, fs=S.SR, output="sos"), x)


def aspira(x):
    """Al revés y con crescendo: una aspiración que acaba de golpe en el momento de volver."""
    y = x[::-1] * np.linspace(0.15, 1, len(x)) ** 1.6
    b = S.muestras(0.03); y[-b:] *= np.linspace(1, 0, b)
    return y


def apaga(x, s):
    n = min(len(x), S.muestras(s)); x = x.copy(); x[-n:] *= (0.5 + 0.5 * np.cos(np.pi * np.arange(n) / n)) ** 1.5
    return x


def main():
    os.makedirs(SALIDA, exist_ok=True)
    f = lee(FUENTE); R = lambda s: np.random.default_rng(s)
    alma = aspira(tramo(f, 0.35, 1.0, 0.04, 0.5)); corta = aspira(tramo(f, 0.6, 0.6, 0.03, 0.3))
    golpe = pasa(S.guerra(58, 0.9, R(5)), 500, "lowpass")
    luz = lambda d, s: apaga(S.coro([RE2, FAS, LA2, RE3], d, "a", sube=0.12, rng=R(s)), d * 0.6)
    sombra = lambda d, s: apaga(S.coro([RE, LA, RE2, FA], d, "o", sube=0.3, rng=R(s)), 0.25)
    latido = np.concatenate([pasa(S.guerra(50, 0.3, R(8)), 220, "lowpass")] * 2)
    M = [
        ("A", "El alma vuelve", "El conjuro de Exhumar al revés, que crece como una aspiración, y al volver un golpe grave con coro que se abre. 2,2 s.", mezcla((alma, 0, 0), (golpe, 0.97, -3), (luz(1.2, 1), 0.98, -3))),
        ("B", "De la sombra a la luz", "Coro grave en menor que pasa a mayor en el momento de revivir, con el alma volviendo por debajo. 2,4 s, la más solemne.", mezcla((sombra(1.05, 2), 0, -3), (alma, 0.05, -5), (luz(1.4, 3), 1.0, 0), (golpe, 1.0, -6))),
        ("C", "Primer latido", "Dos latidos, una bocanada de aire y el coro: un corazón que arranca de nuevo. 2,3 s.", mezcla((latido, 0, -2), (corta, 0.55, 0), (golpe, 1.13, -4), (luz(1.2, 4), 1.14, -3))),
        ("D", "Levántate", "El alma vuelve y la reciben trompas y coro, más heroica. 2,2 s.", mezcla((alma, 0, -1), (apaga(S.trompas([RE2, FAS, LA2], 1.2, rng=R(6)), 0.7), 0.97, -1), (luz(1.2, 7), 0.98, -5), (golpe, 0.97, -4))),
        ("E", "Bocanada", "La versión corta: solo la aspiración y el coro. 1,4 s, la que menos interrumpe.", mezcla((corta, 0, 0), (luz(0.8, 9), 0.57, -2), (golpe, 0.57, -7))),
    ]
    lista = []
    for letra, nombre, desc, x in M:
        x = pasa(x, 35, "highpass")
        x *= 10 ** ((S.NIVEL_REF - 2 - S.nivel_k(x)) / 20)
        x *= min(1, 10 ** (S.PICO_MAXIMO / 20) / np.max(np.abs(x)))
        arch = "p-retorno-%s.wav" % letra.lower()
        S.escribir_wav(os.path.join(SALIDA, arch), S.a_wav(x, "RETORNO_" + letra))
        lista.append(dict(clave="RETORNO_" + letra, archivo=arch, bono="Retorno", variante=letra + ", " + nombre, desc=desc, ms=round(1000 * len(x) / S.SR), nivel=round(float(S.nivel_k(x)), 1)))
        print(letra, nombre, lista[-1]["ms"], "ms", lista[-1]["nivel"], "dB, pico", round(float(20 * np.log10(np.max(np.abs(x)))), 1))
    with open(os.path.join(SALIDA, "lista.js"), "w", encoding="utf-8") as g:
        g.write("// Generado por retorno_propuesta.py: no editar a mano.\nwindow.PROPUESTA_BONOS = " + json.dumps(lista, ensure_ascii=False, indent=1) + ";\n")


if __name__ == "__main__":
    main()
