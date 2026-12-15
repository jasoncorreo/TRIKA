# Pasa al juego lo aprobado por el usuario el 15-dic-2026: música (volumen igualado, mp3) a sounds/musica/ y efectos (WAV mono) a sounds/ y muestras/.
# Necesita tools/sonido/propuesta_musica/ (descargar_propuesta.py), tools/sonido/propuesta/ (pergamino.py) y ffmpeg.
import os, shutil, subprocess
import numpy as np
import sounds as S
from descargar_propuesta import medir
AQUI = os.path.dirname(os.path.abspath(__file__))
JUEGO = os.path.dirname(os.path.dirname(AQUI))
MUSICA = {"menu2": "menu2", "menu3": "menu3", "menu4": "menu4", "calma1": "calma1", "calma3": "calma2", "calma4": "calma3", "bgm8": "bgm8", "bgm9": "bgm9",
          "bgm10": "bgm10", "bgm11": "bgm11", "intensa4": "intensa4", "intensa5": "intensa5", "intensa6": "intensa6", "victoria3": "victoria3",
          "derrota3": "derrota3", "derrota4": "derrota4"}
LUFS = {"menu": -18, "calma": -18, "bgm": -15, "intensa": -14, "victoria": -15, "derrota": -16}   # lo tranquilo, algo más bajo
PROPIOS = ["pick-1", "drag-back", "pile-open", "exhume", "panel-open", "panel-close", "button", "hover", "deck-remove", "deck-save",
           "net-lost", "net-join", "lesson-step", "surrender", "warning"]
GRABADOS = {"pick-2": ("bookFlip2", -5), "pick-3": ("bookFlip3", -5), "place-1": ("bookPlace1", 0), "place-2": ("bookPlace2", 0), "place-3": ("bookPlace3", 0)}


def ff(*a):
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y"] + list(a), check=True)


def main():
    pm = os.path.join(AQUI, "propuesta_musica")
    archivos = {os.path.splitext(f)[0]: os.path.join(pm, f) for f in os.listdir(pm)}
    for origen, destino in MUSICA.items():
        meta = LUFS[destino.rstrip("0123456789")]
        sale = os.path.join(JUEGO, "sounds", "musica", destino + ".mp3")
        ff("-i", archivos[origen], "-map", "0:a", "-map_metadata", "-1", "-af", "volume=%.2fdB,alimiter=limit=0.89:level=false" % (meta - medir(archivos[origen])[1]),
           "-ar", "44100", "-c:a", "libmp3lame", "-q:a", "4", sale)
        print(destino, medir(sale), round(os.path.getsize(sale) / 1e6, 2), "MB")

    def guarda(nombre, ruta=None, datos=None):
        for d in (os.path.join(JUEGO, "sounds"), os.path.join(AQUI, "muestras")):
            f = os.path.join(d, "sfx-" + nombre + ".wav")
            shutil.copyfile(ruta, f) if ruta else S.escribir_wav(f, datos)
    for n in PROPIOS:
        guarda(n, ruta=os.path.join(AQUI, "propuesta", "sfx-" + n + ".wav"))
    for n, (fuente, nivel) in GRABADOS.items():
        ogg = os.path.join(AQUI, "fuentes_cc0", fuente + ".ogg")
        if not os.path.exists(ogg):
            shutil.copyfile(os.path.join(pm, "efectos", fuente + ".ogg"), ogg)
        crudo = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", ogg, "-ac", "1", "-ar", str(S.SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        x = np.frombuffer(crudo, "<f4").astype(float)
        oye = np.nonzero(np.abs(x) > np.max(np.abs(x)) * 0.02)[0]   # sin silencio delante (sonaría tarde) ni detrás
        x = x[max(oye[0] - 60, 0):oye[-1] + 1].copy()
        s = min(S.muestras(0.02), len(x) // 4)
        x[-s:] *= np.linspace(1, 0, s)
        x[:40] *= np.linspace(0, 1, 40)
        x *= 10 ** ((S.NIVEL_REF + S.NIVEL_GENERAL + nivel - S.nivel_k(x)) / 20)
        x *= min(1, 10 ** (S.PICO_MAXIMO / 20) / np.max(np.abs(x)))
        guarda(n, datos=S.a_wav(x, n))
        print(n, round(1000 * len(x) / S.SR), "ms")


if __name__ == "__main__":
    main()
