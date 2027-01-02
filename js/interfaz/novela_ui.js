"use strict";

/**
 * PANTALLA DE LA NOVELA (#novela, 25-dic-2026): dibuja las escenas de la Aventura que cuenta Game.Novela. Fondo pintado (o sus tres tonos si no tiene
 * imagen), hasta tres personajes de medio cuerpo —quien no habla queda en penumbra—, la guía posada en la caja, historial, avance automático y Saltar.
 * Personajes: con ilustración (Game.personajeArte, js/datos/personajes_arte.js), esa; los espíritus de una carta, su propia ilustración en un medallón; los demás, una
 * figura en penumbra dibujada por código (`silueta`) cuya cara cambia con la expresión.
 * Ajustes en localStorage «trika.novela»: {vel: 0-3, letra: 0-2, auto: bool}. Teclado: Intro, espacio o → sigue; 1-3 o flechas eligen; H historial;
 * A automático; Esc salta la escena.
 */
Game.NovelaUI = {
	CLAVE: "trika.novela",
	VELOCIDADES: [["Lenta", 42], ["Normal", 24], ["Rápida", 10], ["Inmediata", 0]],
	LETRAS: [["Normal", 1], ["Grande", 1.2], ["Muy grande", 1.4]],

	S: null,          // sesión de Game.Novela
	paso: null,       // lo que se está viendo
	alFin: null,
	ajustes: null,
	letras: 0,        // letras visibles del texto actual
	turno: 0,         // cambia con cada paso: los temporizadores viejos no hacen nada
	fondo: "", musica: "", capa: 0, foco: "",

	el: function(id) { return (typeof document !== "undefined") ? document.getElementById(id || "novela") : null; },
	abierta: function() { var e = Game.NovelaUI.el(); return !!e && e.hidden === false && !!Game.NovelaUI.S; },
	uno: function(sel) { var e = Game.NovelaUI.el(); return e && e.querySelector ? e.querySelector(sel) : null; },
	quieto: function() { return Game.MapaUI ? Game.MapaUI.quieto() : !!(Game.settings && Game.settings.REDUCED_FX); },
	sonar: function(k) { if (Game.Sound && Game.Sound.play) Game.Sound.play(k); },
	esc: function(s) { return Game.Tutorial.esc(s); },

	leerAjustes: function() {
		var a = {vel: 1, letra: 0, auto: false}, r = null;
		try { r = JSON.parse(window.localStorage.getItem(Game.NovelaUI.CLAVE) || "null"); } catch (e) { r = null; }
		if (r && r.vel >= 0 && r.vel <= 3 && r.vel === Math.floor(r.vel)) a.vel = r.vel;
		if (r && r.letra >= 0 && r.letra <= 2 && r.letra === Math.floor(r.letra)) a.letra = r.letra;
		if (r && r.auto === true) a.auto = true;
		return a;
	},
	guardarAjustes: function() { try { window.localStorage.setItem(Game.NovelaUI.CLAVE, JSON.stringify(Game.NovelaUI.ajustes)); } catch (e) { /* solo esta sesión */ } },

	// ---------------------------------------------------------------- figuras
	/** Rasgos de cada figura en penumbra: [alto, ancho de hombros, tocado, extras]. */
	RASGOS: {
		milo: [0.66, 0.72, "melena", "lentes"], tam: [0.7, 0.74, "gorra", "farol"], greta: [0.96, 1.14, "trenza", ""], bram_kessel: [1, 1.16, "revuelto", ""],
		maestra_odila: [1.04, 0.88, "mono", ""], rhea_vorn: [1, 0.98, "melena", "panuelo"], tesa: [0.96, 0.86, "corto", "gafas"], otto: [0.86, 0.8, "corto", "lentes barba"],
		hob_calder: [1, 1.2, "corto", "bigote"], cirel: [0.84, 0.86, "mono", "baston"], corvin_dast: [1.08, 1, "corto", "cuello"], ivo_sarn: [1.02, 0.88, "revuelto", "cuello"],
		nell: [0.98, 1.04, "ala", ""], edda_krell: [1, 0.8, "mono", "lentes"], lotte_brenn: [0.96, 1.12, "panuelo", ""], lorne_vey: [1, 0.86, "", "lentes"],
		novato_del_torneo: [0.92, 0.78, "revuelto", ""], oren: [1.04, 1.16, "corto", "barba baston"], maren: [0.98, 0.92, "trenza", ""], invocador_viento: [1.02, 0.84, "corto", "panuelo"],
		vesna: [1.04, 0.86, "mono", "cuello"], invocadora_tormentas: [1, 0.94, "puas", "baston"], brann: [1.08, 1.28, "corto", "barba"], invocador_desierto: [0.98, 0.86, "turbante", "barba"],
		varek: [1.1, 0.9, "capucha", "farol"], encadenador: [1.04, 1.06, "capucha", ""], encapuchado: [1.12, 0.96, "capucha", "baston"], doxy: [0.98, 0.86, "mono", ""], tik: [0.96, 0.9, "melena", ""], tok: [0.96, 0.9, "trenza", ""], penny_fairweather: [0.95, 0.96, "gorra", "panuelo"], monty_flick: [1.04, 0.82, "ala", "bigote"], anunciador: [1.06, 0.94, "melena", ""], tabitha: [0.92, 0.94, "mono", ""], quincy_tack: [1.14, 0.84, "ala", "bigote"], celia: [0.92, 1, "panuelo", ""], paso_curioso: [0.98, 0.9, "ala", ""], paso_calculista: [0.98, 0.88, "corto", "lentes"],
		paso_veterano: [1, 1, "capucha", "baston"],
		rugo: [1.12, 1.4, "puas", ""], lord_gideon: [1.06, 1.36, "corto", "bigote"], lazuli: [1, 0.88, "arlequin", ""], valeria: [1.06, 1.08, "puas", "cuello"], candy_pop: [0.98, 0.84, "mono", ""],
		ventisca: [1.06, 1, "trenza", "cuello"], rosalind: [1, 0.9, "ala", ""], ambar: [1.06, 1.12, "melena", ""], honey: [0.66, 0.7, "melena", ""], billy: [1.02, 1, "ala", "panuelo"],
		gideon_pod: [1, 0.94, "revuelto", "panuelo"], alistair: [1.04, 1.08, "gorra", "bigote baston"], rowan: [1.04, 0.94, "ala", "cuello"], sparky: [0.94, 0.82, "puas", ""],
		hamish_bacon: [0.98, 1.06, "capucha", ""], cedric: [1.02, 1.1, "ala", "bigote"], coralie_fisher: [1, 0.98, "trenza", "baston"], ruby_holloway: [1, 1.06, "melena", ""], locke: [1, 0.84, "revuelto", ""], belladonna_flamel: [1, 0.9, "melena", "panuelo"],
		cassandra: [1, 0.96, "capucha", ""], thomas_vance: [1.1, 1.1, "turbante", "barba baston"], rusty_hamish: [1.08, 1.4, "turbante", "barba"], owen_smith: [1.04, 1.3, "corto", "barba"], nora_croft: [1, 0.9, "melena", "cuello"], otis_boone: [1.02, 1, "panuelo", "baston"]
	},
	/** Ojos y boca según la expresión, centrados en (0, 0) y con los ojos a ±18. */
	cara: function(e) {
		var ojos = {
			neutral: '<ellipse cx="-18" cy="0" rx="4.4" ry="5"/><ellipse cx="18" cy="0" rx="4.4" ry="5"/>',
			alegre: '<path d="M-26 3Q-18 -8 -10 3M10 3Q18 -8 26 3"/>',
			enojo: '<ellipse cx="-17" cy="2" rx="4.2" ry="4"/><ellipse cx="17" cy="2" rx="4.2" ry="4"/><path d="M-28 -13L-9 -5M28 -13L9 -5"/>',
			sorpresa: '<circle cx="-18" cy="0" r="6.4"/><circle cx="18" cy="0" r="6.4"/><path d="M-27 -16Q-18 -21 -10 -16M10 -16Q18 -21 27 -16"/>',
			duda: '<ellipse cx="-18" cy="0" rx="4.4" ry="5"/><ellipse cx="18" cy="0" rx="4.4" ry="3"/><path d="M-27 -9L-10 -11M10 -15Q18 -20 27 -15"/>',
			tristeza: '<ellipse cx="-18" cy="3" rx="4.2" ry="3.6"/><ellipse cx="18" cy="3" rx="4.2" ry="3.6"/><path d="M-28 -5L-11 -12M28 -5L11 -12"/>'
		}, boca = {neutral: "M-8 32H8", alegre: "M-14 27Q0 43 14 27", enojo: "M-10 34Q0 28 10 34", sorpresa: "M-4 33a4 5 0 1 0 8 0a4 5 0 1 0 -8 0", tristeza: "M-10 36Q0 27 10 36", duda: "M-9 34L9 30"};
		return (ojos[e] || ojos.neutral) + '<path d="' + (boca[e] || boca.neutral) + '"/>';
	},
	/** Figura en penumbra (SVG puro) con el color del personaje a contraluz. */
	silueta: function(q, e) {
		var U = Game.NovelaUI, N = Game.NPCS[q] || {}, r = U.RASGOS[q] || [1, 1, "corto", ""], color = N.color || "#8d93a6", id = "sl" + (++U._n), h = 112 * r[1], o = [], x = " " + r[3] + " ";
		var tiene = function(k) { return x.indexOf(" " + k + " ") >= 0; }, y0 = Math.round(440 * (1 - r[0]));
		var TOCADO = {
			corto: '<path d="M101 146C96 92 124 78 150 78S204 92 199 146C192 118 178 112 150 112S108 118 101 146Z"/>',
			revuelto: '<path d="M97 152L88 122L102 118L96 94L118 98L124 74L142 88L158 68L168 88L190 78L188 100L208 104L198 122L210 134L200 152C194 124 178 114 150 114S106 124 97 152Z"/>',
			puas: '<path d="M99 150L70 124L98 118L78 86L110 96L108 58L134 86L150 48L166 86L192 58L190 96L222 86L202 118L230 124L201 150C194 122 178 114 150 114S106 122 99 150Z"/>',
			melena: '<path d="M98 236C80 170 88 78 150 78S220 170 202 236L186 214C196 150 190 114 150 114S104 150 114 214Z"/>',
			mono: '<circle cx="150" cy="70" r="23"/><path d="M101 148C96 96 124 82 150 82S204 96 199 148C190 120 176 114 150 114S110 120 101 148Z"/>',
			trenza: '<path d="M99 160C92 92 124 78 150 78S208 92 201 160C194 124 178 114 150 114S106 124 99 160Z"/><path d="M194 150C216 176 214 206 202 226C214 246 212 270 198 288C188 272 188 250 194 230C184 210 184 178 194 150Z"/>',
			gorra: '<path d="M96 122C98 84 128 74 158 76C190 78 206 98 204 122Z"/><path d="M92 122H172L166 134H84Q82 126 92 122Z"/>',
			ala: '<path d="M112 108C110 62 126 52 150 52S190 62 188 108Z"/><ellipse cx="150" cy="110" rx="92" ry="16"/>',
			panuelo: '<path d="M99 132C98 90 124 76 150 76S202 90 201 132C186 116 114 116 99 132Z"/><path d="M198 122L228 112L214 134L230 148L200 140Z"/>',
			arlequin: '<path d="M101 146C94 108 116 92 150 92S206 108 199 146C190 122 176 116 150 116S110 122 101 146Z"/><path d="M118 104C92 74 66 88 56 126C78 112 92 114 104 128Z"/><path d="M182 104C208 74 234 88 244 126C222 112 208 114 196 128Z"/><path d="M118 104C120 66 144 42 186 38C172 58 178 82 182 104Q150 88 118 104Z"/><circle cx="55" cy="132" r="7"/><circle cx="245" cy="132" r="7"/><circle cx="191" cy="36" r="7"/>',
			turbante: '<path d="M96 128C84 84 118 60 152 62S216 86 204 128C176 112 124 112 96 128Z"/><path d="M100 118Q150 82 200 104" fill="none" stroke="rgba(0,0,0,0.35)" stroke-width="5"/>',
			capucha: '<path d="M84 262C70 150 92 60 150 56S230 150 216 262L190 226C202 146 190 104 150 104S98 146 110 226Z"/>'
		};
		o.push('<svg class="nv-silueta" viewBox="0 0 300 440" aria-hidden="true" focusable="false"><defs><linearGradient id="' + id + 'c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + color + '"/><stop offset="0.45" stop-color="' + color +
			'" stop-opacity="0.55"/><stop offset="1" stop-color="#0b0c14"/></linearGradient><linearGradient id="' + id + 'l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffe9b8" stop-opacity="0.75"/><stop offset="0.3" stop-color="#ffe9b8" stop-opacity="0"/></linearGradient></defs>');
		o.push('<g transform="translate(' + (150 * (1 - r[0])).toFixed(1) + " " + y0 + ") scale(" + r[0] + ')">');
		var torso = "M" + (150 - h) + " 460C" + (150 - h) + " 330 " + (150 - h * 0.86).toFixed(0) + " 262 116 240L150 230L184 240C" + (150 + h * 0.86).toFixed(0) + " 262 " + (150 + h) + " 330 " + (150 + h) + " 460Z";
		if (r[2] === "melena") o.push('<g fill="#14121f">' + TOCADO.melena + "</g>");
		o.push('<path d="' + torso + '" fill="#10111c"/><path d="' + torso + '" fill="url(#' + id + 'c)" opacity="0.62"/><path d="' + torso + '" fill="url(#' + id + 'l)" opacity="0.5"/>');
		o.push('<path d="M150 236V460" stroke="rgba(0,0,0,0.3)" stroke-width="3"/><rect x="132" y="186" width="36" height="58" rx="12" fill="#2b2230"/>');
		o.push('<ellipse cx="150" cy="152" rx="47" ry="58" fill="#3a2d38"/><ellipse cx="150" cy="152" rx="47" ry="58" fill="url(#' + id + 'l)" opacity="0.55"/>');
		if (tiene("cuello")) o.push('<path d="M104 262L128 206L150 236L172 206L196 262L150 300Z" fill="#171826" stroke="' + color + '" stroke-opacity="0.6" stroke-width="2"/>');
		if (tiene("panuelo")) o.push('<path d="M108 226Q150 262 192 226L198 250Q150 288 102 250Z" fill="' + color + '" opacity="0.85"/>');
		if (tiene("barba")) o.push('<path d="M104 160C104 222 128 236 150 238S196 222 196 160C186 182 176 178 150 178S114 182 104 160Z" fill="#1c1722" stroke="' + color + '" stroke-opacity="0.4" stroke-width="2"/>');
		if (TOCADO[r[2]]) o.push('<g fill="#171420" stroke="' + color + '" stroke-opacity="0.7" stroke-width="2" stroke-linejoin="round">' + (r[2] === "melena" ? TOCADO.corto : TOCADO[r[2]]) + "</g>");
		o.push('<g transform="translate(150 150)" fill="#f6e7c4" stroke="#f6e7c4" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" class="nv-cara">' + U.cara(e).replace(/<path /g, '<path fill="none" ') + "</g>");
		if (tiene("bigote")) o.push('<path d="M150 172C136 164 120 170 114 184C130 186 142 184 150 178C158 184 170 186 186 184C180 170 164 164 150 172Z" fill="#17131d"/>');
		if (tiene("lentes")) o.push('<g fill="none" stroke="#e9c98a" stroke-width="2.6"><circle cx="132" cy="150" r="13"/><circle cx="168" cy="150" r="13"/><path d="M145 150H155"/></g>');
		if (tiene("gafas")) o.push('<g fill="#20222e" stroke="#e9c98a" stroke-width="2.6"><circle cx="130" cy="106" r="13"/><circle cx="170" cy="106" r="13"/><path d="M143 106H157M104 110L117 108M196 110L183 108"/></g>');
		if (tiene("baston")) o.push('<path d="M252 460V214Q252 190 236 190T220 208" fill="none" stroke="#4a3a2c" stroke-width="9" stroke-linecap="round"/><path d="M249 460V214" stroke="#ffe9b8" stroke-opacity="0.35" stroke-width="2"/>');
		if (tiene("farol")) o.push('<g transform="translate(236 300)"><circle r="46" fill="#ffd27a" opacity="0.18"/><path d="M-14 -30H14L20 24H-20Z" fill="#2a2018" stroke="#e9c98a" stroke-width="2.4"/><path d="M0 -14C10 0 8 14 0 16C-8 14 -10 0 0 -14Z" fill="#ffd27a"/><path d="M0 -30V-52" stroke="#e9c98a" stroke-width="2.4"/></g>');
		o.push("</g></svg>");
		return o.join("");
	},
	_n: 0,
	/** Mentor sin ilustración: una luz con cara. */
	chispa: function(q, e) {
		var U = Game.NovelaUI, id = "ch" + (++U._n), tono = {pyra: "#ff8a4a", tic: "#d9a04a", corax: "#8b93b8", zenit: "#f0c95a", voluntad: "#f6e7c4"}[q] || "#a9c8ff";
		return '<svg class="nv-chispa" viewBox="0 0 200 200" aria-hidden="true" focusable="false"><defs><radialGradient id="' + id + '"><stop offset="0" stop-color="#fff8e0"/><stop offset="0.35" stop-color="' + tono + '"/><stop offset="1" stop-color="' + tono +
			'" stop-opacity="0"/></radialGradient></defs><circle cx="100" cy="100" r="98" fill="url(#' + id + ')" opacity="0.5"/><circle cx="100" cy="100" r="54" fill="' + tono + '"/><circle cx="84" cy="82" r="20" fill="#fff" opacity="0.35"/>' +
			'<g transform="translate(100 96) scale(0.95)" fill="#1a1420" stroke="#1a1420" stroke-width="3.6" stroke-linecap="round">' + U.cara(e).replace(/<path /g, '<path fill="none" ') + "</g></svg>";
	},
	/** Luz de cada elemento (0 = sin elemento). */
	LUZ: ["#f6e7c4", "#ff8a4a", "#5aa9ff", "#d0a05a", "#f3e36a", "#a8ecff", "#bdf0c8", "#b77ae8", "#7fd06a"],
	CANDADO: '<svg class="nv-candado" viewBox="0 0 200 200" aria-hidden="true" focusable="false"><g fill="none" stroke="#0d0c12" stroke-width="15"><path d="M4 30L196 170M196 30L4 170"/></g><g fill="none" stroke="#767b88" stroke-width="8" stroke-dasharray="15 7"><path d="M4 30L196 170M196 30L4 170"/></g>' +
		'<path d="M80 96V78a20 20 0 0 1 40 0V96" fill="none" stroke="#a9aebb" stroke-width="10"/><rect x="66" y="94" width="68" height="54" rx="9" fill="#4a4e5a" stroke="#c3c8d4" stroke-width="4"/><circle cx="100" cy="116" r="8" fill="#12121a"/><path d="M100 118V134" stroke="#12121a" stroke-width="7" stroke-linecap="round"/></svg>',
	/**
	 * Un espíritu en escena es su CARTA, nunca un personaje: no habla ni gesticula. Flota con la luz de su elemento, más viva cuanto mayor es su nivel; e = "apagada" o
	 * "candado" se la quitan. La carta la pinta pintarEspiritu.
	 */
	htmlEspiritu: function(q, e) {
		var id = Game.Aventura.cartaHistoria(q), c = id && Game.Album.carta(id), U = Game.NovelaUI, n = Game.Aventura.nombreCarta(q);
		if (!c) return "";
		return '<div class="nv-espiritu' + (e === "apagada" || e === "candado" ? " " + e : "") + '" style="--luz:' + U.LUZ[Game.Aventura.elementoDe(c)] + ";--fuerza:" + (0.55 + 0.17 * (c.level || 1)).toFixed(2) + '" role="img" aria-label="Carta' + (n ? " de " + U.esc(n) : "") + '"><canvas width="360" height="360" data-carta="' + id + '"></canvas>' + (e === "candado" ? U.CANDADO : "") + "</div>";
	},
	/** Figura de un personaje: ilustración, carta (los espíritus), luz o figura en penumbra. Los muy bajos se posan sobre el cuadro de texto (--sobre), que si no los taparía. */
	/** Tamaño de un retrato. Un dibujo con el lienzo más alto (PERSONAJES_ARTE.h) sobresale un poco para que la persona no cambie de tamaño; en el celular, hasta los botones (--tope). */
	medidas: function(q, dibujo) {
		var a = Game.PERSONAJES_ARTE[q], h = a.h && a.h[dibujo], alto = h || a.alto || 1;
		return "height:" + Math.round(100 * alto) + "%" + (h ? ";max-width:102%;max-height:var(--tope)" : "") + (alto < 0.6 ? ";margin-bottom:var(--sobre)" : "");
	},
	htmlFigura: function(q, e, dibujo) {
		var F = Game.FIGURAS[q];
		if (F) return '<img class="nv-retrato' + (F[3] ? ' ' + F[3] + '" src="' + F[1] + '"' : '" src="' + F[1] + '" style="height:' + Math.round(100 * F[2]) + '%"') + ' alt="" draggable="false">';   // aparición con una sola imagen: no habla
		var U = Game.NovelaUI, N = Game.NPCS[q], c = Game.CARTAS_HISTORIA[q], arte = Game.personajeArte(q, e, dibujo);
		if (arte) return '<img class="nv-retrato" src="' + arte + '" style="' + U.medidas(q, dibujo) + '" alt="" draggable="false">';
		if (c && !N) return U.htmlEspiritu(q, e);
		return N ? U.silueta(q, e) : U.chispa(q, e);
	},

	// ---------------------------------------------------------------- piezas (HTML puro)
	htmlBase: function(titulo, repaso) {
		var U = Game.NovelaUI, b = function(k, t, tit, on) { return '<button type="button" data-nv="' + k + '"' + (on === undefined ? "" : ' aria-pressed="' + (on ? "true" : "false") + '"') + ' title="' + tit + '">' + t + "</button>"; };
		return '<div class="nv-fondo"></div><div class="nv-fondo"></div><div class="nv-velo"></div>' +
			'<div class="nv-escena"><div class="nv-fig i"></div><div class="nv-fig c"></div><div class="nv-fig d"></div></div>' +
			'<header class="nv-barra"><h1>' + U.esc(titulo) + (repaso ? " <small>(repaso)</small>" : "") + '</h1><div class="nv-botones">' + b("historial", "Historial", "Lo que se ha dicho (H)") + b("auto", "Auto", "Avanza solo (A)", U.ajustes.auto) +
			b("ajustes", "Texto", "Velocidad y tamaño del texto") + b("saltar", "Saltar", "Ir a la siguiente elección o al final (Esc)") + "</div></header>" +
			'<div class="nv-centro"></div><div class="nv-caja" data-nv="seguir"><div class="nv-guia" aria-hidden="true"></div><div class="nv-nombre"></div><p class="nv-texto"></p><span class="nv-sigue" aria-hidden="true"></span></div>' +
			'<p class="nv-lector" aria-live="polite"></p><div class="nv-hoja" hidden></div>';
	},
	/**
	 * Orden en pantalla de una elección, como posiciones del guion. Si enfrenta las dos manos, unas veces sale arriba la abierta y otras la cerrada
	 * (decisión de Yei, 28-dic-2026), siempre igual para el mismo id. Lo que se guarda es la posición del guion.
	 */
	ordenOpciones: function(id, op) {
		var orden = (op || []).map(function(o, i) { return i; }), con = orden.filter(function(i) { return op[i].m; }), a = con[0], b = con[con.length - 1], h = 0, i;
		for (i = 0; i < String(id).length; i++) h = (h * 13 + String(id).charCodeAt(i)) % 9973;
		if (con.length > 1 && (h >> 1) % 2) { orden[a] = b; orden[b] = a; }
		return orden;
	},
	/** l: textos; op: las opciones de la escena; id: el de la elección. Nada en pantalla dice hacia qué mano inclina cada una (decisión de Yei, 29-dic-2026). */
	htmlOpciones: function(l, op, id) {
		var orden = op ? Game.NovelaUI.ordenOpciones(id, op) : l.map(function(t, i) { return i; });
		return '<div class="nv-opciones" role="group" aria-label="Elige qué hacer">' + orden.map(function(i, n) { return '<button type="button" data-opcion="' + i + '"><i>' + (n + 1) + "</i><span>" + Game.NovelaUI.esc(l[i]) + "</span>" + "</button>"; }).join("") + "</div>";
	},
	/** El frente de una carta que solo se enseña: su ilustración y su nombre, sin número ni valores. No se gana ni cuenta como vista. */
	artePequeno: function(id) { return Game.CARD_IMAGES[id] ? Game.cardImagePath(Game.CARD_IMAGES[id]) : ""; },
	htmlNaipe: function(id) {
		var U = Game.NovelaUI, k = Game.CRIATURAS.filter(function(c) { return c.id === id; })[0], arte = U.artePequeno(id);
		return '<span class="nv-naipe">' + (arte ? '<img src="' + U.esc(arte) + '" alt="" draggable="false">' : "") + "<small>" + U.esc(k ? k.nombre : "") + "</small></span>";
	},
	/** Tres cartas boca abajo que se mueven (el embaucador, 31-dic-2026). j: [la que se busca, que se enseña al principio; la que sale siempre]. No hay suerte que valga: la escena ya sabe que hace trampa. */
	BARAJA_MS: 3100, baraja: 0,
	htmlTrile: function(l, j) {
		var U = Game.NovelaUI;
		return '<div class="nv-opciones nv-trile' + (U.quieto() ? " quieto" : "") + '" role="group" aria-label="Elige una carta">' + l.map(function(t, i) {
			return '<button type="button" class="n' + i + '" data-opcion="' + i + '" aria-label="' + U.esc(t) + '"><b><img src="' + U.DORSO + '" alt="" draggable="false">' + (i === 1 ? '<em class="busca">' + U.htmlNaipe(j[0]) + "</em>" : "") + '<em class="sale">' + U.htmlNaipe(j[1]) + "</em></b></button>";
		}).join("") + "</div>";
	},
	/** Carta que entrega la historia: el canvas lo pinta `pintarCarta`. */
	htmlCarta: function(p, tengo) {
		var U = Game.NovelaUI, c = Game.Album.carta(p.id), k = Game.CRIATURA_DE[p.id], nombre = (k && k.nombre) || (c && c.name) || "";
		return '<div class="nv-carta"><p class="nv-rotulo">' + (tengo ? "Ya viajaba contigo" : "Se une a tu Álbum") + '</p><canvas width="360" height="360"></canvas><h2>' + U.esc(nombre) + "</h2>" +
			(tengo ? '<p class="nv-extra">+' + Game.ECONOMIA.carta_repetida + " Cr</p>" : "") + "</div>";
	},
	/** Una carta partida en dos; al coserla, las mitades se juntan y queda la costura (js/juego/costura.js). */
	htmlRota: function(p) {
		var si = p.rota === "cosida";
		return '<div class="nv-carta nv-rota' + (si ? " cosida" : "") + '"><p class="nv-rotulo">' + (si ? "Entera otra vez" : "Partida en dos") + '</p><div class="nv-mitades"><canvas width="360" height="360"></canvas><canvas width="360" height="360"></canvas></div><h2>' + Game.NovelaUI.esc(p.nombre || "") + '</h2><p class="nv-extra">' + (si ? "Ya puede ir en tus mazos." : "Sus dos mitades esperan en tu Álbum.") + "</p></div>";
	},
	/** Carta vacía, la que se alza ante un espíritu suelto: el dorso de tarot que eligió Yei (27-dic-2026), con la proporción de una carta física. Solo en la Aventura; la carta que se gana sigue cuadrada. */
	DORSO: "img/aventura/dorso.webp",
	SELLADO_MS: 3700,
	/** Sellado de un espíritu suelto (decisión de Yei, 26-dic-2026): se alza la carta vacía, el espíritu entra en espiral y aparece su nombre. Con «Reducir efectos» no se usa. */
	htmlSellado: function(p) {
		var U = Game.NovelaUI, c = Game.Album.carta(p.id), k = Game.CRIATURA_DE[p.id], arte = k && Game.CARD_IMAGES[k.id] ? Game.cardImagePath(Game.CARD_IMAGES[k.id]) : "", nombre = p.nombre || "", motas = "", i;
		for (i = 0; i < 10; i++) motas += '<i class="ns-mota" style="--a:' + i * 36 + "deg;--d:" + (i % 5) * 90 + 'ms"></i>';
		return '<div class="nv-carta sellando" style="--luz:' + U.LUZ[c ? Game.Aventura.elementoDe(c) : 0] + '"><p class="nv-rotulo">Se une a tu Álbum</p><div class="nv-sello"><img class="ns-vacia" src="' + U.DORSO + '" alt=""><canvas width="360" height="360"></canvas><div class="ns-giro"><div class="ns-alma"' +
			(arte ? " style=\"background-image:url('" + U.esc(arte) + "')\"" : "") + "></div></div>" + motas + '<div class="ns-destello"></div></div><h2 aria-label="' + U.esc(nombre) + '">' +
			nombre.split("").map(function(l, n) { return '<span aria-hidden="true" style="--n:' + n + '">' + (l === " " ? "&nbsp;" : U.esc(l)) + "</span>"; }).join("") + "</h2></div>";
	},
	/** Acaba el sellado: la carta queda como cualquier otra. */
	sellada: function() { var d = Game.NovelaUI.uno(".nv-carta.sellando"); if (d) d.className = "nv-carta sellada"; return !!d; },
	htmlHistorial: function(l) {
		var U = Game.NovelaUI;
		return '<div class="nv-panel"><h2>Historial</h2><div class="nv-lista" tabindex="0">' + l.map(function(x) {
			return x.q ? '<p class="' + (x.q === "tu" ? "tu" : "") + '"><b>' + U.esc(x.a || Game.Aventura.nombreDe(x.q)) + "</b> " + U.esc(x.t) + "</p>" : '<p class="narra">' + U.esc(x.t) + "</p>";
		}).join("") + '</div><button type="button" class="oro" data-nv="cerrar-hoja">Volver a la escena</button></div>';
	},
	htmlAjustes: function() {
		var U = Game.NovelaUI, fila = function(t, k, l, v) { return "<fieldset><legend>" + t + "</legend>" + l.map(function(x, i) { return '<button type="button" data-' + k + '="' + i + '" aria-pressed="' + (i === v ? "true" : "false") + '">' + x[0] + "</button>"; }).join("") + "</fieldset>"; };
		return '<div class="nv-panel"><h2>Texto</h2>' + fila("Velocidad", "vel", U.VELOCIDADES, U.ajustes.vel) + fila("Tamaño", "letra", U.LETRAS, U.ajustes.letra) + '<button type="button" class="oro" data-nv="cerrar-hoja">Listo</button></div>';
	},

	// ---------------------------------------------------------------- escena
	/**
	 * Abre una escena. o: {escena, sec, nodo, npc, repaso, v: otro guardado con el que contarla (Banco de pruebas, siempre en repaso)}; alFin({duelo, tienda, ir}, {cartas, hazanas}) se llama al acabar, ya cerrada y guardada.
	 * @return {boolean} false si la escena no existe
	 */
	abrir: function(o, alFin) {
		var U = Game.NovelaUI, e = U.el(), S = Game.Novela.crear(o.escena, o.sec, o.v || Game.Aventura.leer(), o);
		if (!e || !S) return false;
		U.S = S;
		U.alFin = alFin || null;
		U.ajustes = U.leerAjustes();
		if (Game.Gestos) Game.Gestos.escena();
		U.fondo = ""; U.musica = ""; U.foco = ""; U.mentor = ""; U.capa = 0;
		U.reparto(Game.ESCENAS[o.escena].s[o.sec].concat(Game.ESCENAS[o.escena].s[o.y] || [])).forEach(U.precargar);
		if (typeof Image !== "undefined" && !U.pedidas[U.DORSO]) (U.pedidas[U.DORSO] = new Image()).src = U.DORSO;
		e.innerHTML = U.htmlBase(S.titulo, S.repaso && !S.prueba);
		e.className = (U.quieto() ? "quieto " : "") + "letra" + U.ajustes.letra;
		e.hidden = false;
		U.siguiente();
		return true;
	},
	cerrar: function() {
		var U = Game.NovelaUI, e = U.el();
		U.turno++;
		U.S = null;
		U.paso = null;
		if (e) { e.hidden = true; e.innerHTML = ""; }
	},

	siguiente: function() {
		var U = Game.NovelaUI;
		if (!U.S) return;
		U.mostrar(Game.Novela.avanzar(U.S));
	},
	mostrar: function(p) {
		var U = Game.NovelaUI, S = U.S, turno = ++U.turno, caja = U.uno(".nv-caja"), centro = U.uno(".nv-centro"), lector = U.uno(".nv-lector"), tengo, sella, b;
		U.paso = p;
		if (p.tipo === "fin") { U.acabar(p); return; }
		U.ambiente();
		S.sonidos.forEach(U.sonar);
		U.figuras(p.tipo === "di" ? p.q : "");
		if (centro) { centro.innerHTML = ""; centro.className = "nv-centro" + (p.tipo === "carta" ? " con-carta" : p.tipo === "elige" && p.op.z ? " con-mural" : ""); }
		if (p.tipo === "pausa") {
			if (caja) caja.className = "nv-caja vacia";
			setTimeout(function() { if (turno === U.turno) U.siguiente(); }, U.quieto() ? 250 : 900);
			return;
		}
		if (p.tipo === "di") {
			if (p.n && centro) centro.innerHTML = '<div class="nv-una' + (U.quieto() ? " quieto" : "") + '" aria-hidden="true">' + U.htmlNaipe(p.n) + "</div>";
			if (Game.Gestos) Game.Gestos.habla(p.q, p.e); U.decir(p, turno);
			return;
		}
		if (p.tipo === "elige") {
			U.baraja = Date.now();
			if (centro) centro.innerHTML = p.op.z ? Game.Murales.htmlDetalles(p.l, p.op.z) : p.op.j ? U.htmlTrile(p.l, p.op.j) : U.htmlOpciones(p.l, p.op.l, p.id);
			if (caja) caja.className = caja.className.replace(/ ?eligiendo/, "") + " eligiendo";
			b = U.uno(".nv-opciones button");
			if (b && b.focus) b.focus({preventScroll: true});
			return;
		}
		if (p.tipo === "nudos") {
			U.sonar("MANA_GAIN");
			U.decir({q: "", t: "Recibes " + p.n + " Cr."}, turno);
			return;
		}
		if (p.rota) {   // partida en dos, o recién cosida
			U.sonar(p.rota === "cosida" ? "COSTURA" : "CARTA_ROTA");
			if (caja) caja.className = "nv-caja vacia";
			if (centro) centro.innerHTML = U.htmlRota(p) + '<button type="button" class="oro nv-continua" data-nv="seguir">Continuar</button>';
			if (lector) lector.textContent = (p.rota === "cosida" ? "Cosida: " : "Una carta partida en dos: ") + (p.nombre || "");
			Array.prototype.forEach.call(U.el().querySelectorAll ? U.el().querySelectorAll(".nv-rota canvas") : [], function(c) { U.pintarEn(c, p.id, function() { return turno === U.turno; }); });
			b = U.uno(".nv-continua");
			if (b && b.focus) b.focus({preventScroll: true});
			return;
		}
		// carta de la historia
		tengo = !S.prueba && Game.Album.estado(p.id) === "obtenida";
		sella = p.sellar && !tengo && !U.quieto();
		if (sella) {
			U.sonar("CRYSTAL");
			[[1500, "MANA_FLY"], [2750, "RARE_REVEAL"], [U.SELLADO_MS, ""]].forEach(function(x) { setTimeout(function() { if (turno === U.turno && U.uno(".nv-carta.sellando")) { if (x[1]) U.sonar(x[1]); else U.sellada(); } }, x[0]); });
		} else U.sonar(tengo ? "PICK_1" : "RARE_REVEAL");
		if (caja) caja.className = "nv-caja vacia";
		if (centro) centro.innerHTML = (sella ? U.htmlSellado(p) : U.htmlCarta(p, tengo)) + '<button type="button" class="oro nv-continua" data-nv="seguir">Continuar</button>';
		if (lector) lector.textContent = (tengo ? "Ya tenías la carta " : "Carta nueva: ") + (p.nombre || "");
		U.pintarCarta(p.id, turno);
		b = U.uno(".nv-continua");
		if (b && b.focus) b.focus({preventScroll: true});
	},
	/** Dibuja la carta (y otra vez cuando su ilustración haya llegado). */
	pintarCarta: function(id, turno) { var U = Game.NovelaUI; U.pintarEn(U.uno(".nv-carta canvas"), id, function() { return turno === U.turno; }); },
	pintarEspiritu: function(d) { var c = d.querySelector && d.querySelector("canvas[data-carta]"); if (c) Game.NovelaUI.pintarEn(c, +c.getAttribute("data-carta"), function() { return c.parentNode && c.parentNode.parentNode === d; }); },
	pintarEn: function(c, id, sigue) {
		var datos = Game.Album.carta(id);
		if (!c || !c.getContext || !datos || typeof Card === "undefined") return;
		var pinta = function() { if (sigue()) try { Card.dibujarVistaPrevia(c.getContext("2d"), datos, 312, 24); } catch (e) { /* recursos sin cargar: se reintenta */ } };
		pinta();
		[150, 500, 1200, 2500].forEach(function(ms) { setTimeout(pinta, ms); });
	},

	/** Fondo y música de la escena, si cambiaron. */
	ambiente: function() {
		var U = Game.NovelaUI, S = U.S, f = Game.FONDOS[S.fondo], e = U.el(), l = e.querySelectorAll ? e.querySelectorAll(".nv-fondo") : [], capa, nueva = false, k;
		if (f && S.fondo !== U.fondo) {
			U.fondo = S.fondo;
			if (Game.Sonoro) Game.Sonoro.fondo(S.fondo);
			if (l.length === 2) {
				nueva = true;
				if (S.mirada && S.fondo !== "templo_blanca" && l[U.capa].querySelector(".nv-mural")) U.sonar("MURAL");   // de una pared pintada a la siguiente; ante la última, en blanco, silencio
				U.capa = 1 - U.capa;
				capa = l[U.capa];
				capa.style.backgroundColor = f[2];
				capa.innerHTML = S.mirada ? '<img class="nv-mural" src="' + f[4] + '" alt="" draggable="false">' : "";
				capa.style.backgroundImage = (f[4] && !S.mirada ? 'url("' + f[4] + '"), ' : "") + "linear-gradient(" + f[1] + " 0%, " + f[2] + " 58%, " + f[3] + " 100%)";
				capa.style.backgroundPosition = f[5] ? f[5] + " 50%" : "";   // con la pantalla en vertical solo cabe un tercio del cuadro: qué parte se ve, si no es el centro
				capa.className = "nv-fondo ver" + (S.mirada ? " mural" : "");
				l[1 - U.capa].className = "nv-fondo" + (l[1 - U.capa].querySelector(".nv-mural") ? " mural" : "");
			}
			k = Game.FONDOS[Game.Novela.proximoFondo(S)];
			if (k && k[4] && !U.pedidas[k[4]] && typeof Image !== "undefined") (U.pedidas[k[4]] = new Image()).src = k[4];
		}
		if (S.mirada && l.length === 2) Game.Murales.mostrar(l[U.capa], S.mirada, nueva, U.quieto());
		if (S.musica && S.musica !== U.musica) {
			U.musica = S.musica;
			if (Game.Sound && Game.Sound.musica) Game.Sound.musica("lugar:" + S.musica);
		}
	},
	/** Pide de antemano las caras de un personaje: así la primera reacción no parpadea. */
	pedidas: {},
	precargar: function(q) {
		var a = Game.PERSONAJES_ARTE[q], P = Game.NovelaUI.pedidas, F = Game.FIGURAS[q], c = typeof q === "number" ? Game.NovelaUI.artePequeno(q) : "";
		if (c && !P[c] && typeof Image !== "undefined") (P[c] = new Image()).src = c;
		[q, Game.NovelaUI.MENTOR_DE[q]].forEach(function(k) { if (Game.NovelaUI.MENTORES[k] && !P[k] && typeof Image !== "undefined") (P[k] = new Image()).src = Game.NovelaUI.rutaMentor(k); });   // un Mentor, o el de quien entra
		if (/-/.test(q)) { c = q.split("-"); ((Game.PERSONAJES_ARTE[c[0]] || {}).v || {})[c[1]].forEach(function(e) { var r = Game.personajeArte(c[0], e, c[1]); if (!P[r] && typeof Image !== "undefined") (P[r] = new Image()).src = r; }); }
		if (F && !P[F[1]] && typeof Image !== "undefined") (P[F[1]] = new Image()).src = F[1];
		if (a && typeof Image !== "undefined") a.e.forEach(function(e) { var r = Game.personajeArte(q, e); if (!P[r]) (P[r] = new Image()).src = r; });
	},
	/** Los personajes que entran en una escena (también en sus ramas). */
	reparto: function(l, quienes) {
		quienes = quienes || [];
		(l || []).forEach(function(o) {
			if ((o.o === "entra" || o.o === "di" && Game.NovelaUI.MENTORES[o.q]) && quienes.indexOf(o.q) < 0) quienes.push(o.q);
			if (o.o === "dibujo" && o.v && Game.PERSONAJES_ARTE[o.q] && quienes.indexOf(o.q + "-" + o.v) < 0) quienes.push(o.q + "-" + o.v);   // el otro retrato, para que no parpadee
			(o.j || (o.o === "di" && o.n ? [o.n] : [])).forEach(function(n) { if (quienes.indexOf(n) < 0) quienes.push(n); });   // ilustraciones de atrezo
			if (o.o === "si") { Game.NovelaUI.reparto(o.a, quienes); Game.NovelaUI.reparto(o.b, quienes); }
			if (o.o === "varia") o.l.forEach(function(x) { Game.NovelaUI.reparto(x, quienes); });
		});
		return quienes;
	},
	/** El mismo personaje cambia de cara: la nueva se funde encima de la anterior (las seis comparten lienzo). false = hay que dibujarlo entero. */
	cambiarCara: function(d, q, e, dibujo) {
		var ruta = Game.personajeArte(q, e, dibujo), viejas = d.querySelectorAll ? Array.prototype.slice.call(d.querySelectorAll(".nv-retrato")) : [], n;
		if (!ruta || !viejas.length || Game.NovelaUI.quieto()) return false;
		n = viejas[viejas.length - 1].cloneNode(false);
		if (n.getAttribute("src") === ruta) return true;
		n.className = "nv-retrato encima";
		n.onload = function() {
			n.className = "nv-retrato encima ver";
			setTimeout(function() { viejas.forEach(function(v) { if (v.parentNode === d) d.removeChild(v); }); }, 260);
		};
		n.onerror = function() { if (n.parentNode === d) d.removeChild(n); };
		n.setAttribute("style", Game.NovelaUI.medidas(q, dibujo));
		n.setAttribute("src", ruta);
		d.appendChild(n);
		return true;
	},
	/** Pone al día a los personajes: habla = a quién se ilumina. */
	figuras: function(habla) {
		var U = Game.NovelaUI, S = U.S, alguna = false, foco = "", nuevas;
		if (habla === "sombra") habla = "mujer_liebre";   // «???»: si está en escena, se ilumina ella
		["i", "c", "d"].forEach(function(p) { if (S.figuras[p] && S.figuras[p].q === habla) alguna = true; });
		["c", "d", "i"].forEach(function(p) { if (S.figuras[p] && (!foco || S.figuras[p].q === U.foco)) foco = S.figuras[p].q; });
		if (!alguna) ["i", "d", "c"].forEach(function(p) { if (S.figuras[p] && Game.CARTAS_HISTORIA[S.figuras[p].q]) foco = S.figuras[p].q; });   // al narrar, la carta en escena manda
		nuevas = ["i", "c", "d"].filter(function(p) { var d = U.uno(".nv-fig." + p); return S.figuras[p] && d && d.getAttribute("data-quien") !== S.figuras[p].q; });
		if (!alguna && nuevas.length === 1 && Game.FIGURAS[S.figuras[nuevas[0]].q]) foco = S.figuras[nuevas[0]].q;   // y quien no habla se ve al entrar, mientras se cuenta cómo es
		U.foco = alguna ? habla : foco;   // de pie, en el celular, solo se ve a uno: quien habla o el último que habló
		["i", "c", "d"].forEach(function(p) {
			var d = U.uno(".nv-fig." + p), f = S.figuras[p], clave, otro = f && S.dibujo && S.dibujo[f.q] || "";
			if (!d) return;
			clave = f ? f.q + ":" + f.e + (otro ? ":" + otro : "") : "";
			if (d.getAttribute("data-clave") !== clave) {
				d.setAttribute("data-clave", clave);
				if (!f && S.desvanece && d.getAttribute("data-quien") === S.desvanece && !U.quieto()) d.setAttribute("data-va", "1");   // [se desvanece: …]: su dibujo se queda y se apaga despacio (styles.css, .despacio)
				else if (d.setAttribute("data-va", ""), !f || d.getAttribute("data-quien") !== f.q || !U.cambiarCara(d, f.q, f.e, otro)) { d.innerHTML = f ? U.htmlFigura(f.q, f.e, otro) : ""; U.pintarEspiritu(d); }
				d.setAttribute("data-quien", f ? f.q : "");
			}
			d.className = "nv-fig " + p + (f ? " esta" : d.getAttribute("data-va") ? " despacio" : "") + (f && f.q === habla ? " habla" : "") + (f && f.q === U.foco ? " foco" : "") + (f && alguna && f.q !== habla && !Game.CARTAS_HISTORIA[f.q] ? " calla" : "");
		});
	},

	/** Mentores: clave → dibujo de img/aventura/mentores. Salen sobre el cuadro, en el sitio de Ulu. */
	MENTORES: {matamoscas: "matamoscas", sibila: "sibila_voz", volantin: "volantin", pyra: "pyra", tic: "tic", corax: "corax", cefiro: "cefiro_voz", cerilla: "cerilla", jengi: "jengi", rastro: "rastro", big_ben: "big_ben",
		trufa: "trufa", coco: "coco", morlo: "morlo", heru: "heru", brizna: "brizna", escarcha: "escarcha", ascua: "ascua", remiendo: "remiendo"},
	/** Los que ya están pintados y ninguna escena ha enseñado todavía: no salen en la historia, solo en el banco de pruebas. Al presentarlos, pasan a MENTORES y MENTOR_DE. */
	MENTORES_SIN_ESCENA: {nana: "Nana", bell: "Bell", nimbo: "Nimbo", ganzua: "Ganzúa", zenit: "Zenit"},
	/** Otros dibujos del mismo Mentor. Los elige dibujoMentor o el guion ([dibujo: Corax, candado]). */
	MENTOR_DIBUJOS: {remiendo: {cosido: "remiendo_cosido"}, corax: {candado: "corax", sin_candado: "corax_sin_candado"}},
	/**
	 * El Mentor que acompaña a cada invocador mientras está en escena (pedido de Yei, 1-ene-2027). Sale solo desde que una escena lo enseña: Game.MENTORES_VISTOS.
	 * No están Ivo, porque Zenit vuela siempre más arriba y la única vez que baja sale en su retrato ([dibujo: Ivo, mano]); aquellos a quienes la historia aún no ha enseñado
	 * con su Mentor; ni los participantes de la Copa, que van sin él (Yei).
	 */
	MENTOR_DE: {milo: "remiendo", corvin_dast: "corax", tam: "cerilla", greta: "jengi", bram_kessel: "pyra", rhea_vorn: "rastro", tesa: "tic", otto: "big_ben", hob_calder: "trufa", maren: "coco",
		oren: "morlo", invocador_desierto: "heru", varek: "sibila", invocador_viento: "volantin", novato_del_torneo: "brizna", vesna: "escarcha", brann: "ascua", doxy: "matamoscas", tabitha: "cefiro"},
	mentor: "",
	/**
	 * Quién se ve sobre el cuadro en esta línea: un Mentor o "" (Ulu).
	 * Habla Ulu: ella. Habla un Mentor: él. Habla un invocador que está en escena: su Mentor, que se queda escuchando mientras su invocador siga ahí,
	 * aunque hable otro o se narre. La frase que lo presenta lo saca ya (S.trae), y con [mentor aquí] aunque su invocador no esté en escena. Si ya está dibujado en la escena no se repite, y el guion dice desde cuándo se ve ([con mentor: Tesa]) y cuándo no está ([sin mentor: Tesa]).
	 */
	mentorDe: function(p) {
		var U = Game.NovelaUI, F = (U.S && U.S.figuras) || {}, sin = (U.S && U.S.sinMentor) || {}, m = "";
		function esta(q) { return ["i", "c", "d"].some(function(k) { return F[k] && F[k].q === q; }); }
		/** Lo enseñó esta escena o una anterior, y ahora mismo está con él. */
		function visto(q) { return sin[q] === 0 || (sin[q] === undefined && (Game.MENTORES_VISTOS[q] || []).some(function(k) { return U.S.v.vistas[k] > 0; })); }
		function suyo(q) { return U.MENTOR_DE[q] && esta(q) && visto(q) ? U.MENTOR_DE[q] : ""; }
		if (p.q === "ulu") return "";
		if (U.MENTORES[p.q]) m = p.q;
		else m = suyo(p.q || U.S && U.S.trae) || U.S && U.S.solo && U.MENTOR_DE[U.S.trae] || (U.mentor && Object.keys(U.MENTOR_DE).some(function(q) { return suyo(q) === U.mentor; }) ? U.mentor : "");
		return m && !esta(m) ? m : "";
	},
	/** Cuál de sus dibujos toca según la partida: el oso de Mili lleva un ojo colgando hasta que se lo cosen (encargo «oso») y el cuervo suelta el candado en la torre. */
	dibujoMentor: function(q) {
		var S = Game.NovelaUI.S, v = S && S.v;
		if (S && S.dibujo && S.dibujo[q]) return S.dibujo[q];
		return q === "remiendo" && v && v.banderas.oso === "listo" ? "cosido" : q === "corax" && v && v.superados.indexOf("ferrum/torre") >= 0 ? "sin_candado" : "";
	},
	rutaMentor: function(q) { var U = Game.NovelaUI; return "img/aventura/mentores/" + ((U.MENTOR_DIBUJOS[q] || {})[U.dibujoMentor(q)] || U.MENTORES[q]) + ".webp"; },

	/** Escribe una línea letra a letra. */
	decir: function(p, turno) {
		var U = Game.NovelaUI, caja = U.uno(".nv-caja"), n = U.uno(".nv-nombre"), lector = U.uno(".nv-lector"), g = U.uno(".nv-guia"), esGuia = p.q === "ulu", ms = U.quieto() ? 0 : U.VELOCIDADES[U.ajustes.vel][1], N = Game.NPCS[p.q];
		U.mentor = U.mentorDe(p);
		if (caja) caja.className = "nv-caja" + (p.q ? (p.q === "tu" ? " tu" : "") : U.S.cuento ? " narra cuento" : " narra") + (esGuia || U.mentor && U.mentor === p.q ? " guia" : U.mentor && (U.MENTOR_DE[p.q] === U.mentor || U.MENTOR_DE[U.S.trae] === U.mentor) ? " mentor" : "");
		if (n) { n.textContent = p.a || (p.q ? Game.Aventura.nombreDe(p.q) : ""); if (n.style) n.style.borderColor = (N && N.color) || ""; }
		if (g) g.innerHTML = U.mentor ? '<img class="nv-mentor" src="' + U.rutaMentor(U.mentor) + '" alt="">' : Game.Trika.svg(esGuia ? p.e : "habla", U.S.mano || Game.Postura.mano(U.S.v));
		if (lector) lector.textContent = (p.q ? (p.a || Game.Aventura.nombreDe(p.q)) + ": " : "") + p.t;
		U.texto = p.t;
		U.letras = ms ? 0 : p.t.length;
		U.pintarTexto();
		var escribe = function() {
			if (turno !== U.turno) return;
			if (U.letras < U.texto.length) { U.letras += ms < 15 ? 3 : 2; U.pintarTexto(); setTimeout(escribe, ms * 2 + (/[.!?…]$/.test(U.texto.slice(0, U.letras)) ? 130 : 0)); return; }
			U.esperaAuto(turno);
		};
		if (ms) setTimeout(escribe, 30); else U.esperaAuto(turno);
	},
	texto: "",
	pintarTexto: function() {
		var U = Game.NovelaUI, t = U.uno(".nv-texto"), c = U.uno(".nv-sigue"), g = U.uno(".nv-guia");
		if (t) t.innerHTML = U.esc(U.texto.slice(0, U.letras)) + '<span class="nv-resto">' + U.esc(U.texto.slice(U.letras)) + "</span>";
		if (c) c.className = "nv-sigue" + (U.letras >= U.texto.length ? " listo" : "");
		if (g) g.className = "nv-guia" + (U.letras < U.texto.length && U.paso && U.paso.q === (U.mentor || "ulu") ? " habla" : "");   // Ulu mueve el pico mientras se escribe su línea; un Mentor se balancea
	},
	esperaAuto: function(turno) {
		var U = Game.NovelaUI, s = U.S && U.paso && U.paso.tipo === "di" && Game.Novela.siguiente(U.S);
		if (s && s.z) { if (turno === U.turno && !U.hoja()) U.siguiente(); return; }   // los detalles del mural se pueden tocar en cuanto se acaba de leer la frase
		if (!U.ajustes.auto) return;
		setTimeout(function() { if (turno === U.turno && U.ajustes.auto && !U.hoja()) U.siguiente(); }, 1100 + U.texto.length * 42);
	},

	// ---------------------------------------------------------------- órdenes
	/** Seguir: primero completa la línea; después, la siguiente. */
	seguir: function() {
		var U = Game.NovelaUI, p = U.paso;
		if (!p || U.hoja()) return;
		if (p.tipo === "elige") return;
		if (p.tipo === "carta" && U.sellada()) { U.sonar("RARE_REVEAL"); return; }   // un toque termina el sellado; el siguiente, sigue
		if ((p.tipo === "di" || p.tipo === "nudos") && U.letras < U.texto.length) { U.letras = U.texto.length; U.pintarTexto(); U.turno++; U.esperaAuto(U.turno); return; }
		U.siguiente();
	},
	elegir: function(i) {
		var U = Game.NovelaUI, b = U.uno('[data-opcion="' + i + '"]');
		if (!U.S || !U.paso || U.paso.tipo !== "elige" || !U.paso.l[i]) return;
		if (U.volteando || (U.paso.op && U.paso.op.j && !U.quieto() && Date.now() - U.baraja < U.BARAJA_MS)) return;   // mientras las cartas se mueven no se elige
		if (b) b.className += " elegida";
		U.sonar("BUTTON");
		if (U.paso.op && U.paso.op.j && b && !U.quieto()) {   // se ve la carta elegida antes de seguir
			U.volteando = U.paso;
			setTimeout(function() { var p = U.volteando; U.volteando = null; if (U.S && U.paso === p) { Game.Novela.elegir(U.S, i); U.siguiente(); } }, 1100);
			return;
		}
		Game.Novela.elegir(U.S, i);
		U.siguiente();
	},
	/** Salta hasta la siguiente elección, una carta o el final. */
	saltar: function() {
		var U = Game.NovelaUI, p, d = null;
		if (!U.S || !U.paso || U.paso.tipo === "elige") return;
		do { p = Game.Novela.avanzar(U.S); if (p.tipo === "di") d = p; } while (p.tipo === "di" || p.tipo === "pausa" || p.tipo === "nudos");
		if (p.tipo === "elige") {   // la última frase se queda a la vista: sin ella no se sabe qué se está contestando
			if (d) { U.decir(d, 0); U.foco = d.q; }   // y en el celular se ve a quien la dijo
			U.letras = U.texto.length;
			U.pintarTexto();
		}
		U.mostrar(p);
	},
	acabar: function(fin) {
		var U = Game.NovelaUI, S = U.S, f = U.alFin, o = Game.Novela.confirmar(S);
		U.cerrar();
		if (f) f(fin, o, S);
	},

	hoja: function() { var h = Game.NovelaUI.uno(".nv-hoja"); return !!h && h.hidden === false; },
	abrirHoja: function(html) {
		var U = Game.NovelaUI, h = U.uno(".nv-hoja"), l, b;
		if (!h) return;
		h.innerHTML = html;
		h.hidden = false;
		l = h.querySelector && h.querySelector(".nv-lista");
		if (l) l.scrollTop = l.scrollHeight;
		b = h.querySelector && h.querySelector(".oro");
		if (b && b.focus) b.focus();
	},
	cerrarHoja: function() {
		var U = Game.NovelaUI, h = U.uno(".nv-hoja"), b;
		if (!U.hoja()) return;
		h.hidden = true;
		h.innerHTML = "";
		b = U.uno(".nv-opciones button") || U.uno(".nv-continua");
		if (b && b.focus) b.focus();
		if (U.paso && U.paso.tipo === "di") U.esperaAuto(U.turno);
	},
	accion: function(k) {
		var U = Game.NovelaUI, b;
		if (k === "seguir") U.seguir();
		else if (k === "saltar") { U.sonar("BUTTON"); U.saltar(); }
		else if (k === "historial") { U.sonar("BUTTON"); U.abrirHoja(U.htmlHistorial(U.S.historial)); }
		else if (k === "ajustes") { U.sonar("BUTTON"); U.abrirHoja(U.htmlAjustes()); }
		else if (k === "cerrar-hoja") { U.sonar("BUTTON"); U.cerrarHoja(); }
		else if (k === "auto") {
			U.ajustes.auto = !U.ajustes.auto;
			U.guardarAjustes();
			U.sonar("BUTTON");
			b = U.uno('[data-nv="auto"]');
			if (b) b.setAttribute("aria-pressed", U.ajustes.auto ? "true" : "false");
			if (U.ajustes.auto && U.paso && U.paso.tipo === "di" && U.letras >= U.texto.length) U.esperaAuto(U.turno);
		}
	},
	ajustar: function(clave, i) {
		var U = Game.NovelaUI, e = U.el();
		U.ajustes[clave] = i;
		U.guardarAjustes();
		U.sonar("BUTTON");
		if (e) e.className = e.className.replace(/letra\d/, "letra" + U.ajustes.letra);
		U.abrirHoja(U.htmlAjustes());
	},
	/** Teclado: true si la tecla se usó. */
	tecla: function(c, shift) {
		var U = Game.NovelaUI, l, i, a;
		if (U.hoja()) { if (c === 27) U.cerrarHoja(); return c === 27; }
		if (U.paso && U.paso.tipo === "elige") {
			if (c >= 49 && c <= 51) { U.elegir(U.ordenOpciones(U.paso.id, U.paso.op.l)[c - 49]); return true; }
			if (c >= 37 && c <= 40) {
				l = U.el().querySelectorAll ? Array.prototype.slice.call(U.el().querySelectorAll(".nv-opciones button")) : [];
				a = l.indexOf(document.activeElement);
				i = c === 37 || c === 38 ? a - 1 : a + 1;
				if (l.length) l[(i + l.length) % l.length].focus();
				return true;
			}
			if (c === 72) { U.accion("historial"); return true; }
			return c === 27;
		}
		if (c === 27) { U.accion("saltar"); return true; }
		if (c === 72) { U.accion("historial"); return true; }
		if (c === 65) { U.accion("auto"); return true; }
		if (c === 39 || c === 40) { U.seguir(); return true; }
		if (c === 13 || c === 32) {   // un botón con el foco (Historial, Auto...) se pulsa como siempre
			a = document.activeElement;
			if (a && a.getAttribute && /historial|auto|ajustes|saltar/.test(a.getAttribute("data-nv") || "")) return false;
			U.seguir();
			return true;
		}
		return !shift && c !== 9 && c !== 116;
	},

	setup: function() {
		var U = Game.NovelaUI, e = U.el();
		if (!e || !e.addEventListener) return;
		e.addEventListener("click", function(ev) {
			var t = ev.target, q;
			while (t && t !== e && !(t.getAttribute && (t.getAttribute("data-nv") || t.tagName === "BUTTON" || /nv-hoja|nv-barra/.test(t.className || "")))) t = t.parentNode;
			if (!t || t === e) { U.seguir(); return; }   // un toque en cualquier sitio también sigue
			if ((q = t.getAttribute("data-opcion")) !== null) U.elegir(+q);
			else if ((q = t.getAttribute("data-vel")) !== null) U.ajustar("vel", +q);
			else if ((q = t.getAttribute("data-letra")) !== null) U.ajustar("letra", +q);
			else if ((q = t.getAttribute("data-nv"))) U.accion(q);
		}, false);
		window.addEventListener("resize", function() {   // al girar el teléfono, el mural y sus detalles se recolocan
			var S = U.S, l = S && S.mirada && U.el().querySelectorAll(".nv-fondo"), p = U.paso;
			if (!l || l.length !== 2) return;
			Game.Murales.mostrar(l[U.capa], S.mirada, true, true);
			if (p && p.tipo === "elige" && p.op.z && U.uno(".nv-centro")) U.uno(".nv-centro").innerHTML = Game.Murales.htmlDetalles(p.l, p.op.z);
		}, false);
		window.addEventListener("keydown", function(ev) {   // en captura y antes que el mapa: con una escena abierta, el teclado es suyo
			if (!U.abierta() || ev.keyCode === 116 || ev.ctrlKey || ev.altKey || ev.metaKey) return;
			if (U.tecla(ev.keyCode, ev.shiftKey)) ev.preventDefault();
			ev.stopImmediatePropagation();
		}, true);
	}
};
