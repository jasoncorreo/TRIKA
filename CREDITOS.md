# Créditos

TRIKA es un juego de cartas de estrategia de Yei. El código de reglas, la IA, los efectos y la mayor parte del arte y el sonido son propios y se generan por código.

## Base de código

| Recurso | Autor | Licencia | Origen |
|---|---|---|---|
| triple-triad-html5 (base del prototipo; TRIKA es un fork) | Jeffrey Han (@itdelatrisu) | GNU GPL v3 (ver `LICENSE`) | https://github.com/itdelatrisu/triple-triad-html5 |

## Bibliotecas (`js/lib/`)

| Recurso | Autor | Licencia | Origen |
|---|---|---|---|
| jaws.js (motor de juego para canvas) | Ippa Lundgren | LGPL v3 (PENDIENTE: confirmar en la cabecera del archivo) | https://github.com/ippa/jaws |
| jaws_extend.js (extensiones de jaws) | PENDIENTE (probablemente Jeffrey Han, del fork) | PENDIENTE (probablemente GPL v3, como el fork) | triple-triad-html5 |
| PeerJS 1.5.4 (`js/red/peerjs.min.js`; juego en red, solo se carga al elegir «En red») | Michelle Bu y Eric Zhang | MIT (`js/red/LICENCIA_peerjs.txt`) | https://peerjs.com |
| howler.js (audio) | James Simpson (GoldFire Studios) | MIT (PENDIENTE: confirmar en la cabecera del archivo) | https://howlerjs.com |

## Fuentes tipográficas

| Recurso | Autor | Licencia | Uso |
|---|---|---|---|
| Open Sans Light (`fonts/opensans-light-webfont.woff`) | Steve Matteson (Ascender / Google) | Apache License 2.0 | Textos del juego |
| Liberation Serif (`tools/arte/fuentes/`) | Red Hat | SIL Open Font License 1.1 (`LICENCIA_Liberation_OFL.txt`) | Solo herramientas: textos de bonos y de línea dibujados en imágenes |

## Música

| Archivo | Pista | Autor | Licencia | Origen |
|---|---|---|---|---|
| `sounds/musica/bgm1.wav` | Determined Pursuit | Emma_MA | CC0 | https://opengameart.org/content/determined-pursuit-epic-orchestra-loop |
| `sounds/musica/bgm2.mp3` | Evil Awaits | bosslevelaudio | CC0 (elegida entre las licencias que ofrece) | https://opengameart.org/content/evil-awaits |
| `sounds/musica/bgm3.*` | (pista propia) | Yei, autor del juego | Propia | Compuesta por el autor del juego |
| `sounds/musica/bgm4.mp3` | Battle Theme A | cynicmusic | CC0 | https://opengameart.org/content/battle-theme-a |
| `sounds/musica/bgm5.mp3` | Final Stand | iamoneabe | CC0 | https://opengameart.org/content/final-stand |
| `sounds/musica/bgm6.ogg` | War Theme (ver. 2) | Spring Spring | CC0 | https://opengameart.org/content/war-theme |
| `sounds/musica/bgm7.mp3` | Arcanum | vitalezzz | CC0 | https://opengameart.org/content/arcanum |
| `sounds/musica/intensa1.wav` | Epic Boss Battle | Juhani Junkala (SubspaceAudio) | CC0 | https://opengameart.org/content/boss-battle-music |
| `sounds/musica/intensa2.ogg` | The Final Battle | skrjablin | CC0 | https://opengameart.org/content/the-final-battle |
| `sounds/musica/intensa3.wav` | Massive Battle | Eldritch Grim | CC0 | https://opengameart.org/content/massive-battle |
| `sounds/musica/menu1.mp3` | A New Town | cynicmusic (The Cynic Project) | CC0 | https://opengameart.org/content/a-new-town-rpg-theme |
| `sounds/musica/victoria1.mp3` | Medieval Victory Theme | RandomMind | CC0 | https://opengameart.org/content/medieval-victory-theme |
| `sounds/musica/victoria2.mp3` | Victory Theme for RPG | cynicmusic | CC0 | https://opengameart.org/content/victory-theme-for-rpg |
| `sounds/musica/derrota1.mp3` | Medieval Defeat Theme | RandomMind | CC0 | https://opengameart.org/content/medieval-defeat-theme |
| `sounds/musica/derrota2.mp3` | Gladiator's Lament | Sorth | CC0 | https://opengameart.org/content/gladiators-lament-epic-tragic-music |

Las pistas de partida (`bgm1`... `bgm7`) se alternan: cada partida empieza con una distinta de la anterior y cambia cada ~3 minutos; con poca vida suenan las intensas (`intensa1`... `intensa3`) y al terminar, una de victoria o de derrota. Licencias CC0 comprobadas en cada ficha el 11-dic-2026. `menu1` suena en los menús.

## Efectos de sonido

Todos los efectos `sounds/sfx-*.wav` son propios, generados con `tools/sonido/sounds.py`. Uno usa una grabación libre:

| Archivo fuente | Autor | Licencia | Origen | Uso |
|---|---|---|---|---|
| `tools/sonido/fuentes_cc0/fire-1.wav` | AntumDeluge | CC0 | https://opengameart.org/content/fire-crackling | Elemento Fuego (`sfx-elem-fire.wav`) |

## Material propio

El cursor, el dorso de carta, la cara por defecto, el tablero, las animaciones de elementos, cristal, orbe y portal, el favicon, los textos de bonos y todos los efectos de sonido se generan por código en `tools/`. El fondo, el marco por nivel, los valores, los iconos (SVG) y el texto de resultado se dibujan por código. La música de partida son las pistas de la tabla «Música» (CC0 y una propia).

Final Fantasy y Triple Triad son marcas de Square Enix. TRIKA no está afiliado ni respaldado por Square Enix.
