# Descarga la música CC0 propuesta el 14-dic-2026 (permiso del usuario) a tools/sonido/propuesta_musica/ y escribe lista.js con duración y volumen.
# No toca sounds/. Comprueba en cada ficha que la licencia sea CC0 antes de bajar. Uso: python tools/sonido/descargar_propuesta.py
import json, os, re, subprocess, urllib.parse, urllib.request
AQUI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "propuesta_musica")
SITIO = "https://opengameart.org/content/"
P = [  # (nombre propuesto, momento, título, ficha, archivo de la ficha)
    ("menu2", "Menú", "The Old Tower Inn", "medieval-the-old-tower-inn", "The_Old_Tower_Inn.mp3"),
    ("menu3", "Menú", "The Bard's Tale", "medieval-the-bards-tale", "The_Bards_Tale.mp3"),
    ("menu4", "Menú", "Town Theme", "town-theme-rpg", "TownTheme.mp3"),
    ("calma1", "Inicio tranquilo", "The Field of Dreams", "the-field-of-dreams", "the_field_of_dreams.mp3"),
    ("calma2", "Inicio tranquilo", "Zeal Soul", "zeal-soul", "zeal-soul.ogg"),
    ("calma3", "Inicio tranquilo", "Celtic Loop", "celtic-loop", "celtic.mp3"),
    ("calma4", "Inicio tranquilo", "Mystery", "cc0-mystery", "mystery exploration.mp3"),
    ("bgm8", "Moderada", "Battle Theme", "battle-theme-0", "Battle.mp3"),
    ("bgm9", "Moderada", "Fantasy Battlegrounds", "fantasy-battlegrounds", "battleground_remastered.mp3"),
    ("bgm10", "Moderada", "Prepare to Fight", "prepare-to-fight", "prepare_to_fight.mp3"),
    ("bgm11", "Moderada", "Ancient Power of Serpents", "ancient-power-of-serpents", "Ancient_Power_Of_Serpents.ogg"),
    ("intensa4", "Épica", "A Legend Will Rise", "a-legend-will-rise-orchestral", "A Legend Will Rise.mp3"),
    ("intensa5", "Épica", "Battle Theme B", "battle-theme-b-for-rpg", "battleThemeB.mp3"),
    ("intensa6", "Épica", "Unexplored (short)", "unexplored-short-ver-orchestra-music", "Unexplored short ver.mp3"),
    ("victoria3", "Victoria", "Victory Fanfare Short", "victory-fanfare-short", "Heavy_ConceptB.wav"),
    ("derrota3", "Derrota", "Game Over", "game-over", "Game Over.ogg"),
    ("derrota4", "Derrota", "Game Over II", "game-over-ii", "Game Over II.ogg"),
    ("efectos", "Efectos", "50 RPG Sound Effects", "50-rpg-sound-effects", "RPGsounds_Kenney.zip"),
]


def pide(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=90).read()


def medir(ruta):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", ruta, "-af", "loudnorm=print_format=json", "-f", "null", "-"],
                       capture_output=True, text=True, encoding="utf-8", errors="replace").stderr
    h, m, s = re.search(r"Duration: (\d+):(\d+):([\d.]+)", r).groups()
    j = json.loads(r[r.rindex("{"):r.rindex("}") + 1])
    return round(int(h) * 3600 + int(m) * 60 + float(s), 1), float(j["input_i"])


def main():
    os.makedirs(AQUI, exist_ok=True)
    lista = []
    for nombre, momento, titulo, ficha, archivo in P:
        try:
            h = pide(SITIO + ficha).decode("utf-8", "replace")
            lic = re.findall(r"license-name'?\"?>([^<]+)", h)
            if lic != ["CC0"]:
                print("OMITIDA", titulo, "licencia", lic); continue
            url = next(u for u in re.findall(r'href="([^"]+/files/[^"]+)"', h) if os.path.basename(urllib.parse.unquote(u)) == archivo
                       or urllib.parse.unquote(u).split("?")[0].endswith("." + archivo.split(".")[-1]) and ">" + archivo + "<" in h.split(u)[1][:400])
            autor = (re.findall(r'href="/users/([^"]+)"', h) or ["?"])[0]
            destino = os.path.join(AQUI, nombre + os.path.splitext(archivo)[1].lower())
            if not os.path.exists(destino):
                datos = pide(urllib.parse.urljoin(SITIO, url))
                with open(destino, "wb") as f:
                    f.write(datos)
            d = dict(nombre=nombre, momento=momento, titulo=titulo, autor=autor, ficha=SITIO + ficha, archivo=os.path.basename(destino), bytes=os.path.getsize(destino))
            if not destino.endswith(".zip"):
                d["segundos"], d["lufs"] = medir(destino)
            lista.append(d)
            print(nombre, titulo, "·", autor, "·", d.get("segundos"), "s ·", d.get("lufs"), "LUFS ·", round(d["bytes"] / 1e6, 2), "MB")
        except Exception as e:
            print("ERROR", titulo, repr(e))
    with open(os.path.join(AQUI, "lista.js"), "w", encoding="utf-8") as f:
        f.write("window.PROPUESTA = " + json.dumps([d for d in lista if "segundos" in d], ensure_ascii=False, indent=1) + ";\n")


if __name__ == "__main__":
    main()
