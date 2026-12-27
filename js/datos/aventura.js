"use strict";

/**
 * AVENTURA, los dos niveles del mapa (25-dic-2026; plan: docs/AVENTURA_PLAN.md). Lógica: js/juego/aventura.js; pantalla: js/interfaz/mapa.js.
 *   Game.AVENTURA            nivel 1, el mundo. Un lugar con `region` abre su propio grafo.
 *   Game.AVENTURA_REGIONES   nivel 2: Umbra (Bosque, capítulos 1 a 5) y Ferrum (Rayo, capítulos 6 a 9).
 * En todo el juego un lugar del mundo se nombra por su id ("agua") y uno de región por "umbra/molen".
 *   NODOS  x, y en píxeles del mapa (ANCHO x ALTO) | tipo: pueblo, capitulo, opcional, secreto, salida, jefe, final, rival, copa, expedicion (estos dos: varios duelos seguidos con pase, Game.Actividades) | npc: id de Game.NPCS ("paso_*" = invocador
 *          de paso, según avance) | duelos: varios seguidos | npcSegunMano | practica: rival de práctica | escena: id de Game.ESCENAS | tienda | carta: id de
 *          Game.CARTAS_HISTORIA que da la primera victoria (si no la entrega la escena) | requiere: lugares superados | abre: hazaña que lo descubre |
 *          lleva: lugar del mundo al que saca | elemento: color
 *   RUTAS  {de, a, nombre, abre: hazaña o "decision:mano", secreta, curva: desvío lateral en píxeles}
 *   nubes, claro, zona, silueta y callada: lo que se sabe del mapa (Game.Atlas, js/juego/atlas.js; docs/ATLAS.md)
 */
Game.AVENTURA = {
	ANCHO: 1536, ALTO: 1024, INICIO: "bosque", nombre: "Mundo", musica: "mapa", IMAGEN: "img/aventura/mapas/mundo.jpg",
	NODOS: {
		bosque: {nombre: "Bosque", x: 470, y: 745, tipo: "region", region: "umbra", elemento: "BOSQUE", texto: "Umbra, el bosque donde siempre atardece, y Molen, tu pueblo."},
		agua: {nombre: "Agua", x: 112, y: 492, tipo: "rival", npc: "maren", elemento: "AGUA", escena: "m_agua", carta: "agua", fondo: "costa", texto: "Una costa que está perdiendo a sus espíritus."},
		viento: {nombre: "Viento", x: 190, y: 128, tipo: "rival", npc: "invocador_viento", elemento: "VIENTO", escena: "m_viento", carta: "viento", texto: "Islas del cielo. No todas aparecen en el mapa."},
		isla: {nombre: "Isla sin nombre", x: 322, y: 82, rotulo: "arriba", tipo: "secreto", npc: "encadenador", elemento: "NEUTRAL", escena: "m_isla", carta: "isla", abre: "isla_revelada", musica: "vn_tensa", texto: "Alguien no quería que la encontraras."},
		nexoO: {nombre: "Nexo del Oeste", x: 352, y: 672, rotulo: "arriba", tipo: "rival", npc: "oren", elemento: "NEXO", escena: "m_nexo_oeste", carta: "nexo_oeste", texto: "Santuario neutral. Quien lo cruza elige su camino."},
		nexoN: {nombre: "Nexo del Norte", x: 516, y: 262, tipo: "rival", npc: "oren", elemento: "NEXO", escena: "m_nexo_norte", carta: "nexo_norte", texto: "Santuario neutral, a las puertas de la tundra."},
		nexoE: {nombre: "Nexo del Este", x: 1100, y: 636, tipo: "rival", npc: "oren", elemento: "NEXO", escena: "m_nexo_este", carta: "nexo_este", texto: "Santuario neutral, entre el volcán y el desierto."},
		hielo: {nombre: "Hielo", x: 790, y: 118, tipo: "rival", npc: "vesna", elemento: "HIELO", escena: "m_hielo", carta: "hielo", musica: "hielo", texto: "Glaciar y tundra. Aquí todo tiene un orden."},
		rayo: {nombre: "Rayo", x: 1262, y: 396, tipo: "region", region: "ferrum", elemento: "RAYO", requiere: ["bosque"], texto: "Ferrum, la ciudad del reloj que repite la misma hora."},
		arena: {nombre: "Arena de la Gran Voluntad", x: 926, y: 284, tipo: "rival", npc: "maren", elemento: "ARENA", escena: "m_arena", carta: "arena", requiere: ["nexoO", "nexoN", "nexoE"], musica: "arena", texto: "El centro del torneo."},
		fuego: {nombre: "Fuego", x: 1312, y: 150, tipo: "rival", npc: "brann", elemento: "FUEGO", escena: "m_fuego", carta: "fuego", musica: "fuego", texto: "Volcán y lava. El hogar del último campeón."},
		tierra: {nombre: "Tierra", x: 1318, y: 690, tipo: "rival", npc: "invocador_desierto", elemento: "TIERRA", escena: "m_tierra", carta: "tierra", texto: "Montañas y desierto. Nada se desperdicia."},
		veneno: {nombre: "Veneno", x: 800, y: 800, tipo: "rival", npc: "varek", elemento: "VENENO", escena: "m_veneno", carta: "veneno", requiere: ["arena"], musica: "veneno", texto: "Pantanos y zona muerta."}
	},
	RUTAS: [
		{de: "bosque", a: "agua", curva: -70}, {de: "bosque", a: "nexoO"}, {de: "bosque", a: "rayo", nombre: "Camino de los pararrayos", abre: "rumbo_a_ferrum", curva: 60},
		{de: "bosque", a: "veneno", nombre: "Sendero de la ciénaga", curva: -40}, {de: "agua", a: "nexoO", curva: -30}, {de: "agua", a: "viento", nombre: "La corriente", curva: -40},
		{de: "viento", a: "isla", secreta: true}, {de: "viento", a: "hielo", nombre: "Corriente alta", abre: "viento_tres", curva: -70}, {de: "nexoO", a: "rayo", curva: -50},
		{de: "nexoO", a: "nexoN", curva: 50}, {de: "nexoN", a: "hielo", curva: -25}, {de: "nexoN", a: "arena", curva: 30}, {de: "rayo", a: "nexoE", nombre: "Paso de las tormentas", abre: "tormentas", curva: 30},
		{de: "rayo", a: "veneno", curva: 40}, {de: "nexoE", a: "fuego", curva: -90}, {de: "nexoE", a: "tierra", curva: 25}, {de: "nexoE", a: "arena", curva: 40},
		{de: "fuego", a: "hielo", nombre: "Ruta de la ceniza helada", abre: "ceniza_helada", curva: 50}, {de: "tierra", a: "veneno", curva: 80}, {de: "arena", a: "veneno", curva: 45}
	]
};

Game.AVENTURA_REGIONES = {
	umbra: {
		nombre: "Umbra", ANCHO: 1536, ALTO: 1024, INICIO: "umbra/molen", mundo: "bosque", fin: "umbra/camino", nubes: true, NUBES: "img/aventura/nubes/umbra.webp", musica: "umbra", IMAGEN: "img/aventura/mapas/umbra.webp",
		NODOS: {
			"umbra/molen": {nombre: "Molen", x: 230, y: 700, claro: 170, zona: [250, 720, 240], tipo: "pueblo", capitulo: 1, npc: "milo", escena: "t1_c1_convocatoria", tienda: "nell", practica: "novato_del_torneo", musica: "molen", texto: "Tu pueblo, y el viejo molino que cruje de noche."},
			"umbra/faroles": {nombre: "Sendero de los faroles", x: 440, y: 480, silueta: "Luces entre las nubes", zona: [470, 480, 190], tipo: "capitulo", capitulo: 2, npc: "tam", escena: "t1_c2_faroles", musica: "umbra", texto: "Alguien apaga los faroles. Su farolero ya tiene un sospechoso."},
			"umbra/quemado": {nombre: "Claro quemado", x: 300, y: 220, tipo: "secreto", npc: "paso_curioso", escena: "t1_quemado", carta: "quemado", abre: "tam_contrarreloj", musica: "veneno", texto: "Troncos negros y hongos que brillan donde no deberían."},
			"umbra/molino_greta": {nombre: "Molino de Greta", x: 680, y: 600, silueta: "Unas aspas quietas", zona: [660, 660, 220], tipo: "capitulo", capitulo: 3, npc: "greta", escena: "t1_c3_molino_greta", musica: "molen", texto: "No se muele. Hay un jabalí dormido contra las aspas."},
			"umbra/claro": {nombre: "Claro de los Cuatro Santuarios", x: 760, y: 230, tipo: "secreto", escena: "t1_claro_santuarios", abre: "greta_nexos", musica: "santuarios", texto: "Una piedra clara que recuerda antes de los sellos."},
			"umbra/pozas": {nombre: "Pozas de la luna", x: 1000, y: 380, silueta: "Un reflejo de agua", zona: [1000, 420, 190], tipo: "opcional", npc: "paso_*", escena: "t1_pozas", carta: "pozas", musica: "umbra", texto: "Siempre hay invocadores de paso junto al agua."},
			"umbra/atajo_rio": {nombre: "Atajo del río", x: 1330, y: 220, tipo: "salida", escena: "t1_atajo_rio", abre: "pozas_tres", lleva: "nexoO", musica: "umbra", texto: "Un sendero de agua hacia el Nexo del Oeste."},
			"umbra/cruce": {nombre: "Cruce de caminos", x: 880, y: 800, silueta: "Una copa enorme", zona: [930, 730, 270], tipo: "capitulo", capitulo: 4, requiere: ["umbra/molino_greta"], npc: "bram_kessel", escena: "t1_c4_cruce", musica: "umbra", texto: "Un poste sin letras, y alguien que grita que es el elegido."},
			"umbra/vivero": {nombre: "Vivero Hundido", x: 1080, y: 930, silueta: "Un brillo bajo las raíces", zona: [1080, 900, 180], tipo: "expedicion", duelos: ["paso_curioso", "paso_calculista"], escena: "expedicion_vivero", requiere: ["umbra/camino"], musica: "umbra", texto: "Un invernadero que el bosque se tragó. Todavía crece algo dentro."},
			"umbra/camino": {nombre: "Camino a Ferrum", x: 1290, y: 700, silueta: "Tierra roja a lo lejos", zona: [[1330, 690, 260], [560, 860, 240], [1230, 480, 190]], tipo: "salida", capitulo: 5, npc: "rhea_vorn", escena: "t1_c5_candado", musica: "vn_tensa", texto: "Atardece. Una cazadora carga un saco que se mueve."}
		},
		RUTAS: [
			{de: "umbra/molen", a: "umbra/faroles", curva: -30}, {de: "umbra/faroles", a: "umbra/quemado", secreta: true, curva: 30}, {de: "umbra/faroles", a: "umbra/molino_greta", curva: 30},
			{de: "umbra/molino_greta", a: "umbra/claro", secreta: true, curva: 40}, {de: "umbra/molino_greta", a: "umbra/pozas", curva: -40}, {de: "umbra/pozas", a: "umbra/atajo_rio", secreta: true, curva: 40},
			{de: "umbra/molino_greta", a: "umbra/cruce", curva: 30}, {de: "umbra/cruce", a: "umbra/molen", nombre: "Sendero de regreso", callada: true, curva: 90}, {de: "umbra/cruce", a: "umbra/camino", curva: 50}, {de: "umbra/cruce", a: "umbra/vivero", curva: 25}
		]
	},
	ferrum: {
		nombre: "Ferrum", ANCHO: 1536, ALTO: 1024, INICIO: "ferrum/plaza", mundo: "rayo", fin: "ferrum/torre", musica: "ferrum", IMAGEN: "img/aventura/mapas/ferrum.webp",
		NODOS: {
			"ferrum/plaza": {nombre: "Plaza del reloj", x: 300, y: 620, tipo: "pueblo", capitulo: 6, duelos: ["tesa", "otto"], escena: "t1_c6_hora_repetida", tienda: "edda_krell", musica: "ferrum", texto: "Son las siete. Llevan mucho siendo las siete."},
			"ferrum/sotano": {nombre: "Sótano del reloj", x: 470, y: 330, tipo: "capitulo", capitulo: 7, npc: "cirel", escena: "t1_c7_sotano", carta: "sotano", musica: "sotano", texto: "Tres estatuas y alguien que parece haber esperado siempre."},
			"ferrum/tejados": {nombre: "Tejados escarchados", x: 640, y: 200, rotulo: "arriba", tipo: "secreto", npc: "tesa", escena: "t1_tejados", carta: "tejados", abre: "tesa_contrarreloj", musica: "hielo", texto: "Chimeneas, escarcha y una revancha sin público."},
			"ferrum/canales": {nombre: "Canales", x: 640, y: 800, tipo: "opcional", npc: "paso_*", escena: "t1_canales", carta: "canales", musica: "talleres", texto: "Bajo el vapor se juega entre turno y turno."},
			"ferrum/coliseo": {nombre: "Coliseo de la Campana", x: 400, y: 850, tipo: "copa", duelos: ["paso_calculista", "paso_veterano", "isaura_cobre"], escena: "copa_campana", requiere: ["ferrum/plaza"], musica: "arena", texto: "Una fundición convertida en coliseo. Tres rondas y una campana que no suena."},
			"ferrum/astillero": {nombre: "Astillero sin Mar", x: 760, y: 915, tipo: "expedicion", duelos: ["paso_calculista", "paso_veterano"], escena: "expedicion_astillero", requiere: ["ferrum/sotano"], musica: "talleres", texto: "Un barco enorme en un canal seco. Nadie recuerda adónde iba."},
			"ferrum/mercado": {nombre: "Mercado nocturno", x: 1020, y: 880, tipo: "secreto", escena: "t1_mercado", abre: "canales_cinco", tienda: {abierta: "lotte_brenn", cerrada: "lorne_vey"}, musica: "mercado", texto: "Abre cuando la plaza cree que duerme."},
			"ferrum/talleres": {nombre: "Talleres", x: 920, y: 540, tipo: "capitulo", capitulo: 8, npc: "hob_calder", escena: "t1_c8_trato", requiere: ["ferrum/sotano"], musica: "talleres", texto: "Un hombre de voz tranquila ofrece candados para toda la ciudad."},
			"ferrum/pararrayos": {nombre: "Campo de pararrayos", x: 1130, y: 250, tipo: "jefe", npc: "invocadora_tormentas", escena: "t1_pararrayos", musica: "arena", texto: "Varas de cobre hasta donde alcanza la vista."},
			"ferrum/torre": {nombre: "Torre del Reloj", x: 1350, y: 560, tipo: "final", capitulo: 9, npcSegunMano: {abierta: "corvin_dast", cerrada: "tesa"}, escena: "t1_c9_torre", requiere: ["ferrum/talleres"],
				musica: {abierta: "torre_abierta", cerrada: "torre_cerrada"}, texto: "Arriba se decide qué clase de reloj tendrá la ciudad."},
			"ferrum/galeria": {nombre: "Galería de las horas detenidas", x: 200, y: 170, tipo: "secreto", escena: "t1_galeria_horas", abre: "otto_maestria", musica: "sotano", texto: "Bajo el sótano, los relojes no se mueven."}
		},
		RUTAS: [
			{de: "ferrum/plaza", a: "ferrum/sotano", nombre: "Escalera del contrapeso", curva: -30}, {de: "ferrum/sotano", a: "ferrum/galeria", secreta: true, curva: 20}, {de: "ferrum/plaza", a: "ferrum/tejados", secreta: true, curva: 60},
			{de: "ferrum/plaza", a: "ferrum/canales", curva: 40}, {de: "ferrum/plaza", a: "ferrum/coliseo", curva: 30}, {de: "ferrum/canales", a: "ferrum/astillero", curva: 20}, {de: "ferrum/sotano", a: "ferrum/talleres", nombre: "Pasaje de las poleas", curva: -40}, {de: "ferrum/canales", a: "ferrum/mercado", secreta: true, curva: 40},
			{de: "ferrum/canales", a: "ferrum/talleres", nombre: "Muelle de carga", curva: -30}, {de: "ferrum/talleres", a: "ferrum/pararrayos", curva: -30}, {de: "ferrum/talleres", a: "ferrum/torre", abre: "decision:mano", curva: 40}
		]
	}
};
