"use strict";

/**
 * TRIKA — capa de efectos visuales (solo pantalla; ninguna regla).
 *
 * Reacciona a los eventos del motor (js/motor/engine.js) que le pasa main.js y dibuja encima y debajo de las cartas:
 *  - casillas elementales vivas (brasas, ondas, chispas, escarcha...)
 *  - brillo que recorre las líneas, cartas que vuelan al cementerio, daño flotante sobre la vida del rival
 *  - bonos de maná: cola de textos y partículas que vuelan al orbe de maná (el número del orbe sube al llegar), temblor en los grandes
 *  - tinte violeta de la baldosa de las casillas Nexo
 *  - adrenalina: hit-stop, cámara lenta (jugada que gana), impacto al colocar (squash & stretch), destello de capturas,
 *    viñeta y temblor del orbe de vida al recibir daño, zoom breve de pantalla y el total de la cadena de bonos que golpea
 *    (TALLY_TOTAL) y vuela al orbe de maná (MANA_FLY); temblor y zoom se apagan con Game.settings.SCREEN_SHAKE = false
 *  - pulso de luz en la carta cuyo activador de habilidad se cumplió
 * El giro 3D de las capturas está en card.js (Card.prototype.draw) y la vista previa al pasar el ratón en main.js.
 *
 * Todo se dibuja con el contexto 2D del canvas (jaws.context). Las coordenadas de las zonas (pilas, contadores)
 * las da main.js con Game.FX.setGeometry.
 */
Game.FX = (function() {
	var FX = {};

	/** Duración (ms) de cada fase de una jugada con líneas. */
	var FLIP_TIME = 600;      // giro de las capturas (Card.update: animationProgress de 2 a 0, delta / 300)
	var GLOW_TIME = 520;      // el brillo recorre la línea
	var FLY_TIME = 620;       // la carta vuela al cementerio
	var FLY_STAGGER = 70;     // entre una carta y la siguiente
	var FLOAT_TIME = 1100;    // número flotante
	var SHAKE_TIME = 380;

	/** Colores de cada elemento (códigos del motor: 1 Fuego ... 8 Bosque). */
	var ELEMENT_COLORS = [null,
		{a: "255,140,40", b: "255,220,120"},   // 1 Fuego: brasas
		{a: "70,160,255", b: "170,230,255"},   // 2 Agua: ondas
		{a: "170,120,70", b: "220,190,140"},   // 3 Tierra: polvo
		{a: "255,230,80", b: "255,255,210"},   // 4 Rayo: chispas
		{a: "150,220,255", b: "235,250,255"},  // 5 Hielo: escarcha
		{a: "170,240,200", b: "235,255,245"},  // 6 Viento: ráfagas
		{a: "170,80,220", b: "220,160,255"},   // 7 Veneno: burbujas
		{a: "90,200,90", b: "190,255,150"}     // 8 Bosque: hojas
	];

	var geometry = {};
	var particles = [];      // {x, y, vx, vy, life, max, size, color, kind, cell?, ...}
	var timeline = [];       // tareas programadas {at, fn}
	var clock = 0;
	var ghosts = [];         // cartas que ya salieron del tablero pero se siguen viendo: {card, pos, until}
	var flyers = [];         // cartas volando al cementerio: {card, x0, y0, x1, y1, t, dur, scale1, spin}
	var glows = [];          // brillos de línea: {cells: [pos...], t, dur, color}
	var rings = [];          // pulsos: {x, y, t, dur, color, r0, r1}
	var floats = [];         // números flotantes: {text, x, y, t, dur, color, size}
	var shake = {t: 0, power: 0};
	var ambientTimer = 0;
	var busyUntil = 0;

	// bonos de maná (eventos "bonus" del motor): cola de textos y partículas hacia el orbe de maná
	var banners = [];        // textos en pantalla: {text, sub, t, dur, color, tier}
	var reveals = [];        // carta de OFRENDA (se voltea sobre el mazo) o de EXHUMAR que va al Destierro: {card, ...}
	var bonusQueueEnd = 0;   // reloj (ms) en que termina el último bono en cola: el siguiente empieza después
	var manaPending = {};    // por jugador: maná de bonos que aún no ha llegado al orbe (el orbe no lo muestra todavía)
	var bonusPlan = null;    // de la última llamada a onEvents: {start, span} en ms desde ahora (null si no hubo bonos)

	// escalada tipo Candy Crush (ver Game.settings.FX en js/ajustes/settings.js)
	var chain = {count: 0, total: 0, owner: -1};   // cadena en curso: bonos seguidos del mismo jugador y turno, y su maná acumulado
	var counter = null;      // contador acumulado de la cadena: {total, shown, bump, level, until, big, owner}
	var bolts = [];          // rayos: {n, a: Float32Array, b: Float32Array, t, dur, col, width}
	var flash = {t: 0, dur: 0, alpha: 0, col: "255,255,255"};   // destello de pantalla
	var fxCount = 0;         // partículas de efecto vivas (sin las de ambiente): tope Game.settings.FX.MAX_PARTICLES
	var glowCache = {};      // sprites de brillo por color (un canvas pequeño por color; así no se crean degradados en cada cuadro)
	var textIndex = null;    // clave de texto -> cuadro de img/bonus-text.png

	// adrenalina
	var impacts = [];        // cartas que acaban de caer (squash & stretch): {pos, t, dur, amp}
	var flashes = [];        // destello blanco sobre una carta capturada: {pos, t, dur}
	var vignettes = [];      // viñeta roja al recibir daño: {right, t, dur, amp}
	var tremors = [];        // temblor del orbe de vida dañado: {owner, t, dur, amp}
	var hit = 0;             // hit-stop: ms que quedan congeladas las animaciones
	var slow = {scale: 1, ms: 0};        // cámara lenta: factor de tiempo y ms (reales) que quedan
	var punch = {t: 0, dur: 1, amp: 0};  // zoom breve de pantalla
	var cameraOn = false;    // el canvas tiene un transform puesto
	var orbOffset = {x: 0, y: 0};
	var squashOut = {sx: 1, sy: 1};
	var spotlights = [];     // BONOS RAROS: foco que oscurece la pantalla y rayos que giran: {t, dur, intro, rarity, color}
	var RARE_INTRO = [0, 480, 900];   // ms de preludio antes del texto (raro / legendario): la luz se recoge hacia el centro
	var RARE_HOLD = [0, 650, 1000];   // ms extra que el texto de un bono raro se queda en pantalla
	// (24-nov-2026, tono adulto) el legendario ya no es arcoíris: metal fundido, del blanco al rojo al carmesí
	var RAINBOW = ["255,240,214", "255,204,110", "250,150,50", "236,96,34", "200,36,30", "255,180,80", "170,24,28"];
	var flourishToken = 0;   // remate del contador de la cadena (golpe del total y vuelo al orbe): solo vale el último programado
	var TOTAL_HIT_DELAY = 140;   // ms tras el último bono (o el remate) hasta que golpea el total
	var TOTAL_FLY_DELAY = 420;   // ms del golpe a que salga volando
	var TOTAL_FLY_TIME = 560;    // ms que tarda en llegar al orbe
	var MULT_DOUBLE_DELAY = 380; // ms del golpe del «×N» a que el número se dobla
	var SUM_DELAY = 180;        // ms tras el último texto (o el remate) hasta que empieza la suma
	var SUM_GAP_START = 210, SUM_GAP_ACCEL = 14, SUM_GAP_MIN = 75;   // pausas entre pasos de la suma (se acelera)

	/** Cada nivel de intensidad: partículas, tamaño del texto (en largos de carta) y temblor. */
	var TIERS = {
		1: {particles: 6, size: 0.24, shake: 0, burst: 6, stagger: 30},
		2: {particles: 12, size: 0.32, shake: 0, burst: 14, stagger: 22},
		3: {particles: 22, size: 0.44, shake: 0.7, burst: 26, stagger: 16}
	};
	/** Tiempo (ms) que tardan las partículas de un bono en llegar al orbe de maná. */
	var BONUS_FLY = 700;

	/** Coordenadas de las zonas de la pantalla, dadas por main.js (funciones que reciben el dueño). */
	FX.setGeometry = function(g) { geometry = g; };

	/** Borra todos los efectos (partida nueva). */
	FX.clear = function() {
		particles = []; timeline = []; ghosts = []; flyers = []; glows = []; rings = []; floats = [];
		banners = []; reveals = []; spotlights = []; manaPending = {}; bonusQueueEnd = clock; bonusPlan = null;
		chain = {count: 0, total: 0, owner: -1}; counter = null; bolts = []; flash = {t: 0, dur: 0, alpha: 0, col: "255,255,255"}; fxCount = 0;
		shake = {t: 0, power: 0}; busyUntil = clock;
		impacts = []; flashes = []; vignettes = []; tremors = [];
		hit = 0; slow = {scale: 1, ms: 0}; punch = {t: 0, dur: 1, amp: 0}; flourishToken++;
		var canvas = jaws.canvas;
		if (canvas && canvas.style)
			canvas.style.transform = "";
		cameraOn = false;
		if (Game.Victorias) Game.Victorias.limpiar();   // auras de Nexos, marcadores de Tríada y avisos (js/grafica/victorias.js)
	};

	/**
	 * Programa `fn` dentro de `delay` ms del reloj de FX (el mismo que mueve las animaciones: se detiene con el hit-stop y FX.clear lo borra).
	 * Lo usa Game.Victorias para que cada marcador espere a que se vea su línea.
	 */
	FX.despues = function(delay, fn) { at(Math.max(delay, 0), fn); };

	/** Mantiene ocupada la jugada (el turno no cambia ni sale la pantalla final) hasta dentro de `ms` ms. */
	FX.ocupar = function(ms) { busyUntil = Math.max(busyUntil, clock + ms); };

	/** Duraciones (ms) de las fases de una jugada que usan los marcadores: giro de las capturas y brillo de las líneas. */
	FX.TIEMPOS = {giro: FLIP_TIME, brillo: GLOW_TIME};

	/** Si hay una secuencia de la jugada en curso (el turno no debe cambiar hasta que termine). */
	FX.blocking = function() { return clock < busyUntil; };

	/** Congela las animaciones de FX y de las cartas `ms` milisegundos (el instante del golpe). */
	FX.hitStop = function(ms) { if (!reduced()) hit = Math.max(hit, ms); };

	/** Cámara lenta: el tiempo de FX y de las cartas pasa a `scale` durante `ms` milisegundos (reales). */
	FX.slowMotion = function(scale, ms) { if (!reduced()) slow = {scale: scale, ms: Math.max(ms, slow.ms)}; };

	/**
	 * Tiempo que avanzan las animaciones de FX y de las cartas en este cuadro (main.js se lo pasa a Card.update y a
	 * FX.update): 0 durante el hit-stop, una fracción en cámara lenta.
	 * @param {number} delta ms reales del cuadro
	 */
	FX.step = function(delta) {
		if (hit > 0) { hit -= delta; return 0; }
		if (slow.ms > 0) { slow.ms -= delta; return delta * slow.scale; }
		return delta;
	};

	/** Zoom breve de pantalla (amp: 0.02 = 2 %). Se apaga con Game.settings.SCREEN_SHAKE = false o REDUCED_FX. */
	FX.punch = function(amp, ms) {
		if (!shakeOn()) return;
		punch = {t: ms, dur: ms, amp: Math.min(amp * fuerza(), 0.03)};
	};

	/** Fuerza de golpes, temblores y destellos según la tensión de la partida (Game.Tension.fuerza: 0,85 al empezar, 1,3 en el desenlace). */
	function fuerza() { return Game.Tension ? Game.Tension.fuerza() : 1; }

	function shakeOn() { return !(Game.settings && (Game.settings.SCREEN_SHAKE === false || Game.settings.REDUCED_FX)); }

	/** Si en esta casilla se está dibujando una carta que ya salió del tablero (para no tapar su elemento). */
	FX.hasGhostAt = function(pos) {
		for (var i = 0; i < ghosts.length; i++)
			if (ghosts[i].pos === pos) return true;
		return false;
	};

	/**
	 * Maná de bonos que el orbe del jugador todavía no debe mostrar (sus partículas van de camino): main.js dibuja
	 * el maná del motor menos esto, así el número sube cuando llegan las partículas de cada bono.
	 */
	FX.pendingMana = function(owner) { return manaPending[owner] || 0; };
	/** Da por llegado el maná pendiente de un jugador (al pagar una carta: el orbe muestra ya el valor real, sin bajar y volver a subir). */
	FX.settleMana = function(owner) { manaPending[owner] = 0; };

	/**
	 * Maná de un sacrificio: el orbe muestra el valor de antes hasta que la carta entra en el portal (delay ms); entonces
	 * sube con un "+N" flotante, un anillo y chispas (el sonido MANA_GAIN lo pone main.js).
	 */
	FX.manaGain = function(owner, amount, delay) {
		if (!(amount > 0)) return;
		manaPending[owner] = (manaPending[owner] || 0) + amount;
		at(delay, function() {
			manaPending[owner] = Math.max((manaPending[owner] || 0) - amount, 0);
			var target = geometry.mana ? geometry.mana(owner) : {x: jaws.width / 2, y: 0};
			floats.push({text: "+" + amount, x: target.x, y: target.y, t: 0, dur: FLOAT_TIME, color: "#7fe0ff", size: 0.3});
			rings.push({x: target.x, y: target.y, t: 0, dur: 450, color: "120,210,255", r0: 0.1, r1: 0.4});
			sparkBurst(target.x, target.y, "120,210,255", 10, 0.9);
		});
	};

	/** SUBASTA DE INICIO: «−N» de maná que sale del orbe de quien ganó la subasta (paga su oferta), con un anillo y chispas. */
	FX.manaSpent = function(owner, amount) {
		if (!(amount > 0)) return;
		var target = geometry.mana ? geometry.mana(owner) : {x: jaws.width / 2, y: 0};
		floats.push({text: "−" + amount, x: target.x, y: target.y, t: 0, dur: FLOAT_TIME * 1.4, color: "#ffb35c", size: 0.32});
		rings.push({x: target.x, y: target.y, t: 0, dur: 520, color: "255,170,80", r0: 0.4, r1: 0.08});
		sparkBurst(target.x, target.y, "255,170,80", 12, 1);
	};

	/** MANÁ VOLÁTIL: el maná de bonos que no se gastó se evapora del orbe («−N volátil», violeta, y chispas que suben). */
	FX.manaExpired = function(owner, amount) {
		if (!(amount > 0)) return;
		var target = geometry.mana ? geometry.mana(owner) : {x: jaws.width / 2, y: 0};
		floats.push({text: "−" + amount + " volátil", x: target.x, y: target.y, t: 0, dur: FLOAT_TIME * 1.5, color: "#d6a6ff", size: 0.26});
		rings.push({x: target.x, y: target.y, t: 0, dur: 600, color: "190,140,255", r0: 0.2, r1: 0.55});
		sparkBurst(target.x, target.y, "190,140,255", 14, 1.1);
	};

	/** Texto «Maná X2» bajo el mensaje de sacrificio (centro de la pantalla): el sacrificio dio el doble por ir por detrás en vida. */
	/** EXHUMAR (24-nov-2026): quien exhuma pierde vida; "-N" y golpe sobre su propio orbe de vida. */
	FX.lifeLoss = function(owner, amount) { damageAt(owner, amount, false); };

	FX.sacrificeDouble = function() {
		floats.push({text: "Maná X2", x: jaws.width / 2, y: jaws.height / 2 + L() * 0.42, t: 0, dur: FLOAT_TIME * 1.6, color: "#ffd24a", size: 0.3});
	};

	/** Plan de la última llamada a onEvents con bonos: {start, span} (ms desde ahora; span = hasta que llega el último), o null. */
	FX.bonusPlan = function() { return bonusPlan; };

	function at(delay, fn) { timeline.push({at: clock + delay, fn: fn}); }
	function rand(a, b) { return a + Math.random() * (b - a); }
	function L() { return Game.CARD_LENGTH; }

	// ---------------------------------------------------------------- eventos del motor

	/**
	 * Recibe los eventos de una acción del motor (ya aplicada) y programa los efectos.
	 * @param {Object[]} events
	 * @param {Object} state  el estado del motor después de la acción
	 */
	FX.onEvents = function(events, state) {
		var captures = 0, captureEvents = [], lineEvents = [], fullBoard = null, bonuses = [], breaks = [], turnSeen = false, gameOver = null, mults = [], golpe = null, vuelta = null;
		var cellOf = {};   // uid de carta -> casilla donde estaba (las cartas retiradas ya tienen position -1)
		var cardAt = {};   // casilla -> carta que salió de ella (para el color del elemento de ELEMENTAL)
		bonusPlan = null;
		for (var i = 0; i < events.length; i++) {
			var e = events[i];
			if (e.type === "capture") { captures++; captureEvents.push(e); }
			else if (e.type === "gameOver") gameOver = e;
			else if (e.type === "lines" || e.type === "fullBoard") {
				if (e.type === "lines") lineEvents.push(e); else fullBoard = e;
				for (var k = 0; k < e.cards.length; k++) { cellOf[e.cards[k].uid] = e.positions[k]; cardAt[e.positions[k]] = e.cards[k]; }
			} else if (e.type === "turn") turnSeen = true;   // los bonos que vienen después son del turno siguiente: cadena nueva
			else if (e.type === "bonus") { bonuses.push(e); breaks.push(turnSeen); turnSeen = false; }
			else if (e.type === "multiplicador") mults.push(e);
			else if (e.type === "primerGolpe") golpe = e;
			else if (e.type === "retorno") vuelta = e;
			// el evento heredado "combo" ya no dibuja nada: sus bonos llegan uno a uno como eventos "bonus"
		}
		var start = (captures > 0) ? FLIP_TIME : 0;
		// la jugada que gana la partida por daño: cámara lenta, destello y luego el resultado
		var won = !!(gameOver && gameOver.reason === "life" && (lineEvents.length || fullBoard));

		// capturas: cuando cada carta termina de girar, destello blanco y un anillo del color nuevo
		for (var ce = 0; ce < captureEvents.length; ce++)
			captureFlash(captureEvents[ce], FLIP_TIME - 30);

		// líneas: brillo, cartas al cementerio, daño flotante
		var totalDamage = 0;
		for (var li = 0; li < lineEvents.length; li++) {
			var le = lineEvents[li];
			totalDamage += le.damage;
			lineSequence(le, start + li * 120, cellOf, won);
		}
		// tablero lleno: todas las cartas vuelan, daño a los dos
		if (fullBoard) {
			fullBoardSequence(fullBoard, start, cellOf, won);
			totalDamage = Math.max(fullBoard.playerCards, fullBoard.opponentCards);
		}
		// bonos de maná: cola de textos y partículas al orbe (después de las capturas y del golpe de la línea)
		var busyEnd = 0;
		if (golpe) busyEnd = primerGolpe(golpe, start + 800);   // antes que los bonos de maná, que esperan en la cola
		if (bonuses.length)
			busyEnd = scheduleBonuses(bonuses, breaks, cardAt, start + ((lineEvents.length || fullBoard) ? 800 : 0), mults);   // los textos de bonos salen en el mismo sitio que ¡Línea!/¡Lleno!: esperan a que se desvanezca (empieza a los 800 ms)
		if (vuelta) busyEnd = retorno(vuelta, state, start + 800);   // después de los bonos de maná
		// temblor en las jugadas grandes (los bonos grandes tiemblan solos)
		var big = totalDamage >= 4 || fullBoard;
		if (big)
			at(start + (lineEvents.length ? 150 : 0), function() { FX.shake(totalDamage >= 6 || fullBoard ? 1 : 0.6); });
		if (captures > 0 || lineEvents.length || fullBoard)
			busyUntil = Math.max(busyUntil, clock + start + (lineEvents.length || fullBoard ? GLOW_TIME + FLY_TIME + 360 : 0));
		if (busyEnd > 0)
			busyUntil = Math.max(busyUntil, busyEnd + 60);

		// habilidades: un pulso de luz donde está la carta
		for (var j = 0; j < events.length; j++) {
			if (events[j].type !== "ability") continue;
			abilityPulse(events[j], state, cellOf, start);
		}
	};

	/** Destello blanco y anillo sobre una carta capturada cuando termina de girar. */
	function captureFlash(e, delay) {
		at(delay, function() {
			if (!(e.position >= 0)) return;
			var x = Game.cellX(e.position), y = Game.cellY(e.position);
			flashes.push({pos: e.position, t: 0, dur: 260});
			rings.push({x: x, y: y, t: 0, dur: 480, color: (e.owner === Game.PLAYER) ? "120,190,255" : "255,120,110", r0: 0.3, r1: 0.85, width: 0.04});
			sparkBurst(x, y, "255,255,255", 6, 0.8);
		});
	}

	/**
	 * Una carta acaba de caer en su casilla (main.js lo llama cuando termina la animación de colocar):
	 * squash & stretch, anillo de polvo y chispas del elemento si es afín; las cartas de coste 7 o más pegan más fuerte.
	 * @param {number} pos casilla
	 * @param {Object} card la carta
	 * @param {number} element elemento de la casilla (0 = ninguno)
	 */
	FX.landing = function(pos, card, element) {
		var x = Game.cellX(pos), y = Game.cellY(pos), big = !!(card && card.mana >= 7);
		impacts.push({pos: pos, t: 0, dur: big ? 170 : 140, amp: big ? 0.2 : 0.14});
		rings.push({x: x, y: y + L() * 0.15, t: 0, dur: big ? 480 : 360, color: "235,222,200", r0: 0.3, r1: big ? 1.0 : 0.72, width: big ? 0.045 : 0.03});
		if (big) {
			rings.push({x: x, y: y, t: -90, dur: 420, color: "255,255,255", r0: 0.2, r1: 0.7, width: 0.02});
			FX.shake(0.25);
		}
		if (element && card && card.element === element && ELEMENT_COLORS[element]) {
			sparkBurst(x, y, ELEMENT_COLORS[element].a, big ? 18 : 12, 1.1);
			rings.push({x: x, y: y, t: 0, dur: 420, color: ELEMENT_COLORS[element].b, r0: 0.2, r1: 0.65, width: 0.02});
		}
	};

	/**
	 * Escala de la carta de una casilla mientras se aplasta al caer: {sx, sy} (anclada abajo), o null si no hay impacto.
	 * main.js la usa al dibujar las cartas del tablero.
	 */
	FX.squash = function(pos) {
		for (var i = 0; i < impacts.length; i++) {
			if (impacts[i].pos !== pos) continue;
			var im = impacts[i], k = Math.min(im.t / im.dur, 1);
			var a = im.amp * Math.sin(k * Math.PI * 2.2) * Math.pow(1 - k, 1.5);   // + = aplastada, luego rebota estirada
			squashOut.sx = 1 + a * 0.75;
			squashOut.sy = 1 - a;
			return squashOut;
		}
		return null;
	};

	/** Temblor del orbe de vida dañado: desplazamiento {x, y} a sumar a su posición. */
	FX.orbShake = function(owner) {
		orbOffset.x = 0; orbOffset.y = 0;
		for (var i = 0; i < tremors.length; i++) {
			if (tremors[i].owner !== owner) continue;
			var k = tremors[i].t / tremors[i].dur, amp = tremors[i].amp * (1 - k);
			orbOffset.x += Math.sin(tremors[i].t * 0.09) * amp;
			orbOffset.y += Math.cos(tremors[i].t * 0.13) * amp * 0.6;
		}
		return orbOffset;
	};

	function lineSequence(e, delay, cellOf, won) {
		var color = (e.owner === Game.PLAYER) ? "120,190,255" : "255,120,110";
		// las cartas siguen en su casilla mientras brilla la línea
		for (var k = 0; k < e.cards.length; k++)
			ghosts.push({card: e.cards[k], pos: cellOf[e.cards[k].uid], until: clock + delay + GLOW_TIME * 0.7 + k * FLY_STAGGER});
		at(delay, function() {
			for (var i = 0; i < e.lines.length; i++)
				glows.push({cells: e.lines[i], t: 0, dur: GLOW_TIME, color: color});
			if (won) FX.slowMotion(0.35, 700);   // la jugada que gana: cámara lenta durante el brillo y el vuelo
		});
		// hit-stop cuando el brillo llega al final de la línea
		at(delay + GLOW_TIME, function() { FX.hitStop(won ? 140 : 70); });
		var flyStart = delay + GLOW_TIME * 0.7;
		for (var c = 0; c < e.cards.length; c++)
			scheduleFly(e.cards[c], cellOf[e.cards[c].uid], flyStart + c * FLY_STAGGER);
		// daño flotante sobre la vida del rival
		at(flyStart + 250, function() {
			damageAt(!e.owner, e.damage, won);
		});
	}

	function fullBoardSequence(e, delay, cellOf, won) {
		for (var k = 0; k < e.cards.length; k++) {
			var pos = cellOf[e.cards[k].uid];
			ghosts.push({card: e.cards[k], pos: pos, until: clock + delay + 300 + k * 35});
			scheduleFly(e.cards[k], pos, delay + 300 + k * 35);
		}
		at(delay + 150, function() {
			var all = [];
			for (var i = 0; i < Game.BOARD_CELLS; i++) all.push(i);
			glows.push({cells: all, t: 0, dur: GLOW_TIME, color: "255,230,140", flash: true});
			if (won) FX.slowMotion(0.35, 700);
		});
		at(delay + 300 + 16 * 35 + 200, function() {
			if (e.playerCards) damageAt(Game.OPPONENT, e.playerCards, won);
			if (e.opponentCards) damageAt(Game.PLAYER, e.opponentCards, won);
		});
	}

	/**
	 * Una carta vuela desde la pila (cementerio) de un jugador hasta un punto de la pantalla (p. ej. su sitio en una mano):
	 * acción "move" de una habilidad o del botón "A la mano" / "A la mano del rival" de la lista del cementerio.
	 * @param {Object} card  carta que se dibuja volando
	 * @param {boolean} pileOwner  jugador cuyo cementerio es el origen
	 * @param {number} x  destino
	 * @param {number} y
	 * @param {string} [landSound]  clave del sonido al llegar (por defecto "DRAW"; "" = ninguno)
	 */
	FX.flyFromPile = function(card, pileOwner, x, y, landSound) {
		var pile = geometry.pile ? geometry.pile(pileOwner) : {x: jaws.width / 2, y: jaws.height / 2, scale: 0.4};
		flyers.push({card: card, x0: pile.x, y0: pile.y, scale0: pile.scale || 0.45, x1: x, y1: y, t: 0, dur: FLY_TIME, scale1: 1,
			spin: rand(-0.4, 0.4), landSound: landSound === undefined ? "DRAW" : landSound});
		sparkBurst(pile.x, pile.y, (card.owner === Game.PLAYER) ? "150,200,255" : "255,150,140", 8, 0.8);
		busyUntil = Math.max(busyUntil, clock + FLY_TIME + 60);
	};

	function scheduleFly(card, pos, delay) {
		at(delay, function() {
			if (pos === undefined) return;
			var pile = geometry.pile ? geometry.pile(card.deckOwner) : {x: jaws.width / 2, y: 0, scale: 0.4};
			flyers.push({card: card, x0: Game.cellX(pos), y0: Game.cellY(pos), x1: pile.x, y1: pile.y, t: 0, dur: FLY_TIME,
				scale1: pile.scale || 0.45, spin: rand(-0.6, 0.6)});
			sparkBurst(Game.cellX(pos), Game.cellY(pos), (card.owner === Game.PLAYER) ? "150,200,255" : "255,150,140", 10, 0.9);
		});
	}

	/** Sound of an effect (Game.Sound, js/sonido/sound.js). */
	var lastGraveSound = -1e9;
	function sound(key, strength, rate) {
		if (key && Game.Sound && typeof Game.Sound.play === "function")
			Game.Sound.play(key, strength, rate);
	}

	// ---------------------------------------------------------------- ajustes de la escalada (Game.settings.FX)

	var FX_DEFAULTS = {CHAIN_MAX_LEVEL: 8, PARTICLES_PER_LEVEL: 0.3, SIZE_PER_LEVEL: 0.08, SPEED_PER_LEVEL: 0.1, SHAKE_PER_LEVEL: 0.12,
		TEXT_SCALE_PER_LEVEL: 0.03, SLOT_SPEEDUP: 0.04, SPARKS_FROM: 2, LIGHTNING_FROM: 3, FLASH_FROM: 4, FLASH_MAX_ALPHA: 0.34,
		MAX_BOLTS: 14, FINALE_MIN_CHAIN: 4, FINALE_COMBO_MIN: 3, MAX_PARTICLES: 420, INTENSITY: 1, NEXUS_TINT: false};
	var HOLD_COUNTER = 900;   // ms que sigue a la vista el contador acumulado tras el último bono

	function fxs(key) {
		var o = Game.settings && Game.settings.FX;
		return (o && o[key] !== undefined) ? o[key] : FX_DEFAULTS[key];
	}
	/** Efectos reducidos (accesibilidad / rendimiento): Game.settings.REDUCED_FX. */
	function reduced() { return !!(Game.settings && Game.settings.REDUCED_FX); }
	/** Multiplicador de cantidad de partículas y rayos. */
	function amount() { return Math.max(fxs("INTENSITY"), 0) * (reduced() ? 0.3 : 1); }
	function maxParticles() { return Math.round(fxs("MAX_PARTICLES") * (reduced() ? 0.4 : 1)); }
	/** Nivel de cadena acotado por CHAIN_MAX_LEVEL. */
	function clampLevel(level) { return Math.max(Math.min(level, fxs("CHAIN_MAX_LEVEL")), 1); }
	/** Color (R,G,B) del nivel de cadena (el mismo del bloque "+" de los números de img/bonus-num.png). */
	function levelColor(level) {
		var cols = fxs("LEVEL_COLORS") || (Game.BONUS_ATLAS && Game.BONUS_ATLAS.levelColors) || ["255,236,150"];   // (24-nov-2026) acero → fuego
		return cols[Math.min(clampLevel(level), cols.length) - 1];
	}

	/** Añade una partícula de efecto respetando el tope de partículas vivas (devuelve false si no cabe). */
	function pushFx(p) {
		if (fxCount >= maxParticles())
			return false;
		fxCount++;
		// (26-nov-2026, tono adulto) las partículas de los combos ya no son de colores: brasas, oro y metal al rojo (ver sober)
		if (p.color && p.kind !== "smoke") { p.color = sober(p.color); if (p.col) p.col = "rgb(" + p.color + ")"; }
		particles.push(p);
		return true;
	}

	/**
	 * (26-nov-2026, pedido del usuario: «sin fuegos artificiales de colores; público adulto de fantasía») Color sobrio de una partícula,
	 * anillo o rayo de los efectos: según su brillo va de la brasa oscura a la brasa, el oro y el metal al rojo blanco, con solo un 15 %
	 * del tono original (un azul se vuelve acero templado, un verde, bronce viejo). Las partículas de ambiente de las casillas no pasan por aquí.
	 */
	var soberCache = {};
	var SOBER_RAMP = [[110, 36, 18], [222, 104, 38], [250, 172, 78], [255, 214, 140], [255, 244, 226]];
	function sober(c) {
		if (!fxs("SOBER_PARTICLES") || !c) return c;
		var hit = soberCache[c];
		if (hit) return hit;
		var a = String(c).split(","), r = +a[0], g = +a[1], b = +a[2];
		var lum = Math.min(Math.max((0.3 * r + 0.59 * g + 0.11 * b) / 255, 0), 1) * (SOBER_RAMP.length - 1);
		var i = Math.min(Math.floor(lum), SOBER_RAMP.length - 2), k = lum - i, lo = SOBER_RAMP[i], hi = SOBER_RAMP[i + 1], out = [];
		for (var j = 0; j < 3; j++) out.push(Math.round((lo[j] + (hi[j] - lo[j]) * k) * 0.85 + [r, g, b][j] * 0.15));
		return (soberCache[c] = out.join(","));
	}

	/** Humo oscuro que sube y se abre (golpes grandes: remate, bonos raros): da peso, como el polvo tras un impacto. */
	function smokePuff(x, y, n, spread) {
		var l = L();
		for (var i = 0; i < n; i++)
			if (!pushFx({kind: "smoke", x: x + rand(-1, 1) * l * (spread || 0.6), y: y + rand(-0.3, 0.4) * l, vx: rand(-1, 1) * l * 0.00025,
				vy: -rand(0.2, 0.6) * l * 0.0003, life: 0, max: rand(1100, 1900), delay: rand(0, 120), size: rand(0.35, 0.7) * l, color: "18,16,18"}))
				return;
	}

	/** Sonido de un bono según su nivel de cadena: el sonido del bono más agudo y fuerte, y capas encima a partir de ciertos niveles. */
	function bonusSound(key, strength, level) {
		var cp = (Game.Sound && Game.Sound.chainParams) ? Game.Sound.chainParams(level) : {rate: 1, volume: 1, layers: []};
		sound(key, strength * cp.volume, cp.rate);
		for (var i = 0; i < cp.layers.length; i++) {
			var ly = cp.layers[i];
			if (Game.Sound && Game.Sound.later)
				Game.Sound.later(ly.key, ly.delay, ly.volume, ly.rate);
		}
	}

	/**
	 * Daño sobre el orbe de vida de `owner`: número grande con rebote (debajo del orbe, así no tapa su valor), anillo,
	 * chispas, temblor del orbe, viñeta roja del lado de quien recibe y sacudida proporcional. `won`: golpe que gana la partida.
	 */
	function damageAt(owner, amount, won) {
		var p = geometry.life ? geometry.life(owner) : {x: jaws.width / 2, y: L()};
		var fx0 = Math.min(Math.max(p.x, L() * 0.35), jaws.width - L() * 0.35);
		floats.push({text: "-" + amount, x: fx0, y: p.y + L() * 0.55, t: 0, dur: FLOAT_TIME + 200, color: "#ff5a4f",
			size: 0.34 + 0.04 * Math.min(amount, 8), big: true});
		sound("DAMAGE");
		rings.push({x: p.x, y: p.y, t: 0, dur: 520, color: "255,90,80", r0: 0.1, r1: 0.45 + 0.03 * Math.min(amount, 8)});
		sparkBurst(p.x, p.y, "255,110,90", 14 + Math.min(amount, 8) * 2, 1.1);
		tremors.push({owner: owner, t: 0, dur: 450, amp: L() * 0.035 * Math.min(0.4 + 0.15 * amount, 1.2)});
		if (!reduced())
			vignettes.push({right: p.x > jaws.width / 2, t: 0, dur: 320 + Math.min(amount, 6) * 15, amp: Math.min(0.3 + 0.09 * amount, 0.85)});
		FX.shake(Math.min(0.18 + 0.12 * amount, 1));
		if (won) {
			FX.hitStop(140);
			FX.punch(0.03, 600);
			screenFlash(0.6, 700, "255,255,255");
		}
	}

	// ---------------------------------------------------------------- bonos de maná

	/** Tiempo (ms) que ocupa un bono en la cola según su intensidad (Game.settings.BONUS_TIME: pequeño 85 %, grande 115 %). */
	function bonusSlot(tier, level) {
		var base = (Game.settings && Game.settings.BONUS_TIME > 0) ? Game.settings.BONUS_TIME : 600;
		// la cadena se acelera con el nivel (más ritmo, más emoción), hasta un 30 % más corta
		var speed = Math.max(1 - fxs("SLOT_SPEEDUP") * (clampLevel(level || 1) - 1), 0.7);
		return Math.round(base * (tier === 1 ? 0.85 : tier === 3 ? 1.15 : 1) * speed);
	}

	/** Color del elemento más repetido entre las cartas de las líneas de un bono ELEMENTAL (undefined si no hay dos iguales). */
	function dominantElementColor(b, cardAt) {
		var counts = {}, best = 0, bestEl = 0, cells = b.cartas || [];
		for (var i = 0; i < cells.length; i++) {
			var c = cardAt[cells[i]], el = c ? c.element : 0;
			if (!el) continue;
			counts[el] = (counts[el] || 0) + 1;
			if (counts[el] > best) { best = counts[el]; bestEl = el; }
		}
		return (best >= 2 && ELEMENT_COLORS[bestEl]) ? ELEMENT_COLORS[bestEl].a : undefined;
	}

	/** De dónde salen las partículas de un bono: lista de puntos {x, y}. */
	function bonusSources(b) {
		var pts = [], o = b.origen;
		function owner(fn) { var p = geometry[fn] ? geometry[fn](b.jugador) : null; if (p) pts.push({x: p.x, y: p.y}); }
		if (Array.isArray(o)) {
			var seen = {};
			for (var i = 0; i < o.length && pts.length < 8; i++) {
				if (seen[o[i]] || !(o[i] >= 0)) continue;
				seen[o[i]] = true;
				pts.push({x: Game.cellX(o[i]), y: Game.cellY(o[i])});
			}
		} else if (o === "vida") owner("life");
		else if (o === "cementerio") owner("pile");
		else if (o === "mazo") owner("deck");
		else if (o === "orbe") owner("mana");
		if (!pts.length) owner("mana");
		if (!pts.length) pts.push({x: jaws.width / 2, y: jaws.height / 2});
		return pts;
	}

	/**
	 * Pone en la cola los bonos de una acción: cada uno sale después del anterior (nunca a la vez) y su maná se
	 * descuenta de lo que muestra el orbe hasta que sus partículas llegan.
	 * @param {Object[]} list  eventos "bonus" en el orden del motor
	 * @param {boolean[]} breaks  por bono: true si entre el anterior y este hubo un cambio de turno (empieza una cadena nueva)
	 * @param {Object} cardAt  casilla -> carta que salió de ella
	 * @param {number} base    ms (desde ahora) en que puede empezar el primero
	 * @return {number} reloj (ms) en que llega el último
	 */
	function scheduleBonuses(list, breaks, cardAt, base, mults) {
		var t = Math.max(clock + base, bonusQueueEnd), first = t, lastArrive = t, lastInfo = null, lastB = null;
		// suma estilo Balatro: si la acción trae 2 o más bonos de quien juega (sin TEMPLANZA ni la FURIA del rival), primero
		// salen solo sus textos (sin "+N"), luego el contador los suma paso a paso con un tono que sube (TALLY_1..8) y al
		// final el total golpea (TALLY_TOTAL) y vuela al orbe de maná (MANA_FLY); el orbe sube recién cuando llega
		var gOwner, inGroup = [], gTotal = 0, gCount = 0;
		for (var gi = 0; gi < list.length; gi++)
			if (list[gi].tipo !== "TEMPLANZA" && gOwner === undefined) gOwner = list[gi].jugador;
		for (gi = 0; gi < list.length; gi++) {
			inGroup[gi] = list[gi].tipo !== "TEMPLANZA" && list[gi].jugador === gOwner;
			if (inGroup[gi]) { gCount++; gTotal += list[gi].cantidad; }
		}
		// MULTIPLICADOR (RESILIENCIA / ULTRA, evento "multiplicador" de quien juega): pasa también por la suma, aunque sea un solo bono; el maná de
		// más (`extra`) se suma al pendiente del orbe ya (el motor lo tiene) y llega junto con el total
		var mult = null, sobra = 0;
		for (var mi = 0; mults && mi < mults.length; mi++) {
			if (!(mults[mi].extra > 0)) continue;
			if (mults[mi].jugador === gOwner && gTotal > 0) {
				mult = mult || {extra: 0, factor: 1, tipos: []};
				mult.extra += mults[mi].extra; mult.factor = mults[mi].multiplicador;
				for (var ti = 0; ti < mults[mi].tipos.length; ti++) if (mult.tipos.indexOf(mults[mi].tipos[ti]) < 0) mult.tipos.push(mults[mi].tipos[ti]);
			} else {   // sin bonos de ese jugador en la acción (no debería pasar): llega solo, sin suma
				manaPending[mults[mi].jugador] = (manaPending[mults[mi].jugador] || 0) + mults[mi].extra;
				sobra = mults[mi].extra;
				(function(o, n) { at(Math.max(t + 600 - clock, 0), function() { manaPending[o] = Math.max((manaPending[o] || 0) - n, 0); }); })(mults[mi].jugador, mults[mi].extra);
			}
		}
		var multi = (gCount >= 2 || (gCount >= 1 && mult !== null)) && gTotal > 0, gLevel = 1;
		if (mult) manaPending[gOwner] = (manaPending[gOwner] || 0) + mult.extra;
		function plan(b, when, idx) {
			// cadena: bonos seguidos del mismo jugador sin cambio de turno (TEMPLANZA, que abre el turno, va aparte y no sube el nivel)
			if (breaks[idx] || b.jugador !== chain.owner) { chain.count = 0; chain.total = 0; }
			chain.owner = b.jugador;
			var level, total;
			if (b.tipo === "TEMPLANZA") { level = 1; total = b.cantidad; chain.count = 0; chain.total = 0; }
			else { chain.count++; chain.total += b.cantidad; level = chain.count; total = chain.total; }
			var tier = Game.bonusTier ? Game.bonusTier(b) : 2, lv = clampLevel(level);
			var info = {tier: tier, cfg: TIERS[tier] || TIERS[2], text: Game.bonusText ? Game.bonusText(b) : "¡" + b.tipo + "!",
				color: (Game.BONUS_COLOR && Game.BONUS_COLOR[b.tipo]) || "120,210,255", level: lv, total: total, finale: false,
				multi: multi && inGroup[idx]};
			if (info.multi) gLevel = Math.max(gLevel, lv);
			if (b.tipo === "ELEMENTAL")
				info.color = dominantElementColor(b, cardAt) || info.color;
			var n = info.cfg.particles + 2 * Math.min(Math.max(b.cantidad - 1, 0), 4);
			n = Math.max(Math.round(n * (1 + fxs("PARTICLES_PER_LEVEL") * (lv - 1)) * amount()), 2);
			info.n = n;
			info.stagger = info.cfg.stagger / (1 + 0.3 * (lv - 1));   // con muchas partículas salen más juntas
			info.arrive = BONUS_FLY + Math.round(n * info.stagger * 0.5);
			// BONO RARO / LEGENDARIO (Game.bonusRarity): preludio (la pantalla se oscurece y la luz se recoge) y luego el texto, más tiempo
			info.rarity = Game.bonusRarity ? Game.bonusRarity(b) : 0;
			var intro = RARE_INTRO[info.rarity] || 0;
			if (info.rarity) {
				at(when - clock, function() { rareIntro(b, info, intro); });
			}
			manaPending[b.jugador] = (manaPending[b.jugador] || 0) + b.cantidad;
			at(when + intro - clock, function() { launchBonus(b, info); });
			if (!info.multi)   // en la suma, el maná llega al orbe todo junto al final (sumArrive)
				at(when + intro + info.arrive - clock, function() { arriveBonus(b, info); });
			lastArrive = Math.max(lastArrive, when + intro + info.arrive);
			lastInfo = info; lastB = b;
			return bonusSlot(tier, lv) + intro + (RARE_HOLD[info.rarity] || 0);
		}
		for (var i = 0; i < list.length; i++)
			t += plan(list[i], t, i);
		// remate: cadena larga o un ¡COMBO! grande
		if (lastB && lastB.tipo !== "TEMPLANZA" && (chain.count >= fxs("FINALE_MIN_CHAIN") ||
				(lastB.tipo === "COMBO" && lastB.cantidad >= fxs("FINALE_COMBO_MIN")))) {
			if (lastB.tipo === "COMBO") {
				lastInfo.finale = true;   // el propio ¡COMBO! sale más grande y con explosión
				t += 380;
			} else {
				var fin = {level: lastInfo.level, total: chain.total, owner: lastB.jugador};
				at(t - clock, function() { launchFinale(fin); });
				t += 900;
			}
			lastArrive = Math.max(lastArrive, t);
		}
		// la suma: después de los textos (y del remate), el contador cuenta el total paso a paso, golpea y vuela al orbe
		if (multi) {
			var extra = mult ? mult.extra : 0;
			var tok = ++flourishToken, grp = {owner: gOwner, total: gTotal + extra, base: gTotal, level: gLevel, released: false};
			var gaps = sumGaps(gTotal), sumDur = 0;
			for (var sg = 0; sg < gaps.length; sg++) sumDur += gaps[sg];
			var sumAt = Math.max(t, lastArrive) + SUM_DELAY;
			var hitAt = sumAt + sumDur + TOTAL_HIT_DELAY, arriveAt = hitAt + TOTAL_FLY_DELAY + TOTAL_FLY_TIME;
			at(sumAt - clock, function() { sumStart(tok, grp, gaps); });
			if (mult) {
				// tras sumar los bonos: el texto de cada multiplicador (uno tras otro), el «×N» golpea el total y el número se dobla (sonido más grave)
				var mt = hitAt;
				for (var mx = 0; mx < mult.tipos.length; mx++) {
					mt = multText(mult.tipos[mx], mt, gLevel);
				}
				var multAt = mt + 60, dobleAt = multAt + MULT_DOUBLE_DELAY;
				at(multAt - clock, function() { multHit(tok, mult); });
				at(dobleAt - clock, function() { multDouble(tok, grp); });
				hitAt = dobleAt;
				arriveAt = hitAt + TOTAL_FLY_DELAY + TOTAL_FLY_TIME;
			} else
				at(hitAt - clock, function() { totalHit(tok, grp.owner); });
			at(hitAt + TOTAL_FLY_DELAY - clock, function() { totalLaunch(tok); });
			at(arriveAt + 400 - clock, function() { releaseGroup(grp); });   // seguro: el maná nunca queda colgado
			t = arriveAt;
			lastArrive = Math.max(lastArrive, arriveAt);
		}
		bonusQueueEnd = t;
		bonusPlan = {start: first - clock, span: lastArrive - first};
		return lastArrive;
	}

	/** Contador acumulado de la cadena ("+7 MANÁ"): se actualiza con cada bono y rebota. Solo se ve desde el nivel 2. */
	function touchCounter(b, info, dur) {
		if (!counter || counter.owner !== b.jugador || info.total < counter.total)
			counter = {total: 0, shown: 0, acc: 0, owner: b.jugador, big: 0};
		counter.total = info.total;
		counter.level = info.level;
		counter.visible = info.level >= 2;
		counter.phase = "";
		counter.bump = 0;
		counter.until = clock + dur + HOLD_COUNTER;
	}

	/** Pausas (ms) entre los pasos de la suma: empieza pausada y se acelera (máx. 24 pasos; con más maná cada paso suma más). */
	function sumGaps(total) {
		var steps = Math.min(Math.max(total, 1), 24), gaps = [];
		for (var i = 0; i < steps; i++) gaps.push(Math.max(SUM_GAP_MIN, SUM_GAP_START - SUM_GAP_ACCEL * i));
		return gaps;
	}

	/** Empieza la suma: el contador aparece en 0 y sube paso a paso (FX.update lo avanza). */
	function sumStart(tok, grp, gaps) {
		if (tok !== flourishToken) return;
		counter = {total: grp.base, shown: 0, acc: 0, owner: grp.owner, big: 0, level: grp.level, visible: true, phase: "sum",
			bump: 0, until: clock + 1e7, group: grp, gaps: gaps, step: 0, sumT: 0, nextAt: 0};
	}

	/** Un paso de la suma: el número salta, una nota más aguda (TALLY_1..8 repartidas en toda la suma), chispas, y algo de temblor al final. */
	function sumStep() {
		var c = counter, steps = c.gaps.length, l = L();
		c.step++;
		c.shown = (c.step >= steps) ? c.total : Math.max(c.shown + 1, Math.round(c.total * c.step / steps));
		c.bump = 0;
		var k = c.step / steps, p = counterPos(l);
		sound("TALLY_" + Math.min(1 + Math.floor((c.step - 1) * 8 / steps), 8), 0.75 + 0.35 * k);
		var lc = levelColor(Math.max(1, Math.round(c.level * k)));
		sparkBurst(p.x + rand(-0.6, 0.6) * l, p.y, lc, Math.max(Math.round((4 + 6 * k) * amount()), 1), 0.7 + 0.8 * k);
		if (k > 0.5 && !reduced()) streakBurst(p.x, p.y, lc, Math.max(Math.round(5 * k * amount()), 1), 0.8 + k, 1);
		rings.push({x: p.x, y: p.y, t: 0, dur: 260, color: lc, r0: 0.25, r1: 0.55 + 0.4 * k, width: 0.02});
		if (k > 0.6) FX.shake(0.12 + 0.25 * k);
	}

	/** El maná de la suma llega al orbe: el número del orbe sube todo de golpe (una sola vez aunque se llame dos). */
	function releaseGroup(grp) {
		if (!grp || grp.released) return;
		grp.released = true;
		manaPending[grp.owner] = Math.max((manaPending[grp.owner] || 0) - grp.total, 0);
	}

	/**
	 * El total de la suma golpea (estilo Balatro): el contador muestra ya todo, crece, destello dorado, hit-stop,
	 * zoom breve y TALLY_TOTAL.
	 */
	function totalHit(tok, owner) {
		if (tok !== flourishToken || !counter || counter.owner !== owner) return;
		var l = L();
		counter.shown = counter.total; counter.acc = 0;
		counter.visible = true; counter.phase = "hit"; counter.hitAt = clock;
		counter.until = clock + TOTAL_FLY_DELAY + TOTAL_FLY_TIME + 400;
		var c = counterPos(l);
		sound("TALLY_TOTAL");
		screenFlash(0.18, 300, levelColor(counter.level));
		sparkBurst(c.x, c.y, "255,225,120", Math.round(26 * amount()), 1.6);
		rings.push({x: c.x, y: c.y, t: 0, dur: 650, color: "255,225,120", r0: 0.2, r1: 1.15, width: 0.05});
		rings.push({x: c.x, y: c.y, t: -110, dur: 650, color: "140,215,255", r0: 0.15, r1: 0.9, width: 0.03});
		FX.hitStop(90);
		FX.punch(0.012 + Math.min(counter.total, 10) * 0.0015, 380);
	}

	/** ¡PRIMER GOLPE! (la línea de quien inicia hizo daño de más): texto con su sonido, chispas en la línea y temblor. Entra en la cola de los bonos; devuelve el reloj en que acaba. */
	function primerGolpe(e, base) {
		var b = {tipo: "PRIMER_GOLPE"}, when = Math.max(clock + base, bonusQueueEnd), dur = bonusSlot(2, 1) + 120, color = Game.BONUS_COLOR.PRIMER_GOLPE;
		at(when - clock, function() {
			banners.push({key: "PRIMER_GOLPE", text: Game.bonusText(b), num: -1, t: 0, dur: dur, color: color, tier: 2, level: 1, finale: false, rarity: 0});
			bonusSound(Game.Sound && Game.Sound.bonusSoundKey ? Game.Sound.bonusSoundKey(b) : "DAMAGE", 1, 1);
			if (reduced()) return;
			for (var i = 0; i < e.posiciones.length; i++)
				sparkBurst(Game.cellX(e.posiciones[i]), Game.cellY(e.posiciones[i]), color, Math.round(8 * amount()), 1.2);
			FX.shake(0.5);
		});
		bonusQueueEnd = when + dur;
		return when + dur;
	}

	/** ¡RETORNO!: texto con su sonido y las cartas que vuelan del Destierro a la mano, una tras otra. Entra en la cola de los bonos; devuelve el reloj en que acaba. */
	function retorno(e, state, base) {
		var b = {tipo: "RETORNO"}, when = Math.max(clock + base, bonusQueueEnd), dur = Math.max(bonusSlot(3, 1) + 120, e.cartas.length * 160 + FLY_TIME);
		at(when - clock, function() {
			banners.push({key: "RETORNO", text: Game.bonusText(b), num: -1, t: 0, dur: dur, color: Game.BONUS_COLOR.RETORNO, tier: 3, level: 1, finale: false, rarity: 0});
			bonusSound(Game.Sound && Game.Sound.bonusSoundKey ? Game.Sound.bonusSoundKey(b) : "DRAW", 1, 1);
		});
		e.cartas.forEach(function(carta, i) {
			at(when - clock + i * 160, function() {
				var mano = (e.jugador === Game.PLAYER ? state.player : state.opponent).hand, k = mano.indexOf(carta);
				if (k < 0) return;
				var hp = Game.handPos(e.jugador, k, mano.length, false), ex = geometry.exile ? geometry.exile() : {x: jaws.width / 2, y: jaws.height / 2};
				flyers.push({card: carta, x0: ex.x, y0: ex.y, scale0: 0.45, x1: hp.x, y1: hp.y, t: 0, dur: FLY_TIME, scale1: 1, spin: rand(-0.4, 0.4), landSound: "DRAW"});
			});
		});
		bonusQueueEnd = when + dur;
		return when + dur;
	}

	/** Texto de un multiplicador (RESILIENCIA / ULTRA) en el centro, con el sonido de su tipo; devuelve el reloj en que acaba (el siguiente texto empieza ahí). */
	function multText(tipo, when, level) {
		var b = {tipo: tipo}, tier = Game.bonusTier ? Game.bonusTier(b) : 3, dur = bonusSlot(tier, level) + 120;
		at(when - clock, function() {
			banners.push({key: tipo, text: Game.bonusText ? Game.bonusText(b) : "¡" + tipo + "!", num: -1, t: 0, dur: dur,
				color: (Game.BONUS_COLOR && Game.BONUS_COLOR[tipo]) || "255,196,64", tier: tier, level: level, finale: false, rarity: 0});
			bonusSound(Game.Sound && Game.Sound.bonusSoundKey ? Game.Sound.bonusSoundKey(b) : "MANA_GAIN", 0.95, level);
		});
		return when + dur;
	}

	/** El «×N» golpea el total de la suma (el número aún muestra la base). Con REDUCED_FX solo el sonido y el «×N» fijo. */
	function multHit(tok, m) {
		if (tok !== flourishToken || !counter) return;
		counter.phase = "hit"; counter.hitAt = clock; counter.visible = true; counter.acc = 0;
		counter.mult = {factor: m.factor, at: clock};
		counter.until = clock + MULT_DOUBLE_DELAY + TOTAL_FLY_DELAY + TOTAL_FLY_TIME + 600;
		sound("TALLY_TOTAL");
		if (reduced()) return;
		var c = counterPos(L());
		screenFlash(0.2, 320, "255,200,90");
		sparkBurst(c.x, c.y, "255,200,90", Math.round(22 * amount()), 1.5);
		rings.push({x: c.x, y: c.y, t: 0, dur: 600, color: "255,200,90", r0: 0.2, r1: 1.1, width: 0.05});
		FX.hitStop(90);
		FX.punch(0.016, 380);
	}

	/** El número se dobla (base → total del motor) con su sonido grave (MULTIPLICA). */
	function multDouble(tok, grp) {
		if (tok !== flourishToken || !counter || counter.group !== grp) return;
		counter.total = grp.total; counter.shown = grp.total;
		counter.phase = "hit"; counter.hitAt = clock; counter.bump = 0;
		sound("MULTIPLICA");
		if (reduced()) return;
		var c = counterPos(L());
		sparkBurst(c.x, c.y, "255,150,60", Math.round(26 * amount()), 1.7);
		rings.push({x: c.x, y: c.y, t: 0, dur: 650, color: "255,160,70", r0: 0.2, r1: 1.3, width: 0.06});
		FX.shake(0.5);
	}

	/** El total sale volando hacia el orbe de maná de quien lo gana (MANA_FLY); al llegar, destello en el orbe. */
	function totalLaunch(tok) {
		if (tok !== flourishToken || !counter || counter.phase !== "hit") return;
		counter.phase = "fly"; counter.fly = 0;
		var c = counterPos(L());
		counter.fx = c.x; counter.fy = c.y; counter.px = c.x; counter.py = c.y; counter.pe = 0;
		sound("MANA_FLY");
	}

	function totalArrive() {
		var target = geometry.mana ? geometry.mana(counter.owner) : {x: jaws.width / 2, y: 0};
		releaseGroup(counter.group);
		sound("MANA_GAIN");
		floats.push({text: "+" + counter.total, num: counter.total, level: counter.level, x: target.x, y: target.y, t: 0, dur: FLOAT_TIME + 300,
			color: "rgb(" + levelColor(counter.level) + ")", size: 0.42});
		rings.push({x: target.x, y: target.y, t: 0, dur: 520, color: "120,210,255", r0: 0.1, r1: 0.5, width: 0.04});
		rings.push({x: target.x, y: target.y, t: -90, dur: 520, color: "255,225,120", r0: 0.08, r1: 0.38, width: 0.025});
		sparkBurst(target.x, target.y, "120,210,255", Math.round(16 * amount()), 1.1);
		sparkBurst(target.x, target.y, "255,225,120", Math.round(10 * amount()), 0.9);
		counter = null;
	}

	/** Dónde se dibuja el contador acumulado (centro, debajo del texto del bono). */
	function counterPos(l) {
		var big = (counter && clock < counter.big) ? 1 : 0;
		// (24-nov-2026) nunca por debajo del borde: en pantallas bajas «+N MANÁ» se salía por abajo
		return {x: jaws.width / 2, y: Math.min(jaws.height / 2 + l * (1.62 + 0.4 * big), jaws.height - l * 0.42)};
	}

	/** Explosión de chispas, rayos, anillos, destello y temblor (el remate de una cadena larga). */
	function explosion(x, y, level) {
		var l = L(), mult = amount(), lc = levelColor(level);
		// (24-nov-2026, pedido del usuario) sin rayos de luz radiales detrás del texto: brasas que estallan y caen
		sparkBurst(x, y, lc, Math.round(40 * mult), 1.6, 1.5);
		sparkBurst(x, y, "255,220,120", Math.round(30 * mult), 1.2, 1.2);
		smokePuff(x, y, Math.max(Math.round(8 * mult), 3), 0.9);
		rings.push({x: x, y: y, t: 0, dur: 700, color: lc, r0: 0.2, r1: 2.2, width: 0.05});
		rings.push({x: x, y: y, t: -120, dur: 700, color: "255,255,255", r0: 0.1, r1: 1.7, width: 0.03});
		rings.push({x: x, y: y, t: -240, dur: 700, color: "255,220,120", r0: 0.1, r1: 1.2, width: 0.02});
		if (!reduced()) {
			// relámpagos que caen desde arriba sobre el texto (antes salían en estrella desde el centro)
			var nb = Math.max(Math.round(4 * mult), 2);
			for (var i = 0; i < nb; i++) {
				var bx = x + (i - (nb - 1) / 2) * l * rand(0.7, 1.1);
				addBolt(bx + rand(-0.4, 0.4) * l, 0, x + rand(-0.6, 0.6) * l, y - l * 0.2, i % 2 ? "255,255,255" : lc, 420, 1.4);
			}
		}
		screenFlash(0.5, 460, "255,245,210");
		FX.shake(1.6);
	}

	/** Remate de una cadena que no termina en ¡COMBO!: texto COMBO grande, explosión y el total de la cadena. */
	function launchFinale(fin) {
		var lv = fin.level;
		banners.push({key: "COMBO", text: Game.BONUS_TEXT ? Game.BONUS_TEXT.COMBO : "¡COMBO!", num: -1, t: 0, dur: 1000, color: levelColor(lv),
			tier: 3, level: lv, finale: true});
		if (counter) { counter.visible = true; counter.bump = 0; counter.big = clock + 1000; counter.until = Math.max(counter.until, clock + 1000 + HOLD_COUNTER); }
		explosion(jaws.width / 2, jaws.height / 2 + L() * 0.4, lv);
		if (Game.Sound && Game.Sound.finale) Game.Sound.finale(lv);   // remate (NEW_CHAIN_SOUNDS: CHAIN_FINALE; si no, COMBO + SUPER + PLUS como antes)
		else bonusSound("COMBO", 1, lv);
	}

	/** Un bono entra en pantalla: texto, sonido, partículas desde su origen hacia el orbe de maná de quien lo recibe; con el nivel de cadena, más y más grandes. */
	function launchBonus(b, info) {
		var cfg = info.cfg, tier = info.tier, l = L(), lv = info.level, n1 = lv - 1, mult = amount();
		var sizeMul = 1 + fxs("SIZE_PER_LEVEL") * n1, speedMul = 1 + fxs("SPEED_PER_LEVEL") * n1, lc = levelColor(lv);
		// en una suma (varios bonos) las partículas van al contador del centro, no al orbe, y el texto sale sin "+N"
		var target = info.multi ? counterPos(l) : geometry.mana ? geometry.mana(b.jugador) : {x: jaws.width / 2, y: 0};
		var sources = bonusSources(b);
		var dur = bonusSlot(tier, lv) + 120 + (info.finale ? 380 : 0) + (RARE_HOLD[info.rarity] || 0);
		banners.push({key: Game.bonusKey ? Game.bonusKey(b) : b.tipo, text: info.text, num: info.multi ? -1 : b.cantidad, t: 0, dur: dur, color: info.color,
			tier: tier, level: lv, finale: info.finale, rarity: info.rarity || 0});
		if (info.rarity)
			rareLanding(b, info);
		if (!info.multi)
			touchCounter(b, info, dur);
		if (info.finale && Game.Sound && Game.Sound.finale) Game.Sound.finale(lv);
		else bonusSound((Game.Sound && Game.Sound.bonusSoundKey ? Game.Sound.bonusSoundKey(b) : (Game.BONUS_SOUND && Game.BONUS_SOUND[b.tipo])), tier === 3 ? 1 : tier === 1 ? 0.8 : 0.95, lv);   // RACHA tiene un sonido por nivel (bonusSoundKey)
		var shk = cfg.shake + (lv > 1 ? fxs("SHAKE_PER_LEVEL") * n1 : 0);
		if (shk > 0)
			FX.shake(Math.min(shk, 1.4));
		var i, s;
		// escalada: chispas radiales con estela, rayos hacia el orbe y destello de pantalla
		if (lv >= fxs("SPARKS_FROM")) {
			var per = Math.max(Math.round((4 + 3 * n1) * mult / sources.length), 1);
			for (s = 0; s < sources.length; s++)
				streakBurst(sources[s].x, sources[s].y, lc, per, speedMul, sizeMul);
			streakBurst(target.x, target.y, lc, Math.max(Math.round((3 + 2 * n1) * mult), 1), speedMul * 0.8, sizeMul);
		}
		if (lv >= fxs("LIGHTNING_FROM") && !reduced()) {
			var nb = Math.max(Math.round(Math.min(lv - 1, 6) * mult), 1);
			for (i = 0; i < nb; i++) {
				var bs = (b.origen === "orbe") ? {x: target.x + Math.cos(i * 2.4) * l * 1.3, y: target.y + Math.sin(i * 2.4) * l * 1.3} : sources[i % sources.length];
				addBolt(bs.x, bs.y, target.x, target.y, i % 2 ? "255,255,255" : lc, 280 + 30 * n1, 1 + 0.1 * n1);
			}
			if (lv >= 5)   // entre las propias cartas de la línea
				for (s = 0; s + 1 < sources.length; s++)
					addBolt(sources[s].x, sources[s].y, sources[s + 1].x, sources[s + 1].y, lc, 260, 0.8);
		}
		if (lv >= fxs("FLASH_FROM"))
			screenFlash(0.10 + 0.035 * n1, 240, lc);
		if (info.finale) {
			explosion(jaws.width / 2, jaws.height / 2 + l * 0.4, lv);
			if (counter) counter.big = clock + dur;
		}
		if (b.origen === "orbe") {
			// TEMPLANZA: el propio orbe late y recoge luz de su alrededor
			rings.push({x: target.x, y: target.y, t: 0, dur: 650, color: info.color, r0: 0.55, r1: 0.1});
			rings.push({x: target.x, y: target.y, t: -140, dur: 650, color: info.color, r0: 0.7, r1: 0.12, width: 0.02});
			for (i = 0; i < info.n; i++) {
				var a = (i / info.n) * Math.PI * 2 + rand(-0.2, 0.2), rad = rand(0.35, 0.6) * l;
				pushFx({kind: "orb", x: target.x + Math.cos(a) * rad, y: target.y + Math.sin(a) * rad, vx: 0, vy: 0,
					tx: target.x, ty: target.y, life: 0, max: BONUS_FLY, delay: i * info.stagger * 0.5, size: rand(0.02, 0.035) * l * sizeMul, color: info.color});
			}
			return;
		}
		for (s = 0; s < sources.length; s++) {
			sparkBurst(sources[s].x, sources[s].y, info.color, Math.max(Math.round((Math.ceil(cfg.burst / sources.length) + 2) * (1 + fxs("PARTICLES_PER_LEVEL") * n1) * mult), 1),
				(0.7 + 0.3 * tier) * speedMul, sizeMul);
			rings.push({x: sources[s].x, y: sources[s].y, t: 0, dur: 420 + 80 * tier, color: info.color, r0: 0.15, r1: (0.35 + 0.2 * tier) * (1 + 0.1 * n1)});
		}
		for (i = 0; i < info.n; i++) {
			var src = sources[i % sources.length];
			pushFx({kind: "orb", x: src.x + rand(-0.2, 0.2) * l, y: src.y + rand(-0.2, 0.2) * l,
				vx: rand(-1, 1) * l * 0.0025 * speedMul, vy: rand(-1, 0.2) * l * 0.0025 * speedMul, tx: target.x, ty: target.y, life: 0, max: BONUS_FLY,
				delay: i * info.stagger, size: rand(0.022, 0.04 + 0.006 * tier) * l * sizeMul, color: info.color});
		}
		// la carta que se destierra: EXHUMAR (del cementerio)
		if (b.carta && b.tipo === "EXHUMAR") {
			var from = sources[0], exile = geometry.exile ? geometry.exile() : null;
			var pileScale = (geometry.pile && geometry.pile(b.jugador).scale) || 0.4;
			var x = Math.min(Math.max(from.x, l * 0.55), jaws.width - l * 0.55);
			reveals.push({card: b.carta, x: x, y: from.y, x1: exile ? exile.x : from.x, y1: exile ? exile.y : from.y - l,
				s0: pileScale, flip: false, t: 0, dur: 800});
		}
	}

	// ---------------------------------------------------------------- bonos raros (24-nov-2026)

	/**
	 * Preludio de un bono RARO o LEGENDARIO (Game.bonusRarity), antes de su texto: la pantalla se oscurece salvo el centro, la luz de
	 * toda la pantalla se recoge hacia él y suena el anuncio; el legendario además ralentiza el tiempo.
	 */
	function rareIntro(b, info, intro) {
		var l = L(), cx = jaws.width / 2, cy = jaws.height / 2, leg = info.rarity >= 2;
		spotlights.push({t: 0, dur: intro + bonusSlot(info.tier, info.level) + (RARE_HOLD[info.rarity] || 0) + 260, intro: intro,
			rarity: info.rarity, color: info.color});
		var n = Math.max(Math.round((leg ? 48 : 28) * amount()), 6);
		for (var i = 0; i < n; i++) {
			var a = rand(0, Math.PI * 2), r = rand(1.6, 3.4) * l;
			pushFx({kind: "orb", x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.75, vx: 0, vy: 0, tx: cx, ty: cy, life: 0, max: intro,
				delay: rand(0, intro * 0.3), size: rand(0.016, 0.032) * l, color: leg ? RAINBOW[i % RAINBOW.length] : (i % 3 ? info.color : "255,255,255")});
		}
		rings.push({x: cx, y: cy, t: 0, dur: intro, color: info.color, r0: 2.4, r1: 0.1, width: 0.012});
		if (leg) {
			rings.push({x: cx, y: cy, t: -intro * 0.35, dur: intro * 0.65, color: "255,255,255", r0: 1.8, r1: 0.1, width: 0.01});
			FX.slowMotion(0.6, intro);
		}
		rareSound(info.rarity, intro);
	}

	/**
	 * Sonido del preludio. Si ya existe el sonido propio (RARE_REVEAL / LEGENDARY_REVEAL en js/sonido/sound.js, propuesta de tools/sonido/sounds.py
	 * pendiente de aprobación), ese; si no, una mezcla de sonidos aprobados: raro = crujido (LIGHTNING) y el golpe de TALLY_TOTAL al
	 * revelarse; legendario = latido (HEARTBEAT) y el remate CHAIN_FINALE, cuyo impacto (a 0,34 s) cae con el texto.
	 */
	function rareSound(rarity, intro) {
		var S = Game.Sound;
		if (!S || typeof S.later !== "function") return;
		// con Sound.later (anuncio aparte: no cuenta como el sonido del bono ni sube con el nivel de cadena)
		var own = rarity >= 2 ? "LEGENDARY_REVEAL" : "RARE_REVEAL";
		if (S[own]) { S.later(own, 0, 1); return; }
		if (rarity >= 2) {
			S.later("HEARTBEAT", 0, 1);
			at(Math.max(intro - 340, 0), function() { S.later("CHAIN_FINALE", 0, 0.95); });   // con el reloj de FX (sigue la cámara lenta)
		} else {
			S.later("LIGHTNING", 0, 0.7);
			at(Math.max(intro - 80, 0), function() { S.later("TALLY_TOTAL", 0, 0.9); });
		}
	}

	/** El texto de un bono raro llega: golpe (hit-stop y zoom), destello, ondas grandes, chispas y lluvia de estrellas; el legendario, también rayos desde las esquinas. */
	function rareLanding(b, info) {
		var l = L(), cx = jaws.width / 2, cy = jaws.height / 2, leg = info.rarity >= 2, mult = amount(), i;
		FX.hitStop(leg ? 170 : 110);
		FX.punch(leg ? 0.05 : 0.03, leg ? 850 : 560);
		FX.shake(leg ? 0.9 : 0.45);
		screenFlash(leg ? 0.42 : 0.22, leg ? 650 : 400, leg ? "255,255,255" : info.color);
		for (i = 0; i < (leg ? 3 : 2); i++)
			rings.push({x: cx, y: cy, t: -i * 120, dur: 700 + 150 * i, color: leg ? RAINBOW[(i * 2) % RAINBOW.length] : (i ? "255,236,170" : info.color),
				r0: 0.2, r1: 2.8 + 0.6 * i, width: 0.025});
		sparkBurst(cx, cy, info.color, Math.max(Math.round((leg ? 26 : 16) * mult), 4), leg ? 1.8 : 1.4, 1.3);   // brasas, no rayos radiales
		smokePuff(cx, cy + L() * 0.3, Math.max(Math.round((leg ? 10 : 6) * mult), 3), leg ? 1.2 : 0.9);
		var stars = Math.max(Math.round((leg ? 60 : 32) * mult), 6);
		for (i = 0; i < stars; i++)
			pushFx({kind: "twinkle", x: cx + rand(-1.9, 1.9) * l, y: cy + rand(-0.7, 0.3) * l, vx: rand(-1, 1) * l * 0.0011,
				vy: rand(-2.4, -0.7) * l * 0.0011, grav: l * 0.0000032, drag: 0.988, life: 0, max: rand(1200, 2100), delay: rand(0, 160),
				size: rand(0.035, 0.07) * l, angle: rand(0, 6.28), color: leg ? RAINBOW[i % RAINBOW.length] : (i % 3 ? "255,226,140" : info.color)});
		if (leg && !reduced()) {   // relámpagos que caen desde arriba (antes desde las cuatro esquinas)
			for (i = 0; i < 3; i++)
				addBolt(cx + (i - 1) * l * 1.3 + rand(-0.3, 0.3) * l, 0, cx + rand(-0.5, 0.5) * l, cy - l * 0.2, i % 2 ? "255,255,255" : RAINBOW[(i * 3) % RAINBOW.length], 460, 1.5);
		}
	}

	/** Foco de los bonos raros: oscurece la pantalla salvo el centro y, una vez revelado el texto, rayos de luz que giran detrás. */
	function drawSpotlights() {
		if (!spotlights.length) return;
		var ctx = jaws.context, l = L(), cx = jaws.width / 2, cy = jaws.height / 2, R = Math.max(jaws.width, jaws.height);
		for (var i = 0; i < spotlights.length; i++) {
			var s = spotlights[i], leg = s.rarity >= 2;
			var inK = Math.min(s.t / Math.max(s.intro * 0.6, 1), 1), outK = Math.min(Math.max((s.dur - s.t) / 350, 0), 1), env = inK * outK;
			ctx.save();
			var g = ctx.createRadialGradient(cx, cy, l * 0.5, cx, cy, R * 0.75);
			g.addColorStop(0, "rgba(4,5,12,0)");
			g.addColorStop(0.3, "rgba(4,5,12," + (leg ? 0.5 : 0.4) * env + ")");
			g.addColorStop(1, "rgba(4,5,12," + (leg ? 0.8 : 0.68) * env + ")");
			ctx.fillStyle = g;
			ctx.fillRect(0, 0, jaws.width, jaws.height);
			// (24-nov-2026, pedido del usuario) sin abanico de rayos que gira (parecía un anuncio): un destello horizontal de cine detrás
			// del texto (línea fina de luz y un halo ancho y tenue) y el calor que sube desde abajo, en el color del bono
			var rk = Math.min(Math.max((s.t - s.intro * 0.85) / 220, 0), 1) * outK;
			if (rk > 0 && !reduced()) {
				ctx.globalCompositeOperation = "lighter";
				var col = leg ? "255,196,110" : s.color, hw = l * (leg ? 3.4 : 2.6) * (0.4 + 0.6 * rk);
				var halo = ctx.createLinearGradient(cx - hw, 0, cx + hw, 0);
				halo.addColorStop(0, "rgba(" + col + ",0)");
				halo.addColorStop(0.5, "rgba(" + col + "," + (leg ? 0.22 : 0.16) * rk + ")");
				halo.addColorStop(1, "rgba(" + col + ",0)");
				ctx.fillStyle = halo;
				ctx.fillRect(cx - hw, cy - l * 0.09, hw * 2, l * 0.18);
				var core = ctx.createLinearGradient(cx - hw * 1.2, 0, cx + hw * 1.2, 0);
				core.addColorStop(0, "rgba(255,240,220,0)");
				core.addColorStop(0.5, "rgba(255,240,220," + (leg ? 0.55 : 0.4) * rk + ")");
				core.addColorStop(1, "rgba(255,240,220,0)");
				ctx.fillStyle = core;
				ctx.fillRect(cx - hw * 1.2, cy - Math.max(l * 0.006, 1), hw * 2.4, Math.max(l * 0.012, 2));
				var heat = ctx.createRadialGradient(cx, cy + l * 0.7, 0, cx, cy + l * 0.7, l * 1.6);
				heat.addColorStop(0, "rgba(" + col + "," + 0.12 * rk + ")");
				heat.addColorStop(1, "rgba(" + col + ",0)");
				ctx.fillStyle = heat;
				ctx.fillRect(cx - l * 1.6, cy - l * 0.9, l * 3.2, l * 3.2);
			}
			ctx.restore();
		}
	}

	/** Las partículas de un bono llegan al orbe: el número sube (main.js deja de restarlo) con un pulso y "+N" (imagen de número). */
	function arriveBonus(b, info) {
		manaPending[b.jugador] = Math.max((manaPending[b.jugador] || 0) - b.cantidad, 0);
		var target = geometry.mana ? geometry.mana(b.jugador) : {x: jaws.width / 2, y: 0};
		floats.push({text: "+" + b.cantidad, num: b.cantidad, level: info.level, x: target.x, y: target.y, t: 0, dur: FLOAT_TIME,
			color: "rgb(" + info.color + ")", size: 0.26 + 0.04 * info.tier});
		rings.push({x: target.x, y: target.y, t: 0, dur: 450, color: info.color, r0: 0.1, r1: 0.3 + 0.08 * info.tier});
		if (info.tier >= 2)
			sparkBurst(target.x, target.y, info.color, Math.max(Math.round((6 + 4 * info.tier) * amount()), 1), 0.8);
	}

	function abilityPulse(e, state, cellOf, start) {
		var card = e.card, x, y, delay = 0;
		var onBoard = state.board.indexOf(card);
		if (onBoard >= 0) { x = Game.cellX(onBoard); y = Game.cellY(onBoard); delay = (e.code === 1 || e.code === 4 || e.code === 6 || e.code === 7) ? 600 : start; }
		else if (cellOf[card.uid] !== undefined) { x = Game.cellX(cellOf[card.uid]); y = Game.cellY(cellOf[card.uid]); delay = start; }
		else if (state.player.graveyard.indexOf(card) >= 0 || state.opponent.graveyard.indexOf(card) >= 0) {
			var g = geometry.pile ? geometry.pile(card.deckOwner) : null;
			if (!g) return;
			x = g.x; y = g.y;
		} else if (e.code === 2 && geometry.portal) { var pt = geometry.portal(); x = pt.x; y = pt.y; delay = 500; }
		else return;
		at(delay, function() {
			rings.push({x: x, y: y, t: 0, dur: 900, color: "255,230,140", r0: 0.25, r1: 0.85, width: 0.035});
			rings.push({x: x, y: y, t: -180, dur: 900, color: "255,250,220", r0: 0.15, r1: 0.7, width: 0.02});
			sparkBurst(x, y, "255,235,150", 16, 1);
		});
	}

	/** Temblor de pantalla (0 a 1). */
	FX.shake = function(power) {
		if (!shakeOn())
			return;
		shake = {t: SHAKE_TIME, power: Math.max(shake.power, Math.min(power * fuerza(), 1))};
	};

	/** Chispas que salen en todas direcciones. */
	function sparkBurst(x, y, color, n, speed, sizeMul) {
		for (var i = 0; i < n; i++) {
			var a = Math.random() * Math.PI * 2, v = rand(0.3, 1) * speed * L() * 0.004;
			if (!pushFx({kind: "spark", x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: rand(350, 750),
				size: rand(0.012, 0.028) * L() * (sizeMul || 1), color: color}))
				return;
		}
	}

	/** Chispas radiales con estela (a partir de cierto nivel de cadena): salen en todas direcciones, más rápidas que las chispas normales. */
	function streakBurst(x, y, color, n, speed, sizeMul) {
		var l = L();
		for (var i = 0; i < n; i++) {
			var a = (i / n) * Math.PI * 2 + rand(-0.15, 0.15), v = rand(0.55, 1) * speed * l * 0.006;
			if (!pushFx({kind: "streak", x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: rand(380, 760),
				size: rand(0.012, 0.022) * l * (sizeMul || 1), color: color, col: "rgb(" + color + ")", drag: 0.965, grav: 0}))
				return;
		}
	}

	/** Un rayo (línea quebrada tipo relámpago) de (x0,y0) a (x1,y1); guarda dos versiones del trazado que alternan para que parpadee. */
	function addBolt(x0, y0, x1, y1, color, dur, widthMul) {
		if (bolts.length >= Math.round(fxs("MAX_BOLTS") * Math.max(amount(), 0.3)))
			return;
		var l = L(), dx = x1 - x0, dy = y1 - y0, dist = Math.sqrt(dx * dx + dy * dy) || 1;
		var n = Math.min(Math.max(Math.round(dist / (l * 0.16)), 4), 14), px = -dy / dist, py = dx / dist;
		var bolt = {n: n, a: new Float32Array(2 * (n + 1)), b: new Float32Array(2 * (n + 1)), t: 0, dur: dur || 320,
			col: "rgb(" + sober(color) + ")", width: (widthMul || 1) * l * 0.028};
		for (var v = 0; v < 2; v++) {
			var arr = v ? bolt.b : bolt.a;
			for (var i = 0; i <= n; i++) {
				var k = i / n, off = (i === 0 || i === n) ? 0 : rand(-1, 1) * l * 0.14 * Math.min(1, dist / (l * 2));
				arr[2 * i] = x0 + dx * k + px * off;
				arr[2 * i + 1] = y0 + dy * k + py * off;
			}
		}
		bolts.push(bolt);
		// (24-nov-2026, pedido del usuario) cada rayo suena: relámpago / descarga eléctrica (LIGHTNING). Varios rayos a la vez = un solo
		// sonido (como mucho uno cada 400 ms: el trueno es largo), algo más fuerte cuantos más haya en pantalla
		if (clock - lastBoltSound > 400 && Game.Sound && typeof Game.Sound.later === "function") {
			lastBoltSound = clock;
			Game.Sound.later("LIGHTNING", 0, Math.min(0.6 + 0.05 * bolts.length, 1));
		}
	}
	var lastBoltSound = -1e9;

	/** Destello de pantalla (alpha máximo `alpha`, dura `dur` ms). */
	function screenFlash(alpha, dur, color) {
		if (reduced() || alpha <= 0)
			return;
		flash = {t: 0, dur: dur, alpha: Math.min(alpha * fuerza(), fxs("FLASH_MAX_ALPHA") * 1.4), col: "rgb(" + (color || "255,255,255") + ")"};
	}

	// ---------------------------------------------------------------- casillas elementales vivas

	/** Emite las partículas de ambiente de cada casilla con elemento. */
	function emitAmbient(elements, board, delta) {
		ambientTimer += delta;
		if (ambientTimer < 60) return;
		var steps = Math.floor(ambientTimer / 60);
		ambientTimer -= steps * 60;
		var count = 0;
		for (var p = 0; p < particles.length; p++) if (particles[p].ambient) count++;
		if (count > 260) return;
		for (var i = 0; i < elements.length; i++) {
			var el = elements[i];
			if (!el) continue;
			var occupied = board[i] !== undefined;
			// las casillas ocupadas apenas asoman por los bordes
			if (occupied && Math.random() < 0.75) continue;
			for (var s = 0; s < steps; s++) spawnAmbient(el, i, occupied);
		}
	}

	function spawnAmbient(el, pos, occupied) {
		var l = L(), cx = Game.cellX(pos), cy = Game.cellY(pos), h = l * 0.46;
		var col = ELEMENT_COLORS[el];
		var p = {ambient: true, el: el, cell: pos, life: 0, color: col.a, color2: col.b};
		switch (el) {
		case 1:  // Fuego: brasas que suben y parpadean
			if (Math.random() < 0.5) return;
			p.kind = "ember"; p.x = cx + rand(-h, h); p.y = cy + h * rand(0.3, 0.95);
			p.vx = rand(-0.002, 0.002) * l / 16; p.vy = -rand(0.005, 0.009) * l / 16; p.max = rand(900, 1600); p.size = rand(0.012, 0.03) * l;
			p.wobble = rand(0, 6); break;
		case 2:  // Agua: ondas concéntricas
			if (Math.random() < 0.82) return;
			p.kind = "ripple"; p.x = cx + rand(-h, h) * 0.6; p.y = cy + rand(-h, h) * 0.6; p.max = rand(1400, 2000); p.size = rand(0.12, 0.24) * l;
			break;
		case 3:  // Tierra: polvo y piedritas que flotan despacio
			if (Math.random() < 0.65) return;
			p.kind = "dust"; p.x = cx + rand(-h, h); p.y = cy + rand(-h, h); p.vx = rand(-0.002, 0.002) * l / 16; p.vy = rand(0.001, 0.004) * l / 16;
			p.max = rand(1200, 2200); p.size = rand(0.01, 0.024) * l; break;
		case 4:  // Rayo: chispas eléctricas que saltan
			if (Math.random() < 0.7) return;
			p.kind = "bolt"; p.x = cx + rand(-h, h) * 0.8; p.y = cy + rand(-h, h) * 0.8; p.max = rand(90, 200); p.size = rand(0.12, 0.26) * l;
			p.angle = rand(0, Math.PI * 2); p.seed = Math.random(); break;
		case 5:  // Hielo: escarcha que brilla
			if (Math.random() < 0.6) return;
			p.kind = "frost"; p.x = cx + rand(-h, h); p.y = cy + rand(-h, h); p.vy = rand(0.002, 0.006) * l / 16; p.vx = 0;
			p.max = rand(900, 1600); p.size = rand(0.018, 0.04) * l; p.angle = rand(0, Math.PI); break;
		case 6:  // Viento: ráfagas curvas
			if (Math.random() < 0.7) return;
			p.kind = "gust"; p.x = cx - h; p.y = cy + rand(-h, h) * 0.8; p.vy = 0;
			p.max = rand(900, 1300); p.size = rand(0.12, 0.22) * l; p.vx = (2 * h + p.size) / p.max; p.phase = rand(0, 6); break;
		case 7:  // Veneno: burbujas que suben y revientan
			if (Math.random() < 0.65) return;
			p.kind = "bubble"; p.x = cx + rand(-h, h) * 0.8; p.y = cy + h * rand(0.3, 0.9); p.vx = 0; p.vy = -rand(0.004, 0.008) * l / 16;
			p.max = rand(1000, 1800); p.size = rand(0.018, 0.045) * l; p.wobble = rand(0, 6); break;
		case 8:  // Bosque: hojas que caen balanceándose
			if (Math.random() < 0.75) return;
			p.kind = "leaf"; p.x = cx + rand(-h, h); p.y = cy - h * rand(0.5, 1); p.vx = 0; p.vy = rand(0.004, 0.0065) * l / 16;
			p.max = rand(1600, 2400); p.size = rand(0.022, 0.04) * l; p.wobble = rand(0, 6); p.angle = rand(0, 6); break;
		}
		particles.push(p);
	}

	/**
	 * Dibuja el resplandor y las partículas de ambiente de las casillas con elemento (debajo de las cartas). No supone nada de las esquinas:
	 * dibuja lo que haya en `elements`; con la regla NEXUS_NO_ELEMENT (13-nov-2026, por defecto) las casillas Nexo llegan siempre sin elemento.
	 */
	FX.drawAmbient = function(elements, board) {
		if (!elements) return;
		var ctx = jaws.context, l = L(), t = clock / 1000;
		ctx.save();
		for (var i = 0; i < elements.length; i++) {
			var el = elements[i];
			if (!el || board[i] !== undefined) continue;
			var cx = Game.cellX(i), cy = Game.cellY(i);
			var col = ELEMENT_COLORS[el];
			var pulse = 0.55 + 0.25 * Math.sin(t * 2 + i);
			var g = ctx.createRadialGradient(cx, cy, l * 0.05, cx, cy, l * 0.62);
			g.addColorStop(0, "rgba(" + col.a + "," + (0.28 * pulse) + ")");
			g.addColorStop(1, "rgba(" + col.a + ",0)");
			ctx.fillStyle = g;
			FX.cellPath(ctx, i);
			ctx.fill();
		}
		ctx.restore();
		drawParticles(true);
	};

	/**
	 * (Opcional, apagado por defecto: Game.settings.FX.NEXUS_TINT; las esquinas Nexo ya van aclaradas en img/board-mat.jpg, ver tools/arte/tapete_nexo.py.)
	 * Casillas Nexo: cambia el color de la propia baldosa del tablero (la imagen es una piedra gris oscuro): se pinta encima
	 * de la baldosa, debajo de los efectos elementales y de las cartas, un tinte violeta oscuro y translúcido, de modo que se
	 * siguen viendo los grabados de la piedra. Sin trama, marco, runa ni halo; solo un brillo muy lento y tenue (ciclo de ~9 s).
	 * Las casillas elementales NO se tiñen: su aspecto es el original (el efecto vivo lo dibuja drawAmbient, que va después). Desde el
	 * 13-nov-2026 las casillas Nexo no llevan elemento (NEXUS_NO_ELEMENT), así que la baldosa clara nunca se mezcla con un efecto elemental.
	 * Con una carta encima no se dibuja nada.
	 * @param {number[]} elements  elemento de cada casilla (no se usa; se conserva por compatibilidad)
	 * @param {Array} board
	 * @param {number[]} nexus  casillas Nexo (lista vacía si BONUS_NEXO está apagado)
	 */
	FX.drawBoardCells = function(elements, board, nexus) {
		if (!nexus || !nexus.length || !fxs("NEXUS_TINT")) return;   // por defecto apagado: las esquinas Nexo ya son más claras en img/board-mat.jpg
		var ctx = jaws.context, l = L(), t = clock / 1000;
		for (var i = 0; i < nexus.length; i++) {
			var pos = nexus[i];
			if (board[pos] !== undefined)
				continue;
			var breath = 0.5 + 0.5 * Math.sin(t * 0.7 + pos * 1.1), k = FX.NEXUS_TINT_ALPHA * (0.88 + 0.24 * breath);
			var y0 = Game.cellY(pos) - l * FX.TILE / 2, g = ctx.createLinearGradient(0, y0, 0, y0 + l * FX.TILE);
			g.addColorStop(0, "rgba(104,66,164," + k + ")");     // la piedra algo más clara arriba y más oscura abajo
			g.addColorStop(1, "rgba(72,44,120," + k + ")");
			ctx.save();
			FX.cellPath(ctx, pos);
			ctx.fillStyle = g;
			ctx.fill();
			ctx.restore();
		}
	};
	/** Opacidad base (0 a 1) del tinte violeta de las casillas Nexo: sobre la piedra gris oscuro da un tono ciruela apenas más vivo. */
	FX.NEXUS_TINT_ALPHA = 0.17;

	/**
	 * Opción D (SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE): atenúa de forma sutil las casillas donde el 2.º jugador NO puede colocar su primera carta
	 * (se llama solo durante ese turno): un velo oscuro translúcido sobre la baldosa, sin marcos ni textos. Va debajo de las cartas.
	 * @param {number[]} cells  casillas prohibidas (Engine.firstCardRestriction(state).forbidden)
	 */
	FX.drawRestricted = function(cells) {
		if (!cells || !cells.length) return;
		var ctx = jaws.context;
		ctx.save();
		ctx.fillStyle = "rgba(6, 6, 14, " + FX.RESTRICTED_ALPHA + ")";
		for (var i = 0; i < cells.length; i++) {
			FX.cellPath(ctx, cells[i]);
			ctx.fill();
		}
		for (var j = 0; j < cells.length; j++)
			FX.drawCellShield(ctx, Game.cellX(cells[j]), Game.cellY(cells[j]), L() * FX.LOCK_SIZE);
		ctx.restore();
	};
	/** Tamaño del escudo de las casillas bloqueadas (en largos de carta) y su opacidad: sutil, no tapa la baldosa. */
	FX.LOCK_SIZE = 0.24;
	FX.LOCK_ALPHA = 0.5;

	/**
	 * Escudo de casilla bloqueada centrado en (cx, cy), de alto `h`: la misma forma y el azul del escudo de la carta protegida
	 * (Card.drawProtected), translúcido y con un brillo que respira despacio.
	 * @param {CanvasRenderingContext2D} ctx
	 */
	FX.drawCellShield = function(ctx, cx, cy, h) {
		var w = h * 0.87, top = cy - h / 2, pulse = 0.5 + 0.5 * Math.sin(Date.now() / 450);
		ctx.save();
		ctx.globalAlpha = FX.LOCK_ALPHA;
		ctx.beginPath();
		ctx.moveTo(cx - w / 2, top);
		ctx.lineTo(cx + w / 2, top);
		ctx.lineTo(cx + w / 2, top + h * 0.5);
		ctx.quadraticCurveTo(cx + w / 2, top + h * 0.85, cx, top + h);
		ctx.quadraticCurveTo(cx - w / 2, top + h * 0.85, cx - w / 2, top + h * 0.5);
		ctx.closePath();
		ctx.fillStyle = "rgba(40, 90, 150, 0.8)";
		ctx.shadowColor = "rgba(120, 200, 255, 0.9)";
		ctx.shadowBlur = h * 0.25;
		ctx.fill();
		ctx.shadowBlur = 0;
		ctx.lineWidth = Math.max(h * 0.07, 1);
		ctx.strokeStyle = "rgba(190, 230, 255, " + (0.75 + 0.2 * pulse) + ")";
		ctx.stroke();
		ctx.restore();
	};

	/** Opacidad (0 a 1) del velo de las casillas prohibidas por la opción D. */
	FX.RESTRICTED_ALPHA = 0.42;

	/**
	 * Obsoleta: las casillas Nexo ya no llevan marco, cuñas ni runa encima; se distinguen por el tinte de la propia baldosa
	 * (FX.drawBoardCells). Queda vacía para no romper a quien aún la llame (p. ej. tools/arte/demo_efectos.html).
	 */
	FX.drawNexus = function() {};

	// ---------------------------------------------------------------- bucle

	FX.update = function(delta, elements, board) {
		clock += delta;
		// tareas programadas
		if (timeline.length) {
			var due = [];
			for (var i = timeline.length - 1; i >= 0; i--)
				if (timeline[i].at <= clock) { due.push(timeline[i]); timeline.splice(i, 1); }
			due.sort(function(a, b) { return a.at - b.at; });
			for (var d = 0; d < due.length; d++) due[d].fn();
		}
		var ritmo = Game.Tension ? Game.Tension.ritmoElementos() : 1, dAmb = delta * ritmo;   // las casillas elementales se aceleran con la tensión
		if (elements) emitAmbient(elements, board, dAmb);

		for (var p = particles.length - 1; p >= 0; p--) {
			var q = particles[p];
			var dq = q.ambient ? dAmb : delta;
			if (q.delay > 0) { q.delay -= dq; continue; }
			q.life += dq;
			if (q.life >= q.max || (q.ambient && q.cell !== undefined && elements && elements[q.cell] !== q.el)) {
				if (!q.ambient) fxCount--;
				particles.splice(p, 1);
				continue;
			}
			if (q.kind === "orb") {
				// orbes de maná: primero se dispersan, luego vuelan al contador
				var k = Math.min(q.life / q.max, 1), pull = k * k;
				q.x += q.vx * delta * (1 - pull) + (q.tx - q.x) * pull * 0.18;
				q.y += q.vy * delta * (1 - pull) + (q.ty - q.y) * pull * 0.18;
			} else if (q.kind === "spark" || q.kind === "streak" || q.kind === "twinkle") {
				var drag = q.drag || 0.94, grav = (q.grav !== undefined) ? q.grav : L() * 0.00002;
				q.x += q.vx * delta; q.y += q.vy * delta; q.vx *= drag; q.vy = q.vy * drag + grav * delta;
			} else if (q.vx !== undefined) {
				q.x += q.vx * dq; q.y += q.vy * dq;
			}
		}
		for (var f = flyers.length - 1; f >= 0; f--) {
			flyers[f].t += delta;
			if (flyers[f].t >= flyers[f].dur) {
				var landed = flyers[f];
				flyers.splice(f, 1);
				if (landed.landSound !== undefined) { if (landed.landSound) sound(landed.landSound); }   // a card that goes to a hand
				// the cards land on the graveyard: one sound for the whole line
				else if (clock - lastGraveSound > 500) { lastGraveSound = clock; sound("GRAVEYARD"); }
			}
		}
		for (var g = glows.length - 1; g >= 0; g--) { glows[g].t += delta; if (glows[g].t >= glows[g].dur) glows.splice(g, 1); }
		for (var r = rings.length - 1; r >= 0; r--) { rings[r].t += delta; if (rings[r].t >= rings[r].dur) rings.splice(r, 1); }
		for (var fl = floats.length - 1; fl >= 0; fl--) { floats[fl].t += delta; if (floats[fl].t >= floats[fl].dur) floats.splice(fl, 1); }
		for (var h = ghosts.length - 1; h >= 0; h--) if (ghosts[h].until <= clock) ghosts.splice(h, 1);
		for (var sp = spotlights.length - 1; sp >= 0; sp--) { spotlights[sp].t += delta; if (spotlights[sp].t >= spotlights[sp].dur) spotlights.splice(sp, 1); }
		for (var bn = banners.length - 1; bn >= 0; bn--) { banners[bn].t += delta; if (banners[bn].t >= banners[bn].dur) banners.splice(bn, 1); }
		for (var bo = bolts.length - 1; bo >= 0; bo--) { bolts[bo].t += delta; if (bolts[bo].t >= bolts[bo].dur) bolts.splice(bo, 1); }
		if (flash.t < flash.dur) flash.t += delta;
		if (counter) {
			counter.bump += delta;
			if (counter.phase === "sum") {   // la suma: pasos cada vez más seguidos
				counter.sumT += delta;
				while (counter && counter.phase === "sum" && counter.step < counter.gaps.length && counter.sumT >= counter.nextAt) {
					counter.nextAt += counter.gaps[counter.step];
					sumStep();
				}
			} else if (!counter.phase && counter.shown < counter.total) {   // la cuenta sube de uno en uno
				counter.acc += delta;
				while (counter.acc >= 45 && counter.shown < counter.total) { counter.shown++; counter.acc -= 45; if (Game.Sound && Game.Sound.counterTick) Game.Sound.counterTick(); }
			} else counter.acc = 0;
			if (counter.phase === "fly") {
				counter.fly += delta;
				var tgt = geometry.mana ? geometry.mana(counter.owner) : {x: jaws.width / 2, y: 0};
				var fp = Math.min(counter.fly / TOTAL_FLY_TIME, 1), fe = Math.pow(fp, 1.7);
				var fmx = (counter.fx + tgt.x) / 2, fmy = Math.min(counter.fy, tgt.y) - L() * 0.9;   // arco
				counter.px = (1 - fe) * (1 - fe) * counter.fx + 2 * (1 - fe) * fe * fmx + fe * fe * tgt.x;
				counter.py = (1 - fe) * (1 - fe) * counter.fy + 2 * (1 - fe) * fe * fmy + fe * fe * tgt.y;
				counter.pe = fe;
				if (delta > 0)   // rastro de chispas azules y doradas
					for (var tr0 = 0; tr0 < 2; tr0++)
						pushFx({kind: "spark", x: counter.px + rand(-0.04, 0.04) * L(), y: counter.py + rand(-0.04, 0.04) * L(),
							vx: rand(-1, 1) * L() * 0.0008, vy: rand(-1, 1) * L() * 0.0008, life: 0, max: rand(250, 480),
							size: rand(0.02, 0.04) * L(), color: Math.random() < 0.5 ? "120,210,255" : "255,214,110"});
				if (fp >= 1) totalArrive();
			}
			if (counter && clock > counter.until) counter = null;
		}
		for (var im = impacts.length - 1; im >= 0; im--) { impacts[im].t += delta; if (impacts[im].t >= impacts[im].dur) impacts.splice(im, 1); }
		for (var fa = flashes.length - 1; fa >= 0; fa--) { flashes[fa].t += delta; if (flashes[fa].t >= flashes[fa].dur) flashes.splice(fa, 1); }
		for (var vg = vignettes.length - 1; vg >= 0; vg--) { vignettes[vg].t += delta; if (vignettes[vg].t >= vignettes[vg].dur) vignettes.splice(vg, 1); }
		for (var tm = tremors.length - 1; tm >= 0; tm--) { tremors[tm].t += delta; if (tremors[tm].t >= tremors[tm].dur) tremors.splice(tm, 1); }
		for (var rv = reveals.length - 1; rv >= 0; rv--) { reveals[rv].t += delta; if (reveals[rv].t >= reveals[rv].dur) reveals.splice(rv, 1); }

		// cámara: temblor y zoom breve; se mueve el canvas (no cambia ninguna coordenada del juego)
		if (delta <= 0) return;   // hit-stop: la imagen se queda como está
		var canvas = jaws.canvas, tx = 0, ty = 0, zoom = 1, any = false;
		if (shake.t > 0) {
			shake.t -= delta;
			if (shake.t > 0) {
				var amp = L() * 0.035 * shake.power * Math.max(shake.t / SHAKE_TIME, 0);
				tx = rand(-1, 1) * amp; ty = rand(-1, 1) * amp; any = true;
			} else
				shake.power = 0;
		}
		if (punch.t > 0) {
			punch.t -= delta;
			if (punch.t > 0) {
				var pk = 1 - punch.t / punch.dur;   // 0 -> 1: sube rápido y baja despacio
				zoom = 1 + punch.amp * (pk < 0.25 ? pk / 0.25 : 1 - (pk - 0.25) / 0.75);
				any = true;
			}
		}
		if (canvas && canvas.style) {
			if (any) {
				canvas.style.transform = "translate(" + tx.toFixed(1) + "px," + ty.toFixed(1) + "px)" + (zoom !== 1 ? " scale(" + zoom.toFixed(4) + ")" : "");
				cameraOn = true;
			} else if (cameraOn) {
				canvas.style.transform = "";
				cameraOn = false;
			}
		}
	};

	/** Si hay efectos en pantalla (main.js redibuja todo mientras tanto). */
	FX.active = function() {
		return particles.length > 0 || flyers.length > 0 || glows.length > 0 || rings.length > 0 || floats.length > 0 ||
			ghosts.length > 0 || timeline.length > 0 || shake.t > 0 || banners.length > 0 || spotlights.length > 0 || reveals.length > 0 ||
			bolts.length > 0 || flash.t < flash.dur || counter !== null || impacts.length > 0 || flashes.length > 0 ||
			vignettes.length > 0 || tremors.length > 0 || punch.t > 0 || hit > 0 || slow.ms > 0 || cameraOn;
	};

	// ---------------------------------------------------------------- dibujo

	/** Dibuja las cartas "fantasma" (ya retiradas del tablero) en su casilla. */
	FX.drawGhosts = function() {
		for (var i = 0; i < ghosts.length; i++) {
			var g = ghosts[i];
			if (g.pos === undefined) continue;
			g.card.drawCentered(Game.cellX(g.pos), Game.cellY(g.pos));
		}
	};

	/** Dibuja todo lo que va por encima de las cartas. */
	FX.drawOver = function() {
		var ctx = jaws.context, l = L();
		// brillo que recorre la línea
		for (var i = 0; i < glows.length; i++) {
			var g = glows[i], k = g.t / g.dur;
			ctx.save();
			ctx.globalCompositeOperation = "lighter";
			for (var c = 0; c < g.cells.length; c++) {
				var cx = Game.cellX(g.cells[c]), cy = Game.cellY(g.cells[c]);
				// la luz pasa por cada carta de la línea, una tras otra
				var phase = g.flash ? k : (k * (g.cells.length + 1) - c);
				var a = g.flash ? Math.sin(Math.PI * k) * 0.55 : Math.max(0, 1 - Math.abs(phase - 0.6) * 1.4) * 0.75;
				var base = 0.18 * Math.sin(Math.PI * k);
				var alpha = Math.max(a, base);
				if (alpha <= 0.01) continue;
				var rg = ctx.createRadialGradient(cx, cy, l * 0.05, cx, cy, l * 0.75);
				rg.addColorStop(0, "rgba(" + g.color + "," + alpha + ")");
				rg.addColorStop(1, "rgba(" + g.color + ",0)");
				ctx.fillStyle = rg;
				ctx.fillRect(cx - l * 0.75, cy - l * 0.75, l * 1.5, l * 1.5);
				ctx.strokeStyle = "rgba(255,255,255," + (alpha * 0.9) + ")";
				ctx.lineWidth = Math.max(l * 0.02, 2);
				ctx.strokeRect(cx - l * 0.47, cy - l * 0.47, l * 0.94, l * 0.94);
			}
			// un trazo de luz une las casillas de la línea
			if (!g.flash && g.cells.length > 1) {
				var a0 = g.cells[0], a1 = g.cells[g.cells.length - 1];
				var x0 = Game.cellX(a0), y0 = Game.cellY(a0), x1 = Game.cellX(a1), y1 = Game.cellY(a1);
				var head = Math.min(k * 1.4, 1);
				ctx.strokeStyle = "rgba(255,255,255," + (0.85 * (1 - k)) + ")";
				ctx.lineWidth = l * 0.06;
				ctx.lineCap = "round";
				ctx.shadowColor = "rgba(" + g.color + ",1)";
				ctx.shadowBlur = l * 0.2;
				ctx.beginPath();
				ctx.moveTo(x0, y0);
				ctx.lineTo(x0 + (x1 - x0) * head, y0 + (y1 - y0) * head);
				ctx.stroke();
			}
			ctx.restore();
		}

		// cartas volando al cementerio (arco, giro y se encogen hasta el tamaño de la pila)
		for (var f = 0; f < flyers.length; f++) {
			var fl = flyers[f], p = Math.min(fl.t / fl.dur, 1);
			var e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;   // ease in-out
			var mx = (fl.x0 + fl.x1) / 2, my = Math.min(fl.y0, fl.y1) - l * 0.9;
			var x = (1 - e) * (1 - e) * fl.x0 + 2 * (1 - e) * e * mx + e * e * fl.x1;
			var y = (1 - e) * (1 - e) * fl.y0 + 2 * (1 - e) * e * my + e * e * fl.y1;
			var s0 = (fl.scale0 === undefined) ? 1 : fl.scale0;
			var scale = s0 + (fl.scale1 - s0) * e + 0.12 * Math.sin(Math.PI * e);
			ctx.save();
			ctx.translate(x, y);
			ctx.rotate(fl.spin * Math.sin(Math.PI * e));
			ctx.scale(scale, scale);
			ctx.shadowColor = "rgba(0,0,0,0.55)";
			ctx.shadowBlur = l * 0.15;
			ctx.shadowOffsetY = l * 0.06 * Math.sin(Math.PI * e);
			fl.card.draw(-l / 2, -l / 2, 1);
			ctx.restore();
		}

		drawSpotlights();   // BONOS RAROS: oscurece todo menos el centro (las partículas y el texto van encima)
		drawParticles(false);

		// pulsos de luz
		for (var r = 0; r < rings.length; r++) {
			var ri = rings[r];
			if (ri.t < 0) continue;
			var kr = ri.t / ri.dur, rad = l * (ri.r0 + (ri.r1 - ri.r0) * (1 - Math.pow(1 - kr, 3)));
			ctx.save();
			ctx.globalCompositeOperation = "lighter";
			var rw = l * (ri.width || 0.03) * (1 - kr * 0.6);
			// el halo es un trazo ancho y tenue (las sombras de canvas son muy lentas sin tarjeta gráfica)
			var rc = sober(ri.color);
			ctx.strokeStyle = "rgba(" + rc + "," + (0.25 * (1 - kr)) + ")";
			ctx.lineWidth = rw * 4;
			ctx.beginPath();
			ctx.arc(ri.x, ri.y, rad, 0, Math.PI * 2);
			ctx.stroke();
			ctx.strokeStyle = "rgba(" + rc + "," + (0.9 * (1 - kr)) + ")";
			ctx.lineWidth = rw;
			ctx.beginPath();
			ctx.arc(ri.x, ri.y, rad, 0, Math.PI * 2);
			ctx.stroke();
			ctx.restore();
		}

		// destello blanco de las cartas capturadas al terminar de girar
		for (var fh = 0; fh < flashes.length; fh++) {
			var fk = flashes[fh].t / flashes[fh].dur;
			ctx.save();
			FX.cellPath(ctx, flashes[fh].pos, -0.03);
			ctx.fillStyle = "rgba(255,255,255," + (0.8 * Math.pow(1 - fk, 1.5)) + ")";
			ctx.fill();
			ctx.restore();
		}

		// números flotantes
		for (var n = 0; n < floats.length; n++) {
			var ft = floats[n], kf = ft.t / ft.dur;
			var pop = kf < 0.15 ? 0.6 + kf / 0.15 * 0.6 : 1.2 - Math.min((kf - 0.15) * 2, 0.2);
			if (ft.big) {   // número de daño: entra grande, rebota y se asienta
				var tmb = ft.t;
				pop = tmb < 110 ? 1.9 - 0.95 * (tmb / 110) : tmb < 220 ? 0.95 + 0.17 * ((tmb - 110) / 110) : tmb < 320 ? 1.12 - 0.12 * ((tmb - 220) / 100) : 1;
			}
			var alpha = kf < 0.7 ? 1 : 1 - (kf - 0.7) / 0.3;
			var size = l * ft.size * pop;
			ctx.save();
			ctx.globalAlpha = Math.max(alpha, 0);
			var yy = ft.y - l * 0.22 * kf - l * 0.03;
			if (ft.num !== undefined && drawNumber(ctx, ft.num, ft.x, yy, size * 0.75, ft.level)) {   // "+N" con las imágenes de números
				ctx.restore();
				continue;
			}
			ctx.font = "bold " + size + "px 'Open Sans Light', sans-serif";
			ctx.textAlign = "center";
			ctx.textBaseline = "middle";
			ctx.lineJoin = "round";
			ctx.lineWidth = size * 0.18;
			ctx.strokeStyle = "#140608";
			var half = size * 0.62 * (ft.text.length > 3 ? 2 : 1.4) / 1.4;   // el número no se sale de la pantalla
			var xx = Math.max(half, Math.min(ft.x, jaws.width - half)) + ((ft.big && ft.t < 300) ? rand(-1, 1) * l * 0.012 * (1 - ft.t / 300) : 0);   // el daño tiembla al entrar
			ctx.strokeText(ft.text, xx, yy);
			ctx.fillStyle = ft.color;
			ctx.shadowColor = ft.color;
			ctx.shadowBlur = size * 0.4;
			ctx.fillText(ft.text, xx, yy);
			ctx.restore();
		}

		drawVignettes();

		drawBolts(ctx, l);
		drawFlash(ctx);
		drawReveals();
		drawCounter(ctx, l);
		drawBanners();
	};

	// ---------------------------------------------------------------- textos e imágenes de números

	/** Hoja de textos de los bonos si ya cargó (img/bonus-text.png), o null (entonces se dibuja con la tipografía del juego). */
	function textSheet() { var s = Game.Image && Game.Image.BONUS_TEXT_SHEET; return (s && s.width > 0) ? s : null; }
	function numSheet() { var s = Game.Image && Game.Image.BONUS_NUM_SHEET; return (s && s.width > 0) ? s : null; }
	/** Cuadro de img/bonus-text.png de una clave de texto (Game.BONUS_ATLAS.textOrder). */
	function textFrame(key) {
		if (!textIndex) {
			textIndex = {};
			var o = (Game.BONUS_ATLAS && Game.BONUS_ATLAS.textOrder) || [];
			for (var i = 0; i < o.length; i++) textIndex[o[i]] = i;
		}
		return textIndex[key];
	}
	var BLOCK_PX = 191;      // alto del bloque de color en los cuadros de las hojas (px)
	var MANA_VISIBLE = 470;  // ancho (px del cuadro) que ocupa de verdad la palabra MANÁ (con su contorno)
	/** Ancho visible (px del cuadro de 1280x256) de cada texto de img/bonus-text.png, medido de la imagen (regenerar si se cambian textos o fuente). */
	var TEXT_VISIBLE_W = {NEXO: 580, TEMPLANZA: 692, FURIA: 634, EXHUMAR: 956, OFRENDA: 902, SUPER: 682, PLUS: 551, DOMINIO: 864,
		PRISMA: 740, AFINIDAD: 932, ELEMENTAL: 1092, ULTRA: 643, HUMILLACION: 1207, COMBO: 740, MANA: 483};
	var TEXT_MAX_W = 3.9;    // ancho máximo en pantalla de un texto de bono (largos de carta; el tablero mide 4)
	var TEXT_TIER_SIZE = {1: 0.85, 2: 1, 3: 1.1};   // tamaño según la intensidad del bono (1 = el de ¡Línea!)

	/** Dibuja el texto-imagen de una clave centrado en (cx, cy); blockH = alto en pantalla del bloque de color. Devuelve el ancho (0 = sin imagen). */
	function drawTextImage(ctx, key, cx, cy, blockH) {
		var sheet = textSheet(), idx = textFrame(key), A = Game.BONUS_ATLAS;
		if (!sheet || idx === undefined || !A) return 0;
		var fw = A.textFrame[0], fh = A.textFrame[1], dh = blockH * fh / BLOCK_PX, dw = dh * fw / fh;
		ctx.drawImage(sheet, 0, idx * fh, fw, fh, cx - dw / 2, cy - dh / 2, dw, dh);
		return dw;
	}

	/** Ancho en pantalla de "+n" con las imágenes de números. */
	function numberWidth(n, blockH) {
		var A = Game.BONUS_ATLAS, digits = (n >= 100 ? 3 : n >= 10 ? 2 : 1);
		return (A.numAdvance.plus + digits * A.numAdvance.digit) * blockH / BLOCK_PX;
	}

	/** Dibuja "+n" con las imágenes de números (el "+" y las cifras de la fila del nivel de cadena) centrado en (cx, cy). Devuelve el ancho (0 = sin imagen). */
	function drawNumber(ctx, n, cx, cy, blockH, level) {
		if (forgeOn()) {   // estilo forja: número metálico del color del nivel (sin las cifras de colores de la imagen)
			var hf = blockH * 0.95, num = "+" + Math.max(Math.round(n), 0);
			drawForgeText(ctx, num, cx, cy, hf, levelColor(level || 1));
			return forgeWidth(ctx, num, hf);
		}
		var sheet = numSheet(), A = Game.BONUS_ATLAS;
		if (!sheet || !A) return 0;
		n = Math.max(Math.round(n), 0);
		var s = blockH / BLOCK_PX, cw = A.numCell[0], ch = A.numCell[1], row = Math.min(clampLevel(level || 1), A.levelColors.length) - 1;
		var str = "+" + n, total = numberWidth(n, blockH), x = cx - total / 2;
		for (var i = 0; i < str.length; i++) {
			var c = str.charAt(i), adv = (i === 0) ? A.numAdvance.plus : A.numAdvance.digit, gi = A.numGlyphs.indexOf(c);
			if (gi >= 0)
				ctx.drawImage(sheet, gi * cw, row * ch, cw, ch, x + (adv - cw) / 2 * s, cy - ch * s / 2, cw * s, ch * s);
			x += adv * s;
		}
		return total;
	}

	// ---------------------------------------------------------------- estilo «forja» (24-nov-2026, tono adulto)
	// Pedido del usuario: «menos Candy Crush, más hack and slash». Los textos de los bonos se dibujan en el canvas: serif clásico en
	// mayúsculas, relleno metálico (acero u oro con línea de horizonte) y contorno negro, sobre una banda de humo con filos de brasa;
	// entran de golpe (sin rebote ni latido) y un tajo de luz los cruza. Game.settings.FX.TEXT_STYLE = "imagen" vuelve a las imágenes.
	var FORGE_FONT = "'Palatino Linotype', 'Book Antiqua', Palatino, Constantia, Georgia, serif";
	function forgeOn() { return fxs("TEXT_STYLE") !== "imagen"; }
	/** Mezcla dos colores "R,G,B" (k = 0: el primero; 1: el segundo). */
	function mixColor(c, to, k) {
		var a = String(c).split(","), b = String(to).split(",");
		return Math.round(+a[0] + (b[0] - a[0]) * k) + "," + Math.round(+a[1] + (b[1] - a[1]) * k) + "," + Math.round(+a[2] + (b[2] - a[2]) * k);
	}
	/** El texto de un bono en mayúsculas y sin signos de exclamación («¡DOMINIO!» → «DOMINIO»). */
	function forgeWord(text) { return String(text || "").replace(/[¡!]/g, "").toUpperCase(); }
	function forgeFont(ctx, h) {
		ctx.font = "700 " + Math.max(h, 1) + "px " + FORGE_FONT;
		if ("letterSpacing" in ctx) ctx.letterSpacing = Math.round(h * 0.07) + "px";
	}
	function forgeWidth(ctx, text, h) {
		ctx.save(); forgeFont(ctx, h); var w = ctx.measureText(text).width; ctx.restore();
		return w;
	}
	/** Texto metálico centrado en (cx, cy) con letras de alto h y matiz `tint` ("R,G,B"). Devuelve el ancho. */
	function drawForgeText(ctx, text, cx, cy, h, tint) {
		ctx.save();
		forgeFont(ctx, h);
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.lineJoin = "miter";
		ctx.miterLimit = 3;
		var w = ctx.measureText(text).width;
		ctx.fillStyle = "rgba(0,0,0,0.7)";   // sombra dura (profundidad)
		ctx.fillText(text, cx + h * 0.035, cy + h * 0.06);
		ctx.lineWidth = h * 0.13;
		ctx.strokeStyle = "rgba(6,5,6,0.95)";
		ctx.strokeText(text, cx, cy);
		var g = ctx.createLinearGradient(0, cy - h * 0.42, 0, cy + h * 0.42);
		g.addColorStop(0, "rgb(" + mixColor(tint, "255,250,240", 0.85) + ")");
		g.addColorStop(0.46, "rgb(" + mixColor(tint, "255,250,240", 0.3) + ")");
		g.addColorStop(0.5, "rgb(" + mixColor(tint, "20,14,12", 0.62) + ")");
		g.addColorStop(0.62, "rgb(" + tint + ")");
		g.addColorStop(1, "rgb(" + mixColor(tint, "20,14,12", 0.45) + ")");
		ctx.fillStyle = g;
		ctx.fillText(text, cx, cy);
		ctx.lineWidth = Math.max(h * 0.02, 1);
		ctx.strokeStyle = "rgba(255,236,200,0.3)";   // filo claro
		ctx.strokeText(text, cx, cy);
		ctx.restore();
		return w;
	}
	/** Banda de humo detrás del texto (negro que se desvanece a los lados) con un filo de brasa arriba y abajo. */
	function drawSmokeBand(ctx, cx, cy, w, h, alpha, tint) {
		var hw = w * 0.5 + h * 1.6, top = cy - h * 0.8, bh = h * 1.6, edge = Math.max(h * 0.025, 1);
		ctx.save();
		var g = ctx.createLinearGradient(cx - hw, 0, cx + hw, 0);
		g.addColorStop(0, "rgba(0,0,0,0)");
		g.addColorStop(0.22, "rgba(0,0,0," + 0.62 * alpha + ")");
		g.addColorStop(0.78, "rgba(0,0,0," + 0.62 * alpha + ")");
		g.addColorStop(1, "rgba(0,0,0,0)");
		ctx.fillStyle = g;
		ctx.fillRect(cx - hw, top, hw * 2, bh);
		var e = ctx.createLinearGradient(cx - hw, 0, cx + hw, 0);
		e.addColorStop(0, "rgba(" + tint + ",0)");
		e.addColorStop(0.5, "rgba(" + tint + "," + 0.6 * alpha + ")");
		e.addColorStop(1, "rgba(" + tint + ",0)");
		ctx.fillStyle = e;
		ctx.fillRect(cx - hw, top, hw * 2, edge);
		ctx.fillRect(cx - hw, top + bh - edge, hw * 2, edge);
		ctx.restore();
	}
	/** Tajo de luz que cruza el texto (k: 0 → 1); `cross`: dos tajos en aspa (bonos grandes, raros y remates). */
	function drawSlash(ctx, x, y, w, h, k, cross) {
		var len = w * 0.62 + h, a = k < 0.2 ? k / 0.2 : Math.max(1 - (k - 0.2) / 0.8, 0), head = Math.min(k / 0.28, 1);
		ctx.save();
		ctx.globalCompositeOperation = "lighter";
		for (var s = 0; s < (cross ? 2 : 1); s++) {
			var an = s ? 0.3 : -0.3, dx = Math.cos(an) * len, dy = Math.sin(an) * len;
			var x0 = x - dx, y0 = y - dy, x1 = x0 + 2 * dx * head, y1 = y0 + 2 * dy * head, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
			var nx = -Math.sin(an), ny = Math.cos(an);
			for (var p = 0; p < 2; p++) {   // halo de brasa y filo blanco
				var th = h * (p ? 0.05 : 0.16) * (1 - k * 0.5);
				ctx.fillStyle = p ? "rgba(255,244,228," + 0.95 * a + ")" : "rgba(255,110,40," + 0.32 * a + ")";
				ctx.beginPath();
				ctx.moveTo(x0, y0); ctx.lineTo(mx + nx * th, my + ny * th); ctx.lineTo(x1, y1); ctx.lineTo(mx - nx * th, my - ny * th);
				ctx.closePath();
				ctx.fill();
			}
		}
		ctx.restore();
	}
	/** «+N MANÁ» en estilo forja: el número metálico del color del nivel y la palabra MANÁ más pequeña, en acero. */
	function drawForgeAmount(ctx, n, cx, cy, h, level) {
		var num = "+" + Math.max(Math.round(n), 0), mh = h * 0.5, gap = h * 0.22;
		var nw = forgeWidth(ctx, num, h), mw = forgeWidth(ctx, "MANÁ", mh), total = nw + gap + mw;
		drawForgeText(ctx, num, cx - total / 2 + nw / 2, cy, h, levelColor(level || 1));
		drawForgeText(ctx, "MANÁ", cx + total / 2 - mw / 2, cy + h * 0.12, mh, "196,200,210");
	}
	/** Un texto de bono en estilo forja (ver drawBanners). */
	function drawForgeBanner(ctx, b, x, y, l, n1, outK, lc, tsc) {
		var word = forgeWord(b.text), tint = (b.level >= 3 || b.finale) ? lc : b.color;
		var sk = Math.min(b.t / 120, 1), slam = 1 + 0.75 * Math.pow(1 - sk, 3);   // entra grande y cae de golpe, sin rebote
		var grow = (1 + Math.min(tsc * n1, 0.25)) * (b.finale ? 1.2 : 1) * (TEXT_TIER_SIZE[b.tier] || 1) * (b.rarity ? (b.rarity >= 2 ? 1.28 : 1.16) : 1);
		var h = l * 0.6 * grow * slam, tw = forgeWidth(ctx, word, h), maxW = l * TEXT_MAX_W;
		if (tw > maxW) { h *= maxW / tw; tw = maxW; }
		ctx.save();
		ctx.globalAlpha = Math.min(b.t / 70, 1) * outK;
		drawSmokeBand(ctx, x, y, tw, h, Math.min(b.t / 90, 1), tint);
		if (b.tier >= 2 || n1 >= 2) {   // calor detrás de las letras al golpear
			ctx.save();
			ctx.globalCompositeOperation = "lighter";
			var gr = Math.max(tw * 0.6, h * 1.2), g = ctx.createRadialGradient(x, y, 0, x, y, gr);
			g.addColorStop(0, "rgba(" + tint + "," + (0.16 + 0.03 * n1 + 0.06 * b.tier) * (1 - 0.6 * sk) + ")");
			g.addColorStop(1, "rgba(" + tint + ",0)");
			ctx.fillStyle = g;
			ctx.fillRect(x - gr, y - gr, gr * 2, gr * 2);
			ctx.restore();
		}
		drawForgeText(ctx, word, x, y, h, tint);
		if (b.rarity) {   // el metal de los raros arde un poco
			ctx.save();
			ctx.globalCompositeOperation = "lighter";
			ctx.globalAlpha *= 0.16 + 0.1 * Math.sin(b.t / 140);
			drawForgeText(ctx, word, x, y, h, tint);
			ctx.restore();
		}
		var st = b.t - 70;
		if (st > 0 && st < 300 && !reduced())
			drawSlash(ctx, x, y, tw, h, st / 300, b.tier >= 3 || !!b.rarity || !!b.finale);
		if (b.num >= 0) {
			var nk = Math.min(Math.max((b.t - 110) / 140, 0), 1);
			ctx.globalAlpha *= nk;
			drawForgeAmount(ctx, b.num, x, y + h * 1.05, h * 0.46 * (1 + 0.4 * Math.pow(1 - nk, 3)), b.level);
		}
		ctx.restore();
	}

	/** ¿Hay un texto de bono en pantalla? (main.js no dibuja entonces su mensaje del centro, para que no se superpongan). */
	FX.bannerShowing = function() {
		for (var i = 0; i < banners.length; i++) if (banners[i].t >= 0 && banners[i].t < banners[i].dur) return true;
		return false;
	};
	/** ¿Estilo forja activo? (main.js lo usa para los mensajes «Línea», «Sacrificio», «Lleno»...). */
	FX.forgeOn = function() { return forgeOn(); };
	/**
	 * Mensaje del centro (¡Línea!, Sacrificio...) en estilo forja: banda de humo, texto metálico que cae de golpe y un tajo.
	 * t, dur: ms del mensaje; tint "R,G,B" (por defecto acero).
	 */
	FX.drawForgeMessage = function(text, t, dur, tint) {
		var ctx = jaws.context, l = L(), x = jaws.width / 2, y = jaws.height / 2, word = forgeWord(text);
		var col = tint || "206,210,220", sk = Math.min(t / 110, 1), h = l * 0.62 * (1 + 0.7 * Math.pow(1 - sk, 3));
		var tw = forgeWidth(ctx, word, h), maxW = l * TEXT_MAX_W;
		if (tw > maxW) { h *= maxW / tw; tw = maxW; }
		var alpha = (t < 70) ? t / 70 : (t > dur - 300) ? Math.max(0, (dur - t) / 300) : 1;
		ctx.save();
		ctx.globalAlpha = alpha;
		drawSmokeBand(ctx, x, y, tw, h, Math.min(t / 90, 1), col);
		drawForgeText(ctx, word, x, y, h, col);
		if (t > 60 && t < 360 && !reduced())
			drawSlash(ctx, x, y, tw, h, (t - 60) / 300, false);
		ctx.restore();
	};

	/** "+n MANÁ" (número e imagen de la palabra) centrado en (cx, cy). Devuelve false si no hay imágenes. */
	function drawManaAmount(ctx, n, cx, cy, blockH, level) {
		if (forgeOn()) { drawForgeAmount(ctx, n, cx, cy, blockH * 0.95, level); return true; }
		if (!numSheet() || !textSheet() || textFrame("MANA") === undefined) return false;
		var nw = numberWidth(n, blockH), mh = blockH * 0.7, mw = MANA_VISIBLE * mh / BLOCK_PX, gap = blockH * 0.12, total = nw + gap + mw;
		drawNumber(ctx, n, cx - total / 2 + nw / 2, cy, blockH, level);
		drawTextImage(ctx, "MANA", cx + total / 2 - mw / 2, cy, mh);
		return true;
	}

	/** Easing con rebote: 0 a 1 pasando de largo (más con `over` mayor). */
	function easeOutBack(x, over) {
		var c3 = over + 1, u = x - 1;
		return 1 + c3 * u * u * u + over * u * u;
	}

	// ---------------------------------------------------------------- rayos, destello y contador acumulado

	/** Rayos: línea quebrada que parpadea entre dos trazados, con un halo de color y un trazo blanco encima. */
	function drawBolts(ctx, l) {
		if (!bolts.length) return;
		ctx.save();
		ctx.globalCompositeOperation = "lighter";
		ctx.lineCap = "round";
		ctx.lineJoin = "round";
		for (var i = 0; i < bolts.length; i++) {
			var b = bolts[i], k = b.t / b.dur, pts = (Math.floor(b.t / 45) % 2) ? b.b : b.a;
			var alpha = (1 - k) * ((Math.floor(b.t / 30) % 2) ? 1 : 0.7);
			for (var pass = 0; pass < 2; pass++) {
				ctx.globalAlpha = pass ? alpha : alpha * 0.6;
				ctx.strokeStyle = pass ? "#ffffff" : b.col;
				ctx.lineWidth = pass ? b.width * 0.6 : b.width * 2.2;
				ctx.beginPath();
				ctx.moveTo(pts[0], pts[1]);
				for (var j = 1; j <= b.n; j++) ctx.lineTo(pts[2 * j], pts[2 * j + 1]);
				ctx.stroke();
			}
		}
		ctx.restore();
	}

	/** Destello de pantalla completa que se apaga rápido. */
	function drawFlash(ctx) {
		if (flash.t >= flash.dur) return;
		var u = 1 - flash.t / flash.dur;
		ctx.save();
		ctx.globalAlpha = flash.alpha * u * u;
		ctx.globalCompositeOperation = "lighter";
		ctx.fillStyle = flash.col;
		ctx.fillRect(0, 0, jaws.width, jaws.height);
		ctx.restore();
	}

	/** Viñeta roja en el borde de la pantalla del lado de quien recibe daño. */
	function drawVignettes() {
		var ctx = jaws.context, w = jaws.width, h = jaws.height;
		for (var i = 0; i < vignettes.length; i++) {
			var v = vignettes[i], k = v.t / v.dur, a = v.amp * Math.pow(1 - k, 1.4) * Math.min(k * 12 + 0.4, 1);
			if (a <= 0.01) continue;
			ctx.save();
			var side = ctx.createLinearGradient(v.right ? w : 0, 0, v.right ? w - w * 0.3 : w * 0.3, 0);
			side.addColorStop(0, "rgba(230,20,20," + a + ")");
			side.addColorStop(1, "rgba(230,20,20,0)");
			ctx.fillStyle = side;
			ctx.fillRect(0, 0, w, h);
			var edge = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.max(w, h) * 0.72);
			edge.addColorStop(0, "rgba(200,10,10,0)");
			edge.addColorStop(1, "rgba(200,10,10," + (a * 0.55) + ")");
			ctx.fillStyle = edge;
			ctx.fillRect(0, 0, w, h);
			ctx.restore();
		}
	}

	/**
	 * Contador acumulado de la cadena ("+7 MANÁ"): sube de uno en uno y rebota con cada bono; más grande en el remate.
	 * Al final golpea (escala 2,2 -> 1 con destello dorado) y vuela en arco al orbe de maná, encogiéndose.
	 */
	function drawCounter(ctx, l) {
		if (!counter || !counter.visible) return;
		var left = counter.until - clock, alpha = left < 250 ? Math.max(left / 250, 0) : 1;
		var bump = counter.bump < 320 ? Math.sin(Math.PI * counter.bump / 320) * 0.35 : 0;
		var n1 = clampLevel(counter.level) - 1, big = (clock < counter.big) ? 1.45 : 1;
		var pos = counterPos(l), x = pos.x, y = pos.y, hitScale = 1;
		if (counter.phase === "hit") {
			var sh = clock - counter.hitAt;
			hitScale = (sh < 150) ? 2.2 - 1.3 * (sh / 150) : (sh < 300) ? 0.9 + 0.1 * ((sh - 150) / 150) : 1 + 0.015 * Math.sin(sh / 60);
			if (reduced()) hitScale = 1;   // REDUCED_FX: sin golpe ni destello
			bump = 0; alpha = 1;
			if (sh < 320 && !reduced()) {   // destello dorado del golpe
				var fa = 0.85 * (1 - sh / 320);
				ctx.save();
				ctx.globalCompositeOperation = "lighter";
				var fg = ctx.createRadialGradient(x, y, 0, x, y, l * 1.3);
				fg.addColorStop(0, "rgba(255,236,170," + fa + ")");
				fg.addColorStop(0.45, "rgba(255,200,80," + (fa * 0.45) + ")");
				fg.addColorStop(1, "rgba(255,200,80,0)");
				ctx.fillStyle = fg;
				ctx.fillRect(x - l * 1.3, y - l * 1.3, l * 2.6, l * 2.6);
				ctx.restore();
			}
		} else if (counter.phase === "fly") {
			x = counter.px; y = counter.py; hitScale = 1 - 0.55 * counter.pe; bump = 0; alpha = 1;
		} else if (counter.phase === "sum") {   // crece y tiembla más con cada paso
			var sk = counter.step / Math.max(counter.gaps.length, 1);
			hitScale = 0.8 + 0.45 * sk; alpha = Math.min(1, 0.4 + counter.sumT / 150);
			var tr = l * 0.012 * sk * (0.4 + Math.max(1 - counter.bump / 200, 0));
			x += rand(-1, 1) * tr; y += rand(-1, 1) * tr;
		}
		var blockH = l * 0.3 * (1 + 0.03 * n1) * (1 + bump) * big * hitScale;
		if (counter.phase !== "fly")   // que quepa entero en la pantalla (el golpe lo agranda hasta ~3 veces)
			y = Math.min(y, jaws.height - blockH * 0.62 - l * 0.04);
		ctx.save();
		ctx.globalAlpha = alpha;
		if (counter.mult && counter.phase !== "fly") {   // «×2» / «×3» del multiplicador: cae sobre el número y se queda encima
			var ms = clock - counter.mult.at, mk = reduced() ? 1 : (ms < 200 ? 2.6 - 1.6 * (ms / 200) : 1 + 0.03 * Math.sin(ms / 70));
			var mh = blockH * 0.95 * mk, my = Math.max(y - blockH * 1.15, mh * 0.6);
			drawForgeText(ctx, "×" + counter.mult.factor, x, my, mh, counter.mult.factor >= 3 ? "255,120,50" : "255,214,110");
		}
		if (!drawManaAmount(ctx, counter.shown, x, y, blockH, counter.level)) {
			var size = blockH * 1.4;
			ctx.font = "bold " + size + "px 'Open Sans Light', sans-serif";
			ctx.textAlign = "center";
			ctx.textBaseline = "middle";
			ctx.lineWidth = size * 0.2;
			ctx.strokeStyle = "#0b0d18";
			ctx.fillStyle = "rgb(" + levelColor(counter.level) + ")";
			ctx.strokeText("+" + counter.shown + " Maná", x, y);
			ctx.fillText("+" + counter.shown + " Maná", x, y);
		}
		ctx.restore();
	}

	/** Carta de OFRENDA (se voltea sobre el mazo, se ve un momento y vuela al Destierro) o de EXHUMAR (del cementerio al Destierro). */
	function drawReveals() {
		var ctx = jaws.context, l = L();
		for (var i = 0; i < reveals.length; i++) {
			var r = reveals[i], k = r.t / r.dur, flipEnd = r.flip ? 0.26 : 0.18, flyAt = 0.64;
			var sBig = 0.8, sx = 1, face = true, x = r.x, y = r.y, scale, alpha = 1;
			if (k < flipEnd) {   // crece y se voltea (OFRENDA) o sube (EXHUMAR)
				var p = k / flipEnd;
				scale = r.s0 + (sBig - r.s0) * p;
				if (r.flip) { sx = Math.max(Math.abs(Math.cos(Math.PI * p)), 0.03); face = p >= 0.5; }
				else alpha = p;
			} else if (k < flyAt) {   // se queda a la vista
				scale = sBig;
			} else {   // vuela al botón de Destierro, encogiéndose
				var q = (k - flyAt) / (1 - flyAt), e = q * q * (3 - 2 * q);
				x = r.x + (r.x1 - r.x) * e; y = r.y + (r.y1 - r.y) * e;
				scale = sBig + (0.15 - sBig) * e;
				alpha = 1 - 0.6 * e;
			}
			ctx.save();
			ctx.globalAlpha = Math.max(alpha, 0);
			ctx.translate(x, y);
			ctx.scale(sx, 1);
			ctx.shadowColor = "rgba(255,230,140,0.85)";
			ctx.shadowBlur = l * 0.18;
			if (face) r.card.draw(-l * scale / 2, -l * scale / 2, scale);
			else if (typeof Card !== "undefined" && Card.drawBack) Card.drawBack(0, 0, scale);
			ctx.restore();
		}
	}

	/** Textos de los bonos de maná: aparecen con un golpe, se quedan un momento y se desvanecen; cuanto mayor el nivel, más grandes y con más luz. */
	function drawBanners() {
		var ctx = jaws.context, l = L(), tsc = fxs("TEXT_SCALE_PER_LEVEL");
		for (var i = 0; i < banners.length; i++) {
			var b = banners[i], k = b.t / b.dur, cfg = TIERS[b.tier] || TIERS[2], n1 = Math.max(b.level - 1, 0);
			var inK = Math.min(b.t / (b.finale ? 280 : 210), 1), outK = b.dur - b.t < 160 ? Math.max((b.dur - b.t) / 160, 0) : 1;
			// cada texto reemplaza al anterior (mismo sitio): en cuanto entra el siguiente, el anterior se desvanece en ~100 ms
			if (i + 1 < banners.length && banners[i + 1].t >= 0)
				outK = Math.min(outK, Math.max(1 - banners[i + 1].t / 100, 0));
			// tamaño base = el del mensaje ¡Línea! (img/special.png a CARD_LENGTH/256); según la intensidad del bono y el nivel de cadena
			// (hasta +25 %) y, si la palabra es muy ancha, se reduce para que quepa en ~4 largos de carta (el ancho del tablero)
			var vis = TEXT_VISIBLE_W[b.key] || 800, fit = Math.min(1, TEXT_MAX_W * 256 / vis);
			var grow = (1 + Math.min(tsc * n1, 0.25)) * (b.finale ? 1.2 : 1) * (TEXT_TIER_SIZE[b.tier] || 1) * fit * (b.rarity ? (b.rarity >= 2 ? 1.28 : 1.16) : 1);   // los raros, más grandes
			// entra con rebote (más amplio cuanto mayor el nivel de cadena), se asienta y late un poco
			var scale = easeOutBack(inK, 1.4 + 0.15 * Math.min(n1, 7)) * grow * (1 + 0.025 * Math.sin(b.t / 90) * inK);
			var blockH = l * BLOCK_PX / 256 * Math.max(scale, 0.01);   // el cuadro de la imagen mide l de alto con scale = 1
			var x = jaws.width / 2, y = jaws.height / 2;   // el centro, como ¡Línea!
			var lc = levelColor(b.level), glowCol = (b.level >= 3) ? lc : b.color;
			if (forgeOn()) {
				// (25-nov-2026) un texto nunca se dibuja encima de otro: en cuanto entra el siguiente, el anterior desaparece
				var newer = false;
				for (var nb = i + 1; nb < banners.length; nb++) if (banners[nb].t >= 0) { newer = true; break; }
				if (!newer) drawForgeBanner(ctx, b, x, y, l, n1, outK, lc, tsc);
				continue;
			}
			ctx.save();
			ctx.globalAlpha = Math.min(inK * 1.6, 1) * outK * (b.tier === 1 ? 0.92 : 1);
			// resplandor detrás del texto (los bonos medios y grandes; crece con el nivel)
			if (b.tier >= 2 || n1 >= 2) {
				ctx.save();
				ctx.globalCompositeOperation = "lighter";
				var gr = l * (0.9 + 0.5 * b.tier + 0.15 * n1) * (b.finale ? 1.4 : 1), g = ctx.createRadialGradient(x, y, 0, x, y, gr);
				g.addColorStop(0, "rgba(" + glowCol + "," + (0.22 + 0.08 * b.tier + 0.02 * n1) * Math.sin(Math.PI * Math.min(k * 1.2, 1)) + ")");
				g.addColorStop(1, "rgba(" + glowCol + ",0)");
				ctx.fillStyle = g;
				ctx.fillRect(x - gr, y - gr, gr * 2, gr * 2);
				if (b.tier === 3 || n1 >= 3) {   // destello horizontal
					var w = l * 2.6 * (0.4 + 0.6 * inK) * (1 + 0.1 * n1), hh = blockH * (0.1 + 0.02 * n1);
					var hg = ctx.createLinearGradient(x - w, y, x + w, y);
					hg.addColorStop(0, "rgba(" + glowCol + ",0)");
					hg.addColorStop(0.5, "rgba(255,255,255," + 0.55 * (1 - k) + ")");
					hg.addColorStop(1, "rgba(" + glowCol + ",0)");
					ctx.fillStyle = hg;
					ctx.fillRect(x - w, y - hh / 2, w * 2, hh);
				}
				ctx.restore();
			}
			var dwT = drawTextImage(ctx, b.key, x, y, blockH);
			if (b.rarity && dwT > 0) {   // BONO RARO: la palabra brilla y late
				ctx.save();
				ctx.globalCompositeOperation = "lighter";
				ctx.globalAlpha *= 0.22 + 0.2 * Math.sin(b.t / 110);
				drawTextImage(ctx, b.key, x, y, blockH);
				ctx.restore();
			}
			if (dwT > 0) {
				// "+N" de este bono con las imágenes de números, un instante después del texto
				if (b.num >= 0) {
					var nk = Math.min(Math.max((b.t - 90) / 220, 0), 1), nh = blockH * 0.6 * Math.max(easeOutBack(nk, 1.2), 0.01);
					ctx.globalAlpha *= nk;
					drawManaAmount(ctx, b.num, x, y + blockH * 1.0, nh, b.level);   // bajo el texto, centrado
				}
			} else {
				// sin imágenes (no cargaron): el texto con la tipografía del juego
				var size = blockH * 1.4;
				ctx.shadowBlur = 0;
				ctx.textAlign = "center";
				ctx.textBaseline = "middle";
				ctx.lineJoin = "round";
				ctx.font = "bold " + size + "px 'Open Sans Light', sans-serif";
				var fw0 = ctx.measureText(b.text).width, fmax = l * TEXT_MAX_W;   // textos sin fila en la imagen (¡RESILIENCIA!...): que quepan en el ancho del tablero
				if (fw0 > fmax) { size *= fmax / fw0; ctx.font = "bold " + size + "px 'Open Sans Light', sans-serif"; }
				ctx.lineWidth = size * 0.2;
				ctx.strokeStyle = "#0b0d18";
				ctx.strokeText(b.text, x, y);
				ctx.fillStyle = "rgb(" + b.color + ")";
				ctx.fillText(b.text, x, y);
				if (b.num >= 0) {
					var ss = size * 0.46, sub = "+" + b.num + " Maná";
					ctx.font = "bold " + ss + "px 'Open Sans Light', sans-serif";
					ctx.lineWidth = ss * 0.22;
					ctx.strokeText(sub, x, y + size * 0.72);
					ctx.fillStyle = "#ffffff";
					ctx.fillText(sub, x, y + size * 0.72);
				}
			}
			ctx.restore();
		}
	}

	function drawParticles(ambient) {
		var ctx = jaws.context, l = L();
		if (!ambient) {
			ctx.save();
			ctx.globalCompositeOperation = "lighter";
			for (var i = 0; i < particles.length; i++)
				if (!particles[i].ambient && !(particles[i].delay > 0)) drawParticle(ctx, particles[i], l);
			ctx.restore();
			return;
		}
		// ambiente: cada casilla dibuja solo sus partículas y recortadas a su baldosa (no salen de la casilla)
		var byCell = {};
		for (var j = 0; j < particles.length; j++) {
			var q = particles[j];
			if (!q.ambient || q.delay > 0) continue;
			(byCell[q.cell] || (byCell[q.cell] = [])).push(q);
		}
		for (var cell in byCell) {
			ctx.save();
			FX.cellPath(ctx, +cell);
			ctx.clip();
			ctx.globalCompositeOperation = "lighter";
			var list = byCell[cell];
			for (var m = 0; m < list.length; m++) drawParticle(ctx, list[m], l);
			ctx.restore();
		}
	}

	/** Contorno de la baldosa de una casilla (rectángulo de esquinas redondeadas, como la imagen del tablero). */
	FX.cellPath = function(ctx, pos, inset) {
		var l = L(), w = l * (FX.TILE - (inset || 0)), r = l * FX.TILE_RADIUS;
		var x = Game.cellX(pos) - w / 2, y = Game.cellY(pos) - w / 2;
		ctx.beginPath();
		ctx.moveTo(x + r, y);
		ctx.arcTo(x + w, y, x + w, y + w, r);
		ctx.arcTo(x + w, y + w, x, y + w, r);
		ctx.arcTo(x, y + w, x, y, r);
		ctx.arcTo(x, y, x + w, y, r);
		ctx.closePath();
	};
	/** Tamaño de la baldosa (en largos de carta) y radio de sus esquinas: deben coincidir con img/board-mat.jpg. */
	FX.TILE = 0.93;
	FX.TILE_RADIUS = 0.06;

	function drawParticle(ctx, p, l) {
		{
			var k = p.life / p.max;
			var fade = k < 0.15 ? k / 0.15 : (k > 0.7 ? (1 - k) / 0.3 : 1);
			var s = p.size, a;
			switch (p.kind) {
			case "ember":
				a = fade * (0.6 + 0.4 * Math.sin(p.life / 60 + p.wobble));
				dot(ctx, p.x + Math.sin(p.life / 300 + p.wobble) * s, p.y, s * (1 - k * 0.5), p.color, a, p.color2);
				break;
			case "ripple":
				ctx.strokeStyle = "rgba(" + p.color2 + "," + (0.55 * (1 - k)) + ")";
				ctx.lineWidth = Math.max(l * 0.008, 1);
				ctx.beginPath();
				ctx.ellipse(p.x, p.y, s * k, s * k * 0.55, 0, 0, Math.PI * 2);
				ctx.stroke();
				if (k > 0.25) {
					ctx.strokeStyle = "rgba(" + p.color + "," + (0.4 * (1 - k)) + ")";
					ctx.beginPath();
					ctx.ellipse(p.x, p.y, s * (k - 0.2), s * (k - 0.2) * 0.55, 0, 0, Math.PI * 2);
					ctx.stroke();
				}
				break;
			case "dust":
				dot(ctx, p.x, p.y, s, p.color, fade * 0.5, p.color2);
				break;
			case "bolt":
				a = (Math.random() < 0.8) ? 1 - k : 0;
				ctx.strokeStyle = "rgba(" + p.color2 + "," + a + ")";
				ctx.lineWidth = Math.max(l * 0.01, 1.2);
				ctx.shadowColor = "rgba(" + p.color + ",1)";
				ctx.shadowBlur = l * 0.06;
				ctx.beginPath();
				var x = p.x, y = p.y, seg = 4;
				ctx.moveTo(x, y);
				for (var j = 1; j <= seg; j++) {
					var t = j / seg;
					x = p.x + Math.cos(p.angle) * s * t + Math.sin(p.seed * 50 + j * 7) * s * 0.25;
					y = p.y + Math.sin(p.angle) * s * t + Math.cos(p.seed * 30 + j * 5) * s * 0.25;
					ctx.lineTo(x, y);
				}
				ctx.stroke();
				ctx.shadowBlur = 0;
				break;
			case "frost":
				a = fade * (0.5 + 0.5 * Math.abs(Math.sin(p.life / 180)));
				star(ctx, p.x, p.y, s, p.angle + p.life / 2000, p.color2, a);
				break;
			case "gust":
				ctx.strokeStyle = "rgba(" + p.color2 + "," + (0.45 * Math.sin(Math.PI * k)) + ")";
				ctx.lineWidth = Math.max(l * 0.007, 1);
				ctx.beginPath();
				for (var w = 0; w <= 8; w++) {
					var gx = p.x - s * (w / 8), gy = p.y + Math.sin(p.phase + gx / (l * 0.08)) * l * 0.03;
					if (w === 0) ctx.moveTo(gx, gy); else ctx.lineTo(gx, gy);
				}
				ctx.stroke();
				break;
			case "bubble":
				var bx = p.x + Math.sin(p.life / 250 + p.wobble) * s * 0.6;
				if (k > 0.92) {   // revienta
					ctx.strokeStyle = "rgba(" + p.color2 + "," + (1 - k) * 8 + ")";
					ctx.lineWidth = 1;
					ctx.beginPath();
					ctx.arc(bx, p.y, s * (1 + (k - 0.92) * 12), 0, Math.PI * 2);
					ctx.stroke();
				} else {
					ctx.strokeStyle = "rgba(" + p.color2 + "," + (0.7 * fade) + ")";
					ctx.fillStyle = "rgba(" + p.color + "," + (0.25 * fade) + ")";
					ctx.lineWidth = Math.max(l * 0.006, 1);
					ctx.beginPath();
					ctx.arc(bx, p.y, s, 0, Math.PI * 2);
					ctx.fill();
					ctx.stroke();
				}
				break;
			case "leaf":
				ctx.save();
				ctx.globalCompositeOperation = "source-over";
				ctx.translate(p.x + Math.sin(p.life / 400 + p.wobble) * l * 0.08, p.y);
				ctx.rotate(p.angle + Math.sin(p.life / 400 + p.wobble) * 0.8);
				ctx.fillStyle = "rgba(" + p.color + "," + (0.75 * fade) + ")";
				ctx.beginPath();
				ctx.ellipse(0, 0, s, s * 0.45, 0, 0, Math.PI * 2);
				ctx.fill();
				ctx.strokeStyle = "rgba(" + p.color2 + "," + (0.6 * fade) + ")";
				ctx.lineWidth = 1;
				ctx.beginPath();
				ctx.moveTo(-s, 0);
				ctx.lineTo(s, 0);
				ctx.stroke();
				ctx.restore();
				break;
			case "spark":
				glowDot(ctx, p.x, p.y, s * (1 - k * 0.6), p.color, 1 - k);
				break;
			case "smoke":   // humo (26-nov-2026): mancha oscura y blanda que crece y se desvanece; se pinta normal, no como luz
				ctx.save();
				ctx.globalCompositeOperation = "source-over";
				var sr = s * (0.5 + 0.8 * k), sg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, sr);
				sg.addColorStop(0, "rgba(" + p.color + "," + 0.34 * fade * (1 - k) + ")");
				sg.addColorStop(1, "rgba(" + p.color + ",0)");
				ctx.fillStyle = sg;
				ctx.fillRect(p.x - sr, p.y - sr, sr * 2, sr * 2);
				ctx.restore();
				break;
			case "twinkle":   // brasa de los bonos raros (24-nov-2026: antes una estrella): esquirla incandescente que cae y parpadea
				a = fade * (0.6 + 0.4 * Math.sin(p.life / 45 + p.angle * 3));
				var vl = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1, el = s * (0.8 + 1.6 * Math.min(vl / (l * 0.002), 1));
				ctx.strokeStyle = "rgba(" + p.color + "," + a + ")";
				ctx.lineWidth = Math.max(s * 0.32, 1);
				ctx.lineCap = "round";
				ctx.beginPath();
				ctx.moveTo(p.x - p.vx / vl * el, p.y - p.vy / vl * el);
				ctx.lineTo(p.x, p.y);
				ctx.stroke();
				glowDot(ctx, p.x, p.y, s * 0.45, "255,236,200", a * 0.8);
				break;
			case "streak":
				// chispa radial con estela: línea desde donde estaba hace 70 ms y un punto brillante en la cabeza
				ctx.globalAlpha = 1 - k;
				ctx.strokeStyle = p.col;
				ctx.lineCap = "round";
				ctx.lineWidth = Math.max(s * (1 - k * 0.5), 1);
				ctx.beginPath();
				ctx.moveTo(p.x - p.vx * 70, p.y - p.vy * 70);
				ctx.lineTo(p.x, p.y);
				ctx.stroke();
				ctx.globalAlpha = 1;
				glowDot(ctx, p.x, p.y, s * 0.9, "255,255,255", 1 - k);
				break;
			case "orb":
				var ko = p.life / p.max;
				glowDot(ctx, p.x, p.y, s, p.color, ko > 0.85 ? (1 - ko) / 0.15 : 1);
				break;
			}
		}
	}

	/** Sprite de brillo de un color ("R,G,B"): núcleo blanco y halo de color, en un canvas de 64 px que se reutiliza. */
	function glowSprite(color) {
		var c = glowCache[color];
		if (c)
			return c;
		c = document.createElement("canvas");
		c.width = c.height = 64;
		var g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
		gr.addColorStop(0, "rgba(255,255,255,1)");
		gr.addColorStop(0.3, "rgba(" + color + ",0.75)");
		gr.addColorStop(1, "rgba(" + color + ",0)");
		g.fillStyle = gr;
		g.fillRect(0, 0, 64, 64);
		glowCache[color] = c;
		return c;
	}

	/** Punto luminoso con halo (de radio r, como dot) dibujado con el sprite de brillo: sin degradados nuevos por cuadro. */
	function glowDot(ctx, x, y, r, color, alpha) {
		if (alpha <= 0 || r <= 0)
			return;
		var d = r * 4.8;
		ctx.globalAlpha = alpha > 1 ? 1 : alpha;
		ctx.drawImage(glowSprite(color), x - d / 2, y - d / 2, d, d);
		ctx.globalAlpha = 1;
	}

	/** Punto luminoso con halo. */
	function dot(ctx, x, y, r, color, alpha, core) {
		if (alpha <= 0 || r <= 0) return;
		var g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
		g.addColorStop(0, "rgba(" + (core || color) + "," + alpha + ")");
		g.addColorStop(0.35, "rgba(" + color + "," + (alpha * 0.7) + ")");
		g.addColorStop(1, "rgba(" + color + ",0)");
		ctx.fillStyle = g;
		ctx.beginPath();
		ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
		ctx.fill();
	}

	/** Cristal de escarcha (estrella de 6 puntas). */
	function star(ctx, x, y, r, angle, color, alpha) {
		ctx.strokeStyle = "rgba(" + color + "," + alpha + ")";
		ctx.lineWidth = Math.max(r * 0.18, 1);
		ctx.beginPath();
		for (var i = 0; i < 3; i++) {
			var a = angle + i * Math.PI / 3;
			ctx.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r);
			ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
		}
		ctx.stroke();
	}

	/** Estado interno resumido (para pruebas y para la demostración): cadena en curso, partículas vivas, rayos, contador... */
	FX.debug = function() {
		return {chain: {count: chain.count, total: chain.total, owner: chain.owner}, fxParticles: fxCount, particles: particles.length,
			bolts: bolts.length, banners: banners.length, counter: counter ? {total: counter.total, shown: counter.shown, level: counter.level, phase: counter.phase || "", mult: counter.mult ? counter.mult.factor : 0} : null,
			pending: manaPending, maxParticles: maxParticles()};
	};

	return FX;
})();
