# Música de Pixabay elegida y descargada por el usuario (17-dic-2026): iguala el volumen y la pasa a sounds/musica/. Necesita ffmpeg.
# Uso: python tools/sonido/integrar_pixabay.py CARPETA   (después: npm run musica; autores y fichas en CREDITOS.md)
import os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
JUEGO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LUFS = {"calma": -18, "bgm": -15, "intensa": -14}   # los mismos niveles que las demás (integrar_propuesta.py)
PISTAS = {"Fantasy Medieval Mystery Ambient": "calma5", "Mountain Knight Castle": "calma6", "Forgotten Crypts": "calma7",
          "Atmosphere Dark Fantasy": "bgm13", "Island of the Lost": "bgm14",
          "Epic Battle": "intensa8", "Epic Boss Fight Trailer": "intensa9", "Epic - 6": "intensa10", "Final Battle II": "intensa11",
          "Final Battle": "intensa12", "When Titans Awaken": "intensa13"}


def medir(f):
    e = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", f, "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True, encoding="utf-8").stderr
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", e)[-1]), float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS", e)[-1])


def pasar(par):
    nombre, destino = par
    entra, sale = os.path.join(sys.argv[1], nombre + ".mp3"), os.path.join(JUEGO, "sounds", "musica", destino + ".mp3")
    meta, filtro, gana = LUFS[destino.rstrip("0123456789")], "volume=%.2fdB,alimiter=limit=0.89:level=false", 0
    gana = meta - medir(entra)[0]
    for _ in range(2):   # la segunda vuelta corrige lo que quita el limitador
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", entra, "-map", "0:a", "-map_metadata", "-1", "-af", filtro % gana,
                        "-ar", "44100", "-c:a", "libmp3lame", "-q:a", "4", sale], check=True)
        nivel, pico = medir(sale)
        if abs(nivel - meta) < 0.3: break
        gana += meta - nivel
    return "%-10s %-34s %+6.1f dB -> %.1f LUFS, pico %.1f, %.1f MB" % (destino, nombre, gana, nivel, pico, os.path.getsize(sale) / 1e6)


if __name__ == "__main__":
    with ThreadPoolExecutor(5) as t:
        for l in t.map(pasar, PISTAS.items()): print(l)
