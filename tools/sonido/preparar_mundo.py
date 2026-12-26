# Prepara la propuesta «el mundo vivo»: música nueva, sonido de cada lugar y gestos de voz (25-dic-2026).
#   python -I -X utf8 tools/sonido/preparar_mundo.py <carpeta de fuentes> [musica|ambiente|voces ...]      (numpy + ffmpeg)
# Las fuentes (CC0, ver CREDITOS.md) se llaman como las claves de abajo. Salida: tools/sonido/propuesta_mundo/{musica,ambiente,voces}/ y lista.js, que usa
# tools/sonido/escuchar_mundo.html. Nada llega al juego hasta que el usuario lo apruebe (tools/sonido/integrar_mundo.js).
# LUGARES: cada uno mezcla capas y sucesos y sale con entrada y salida suaves de CRUCE segundos; el juego solapa dos vueltas (Game.Sonoro.CRUCE).
import json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np

SR, CRUCE = 44100, 3
AQUI = os.path.dirname(os.path.abspath(__file__))
SALIDA = os.path.join(AQUI, 'propuesta_mundo')
FUENTES = sys.argv[1] if len(sys.argv) > 1 else ''
PARTES = sys.argv[2:] or ['musica', 'ambiente', 'voces']

# ------------------------------------------------------------------ música: archivo -> (título, autor, nivel)
LUFS = {'calma': -18, 'bgm': -15, 'intensa': -14}   # como el resto de la música (integrar_pixabay.py)
K, N, M, T = 'Rafael Krux', 'Alexander Nakarada', 'Kevin MacLeod', 'Bryan Teoh'
MUSICA = [
    ('m_britons', 'The Britons', M, 'calma'), ('m_rite', 'Ancient Rite', M, 'calma'), ('m_nomadic', 'Nomadic Sunset', N, 'calma'),
    ('m_story', 'The Story', N, 'calma'), ('m_cold', 'Cold Journey', N, 'calma'), ('m_garden', 'Magic in the Garden', K, 'calma'),
    ('m_blackk', 'Black Knight', K, 'bgm'), ('m_rulers', 'Rulers of Our Lands', K, 'bgm'), ('m_travel', 'Travelers Notebook', K, 'bgm'),
    ('m_lonely', 'Lonely Mountain', K, 'bgm'), ('m_desertc', 'Desert Conflict', K, 'bgm'), ('m_blacksmith', 'Blacksmith', N, 'bgm'),
    ('m_vikings', 'The Vikings', N, 'bgm'), ('m_sword', 'Behind the Sword', N, 'bgm'), ('m_crown', 'The Crown', N, 'bgm'), ('m_wist', 'Nordic Wist', M, 'bgm'),
    ('m_epicboss', 'Epic Boss Battle', K, 'intensa'), ('m_kings', 'Kings Trailer', K, 'intensa'), ('m_night', 'Night Attack', K, 'intensa'),
    ('m_block2', 'Epic Blockbuster 2', K, 'intensa'), ('m_heroic', 'Heroic Adventure', K, 'intensa'), ('m_assassin', 'Assassin', K, 'intensa'),
    ('m_honor', 'Honor Bound', T, 'intensa')]

# ------------------------------------------------------------------ utilidades
def archivo(k):
    for e in ('.wav', '.mp3'):
        if os.path.exists(os.path.join(FUENTES, k + e)): return os.path.join(FUENTES, k + e)
    raise SystemExit('falta la fuente ' + k)

_cache = {}
def lee(k):
    if k not in _cache:
        b = subprocess.run(['ffmpeg', '-v', 'error', '-i', archivo(k), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        _cache[k] = np.frombuffer(b, np.float32).astype(np.float64)
    return _cache[k]

def filtro(x, hp=0, lp=0):
    """Pasa altos / pasa bajos suaves por FFT."""
    if not hp and not lp: return x
    X, f = np.fft.rfft(x), np.fft.rfftfreq(len(x), 1 / SR)
    if hp: X *= 1 / np.sqrt(1 + (hp / np.maximum(f, 1e-3)) ** 6)
    if lp: X *= 1 / np.sqrt(1 + (f / lp) ** 6)
    return np.fft.irfft(X, len(x))

def ritmo(x, r):
    return x if r == 1 else np.interp(np.arange(0, len(x) - 1, r), np.arange(len(x)), x)

def rms(x): return np.sqrt((x ** 2).mean() + 1e-12)
def db(v): return 10 ** (v / 20)
def rampa(n): return np.sin(np.linspace(0, np.pi / 2, n))

def tramo(k, a, b, r=1, hp=0, lp=0):
    x = lee(k); x = x[int(a * SR):int(b * SR) if b else None]
    return ritmo(filtro(x, hp, lp), r)

def repetir(x, n, cruce=2.0):
    """Alarga x hasta n muestras cosiendo vueltas con un fundido de potencia constante."""
    c = min(int(cruce * SR), len(x) // 3); s = rampa(c); y = x.copy()
    while len(y) < n: y = np.concatenate([y[:-c], y[-c:] * s[::-1] + x[:c] * s, x[c:]])
    return y[:n]

def lufs(f):
    t = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', f, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], capture_output=True, text=True, errors='replace').stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', t)[-1])

def codifica(x, f, args):
    os.makedirs(os.path.dirname(f), exist_ok=True)
    c = 1 if x.ndim == 1 else 2
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(c), '-i', '-', '-map_metadata', '-1'] + args + [f],
                   input=x.astype(np.float32).tobytes(), check=True)

# ------------------------------------------------------------------ lugares
# Capa: (fuente, desde, hasta, dB, {r: velocidad, hp, lp, ancho: False = centrada}). Suceso: (fuente, desde, hasta, dB, [(segundo, lado -1..1)...], {r, hp, lp, eco})
LUGARES = {
    'molino': ('El molino de Greta por fuera: aspas y madera que cruje, viento', [('windmill', 0, 14, 0, dict(r=.82)), ('trees', 8, 70, -9, {})],
               [('creaks', 40, 49, -6, [(6, -.5), (38, .5)], {})]),
    'molino_dentro': ('Dentro del molino: engranajes de madera, vigas que crujen, agua al fondo', [('carrusel', .5, 12.7, 0, dict(r=.7, lp=5000)), ('wheel', 6, 33, -12, dict(lp=3000))],
               [('creaks', 24, 33, -4, [(4, .5), (33, -.5)], {}), ('creaks', 55, 62, -5, [(20, -.3), (50, .4)], {})]),
    'bosque': ('Bosque de día: viento en las hojas y pájaros', [('trees', 8, 70, 0, {})], [('birds', 1, 22.5, 0, [(4, -.6), (39, .3)], {}), ('birds2', .5, 21, -3, [(20, .6)], {})]),
    'noche': ('Noche en el bosque: grillos, viento suave y un búho lejano', [('crickets', 4, 124, -2, dict(lp=6000)), ('trees', 8, 70, -5, dict(lp=2500))],
              [('owl', .5, 9.3, -1, [(12, -.6), (45, .5)], dict(eco=.5))]),
    'quemado': ('Claro quemado: viento seco y brasas que chasquean', [('drywind', 5, 108, 0, dict(lp=3000)), ('hearth2', 1, 27, -9, {})], []),
    'mar': ('Costa: olas y gaviotas', [('gulls', 1, 88, 0, dict(ancho=False)), ('slowwaves', 2, 54, -6, {})], []),
    'arroyo': ('Atajo del río: agua que corre y algún pájaro', [('brook', 31, 53, 0, dict(hp=120))], [('birds', 1, 22.5, -8, [(9, .5), (41, -.5)], {})]),
    'pozas': ('Pozas de la luna: gotas, agua quieta y grillos lejos', [('drip', 6, 49, 0, dict(ancho=False)), ('slowwaves', 2, 54, -5, {}), ('crickets', 10, 120, -13, dict(lp=5000))], []),
    'canal': ('Canales de Ferrum: agua contra la madera y goteo', [('waterwood', 1, 47, 0, {}), ('wheel', 6, 33, -10, {}), ('drip', 6, 49, -6, dict(ancho=False))], []),
    'volcan': ('Volcán: retumbar hondo y fuego', [('rumble', 5, 165, 0, dict(lp=400)), ('bigfire', 3, 57, -9, dict(lp=4000)), ('firerumble', 2, 41, -5, {})], []),
    'taller': ('Talleres: horno, yunque a lo lejos y vapor', [('furnace', .5, 23, 0, {}), ('anvil', 25, 46, -7, dict(lp=5000, ancho=False)), ('crank', 13, 27, -13, dict(r=.9))],
               [('steam', 1, 4, -9, [(15, .7), (47, -.7)], dict(lp=6000))]),
    'hielo': ('Glaciar: viento helado', [('coldwind', 6, 74, 0, {}), ('eerie', 2, 39, -14, dict(lp=2500))], []),
    'altura': ('Tejados e islas del cielo: viento abierto y constante', [('steady', 6, 69, 0, {})], []),
    'desierto': ('Desierto: ráfagas de arena', [('desert', .3, 21, 0, dict(hp=60)), ('drywind', 5, 108, -4, {})], []),
    'tormenta': ('Pararrayos: lluvia, viento y truenos que ruedan', [('storm', 18, 56, 0, {}), ('storm2', 2, 75, -3, {})], []),
    'reloj': ('Plaza del reloj: tictac grande, viento y una campanada lejana', [('clock', 1, 35, 0, dict(r=.8, ancho=False)), ('steady', 6, 69, -6, dict(lp=1500))],
              [('bell', 1, 9, -5, [(24, .3)], dict(lp=1800, eco=.6))]),
    'mercado': ('Mercado: gentío y puestos', [('market', 2, 100, 0, dict(lp=3200)), ('farmers', 15, 72, -4, dict(lp=2800)), ('hearth2', 1, 27, -14, {})], []),
    'tienda': ('Tienda y estudio: chimenea y un reloj', [('hearth', 3, 44, 0, {}), ('clock', 1, 35, -12, dict(ancho=False))], []),
    'arena': ('Arena: público que murmura y vitorea', [('farmers', 15, 72, 0, dict(lp=2500)), ('oohs', 2, 112, -1, dict(lp=3500)), ('crowd', 1, 40, -5, dict(lp=3000))], []),
    'pantano': ('Zona muerta: ranas, insectos y aire malsano', [('frogs', 3, 116, 0, dict(lp=4000)), ('swamp', .5, 24.5, -5, {}), ('spooky', 2, 56, -9, dict(lp=1500))], []),
    'nexo': ('Santuarios y Nexos: aire que resuena', [('eerie', 1, 40, 0, dict(lp=3000)), ('rumble', 5, 165, -8, dict(lp=250))], []),
    'sotano': ('Sótano de las estatuas: goteo con eco y corriente de aire', [('slowwind', 6, 76, 0, {}), ('drip', 6, 49, -4, dict(ancho=False, eco=.6))], [('creaks', 77, 83, -9, [(27, .6)], dict(eco=.5))]),
    'isla': ('Isla sin nombre: niebla, viento extraño y olas lentas', [('spooky', 1, 58, 0, dict(lp=3000)), ('slowwaves', 2, 54, -5, {})], []),
}
DURA, LUFS_LUGAR = 66, -26

def eco(x, cantidad):
    """Sala grande: cola de ruido que decae (semilla fija)."""
    n = int(1.8 * SR); h = np.random.default_rng(7).normal(size=n) * np.exp(-np.arange(n) / (.45 * SR)); h = filtro(h, 150, 2800); h /= np.sqrt((h ** 2).sum())
    L = len(x) + n; return np.concatenate([x, np.zeros(n)]) + cantidad * np.fft.irfft(np.fft.rfft(x, L) * np.fft.rfft(h, L), L)

def lugar(clave):
    desc, capas, sucesos = LUGARES[clave]; n = DURA * SR; y = np.zeros((n, 2))
    for k, a, b, g, o in capas:
        x = tramo(k, a, b, o.get('r', 1), o.get('hp', 0), o.get('lp', 0))
        if o.get('eco'): x = eco(x, o['eco'])[:len(x)]
        x = x / rms(x) * db(g)
        z = repetir(x, n + len(x) // 2)
        if o.get('ancho', True): z = np.stack([z[:n], .75 * z[len(x) // 2:][:n] + .25 * z[:n]], 1)   # dos momentos de la misma grabación: rodea
        else: z = np.stack([z[:n]] * 2, 1)
        y += z
    for k, a, b, g, veces, o in sucesos:
        x = tramo(k, a, b, o.get('r', 1), o.get('hp', 0), o.get('lp', 0)); c = int(.4 * SR); x = x.copy(); x[:c] *= rampa(c); x[-c:] *= rampa(c)[::-1]
        if o.get('eco'): x = eco(x, o['eco'])
        x = x / np.sqrt(np.percentile(x ** 2, 90) * .5 + 1e-12) * db(g)
        for t, lado in veces:
            i = int(t * SR); z = x[:n - i]; p = (lado + 1) * np.pi / 4
            y[i:i + len(z)] += np.stack([z * np.cos(p), z * np.sin(p)], 1)
    # golpes sueltos por encima del resto: se aplanan para que el fondo no asuste
    y /= rms(y); t = 4.0; y = np.where(np.abs(y) > t, np.sign(y) * (t + np.tanh((np.abs(y) - t) / 2) * 1.5), y)
    c = CRUCE * SR; y[:c] *= rampa(c)[:, None]; y[-c:] *= rampa(c)[::-1][:, None]
    f = os.path.join(SALIDA, 'ambiente', clave + '.mp3'); y *= db(-20) ; codifica(y, f + '.wav', []); g = LUFS_LUGAR - lufs(f + '.wav')
    y = np.clip(y * db(g), -.89, .89); codifica(y, f, ['-c:a', 'libmp3lame', '-b:a', '96k']); os.remove(f + '.wav')
    return dict(tipo='ambiente', clave=clave, desc=desc, archivo='ambiente/' + clave + '.mp3', seg=DURA, lufs=round(lufs(f), 1), pico=round(float(np.abs(y).max()), 2), fuentes=sorted({c[0] for c in capas + sucesos}))

def musica(m):
    k, titulo, autor, nivel = m; f = os.path.join(SALIDA, 'musica', nivel + '-' + k[2:] + '.mp3'); os.makedirs(os.path.dirname(f), exist_ok=True)
    g = LUFS[nivel] - lufs(archivo(k))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', archivo(k), '-vn', '-af', 'volume=%.2fdB,alimiter=limit=0.89:level=false' % g, '-ar', str(SR), '-map_metadata', '-1',
                    '-c:a', 'libmp3lame', '-q:a', '4', f], check=True)
    d = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout)
    return dict(tipo='musica', clave=k[2:], titulo=titulo, autor=autor, nivel=nivel, archivo='musica/' + os.path.basename(f), seg=round(d, 1), lufs=round(lufs(f), 1))

# ------------------------------------------------------------------ voces: timbre-gesto -> [(fuente, desde, hasta, velocidad)...]
# Los cortes se corren al punto más callado de alrededor. Risas y gruñidos: grabaciones; sorpresa, duda y suspiro: respiraciones, con la velocidad de cada timbre.
VOCES = {
    'hombre-risa': [('v_h_rie1', 1.1, 2.3, 1), ('v_h_rie1', 3.4, 4.9, 1), ('v_h_rie2', .6, 1.9, 1), ('v_h_rie2', 4.0, 5.2, 1)],
    'hombre-enojo': [('v_h_gru', .3, .7, 1), ('v_h_gru', 2.0, 2.6, 1), ('v_h_gru', 4.4, 4.8, 1), ('v_h_growl', 6.2, 6.6, 1)],
    'hombre-sorpresa': [('v_gasps', 1.9, 2.3, 1), ('v_gasps', 6.6, 7.0, 1), ('v_gasps', 8.2, 8.6, 1)],
    'hombre-duda': [('v_throat', 0, 1.4, 1), ('v_h_carr', 2.0, 3.1, 1)],
    'hombre-suspiro': [('v_sigh', 0, 1.8, 1), ('v_h_susp', 13.2, 14.2, 1), ('v_h_susp', 88.9, 90.1, 1)],
    'mujer-risa': [('v_m_rie1', .4, 1.7, 1), ('v_m_rie1', 3.0, 4.2, 1), ('v_m_rie2', 0, 1.2, 1), ('v_m_rie2', 2.6, 4.2, 1)],
    'mujer-enojo': [('v_m_gru', 4.9, 5.3, 1), ('v_m_gru', 15.8, 16.3, 1), ('v_m_gru', 21.9, 22.4, 1)],
    'mujer-sorpresa': [('v_gasps', 0, .4, 1.25), ('v_gasps', 3.4, 3.8, 1.25), ('v_gasps', 9.6, 10.0, 1.25)],
    'mujer-duda': [('v_throat', 0, 1.4, 1.3), ('v_inh', 0, 1.4, 1.25)],
    'mujer-suspiro': [('v_sigh', 0, 1.8, 1.25), ('v_h_susp', 21.0, 21.8, 1.3)],
    'nino-risa': [('v_n_rie3', 3.6, 4.6, 1), ('v_n_rie3', 5.8, 6.9, 1), ('v_n_rie3', 7.4, 9.0, 1), ('v_n_rie3', 11.5, 12.2, 1)],
    'nino-enojo': [('v_h_gru', 3.5, 3.7, 1.6), ('v_h_gru', 7.1, 7.3, 1.6)],
    'nino-sorpresa': [('v_gasps', 1.9, 2.3, 1.5), ('v_gasps', 4.9, 5.3, 1.45)],
    'nino-duda': [('v_inh', 0, 1.4, 1.45)],
    'nino-suspiro': [('v_sigh', 0, 1.8, 1.5)],
}

def corte(k, a, b, v):
    """El trozo a-b con cada extremo llevado al punto más callado a ±0,14 s (entre dos sílabas de la risa)."""
    x = lee(k); w = int(.02 * SR); e = np.convolve(x ** 2, np.ones(w) / w, 'same'); r = int(.14 * SR)
    def callada(t):
        i = int(t * SR); d = max(0, i - r); return d + int(np.argmin(e[d:min(len(x), i + r)]))
    return ritmo(x[callada(a):callada(b)], v)

def nota(frec, dur, vol=1, aire=.05):
    """Un «hu» de búho: frec = puntos de la curva de tono (Hz)."""
    n = int(dur * SR); t = np.linspace(0, 1, n); f = np.interp(t, np.linspace(0, 1, len(frec)), frec); w = 2 * np.pi * np.cumsum(f) / SR
    e = np.sin(np.pi * np.clip(t, 0, 1) ** .6) ** 1.3; r = filtro(np.random.default_rng(int(frec[0])).normal(size=n), 400, 1800)
    return vol * e * (np.sin(w) + .22 * np.sin(2 * w) + .07 * np.sin(3 * w) + aire * r)
def callado(s): return np.zeros(int(s * SR))
ULU = {   # la guía es un búho: sus gestos se hacen por código
    'risa': [[nota([620 + 40 * i, 700 + 40 * i, 560 + 40 * i], .11, 1 - .12 * i) if j else callado(.05) for i in range(4) for j in (1, 0)],
             [nota([760, 860, 700], .1), callado(.04), nota([700, 800, 640], .1, .9), callado(.04), nota([820, 980, 900], .2, .8)]],
    'sorpresa': [[nota([480, 620, 980], .28)], [nota([560, 600], .09, .7), callado(.05), nota([640, 1050, 960], .26)]],
    'duda': [[nota([560, 500, 520], .22, .8), callado(.09), nota([500, 610, 660], .3, .8)]],
    'enojo': [[nota([430, 390, 330], .2, 1, .25), callado(.05), nota([400, 340, 300], .26, 1, .25)]],
    'suspiro': [[nota([600, 540, 430, 360], .7, .7, .12)]],
}

def gesto(g):
    nombre, i, x, fuente = g
    x = filtro(x, 90, 11000); e = np.abs(x); u = np.flatnonzero(e > e.max() * .02); x = x[max(0, u[0] - 300):u[-1] + 1200].copy()
    c, d = int(.006 * SR), int(.06 * SR); x[:c] *= np.linspace(0, 1, c); x[-d:] *= np.linspace(1, 0, d) ** 1.5
    w = int(.05 * SR); v = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, 'same')); x = x / np.percentile(v, 90) * db(-19 if 'suspiro' in nombre else -17)
    x = np.tanh(x / .8) * .8
    f = os.path.join(SALIDA, 'voces', '%s-%d.mp3' % (nombre, i)); codifica(x, f, ['-c:a', 'libmp3lame', '-b:a', '80k'])
    return dict(tipo='voces', clave='%s-%d' % (nombre, i), timbre=nombre.split('-')[0], gesto=nombre.split('-')[1], archivo='voces/' + os.path.basename(f), seg=round(len(x) / SR, 2), fuentes=[fuente])

if __name__ == '__main__':
    f = os.path.join(SALIDA, 'lista.js'); viejo = []
    if os.path.exists(f): viejo = [x for x in json.loads(open(f, encoding='utf-8').read().split('=', 1)[1].strip().rstrip(';')) if x['tipo'] not in PARTES]
    r = []
    with ThreadPoolExecutor(5) as p:
        if 'musica' in PARTES: r += list(p.map(musica, MUSICA))
        if "ambiente" in PARTES: r += list(p.map(lugar, LUGARES))
        if 'voces' in PARTES:
            l = [(t, i + 1, corte(k, a, b, v), k) for t in VOCES for i, (k, a, b, v) in enumerate(VOCES[t])]
            l += [('ulu-' + g, i + 1, np.concatenate(x), 'código') for g in ULU for i, x in enumerate(ULU[g])]
            r += list(p.map(gesto, l))
    r += viejo; r.sort(key=lambda x: ['musica', 'ambiente', 'voces'].index(x['tipo']))
    open(f, 'w', encoding='utf-8', newline='\n').write('window.PROPUESTA_MUNDO = ' + json.dumps(r, ensure_ascii=False, indent=1) + ';\n')
    for x in r:
        if x['tipo'] in PARTES: print(x['clave'], x['seg'], x.get('lufs', ''), x.get('pico', ''))
