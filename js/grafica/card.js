
"use strict";

/**
 * Card data type.
 * @param {object} obj the JSON object
 */
function Card(obj) {
	/** Card ID. */
	this.id = obj.id;

	/** Card name. */
	this.name = obj.name;

	/** Card ranks: the 4 values clockwise [top, right, bottom, left] (see Card.RANK_*). */
	this.ranks = obj.ranks;

	/** Card mana: cost to place it on the board (sacrificing it gives twice this, see Game.sacrificeMana).
	 *  It is not read from cartas.js: it is always calculated from the ranks (see Card.manaCost). */
	this.mana = Card.manaCost(this.ranks);

	/** Card element. */
	this.element = Game.Element[obj.element];

	/** Card level. */
	this.level = Math.min(Math.max(parseInt(obj.level, 10) || 1, 1), Game.MAX_LEVEL);

	/** Rareza 1-7 del catálogo (0 = sin dato): solo estética, ver Card.drawFoil (2 en adelante tiene foil). */
	this.rareza = Game.rarezaVisible(obj.rarity);

	/** Card image. */
	this.img = undefined;

	/** Card position [0, BOARD_CELLS - 1], or -1 if not played. */
	this.position = undefined;

	/** Card owner (PLAYER or OPPONENT). */
	this.owner = undefined;

	/** Whether or not the owner of the card recently changed. */
	this.isNewColor = false;

	/** Old hand index of the played card. */
	this.oldHandIndex = -1;

	/** Rules fields set by the engine (see EngineCard in js/motor/engine.js). */
	this.deckOwner = undefined;
	this.originalOwner = undefined;
	this.leftBoard = false;
	this.exileReason = undefined;
	this.uid = 0;
	/** First player's card bonus (FIRST_PLAYER_CARD_BONUS; the engine sets it on placing the first card of the player who starts; in "first_card" mode it lasts while the card is on the board and is cleared when it leaves; in "all_cards_attack" mode it is cleared when the turn ends; 0 = none). */
	this.firstBonus = 0;
	/** FIRST_CARD_PROTECTED: true while the card is the first one of the game and cannot be captured (until the rival's first turn ends; the engine sets and clears it). */
	this.protected = false;
	/** SOLO_PROTECTION: true during the rival's next turn when the card was placed with no card on its 4 sides (the engine sets and clears it). */
	this.soloProtected = false;
	/** ORIENTACION_POR_DUENO: 0 | 180 while the card is on the board (the engine sets it on placing: 180 = placed by the red player, drawn upside down); null otherwise. */
	this.orientacion = null;
}

/**
 * Mana cost of a card: the integer part of the average of its 4 values.
 * (1,1,1,1) -> 4/4 = 1;  (1,2,3,4) -> 10/4 = 2.5 -> 2;  (10,5,1,7) -> 23/4 = 5.75 -> 5.
 * @param {array} ranks the 4 values of the card
 * @return {int} the mana cost
 */
Card.manaCost = function(ranks) {
	return Engine.manaCost(ranks);
};

/** Animation progress [0, 2]. */
Card.animationProgress = 0;

/** Whether or not a color change animation is in progress. */
Card.isColorChange = false;

/** Whether or not a card placing animation is in progress. */
Card.isCardPlaying = false;

/**
 * Card rank locations: the 4 values of "ranks" go clockwise around the card
 * (first = top edge, second = right side, third = bottom edge, fourth = left side).
 */
Card.RANK_TOP = 0;
Card.RANK_RIGHT = 1;
Card.RANK_BOTTOM = 2;
Card.RANK_LEFT = 3;

/** Card layout (fractions of the card length). */
Card.EDGE_MARGIN = 0.045;     // distance from the rank values to the card edges
Card.SIDE_RANK_Y = 0.43;      // vertical center of the left/right values (stays visible in an overlapped hand)
Card.FACE_INSET = 4 / 256;       // the face of the card images starts 4 px inside the 256 px square
Card.CORNER_RADIUS = 0.075;      // rounded corners (in card lengths)

/** Path of the rounded face of a card. */
Card.facePath = function(ctx, x, y, side, r) {
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + side, y, x + side, y + side, r);
	ctx.arcTo(x + side, y + side, x, y + side, r);
	ctx.arcTo(x, y + side, x, y, r);
	ctx.arcTo(x, y, x + side, y, r);
	ctx.closePath();
};
/** Draws the back of a card centered at a location, with the same rounded corners as the faces. */
Card.drawBack = function(x, y, s) {
	var ctx = jaws.context, side = Game.CARD_LENGTH * s * (248 / 256), r = Game.CARD_LENGTH * s * Card.CORNER_RADIUS;
	ctx.save();
	Card.facePath(ctx, x - side / 2, y - side / 2, side, r);
	ctx.clip();
	var funda = Game.Adornos && Game.Adornos.dorso(side);   // la comprada en la Aventura (js/grafica/adornos.js)
	if (funda) ctx.drawImage(funda, x - side / 2, y - side / 2, side, side);
	else ctx.drawImage(Game.Image.CARD_BACK.image, x - side / 2, y - side / 2, side, side);   // el dorso oficial (img/card-back.png, de Yei), del tamaño que sea
	ctx.restore();
	ctx.save();
	ctx.lineWidth = Math.max(side * 0.008, 1);
	ctx.strokeStyle = "rgba(10, 8, 4, 0.7)";
	Card.facePath(ctx, x - side / 2, y - side / 2, side, r);
	ctx.stroke();
	ctx.restore();
};
Card.VALOR_FONT = 0.142;        // font size of the values (in card lengths)
Card.VALOR_FUENTE = "'Palatino Linotype', 'Book Antiqua', Palatino, 'Times New Roman', Times, serif";   // lining figures (Georgia has old-style ones)

/** Colors of the card face by owner: background gradient [top, bottom], inner band and inner line. */
Card.COLORES = {
	azul: {a: "#3d5f8f", b: "#1a2c49", banda: "rgba(64, 104, 162, 0.9)", linea: "rgba(170, 200, 240, 0.30)"},
	rojo: {a: "#8f3d38", b: "#491a19", banda: "rgba(150, 56, 50, 0.9)", linea: "rgba(240, 175, 165, 0.30)"}
};

/** Frame material by card level 1-5: bronze, iron, silver, gold, obsidian with a golden edge (a light, b mid, c dark tone; filo = edge line). */
Card.MATERIALES = [null,
	{a: "#e0a86c", b: "#9a5f2e", c: "#4e2a12"},
	{a: "#b8bec7", b: "#6a717b", c: "#2f343b"},
	{a: "#f6f8fb", b: "#b4bbc6", c: "#686f7a"},
	{a: "#fff0a8", b: "#dcab3c", c: "#76500f"},
	{a: "#4a4554", b: "#17151d", c: "#07060a", filo: "#e6b955"}
];

/** Material of a level (limited to 1-5). */
Card.materialNivel = function(level) {
	return Card.MATERIALES[Math.min(Math.max(level | 0, 1), Card.MATERIALES.length - 1)];
};

/** Rounded rectangle subpath (no beginPath: it can be combined into a ring with fill("evenodd")). */
Card.trazoRedondo = function(ctx, x, y, s, r) {
	r = Math.max(Math.min(r, s / 2), 0);
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + s, y, x + s, y + s, r);
	ctx.arcTo(x + s, y + s, x, y + s, r);
	ctx.arcTo(x, y + s, x, y, r);
	ctx.arcTo(x, y, x + s, y, r);
	ctx.closePath();
};

/** Ring between two insets (a, b) of the face: path ready to fill with "evenodd". */
Card.anilloPath = function(ctx, f, side, r, a, b) {
	ctx.beginPath();
	Card.trazoRedondo(ctx, f + a, f + a, side - 2 * a, r - a);
	Card.trazoRedondo(ctx, f + b, f + b, side - 2 * b, r - b);
};

Card._cache = {};
Card._cacheN = 0;

/** Tamaño de la ilustración (en largos de carta), centrada: deja los números de los lados fuera del dibujo (pedido del usuario, 23-dic-2026; antes 1). */
Card.ARTE_ESCALA = 0.76;
/** Ilustraciones encendidas (Game.settings.FX.ILUSTRACIONES; opción «Ilustraciones de las cartas»). Apagadas: fondo, marco y números. */
Card.arteActivo = function() {
	var fx = Game.settings && Game.settings.FX;
	return !(fx && fx.ILUSTRACIONES === false);
};

/** Foil de rareza encendido (Game.settings.FX.FOIL, true por defecto; opción «Brillo de rareza» del menú). */
Card.foilActivo = function() {
	var fx = Game.settings && Game.settings.FX;
	return !(fx && fx.FOIL === false);
};
/** Cuántas veces se ha dibujado el foil (las pruebas lo leen para comprobar que FX.FOIL false no dibuja nada). */
Card.foilDibujos = 0;
Card._vistaPrevia = false;

/**
 * VISTA PREVIA de una carta del catálogo en un canvas aparte (pantalla «Mazos»): la dibuja con el MISMO código de Card.draw (marco por nivel,
 * ilustración, valores, elemento, maná y foil), cuadrada de L px dentro de un canvas de al menos L + 2*margen. Cambia jaws.context solo durante
 * el dibujo. @param {CanvasRenderingContext2D} ctx @param {object} datos carta del catálogo ({id, ranks, element, level, rarity, ...})
 * @param {number} L lado de la carta (px) @param {number} [margen] hueco para la sombra (por defecto 8% de L)
 */
Card.dibujarVistaPrevia = function(ctx, datos, L, margen) {
	var previo = jaws.context, m = (margen === undefined) ? Math.round(L * 0.08) : margen;
	var c = new Card(datos);
	c.owner = Game.PLAYER;
	c.position = -1;
	jaws.context = ctx;
	Card._vistaPrevia = true;
	try {
		ctx.clearRect(0, 0, L + 2 * m, L + 2 * m);
		c.draw(m, m, L / Game.CARD_LENGTH);
	} finally {
		Card._vistaPrevia = false;
		jaws.context = previo;
	}
};
/** ¿Se dibuja con su costura? En la vista previa y, en una partida en este aparato, en las cartas de quien juega. */
Card.cosida = function(c) {
	if (!Game.Album || !Game.Album.cosidas || !(Card._vistaPrevia || (c.deckOwner === Game.PLAYER && Game.modo === "cpu"))) return false;
	return !!Game.Album.cosidas()[c.id];
};
/** Empties the cache of faces (the card size changed). */
Card.vaciarCache = function() { Card._cache = {}; Card._cacheN = 0; };

function lienzoCarta(px) {
	var c = document.createElement("canvas");
	c.width = px;
	c.height = px;
	return c;
}

/**
 * Background and frame of a card, drawn by code once per (owner, level, size) and cached in offscreen canvases:
 * {fondo: owner-colored gradient, marco: material border + owner band + rivets (one per level), transparent inside}.
 * @param {int} owner Game.PLAYER (blue) or Game.OPPONENT (red)
 * @param {int} level 1-5
 * @param {float} length the size on screen (px)
 */
Card.cara = function(owner, level, length) {
	var px = Math.max(Math.round(length), 8), key = (owner == Game.PLAYER ? "a" : "r") + level + "_" + px + (Game.Adornos ? Game.Adornos.puesto("borde") : "");
	var c = Card._cache[key];
	if (c) return c;
	if (Card._cacheN > 150) Card.vaciarCache();
	var col = (owner == Game.PLAYER) ? Card.COLORES.azul : Card.COLORES.rojo, mat = Card.materialNivel(level);
	var f = px * Card.FACE_INSET, side = px - 2 * f, r = px * Card.CORNER_RADIUS, lw = Math.max(px * 0.006, 1);
	var fondo = lienzoCarta(px), g = fondo.getContext("2d");
	var grad = g.createLinearGradient(0, f, 0, f + side);
	grad.addColorStop(0, col.a);
	grad.addColorStop(1, col.b);
	g.beginPath(); Card.trazoRedondo(g, f, f, side, r);
	g.fillStyle = grad;
	g.fill();
	g.lineWidth = lw;
	g.strokeStyle = col.linea;
	g.beginPath(); Card.trazoRedondo(g, f + px * 0.04, f + px * 0.04, side - px * 0.08, r * 0.8);
	g.stroke();

	var marco = lienzoCarta(px), m = marco.getContext("2d");
	var t = px * (0.030 + 0.004 * level), banda = px * 0.026;
	var met = m.createLinearGradient(f, f, f + side, f + side);
	met.addColorStop(0, mat.a); met.addColorStop(0.3, mat.b); met.addColorStop(0.55, mat.c); met.addColorStop(0.8, mat.b); met.addColorStop(1, mat.a);
	Card.anilloPath(m, f, side, r, 0, t);
	m.fillStyle = met;
	m.fill("evenodd");
	Card.anilloPath(m, f, side, r, t, t + banda);   // owner-colored band just inside the metal
	m.fillStyle = col.banda;
	m.fill("evenodd");
	m.lineWidth = lw;
	m.strokeStyle = mat.filo ? mat.filo : "rgba(255, 255, 255, 0.45)";   // outer edge: light
	m.beginPath(); Card.trazoRedondo(m, f + lw / 2, f + lw / 2, side - lw, r);
	m.stroke();
	m.strokeStyle = "rgba(0, 0, 0, 0.55)";   // inner edge of the metal: dark
	m.beginPath(); Card.trazoRedondo(m, f + t, f + t, side - 2 * t, r - t);
	m.stroke();
	if (mat.filo) {   // obsidian: golden line in the middle of the border
		m.lineWidth = Math.max(px * 0.007, 1);
		m.strokeStyle = mat.filo;
		m.beginPath(); Card.trazoRedondo(m, f + t / 2, f + t / 2, side - t, r - t / 2);
		m.stroke();
	}
	if (Game.Adornos) Game.Adornos.borde(m, f, side, r, t);   // el comprado en la Aventura, encima del metal; debajo quedan la banda del dueño y los remaches del nivel
	// rivets: as many as the level, centered on the lower border
	var rr = px * 0.0105, sp = px * 0.045, ry = f + side - t / 2, x0 = px / 2 - sp * (level - 1) / 2;
	for (var i = 0; i < level; i++) {
		var rx = x0 + sp * i, rg = m.createRadialGradient(rx - rr * 0.3, ry - rr * 0.3, rr * 0.1, rx, ry, rr);
		rg.addColorStop(0, mat.filo ? mat.filo : "#ffffff");
		rg.addColorStop(1, mat.filo ? "#7a5a1a" : mat.c);
		m.beginPath(); m.arc(rx, ry, rr, 0, Math.PI * 2);
		m.fillStyle = rg;
		m.fill();
		m.lineWidth = Math.max(px * 0.003, 0.5);
		m.strokeStyle = "rgba(0, 0, 0, 0.6)";
		m.stroke();
	}
	c = {fondo: fondo, marco: marco};
	Card._cache[key] = c;
	Card._cacheN++;
	return c;
};

/**
 * Updates the card animations by a delta interval.
 * @param {int} delta the delta interval since the last call
 */
Card.update = function(delta) {
	if (Card.isColorChange || Card.isCardPlaying) {
		Card.animationProgress -= delta / 300;
		if (Card.animationProgress <= 0) {
			Card.isColorChange = false;
			Card.isCardPlaying = false;
		}
	}
}

Card.prototype = {
	constructor: Card,

	/**
	 * Returns the file name of the card's own image: its img/cards/####-Nombre.png (Game.CARD_IMAGES), or the default image.
	 * @return {string} the file name
	 */
	getOwnFileName: function() {
		return Game.getCardImageFile(this.id);
	},

	/**
	 * Returns the file name of the image to draw: the card's own image if it
	 * was loaded, otherwise the default image (0.png).
	 * @return {string} the file name
	 */
	getFileName: function() {
		return Game.DEFAULT_CARD_IMAGE;   // the sprite always uses the default image; the own illustration is drawn on top (Game.Image.cardArt)
	},

	/**
	 * Loads the image sprite (if not already loaded).
	 */
	loadImage: function() {
		if (this.img === undefined) {
			this.img = new jaws.Sprite({image: this.getFileName()});
			this.resize();
		}
	},

	/**
	 * Resizes the image sprite.
	 */
	resize: function() {
		if (this.img !== undefined)
			this.img.setScale(Game.CARD_LENGTH / 256);
	},

	/**
	 * Draws the card at a location.
	 * @param {float} x the x coordinate
	 * @param {float} y the y coordinate
	 * @param {float} fixedScale optional: draw it at this size (in card lengths), without animations
	 *                           (used for the graveyard and "Destierro" piles)
	 * @param {float} baseScale optional: size of the card (in card lengths) that the animations multiply
	 * @param {bool} giro optional: true = draw it turned 180 degrees, false = upright; by default (undefined) a card ON THE BOARD
	 *                    with orientacion 180 (placed by the red player, ORIENTACION_POR_DUENO) is turned and any other is upright
	 */
	draw: function(x, y, fixedScale, baseScale, giro) {
		this.loadImage();
		var fixed = (fixedScale !== undefined && fixedScale !== null);
		if (giro === undefined)
			giro = (!fixed && this.position >= 0) && ((this.orientacion === 180) !== Game.tableroGirado());

		// card placing: calculate scale (baseScale: cards in the hand are smaller, see Game.HAND_CARD_SCALE)
		var scale = 1;
		if (fixed)
			scale = fixedScale;
		else if (Card.isCardPlaying && this.oldHandIndex != -1)
			scale += (Card.animationProgress <= 1) ? Card.animationProgress / 3 : (2 - Card.animationProgress) / 3;
		else
			this.oldHandIndex = -1;
		if (!fixed && baseScale !== undefined)
			scale *= baseScale;

		// capture: the card turns over (3D flip around its vertical axis) and shows the new color from the middle
		// of the turn on; it rises a little while it turns
		var flipping = (!fixed && Card.isColorChange && this.isNewColor);
		var ctx = jaws.context, length0 = Game.CARD_LENGTH * scale, turn = 0;
		if (giro) {
			// fixed orientation of the red player's cards: the whole card (frame, values, element, mana) turned 180 degrees around its center
			ctx.save();
			ctx.translate(x + length0 / 2, y + length0 / 2);
			ctx.rotate(Math.PI);
			ctx.translate(-(x + length0 / 2), -(y + length0 / 2));
		}
		if (flipping) {
			var p = Math.min(Math.max(1 - Card.animationProgress / 2, 0), 1);
			turn = p;
			var sx = Math.max(Math.abs(Math.cos(Math.PI * p)), 0.02);
			var lift = 1 + 0.12 * Math.sin(Math.PI * p);
			ctx.save();
			ctx.translate(x + length0 / 2, y + length0 / 2);
			ctx.scale(sx * lift, lift);
			ctx.translate(-(x + length0 / 2), -(y + length0 / 2));
		}

		// rounded card: soft shadow below, then everything on the face is clipped to the rounded shape
		var inset = length0 * Card.FACE_INSET, side = length0 - inset * 2, radius = length0 * Card.CORNER_RADIUS;
		var fx = x + inset, fy = y + inset;
		ctx.save();
		if (!fixed || fixedScale > 0.5) {
			ctx.save();
			ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
			ctx.shadowBlur = length0 * 0.06;
			ctx.shadowOffsetY = length0 * 0.025;
			Card.facePath(ctx, fx, fy, side, radius);
			ctx.fillStyle = "#000";
			ctx.fill();
			ctx.restore();
		}
		Card.facePath(ctx, fx, fy, side, radius);
		ctx.clip();

		// draw background color (during the flip: the old color until the card is edge-on, then the new one)
		var shownOwner = (flipping && turn < 0.5) ? !this.owner : this.owner;
		var cara = Card.cara(shownOwner, this.level, length0);   // fondo y marco dibujados por código, en cache por tamaño
		ctx.drawImage(cara.fondo, x, y, length0, length0);
		if (!fixed && !flipping)
			this.isNewColor = false;

		// draw image: its own illustration once loaded (on demand, Game.Image.cardArt), else the default one
		if (Card.arteActivo()) {
			var art = Game.Image.cardArt(this.getOwnFileName()), lado = length0 * Card.ARTE_ESCALA, hueco = (length0 - lado) / 2;
			if (art)
				ctx.drawImage(art, x + hueco, y + hueco, lado, lado);
			else
				this.img.drawScaledAt(x + hueco, y + hueco, scale * Card.ARTE_ESCALA);
		}

		// frame that matches the card level (1 to MAX_LEVEL), over the illustration
		ctx.drawImage(cara.marco, x, y, length0, length0);

		// la costura dorada de una carta que estuvo rota (js/juego/costura.js): debajo de los números
		if (Card.cosida(this))
			this.drawCostura(ctx, x, y, length0);

		// values: one in the center of each side, clockwise (top, right, bottom, left), each in a small dark rhombus
		// (the whole card turns with `giro`, so a turned card shows its values upside down: they point at the rival)
		this.drawValores(ctx, x, y, length0, this.shownRanks(), Card.materialNivel(this.level));

		// draw element
		if (this.element != Game.Element.NEUTRAL) {
			var e = Game.Element.firstFrame[this.element];
			e.drawScaledAt(x + (Game.CARD_LENGTH * scale * 0.94) - (e.width * scale),
					y + (Game.CARD_LENGTH * scale * 0.05), scale);
		}

		// draw the mana value (top left corner of the card)
		this.drawMana(x, y, scale);

		// soft edge: a light inner rim and a thin dark outline, like the edge of a real card
		var rim = ctx.createLinearGradient(fx, fy, fx + side, fy + side);
		rim.addColorStop(0, "rgba(255, 255, 255, 0.55)");
		rim.addColorStop(0.5, "rgba(255, 255, 255, 0.15)");
		rim.addColorStop(1, "rgba(255, 255, 255, 0.35)");
		ctx.lineWidth = Math.max(length0 * 0.022, 1.5);
		ctx.strokeStyle = rim;
		Card.facePath(ctx, fx, fy, side, radius);
		ctx.stroke();
		if (this.rareza >= 2 && (!fixed || Card._vistaPrevia) && Card.foilActivo())   // foil de rareza (solo estético), dentro del recorte de la cara
			this.drawFoil(ctx, x, y, length0, fx, fy, side, radius);
		if ((this.protected || this.soloProtected) && !fixed)   // FIRST_CARD_PROTECTED o SOLO_PROTECTION: mismo indicador
			this.drawProtected(x, y, length0, fx, fy, side, radius);
		ctx.restore();   // end of the clip
		ctx.lineWidth = Math.max(length0 * 0.006, 1);
		ctx.strokeStyle = "rgba(10, 10, 20, 0.7)";
		Card.facePath(ctx, fx, fy, side, radius);
		ctx.stroke();

		if (flipping) {
			// light on the face: it darkens when it turns away and shines when it comes back
			var shade = Math.abs(Math.cos(Math.PI * turn));
			Card.facePath(ctx, fx, fy, side, radius);
			ctx.fillStyle = "rgba(0, 0, 0, " + (0.45 * (1 - shade)) + ")";
			ctx.fill();
			if (turn > 0.5) {
				ctx.globalCompositeOperation = "lighter";
				ctx.fillStyle = "rgba(255, 255, 255, " + (0.35 * (1 - shade)) + ")";
				ctx.fill();
			}
			ctx.restore();
		}
		if (giro)
			ctx.restore();
	},

	/** Costura dorada, de lado a lado, por donde se partió (Game.Costura.LINEA): hilo fino y puntadas. Solo es dibujo. */
	drawCostura: function(ctx, x, y, L) {
		var l = Game.Costura.LINEA, i, k, a, b, dx, dy, d, px, py;
		var hilo = function(ancho, color) {
			ctx.lineWidth = Math.max(L * ancho, 1);
			ctx.strokeStyle = color;
			ctx.beginPath();
			for (i = 0; i < l.length; i++) ctx[i ? "lineTo" : "moveTo"](x + L * l[i][0] / 100, y + L * l[i][1] / 100);
			ctx.stroke();
		};
		ctx.save();
		ctx.lineJoin = ctx.lineCap = "round";
		hilo(0.022, "rgba(50, 26, 4, 0.5)");
		hilo(0.011, "#e8b64a");
		hilo(0.004, "#fff0b8");
		ctx.lineWidth = Math.max(L * 0.007, 1);
		ctx.strokeStyle = "#f4c95a";
		ctx.beginPath();
		for (i = 1; i < l.length; i++) {
			a = l[i - 1]; b = l[i]; dx = b[0] - a[0]; dy = b[1] - a[1]; d = Math.sqrt(dx * dx + dy * dy);
			for (k = 4; k < d; k += 9) {
				px = a[0] + dx * k / d; py = a[1] + dy * k / d;
				ctx.moveTo(x + L * (px - dy / d * 2.4) / 100, y + L * (py + dx / d * 2.4) / 100);
				ctx.lineTo(x + L * (px + dy / d * 2.4) / 100, y + L * (py - dx / d * 2.4) / 100);
			}
		}
		ctx.stroke();
		ctx.restore();
	},

	/**
	 * FOIL de rareza (estético, sobrio; escala revisada el 11-dic-2026): 2 Poco común = brillo plateado suave en el borde; 3 Infrecuente = borde + franja plateada tenue; 4 Rara = franja de luz diagonal que cruza despacio; 5 Muy rara = franja algo más intensa + tinte
	 * iridiscente sutil. Es lo máximo que se ve (Game.rarezaVisible). Solo gradientes con alpha baja ('lighter'/'overlay'), sin getImageData
	 * y sin caché (la cara cacheada no lleva foil). Con REDUCED_FX queda estático (sin brasas ni destellos). Se dibuja DENTRO del recorte de la cara.
	 */
	drawFoil: function(ctx, x, y, L, fx, fy, side, radius) {
		var r = this.rareza, quieto = !!(Game.settings && Game.settings.REDUCED_FX), t = quieto ? 2600 : Date.now(), s = side, i;
		var cl = function(v) { return Math.min(Math.max(v, 0), 1); };
		Card.foilDibujos++;
		ctx.save();
		ctx.globalCompositeOperation = "lighter";
		// franja diagonal que cruza la carta (ciclo de 5,2 s; entre pasada y pasada no se ve)
		if (r <= 3) {   // borde plateado que respira despacio (2 y 3)
			var br = ctx.createLinearGradient(fx, fy, fx + s, fy + s), pu = quieto ? 1 : 0.75 + 0.25 * Math.sin(t / 1300);
			br.addColorStop(0, 'rgba(225, 235, 255, ' + (0.42 * pu) + ')');
			br.addColorStop(0.5, 'rgba(225, 235, 255, ' + (0.12 * pu) + ')');
			br.addColorStop(1, 'rgba(225, 235, 255, ' + (0.42 * pu) + ')');
			ctx.strokeStyle = br;
			ctx.lineWidth = L * 0.03;
			Card.facePath(ctx, fx, fy, s, radius);
			ctx.stroke();
		}
		if (r === 2) { ctx.restore(); return; }
		var p = ((t % 5200) / 5200) * 1.7 - 0.35, w = 0.13, a = [0, 0, 0, 0.09, 0.15, 0.17, 0.19, 0.2][r], tono = (r === 3) ? '225, 235, 255' : '255, 244, 214';   // índice = rareza 0-7
		var g = ctx.createLinearGradient(fx, fy, fx + s, fy + s);
		g.addColorStop(cl(p - w), "rgba(" + tono + ", 0)");
		g.addColorStop(cl(p), "rgba(" + tono + ", " + a + ")");
		g.addColorStop(cl(p + w), "rgba(" + tono + ", 0)");
		ctx.fillStyle = g;
		Card.facePath(ctx, fx, fy, s, radius);
		ctx.fill();
		if (r >= 5) {   // tinte iridiscente: bandas de color suaves que se desplazan lentamente
			var q = quieto ? 0.5 : 0.5 + 0.5 * Math.sin(t / 2600), k = [0, 0, 0, 0, 0, 0.4, 0.42, 0.46][r];
			var ir = ctx.createLinearGradient(fx + s * (q - 1), fy + s, fx + s * q, fy);
			ir.addColorStop(0, "rgba(90, 170, 255, " + k + ")");
			ir.addColorStop(0.33, "rgba(190, 120, 255, " + k + ")");
			ir.addColorStop(0.66, "rgba(255, 190, 110, " + k + ")");
			ir.addColorStop(1, "rgba(110, 230, 190, " + k + ")");
			ctx.globalCompositeOperation = "overlay";
			ctx.fillStyle = ir;
			Card.facePath(ctx, fx, fy, s, radius);
			ctx.fill();
			ctx.globalCompositeOperation = "lighter";
		}
		if (r >= 6) {   // destello que recorre el marco
			var p2 = (((t + 2100) % 4400) / 4400) * 1.7 - 0.35, a2 = (r === 7) ? 0.55 : 0.4;
			var gm = ctx.createLinearGradient(fx, fy + s, fx + s, fy);
			gm.addColorStop(cl(p2 - 0.16), "rgba(255, 226, 160, 0)");
			gm.addColorStop(cl(p2), "rgba(255, 226, 160, " + a2 + ")");
			gm.addColorStop(cl(p2 + 0.16), "rgba(255, 226, 160, 0)");
			ctx.strokeStyle = gm;
			ctx.lineWidth = L * 0.04;
			Card.facePath(ctx, fx, fy, s, radius);
			ctx.stroke();
		}
		if (r === 7 && !quieto) {   // brasas doradas muy discretas en el borde y un destello ocasional
			for (i = 0; i < 6; i++) {
				var u = ((t / 4200) + i * 0.167) % 1, lado = i % 3, ex, ey;
				if (lado === 0) { ex = fx + s * (0.1 + 0.8 * ((i * 0.381 + 0.17) % 1)); ey = fy + s * (0.98 - u * 0.22); }
				else { ex = fx + s * (lado === 1 ? 0.03 : 0.97); ey = fy + s * (0.92 - u * 0.5); }
				ctx.fillStyle = "rgba(255, 200, 96, " + (0.75 * Math.sin(Math.PI * u)) + ")";
				ctx.beginPath(); ctx.arc(ex, ey, Math.max(L * 0.007, 0.8), 0, Math.PI * 2); ctx.fill();
			}
			var f = (t % 7000) / 7000;
			if (f < 0.07) {
				ctx.fillStyle = "rgba(255, 236, 190, " + (0.14 * Math.sin(Math.PI * f / 0.07)) + ")";
				Card.facePath(ctx, fx, fy, s, radius);
				ctx.fill();
			}
		}
		ctx.restore();
	},

	/**
	 * The 4 values, each in the center of its side over a soft dark shadow (no border; 10-dic-2026: the rhombus with a metal edge looked too busy).
	 * The first player's bonus (if any) shows the raised value in gold over a glow. 10 = "X"; 6 and 9 are underlined.
	 * @param {array} shown the 4 values to show (see shownRanks)
	 */
	drawValores: function(ctx, x, y, L, shown, mat) {
		var d = L * 0.082, fs = L * Card.VALOR_FONT, sideY = (this.position >= 0) ? 0.5 : Card.SIDE_RANK_Y;
		var cxs = [x + L * 0.5, x + L * 0.875, x + L * 0.5, x + L * 0.125];
		var cys = [y + L * 0.125, y + L * sideY, y + L * 0.855, y + L * sideY];
		ctx.save();
		ctx.font = "bold " + fs + "px " + Card.VALOR_FUENTE;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.lineJoin = "round";
		for (var k = 0; k < 4; k++) {
			var cx = cxs[k], cy = cys[k], v = shown[k], up = (v != this.ranks[k]);
			if (up) {
				var gr = d * 1.7, glow = ctx.createRadialGradient(cx, cy, d * 0.2, cx, cy, gr);
				glow.addColorStop(0, "rgba(255, 215, 90, 0.8)");
				glow.addColorStop(1, "rgba(255, 215, 90, 0)");
				ctx.fillStyle = glow;
				ctx.fillRect(cx - gr, cy - gr, gr * 2, gr * 2);
			}
			// sombra suave detrás del dígito (sin borde): legible sobre la ilustración sin recargar la carta
			var sr = d * 1.05, sombra = ctx.createRadialGradient(cx, cy, 0, cx, cy, sr);
			sombra.addColorStop(0, "rgba(10, 8, 6, 0.55)");
			sombra.addColorStop(0.6, "rgba(10, 8, 6, 0.35)");
			sombra.addColorStop(1, "rgba(10, 8, 6, 0)");
			ctx.fillStyle = sombra;
			ctx.fillRect(cx - sr, cy - sr, sr * 2, sr * 2);
			var t = (v >= 10) ? "X" : String(v), ty = cy + fs * 0.04;
			ctx.lineWidth = Math.max(fs * 0.12, 1);
			ctx.strokeStyle = "rgba(0, 0, 0, 0.7)";
			ctx.strokeText(t, cx, ty);
			ctx.fillStyle = up ? "#ffd95a" : "#f1e6c8";
			ctx.fillText(t, cx, ty);
			if (v == 6 || v == 9) {   // 6 and 9 look alike upside down: a thin line under the digit (it turns with the card)
				var uh = Math.max(fs * 0.07, 1), uw = fs * 0.42;
				ctx.fillRect(cx - uw / 2, cy + fs * 0.42, uw, uh);
			}
		}
		ctx.restore();
	},

	/** Vuelve a dibujar los números y el coste de una carta en reposo en el tablero, encima de la luz de los Nexos (23-dic-2026: que se lean). */
	numerosEncima: function() {
		if (this.position < 0 || (Card.isColorChange && this.isNewColor) || (Card.isCardPlaying && this.oldHandIndex != -1) || Game.FX.squash(this.position) !== null) return;
		var ctx = jaws.context, L = Game.CARD_LENGTH, cx = Game.cellX(this.position), cy = Game.cellY(this.position), x = cx - L / 2, y = cy - L / 2;
		ctx.save();
		if ((this.orientacion === 180) !== Game.tableroGirado()) { ctx.translate(cx, cy); ctx.rotate(Math.PI); ctx.translate(-cx, -cy); }
		this.drawValores(ctx, x, y, L, this.shownRanks(), Card.materialNivel(this.level));
		this.drawMana(x, y, 1);
		ctx.restore();
	},

	/**
	 * The 4 values to draw: the printed ranks plus the first player's bonus (this.firstBonus), capped like
	 * Engine.captureDetails (FIRST_PLAYER_CARD_BONUS_CAP; the bonus never lowers a value) and at 10 (the last symbol).
	 * The printed values (this.ranks) never change: mana, HUMILLACION and DOMINIO use them.
	 * @return {array} the 4 values to show [top, right, bottom, left]
	 */
	shownRanks: function() {
		var b = this.firstBonus || 0;
		if (!b)
			return this.ranks;
		var cap = Engine.rule(Game, "FIRST_PLAYER_CARD_BONUS_CAP");
		var out = [];
		for (var i = 0; i < 4; i++) {
			var r = this.ranks[i], t = r + b;
			if (cap !== null && cap !== undefined)
				t = Math.min(t, Math.max(cap, r));
			out.push(Math.max(Math.min(t, 10), r));
		}
		return out;
	},

	/**
	 * FIRST_CARD_PROTECTED: subtle "protected" indicator (the first card of the game cannot be captured on the rival's next turn): a pale blue
	 * glow on the inner edge of the frame that breathes slowly, and a small shield at the bottom right corner. Drawn inside the face clip.
	 */
	drawProtected: function(x, y, length0, fx, fy, side, radius) {
		var ctx = jaws.context, pulse = 0.5 + 0.5 * Math.sin(Date.now() / 450);
		ctx.save();
		ctx.lineWidth = length0 * 0.05;
		ctx.strokeStyle = "rgba(140, 205, 255, " + (0.38 + 0.22 * pulse) + ")";
		ctx.shadowColor = "rgba(120, 200, 255, 0.9)";
		ctx.shadowBlur = length0 * 0.05;
		Card.facePath(ctx, fx, fy, side, radius);
		ctx.stroke();
		ctx.restore();
		// shield: small, bottom right
		var w = length0 * 0.1, h = length0 * 0.115, cx = x + length0 * 0.87, top = y + length0 * 0.8;
		ctx.save();
		ctx.beginPath();
		ctx.moveTo(cx - w / 2, top);
		ctx.lineTo(cx + w / 2, top);
		ctx.lineTo(cx + w / 2, top + h * 0.5);
		ctx.quadraticCurveTo(cx + w / 2, top + h * 0.85, cx, top + h);
		ctx.quadraticCurveTo(cx - w / 2, top + h * 0.85, cx - w / 2, top + h * 0.5);
		ctx.closePath();
		ctx.fillStyle = "rgba(40, 90, 150, 0.8)";
		ctx.fill();
		ctx.lineWidth = Math.max(length0 * 0.012, 1);
		ctx.strokeStyle = "rgba(190, 230, 255, " + (0.75 + 0.2 * pulse) + ")";
		ctx.stroke();
		ctx.restore();
	},

	/**
	 * Draws the mana value in a round badge at the top left corner of the card.
	 * @param {float} x the x coordinate of the card (top left)
	 * @param {float} y the y coordinate of the card (top left)
	 * @param {float} scale the card scale
	 */
	drawMana: function(x, y, scale) {
		var ctx = jaws.context;
		var length = Game.CARD_LENGTH * scale;
		var r = length * 0.085;
		var cx = x + (length * Card.EDGE_MARGIN) + r;
		var cy = y + (length * Card.EDGE_MARGIN) + r;
		var text = String(this.mana);

		ctx.save();
		ctx.beginPath();
		ctx.arc(cx, cy, r, 0, Math.PI * 2);
		var gradient = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r);
		// (help, menu) red when the player cannot pay the card, or paying it would leave them with no mana (and lose)
		var manaNow = (this.owner === Game.PLAYER) ? Game.playerManaNow : Game.opponentManaNow;
		var lethal = (Game.settings.HELP_MANA === true && this.position === -1 && manaNow !== undefined && this.mana >= manaNow);
		gradient.addColorStop(0, lethal ? "#ff8a80" : "#7fb2ff");
		gradient.addColorStop(1, lethal ? "#b3261e" : "#1f4fa8");
		ctx.fillStyle = gradient;
		ctx.fill();
		ctx.lineWidth = Math.max(length * 0.012, 1);
		ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
		ctx.stroke();

		// the font shrinks for numbers with more digits
		var fontSize = r * ((text.length <= 1) ? 1.35 : (text.length == 2) ? 1.1 : 0.85);
		ctx.fillStyle = "#FFFFFF";
		ctx.font = "bold " + fontSize + "px 'Open Sans Light', sans-serif";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText(text, cx, cy + (r * 0.04));
		ctx.restore();
	},

	/**
	 * Draws the card centered at a location.
	 * @param {float} x the center x coordinate
	 * @param {float} y the center y coordinate
	 */
	drawCentered: function(x, y) {
		this.loadImage();

		this.draw(x - (this.img.width / 2), y - (this.img.height / 2));
	},

	/**
	 * Draws the card at its position on the board.
	 */
	drawOnBoard: function() {
		var x = Game.cellX(this.position);
		var y = Game.cellY(this.position);

		// card placing animation
		if (Card.isCardPlaying && this.oldHandIndex != -1) {
			if (Card.animationProgress >= 1) {
				// it rises from its place in the hand (0.75 screens for each unit of progress)
				this.drawInHand(this.oldHandIndex, true, this.oldHandLength, -0.75 * (2 - Card.animationProgress) * jaws.height);
				return;
			} else
				y -= Card.animationProgress * jaws.height;
		}

		this.drawCentered(x, y);
	},

	/**
	 * Draws the card at a position in the owner's hand.
	 * @param {float} pos the position in the hand [0, len - 1]
	 * @param {bool} selected true if the card is currently selected
	 * @param {int} len the number of cards in the hand (see Game.handPos)
	 * @param {float} dy optional: vertical displacement in pixels (the card that rises when it is played)
	 */
	drawInHand: function(pos, selected, len, dy) {
		var p = Game.handPos(this.owner, pos, len, selected), x = p.x, posY = p.y + (dy || 0);
		var hs = Game.handEscala(this.owner);  // the cards in the hand are smaller than on the board (a bit bigger in a hand pile)

		if (Game.isHandVisible(this.owner))
			this.drawHandCard(x, posY, hs);
		else {
			// draw card back (potentially scaled)
			if (Card.isCardPlaying && this.oldHandIndex != -1 && Card.animationProgress > 1)
				Card.drawBack(x, posY, hs * (1 + ((2 - Card.animationProgress) / 3)));
			else
				Card.drawBack(x, posY, hs);
		}
	},

	/**
	 * Draws a card of a hand centered at a location, at the size of the hand cards.
	 * @param {float} x the center x coordinate
	 * @param {float} y the center y coordinate
	 * @param {float} hs the size of the hand cards (in card lengths)
	 */
	drawHandCard: function(x, y, hs) {
		this.loadImage();
		var half = Game.CARD_LENGTH * hs / 2;
		// the red player's cards are placed turned 180 degrees (ORIENTACION_POR_DUENO): their visible hand is shown that way too
		this.draw(x - half, y - half, null, hs, (Engine.orientacionDe(Game, this.owner) === 180) !== Game.tableroGirado());
	},

	/**
	 * Plays the card at a position and initiates the animation.
	 * @param {int} position the board position
	 * @param {int} index the hand position of the card
	 */
	playAtPosition: function(position, index, handLength) {
		this.position = position;
		this.oldHandIndex = index;
		this.oldHandLength = handLength;

		Card.isCardPlaying = true;
		Card.animationProgress = 2;
	},

	/**
	 * Returns whether or not this card's placement is currently being animated.
	 * @return {bool} true if currently playing
	 */
	isPlaying: function() {
		return (Card.isCardPlaying && this.oldHandIndex != -1);
	}
}
