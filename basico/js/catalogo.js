"use strict";

/*
 * MODO BÁSICO: reconstruye Game.CARTAS desde basico/datos/catalogo.js (tools/basico_datos.js), idéntico a js/datos/cartas.js:
 * mismos campos, en el mismo orden y con `mazo` solo en las cartas que lo tienen. Los 4 valores son las cifras de (id - 1) más 1.
 */
BASICO.montarCatalogo = function() {
	var d = BASICO.DATOS.catalogo, cartas = new Array(d.n), i, n, c, x;
	for (i = 0; i < d.n; i++) {
		x = d.excepciones[i + 1];
		n = i;
		c = {
			id: i + 1,
			name: (x && x.name !== undefined) ? x.name : "Carta " + (i + 1),
			ranks: [(n / 1000 | 0) % 10 + 1, (n / 100 | 0) % 10 + 1, (n / 10 | 0) % 10 + 1, n % 10 + 1],
			element: d.elementos[d.elemento.charCodeAt(i) - 48],
			level: d.nivel.charCodeAt(i) - 48,
			set: parseInt(d.set.substr(i * 2, 2), 36),
			rarity: d.rareza.charCodeAt(i) - 48
		};
		if (d.mazo.charAt(i) === "1") c.mazo = 1;
		c.hability = (x && x.hability !== undefined) ? x.hability : "";
		c.activa = (x && x.activa !== undefined) ? x.activa : 0;
		c.turnos = (x && x.turnos !== undefined) ? x.turnos : 0;
		cartas[i] = c;
	}
	Game.CARTAS = cartas;
	return cartas;
};
