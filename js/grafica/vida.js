"use strict";

/**
 * VIDA DE LOS MENÚS Y LA AVENTURA (26-dic-2026, pedido del usuario): luz, partículas y clima sobre la pantalla de título, los mapas, las escenas y la tienda,
 * y movimiento de los personajes (respiran y reaccionan según su cara). Solo es estético: no toca reglas, semilla, guardado ni el lienzo de la partida.
 *  - Se pega solo a las pantallas (MutationObserver): titulo.js, mapa.js, novela_ui.js y tienda.js no saben que existe.
 *  - Un clima es una lista de fuentes: {t: tipo de TIPOS, n: cuántas, z: [x, y, ancho, alto]} | {t: "brillo", x, y, r, c, v} | {t: "rayo", z, cada: [s, s]}.
 *    En los mapas, z va en píxeles del mapa (1536 x 1024); en lo demás, en milésimas de la pantalla. Sin z = todo.
 *  - Un fondo de escena sin entrada en ESCENAS lleva POR_DEFECTO: añadir lugares no obliga a tocar este archivo.
 *  - Con «Reducir efectos» o prefers-reduced-motion no dibuja ni mueve nada. Solo hay bucle con una de esas pantallas a la vista (30 cuadros por segundo;
 *    si el equipo va lento, la mitad de partículas).
 */
Game.Vida = (function() {
	var V = {};

	/** c: colores | r: radio | vx, vy: velocidad (unidades/s) | s: vida en segundos | a: opacidad | f: forma | luz: suma luz | onda: vaivén | parpadea | gira */
	V.TIPOS = {
		brasas:      {c: ["255,150,60", "255,96,40", "255,210,120"], r: [3, 8], vx: [-14, 22], vy: [-95, -35], s: [2, 4.5], a: 0.95, f: "luz", luz: true, onda: 10, parpadea: true},
		luciernagas: {c: ["214,255,120", "255,226,120"], r: [5, 11], vx: [-14, 14], vy: [-12, 10], s: [3.5, 8], a: 0.9, f: "luz", luz: true, onda: 24, parpadea: true},
		motas:       {c: ["255,214,120", "255,240,200"], r: [3, 8], vx: [-8, 8], vy: [-30, -8], s: [4, 9], a: 0.75, f: "luz", luz: true, onda: 14, parpadea: true},
		espiritus:   {c: ["140,200,255", "200,170,255"], r: [4, 10], vx: [-10, 10], vy: [-36, -10], s: [4, 8], a: 0.8, f: "luz", luz: true, onda: 20, parpadea: true},
		elementos:   {c: ["255,120,60", "80,170,255", "200,150,90", "190,150,255", "150,225,255", "150,220,190", "190,210,70", "110,200,100"], r: [4, 9], vx: [-9, 9], vy: [-34, -10], s: [5, 10], a: 0.7, f: "luz", luz: true, onda: 18, parpadea: true},
		luces:       {c: ["255,255,255", "232,240,255"], r: [2.5, 5], vx: [-12, 12], vy: [-13, 7], s: [6, 12], a: 0.85, f: "luz", luz: true, onda: 34, late: true},
		detenidas:   {c: ["255,220,150", "190,205,255"], r: [3, 7], vx: [0, 0], vy: [-1, 1], s: [9, 16], a: 0.7, f: "luz", luz: true, onda: 0},
		polvo:       {c: ["255,236,200"], r: [2, 5], vx: [-9, 9], vy: [-6, 9], s: [6, 12], a: 0.5, f: "luz", luz: true, onda: 10},
		esporas:     {c: ["190,120,255", "170,235,110"], r: [4, 9], vx: [-8, 8], vy: [-28, -8], s: [4, 8], a: 0.75, f: "luz", luz: true, onda: 16, parpadea: true},
		chispas:     {c: ["190,170,255", "255,255,255"], r: [3, 7], vx: [-30, 30], vy: [-30, 30], s: [0.25, 0.7], a: 1, f: "luz", luz: true, onda: 0},
		nieve:       {c: ["255,255,255"], r: [2.5, 6], vx: [-34, -6], vy: [42, 92], s: [6, 12], a: 0.85, f: "luz", onda: 16},
		ceniza:      {c: ["190,186,196", "120,112,124"], r: [2, 5], vx: [-20, 10], vy: [14, 40], s: [6, 11], a: 0.7, f: "luz", onda: 18},
		lluvia:      {c: ["190,205,255"], r: [16, 30], vx: [-120, -90], vy: [820, 1100], s: [0.6, 1.1], a: 0.35, f: "trazo", onda: 0},
		arena:       {c: ["240,206,140"], r: [14, 34], vx: [150, 300], vy: [-8, 18], s: [1.6, 3.4], a: 0.4, f: "trazo", onda: 0},
		brisa:       {c: ["255,255,255"], r: [26, 60], vx: [120, 210], vy: [-10, 6], s: [2, 4], a: 0.22, f: "trazo", onda: 0},
		hojas:       {c: ["150,170,70", "206,150,60", "186,96,50"], r: [6, 11], vx: [-60, -20], vy: [26, 60], s: [6, 11], a: 0.85, f: "hoja", onda: 26, gira: true},
		niebla:      {c: ["190,196,220"], r: [130, 260], vx: [8, 26], vy: [-2, 2], s: [12, 22], a: 0.17, f: "luz", onda: 0},
		bruma:       {c: ["150,96,205"], r: [70, 150], vx: [5, 18], vy: [-3, 2], s: [9, 16], a: 0.2, f: "luz", onda: 0},
		humo:        {c: ["150,146,152"], r: [16, 40], vx: [6, 18], vy: [-46, -26], s: [3, 5.5], a: 0.3, f: "luz", onda: 6, crece: 1.6},
		vapor:       {c: ["236,236,244"], r: [40, 90], vx: [-6, 14], vy: [-46, -20], s: [4, 8], a: 0.16, f: "luz", onda: 8, crece: 1.2},
		sombras:     {c: ["12,16,30"], r: [150, 260], vx: [14, 26], vy: [-3, 3], s: [22, 36], a: 0.3, f: "luz", onda: 0},
		destellos:   {c: ["255,255,255", "200,235,255"], r: [6, 14], vx: [0, 0], vy: [0, 0], s: [0.9, 2.2], a: 0.85, f: "estrella", luz: true, onda: 0}
	};

	/** Menús: el título, solo unas pocas luces blancas, como luciérnagas (decisión de Yei, 26-dic-2026: ni colores ni brillo de fondo); la tienda, polvo a la luz de una vela. */
	V.MENUS = {
		titulo: [{t: "luces", n: 14}],
		tienda: [{t: "brillo", x: 500, y: 0, r: 520, c: "255,170,80", v: 0.14}, {t: "polvo", n: 26}]
	};

	/** Mapas: cada efecto va sobre lo que está pintado (volcán, faroles, chimeneas...). "" = el mundo. */
	V.MAPAS = {
		"": [
			{t: "sombras", n: 4}, {t: "niebla", n: 3, z: [-100, 20, 420, 190]},
			{t: "brillo", x: 1315, y: 96, r: 95, c: "255,110,40", v: 0.6}, {t: "brasas", n: 22, z: [1296, 70, 40, 26]}, {t: "humo", n: 9, z: [1320, 60, 40, 20]},
			{t: "nieve", n: 34, z: [430, 10, 760, 150]}, {t: "destellos", n: 5, z: [600, 90, 320, 110]},
			{t: "rayo", z: [1110, 230, 320, 110], cada: [4, 9]}, {t: "lluvia", n: 16, z: [1120, 230, 320, 110], v: 0.35},
			{t: "luciernagas", n: 20, z: [150, 500, 460, 300]}, {t: "bruma", n: 6, z: [600, 680, 340, 200]}, {t: "esporas", n: 14, z: [620, 680, 340, 210]},
			{t: "arena", n: 16, z: [980, 560, 380, 250], v: 0.5}, {t: "destellos", n: 12, z: [20, 330, 200, 200]}, {t: "destellos", n: 8, z: [160, 880, 460, 110]}, {t: "destellos", n: 5, z: [1300, 800, 90, 80]},
			{t: "brillo", x: 356, y: 676, r: 55, c: "255,220,130", v: 0.45}, {t: "brillo", x: 518, y: 258, r: 55, c: "255,220,130", v: 0.45}, {t: "brillo", x: 1102, y: 636, r: 55, c: "255,220,130", v: 0.45},
			{t: "motas", n: 5, z: [330, 640, 50, 50]}, {t: "motas", n: 5, z: [495, 220, 50, 50]}, {t: "motas", n: 5, z: [1078, 600, 50, 50]}, {t: "motas", n: 10, z: [850, 220, 150, 80]}
		],
		umbra: [
			{t: "sombras", n: 3}, {t: "bruma", n: 9}, {t: "luciernagas", n: 44},
			{t: "brillo", x: 434, y: 402, r: 46, c: "255,190,90", v: 0.6}, {t: "brillo", x: 519, y: 398, r: 52, c: "255,190,90", v: 0.6}, {t: "brillo", x: 415, y: 471, r: 52, c: "255,190,90", v: 0.6}, {t: "brillo", x: 519, y: 522, r: 52, c: "255,190,90", v: 0.6},
			{t: "destellos", n: 9, z: [880, 365, 160, 60]}, {t: "destellos", n: 5, z: [955, 452, 90, 28]}, {t: "destellos", n: 3, z: [555, 665, 40, 30]},
			{t: "brillo", x: 1452, y: 108, r: 50, c: "255,120,50", v: 0.6}, {t: "brasas", n: 7, z: [1440, 95, 24, 14]}, {t: "humo", n: 5, z: [1455, 80, 30, 16]},
			{t: "hojas", n: 10, z: [1260, 540, 276, 260], v: 0.6}, {t: "motas", n: 8, z: [690, 180, 150, 90]}
		],
		ferrum: [
			{t: "humo", n: 5, z: [840, 396, 14, 8]}, {t: "humo", n: 6, z: [926, 344, 16, 8]}, {t: "humo", n: 5, z: [955, 384, 14, 8]}, {t: "humo", n: 4, z: [396, 800, 16, 8]}, {t: "humo", n: 5, z: [688, 684, 18, 8]},
			{t: "brillo", x: 828, y: 556, r: 60, c: "255,160,60", v: 0.5}, {t: "brillo", x: 964, y: 578, r: 48, c: "255,160,60", v: 0.5}, {t: "brillo", x: 885, y: 668, r: 44, c: "255,160,60", v: 0.5}, {t: "brillo", x: 958, y: 686, r: 44, c: "255,160,60", v: 0.5},
			{t: "brillo", x: 308, y: 572, r: 60, c: "255,180,80", v: 0.4}, {t: "brillo", x: 1330, y: 350, r: 70, c: "255,180,80", v: 0.4}, {t: "brasas", n: 8, z: [800, 540, 180, 60]},
			{t: "rayo", z: [20, 10, 200, 110], cada: [5, 11]}, {t: "rayo", z: [1410, 10, 110, 100], cada: [6, 13]}, {t: "rayo", z: [20, 890, 220, 110], cada: [7, 14]}, {t: "rayo", z: [1330, 900, 180, 100], cada: [6, 12]},
			{t: "chispas", n: 5, z: [1202, 52, 14, 14]}, {t: "chispas", n: 3, z: [1128, 142, 12, 12]}, {t: "chispas", n: 3, z: [1266, 112, 12, 12]},
			{t: "nieve", n: 24, z: [1010, 60, 420, 200], v: 0.5}, {t: "destellos", n: 8, z: [560, 740, 180, 150]}, {t: "niebla", n: 5}
		]
	};

	/** Escenas de la novela, por fondo (Game.FONDOS). */
	V.POR_DEFECTO = [{t: "polvo", n: 26}];
	V.ESCENAS = {
		molino_interior: [{t: "polvo", n: 40}], molen_noche: [{t: "luciernagas", n: 22}, {t: "niebla", n: 4, z: [-100, 620, 1100, 300]}],
		sendero_faroles: [{t: "luciernagas", n: 26}, {t: "niebla", n: 5, z: [-100, 560, 1100, 360]}], claro_quemado: [{t: "ceniza", n: 30}, {t: "esporas", n: 18, z: [0, 450, 1000, 500]}],
		molino_greta: [{t: "hojas", n: 11}, {t: "motas", n: 14}], claro_santuarios: [{t: "motas", n: 34}, {t: "niebla", n: 3, z: [-100, 620, 1100, 300]}],
		pozas_luna: [{t: "luciernagas", n: 18}, {t: "destellos", n: 14, z: [150, 560, 700, 260]}], atajo_rio: [{t: "destellos", n: 16, z: [100, 540, 800, 320]}, {t: "luciernagas", n: 12}],
		cruce_caminos: [{t: "hojas", n: 14}, {t: "motas", n: 10}], camino_ferrum: [{t: "hojas", n: 10}, {t: "polvo", n: 20}], camino_noche: [{t: "hojas", n: 6}, {t: "niebla", n: 4, z: [-100, 560, 1100, 300]}],
		plaza_reloj: [{t: "vapor", n: 6, z: [0, 500, 1000, 450]}, {t: "polvo", n: 16}], casa_empenos: [{t: "polvo", n: 38}],
		sotano_estatuas: [{t: "polvo", n: 26}, {t: "niebla", n: 5, z: [-100, 640, 1100, 320]}], galeria_horas: [{t: "detenidas", n: 60}],
		tejados: [{t: "nieve", n: 55}, {t: "vapor", n: 3, z: [0, 500, 1000, 400]}], coliseo: [{t: "brasas", n: 14, z: [0, 500, 1000, 450]}, {t: "polvo", n: 16}], vivero_entrada: [{t: "luciernagas", n: 22}], vivero_fondo: [{t: "luciernagas", n: 16}, {t: "destellos", n: 9, z: [100, 640, 800, 220]}],
		astillero_dique: [{t: "polvo", n: 26}], astillero_bodega: [{t: "polvo", n: 22}], canales: [{t: "vapor", n: 9, z: [0, 450, 1000, 500]}, {t: "destellos", n: 9, z: [100, 640, 800, 220]}],
		mercado_abierta: [{t: "motas", n: 30}], mercado_cerrada: [{t: "polvo", n: 22}, {t: "bruma", n: 6, z: [0, 600, 1000, 350]}],
		talleres: [{t: "brasas", n: 32, z: [0, 450, 1000, 520]}, {t: "vapor", n: 5, z: [0, 450, 1000, 450]}],
		pararrayos: [{t: "lluvia", n: 60}, {t: "rayo", z: [80, 20, 840, 420], cada: [4, 9], destello: 0.16}], cima_tormenta: [{t: "lluvia", n: 80}, {t: "rayo", z: [60, 10, 880, 450], cada: [3, 7], destello: 0.18}],
		cima_calma: [{t: "motas", n: 26}, {t: "brisa", n: 5}], cima_violeta: [{t: "brisa", n: 5}], convocatoria_luces: [{t: "elementos", n: 40}], despertar_tablero: [{t: "motas", n: 46}, {t: "espiritus", n: 12}],
		espiritu_candado: [{t: "espiritus", n: 30}], sotano_murales: [{t: "polvo", n: 26}], estatua_sin_rostro: [{t: "polvo", n: 24}, {t: "espiritus", n: 8}], torre_dos_sombras: [{t: "polvo", n: 22}], vitral_luna: [{t: "polvo", n: 20}], torre_una_sombra: [{t: "polvo", n: 22}],
		final_mano_abierta: [{t: "motas", n: 40}, {t: "hojas", n: 6}], final_mano_cerrada: [{t: "detenidas", n: 34}, {t: "ceniza", n: 12}],
		nexo: [{t: "motas", n: 36}], costa: [{t: "brisa", n: 7}, {t: "destellos", n: 18, z: [50, 480, 900, 300]}], islas_cielo: [{t: "brisa", n: 9}, {t: "niebla", n: 6}, {t: "hojas", n: 5}],
		isla_niebla: [{t: "niebla", n: 14}, {t: "espiritus", n: 10}], glaciar: [{t: "nieve", n: 70}, {t: "destellos", n: 8}], crater: [{t: "brasas", n: 48}, {t: "ceniza", n: 14}],
		desierto: [{t: "arena", n: 30}, {t: "polvo", n: 14}], arena: [{t: "polvo", n: 24}, {t: "motas", n: 16}], zona_muerta: [{t: "esporas", n: 30}, {t: "bruma", n: 9, z: [-50, 450, 1050, 500]}]
	};
	/** Lo que también pasa por delante de los personajes: pocas, más grandes y rápidas. */
	V.DELANTE = {nieve: 9, lluvia: 14, brasas: 6, hojas: 3, luciernagas: 4, arena: 7, ceniza: 5, motas: 5, esporas: 4};

	// ---------------------------------------------------------------- partículas (sin pantalla)

	function entre(p) { return p[0] + Math.random() * (p[1] - p[0]); }
	function uno(l) { return l[Math.floor(Math.random() * l.length)]; }

	/** Convierte una lista de fuentes en un clima. ancho y alto = medida de sus coordenadas; densidad 0-1. */
	V.crear = function(fuentes, ancho, alto, densidad, grande) {
		var cl = {ancho: ancho, alto: alto, p: [], brillos: [], rayos: [], destello: 0, t: 0};
		fuentes.forEach(function(f) {
			if (f.t === "brillo") { cl.brillos.push({x: f.x, y: f.y, r: f.r, c: f.c, v: f.v, d: Math.random() * 9}); return; }
			if (f.t === "rayo") { cl.rayos.push({z: f.z, cada: f.cada, destello: f.destello || 0, falta: entre(f.cada) * 0.6, vive: 0, l: []}); return; }
			for (var i = 0, n = Math.max(1, Math.round(f.n * densidad)); i < n; i++) {
				var p = {f: f, k: V.TIPOS[f.t], g: grande || 1};
				V.nacer(p, cl);
				p.t = Math.random() * p.s;   // ya repartidas al empezar
				p.x += p.vx * p.t; p.y += p.vy * p.t;
				cl.p.push(p);
			}
		});
		return cl;
	};
	V.nacer = function(p, cl) {
		var k = p.k, z = p.f.z || [0, 0, cl.ancho, cl.alto], v = (p.f.v || 1) * p.g;
		p.t = 0; p.s = entre(k.s) / Math.sqrt(p.g); p.r = entre(k.r) * p.g * (k.f === "trazo" && p.f.v ? p.f.v : 1);
		p.vx = entre(k.vx) * v; p.vy = entre(k.vy) * v;
		p.x = z[0] + Math.random() * z[2]; p.y = z[1] + Math.random() * z[3];
		if (!p.f.z && k.vy[0] > 30) p.y = -40 - Math.random() * cl.alto * 0.4;   // lo que cae entra por arriba
		if (!p.f.z && k.vx[0] > 100) p.x = -80 - Math.random() * cl.ancho * 0.4;   // el viento, por la izquierda
		if (!p.f.z && k.f === "trazo" && k.vy[0] > 100) p.x = Math.random() * cl.ancho * 1.15;
		p.c = uno(k.c); p.d = Math.random() * 6.28; p.o = 0.8 + Math.random() * 1.6; p.gx = 0;
	};
	V.mover = function(cl, dt) {
		cl.t += dt;
		cl.p.forEach(function(p) {
			p.t += dt;
			if (p.t >= p.s || (!p.f.z && (p.y > cl.alto + 60 || p.x > cl.ancho + 340))) { V.nacer(p, cl); return; }
			p.x += p.vx * dt; p.y += p.vy * dt;
			p.gx = p.k.onda ? Math.sin(p.d + p.t * p.o) * p.k.onda : 0;
		});
		cl.destello = Math.max(0, cl.destello - dt * 0.5);
		cl.rayos.forEach(function(r) {
			r.vive = Math.max(0, r.vive - dt);
			if ((r.falta -= dt) > 0) return;
			r.falta = entre(r.cada); r.vive = 0.42; r.l = V.trazarRayo(r.z); cl.destello = r.destello;
		});
	};
	/** Línea quebrada entre dos puntos: cada tramo se parte por la mitad y se desvía, cada vez menos. */
	function quebrar(a, b, desvio, z) {
		var l = [a, b], n, i, m;
		for (n = 0; n < 5; n++) {
			m = [l[0]];
			for (i = 1; i < l.length; i++) {
				m.push([Math.min(z[0] + z[2], Math.max(z[0], (l[i - 1][0] + l[i][0]) / 2 + (Math.random() - 0.5) * desvio)), (l[i - 1][1] + l[i][1]) / 2], l[i]);
			}
			l = m;
			desvio *= 0.52;
		}
		return l;
	}
	/** Un rayo que baja por la zona: el tronco y tres ramas finas. @return {number[][][]} */
	V.trazarRayo = function(z) {
		var x = z[0] + z[2] * (0.15 + Math.random() * 0.7), alto = z[3], fin = [Math.min(z[0] + z[2], Math.max(z[0], x + (Math.random() - 0.5) * alto * 0.7)), z[1] + alto];
		var t = quebrar([x, z[1]], fin, alto * 0.3, z), l = [t], i, d;
		for (i = 0; i < 3; i++) {
			d = t[6 + Math.floor(Math.random() * 16)];
			l.push(quebrar(d, [Math.min(z[0] + z[2], Math.max(z[0], d[0] + (Math.random() < 0.5 ? -1 : 1) * alto * (0.12 + Math.random() * 0.2))), Math.min(z[1] + alto, d[1] + alto * (0.15 + Math.random() * 0.2))], alto * 0.09, z));
		}
		return l;
	};
	/** Opacidad de una partícula: entra y sale suave; si parpadea, vibra; si late, se enciende y se apaga despacio, como una luciérnaga. */
	V.alfa = function(p) {
		var u = p.t / p.s, a = Math.min(1, u * 5, (1 - u) * 3.3);
		return Math.max(0, p.k.a * a * (p.k.late ? 0.06 + 0.94 * Math.pow(0.5 + 0.5 * Math.sin(p.d + p.t * p.o), 2) : p.k.parpadea ? 0.62 + 0.38 * Math.sin(p.d + p.t * p.o * 3) : 1));
	};

	// ---------------------------------------------------------------- dibujo

	var manchas = {};
	/** Mancha de luz de un color, dibujada una sola vez. */
	function mancha(c) {
		if (manchas[c]) return manchas[c];
		var m = document.createElement("canvas"), x, g;
		m.width = m.height = 64;
		x = m.getContext("2d");
		g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
		g.addColorStop(0, "rgba(" + c + ",1)"); g.addColorStop(0.3, "rgba(" + c + ",0.72)"); g.addColorStop(0.62, "rgba(" + c + ",0.22)"); g.addColorStop(1, "rgba(" + c + ",0)");
		x.fillStyle = g;
		x.fillRect(0, 0, 64, 64);
		return (manchas[c] = m);
	}
	function pintarLuz(x, c, px, py, r) { x.drawImage(mancha(c), px - r, py - r, r * 2, r * 2); }

	function dibujar(x, cl, w, h) {
		var ex = w / cl.ancho, ey = h / cl.alto, e = cl.mapa ? ex : Math.min(w, h * 1.3) / 1000, i;   // e: tamaño; en pantallas de pie no crecen
		x.setTransform(1, 0, 0, 1, 0, 0);
		x.clearRect(0, 0, w, h);
		cl.brillos.forEach(function(b) {
			x.globalCompositeOperation = "lighter";
			x.globalAlpha = b.v * (0.72 + 0.16 * Math.sin(cl.t * 1.7 + b.d) + 0.12 * Math.sin(cl.t * 5.3 + b.d * 2));
			pintarLuz(x, b.c, b.x * ex, b.y * ey, b.r * (cl.mapa ? ex : Math.max(ex, ey)));
		});
		cl.p.forEach(function(p) {
			var a = V.alfa(p), px = (p.x + p.gx) * ex, py = p.y * ey, k = p.k, r = p.r * e * (p.r < 40 && k.f !== "trazo" ? (cl.mapa ? 1.9 : 1.6) : 1);   // las pequeñas, más grandes: se ven sobre un fondo pintado
			if (a < 0.02) return;
			x.globalAlpha = a;
			x.globalCompositeOperation = k.luz ? "lighter" : "source-over";
			if (k.f === "luz") {
				pintarLuz(x, p.c, px, py, r * (1 + (k.crece || 0) * p.t / p.s));
				if (k.luz) pintarLuz(x, k.late ? "255,255,255" : "255,250,235", px, py, r * 0.42);   // núcleo encendido
			}
			else if (k.f === "trazo") {
				var v = Math.sqrt(p.vx * p.vx * ex * ex + p.vy * p.vy * ey * ey) || 1;
				x.strokeStyle = "rgb(" + p.c + ")"; x.lineWidth = Math.max(1, 1.5 * e * p.g);
				x.beginPath(); x.moveTo(px, py); x.lineTo(px - p.vx * ex / v * r, py - p.vy * ey / v * r); x.stroke();
			} else if (k.f === "estrella") {
				pintarLuz(x, p.c, px, py, r * 0.6);
				x.drawImage(mancha(p.c), px - r * 1.3, py - r * 0.09, r * 2.6, r * 0.18);
				x.drawImage(mancha(p.c), px - r * 0.09, py - r * 1.3, r * 0.18, r * 2.6);
			} else {   // hoja
				x.save();
				x.translate(px, py); x.rotate(p.d + p.t * p.o); x.scale(1, 0.35 + 0.3 * Math.sin(p.d + p.t * p.o * 1.7));
				x.fillStyle = "rgb(" + p.c + ")";
				x.beginPath(); x.moveTo(-r, 0); x.quadraticCurveTo(0, -r, r, 0); x.quadraticCurveTo(0, r, -r, 0); x.fill();
				x.restore();
			}
		});
		x.globalCompositeOperation = "lighter";
		cl.rayos.forEach(function(r) {
			if (!r.vive) return;
			var a = r.vive / 0.42, m = r.l[0][16];
			x.globalAlpha = a * 0.6;
			pintarLuz(x, "170,150,255", m[0] * ex, m[1] * ey, r.z[3] * ey * 0.9);
			for (i = 0; i < 2; i++) {
				x.globalAlpha = a * (i ? 1 : 0.4);
				x.strokeStyle = i ? "#f4f0ff" : "rgb(170,140,255)";
				r.l.forEach(function(rama, k) {
					x.lineWidth = Math.max(0.7, (i ? 2.2 : 7) * (k ? 0.45 : 1) * (cl.mapa ? 0.8 : e));
					x.beginPath();
					rama.forEach(function(q, j) { x[j ? "lineTo" : "moveTo"](q[0] * ex, q[1] * ey); });
					x.stroke();
				});
			}
		});
		if (cl.destello > 0) { x.globalAlpha = cl.destello; x.fillStyle = "#cfd4ff"; x.fillRect(0, 0, w, h); }
		x.globalAlpha = 1;
		x.globalCompositeOperation = "source-over";
	}

	// ---------------------------------------------------------------- pantallas

	var capas = [];         // {lienzo, clima}: lo que se dibuja ahora
	var clave = "";         // qué pantalla, mapa o fondo muestran las capas
	var andando = false, ultimo = 0, lento = 0, densidad = 1, raton = [0, 0], suave = [0, 0];

	function el(id) { return document.getElementById(id); }
	function visible(id) { var e = el(id); return !!e && e.hidden === false; }
	function quieto() { return Game.MapaUI ? Game.MapaUI.quieto() : !!(Game.settings && Game.settings.REDUCED_FX); }

	/** Qué toca animar: la pantalla de más arriba. "" = nada (partida, Mazos, Álbum...). */
	V.pantalla = function() {
		if (quieto()) return "";
		if (visible("novela")) return "novela";
		if (visible("tienda")) return "tienda";
		if (visible("mazos") || visible("album")) return "";
		if (visible("aventura")) return "aventura";
		return visible("titulo") ? "titulo" : "";
	};

	function lienzo(padre, antes, z) {
		var c = document.createElement("canvas");
		c.className = "vida-lienzo";
		c.setAttribute("aria-hidden", "true");
		c.style.cssText = "position:" + (padre.id === "titulo" || padre.id === "tienda" ? "fixed" : "absolute") + ";left:0;top:0;width:100%;height:100%;pointer-events:none;" + (z ? "z-index:" + z + ";" : "");
		padre.insertBefore(c, antes || null);
		return c;
	}
	function capa(padre, antes, z, clima) { capas.push({lienzo: lienzo(padre, antes, z), clima: clima}); }
	function quitar() {
		capas.forEach(function(k) { if (k.lienzo.parentNode) k.lienzo.parentNode.removeChild(k.lienzo); });
		capas = [];
	}

	/** Pone las capas de la pantalla que se ve; si ya están, no hace nada. */
	function montar(q) {
		var e, n = q, mapa, f, tipos, c;
		if (q === "novela") n += ":" + (Game.NovelaUI.fondo || "");
		if (q === "aventura") n += ":" + Game.MapaUI.region;
		if (n === clave && capas.length && capas.every(function(k) { return k.lienzo.isConnected; })) return;
		if (n === clave && q === "aventura" && capas.length === 1) {   // el mapa se redibuja al elegir un lugar: el mismo clima sigue donde estaba
			mapa = el("av-mapa");
			f = mapa && mapa.querySelector("svg.av-rutas");
			if (f) { mapa.insertBefore(capas[0].lienzo, f); return; }
		}
		quitar();
		clave = n;
		if (q === "titulo" || q === "tienda") {
			e = el(q);
			capa(e, e.firstChild, "-1", V.crear(V.MENUS[q], 1000, 1000, densidad));
		} else if (q === "aventura") {
			mapa = el("av-mapa");
			f = mapa && mapa.querySelector("svg.av-rutas");
			if (!f) { clave = ""; return; }
			c = V.crear(V.MAPAS[Game.MapaUI.region] || [{t: "motas", n: 20}, {t: "sombras", n: 3}], 1536, 1024, densidad);
			c.mapa = true;
			capa(mapa, f, "", c);   // debajo de las rutas y los lugares
		} else if (q === "novela") {
			e = el("novela");
			f = e.querySelector(".nv-escena");
			if (!f) { clave = ""; return; }
			tipos = V.ESCENAS[Game.NovelaUI.fondo] || V.POR_DEFECTO;
			capa(e, f, "", V.crear(tipos, 1000, 1000, densidad));
			c = tipos.filter(function(x) { return V.DELANTE[x.t]; }).map(function(x) { return {t: x.t, n: V.DELANTE[x.t]}; });
			if (c.length) capa(e, f.nextSibling, "", V.crear(c, 1000, 1000, densidad, 1.9));
		}
	}

	function medir(k) {
		var c = k.lienzo, w = c.clientWidth, h = c.clientHeight, e = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(1300000 / Math.max(1, w * h)));
		w = Math.round(w * e); h = Math.round(h * e);
		if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
	}

	/** Profundidad: con el ratón, el fondo y los personajes se desplazan un poco en sentidos opuestos. */
	function profundidad(q) {
		if (q !== "novela") return;
		var e = el("novela");
		suave[0] += (raton[0] - suave[0]) * 0.08; suave[1] += (raton[1] - suave[1]) * 0.08;
		e.style.setProperty("--vx", suave[0].toFixed(3)); e.style.setProperty("--vy", suave[1].toFixed(3));
	}

	function cuadro(ahora) {
		var q = V.pantalla(), dt;
		if (!q) { andando = false; quitar(); clave = ""; clases(); return; }
		requestAnimationFrame(cuadro);
		dt = ahora - ultimo;
		if (dt < 30) return;
		ultimo = ahora;
		// equipo lento: la mitad de partículas (una vez)
		lento = (dt > 60 && dt < 500) ? lento + 1 : Math.max(0, lento - 1);
		if (lento > 45 && densidad === 1) { densidad = 0.5; clave = ""; }
		montar(q);
		profundidad(q);
		capas.forEach(function(k) {
			medir(k);
			V.mover(k.clima, Math.min(dt, 100) / 1000);
			if (k.lienzo.width && k.lienzo.height) dibujar(k.lienzo.getContext("2d"), k.clima, k.lienzo.width, k.lienzo.height);
		});
	}
	function clases() { if (document.body && document.body.classList) document.body.classList[quieto() ? "remove" : "add"]("con-vida"); }

	/** Una pantalla se abrió, se cerró o se redibujó. */
	V.revisar = function() {
		clases();
		if (andando || !V.pantalla()) return;
		andando = true;
		ultimo = 0;
		requestAnimationFrame(cuadro);
	};
	V.andando = function() { return andando; };

	// ---------------------------------------------------------------- movimiento de botones y personajes (solo con body.con-vida)

	V.CSS = [
		// botones del título: entran en cascada y el elegido lleva un reflejo de luz
		"@keyframes vidaEntra { from { opacity: 0; translate: 0 14px; } }",
		"@keyframes vidaReflejo { 0% { transform: translateX(-130%) skewX(-20deg); } 45%, 100% { transform: translateX(430%) skewX(-20deg); } }",
		".con-vida #titulo .titulo-panel > button { animation: vidaEntra 0.38s ease-out backwards; position: relative; overflow: hidden; }",
		[2, 3, 4, 5, 6, 7, 8, 9].map(function(i) { return ".con-vida #titulo .titulo-panel > button:nth-of-type(" + i + ") { animation-delay: " + (i - 1) * 45 + "ms; }"; }).join("\n"),
		".con-vida #titulo .titulo-panel > button.sel::after { content: \"\"; position: absolute; top: 0; bottom: 0; left: 0; width: 26%; background: linear-gradient(90deg, transparent, rgba(255, 232, 170, 0.28), transparent); animation: vidaReflejo 3.4s ease-in-out infinite; pointer-events: none; }",
		// mapa: la guía flota sobre su lugar
		"@keyframes vidaFlota { 50% { translate: 0 -7%; } }",
		".con-vida #av-ficha { animation: vidaFlota 2.4s ease-in-out infinite; }",
		// escenas: el fondo respira muy despacio y los personajes están vivos
		"@keyframes vidaFondo { from { scale: 1.03; } to { scale: 1.09; } }",
		".con-vida #novela .nv-fondo { animation: vidaFondo 26s ease-in-out infinite alternate; translate: calc(var(--vx, 0) * -9px) calc(var(--vy, 0) * -6px); }",
		".con-vida #novela .nv-escena { translate: calc(var(--vx, 0) * 7px) calc(var(--vy, 0) * 2px); }",
		"@keyframes vidaRespira { 50% { scale: 1.004 1.011; } }",
		"@keyframes vidaHabla { 40% { translate: 0 -7px; } }",
		"@keyframes vidaSalta { 25% { translate: 0 -20px; } 55% { translate: 0 3px; } 75% { translate: 0 -5px; } }",
		"@keyframes vidaTiembla { 20%, 60% { translate: -6px 0; } 40%, 80% { translate: 6px 0; } }",
		"@keyframes vidaDuda { 35% { rotate: -1.3deg; } 70% { rotate: 1deg; } }",
		"@keyframes vidaDecae { 60%, 80% { translate: 0 9px; } }",
		".con-vida #novela .nv-fig { transform-origin: 50% 100%; }",
		".con-vida #novela .nv-fig.esta { animation: vidaRespira 4.8s ease-in-out infinite; }",
		".con-vida #novela .nv-fig.d.esta { animation-delay: -1.7s; }"
	].concat([["", "vidaHabla 0.42s"], [":alegre", "vidaSalta 0.62s"], [":sorpresa", "vidaSalta 0.42s"], [":enojo", "vidaTiembla 0.4s"], [":duda", "vidaDuda 1.3s"], [":tristeza", "vidaDecae 1.8s"]].map(function(x) {
		return ".con-vida #novela .nv-fig.esta.habla" + (x[0] ? "[data-clave$=\"" + x[0] + "\"]" : "") + " { animation: vidaRespira 4.8s ease-in-out infinite, " + x[1] + " ease-out; animation-delay: 0s; }";
	})).concat([
		// carta de la historia: rayos de luz que giran detrás
		"@keyframes vidaGira { to { transform: rotate(360deg); } }",
		".con-vida #novela .nv-carta { position: relative; isolation: isolate; }",
		".con-vida #novela .nv-carta::before { content: \"\"; position: absolute; z-index: -1; left: 50%; top: 46%; width: min(620px, 92vh); height: min(620px, 92vh); margin: calc(min(620px, 92vh) / -2) 0 0 calc(min(620px, 92vh) / -2); border-radius: 50%; background: repeating-conic-gradient(rgba(255, 220, 140, 0.34) 0deg 7deg, transparent 13deg 24deg, rgba(255, 220, 140, 0) 30deg); -webkit-mask-image: radial-gradient(circle, #000 22%, transparent 68%); mask-image: radial-gradient(circle, #000 22%, transparent 68%); animation: vidaGira 40s linear infinite; pointer-events: none; }"
	]).join("\n");

	V.setup = function() {
		if (typeof document === "undefined" || typeof MutationObserver !== "function" || !document.head) return;
		var s = document.createElement("style"), o = new MutationObserver(V.revisar);
		s.textContent = V.CSS;
		document.head.appendChild(s);
		["titulo", "aventura", "novela", "tienda", "mazos", "album"].forEach(function(id) { var e = el(id); if (e) o.observe(e, {attributes: true, attributeFilter: ["hidden"]}); });
		window.addEventListener("pointermove", function(ev) {
			if (ev.pointerType !== "touch") raton = [ev.clientX / window.innerWidth * 2 - 1, ev.clientY / window.innerHeight * 2 - 1];
		}, {passive: true});
		V.revisar();
	};

	return V;
})();
