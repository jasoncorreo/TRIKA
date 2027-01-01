"use strict";

/**
 * NOMBRES QUE YA SE HAN OÍDO (pedido de Yei, 1-ene-2027): «en una conversación no debe aparecer el nombre si la persona no se ha presentado o si alguien no nos
 * lo ha dicho, el protagonista no puede adivinar eso», y el mapa no adelanta quién espera en un lugar.
 * Un nombre se aprende cuando alguien lo dice en voz alta con esa persona delante: tools/escenas.js lo marca en cada frase (`p`) y Game.Novela lo apunta en
 * `v.nombres`. Hasta entonces sale lo que se ve de ella (`anonimo` en aventura/extras.json: «Molinera») y, sin eso, «???».
 * Todo puro: `v` = guardado de Aventura.
 */
Game.Nombres = {
	ANONIMO: "???",
	/** Lo que se ve de alguien cuyo nombre no se ha oído; "" = su nombre no es ningún secreto (los de paso, la Voluntad). */
	anonimo: function(q) { var N = Game.Aventura.npc(q); return N ? N.anonimo || (/^paso_/.test(q) ? "" : Game.Nombres.ANONIMO) : Game.VOCES_ANONIMAS[q] || ""; },
	sabe: function(q, v) { return !Game.Nombres.anonimo(q) || v.nombres.indexOf(q) >= 0 || (q === "ulu" && v.superados.length > 0); },
	/** Nombre con el que sale ahora mismo. */
	de: function(q, v) { return Game.Nombres.sabe(q, v) ? Game.Aventura.nombreDe(q) : Game.Nombres.anonimo(q); },
	/** Alguien ha dicho ese nombre. @return {boolean} si es nuevo */
	aprender: function(q, v) {
		if (!Game.Nombres.valido(q) || v.nombres.indexOf(q) >= 0) return false;
		v.nombres.push(q);
		return true;
	},
	valido: function(q) { return typeof q === "string" && (!!Game.Aventura.npc(q) || Object.prototype.hasOwnProperty.call(Game.VOCES_ANONIMAS, q)); },
	/** Nombre de alguien en el mapa, o "" si todavía no se le ha visto: entonces solo se dice que hay alguien. */
	quien: function(q, v) { return Game.Nombres.visto(q, v) ? Game.Nombres.de(q, v).replace(/^Invocador de paso: /, "") : ""; },
	/** Lo mismo detrás de un botón: «Combatir: Greta», «Combatir: Molinera» o solo «Combatir». */
	boton: function(t, q, v) { var n = Game.Nombres.quien(q, v); return n ? t + ": " + n : t; },
	/** Se ha presentado sin una escena de por medio (al entrar en su tienda). @return {boolean} si su nombre es nuevo */
	conocer: function(q, v) { (v.npcs[q] || (v.npcs[q] = {})).visto = 1; return Game.Nombres.aprender(q, v); },
	/** ¿Se le ha visto alguna vez? Sin eso no se dice nada de esa persona: ni su nivel, ni su cara. */
	visto: function(q, v) { return Game.Postura.conocido(q, v); },
	/** Guardados de antes de esta regla: nadie pierde los nombres de la gente que ya había conocido, ni los de sus Mentores. */
	deAntes: function(v) {
		var l = Object.keys(v.npcs).filter(function(q) { return Game.Postura.conocido(q, v); });
		(Game.FICHAS.mentores || []).forEach(function(m) { if (m.de && l.indexOf(m.de) >= 0 && Game.VOCES_ANONIMAS[m.id]) l.push(m.id); });
		if (Object.keys(v.vistas).length) l.push("ulu");
		return l;
	},
	/** Nombre de un lugar: el que lleva el de una persona no la adelanta (`de`: [quién, cómo se llama mientras tanto]). */
	lugar: function(id, v) { var n = Game.Aventura.nodo(id); return n.de && !Game.Nombres.sabe(n.de[0], v) ? n.de[1] : n.nombre; }
};
