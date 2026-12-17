"use strict";

/**
 * APRENDER (fase C): las 8 lecciones guiadas. Cada una se juega contra un rival con guion, con cartas y semilla fijas. Los TEXTOS vienen de
 * TUTORIAL_BORRADOR.md y son un BORRADOR pendiente de revisión del usuario (se corrigen aquí, en este archivo). El controlador es
 * js/juego/tutorial.js (Game.Tutorial); la prueba, test/prueba_tutorial.js (juega la `solucion` de cada lección).
 *
 * Campos de cada lección:
 *  - titulo, introduccion, consejos, nota (opcional, p. ej. la lección 6).
 *  - semilla: semilla del motor (los mazos NO se barajan: ordenFijo).
 *  - mazos {azul, rojo}: ids del catálogo (js/datos/cartas.js) en orden; las 7 primeras son la mano inicial y luego se roban en orden.
 *  - reglas: constantes de Engine.DEFAULT_RULES que cambian en la lección (siempre empieza el alumno, azul). Game.Tutorial.REGLAS_BASE apaga en todas
 *    las lecciones los bonos nuevos y las victorias alternativas; las lecciones 7 y 8 encienden VICTORIA_NEXOS / VICTORIA_TRIADA aquí.
 *    La partida que gana el alumno en una lección termina (gameOver): la lección se da por superada, no es una derrota.
 *  - triada: {azul: ["horizontal","vertical","diagonal"], rojo: [...]}: marcadores de la Tríada ya encendidos al empezar (opcional; lección 8).
 *  - elementos: {casilla (1-16): "FUEGO"...}; el resto del tablero queda sin elemento.
 *  - previas: [{carta, casilla}]: jugadas ya hechas antes de dar el control, alternando azul y rojo desde el azul (casilla 1-16).
 *  - guion: [{carta, casillas: [...]}]: jugadas del rival, en orden; usa la primera casilla legal. Si se agota o no es legal, juega la IA BALANCED.
 *  - pasos: [{texto, condicion, resaltar: {casilla, carta}}]; meta: {texto, condicion}.
 *    Condiciones (descriptor declarativo; ver Game.Tutorial.crearSeguimiento):
 *      {evento, dueno: "jugador"|"rival", minimo, posicion (1-16), carta (id), tipo (bono), motivo (evento "victoria": "nexos"|"triada"), costeMin, origen ("hand"...)}  eventos del motor
 *      {estado: "vidaRival", max}   {secuencia: [cond, ...]}   {bonosDistintos: n}   {continuar: true} (botón «Entendido»).
 *  - solucion: lo que haría el alumno ideal: {jugar: id, casilla}, {sacrificar: id}, {exhumar: indice}, {continuar: true}.
 * Casillas 1-16 (fila a fila: 1 arriba a la izquierda, 4 arriba a la derecha, 13 abajo a la izquierda). Todas las cartas van
 * al derecho: al colocar una carta debajo de una roja se compara tu valor de arriba con el de abajo de la roja.
 */
Game.LECCIONES = [
	{
		titulo: "Colocar y dominar",
		introduccion: "En TRIKA cada carta tiene cuatro valores, uno por lado. Cuando colocas una carta junto a una rival, se comparan los lados que se tocan: si el tuyo es mayor, la dominas y pasa a ser tuya.",
		semilla: 101,
		mazos: {azul: [3334, 6232, 7125, 2223, 1424, 4133, 3215, 2342, 1145, 4214, 3422, 2414],
			rojo: [4326, 5235, 2414, 3143, 4322, 1234, 3413, 3125, 2144, 4232, 1315, 3323]},
		reglas: {START_AUCTION: false},
		previas: [],
		guion: [{carta: 4326, casillas: [2]}, {carta: 5235, casillas: [4]}],
		pasos: [
			{texto: "Arrastra una carta de tu mano a la casilla marcada del tablero. (Al soltarla, el turno pasa al rival.)", condicion: {evento: "place", dueno: "rival"}, resaltar: {casilla: 14}},
			{texto: "El rival colocó una carta. Mira el lado que te toca: es su valor de abajo.", condicion: {evento: "turn", dueno: "jugador"}},
			{texto: "Coloca tu carta marcada al lado de la carta rival, con un valor mayor en el lado que se toca. (Se ilumina la casilla correcta.)", condicion: {evento: "capture", dueno: "jugador"}, resaltar: {casilla: 6, carta: 6232}},
			{texto: "¡La dominaste! Cambió a tu color. Un empate no domina.", condicion: {evento: "turn", dueno: "jugador"}}
		],
		meta: {texto: "Domina 2 cartas rivales.", condicion: {evento: "capture", dueno: "jugador", minimo: 2}},
		consejos: "La X vale 10 (como en números romanos). Pasa el cursor sobre cualquier carta para verla ampliada (en el celular, tócala en el tablero).",
		solucion: [{jugar: 3334, casilla: 14}, {jugar: 6232, casilla: 6}, {jugar: 7125, casilla: 8}]
	},
	{
		titulo: "Líneas y vida",
		introduccion: "Cada jugador empieza con 20 de vida. Si consigues 3 o más cartas de tu color en línea (horizontal, vertical o diagonal), salen del tablero y el rival pierde 1 de vida por cada carta de la línea.",
		semilla: 102,
		mazos: {azul: [2223, 2221, 2122, 1221, 2233, 2523, 1424, 2342, 1145, 4214, 3422, 2414],
			rojo: [2223, 2323, 3223, 9223, 222, 2414, 3143, 3125, 2144, 4232, 1315, 3323]},
		reglas: {START_AUCTION: false},
		previas: [{carta: 2223, casilla: 9}, {carta: 2223, casilla: 1}, {carta: 2221, casilla: 10}, {carta: 2323, casilla: 16},
			{carta: 2122, casilla: 4}, {carta: 3223, casilla: 2}, {carta: 1221, casilla: 8}, {carta: 9223, casilla: 15}],
		guion: [{carta: 222, casillas: [12]}],
		pasos: [
			{texto: "Tienes dos cartas en fila. Coloca la tercera para completar la línea.", condicion: {evento: "lines", dueno: "jugador"}, resaltar: {casilla: 11, carta: 2233}},
			{texto: "La línea salió del tablero y el rival perdió 3 de vida. Las cartas van al cementerio de su dueño.", condicion: {evento: "turn", dueno: "jugador"}},
			{texto: "Ahora completa una línea dominando una carta rival: también cuenta, porque ya es de tu color.", condicion: {evento: "lines", dueno: "jugador"}, resaltar: {casilla: 11, carta: 2523}}
		],
		meta: {texto: "Deja al rival en 14 de vida o menos.", condicion: {estado: "vidaRival", max: 14}},
		consejos: "Si el tablero se llena sin líneas, se vacía y cada jugador quita 1 de vida al otro por cada carta suya. Gana quien deja al rival en 0.",
		solucion: [{jugar: 2233, casilla: 11}, {jugar: 2523, casilla: 11}]
	},
	{
		titulo: "Maná y sacrificio",
		introduccion: "Colocar una carta cuesta maná: su coste es la suma de sus cuatro valores dividida entre 4, sin decimales. Empiezas con 20. Se paga al colocar, y si tu maná queda en 0 o menos, pierdes en el acto.",
		semilla: 103,
		mazos: {azul: [4445, 4355, 2223, 3334, 8889, 1233, 2124, 2342, 1145, 4214, 3422, 2414],
			rojo: [2323, 2224, 3223, 2414, 3143, 4322, 1234, 3125, 2144, 4232, 1315, 3323]},
		reglas: {START_AUCTION: false},
		previas: [{carta: 4445, casilla: 6}, {carta: 2323, casilla: 16}, {carta: 4355, casilla: 3}, {carta: 2224, casilla: 13}],
		guion: [{carta: 3223, casillas: [15]}],
		pasos: [
			{texto: "Mira tu orbe de maná y el coste de la carta marcada. Colócala y observa cómo baja el maná.", condicion: {evento: "place", dueno: "jugador", carta: 2223}, resaltar: {casilla: 8, carta: 2223}},
			{texto: "Te queda poco maná. Arrastra una carta de tu mano a «Sacrificios»: va al Destierro y te da su coste en maná.", condicion: {evento: "sacrifice", dueno: "jugador", origen: "hand"}, resaltar: {carta: 3334}},
			{texto: "Ya puedes pagar la carta grande. Colócala.", condicion: {evento: "place", dueno: "jugador", costeMin: 7}, resaltar: {casilla: 10, carta: 8889}}
		],
		meta: {texto: "Coloca una carta de coste 7 o más después de sacrificar.",
			condicion: {secuencia: [{evento: "sacrifice", dueno: "jugador", origen: "hand"}, {evento: "place", dueno: "jugador", costeMin: 7}]}},
		consejos: "Puedes sacrificar todas las cartas que quieras antes de colocar; el turno solo termina al colocar. Si no tienes ninguna jugada posible (ni sacrificando ni exhumando), pierdes por quedarte sin jugadas.",
		solucion: [{jugar: 2223, casilla: 8}, {sacrificar: 3334}, {jugar: 8889, casilla: 10}]
	},
	{
		titulo: "Bonos de maná",
		introduccion: "Las buenas jugadas dan maná extra. Cada bono sale con su nombre en el centro de la pantalla y su maná vuela a tu orbe.",
		semilla: 104,
		mazos: {azul: [2221, 223, 2023, 2234, 2211, 6007, 1424, 2342, 1145, 4214, 3422, 2414],
			rojo: [2223, 3223, 223, 2201, 2213, 2414, 3143, 3125, 2144, 4232, 1315, 3323]},
		reglas: {START_AUCTION: false},
		previas: [{carta: 2221, casilla: 5}, {carta: 2223, casilla: 14}, {carta: 223, casilla: 6}, {carta: 3223, casilla: 11},
			{carta: 2023, casilla: 8}, {carta: 223, casilla: 12}],
		guion: [{carta: 2201, casillas: [2]}, {carta: 2213, casillas: [9]}],
		pasos: [
			{texto: "¡NEXO! Coloca una carta en una esquina del tablero: las casillas Nexo dan +1.", condicion: {evento: "bonus", dueno: "jugador", tipo: "NEXO"}, resaltar: {casilla: 1, carta: 2234}},
			{texto: "¡PLUS! Completa una línea de 4: +1 por cada carta más allá de 3.", condicion: {evento: "bonus", dueno: "jugador", tipo: "PLUS"}, resaltar: {casilla: 7, carta: 2211}},
			{texto: "¡SUPER! Coloca la carta marcada donde domine 2 cartas a la vez: +1 por cada carta más allá de la primera.", condicion: {evento: "bonus", dueno: "jugador", tipo: "SUPER"}, resaltar: {casilla: 15, carta: 6007}},
			{texto: "¡EXHUMAR! Abre tu cementerio y exhuma una carta: te da su coste en maná y pierdes 1 de vida.", condicion: {evento: "bonus", dueno: "jugador", tipo: "EXHUMAR"}}
		],
		meta: {texto: "Consigue 3 bonos distintos.", condicion: {bonosDistintos: 3}},
		consejos: "Hay bonos raros, como ¡DOMINIO! (dominar una carta por su lado X) y ¡HUMILLACIÓN! (dominar con un 1). Los bonos elementales (¡PRISMA!, ¡AFINIDAD!, ¡ELEMENTAL!) premian las líneas de cartas todas con elemento (todos distintos, alguno repetido o todos iguales) y ¡COMBO! suma +1 por cada tipo de bono más allá del primero en la misma jugada. La ayuda «Bonos de maná» del menú los explica todos.",
		solucion: [{jugar: 2234, casilla: 1}, {jugar: 2211, casilla: 7}, {jugar: 6007, casilla: 15}, {exhumar: 0}]
	},
	{
		titulo: "Elementos",
		introduccion: "Algunas casillas del tablero tienen un elemento (Fuego, Agua, Tierra, Rayo, Hielo, Viento, Veneno o Bosque). Una carta del mismo elemento recibe +1 en sus cuatro valores; cualquier otra carta, incluso una sin elemento, recibe −1. Las esquinas (Nexo) nunca tienen elemento.",
		semilla: 105,
		mazos: {azul: [1233, 4233, 2223, 1424, 4133, 3215, 2342, 1145, 4214, 3422, 2414, 2144],
			rojo: [544, 2414, 3143, 4322, 1234, 3413, 3125, 2144, 4232, 1315, 3323]},
		reglas: {START_AUCTION: false},
		elementos: {6: "FUEGO", 3: "AGUA"},
		previas: [],
		guion: [{carta: 544, casillas: [3]}],
		pasos: [
			{texto: "Mira la casilla de Fuego. Coloca allí tu carta de Fuego: sus valores suben 1.", condicion: {evento: "place", dueno: "rival"}, resaltar: {casilla: 6, carta: 1233}},
			{texto: "El rival colocó una carta neutral en una casilla de Agua: sus valores bajan 1. Aprovéchalo para dominarla.", condicion: {evento: "capture", dueno: "jugador"}, resaltar: {casilla: 7, carta: 4233}}
		],
		meta: {texto: "Domina una carta gracias al +1 o al −1 de un elemento.", condicion: {evento: "capture", dueno: "jugador"}},
		consejos: "Las cartas con un 1 o una X nunca tienen elemento.",
		solucion: [{jugar: 1233, casilla: 6}, {jugar: 4233, casilla: 7}]
	},
	{
		titulo: "Habilidades",
		introduccion: "Muchas cartas tienen una habilidad, con un activador que dice cuándo se dispara: al colocarla, al sacrificarla, al dejar el tablero, mientras está en el tablero, en la mano, como condición para invocarla, al revivir o mientras está en el cementerio.",
		semilla: 106,
		mazos: {azul: [3232, 2223, 1424, 4133, 3215, 2342, 1145, 4214, 3422, 2414, 2144, 3313],
			rojo: [2414, 3143, 4322, 1234, 3413, 3125, 2144, 4232, 1315, 3323, 4124, 4412]},
		reglas: {START_AUCTION: false},
		previas: [],
		guion: [{carta: 2414, casillas: [16]}],
		pasos: [
			{texto: "Pasa el cursor sobre la carta marcada: el recuadro «Habilidad» muestra su texto y su activador.", condicion: {continuar: true}, resaltar: {carta: 3232}},
			{texto: "Colócala: su habilidad se activa y queda anotada en el historial (botón del rayo, arriba a la derecha).", condicion: {evento: "ability", dueno: "jugador"}, resaltar: {casilla: 6, carta: 3232}},
			{texto: "Los efectos se resuelven en orden de lectura, como en un libro, empezando por la esquina del tablero marcada con un triángulo dorado. Esa esquina se sortea en cada partida y vale para los dos jugadores.", condicion: {continuar: true}}
		],
		meta: {texto: "Activa una habilidad y encuéntrala en el historial.", condicion: {evento: "ability", dueno: "jugador"}},
		consejos: "",
		nota: "Los efectos de las habilidades aún no están programados: el prototipo solo muestra y cuenta los activadores. Esta lección se completará cuando se definan las habilidades.",
		solucion: [{continuar: true}, {jugar: 3232, casilla: 6}, {continuar: true}]
	},
	{
		titulo: "Formas de ganar",
		introduccion: "Hasta ahora ganabas dejando a tu rival sin vida. En TRIKA hay más caminos hacia la victoria, y conocerlos te ayuda a atacar y también a defenderte.",
		semilla: 107,
		// cartas del rival débiles (valores <= 3) frente a los 6 de las esquinas azules: ni el guion ni la IA pueden capturarlas
		mazos: {azul: [551, 56, 5501, 1232, 2113, 1112, 1113],
			rojo: [2113, 1202, 111, 2122, 2212, 1212, 1123]},
		reglas: {START_AUCTION: false, VICTORIA_NEXOS: true, VICTORIA_TRIADA: false},
		previas: [{carta: 551, casilla: 1}, {carta: 2113, casilla: 6}, {carta: 56, casilla: 4}, {carta: 1202, casilla: 7},
			{carta: 5501, casilla: 13}, {carta: 111, casilla: 16}],
		guion: [{carta: 2122, casillas: [14]}, {carta: 2212, casillas: [2, 3]}],
		pasos: [
			{texto: "Tu rival pierde si se queda sin vida, si su maná llega a 0 al pagar una carta, si al empezar su turno no puede robar porque su mazo está vacío, si no tiene ninguna jugada posible o si se rinde. Cualquier plan que lo empuje ahí es un plan para ganar.", condicion: {continuar: true}},
			{texto: "Conquista de Nexos: si al terminar tu jugada las 4 esquinas tienen cartas de tu color, ganas al instante. No importa quién puso la carta: una carta que capturaste también cuenta. Fíjate en el aura de las esquinas: cuantos más Nexos tienes, más rápido late.", condicion: {continuar: true}},
			{texto: "Coloca la carta marcada en la casilla marcada: dominará la carta roja de la esquina.", condicion: {evento: "victoria", dueno: "jugador", motivo: "nexos"}, resaltar: {casilla: 12, carta: 1232}}
		],
		meta: {texto: "Captura la última esquina y conquista los 4 Nexos.", condicion: {evento: "victoria", dueno: "jugador", motivo: "nexos"}},
		consejos: "Si tu rival tiene 3 Nexos, protege la cuarta esquina: ocúpala con una carta fuerte o recupera una de las suyas.",
		solucion: [{continuar: true}, {continuar: true}, {jugar: 1232, casilla: 12}]
	},
	{
		titulo: "La Tríada Perfecta",
		introduccion: "Junto a tu marcador hay tres símbolos: horizontal, vertical y diagonal. Se encienden cuando formas líneas en esa dirección, y una sola jugada puede encender varios. Si los enciendes los tres, ganas.",
		semilla: 108,
		mazos: {azul: [3334, 3333, 3234, 3324, 1112, 1113, 1122],
			rojo: [2113, 1212, 2122, 2212, 1202, 111, 1123]},
		reglas: {START_AUCTION: false, VICTORIA_NEXOS: false, VICTORIA_TRIADA: true},
		triada: {azul: ["horizontal", "vertical"]},
		previas: [{carta: 3334, casilla: 1}, {carta: 2113, casilla: 4}, {carta: 3333, casilla: 6}, {carta: 1212, casilla: 9}],
		guion: [{carta: 2122, casillas: [15]}, {carta: 2212, casillas: [14]}],
		pasos: [
			{texto: "Cuidado: si tu rival forma una línea, tus tres marcadores se apagan y empiezas de nuevo. Para defenderte, a veces basta con formar tu propia línea.", condicion: {continuar: true}},
			{texto: "Coloca la carta marcada en la casilla marcada: completa la diagonal 1-6-11.", condicion: {evento: "victoria", dueno: "jugador", motivo: "triada"}, resaltar: {casilla: 11, carta: 3234}},
			{texto: "Más adelante conocerás cartas con habilidades especiales: algunas te harán ganar si reúnes ciertas piezas, como unas llaves. Cuando juegues con ellas, piénsalo dos veces antes de sacrificar una pieza: guardarla te acerca a la victoria.", condicion: {continuar: true}}
		],
		meta: {texto: "Forma una línea diagonal y completa la Tríada Perfecta.", condicion: {evento: "victoria", dueno: "jugador", motivo: "triada"}},
		consejos: "",
		solucion: [{continuar: true}, {jugar: 3234, casilla: 11}, {continuar: true}]
	}
];

/** Relleno de los mazos (cartas baratas y distintas): con mazos de 12 cartas los alumnos no podrían robar (derrota por mazo vacío) en las lecciones largas. */
Game.LECCIONES_RELLENO = [1112, 1113, 1122, 1123, 1132, 1133, 1212, 1213, 1222, 1312, 1313, 1322];
Game.LECCIONES.forEach(function(l) {
	["azul", "rojo"].forEach(function(lado) {
		Game.LECCIONES_RELLENO.forEach(function(id) { if (l.mazos[lado].indexOf(id) < 0) l.mazos[lado].push(id); });
	});
});
