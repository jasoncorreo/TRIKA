"use strict";

/**
 * ATLAS BAJO LAS NUBES (Aventura, 26-dic-2026; diseño: docs/ATLAS.md). Lo que se SABE de un lugar, aparte de si se puede VISITAR:
 *   conocimiento  "nada" (nubes; el mapa no lo nombra) | "avistado" (una silueta con «?») | "descubierto"            -> aquí
 *   acceso        "oculto" (secreto sin su hazaña) | "cerrado" | "abierto" | "superado"                             -> Game.Aventura.estado
 * Todo puro: `v` = guardado de Aventura. Las nubes se dibujan en js/grafica/nubes.js y el mapa en js/interfaz/mapa.js.
 *
 * Datos (js/datos/aventura.js). Un mapa sin `nubes` se ve entero, como siempre.
 *   región.nubes  true: ese mapa empieza cubierto.   nodo.claro  radio que se despeja al descubrirlo (px del mapa; Atlas.CLARO)
 *   nodo.zona     [x, y, radio] o lista de ellos: lo que se despeja al superarlo (revelado de la historia). No debe tocar un secreto: lo delataría
 *   nodo.silueta  cómo se llama mientras solo se adivina.   ruta.callada  no descubre ni deja adivinar el otro extremo
 * Guardado (formato 3): v.descubiertos y v.zonas (lugares cuya zona ya se despejó), nunca píxeles; v.nuevos = lo descubierto que el mapa aún no ha
 * enseñado abriéndose, "id" o "zona:id" (si el juego se cierra a mitad, se ve al volver); v.destino = lugar avistado que se marcó; v.contenido = versión del mapa.
 * Lo descubierto no vuelve a cubrirse nunca, tampoco en otra travesía.
 */
Game.Atlas = {
	CONTENIDO: 1,   // sube al añadir regiones o lugares a un mapa que ya se jugaba: `alDia` pone al corriente las partidas guardadas
	CLARO: 130,
	SILUETA: "Algo entre las nubes",

	conNubes: function(region) { return !!Game.Aventura.grafo(region).nubes; },
	/** Rutas por las que se corre la voz de un lugar: ni secretas, ni calladas, ni las que aún no existen para quien juega. */
	vecinos: function(id, v) {
		var A = Game.Aventura, g = A.grafo(A.regionDe(id)), l = [];
		g.RUTAS.forEach(function(r) {
			var x = r.de === id ? r.a : r.a === id ? r.de : "";
			if (x && !r.secreta && !r.callada && A.rutaAbierta(r, v) && A.estado(x, v) !== "oculto") l.push(x);
		});
		return l;
	},
	/** Lo que se sabe de un lugar. En un mapa sin nubes se sabe todo menos lo secreto. */
	conocimiento: function(id, v) {
		var A = Game.Aventura, T = Game.Atlas, e = A.estado(id, v);
		if (e === "oculto") return "nada";   // un secreto solo existe cuando se consigue lo que lo abre
		if (!T.conNubes(A.regionDe(id)) || v.descubiertos.indexOf(id) >= 0 || /abierto|superado/.test(e)) return "descubierto";
		return T.vecinos(id, v).some(function(x) { return v.descubiertos.indexOf(x) >= 0 || /abierto|superado/.test(A.estado(x, v)); }) ? "avistado" : "nada";
	},
	/** Nombre que se puede decir de un lugar sin contar de más. */
	nombre: function(id, v) {
		var n = Game.Aventura.nodo(id), c = Game.Atlas.conocimiento(id, v);
		return c === "descubierto" ? n.nombre : c === "avistado" ? n.silueta || Game.Atlas.SILUETA : "un lugar que aún no has visto";
	},

	/**
	 * Despeja lo que ya corresponde: lo que se puede visitar o se superó, los vecinos de lo superado y las zonas de la historia. Se puede llamar las veces que
	 * se quiera. Cambia `v` y devuelve los lugares recién descubiertos.
	 */
	revisar: function(v) {
		var A = Game.Aventura, T = Game.Atlas, o = [];
		var ver = function(id) { if (v.descubiertos.indexOf(id) < 0) { v.descubiertos.push(id); o.push(id); } };
		Object.keys(Game.AVENTURA_REGIONES).concat("").forEach(function(region) {
			if (!T.conNubes(region)) return;
			A.ids(region).forEach(function(id) {
				var e = A.estado(id, v);
				if (/abierto|superado/.test(e)) ver(id);
				if (!A.superado(id, v)) return;
				T.vecinos(id, v).forEach(ver);
				if (A.nodo(id).zona && v.zonas.indexOf(id) < 0) { v.zonas.push(id); v.nuevos.push("zona:" + id); }
			});
		});
		o.forEach(function(id) { if (v.nuevos.indexOf(id) < 0) v.nuevos.push(id); });
		if (v.destino && A.superado(v.destino, v)) v.destino = "";
		return o;
	},
	/** Partida del formato 2: en un mapa que ya se había pisado se veía todo menos lo secreto; eso sigue descubierto y nada se anima. */
	desdeFormato2: function(v) {
		var A = Game.Aventura, T = Game.Atlas;
		Object.keys(Game.AVENTURA_REGIONES).concat("").forEach(function(region) {
			var l = A.ids(region).filter(function(id) { return A.estado(id, v) !== "oculto"; });
			if (!T.conNubes(region) || !l.some(function(id) { var n = A.nodo(id); return A.superado(id, v) || Object.keys(v.vistas).some(function(k) { return k.indexOf(n.escena + ":") === 0; }); })) return;
			v.descubiertos = v.descubiertos.concat(l);
			v.zonas = v.zonas.concat(l.filter(function(id) { return A.nodo(id).zona; }));
		});
		v.nuevos = [];
		return v;
	},

	/** Claros de un mapa: {viejos, nuevos} = listas de {x, y, r}. Nuevos = los que todavía no se han visto abrirse. */
	claros: function(region, v) {
		var A = Game.Aventura, T = Game.Atlas, o = {viejos: [], nuevos: []};
		A.ids(region).forEach(function(id) {
			var n = A.nodo(id), cual = function(x) { return v.nuevos.indexOf(x) >= 0 ? o.nuevos : o.viejos; };
			if (T.conocimiento(id, v) === "descubierto") cual(id).push({x: n.x, y: n.y, r: n.claro || T.CLARO});
			if (n.zona && v.zonas.indexOf(id) >= 0) (typeof n.zona[0] === "number" ? [n.zona] : n.zona).forEach(function(z) { cual("zona:" + id).push({x: z[0], y: z[1], r: z[2]}); });
		});
		return o;
	},
	/** Lugares de un mapa que se descubrieron y aún no se han visto abrirse. */
	porEnsenar: function(region, v) { return Game.Aventura.ids(region).filter(function(id) { return v.nuevos.indexOf(id) >= 0 && Game.Atlas.conocimiento(id, v) === "descubierto"; }); },
	/** Ya se enseñaron: fuera de la lista. @return {boolean} si había algo */
	ensenado: function(region, v) {
		var n = v.nuevos.length;
		v.nuevos = v.nuevos.filter(function(id) { return Game.Aventura.regionDe(id.replace("zona:", "")) !== region; });
		return v.nuevos.length !== n;
	},
	/** Marca un lugar avistado como destino, o quita la marca. */
	marcar: function(id, v) {
		if (v.destino === id) v.destino = "";
		else if (Game.Atlas.conocimiento(id, v) === "avistado") v.destino = id;
		else return false;
		return true;
	}
};
