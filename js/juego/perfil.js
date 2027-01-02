"use strict";

/**
 * PERFIL (30-dic-2026, pedido del usuario): cómo es quien juega, deducido de lo que ya contestó en las escenas (`v.elecciones`). Puro y sin guardar
 * nada nuevo: no pregunta, no cambia el guardado y no se enseña en ninguna pantalla. Solo sirve para que las escenas elijan una línea u otra
 * ([si: perfil eje=valor]); nunca toca reglas, premios, precios ni la IA. Sin respuestas bastantes devuelve "" y la escena usa su texto de siempre.
 */
Game.Perfil = {
	EJES: {
		motivo: ["cuidar", "medirse", "entender"],
		trato: ["escuchar", "bromear", "directo"],
		riesgo: ["lanzarse", "asegurar"],
		perdida: ["reparar", "acompanar", "soltar"]
	},
	/** {elección: [una lista por opción de "eje:valor" o "eje:valor:peso"]}. Una elección sin fila no dice nada de quien juega. */
	SENALES: {
		pr_mural: [["motivo:entender"], ["motivo:medirse"], ["motivo:cuidar"]],
		c1_fia_oido: [["trato:escuchar"], ["trato:directo"]],
		c1_motivo: [["motivo:cuidar:3"], ["motivo:medirse:3"], ["motivo:entender:3"]],
		t1_oso_bosque: [["trato:escuchar"], ["trato:directo", "riesgo:lanzarse"]],
		t1_oso_coser: [["perdida:reparar"], ["perdida:acompanar"]],
		t1_oso_ayuda: [["perdida:reparar"], ["perdida:acompanar", "trato:escuchar"]],
		c2_tam_sospecha: [["trato:escuchar"], ["trato:directo"]],
		c2_farol_bosteza: [["motivo:entender", "riesgo:asegurar"], ["riesgo:lanzarse"]],
		c3_greta_espera: [["perdida:acompanar"], ["trato:directo", "motivo:entender"]],
		c4_bram_reto: [["trato:bromear:2"], ["trato:directo", "motivo:medirse"]],
		c4_bram_hollund: [["trato:escuchar"], ["motivo:medirse"]],
		c5_rhea_trato: [["motivo:entender"], ["motivo:cuidar", "riesgo:lanzarse"]],
		c5_ulu_torre: [["motivo:entender"], ["perdida:acompanar", "trato:escuchar"]],
		t1_c6_piezas: [["motivo:cuidar"], ["motivo:entender"]],
		t1_c6_gracias: [["trato:bromear"], ["trato:directo"]],
		t1_c7_version: [["motivo:entender"], ["perdida:soltar"]],
		t1_c8_respuesta: [["trato:escuchar"], ["riesgo:asegurar"]],
		t1_c9_dast: [["perdida:acompanar"], ["perdida:soltar"]],
		t1_c9_tesa: [["perdida:acompanar"], ["perdida:soltar"]],
		claro_piedra: [["motivo:entender"], ["perdida:acompanar"]],
		t1_mercado_estuche: [["motivo:entender"], ["perdida:reparar"]],
		atajo_reflejo: [["motivo:entender"], ["perdida:soltar"]],
		t1_galeria_acta: [["motivo:entender"], ["motivo:cuidar"]],
		t1_pararrayos_vara: [["riesgo:lanzarse"], ["riesgo:asegurar", "motivo:cuidar"]],
		t1_relojeria_hora: [["trato:bromear"], ["trato:escuchar"]],
		t1_tejados_sonrisa: [["trato:bromear"], ["trato:escuchar"]],
		cierre_silla: [["perdida:acompanar"], ["perdida:soltar"]],
		cierre_ivo: [["perdida:reparar"], ["perdida:acompanar"]],
		agua_huellas: [["riesgo:lanzarse"], ["riesgo:asegurar"]],
		fuego_silla: [["motivo:entender"], ["perdida:acompanar"]],
		hielo_jugada: [["trato:bromear"], ["trato:directo"]],
		hielo_descuido: [["perdida:soltar"], ["perdida:reparar"]],
		isla_llave: [["riesgo:lanzarse"], ["riesgo:asegurar"]],
		nexo_n_eco: [["trato:directo"], ["trato:escuchar"]],
		tierra_agua: [["riesgo:lanzarse"], ["riesgo:asegurar"]],
		veneno_brote: [["perdida:soltar"], ["riesgo:asegurar"]],
		viento_cuerda: [["riesgo:lanzarse"], ["riesgo:asegurar"]],
		vivero_paso: [["motivo:cuidar"], ["riesgo:lanzarse"]],
		copa_campana_saludo: [["trato:escuchar"], ["motivo:medirse"]]
	},
	/** Respuestas que hacen falta en un eje para atreverse a decir algo, y ventaja mínima sobre el segundo. */
	MINIMO: 2, VENTAJA: 0.12,

	/**
	 * Lo que se sabe de un eje: {v: valor o "", n: respuestas que hablan de él, p: {valor: 0-1}}. Cada valor se mide sobre las veces que se pudo elegir,
	 * porque no todos salen igual de a menudo.
	 */
	eje: function(eje, v) {
		var P = Game.Perfil, si = {}, pudo = {}, n = 0, r = {v: "", n: 0, p: {}}, orden;
		P.EJES[eje].forEach(function(x) { si[x] = pudo[x] = 0; });
		Object.keys(P.SENALES).forEach(function(id) {
			var i = v.elecciones[id], habla = false;
			if (typeof i !== "number" || !P.SENALES[id][i]) return;
			P.SENALES[id].forEach(function(l, k) {
				l.forEach(function(s) {
					var c = s.split(":"), peso = +c[2] || 1;
					if (c[0] !== eje) return;
					pudo[c[1]] += peso;
					if (k === i) { si[c[1]] += peso; habla = true; }
				});
			});
			if (habla) n++;
		});
		P.EJES[eje].forEach(function(x) { r.p[x] = Math.round(100 * si[x] / (pudo[x] + 1)) / 100; });
		r.n = n;
		orden = P.EJES[eje].slice().sort(function(a, b) { return r.p[b] - r.p[a]; });
		if (n >= P.MINIMO && r.p[orden[0]] - r.p[orden[1]] >= P.VENTAJA) r.v = orden[0];
		return r;
	},
	/** Valor claro de un eje, o "" si todavía no se sabe. */
	de: function(eje, v) { return Game.Perfil.EJES[eje] ? Game.Perfil.eje(eje, v).v : ""; },
	/** El perfil entero, para leerlo al probar: {motivo: {v, n, p}, ...}. */
	documento: function(v) { var r = {}; Object.keys(Game.Perfil.EJES).forEach(function(e) { r[e] = Game.Perfil.eje(e, v); }); return r; }
};
