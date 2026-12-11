# Voces de Piper candidatas para el narrador de TRIKA

Origen: repositorio oficial de voces de Piper, `rhasspy/piper-voices` en Hugging Face (descargadas el 25-nov-2026).
Los modelos (`.onnx` y `.onnx.json`) y su ficha (`MODEL_CARD`) están en `tools/voz/modelos/`, que no va al repositorio (`.gitignore`).
Ninguna es la voz de un personaje ni una clonación de voz: son voces sintéticas entrenadas con corpus de lectura publicados.

| Voz (clave en frases.json) | Modelo | País | Voz | Calidad | Licencia del corpus (MODEL_CARD) | Uso comercial |
|---|---|---|---|---|---|---|
| `davefx` | `es_ES-davefx-medium` | España | masculina | medium, 22 050 Hz | **CC0** (dominio público; corpus de OHF-Voice/voice-datasets). Afinada desde la base `rdh` (nl_BE, CC0) | Sí, sin condiciones |
| `sharvardF` | `es_ES-sharvard-medium`, hablante 1 («F») | España | femenina (el modelo trae también una voz masculina, hablante 0) | medium, 22 050 Hz | **CC BY 3.0** (Sharvard, Universidad de Edimburgo). Afinada desde la base `hifi_tts_92` (Hi-Fi TTS, CC BY 4.0) | Sí, **con atribución**: citar el corpus Sharvard (CC BY 3.0) y Hi-Fi TTS (CC BY 4.0) en los créditos |
| `ald` | `es_MX-ald-medium` | México | masculina | medium, 22 050 Hz | **Unlicense** (dominio público; corpus de rmcpantoja). Afinada desde la base `rdh` (CC0) | Sí, sin condiciones |

Descartadas:
- `es_MX-claude-high` (México, high, apache-2.0): la ficha solo remite a un Space de Hugging Face sin describir el corpus ni la persona grabada; origen no verificable.
- `es_ES-carlfm-x_low`, `es_ES-mls_10246-low`, `es_ES-mls_9972-low`, `es_MX-ald-x_low`: calidad por debajo de «medium».

El programa Piper (`piper-tts`, instalado en `tools/voz/.venv`) es de OHF-Voice; su licencia es independiente de las voces y solo se usa
como herramienta para generar los WAV (no se distribuye con el juego).
