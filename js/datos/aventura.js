"use strict";

/**
 * AVENTURA, los dos niveles del mapa (25-dic-2026; plan: docs/AVENTURA_PLAN.md). Lógica: js/juego/aventura.js; pantalla: js/interfaz/mapa.js.
 *   Game.AVENTURA            nivel 1, el mundo. Un lugar con `region` abre su propio grafo.
 *   Game.AVENTURA_REGIONES   nivel 2: Umbra (Bosque, capítulos 1 a 5) y Ferrum (Rayo, capítulos 6 a 9).
 * En todo el juego un lugar del mundo se nombra por su id ("agua") y uno de región por "umbra/molen".
 *   NODOS  x, y en píxeles del mapa (ANCHO x ALTO) | tipo: pueblo, capitulo, opcional, secreto, salida, jefe, final, rival, tesoro (lo abre un mapa comprado; Game.Bazar), copa, expedicion (estos dos: varios duelos seguidos con pase, Game.Actividades) | npc: id de Game.NPCS ("paso_*" = invocador
 *          de paso, según avance) | duelos: varios seguidos | npcSegunMano | practica: rival de práctica | escena: id de Game.ESCENAS | tienda | carta: id de
 *          Game.CARTAS_HISTORIA que da la primera victoria (si no la entrega la escena) | requiere: lugares superados | abre: hazaña que lo descubre |
 *          taquilla: quien vende billetes ahí, con «Camino a Ferrum» superado y el pasaje a Ferrum pagado | lleva: lugar del mundo al que saca | elemento: color
 *   RUTAS  {de, a, nombre, abre: hazaña o "decision:mano", secreta, curva: desvío lateral en píxeles}
 *          corte: {id, tipo, nombre, texto, llave, pista, accion, hecho, ancho (% del mapa; 7 si falta)}: paso cerrado a la vista; se abre con su llave (Game.AVENTURA_LLAVES) o con `abre`
 *   abre puede ser también una condición compuesta: {y: [...]}, {o: [...]}, "lugar:umbra/cruce", "llave:agua", "paso:puente", "bandera:x=y", "mano:abierta",
 *          "mapa:cala" (se compró su mapa del tesoro), "compra:relojeria" (se compró esa llave; Game.Bazar)
 *   nivel: {rival: nivel de la IA en ese lugar}, si no es el suyo de siempre (Maren, en la costa) | taquilla: quien vende allí los billetes
 *   unica: su duelo no se repite (el del camino de vuelta, que es imposible de ganar: Game.Trama)
 *   nubes, claro, zona, silueta, muestra, sellos y callada: lo que se sabe del mapa (Game.Atlas, js/juego/atlas.js; docs/ATLAS.md)
 */
Game.AVENTURA = {
	ANCHO: 1536, ALTO: 1024, INICIO: "bosque", nombre: "Mundo", nubes: 2, NUBES: "img/aventura/nubes/mundo.webp", musica: "mapa", IMAGEN: "img/aventura/mapas/mundo.jpg",
	NODOS: {
		bosque: {nombre: "Bosque", x: 470, y: 745, claro: 170, zona: [440, 760, 250], tipo: "region", region: "umbra", elemento: "BOSQUE", texto: "Umbra, el bosque donde siempre atardece, y Greenland, tu pueblo."},
		agua: {nombre: "Agua", x: 112, y: 492, silueta: "Un rumor de olas", zona: [130, 470, 190], tipo: "capitulo", capitulo: 6, requiere: ["bosque"], npc: "maren", taquilla: "penny_fairweather", elemento: "AGUA", escena: "m_agua", carta: "agua", fondo: "costa", texto: "Una costa que está perdiendo a sus espíritus."},
		viento: {nombre: "Viento", x: 190, y: 128, claro: 95, silueta: "Algo que flota", zona: [150, 200, 150], tipo: "rival", npc: "invocador_viento", elemento: "VIENTO", escena: "m_viento", carta: "viento", texto: "Islas del cielo. No todas aparecen en el mapa."},
		isla: {nombre: "Isla sin nombre", x: 322, y: 82, rotulo: "arriba", tipo: "secreto", npc: "encadenador", elemento: "NEUTRAL", escena: "m_isla", carta: "isla", abre: "isla_revelada", musica: "vn_tensa", texto: "Alguien no quería que la encontraras."},
		cala: {nombre: "Cala sin nombre", x: 145, y: 835, claro: 90, tipo: "tesoro", npc: "doxy", elemento: "AGUA", escena: "tesoro_cala", abre: "mapa:cala", musica: "moxy", texto: "Un entrante de arena que ningún mapa decente dibuja."},
		pozo: {nombre: "El pozo que canta", x: 1090, y: 910, claro: 90, tipo: "tesoro", npc: "doxy", elemento: "TIERRA", escena: "tesoro_pozo", abre: "mapa:pozo", musica: "moxy", texto: "Un pozo en mitad de la nada. Si te asomas, contesta."},
		nexoO: {nombre: "Nexo del Oeste", x: 352, y: 672, silueta: "Columnas blancas entre árboles", zona: [330, 640, 170], muestra: ["arena"], rotulo: "arriba", tipo: "rival", npc: "oren", elemento: "NEXO", escena: "m_nexo_oeste", carta: "nexo_oeste", texto: "Santuario neutral. Quien lo cruza elige su camino."},
		nexoN: {nombre: "Nexo del Norte", x: 516, y: 262, silueta: "Columnas blancas entre peñas", zona: [500, 300, 190], muestra: ["arena"], tipo: "rival", npc: "oren", elemento: "NEXO", escena: "m_nexo_norte", carta: "nexo_norte", texto: "Santuario neutral, a las puertas de la tundra."},
		nexoE: {nombre: "Nexo del Este", x: 1100, y: 636, silueta: "Columnas blancas entre palmeras", zona: [1080, 620, 190], muestra: ["arena"], tipo: "rival", npc: "oren", elemento: "NEXO", escena: "m_nexo_este", carta: "nexo_este", texto: "Santuario neutral, entre el volcán y el desierto."},
		hielo: {nombre: "Hielo", x: 790, y: 118, silueta: "Un resplandor blanco", zona: [790, 140, 240], tipo: "rival", npc: "vesna", elemento: "HIELO", escena: "m_hielo", carta: "hielo", musica: "hielo", texto: "Glaciar y tundra. Aquí todo tiene un orden."},
		rayo: {nombre: "Rayo", x: 1262, y: 396, silueta: "Relámpagos sin trueno", zona: [1240, 390, 220], tipo: "region", region: "ferrum", elemento: "RAYO", requiere: ["bosque", "agua"], texto: "Ferrum, la ciudad del reloj que repite la misma hora."},
		arena: {nombre: "Arena de la Gran Voluntad", x: 926, y: 284, claro: 150, silueta: "Un anillo de piedra", sellos: ["nexoO", "nexoN", "nexoE"], zona: [900, 330, 230], tipo: "rival", npc: "maren", elemento: "ARENA", escena: "m_arena", carta: "arena", requiere: ["nexoO", "nexoN", "nexoE"], musica: "arena", texto: "El centro del torneo."},
		fuego: {nombre: "Fuego", x: 1312, y: 150, silueta: "Un resplandor rojo", zona: [1290, 170, 210], tipo: "rival", npc: "brann", elemento: "FUEGO", escena: "m_fuego", carta: "fuego", musica: "fuego", texto: "Volcán y lava. El hogar del último campeón."},
		tierra: {nombre: "Tierra", x: 1318, y: 690, silueta: "Dunas hasta el mar", zona: [1330, 720, 260], tipo: "rival", npc: "invocador_desierto", elemento: "TIERRA", escena: "m_tierra", carta: "tierra", texto: "Montañas y desierto. Nada se desperdicia."},
		veneno: {nombre: "Veneno", x: 800, y: 800, silueta: "Una mancha violeta", zona: [[800, 810, 260], [690, 470, 230], [1000, 470, 170]], tipo: "rival", npc: "varek", elemento: "VENENO", escena: "m_veneno", carta: "veneno", requiere: ["arena"], musica: "veneno", texto: "Pantanos y zona muerta."},
		vuelta: {nombre: "El camino de vuelta", x: 742, y: 468, claro: 100, tipo: "capitulo", capitulo: 11, abre: {y: ["lugar:ferrum/torre", "lugar:veneno"]}, npc: "encapuchado", unica: true, elemento: "NEUTRAL", escena: "t1_c11_camino", fondo: "tierra", musica: "vn_tensa", texto: "De Ferrum a casa. Hoy no cantan los grillos."}
	},
	RUTAS: [
		{de: "bosque", a: "agua", curva: -70}, {de: "bosque", a: "nexoO"}, {de: "bosque", a: "rayo", nombre: "Camino de los pararrayos", abre: "rumbo_a_ferrum", curva: 60},
		{de: "rayo", a: "vuelta", secreta: true, curva: 30}, {de: "vuelta", a: "bosque", secreta: true, curva: -30},
		{de: "bosque", a: "cala", secreta: true, curva: 20}, {de: "veneno", a: "pozo", secreta: true, curva: 25}, {de: "tierra", a: "pozo", secreta: true, curva: -20},
		{de: "bosque", a: "veneno", nombre: "Sendero de la ciénaga", curva: -40}, {de: "agua", a: "nexoO", curva: -30}, {de: "agua", a: "viento", nombre: "La corriente", curva: -40},
		{de: "viento", a: "isla", secreta: true}, {de: "viento", a: "hielo", nombre: "Corriente alta", abre: "viento_tres", curva: -20,
			corte: {id: "corriente", tipo: "corriente", llave: "viento", nombre: "Corriente en contra", texto: "El aire sopla de frente y nadie llega al otro lado.", accion: "Calmar la corriente", hecho: "La corriente sopla mansa y se puede cruzar."}}, {de: "nexoO", a: "rayo", curva: -50},
		{de: "nexoO", a: "nexoN", curva: 50}, {de: "nexoN", a: "hielo", curva: -25}, {de: "nexoN", a: "arena", curva: 30}, {de: "rayo", a: "nexoE", nombre: "Paso de las tormentas", abre: "tormentas", curva: 30,
			corte: {id: "tormentas", tipo: "corriente", nombre: "Paso de las tormentas", texto: "Cae un rayo tras otro. No es el tiempo: alguien los llama.", pista: "Busca en Ferrum a quien llama las tormentas y gánale un duelo.", hecho: "Las tormentas se apartan del camino."}},
		{de: "rayo", a: "veneno", curva: 40}, {de: "nexoE", a: "fuego", curva: -90}, {de: "nexoE", a: "tierra", curva: 25}, {de: "nexoE", a: "arena", curva: 40},
		{de: "fuego", a: "hielo", nombre: "Ruta de la ceniza helada", abre: "ceniza_helada", curva: 50}, {de: "tierra", a: "veneno", curva: 80}, {de: "arena", a: "veneno", curva: 45},
		{de: "hielo", a: "arena", nombre: "Paso del glaciar", curva: 6, corte: {id: "alud", tipo: "alud", ancho: 5, llave: "rocas", nombre: "Alud en el paso", texto: "La nieve y las piedras tapan el camino que baja del glaciar.", accion: "Abrir paso en la nieve", hecho: "Se abre una zanja limpia entre la nieve."}}
	]
};

Game.AVENTURA_REGIONES = {
	umbra: {
		nombre: "Umbra", ANCHO: 1536, ALTO: 1024, INICIO: "umbra/molen", mundo: "bosque", fin: "umbra/camino", nubes: 1, NUBES: "img/aventura/nubes/umbra.webp", musica: "umbra", IMAGEN: "img/aventura/mapas/umbra.webp",
		NODOS: {
			"umbra/molen": {nombre: "Greenland", x: 230, y: 700, claro: 170, zona: [250, 720, 240], tipo: "pueblo", capitulo: 1, npc: "milo", escena: "t1_c1_convocatoria", tienda: "nell", taquilla: "penny_fairweather", practica: "novato_del_torneo", musica: "molen", texto: "Tu pueblo, y el viejo molino que cruje de noche."},
			"umbra/faroles": {nombre: "Sendero de los faroles", x: 440, y: 480, silueta: "Luces entre las nubes", zona: [470, 480, 190], tipo: "capitulo", capitulo: 2, npc: "tam", escena: "t1_c2_faroles", musica: "umbra", texto: "Alguien apaga los faroles. Su farolero ya tiene un sospechoso."},
			"umbra/quemado": {nombre: "Claro quemado", x: 300, y: 220, tipo: "secreto", npc: "paso_curioso", escena: "t1_quemado", carta: "quemado", abre: "tam_contrarreloj", musica: "veneno", texto: "Troncos negros y hongos que brillan donde no deberían."},
			"umbra/molino_greta": {nombre: "Molino de Greta", de: ["greta", "Molino parado"], x: 680, y: 600, silueta: "Unas aspas quietas", zona: [660, 660, 220], tipo: "capitulo", capitulo: 3, npc: "greta", nivel: {greta: "INICIADO"}, escena: "t1_c3_molino_greta", musica: "molen", texto: "No se muele. Hay un jabalí dormido contra las aspas."},
			"umbra/claro": {nombre: "Claro de los Cuatro Santuarios", x: 760, y: 230, tipo: "secreto", escena: "t1_claro_santuarios", abre: "greta_nexos", musica: "santuarios", texto: "Una piedra clara que recuerda antes de los sellos."},
			"umbra/pozas": {nombre: "Pozas de la luna", x: 1000, y: 380, silueta: "Un reflejo de agua", zona: [1000, 420, 190], tipo: "opcional", npc: "paso_*", escena: "t1_pozas", carta: "pozas", musica: "umbra", texto: "Siempre hay invocadores de paso junto al agua."},
			"umbra/atajo_rio": {nombre: "Atajo del río", x: 1330, y: 220, tipo: "salida", escena: "t1_atajo_rio", abre: "pozas_tres", lleva: "nexoO", musica: "umbra", texto: "Un sendero de agua hacia el Nexo del Oeste."},
			"umbra/cruce": {nombre: "Cruce de caminos", x: 880, y: 800, silueta: "Una copa enorme", zona: [930, 730, 270], tipo: "capitulo", capitulo: 4, requiere: ["umbra/molino_greta"], npc: "bram_kessel", escena: "t1_c4_cruce", musica: "umbra", texto: "Un poste sin letras, y alguien que grita que es el elegido."},
			"umbra/templo": {nombre: "Templo dormido", x: 1010, y: 130, claro: 90, tipo: "tesoro", npc: "doxy", escena: "tesoro_templo", abre: "mapa:umbra/templo", musica: "moxy", texto: "Columnas, raíces y una puerta que nadie ha abierto. Todavía."},
			"umbra/vivero": {nombre: "Vivero Hundido", x: 1080, y: 930, silueta: "Un brillo bajo las raíces", zona: [1080, 900, 180], tipo: "expedicion", duelos: ["paso_curioso", "paso_calculista"], escena: "expedicion_vivero", requiere: ["umbra/camino"], musica: "umbra", texto: "Un invernadero que el bosque se tragó. Todavía crece algo dentro."},
			"umbra/camino": {nombre: "Camino a Ferrum", x: 1290, y: 700, silueta: "Tierra roja a lo lejos", zona: [[1330, 690, 260], [560, 860, 240], [1230, 480, 190]], tipo: "salida", capitulo: 5, npc: "rhea_vorn", escena: "t1_c5_candado", taquilla: "penny_fairweather", musica: "vn_tensa", texto: "Atardece. Una cazadora carga un saco que se mueve."}
		},
		RUTAS: [
			{de: "umbra/molen", a: "umbra/faroles", curva: -30}, {de: "umbra/faroles", a: "umbra/quemado", secreta: true, curva: 30}, {de: "umbra/faroles", a: "umbra/molino_greta", curva: 30},
			{de: "umbra/molino_greta", a: "umbra/claro", secreta: true, curva: 40}, {de: "umbra/molino_greta", a: "umbra/pozas", curva: -40}, {de: "umbra/pozas", a: "umbra/atajo_rio", secreta: true, curva: 40},
			{de: "umbra/molino_greta", a: "umbra/cruce", curva: 30}, {de: "umbra/cruce", a: "umbra/molen", nombre: "Sendero de regreso", callada: true, curva: 90}, {de: "umbra/cruce", a: "umbra/camino", curva: 50}, {de: "umbra/cruce", a: "umbra/vivero", curva: 25}, {de: "umbra/pozas", a: "umbra/templo", secreta: true, curva: 20},
			{de: "umbra/faroles", a: "umbra/pozas", nombre: "Sendero de los helechos", curva: -10, corte: {id: "tronco", tipo: "tronco", llave: "rocas", nombre: "Tronco caído", texto: "Un tronco enorme y varias rocas cierran el sendero de los helechos.", accion: "Apartar el tronco", hecho: "El sendero de los helechos queda libre."}},
			{de: "umbra/pozas", a: "umbra/camino", nombre: "Puente del arroyo", curva: -30, corte: {id: "puente", tipo: "puente", llave: "puentes", nombre: "Puente roto", texto: "Faltan tablas en medio y las cuerdas cuelgan sobre el arroyo.", accion: "Reparar el puente", hecho: "El puente del arroyo vuelve a estar entero, con farol y todo."}},
			{de: "umbra/vivero", a: "umbra/camino", nombre: "El vado", curva: 40, corte: {id: "vado", tipo: "vado", llave: "agua", nombre: "Vado crecido", texto: "El agua baja con fuerza y tapa las piedras de paso.", accion: "Bajar el agua", hecho: "El agua se calma y asoman las piedras del vado."}}
		]
	},
	ferrum: {
		nombre: "Ferrum", ANCHO: 1536, ALTO: 1024, INICIO: "ferrum/plaza", mundo: "rayo", fin: "ferrum/torre", nubes: 2, NUBES: "img/aventura/nubes/ferrum.webp", musica: "ferrum", IMAGEN: "img/aventura/mapas/ferrum.webp",
		NODOS: {
			"ferrum/plaza": {nombre: "Plaza del reloj", x: 300, y: 620, claro: 170, zona: [300, 640, 240], tipo: "pueblo", capitulo: 7, duelos: ["tesa", "otto"], escena: "t1_c6_hora_repetida", tienda: "edda_krell", taquilla: "penny_fairweather", musica: "ferrum", texto: "Son las siete. Llevan mucho siendo las siete."},
			"ferrum/sotano": {nombre: "Sótano del reloj", x: 470, y: 330, silueta: "Una cúpula verde", zona: [460, 360, 160], tipo: "capitulo", capitulo: 8, npc: "cirel", escena: "t1_c7_sotano", carta: "sotano", musica: "sotano", texto: "Tres estatuas y alguien que parece haber esperado siempre."},
			"ferrum/tejados": {nombre: "Tejados escarchados", x: 640, y: 200, rotulo: "arriba", tipo: "secreto", npc: "tesa", escena: "t1_tejados", carta: "tejados", abre: "tesa_contrarreloj", musica: "hielo", texto: "Chimeneas, escarcha y una revancha sin público."},
			"ferrum/canales": {nombre: "Canales", x: 640, y: 800, silueta: "Vapor sobre el agua", zona: [640, 790, 190], tipo: "opcional", npc: "paso_*", escena: "t1_canales", carta: "canales", musica: "talleres", texto: "Bajo el vapor se juega entre turno y turno."},
			"ferrum/coliseo": {nombre: "Coliseo de la Campana", x: 400, y: 850, silueta: "Una fundición apagada", zona: [390, 860, 170], tipo: "copa", duelos: ["isaura_cobre"], escena: "copa_campana", requiere: ["ferrum/plaza"], musica: "arena", texto: "Una fundición convertida en coliseo. Dieciséis invocadores, una copa y una campana que no suena."},
			"ferrum/astillero": {nombre: "Astillero sin Mar", x: 760, y: 915, silueta: "Costillas de madera", zona: [770, 900, 160], tipo: "expedicion", duelos: ["paso_calculista", "paso_veterano"], escena: "expedicion_astillero", requiere: ["ferrum/sotano"], musica: "talleres", texto: "Un barco enorme en un canal seco. Nadie recuerda adónde iba."},
			"ferrum/mercado": {nombre: "Mercado nocturno", x: 1020, y: 880, tipo: "secreto", escena: "t1_mercado", abre: "canales_cinco", tienda: {abierta: "lotte_brenn", cerrada: "lorne_vey"}, musica: "mercado", texto: "Abre cuando la plaza cree que duerme."},
			"ferrum/talleres": {nombre: "Talleres", x: 920, y: 540, silueta: "Chimeneas con luz", zona: [920, 540, 240], tipo: "capitulo", capitulo: 9, npc: "hob_calder", escena: "t1_c8_trato", requiere: ["ferrum/sotano"], musica: "talleres", texto: "Un hombre de voz tranquila ofrece candados para toda la ciudad."},
			"ferrum/desvan": {nombre: "Desván sin escalera", x: 488, y: 132, claro: 90, tipo: "tesoro", npc: "doxy", escena: "tesoro_desvan", abre: "mapa:ferrum/desvan", musica: "moxy", texto: "Un desván lleno de relojes que nadie reclamó."},
			"ferrum/relojeria": {nombre: "Sombreros y relojes", x: 170, y: 340, claro: 90, tipo: "secreto", escena: "t1_relojeria", abre: "compra:relojeria", musica: "ferrum", texto: "Un local cerrado hace muchos años. Media tienda hace tictac."},
			"ferrum/pararrayos": {nombre: "Campo de pararrayos", x: 1130, y: 250, silueta: "Agujas de cobre", zona: [1130, 260, 220], tipo: "jefe", npc: "invocadora_tormentas", escena: "t1_pararrayos", musica: "arena", texto: "Varas de cobre hasta donde alcanza la vista."},
			"ferrum/torre": {nombre: "Torre del Reloj", x: 1350, y: 560, silueta: "Una esfera blanca en lo alto", zona: [[1340, 560, 250], [860, 300, 190], [1200, 830, 130]], tipo: "final", capitulo: 10, npc: "corvin_dast", escena: "t1_c9_torre", requiere: ["ferrum/talleres"],
				musica: {abierta: "torre_abierta", cerrada: "torre_cerrada"}, texto: "Arriba se decide qué clase de reloj tendrá la ciudad."},
			"ferrum/galeria": {nombre: "Galería de las horas detenidas", x: 200, y: 170, tipo: "secreto", escena: "t1_galeria_horas", abre: "otto_maestria", musica: "sotano", texto: "Bajo el sótano, los relojes no se mueven."}
		},
		RUTAS: [
			{de: "ferrum/plaza", a: "ferrum/sotano", nombre: "Escalera del contrapeso", curva: -30}, {de: "ferrum/sotano", a: "ferrum/galeria", secreta: true, curva: 20}, {de: "ferrum/plaza", a: "ferrum/tejados", secreta: true, curva: 60}, {de: "ferrum/plaza", a: "ferrum/relojeria", secreta: true, curva: -15}, {de: "ferrum/sotano", a: "ferrum/desvan", secreta: true, curva: 25},
			{de: "ferrum/plaza", a: "ferrum/canales", curva: 40}, {de: "ferrum/plaza", a: "ferrum/coliseo", curva: 30}, {de: "ferrum/canales", a: "ferrum/astillero", curva: 20}, {de: "ferrum/sotano", a: "ferrum/talleres", nombre: "Pasaje de las poleas", curva: -40}, {de: "ferrum/canales", a: "ferrum/mercado", secreta: true, curva: 40},
			{de: "ferrum/canales", a: "ferrum/talleres", nombre: "Muelle de carga", curva: -30}, {de: "ferrum/talleres", a: "ferrum/pararrayos", curva: -30}, {de: "ferrum/talleres", a: "ferrum/torre", abre: "decision:mano", curva: 40},
			{de: "ferrum/plaza", a: "ferrum/talleres", nombre: "Puente giratorio", curva: 15, corte: {id: "giratorio", tipo: "giratorio", llave: "mecanismo", nombre: "Puente giratorio atascado", texto: "El puente quedó de lado cuando el reloj se paró. No llega a ninguna orilla.", accion: "Despertar el engranaje", hecho: "El puente gira y une las dos orillas."}},
			{de: "ferrum/astillero", a: "ferrum/talleres", nombre: "Paso de la esclusa", curva: -20, corte: {id: "esclusa", tipo: "esclusa", llave: "agua", nombre: "Esclusa inundada", texto: "Las compuertas no abren y el agua se come la pasarela.", accion: "Bajar el agua", hecho: "Las compuertas ceden y la pasarela queda seca."}}
		]
	}
};

/**
 * RIVALES ERRANTES (Yei, 30-dic-2026; sustituye a las visitas de una sola noche): sin lugar fijo, sin peso en la historia. De vez en cuando aparecen en un
 * lugar ya superado, a cualquier hora, y esperan ahí hasta que se juega un duelo decidido; después se van y vuelven otro día. Nunca se unen al equipo.
 *   tras   lugar que hay que haber superado | cada  victorias que pasan, como poco, entre un encuentro y el siguiente
 *   dia, noche  probabilidad en cada victoria nueva a partir de ahí (horas = [desde, hasta] de la noche, en el reloj de quien juega) | suma  lo que sube con cada
 *   victoria de más: tarde o temprano sale | aviso  lo que dice la guía ({lugar}) | acercarse  texto del botón. Lo que dan y quitan: Game.Bazar.encuentro
 */
Game.AVENTURA_VISITAS = {
	doxy: {npc: "doxy", escena: "visita_doxy", tras: "umbra/molino_greta", cada: 8, dia: 0.2, noche: 0.4, suma: 0.1, horas: [19, 5], aviso: "En {lugar} hay alguien discutiendo con un sapo. Va ganando el sapo.", acercarse: "Ver quién discute con un sapo"}
};

/**
 * MERCADERES DE PASO (Yei, 30-dic-2026; js/juego/mercaderes.js): Tik y Tok, y el buhonero de los mapas del tesoro. No siempre están: aparecen en un lugar ya
 * superado, se quedan `queda` victorias y se van. Se cuenta en victorias, nunca en días reales.
 *   vende  "noticias" (aventura/chismes.json) | "mapas" (solo aparece si hay uno que vender) | "lecturas" | "costura" (js/juego/costura.js) | tras  lugar que hay que haber superado; la primera vez sale seguro
 *   cada  victorias que pasan, como poco, desde que se fue | prob, suma  probabilidad por cada victoria nueva y lo que sube con cada una de más
 *   aviso  lo que dice la guía cuando llega ({lugar}) | acercarse  texto del botón | seVa  lo que se lee en el mapa cuando ya no está
 */
/**
 * Invocadores de paso por el mundo (Game.DePaso): cada = victorias hasta que cambian | maximo = puestos a la vez | lugares_por_puesto = lugares superados por cada puesto de más |
 * prob = que un puesto esté ocupado | del_torneo = que quien venga sea del torneo (si no, uno de los genéricos); 0 desde el 31-dic-2026: los de la Copa solo están en la Copa (Yei) | nivel = lugar que hay que superar antes de ver a los de ese nivel
 */
Game.AVENTURA_DE_PASO = {torneo: "ferrum/coliseo", cada: 4, maximo: 3, lugares_por_puesto: 8, prob: 0.6, del_torneo: 0, nivel: {APRENDIZ: "umbra/molino_greta", GUARDIAN: "ferrum/sotano"}};
/**
 * ENTRENADORES DEL MUNDO (diseñados por Yei, 31-dic-2026: «como los entrenadores que aparecen sueltos en el mapa de Pokémon»): {lugar: quién entrena ahí}. Cada uno está siempre en
 * su sitio, desde que ese lugar queda superado. Duelo opcional de práctica: paga y cobra como un invocador de paso y no cuenta para la historia (Game.DePaso).
 * Lugares aprobados por Yei. En las Pozas de la luna, ganar a quien entrena no cuenta para la hazaña del lugar: esa es de quienes están de paso.
 */
Game.AVENTURA_ENTRENADORES = {
	"umbra/molen": "hamish_bacon", "umbra/faroles": "cedric", "umbra/pozas": "cassandra", "umbra/atajo_rio": "coralie_fisher", "umbra/cruce": "ruby_holloway", "umbra/camino": "locke",
	"ferrum/plaza": "belladonna_flamel", "ferrum/canales": "thomas_vance", "ferrum/mercado": "rusty_hamish", "ferrum/talleres": "owen_smith", "ferrum/tejados": "nora_croft", "ferrum/pararrayos": "otis_boone"
};
Game.AVENTURA_MERCADERES = {
	tik: {vende: "noticias", escena: "visita_gemelas", tras: "umbra/faroles", cada: 3, queda: 4, prob: 0.35, suma: 0.2, aviso: "En {lugar} ondean unas cintas doradas, y no hay viento. Creo que nos han visto.", acercarse: "Ver quién grita «última hora»", seVa: "Tik y Tok se fueron detrás de otra noticia. Volverán."},
	quincy_tack: {vende: "mapas", escena: "visita_buhonero", tras: "umbra/cruce", cada: 5, queda: 4, prob: 0.3, suma: 0.15, aviso: "¡El de los mapas está en {lugar}! Él todavía no lo sabe.", acercarse: "Ver qué lleva en el abrigo", seVa: "Quincy Tack se fue hacia el puerto. O eso cree. Volverá: conviene tener unas coronas guardadas."},
	celia: {vende: "lecturas", escena: "visita_celia", tras: "umbra/molino_greta", cada: 4, queda: 3, prob: 0.3, suma: 0.2, boton: "Que Celia lea las cartas", aviso: "En {lugar} hay una mesa, un farol y alguien que baraja sin mirar.", acercarse: "Acercarse a la mesa", seVa: "Celia recogió la mesa y se fue. Seguro que ya sabía cuándo."},
	tabitha: {vende: "costura", escena: "visita_tabitha", tras: "umbra/camino", cada: 4, queda: 4, prob: 0.35, suma: 0.2, boton: "El costurero de Tabitha", aviso: "En {lugar} hay un costurero enorme con dos pies debajo. Habla bajito.", acercarse: "Ver quién cose", seVa: "Tabitha cerró los cien cajones y se fue. Volverá cuando se le acabe el hilo."}
};

/**
 * LLAVES DE EXPLORACIÓN (tabla aprobada por Yei, 26-dic-2026): lo que algunas cartas de la historia permiten hacer en el mapa. No van al mazo por ello ni
 * cambian nada en un duelo. Todas salen de un capítulo, así que siempre llegan; las consigue quien supera `de` y ya no se pierden.
 *   carta  clave de Game.CARTAS_HISTORIA | hace  «Con <carta> puedes …» | falta y pista  lo que dice un paso cerrado mientras no se tiene
 */
Game.AVENTURA_LLAVES = {
	niebla: {carta: "farol", de: "umbra/faroles", hace: "distinguir algo entre las nubes más cercanas", falta: "", pista: ""},
	rocas: {carta: "molino", de: "umbra/molino_greta", hace: "apartar troncos y rocas", falta: "Hace falta mucha fuerza.", pista: "Alguien fuerte duerme junto a unas aspas que no giran."},
	puentes: {carta: "prestamo", de: "umbra/cruce", hace: "reparar puentes", falta: "Hace falta quien sepa construir.", pista: "En un cruce de caminos presumen de un gran constructor."},
	viento: {carta: "candado", de: "umbra/camino", hace: "calmar el viento", falta: "Hace falta quien se entienda con el viento.", pista: "Sigue la historia de Umbra hasta el final."},
	mecanismo: {carta: "horas", de: "ferrum/plaza", hace: "despertar mecanismos parados", falta: "Hace falta quien entienda de engranajes.", pista: "Alguien vela las horas en una plaza donde siempre son las siete."},
	agua: {carta: "caldera", de: "ferrum/talleres", hace: "calmar las aguas", falta: "Hace falta quien mande sobre el agua.", pista: "En los talleres de Ferrum hay una caldera que no contesta."}
};
