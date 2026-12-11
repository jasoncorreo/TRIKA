#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
TRIKA — voz del narrador con Piper (texto a voz local, sin conexión). FASE 1: propuesta y muestras.

Lee tools/voz/frases.json y genera un WAV por frase y voz en tools/sonido/muestras/:
    vox-<clave>-<voz>.wav   (con voz "*" en la frase: una muestra por cada voz candidata, para comparar)
    vox-<clave>.wav         (con una voz concreta: la que se elija en la fase 2)
y la lista tools/voz/voces_lista.js que lee tools/voz/escuchar_voces.html.

Posproceso (parámetros en frases.json → "posproceso"): voz más grave (semitonos, sin cambiar la duración: Piper habla un poco más
rápido y el resultado se reproduce más lento, lo que también baja los formantes: voz más grande), graves realzados, compresión suave,
reverberación de sala grande de piedra y normalización a pico −1 dBFS; WAV mono, 44,1 kHz, 16 bits.

Uso (desde la carpeta del juego):
    tools\\voz\\.venv\\Scripts\\python.exe tools/voz/generar_voz.py            todas las frases
    tools\\voz\\.venv\\Scripts\\python.exe tools/voz/generar_voz.py combo nexo  solo esas claves
Necesita el entorno tools/voz/.venv (piper-tts, numpy, scipy) y los modelos de tools/voz/modelos/ (no van al repositorio).
"""
import io
import json
import os
import sys
import wave
import zlib

import numpy as np
from scipy import signal
from piper import PiperVoice, SynthesisConfig

AQUI = os.path.dirname(os.path.abspath(__file__))
JUEGO = os.path.dirname(os.path.dirname(AQUI))
SALIDA = os.path.join(JUEGO, "tools", "sonido", "muestras")
SR = 44100


def sintetizar(voz, texto, hablante, velocidad, intensidad, factor_tono):
    """Texto -> (muestras float, frecuencia) con Piper. length_scale compensa el estiramiento del cambio de tono."""
    cfg = SynthesisConfig(speaker_id=hablante, length_scale=(1.0 / max(velocidad, 0.1)) * factor_tono,
                          noise_scale=0.667 * intensidad, noise_w_scale=0.8, volume=1.0, normalize_audio=True)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        voz.synthesize_wav(texto, w, syn_config=cfg)
    buf.seek(0)
    with wave.open(buf, "rb") as r:
        sr = r.getframerate()
        x = np.frombuffer(r.readframes(r.getnframes()), dtype="<i2").astype(float) / 32768.0
    return x, sr


def reverb(x, mezcla, cola, brillo, semilla):
    """Sala grande de piedra: cola de ruido que se apaga, oscurecida."""
    if mezcla <= 0:
        return x
    rng = np.random.default_rng(semilla)
    n = int(cola * SR)
    t = np.arange(n) / SR
    ir = rng.standard_normal(n) * np.exp(-6.9 * t / cola)
    ir[:int(0.012 * SR)] = 0   # pre-retardo: la sala está lejos
    ir = signal.sosfilt(signal.butter(2, brillo, "lowpass", fs=SR, output="sos"), ir)
    ir = signal.sosfilt(signal.butter(2, 250, "highpass", fs=SR, output="sos"), ir)
    ir /= np.sqrt(np.sum(ir ** 2))
    y = mezcla * signal.fftconvolve(x, ir)
    y[:len(x)] += x
    return y


def comprimir(x, umbral_db, razon):
    """Compresión suave por envolvente RMS (ataque 5 ms, relajación 120 ms)."""
    env = np.sqrt(signal.lfilter([1 - np.exp(-1 / (0.01 * SR))], [1, -np.exp(-1 / (0.01 * SR))], x ** 2) + 1e-12)
    db = 20 * np.log10(env)
    sobra = np.maximum(db - umbral_db, 0)
    ganancia = 10 ** (-(sobra - sobra / razon) / 20)
    g = signal.lfilter([1 - np.exp(-1 / (0.12 * SR))], [1, -np.exp(-1 / (0.12 * SR))], ganancia)
    return x * np.minimum(g, 1.0)


def realzar_graves(x, db):
    """Estante de graves (~180 Hz): voz con más cuerpo."""
    if not db:
        return x
    grave = signal.sosfilt(signal.butter(2, 180, "lowpass", fs=SR, output="sos"), x)
    return x + (10 ** (db / 20) - 1) * grave


def recortar(x, umbral_db=-42.0, margen_s=0.02, sr=22050):
    """Quita el silencio que Piper deja antes y después de la frase (deja un margen corto)."""
    env = np.abs(x)
    sobre = np.where(env > 10 ** (umbral_db / 20) * np.max(env))[0]
    if len(sobre) == 0:
        return x
    m = int(margen_s * sr)
    return x[max(sobre[0] - m, 0):min(sobre[-1] + m, len(x))]


def posproceso(x, sr, pp, factor_tono, intensidad, semilla):
    x = recortar(x, sr=sr)
    # a 44,1 kHz más lento: baja el tono (factor_tono = 2^(semitonos/12) < 1) y la duración la compensó Piper
    y = signal.resample_poly(x, 100, 50)                     # 22 050 → 44 100
    if sr != 22050:
        y = signal.resample(x, int(len(x) * SR / sr))
    n = int(len(y) / factor_tono)
    y = signal.resample(y, n)
    y = realzar_graves(y, pp.get("graves_db", 0))
    y = comprimir(y * (0.8 + 0.2 * intensidad), pp.get("compresion_umbral_db", -20), pp.get("compresion_razon", 3))
    y = np.concatenate([y, np.zeros(int(pp.get("silencio_final_s", 0.25) * SR))])
    y = reverb(y, pp.get("reverb", 0.2), pp.get("cola_s", 1.2), pp.get("sala_brillo_hz", 2600), semilla)
    y = signal.sosfilt(signal.butter(2, 40, "highpass", fs=SR, output="sos"), y)
    fin = int(0.08 * SR)
    y[-fin:] *= np.linspace(1, 0, fin)
    pico = np.max(np.abs(y)) + 1e-12
    return y * (10 ** (pp.get("pico_dbfs", -1.0) / 20) / pico)


def escribir(ruta, y):
    pcm = np.clip(np.round(y * 32767), -32768, 32767).astype("<i2")
    with wave.open(ruta, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def main():
    with open(os.path.join(AQUI, "frases.json"), encoding="utf-8") as f:
        datos = json.load(f)
    voces, pp, frases = datos["voces"], datos["posproceso"], datos["frases"]
    pedidas = set(a.lower() for a in sys.argv[1:])
    os.makedirs(SALIDA, exist_ok=True)
    factor_tono = 2 ** (pp.get("semitonos", 0) / 12.0)
    cargadas = {}
    lista = []
    total = 0
    for fr in frases:
        claves_voz = list(voces) if fr.get("voz", "*") == "*" else [fr["voz"]]
        for vid in claves_voz:
            v = voces[vid]
            archivo = "vox-%s-%s.wav" % (fr["clave"], vid) if fr.get("voz", "*") == "*" else "vox-%s.wav" % fr["clave"]
            lista.append(dict(clave=fr["clave"], texto=fr["texto"], grupo=fr.get("grupo", ""), voz=vid, archivo=archivo))
            if pedidas and fr["clave"].lower() not in pedidas:
                continue
            if v["modelo"] not in cargadas:
                cargadas[v["modelo"]] = PiperVoice.load(os.path.join(AQUI, "modelos", v["modelo"]))
            x, sr = sintetizar(cargadas[v["modelo"]], fr["texto"], v.get("hablante", 0), fr.get("velocidad", 1.0),
                               fr.get("intensidad", 1.0), factor_tono)
            y = posproceso(x, sr, pp, factor_tono, fr.get("intensidad", 1.0), zlib.crc32(archivo.encode()))
            escribir(os.path.join(SALIDA, archivo), y)
            total += 1
            print("%-32s %5d ms  %s" % (archivo, round(1000 * len(y) / SR), fr["texto"]))
    with open(os.path.join(AQUI, "voces_lista.js"), "w", encoding="utf-8") as f:
        f.write("// Generado por tools/voz/generar_voz.py: no editar a mano.\nwindow.TRIKA_VOCES = " +
                json.dumps(dict(voces=voces, posproceso=pp, muestras=lista), ensure_ascii=False, indent=1) + ";\n")
    print("muestras generadas:", total)


if __name__ == "__main__":
    main()
