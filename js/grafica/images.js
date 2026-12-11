"use strict";

/*Game images*/
Game.Image = {
	/** Card-related images. */
	CARD_BACK: undefined,

	/** Cursor image (static; backup when the animation is not available or REDUCED_FX is on). */
	CURSOR: undefined,
	/** Animated cursor: one sprite per frame of img/cursor-anim.png (strip of 190x110 frames, same anchor as CURSOR); undefined if it did not load. */
	CURSOR_FRAMES: undefined,

	/** TRIKA messages (img/special.png: 7 frames of 1024x256): Línea!, Super! (capture combo), Sacrificio!,
	 *  Lleno! (full board), Plus! (Línea Plus), Elemental! and Combo! (several bonuses in one play). */
	SPECIAL_LINE: undefined,
	SPECIAL_SUPER: undefined,
	SPECIAL_SACRIFICE: undefined,
	SPECIAL_FULL: undefined,
	SPECIAL_PLUS: undefined,
	SPECIAL_ELEMENTAL: undefined,
	SPECIAL_COMBO: undefined,

	/** Hojas de los textos de los bonos (img/bonus-text.png) y de los números (img/bonus-num.png); ver Game.BONUS_ATLAS. */
	BONUS_TEXT_SHEET: undefined,
	BONUS_NUM_SHEET: undefined,

	/*Adds all assets.*/
	addAssets: function() {
		var files = [
			"card-back", "element",
			"special", "crystal", "orb", "portal", "cursor", "cursor-anim","bonus-text", "bonus-num"
		];
		for (var i = 0, len = files.length; i < len; i++)
			jaws.assets.add("img/" + files[i] + ".png");

		// default card image (fondo, marco, valores y resultado se dibujan por código: js/grafica/card.js)
		jaws.assets.add(Game.DEFAULT_CARD_IMAGE);
	},

	/**
	 * Card illustrations loaded ON DEMAND (21-nov-2026): only the ones of the cards in play (the two decks of the current game, see
	 * Game.Image.preloadCardArt in restart), not the whole img/cards folder (688+ files, ~93 MB). Native Image objects, outside jaws:
	 * Card.draw uses Game.Image.cardArt(file) and, until it has loaded (or if it fails), the default image (DEFAULT_CARD_IMAGE, a jaws asset).
	 */
	artCache: {},

	/** Starts loading an illustration (once); when it arrives the screen is redrawn. */
	requestCardArt: function(file) {
		if (!file || file === Game.DEFAULT_CARD_IMAGE || Game.Image.artCache[file]) return;
		var entry = {img: new Image(), ok: false};
		Game.Image.artCache[file] = entry;
		entry.img.onload = function() { entry.ok = true; Game.needsRender = true; };
		entry.img.onerror = function() { entry.ok = false; entry.failed = true; };
		entry.img.src = file;
	},

	/** The loaded image of an illustration, or null (not loaded yet, failed or default image); asks for it if needed. */
	cardArt: function(file) {
		var e = Game.Image.artCache[file];
		if (!e) { Game.Image.requestCardArt(file); return null; }
		return e.ok ? e.img : null;
	},

	/** Requests the illustrations of a list of cards (data or Card objects with id); returns how many are new requests. */
	preloadCardArt: function(cards) {
		var n = 0;
		for (var i = 0; i < cards.length; i++) {
			var file = Game.getCardImageFile(cards[i].id);
			if (file !== Game.DEFAULT_CARD_IMAGE && !Game.Image.artCache[file]) { Game.Image.requestCardArt(file); n++; }
		}
		return n;
	},

	/*Initializes all game images*/
	setup: function() {
		// card-related
		Game.Image.CARD_BACK = new jaws.Sprite({image: "img/card-back.png"});

		// cursor
		Game.Image.CURSOR = new jaws.Sprite({image: "img/cursor.png"});
		if (jaws.assets.isLoaded("img/cursor-anim.png")) {
			var curAnim = new jaws.SpriteSheet({image: "img/cursor-anim.png", frame_size: [190, 110]});
			Game.Image.CURSOR_FRAMES = [];
			for (var i = 0; i < curAnim.frames.length; i++) {
				Game.Image.CURSOR_FRAMES[i] = new jaws.Sprite({});
				Game.Image.CURSOR_FRAMES[i].setImage(curAnim.frames[i]);
			}
		}

		// element animations
		var ele = new jaws.Animation({sprite_sheet: "img/element.png",
			frame_size: [Game.Element.FRAME_SIZE, Game.Element.FRAME_SIZE],
			frame_duration: Game.Element.FRAME_TIME});
		// the image has FRAMES frames per element, in the order of IMAGE_ORDER
		Game.Element.anim = [undefined];
		for (var i = 1; i < 9; i++) {
			var row = Game.Element.getImageRow(i);
			Game.Element.anim[i] = ele.slice(row * Game.Element.FRAMES, (row + 1) * Game.Element.FRAMES);
		}
		for (var i = 1; i < 9; i++) {
			Game.Element.sprite[i] = new jaws.Sprite({});
			Game.Element.sprite[i].setImage(Game.Element.anim[i].next());
			Game.Element.firstFrame[i] = new jaws.Sprite({});
			Game.Element.firstFrame[i].setImage(Game.Element.anim[i].currentFrame());
		}

		// special rules
		var special = new jaws.SpriteSheet({image: "img/special.png", frame_size: [1024, 256] });
		Game.Image.SPECIAL_LINE = new jaws.Sprite({});
		Game.Image.SPECIAL_LINE.setImage(special.frames[0]);
		Game.Image.SPECIAL_SUPER = new jaws.Sprite({});
		Game.Image.SPECIAL_SUPER.setImage(special.frames[1]);
		Game.Image.SPECIAL_SACRIFICE = new jaws.Sprite({});
		Game.Image.SPECIAL_SACRIFICE.setImage(special.frames[2]);
		Game.Image.SPECIAL_FULL = new jaws.Sprite({});
		Game.Image.SPECIAL_FULL.setImage(special.frames[3]);
		Game.Image.SPECIAL_PLUS = new jaws.Sprite({});
		Game.Image.SPECIAL_PLUS.setImage(special.frames[4]);
		Game.Image.SPECIAL_ELEMENTAL = new jaws.Sprite({});
		Game.Image.SPECIAL_ELEMENTAL.setImage(special.frames[5]);
		Game.Image.SPECIAL_COMBO = new jaws.Sprite({});
		Game.Image.SPECIAL_COMBO.setImage(special.frames[6]);

		// textos de los bonos y números "+N" (hojas de tools/arte/textos_bonos.py; js/grafica/fx.js recorta cuadros con drawImage)
		Game.Image.BONUS_TEXT_SHEET = jaws.assets.get("img/bonus-text.png");
		Game.Image.BONUS_NUM_SHEET = jaws.assets.get("img/bonus-num.png");

		// "Destierro" portal (black hole)
		var portal = new jaws.SpriteSheet({image: "img/portal.png",
			frame_size: [Game.Portal.FRAME_SIZE, Game.Portal.FRAME_SIZE]});
		for (var i = 0; i < portal.frames.length; i++) {
			Game.Portal.sprites[i] = new jaws.Sprite({});
			Game.Portal.sprites[i].setImage(portal.frames[i]);
		}

		// crystal (chooses who starts) and orb (player in turn) animations
		var crystal = new jaws.SpriteSheet({image: "img/crystal.png",
			frame_size: [Game.Crystal.FRAME_SIZE, Game.Crystal.FRAME_SIZE]});
		for (var i = 0; i < crystal.frames.length; i++) {
			Game.Crystal.sprites[i] = new jaws.Sprite({});
			Game.Crystal.sprites[i].setImage(crystal.frames[i]);
		}
		var orb = new jaws.SpriteSheet({image: "img/orb.png",
			frame_size: [Game.Orb.FRAME_SIZE, Game.Orb.FRAME_SIZE]});
		for (var i = 0; i < Game.Orb.FRAMES; i++) {
			Game.Orb.player[i] = new jaws.Sprite({});
			Game.Orb.player[i].setImage(orb.frames[i]);
			Game.Orb.opponent[i] = new jaws.Sprite({});
			Game.Orb.opponent[i].setImage(orb.frames[Game.Orb.FRAMES + i]);
		}
		// resize images
		Game.Image.resize();
	},

	/*Resizes all game images.*/
	resize: function() {
		var baseScale = Game.CARD_LENGTH / 256;

		// card-related
		Game.Image.CARD_BACK.setScale(baseScale);
		if (typeof Card !== "undefined" && Card.vaciarCache) Card.vaciarCache();   // fondo y marco de las cartas (cache por tamaño)

		// cursor
		Game.Image.CURSOR.setScale(baseScale / 2.25);
		if (Game.Image.CURSOR_FRAMES !== undefined) {
			for (var i = 0; i < Game.Image.CURSOR_FRAMES.length; i++)
				Game.Image.CURSOR_FRAMES[i].setScale(baseScale / 2.25);
		}

		// element animations
		var elementScale = Game.CARD_LENGTH * Game.Element.DRAW_SIZE / Game.Element.FRAME_SIZE;
		for (var i = 1; i < 9; i++) {
			Game.Element.sprite[i].setScale(elementScale);
			Game.Element.firstFrame[i].setScale(elementScale);
		}

		// special rules
		Game.Image.SPECIAL_LINE.setScale(baseScale);
		Game.Image.SPECIAL_SUPER.setScale(baseScale);
		Game.Image.SPECIAL_SACRIFICE.setScale(baseScale);
		Game.Image.SPECIAL_FULL.setScale(baseScale);
		Game.Image.SPECIAL_PLUS.setScale(baseScale);
		Game.Image.SPECIAL_ELEMENTAL.setScale(baseScale);
		Game.Image.SPECIAL_COMBO.setScale(baseScale);

		// crystal and orb animations
		var crystalScale = Game.CARD_LENGTH * Game.Crystal.DRAW_SIZE / Game.Crystal.FRAME_SIZE;
		for (var i = 0; i < Game.Crystal.sprites.length; i++)
			Game.Crystal.sprites[i].setScale(crystalScale);
		var orbScale = Game.CARD_LENGTH * Game.Orb.DRAW_SIZE / Game.Orb.FRAME_SIZE;
		for (var i = 0; i < Game.Orb.FRAMES; i++) {
			Game.Orb.player[i].setScale(orbScale);
			Game.Orb.opponent[i].setScale(orbScale);
		}
	}
};

/*Elements.*/
Game.Element = {
	NEUTRAL: 0,
	FUEGO: 1,
	AGUA: 2,
	TIERRA: 3,
	RAYO: 4,
	HIELO: 5,
	VIENTO: 6,
	VENENO: 7,
	BOSQUE: 8,

	/** Size (px) of a frame of img/element.png. */
	FRAME_SIZE: 96,

	/** Frames of the animation of each element (it loops) and time (ms) of each frame. */
	FRAMES: 12,
	FRAME_TIME: 80,

	/** Size of the element icon on screen (in card lengths). */
	DRAW_SIZE: 0.25,

	/**
	 * Order of the elements in img/element.png: each one has FRAMES frames, one
	 * element after the other (TIERRA: a rock, FUEGO: a flame, BOSQUE: a leaf, HIELO: a
	 * snowflake, VENENO: bubbles, RAYO: a lightning bolt, AGUA: a drop, VIENTO: a tornado).
	 */
	IMAGE_ORDER: ["TIERRA", "FUEGO", "BOSQUE", "HIELO", "VENENO", "RAYO", "AGUA", "VIENTO"],

	/**
	 * Returns the position of an element in img/element.png.
	 * @param {int} element the element (FUEGO, AGUA, ...)
	 * @return {int} the position [0, 7]; the frames are [pos * FRAMES, (pos + 1) * FRAMES)
	 */
	getImageRow: function(element) {
		for (var i = 0; i < Game.Element.IMAGE_ORDER.length; i++) {
			if (Game.Element[Game.Element.IMAGE_ORDER[i]] === element)
				return i;
		}
		return -1;
	},

	/** First frame sprites. */
	firstFrame: [],

	/** Sprite objects. */
	sprite: [],

	/** Animation objects. */
	anim: [],

	/**
	 * Updates all sprites and animations.
	 * @param {array} board the current board
	 */
	update: function(elements) {
		for (var i = 0, len = elements.length; i < len; i++) {
			if (elements[i] != Game.Element.NEUTRAL)
				Game.Element.sprite[elements[i]].setImage(Game.Element.anim[elements[i]].next());
		}
	},


	/**
	 * Draws the element at a position on the board.
	 * If a card is in the position, a +1 or -1 bonus will be drawn instead.
	 * @param {int} element the element
	 * @param {int} pos the board position [0, BOARD_CELLS - 1]
	 * @param {object} card the card at the position
	 */
	drawOnBoard: function(element, pos, card) {
		if (element == Game.Element.NEUTRAL)
			return;

		var x = Game.cellX(pos);
		var y = Game.cellY(pos);
		if (card === undefined || card.isPlaying())
			Game.Element.sprite[element].drawCentered(x, y);
		else
			Game.Element.drawModifier(x, y, card.element == element);
	},

	/**
	 * "+1" (the card has the element of the cell) or "-1" drawn by code (no image): bold serif with a dark outline;
	 * gilded green for the bonus, muted red for the penalty.
	 */
	drawModifier: function(x, y, plus) {
		var ctx = jaws.context, h = Game.CARD_LENGTH * 0.26;
		var text = plus ? "+1" : "−1";
		ctx.save();
		ctx.font = "bold " + h + "px Georgia, 'Times New Roman', serif";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.lineJoin = "round";
		ctx.lineWidth = h * 0.16;
		ctx.strokeStyle = "rgba(8, 6, 6, 0.92)";
		ctx.strokeText(text, x, y);
		var g = ctx.createLinearGradient(0, y - h * 0.4, 0, y + h * 0.4);
		if (plus) { g.addColorStop(0, "#f2e49a"); g.addColorStop(0.55, "#9ccf6a"); g.addColorStop(1, "#4f8a3c"); }
		else { g.addColorStop(0, "#e28a7c"); g.addColorStop(0.55, "#b4453c"); g.addColorStop(1, "#6e211e"); }
		ctx.fillStyle = g;
		ctx.fillText(text, x, y);
		ctx.restore();
	}
};

/**
 * Portal: the black hole of the "Destierro" box, which swallows the banished cards.
 * img/portal.png has FRAMES square frames stacked in a column (a seamless loop).
 */
Game.Portal = {
	/** Size (px) of a frame of the image. */
	FRAME_SIZE: 160,

	/** Frames of the loop and time (ms) of each frame. */
	FRAMES: 32,
	FRAME_TIME: 45,

	/** Sprite objects. */
	sprites: [],

	/** Time (ms) of the animation cycle. */
	time: 0,

	/**
	 * Advances the animation.
	 * @param {float} delta the time (ms) since the last update
	 */
	update: function(delta) {
		var P = Game.Portal;
		P.time = (P.time + delta) % (P.FRAMES * P.FRAME_TIME);
	},

	/**
	 * Returns the index of the current frame.
	 * @return {int} the frame index [0, FRAMES)
	 */
	getFrameIndex: function() {
		var P = Game.Portal;
		return Math.floor(P.time / P.FRAME_TIME) % P.FRAMES;
	},

	/**
	 * Returns the sprite to draw.
	 * @return {jaws.Sprite} the sprite
	 */
	getSprite: function() {
		return Game.Portal.sprites[Game.Portal.getFrameIndex()];
	}
};

/**
 * Crystal: the animation shown at the center of the screen at the start of the
 * game, to choose who starts. img/crystal.png has square frames stacked in a column:
 *   [0, SPIN_FRAMES)                      the crystal spinning (one full turn)
 *   next SETTLE_FRAMES                    the crystal leans to the left (red): the opponent starts
 *   last SETTLE_FRAMES                    the crystal leans to the right (blue): the player starts
 */
Game.Crystal = {
	/** Size (px) of a frame of the image. */
	FRAME_SIZE: 160,

	/** Frames of a full turn, and frames of the "choosing" animation of each side. */
	SPIN_FRAMES: 32,
	SETTLE_FRAMES: 12,

	/** Time (ms) spinning (it slows down) and time (ms) of the "choosing" animation. */
	SPIN_TIME: 1000,
	SETTLE_TIME: 500,

	/** Full turns done while spinning (a whole number, so it stops facing front). */
	SPIN_TURNS: 3,

	/** Size of the crystal on screen (in card lengths). */
	DRAW_SIZE: 0.8,

	/** Sprite objects. */
	sprites: [],

	/**
	 * Returns the index of the frame to show.
	 * @param {float} elapsed the time (ms) since the animation started
	 * @param {bool} startsPlayer whether or not the player is the one that starts
	 * @return {int} the frame index
	 */
	getFrameIndex: function(elapsed, startsPlayer) {
		var C = Game.Crystal;
		if (elapsed < C.SPIN_TIME) {
			// spinning: fast at first, slowing down until it stops facing front
			var u = Math.max(elapsed, 0) / C.SPIN_TIME;
			var turns = C.SPIN_TURNS * (1 - (1 - u) * (1 - u));
			return Math.floor(turns * C.SPIN_FRAMES) % C.SPIN_FRAMES;
		}
		// choosing: it leans towards the player that starts and changes to their color
		var k = Math.floor((elapsed - C.SPIN_TIME) / C.SETTLE_TIME * C.SETTLE_FRAMES);
		k = Math.min(Math.max(k, 0), C.SETTLE_FRAMES - 1);
		return C.SPIN_FRAMES + (startsPlayer ? C.SETTLE_FRAMES : 0) + k;
	},

	/**
	 * Returns the sprite to draw.
	 * @param {float} elapsed the time (ms) since the animation started
	 * @param {bool} startsPlayer whether or not the player is the one that starts
	 * @return {jaws.Sprite} the sprite
	 */
	getSprite: function(elapsed, startsPlayer) {
		return Game.Crystal.sprites[Game.Crystal.getFrameIndex(elapsed, startsPlayer)];
	}
};

/**
 * Orb: the indicator shown over the player whose turn it is. img/orb.png has square
 * frames stacked in a column: FRAMES frames of a blue orb (the player) followed by
 * FRAMES frames of a red orb (the opponent). The animation loops seamlessly.
 */
Game.Orb = {
	/** Size (px) of a frame of the image. */
	FRAME_SIZE: 96,

	/** Frames of each color and time (ms) of each frame. */
	FRAMES: 32,
	FRAME_TIME: 50,

	/** Size of the frame on screen (in card lengths). */
	DRAW_SIZE: 0.42,

	/** Sprite objects of each color. */
	player: [],
	opponent: [],

	/** Time (ms) of the animation cycle. */
	time: 0,

	/**
	 * Advances the animation.
	 * @param {float} delta the time (ms) since the last update
	 */
	update: function(delta) {
		var O = Game.Orb;
		O.time = (O.time + delta) % (O.FRAMES * O.FRAME_TIME);
	},

	/**
	 * Returns the index of the current frame.
	 * @return {int} the frame index [0, FRAMES)
	 */
	getFrameIndex: function() {
		var O = Game.Orb;
		return Math.floor(O.time / O.FRAME_TIME) % O.FRAMES;
	},

	/**
	 * Returns the sprite to draw.
	 * @param {bool} isPlayer true for the blue orb (the player), false for the red one
	 * @return {jaws.Sprite} the sprite
	 */
	getSprite: function(isPlayer) {
		var O = Game.Orb;
		return (isPlayer ? O.player : O.opponent)[O.getFrameIndex()];
	}
};
