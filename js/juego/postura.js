"use strict";

/**
 * POSTURA DE LOS PERSONAJES (25-dic-2026, pedido del usuario): qué piensa cada uno de quien juega. Todo puro sobre el guardado de Aventura (`v`).
 *   fama       sale de todas las partidas de Aventura: "novel" (pocas victorias) | "promesa" | "temible" (muchas y casi siempre)
 *   confianza  respuestas en los diálogos, mano abierta o cerrada y cuánto exhumas
 *   respeto    victorias y derrotas contra ese personaje y tu fama
 *   postura    "aliado" | "rival" (te respeta) | "neutral" | "desden" (aún no te toma en serio) | "amenaza" (tus victorias le asustan) | "enemigo"
 * Solo cambia la historia (líneas, quién aparece, lo que cuenta el mapa): nunca las reglas ni la IA.
 */
Game.Postura = {
	NOMBRE: {aliado: "De tu lado", rival: "Rival que te respeta", neutral: "Te observa", desden: "Aún no te toma en serio", amenaza: "Te ve como una amenaza", enemigo: "En tu contra"},
	FAMA: {novel: "Nadie conoce aún tu nombre", promesa: "Empiezan a hablar de ti", temible: "Tu nombre llega antes que tú"},

	fama: function(v) {
		var c = v.contadores, g = c.ganadas || 0, total = g + Math.max(0, (c.perdidas || 0) - (c.perdonadas || 0));
		if (g >= 12 && g / total >= 0.65) return "temible";
		return g < 5 || g / total < 0.35 ? "novel" : "promesa";
	},
	/** Mano a la que tiende quien juega: "abierta" | "cerrada" | "" (la decidida manda sobre las respuestas sueltas). */
	mano: function(v) { return v.mano || (v.tendencia > 0 ? "abierta" : v.tendencia < 0 ? "cerrada" : ""); },
	/** Exhuma mucho: más de dos cartas por partida, con al menos tres partidas jugadas. */
	profana: function(v) { var c = v.contadores, n = (c.ganadas || 0) + (c.perdidas || 0); return n >= 3 && (c.exhumadas || 0) / n > 2; },

	/** {confianza, respeto, motivos: [{n: peso, t: texto}]} de un personaje. */
	medida: function(id, v) {
		var P = Game.Postura, N = Game.NPCS[id], r = v.npcs[id] || {}, m = [], c = 0, s = 0, mano = P.mano(v), n;
		var pon = function(que, peso, texto) { if (que === "c") c += peso; else s += peso; if (peso && texto) m.push({n: Math.abs(peso), t: texto}); };
		if (r.c) pon("c", r.c, r.c > 0 ? "Le gustó lo que respondiste." : "No olvida lo que respondiste.");
		if (mano && N.prefiere) {
			n = v.mano ? 2 : 1;
			pon("c", N.prefiere === mano ? n : -n, N.prefiere === mano ? "Piensa como tú sobre los espíritus." : "No comparte cómo tratas a los espíritus.");
		}
		if (P.profana(v) && N.prefiere !== "cerrada") pon("c", -1, "Le inquieta cuánto exhumas.");
		if (r.r) pon("s", r.r, r.r > 0 ? "Le impresionó cómo le hablaste." : "Le decepcionó cómo le hablaste.");
		n = Math.min(3, r.v || 0) - Math.min(2, r.d || 0);
		pon("s", n, n > 0 ? "Le has ganado cuando importaba." : "Te ha ganado y lo recuerda.");
		n = P.fama(v);
		if (n === "temible") pon("s", 2, "Ha oído hablar de tus victorias.");
		if (n === "novel" && N.rasgos.orgullo >= 60) pon("s", -1, "Has ganado poco para impresionarle.");
		m.sort(function(a, b) { return b.n - a.n; });
		return {confianza: c, respeto: s, motivos: m};
	},
	de: function(id, v) {
		var P = Game.Postura, N = Game.NPCS[id], m, miedo;
		if (!N) return "neutral";
		m = P.medida(id, v);
		if (m.confianza >= 2) return "aliado";
		// a quien ganas siempre le tiemblan el orgullo o los nervios; con temple de sobra, solo te respeta
		miedo = P.fama(v) === "temible" && m.respeto >= 3 && m.confianza <= 0 && (N.rasgos.orgullo >= 60 || N.rasgos.temple <= 45);
		if (miedo) return "amenaza";
		if (m.confianza <= -2) return "enemigo";
		if (m.respeto >= 2) return "rival";
		return m.respeto <= -1 ? "desden" : "neutral";
	},
	/** Hasta dos razones, en palabras («Le has ganado cuando importaba.»). */
	porque: function(id, v) { return Game.Postura.medida(id, v).motivos.slice(0, 2).map(function(x) { return x.t; }); },
	/** ¿Ya se ha cruzado con quien juega? */
	conocido: function(id, v) { var r = v.npcs[id]; return !!r && !!(r.v || r.d || r.c || r.r || r.visto); }
};
