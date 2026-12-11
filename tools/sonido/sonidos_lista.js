// Generado por tools/sonido/sounds.py: no editar a mano.
window.TRIKA_SONIDOS = {
 "base": "muestras/",
 "originales": "../../sounds/_original_ff8/",
 "musica": "../../sounds/bgm.mp3",
 "anterior": "muestras_v2/",
 "grupos": [
  "Interfaz",
  "Jugadas",
  "Combos",
  "Turno y cartas",
  "Inicio y fin de partida",
  "Opcional: elementos",
  "Cadena de bonos (nuevos)",
  "Suma de maná y alertas",
  "Bonos de maná (propios)",
  "Bonos raros"
 ],
 "sonidos": [
  {
   "clave": "SELECT",
   "archivo": "sfx-select.wav",
   "grupo": "Interfaz",
   "evento": "Mover el cursor, elegir carta o casilla, menús",
   "hoy": "SELECT",
   "hoyArchivo": "sound-select.wav",
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "Toque apagado, como una ficha de piedra; muy suave",
   "tieneAnterior": false,
   "ms": 45,
   "nivel": -8
  },
  {
   "clave": "BACK",
   "archivo": "sfx-back.wav",
   "grupo": "Interfaz",
   "evento": "Volver a la mano, cancelar",
   "hoy": "BACK",
   "hoyArchivo": "sound-back.wav",
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "Dos toques apagados que bajan",
   "tieneAnterior": false,
   "ms": 95,
   "nivel": -5
  },
  {
   "clave": "INVALID",
   "archivo": "sfx-invalid.wav",
   "grupo": "Interfaz",
   "evento": "Acción no permitida",
   "hoy": "INVALID",
   "hoyArchivo": "sound-invalid.wav",
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Golpe sordo y grave con dos notas pegadas",
   "tieneAnterior": true,
   "ms": 160,
   "nivel": -3
  },
  {
   "clave": "CARD",
   "archivo": "sfx-card.wav",
   "grupo": "Interfaz",
   "evento": "Cada carta repartida al empezar",
   "hoy": "CARD",
   "hoyArchivo": "sound-card.wav",
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "Roce corto de carta, sin nota",
   "tieneAnterior": false,
   "ms": 80,
   "nivel": -5
  },
  {
   "clave": "PLACE",
   "archivo": "sfx-place.wav",
   "grupo": "Jugadas",
   "evento": "Colocar una carta en el tablero",
   "hoy": "CARD",
   "hoyArchivo": "sound-card.wav",
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] La carta cae con peso sobre la losa; resuena un cuenco grave (Re3)",
   "tieneAnterior": true,
   "ms": 300,
   "nivel": 0
  },
  {
   "clave": "CAPTURE",
   "archivo": "sfx-capture.wav",
   "grupo": "Jugadas",
   "evento": "Capturas (la carta se voltea)",
   "hoy": "TURN",
   "hoyArchivo": "sound-turn.wav",
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Soplo del giro, golpe de tambor y choque de metal oscuro",
   "tieneAnterior": true,
   "ms": 420,
   "nivel": 0
  },
  {
   "clave": "LINE",
   "archivo": "sfx-line.wav",
   "grupo": "Jugadas",
   "evento": "Línea completada",
   "hoy": "SPECIAL",
   "hoyArchivo": "sound-special.wav",
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Tensión que sube, doble golpe de tambor y acorde de metales que estalla, con filo de acero",
   "tieneAnterior": true,
   "ms": 650,
   "nivel": 1
  },
  {
   "clave": "FULL",
   "archivo": "sfx-full.wav",
   "grupo": "Jugadas",
   "evento": "Tablero lleno",
   "hoy": "SPECIAL",
   "hoyArchivo": "sound-special.wav",
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Gran gong con tambor profundo, metales graves con séptima y platillo",
   "tieneAnterior": true,
   "ms": 1000,
   "nivel": 2
  },
  {
   "clave": "SACRIFICE",
   "archivo": "sfx-sacrifice.wav",
   "grupo": "Jugadas",
   "evento": "La carta entra al portal de Sacrificios",
   "hoy": "BACK",
   "hoyArchivo": "sound-back.wav",
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Tono y soplo que caen en espiral y un golpe grave al cerrarse",
   "tieneAnterior": true,
   "ms": 620,
   "nivel": 0
  },
  {
   "clave": "BANISH",
   "archivo": "sfx-banish.wav",
   "grupo": "Jugadas",
   "evento": "Destierro sin maná",
   "hoy": "BACK",
   "hoyArchivo": "sound-back.wav",
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Nota fría que se entrecorta y se deshace en polvo",
   "tieneAnterior": true,
   "ms": 480,
   "nivel": -3
  },
  {
   "clave": "DAMAGE",
   "archivo": "sfx-damage.wav",
   "grupo": "Jugadas",
   "evento": "Perder vida (número rojo sobre el orbe)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Tambor seco, chasquido y acorde grave disonante",
   "tieneAnterior": true,
   "ms": 450,
   "nivel": 0
  },
  {
   "clave": "MANA_GAIN",
   "archivo": "sfx-mana-gain.wav",
   "grupo": "Jugadas",
   "evento": "Ganar maná por combo o sacrificio",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Cuerdas que se abren y dos cuencos graves que suben una quinta",
   "tieneAnterior": true,
   "ms": 450,
   "nivel": -3
  },
  {
   "clave": "GRAVEYARD",
   "archivo": "sfx-graveyard.wav",
   "grupo": "Jugadas",
   "evento": "Las cartas llegan al cementerio",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[acero] Golpe blando y grave con polvo; muy discreto",
   "tieneAnterior": true,
   "ms": 300,
   "nivel": -4
  },
  {
   "clave": "ABILITY",
   "archivo": "sfx-ability.wav",
   "grupo": "Jugadas",
   "evento": "Se activa una habilidad (mensaje en el cuadro)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Crece «al revés» y se resuelve en una campana oscura con gong",
   "tieneAnterior": true,
   "ms": 600,
   "nivel": 0
  },
  {
   "clave": "PLUS",
   "archivo": "sfx-plus.wav",
   "grupo": "Combos",
   "evento": "Mensaje «Plus!» (línea de más de 3 cartas)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Segundo acorde de metales una quinta arriba, con golpe y filo: «¡más!»",
   "tieneAnterior": true,
   "ms": 600,
   "nivel": 1
  },
  {
   "clave": "ELEMENTAL",
   "archivo": "sfx-elemental.wav",
   "grupo": "Combos",
   "evento": "Mensaje «Elemental!»",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] El viento sube en remolino, el coro crece y todo estalla en un golpe",
   "tieneAnterior": true,
   "ms": 900,
   "nivel": 1
  },
  {
   "clave": "SUPER",
   "archivo": "sfx-super.wav",
   "grupo": "Combos",
   "evento": "Mensaje «Super!» (capturas)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Tres tambores rápidos, metales que trepan y estallan en un acorde alto con filo",
   "tieneAnterior": true,
   "ms": 850,
   "nivel": 1
  },
  {
   "clave": "COMBO",
   "archivo": "sfx-combo.wav",
   "grupo": "Combos",
   "evento": "Mensaje «Combo!» (varios bonos)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Redoble que se acelera y sube, gran golpe con gong, metales a pleno y platillo; un segundo golpe lo remata",
   "tieneAnterior": true,
   "ms": 1500,
   "nivel": 3
  },
  {
   "clave": "TURN_START",
   "archivo": "sfx-turn-start.wav",
   "grupo": "Turno y cartas",
   "evento": "Cambio de turno (el orbe cambia de lado)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Cuerdas huecas (Re, La, Re) que florecen y se apagan",
   "tieneAnterior": true,
   "ms": 450,
   "nivel": -3
  },
  {
   "clave": "DRAW",
   "archivo": "sfx-draw.wav",
   "grupo": "Turno y cartas",
   "evento": "Robar al inicio del turno",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "Roce de carta y un toque apagado al llegar a la mano",
   "tieneAnterior": false,
   "ms": 190,
   "nivel": -4
  },
  {
   "clave": "EXTRA_CARD",
   "archivo": "sfx-extra-card.wav",
   "grupo": "Turno y cartas",
   "evento": "Tomar la carta extra",
   "hoy": "SELECT",
   "hoyArchivo": "sound-select.wav",
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "Dos roces y dos toques apagados que suben",
   "tieneAnterior": false,
   "ms": 290,
   "nivel": -3
  },
  {
   "clave": "CRYSTAL",
   "archivo": "sfx-crystal.wav",
   "grupo": "Inicio y fin de partida",
   "evento": "El cristal gira y sortea quién inicia",
   "hoy": "START",
   "hoyArchivo": "sound-start.wav",
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Zumbido de cuenco que se frena 1 s, y golpe de cuenco y gong al señalar",
   "tieneAnterior": true,
   "ms": 1400,
   "nivel": 0
  },
  {
   "clave": "START",
   "archivo": "sfx-start.wav",
   "grupo": "Inicio y fin de partida",
   "evento": "Empieza la partida (el cristal ya eligió)",
   "hoy": "START",
   "hoyArchivo": "sound-start.wav",
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Tambor de guerra, gong y cuerdas graves en quintas",
   "tieneAnterior": true,
   "ms": 1000,
   "nivel": 1
  },
  {
   "clave": "WIN",
   "archivo": "sfx-win.wav",
   "grupo": "Inicio y fin de partida",
   "evento": "Victoria",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Timbales, cuerdas en suspenso que resuelven en Re mayor con gong, metales y platillo",
   "tieneAnterior": true,
   "ms": 2000,
   "nivel": 2
  },
  {
   "clave": "LOSE",
   "archivo": "sfx-lose.wav",
   "grupo": "Inicio y fin de partida",
   "evento": "Derrota",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Cuerdas en Re menor que se cierran, campana que dobla y bajo que se hunde",
   "tieneAnterior": true,
   "ms": 1800,
   "nivel": 1
  },
  {
   "clave": "TIE",
   "archivo": "sfx-tie.wav",
   "grupo": "Inicio y fin de partida",
   "evento": "Empate",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Quintas abiertas y dos cuencos: queda en suspenso",
   "tieneAnterior": true,
   "ms": 1200,
   "nivel": -1
  },
  {
   "clave": "ELEM_FUEGO",
   "archivo": "sfx-elem-fire.wav",
   "grupo": "Opcional: elementos",
   "evento": "Carta de Fuego en casilla de Fuego (+1)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo3] [acero] Llamarada corta que crepita",
   "tieneAnterior": true,
   "ms": 1000,
   "nivel": -4
  },
  {
   "clave": "ELEM_AGUA",
   "archivo": "sfx-elem-water.wav",
   "grupo": "Opcional: elementos",
   "evento": "Carta de Agua en casilla de Agua (+1)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo3] [acero] Gota grave, salpicadura y la onda que se aleja",
   "tieneAnterior": true,
   "ms": 420,
   "nivel": -4
  },
  {
   "clave": "ELEM_TIERRA",
   "archivo": "sfx-elem-earth.wav",
   "grupo": "Opcional: elementos",
   "evento": "Carta de Tierra en casilla de Tierra (+1)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo3] Retumbo grave con piedrecitas",
   "tieneAnterior": true,
   "ms": 700,
   "nivel": -4
  },
  {
   "clave": "ELEM_RAYO",
   "archivo": "sfx-elem-thunder.wav",
   "grupo": "Opcional: elementos",
   "evento": "Carta de Rayo en casilla de Rayo (+1)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo3] [acero] Chasquido eléctrico y trueno corto",
   "tieneAnterior": true,
   "ms": 600,
   "nivel": -4
  },
  {
   "clave": "ELEM_HIELO",
   "archivo": "sfx-elem-ice.wav",
   "grupo": "Opcional: elementos",
   "evento": "Carta de Hielo en casilla de Hielo (+1)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo3] [filo] [acero] El hielo cruje y quedan dos notas frías",
   "tieneAnterior": true,
   "ms": 450,
   "nivel": -4
  },
  {
   "clave": "ELEM_VIENTO",
   "archivo": "sfx-elem-wind.wav",
   "grupo": "Opcional: elementos",
   "evento": "Carta de Viento en casilla de Viento (+1)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo3] Ráfaga de aire que pasa",
   "tieneAnterior": true,
   "ms": 750,
   "nivel": -4
  },
  {
   "clave": "ELEM_VENENO",
   "archivo": "sfx-elem-poison.wav",
   "grupo": "Opcional: elementos",
   "evento": "Carta de Veneno en casilla de Veneno (+1)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo3] Siseo y borboteo grave y espeso",
   "tieneAnterior": true,
   "ms": 550,
   "nivel": -4
  },
  {
   "clave": "ELEM_BOSQUE",
   "archivo": "sfx-elem-forest.wav",
   "grupo": "Opcional: elementos",
   "evento": "Carta de Bosque en casilla de Bosque (+1)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo3] [filo] [acero] Dos golpes de madera y hojas",
   "tieneAnterior": true,
   "ms": 600,
   "nivel": -4
  },
  {
   "clave": "ELEM_MISMATCH",
   "archivo": "sfx-elem-mismatch.wav",
   "grupo": "Opcional: elementos",
   "evento": "Carta en casilla de otro elemento (−1)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "Golpe apagado que cae de tono",
   "tieneAnterior": false,
   "ms": 180,
   "nivel": -5
  },
  {
   "clave": "CHAIN_FINALE",
   "archivo": "sfx-chain-finale.wav",
   "grupo": "Cadena de bonos (nuevos)",
   "evento": "Remate de una cadena de 4 o más bonos, o ¡COMBO! grande",
   "hoy": "COMBO",
   "hoyArchivo": "sfx-combo.wav",
   "hoyPropio": true,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Redoble que sube, impacto con gong grave y trémolo, metales con mordida y coro oscuro que se alza en la cola larga",
   "tieneAnterior": true,
   "ms": 2400,
   "nivel": 3
  },
  {
   "clave": "LIGHTNING",
   "archivo": "sfx-lightning.wav",
   "grupo": "Cadena de bonos (nuevos)",
   "evento": "Rayos entre las cartas y el orbe de maná (desde el nivel 3 de cadena)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo3] [filo] [acero] Crujido eléctrico: chasquidos de ruido filtrado que se espacian, zumbido que cae y retumbo leve",
   "tieneAnterior": true,
   "ms": 750,
   "nivel": 0
  },
  {
   "clave": "TALLY_1",
   "archivo": "sfx-tally-1.wav",
   "grupo": "Suma de maná y alertas",
   "evento": "Suma de maná: paso 1 de 8 (cada sumando)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Ficha de piedra y cuenco con filo; nota Re4 de la escala ascendente",
   "tieneAnterior": true,
   "ms": 250,
   "nivel": -4.0
  },
  {
   "clave": "TALLY_2",
   "archivo": "sfx-tally-2.wav",
   "grupo": "Suma de maná y alertas",
   "evento": "Suma de maná: paso 2 de 8 (cada sumando)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Ficha de piedra y cuenco con filo; nota Mi4 de la escala ascendente",
   "tieneAnterior": true,
   "ms": 250,
   "nivel": -3.5
  },
  {
   "clave": "TALLY_3",
   "archivo": "sfx-tally-3.wav",
   "grupo": "Suma de maná y alertas",
   "evento": "Suma de maná: paso 3 de 8 (cada sumando)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Ficha de piedra y cuenco con filo; nota Sol4 de la escala ascendente",
   "tieneAnterior": true,
   "ms": 250,
   "nivel": -3.0
  },
  {
   "clave": "TALLY_4",
   "archivo": "sfx-tally-4.wav",
   "grupo": "Suma de maná y alertas",
   "evento": "Suma de maná: paso 4 de 8 (cada sumando)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Ficha de piedra y cuenco con filo; nota La4 de la escala ascendente",
   "tieneAnterior": true,
   "ms": 250,
   "nivel": -2.5
  },
  {
   "clave": "TALLY_5",
   "archivo": "sfx-tally-5.wav",
   "grupo": "Suma de maná y alertas",
   "evento": "Suma de maná: paso 5 de 8 (cada sumando)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Ficha de piedra y cuenco con filo; nota Do5 de la escala ascendente",
   "tieneAnterior": true,
   "ms": 250,
   "nivel": -2.0
  },
  {
   "clave": "TALLY_6",
   "archivo": "sfx-tally-6.wav",
   "grupo": "Suma de maná y alertas",
   "evento": "Suma de maná: paso 6 de 8 (cada sumando)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Ficha de piedra y cuenco con filo; nota Re5 de la escala ascendente",
   "tieneAnterior": true,
   "ms": 250,
   "nivel": -1.5
  },
  {
   "clave": "TALLY_7",
   "archivo": "sfx-tally-7.wav",
   "grupo": "Suma de maná y alertas",
   "evento": "Suma de maná: paso 7 de 8 (cada sumando)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Ficha de piedra y cuenco con filo; nota Mi5 de la escala ascendente",
   "tieneAnterior": true,
   "ms": 250,
   "nivel": -1.0
  },
  {
   "clave": "TALLY_8",
   "archivo": "sfx-tally-8.wav",
   "grupo": "Suma de maná y alertas",
   "evento": "Suma de maná: paso 8 de 8 (cada sumando)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Ficha de piedra y cuenco con filo; nota Sol5 de la escala ascendente",
   "tieneAnterior": true,
   "ms": 250,
   "nivel": -0.5
  },
  {
   "clave": "TALLY_TOTAL",
   "archivo": "sfx-tally-total.wav",
   "grupo": "Suma de maná y alertas",
   "evento": "El total de la suma golpea",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Subida corta, tambor grave, metales en Re y La, filo, platillo y cling de cuenco agudo",
   "tieneAnterior": true,
   "ms": 900,
   "nivel": 2
  },
  {
   "clave": "MANA_FLY",
   "archivo": "sfx-mana-fly.wav",
   "grupo": "Suma de maná y alertas",
   "evento": "El total vuela al orbe de maná",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Soplo que sube con un tono cristalino que sube una quinta; termina abierto",
   "tieneAnterior": true,
   "ms": 350,
   "nivel": -5
  },
  {
   "clave": "HEARTBEAT",
   "archivo": "sfx-heartbeat.wav",
   "grupo": "Suma de maná y alertas",
   "evento": "Vida crítica: latido (se repite)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo3] Latido doble grave «lub-dub», muy suave",
   "tieneAnterior": true,
   "ms": 450,
   "nivel": -3
  },
  {
   "clave": "COUNTER_TICK_1",
   "archivo": "sfx-counter-tick-1.wav",
   "grupo": "Cadena de bonos (nuevos)",
   "evento": "Cada subida del contador «+N MANÁ» (variante 1 de 3)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Toque de madera grave y corto con cuerpo de cuenco; suave",
   "tieneAnterior": true,
   "ms": 70,
   "nivel": -11
  },
  {
   "clave": "COUNTER_TICK_2",
   "archivo": "sfx-counter-tick-2.wav",
   "grupo": "Cadena de bonos (nuevos)",
   "evento": "Cada subida del contador «+N MANÁ» (variante 2 de 3)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Toque de madera grave y corto con cuerpo de cuenco; suave",
   "tieneAnterior": true,
   "ms": 70,
   "nivel": -11
  },
  {
   "clave": "COUNTER_TICK_3",
   "archivo": "sfx-counter-tick-3.wav",
   "grupo": "Cadena de bonos (nuevos)",
   "evento": "Cada subida del contador «+N MANÁ» (variante 3 de 3)",
   "hoy": null,
   "hoyArchivo": null,
   "hoyPropio": false,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Toque de madera grave y corto con cuerpo de cuenco; suave",
   "tieneAnterior": true,
   "ms": 70,
   "nivel": -11
  },
  {
   "clave": "CHAIN_SHIMMER_1",
   "archivo": "sfx-chain-shimmer-1.wav",
   "grupo": "Cadena de bonos (nuevos)",
   "evento": "Capa de la cadena en el nivel 1 (la pide desde el 4)",
   "hoy": "MANA_GAIN",
   "hoyArchivo": "sfx-mana-gain.wav",
   "hoyPropio": true,
   "hoyTono": 7,
   "timbre": "[filo] [acero] Brillo grave que sube despacio: coro oscuro, sub y cuencos que laten; nota 1 de la escala",
   "tieneAnterior": true,
   "ms": 650,
   "nivel": -2.75
  },
  {
   "clave": "CHAIN_SHIMMER_2",
   "archivo": "sfx-chain-shimmer-2.wav",
   "grupo": "Cadena de bonos (nuevos)",
   "evento": "Capa de la cadena en el nivel 2 (la pide desde el 4)",
   "hoy": "MANA_GAIN",
   "hoyArchivo": "sfx-mana-gain.wav",
   "hoyPropio": true,
   "hoyTono": 8,
   "timbre": "[filo] [acero] Brillo grave que sube despacio: coro oscuro, sub y cuencos que laten; nota 2 de la escala",
   "tieneAnterior": true,
   "ms": 700,
   "nivel": -2.5
  },
  {
   "clave": "CHAIN_SHIMMER_3",
   "archivo": "sfx-chain-shimmer-3.wav",
   "grupo": "Cadena de bonos (nuevos)",
   "evento": "Capa de la cadena en el nivel 3 (la pide desde el 4)",
   "hoy": "MANA_GAIN",
   "hoyArchivo": "sfx-mana-gain.wav",
   "hoyPropio": true,
   "hoyTono": 9,
   "timbre": "[filo] [acero] Brillo grave que sube despacio: coro oscuro, sub y cuencos que laten; nota 3 de la escala",
   "tieneAnterior": true,
   "ms": 750,
   "nivel": -2.25
  },
  {
   "clave": "CHAIN_SHIMMER_4",
   "archivo": "sfx-chain-shimmer-4.wav",
   "grupo": "Cadena de bonos (nuevos)",
   "evento": "Capa de la cadena en el nivel 4 (la pide desde el 4)",
   "hoy": "MANA_GAIN",
   "hoyArchivo": "sfx-mana-gain.wav",
   "hoyPropio": true,
   "hoyTono": 10,
   "timbre": "[filo] [acero] Brillo grave que sube despacio: coro oscuro, sub y cuencos que laten; nota 4 de la escala",
   "tieneAnterior": true,
   "ms": 800,
   "nivel": -2.0
  },
  {
   "clave": "CHAIN_SHIMMER_5",
   "archivo": "sfx-chain-shimmer-5.wav",
   "grupo": "Cadena de bonos (nuevos)",
   "evento": "Capa de la cadena en el nivel 5 (la pide desde el 4)",
   "hoy": "MANA_GAIN",
   "hoyArchivo": "sfx-mana-gain.wav",
   "hoyPropio": true,
   "hoyTono": 11,
   "timbre": "[filo] [acero] Brillo grave que sube despacio: coro oscuro, sub y cuencos que laten; nota 5 de la escala",
   "tieneAnterior": true,
   "ms": 850,
   "nivel": -1.75
  },
  {
   "clave": "CHAIN_SHIMMER_6",
   "archivo": "sfx-chain-shimmer-6.wav",
   "grupo": "Cadena de bonos (nuevos)",
   "evento": "Capa de la cadena en el nivel 6 (la pide desde el 4)",
   "hoy": "MANA_GAIN",
   "hoyArchivo": "sfx-mana-gain.wav",
   "hoyPropio": true,
   "hoyTono": 12,
   "timbre": "[filo] [acero] Brillo grave que sube despacio: coro oscuro, sub y cuencos que laten; nota 6 de la escala",
   "tieneAnterior": true,
   "ms": 900,
   "nivel": -1.5
  },
  {
   "clave": "CHAIN_SHIMMER_7",
   "archivo": "sfx-chain-shimmer-7.wav",
   "grupo": "Cadena de bonos (nuevos)",
   "evento": "Capa de la cadena en el nivel 7 (la pide desde el 4)",
   "hoy": "MANA_GAIN",
   "hoyArchivo": "sfx-mana-gain.wav",
   "hoyPropio": true,
   "hoyTono": 13,
   "timbre": "[filo] [acero] Brillo grave que sube despacio: coro oscuro, sub y cuencos que laten; nota 7 de la escala",
   "tieneAnterior": true,
   "ms": 950,
   "nivel": -1.25
  },
  {
   "clave": "CHAIN_SHIMMER_8",
   "archivo": "sfx-chain-shimmer-8.wav",
   "grupo": "Cadena de bonos (nuevos)",
   "evento": "Capa de la cadena en el nivel 8 (la pide desde el 4)",
   "hoy": "MANA_GAIN",
   "hoyArchivo": "sfx-mana-gain.wav",
   "hoyPropio": true,
   "hoyTono": 14,
   "timbre": "[filo] [acero] Brillo grave que sube despacio: coro oscuro, sub y cuencos que laten; nota 8 de la escala",
   "tieneAnterior": true,
   "ms": 1000,
   "nivel": -1.0
  },
  {
   "clave": "BONUS_NEXO",
   "archivo": "sfx-bonus-nexo.wav",
   "grupo": "Bonos de maná (propios)",
   "evento": "¡NEXO! (casilla Nexo): pequeño",
   "hoy": "MANA_GAIN",
   "hoyArchivo": "sfx-mana-gain.wav",
   "hoyPropio": true,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Dos golpes de piedra (Re2 y La2) que encajan y un cuenco grave que sostiene: anclaje",
   "tieneAnterior": true,
   "ms": 950,
   "nivel": 0
  },
  {
   "clave": "BONUS_TEMPLANZA",
   "archivo": "sfx-bonus-templanza.wav",
   "grupo": "Bonos de maná (propios)",
   "evento": "¡BONUS! (identificador TEMPLANZA: turno sin acciones de maná): pequeño",
   "hoy": "MANA_GAIN",
   "hoyArchivo": "sfx-mana-gain.wav",
   "hoyPropio": true,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Inhalación suave y cuenco grave (La3 con su quinta) que se apaga despacio: sereno",
   "tieneAnterior": true,
   "ms": 800,
   "nivel": -4
  },
  {
   "clave": "BONUS_FURIA",
   "archivo": "sfx-bonus-furia.wav",
   "grupo": "Bonos de maná (propios)",
   "evento": "¡FURIA! (maná por el daño recibido): pequeño pero con peso",
   "hoy": "MANA_GAIN",
   "hoyArchivo": "sfx-mana-gain.wav",
   "hoyPropio": true,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Golpe sordo de tambor y un gruñido grave que sube y se abre",
   "tieneAnterior": true,
   "ms": 700,
   "nivel": 0
  },
  {
   "clave": "BONUS_EXHUMAR",
   "archivo": "sfx-bonus-exhumar.wav",
   "grupo": "Bonos de maná (propios)",
   "evento": "¡EXHUMAR! (sacrificar del cementerio): pequeño",
   "hoy": "GRAVEYARD",
   "hoyArchivo": "sfx-graveyard.wav",
   "hoyPropio": true,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Tierra removida con piedrecitas, retumbo que sube desde el fondo y golpe hueco con dos ecos graves",
   "tieneAnterior": true,
   "ms": 800,
   "nivel": -2
  },
  {
   "clave": "BONUS_OFRENDA",
   "archivo": "sfx-bonus-ofrenda.wav",
   "grupo": "Bonos de maná (propios)",
   "evento": "¡OFRENDA! (carta del mazo al Destierro): pequeño",
   "hoy": "BANISH",
   "hoyArchivo": "sfx-banish.wav",
   "hoyPropio": true,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Aliento que se desvanece con una nota fina y, al final, un sello: golpe blando, madera grave y cuenco",
   "tieneAnterior": true,
   "ms": 750,
   "nivel": -3
  },
  {
   "clave": "BONUS_PRISMA",
   "archivo": "sfx-bonus-prisma.wav",
   "grupo": "Bonos de maná (propios)",
   "evento": "¡PRISMA! (ELEMENTAL nivel 1: todos distintos)",
   "hoy": "ELEMENTAL",
   "hoyArchivo": "sfx-elemental.wav",
   "hoyPropio": true,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Arpegio de tres notas oscuras de timbre distinto (cuenco, copa y campana) que se funden en un colchón",
   "tieneAnterior": true,
   "ms": 700,
   "nivel": -1
  },
  {
   "clave": "BONUS_AFINIDAD",
   "archivo": "sfx-bonus-afinidad.wav",
   "grupo": "Bonos de maná (propios)",
   "evento": "¡AFINIDAD! (ELEMENTAL nivel 2: ≥2 iguales)",
   "hoy": "ELEMENTAL",
   "hoyArchivo": "sfx-elemental.wav",
   "hoyPropio": true,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Dos voces que parten de notas distintas y se encuentran en el mismo La3; laten en unísono y florecen con gong grave",
   "tieneAnterior": true,
   "ms": 900,
   "nivel": 0
  },
  {
   "clave": "BONUS_DOMINIO",
   "archivo": "sfx-bonus-dominio.wav",
   "grupo": "Bonos de maná (propios)",
   "evento": "¡DOMINIO! (captura con un lado A; desactivado por defecto)",
   "hoy": "PLUS",
   "hoyArchivo": "sfx-plus.wav",
   "hoyPropio": true,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Acorde de autoridad en dos golpes: metales graves en quintas abiertas, tambor y gong",
   "tieneAnterior": true,
   "ms": 950,
   "nivel": 0
  },
  {
   "clave": "BONUS_MATAGIGANTES",
   "archivo": "sfx-bonus-matagigantes.wav",
   "grupo": "Bonos de maná (propios)",
   "evento": "¡MATAGIGANTES! (captura de nivel mayor; desactivado por defecto)",
   "hoy": "SUPER",
   "hoyArchivo": "sfx-super.wav",
   "hoyPropio": true,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Tono grave que se desploma, impacto con tambor profundo y gong, escombros y un segundo golpe al asentarse",
   "tieneAnterior": true,
   "ms": 1050,
   "nivel": 1
  },
  {
   "clave": "BONUS_ULTRA",
   "archivo": "sfx-bonus-ultra.wav",
   "grupo": "Bonos de maná (propios)",
   "evento": "¡ULTRA! (línea de borde a borde): grande",
   "hoy": "COMBO",
   "hoyArchivo": "sfx-combo.wav",
   "hoyPropio": true,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Barrido de Re2 a Re5 que cruza todo el espectro, gran golpe con gong y metales anchos y barrido de regreso en la cola",
   "tieneAnterior": true,
   "ms": 1200,
   "nivel": 2
  },
  {
   "clave": "BONUS_HUMILLACION",
   "archivo": "sfx-bonus-humillacion.wav",
   "grupo": "Bonos de maná (propios)",
   "evento": "¡HUMILLACIÓN! (captura con un lado 1): grande",
   "hoy": "COMBO",
   "hoyArchivo": "sfx-combo.wav",
   "hoyPropio": true,
   "hoyTono": 0,
   "timbre": "[acero] Cuatro «jas» graves y secos que bajan y se espacian, golpe seco y derrumbe",
   "tieneAnterior": true,
   "ms": 1000,
   "nivel": 1
  },
  {
   "clave": "RARE_REVEAL",
   "archivo": "sfx-rare-reveal.wav",
   "grupo": "Bonos raros",
   "evento": "Bono RARO (DOMINIO, HUMILLACIÓN, MATAGIGANTES, PLUS ×2): antes de su sonido",
   "hoy": "LIGHTNING",
   "hoyArchivo": "sfx-lightning.wav",
   "hoyPropio": true,
   "hoyTono": 0,
   "timbre": "[filo3] [filo] [acero] El aire se recoge con un coro oscuro, un vacío y el golpe: tambor profundo, gong, acorde de coro y metales y cuencos graves que laten",
   "tieneAnterior": true,
   "ms": 1800,
   "nivel": 1
  },
  {
   "clave": "LEGENDARY_REVEAL",
   "archivo": "sfx-legendary-reveal.wav",
   "grupo": "Bonos raros",
   "evento": "Bono LEGENDARIO (ELEMENTAL puro, ULTRA, PLUS ×3, COMBO grande): antes de su sonido",
   "hoy": "CHAIN_FINALE",
   "hoyArchivo": "sfx-chain-finale.wav",
   "hoyPropio": true,
   "hoyTono": 0,
   "timbre": "[filo] [acero] Dos latidos, subida larga con redoble, gran impacto con gong y trémolo, metales con mordida y coro que se abre en la cola",
   "tieneAnterior": true,
   "ms": 2900,
   "nivel": 3
  }
 ],
 "secuencias": [
  {
   "nombre": "Secuencia de jugada",
   "nota": "colocar → captura → línea → PLUS → maná → daño",
   "pasos": [
    [
     "PLACE",
     0
    ],
    [
     "CAPTURE",
     600
    ],
    [
     "LINE",
     1200
    ],
    [
     "PLUS",
     1395
    ],
    [
     "MANA_GAIN",
     1950
    ],
    [
     "DAMAGE",
     2500
    ]
   ]
  },
  {
   "nombre": "La misma jugada con los tiempos del juego",
   "nota": "el daño llega antes que el maná, y entre ambos caen las cartas al cementerio",
   "pasos": [
    [
     "PLACE",
     0
    ],
    [
     "CAPTURE",
     600
    ],
    [
     "LINE",
     1200
    ],
    [
     "PLUS",
     1395
    ],
    [
     "DAMAGE",
     1815
    ],
    [
     "GRAVEYARD",
     2185
    ],
    [
     "MANA_GAIN",
     2350
    ]
   ]
  },
  {
   "nombre": "Cadena de combos",
   "nota": "los mensajes salen cada 850 ms: Línea/Plus → Elemental → Super → Combo",
   "pasos": [
    [
     "LINE",
     0
    ],
    [
     "PLUS",
     195
    ],
    [
     "ELEMENTAL",
     850
    ],
    [
     "SUPER",
     1700
    ],
    [
     "COMBO",
     2550
    ]
   ]
  },
  {
   "nombre": "Cadena de bonos con los sonidos nuevos",
   "nota": "SUPER → PLUS (nivel 2, ticks del contador) → ELEMENTAL (nivel 3: rayos; capa shimmer del 4 en adelante) → remate",
   "pasos": [
    [
     "SUPER",
     0
    ],
    [
     "COUNTER_TICK_1",
     350
    ],
    [
     "PLUS",
     700
    ],
    [
     "COUNTER_TICK_2",
     1000
    ],
    [
     "COUNTER_TICK_3",
     1045
    ],
    [
     "ELEMENTAL",
     1400
    ],
    [
     "LIGHTNING",
     1420
    ],
    [
     "COUNTER_TICK_1",
     1700
    ],
    [
     "COUNTER_TICK_2",
     1745
    ],
    [
     "COMBO",
     2050
    ],
    [
     "LIGHTNING",
     2070
    ],
    [
     "CHAIN_SHIMMER_4",
     2090
    ],
    [
     "CHAIN_FINALE",
     3000
    ]
   ]
  },
  {
   "nombre": "Bonos propios: pequeños y medianos",
   "nota": "NEXO → TEMPLANZA → FURIA → EXHUMAR → OFRENDA (cada uno con su sonido; en el juego suben un semitono por nivel de cadena)",
   "pasos": [
    [
     "BONUS_NEXO",
     0
    ],
    [
     "BONUS_TEMPLANZA",
     850
    ],
    [
     "BONUS_FURIA",
     1900
    ],
    [
     "BONUS_EXHUMAR",
     2850
    ],
    [
     "BONUS_OFRENDA",
     3800
    ]
   ]
  },
  {
   "nombre": "Bonos propios: de línea y captura",
   "nota": "PRISMA → AFINIDAD → ELEMENTAL (nivel 3, el de siempre) → DOMINIO → MATAGIGANTES → HUMILLACIÓN → ULTRA",
   "pasos": [
    [
     "BONUS_PRISMA",
     0
    ],
    [
     "BONUS_AFINIDAD",
     850
    ],
    [
     "ELEMENTAL",
     1850
    ],
    [
     "BONUS_DOMINIO",
     2850
    ],
    [
     "BONUS_MATAGIGANTES",
     3850
    ],
    [
     "BONUS_HUMILLACION",
     4950
    ],
    [
     "BONUS_ULTRA",
     6050
    ]
   ]
  },
  {
   "nombre": "Inicio de partida",
   "nota": "13 cartas repartidas → el cristal gira → empieza",
   "pasos": [
    [
     "CARD",
     0
    ],
    [
     "CARD",
     200
    ],
    [
     "CARD",
     400
    ],
    [
     "CARD",
     600
    ],
    [
     "CARD",
     800
    ],
    [
     "CARD",
     1000
    ],
    [
     "CARD",
     1200
    ],
    [
     "CARD",
     1400
    ],
    [
     "CARD",
     1600
    ],
    [
     "CARD",
     1800
    ],
    [
     "CARD",
     2000
    ],
    [
     "CARD",
     2200
    ],
    [
     "CARD",
     2400
    ],
    [
     "CRYSTAL",
     2600
    ],
    [
     "START",
     4100
    ]
   ]
  },
  {
   "nombre": "Un turno",
   "nota": "cambio de turno → robo → mover el cursor → colocar en casilla afín",
   "pasos": [
    [
     "TURN_START",
     0
    ],
    [
     "DRAW",
     180
    ],
    [
     "SELECT",
     900
    ],
    [
     "SELECT",
     1080
    ],
    [
     "SELECT",
     1260
    ],
    [
     "PLACE",
     1700
    ],
    [
     "ELEM_AGUA",
     1700
    ]
   ]
  },
  {
   "nombre": "Sacrificio",
   "nota": "la carta entra al portal → llega el maná",
   "pasos": [
    [
     "SACRIFICE",
     0
    ],
    [
     "MANA_GAIN",
     620
    ]
   ]
  },
  {
   "nombre": "Suma de maná (estilo Balatro)",
   "nota": "cuatro pasos que suben → el total golpea → vuela al orbe → llega el maná",
   "pasos": [
    [
     "TALLY_1",
     0
    ],
    [
     "TALLY_2",
     380
    ],
    [
     "TALLY_3",
     760
    ],
    [
     "TALLY_4",
     1140
    ],
    [
     "TALLY_TOTAL",
     1600
    ],
    [
     "MANA_FLY",
     2150
    ],
    [
     "MANA_GAIN",
     2480
    ]
   ]
  },
  {
   "nombre": "Vida crítica",
   "nota": "latido cada 700 ms, 4 veces, y luego cada 450 ms, 4 veces",
   "pasos": [
    [
     "HEARTBEAT",
     0
    ],
    [
     "HEARTBEAT",
     700
    ],
    [
     "HEARTBEAT",
     1400
    ],
    [
     "HEARTBEAT",
     2100
    ],
    [
     "HEARTBEAT",
     2800
    ],
    [
     "HEARTBEAT",
     3250
    ],
    [
     "HEARTBEAT",
     3700
    ],
    [
     "HEARTBEAT",
     4150
    ]
   ]
  }
 ]
};
