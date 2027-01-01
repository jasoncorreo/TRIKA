/**
 * Ayuda de reglas y bonos (BORRADOR para revisión de Yei, 21-dic-2026). Pantalla de consulta con las reglas del juego y la tabla de bonos.
 * Lee las reglas en vivo (Engine.rule(Game, ...)) y los bonos de Game.BONUS_OPTIONS: si se cambian en Pruebas, la pantalla lo refleja.
 * Se abre con Game.Viewer.open("reglas"). Solo texto para jugadores; no cambia ninguna regla.
 */
Game.AyudaReglas = (function() {
	var R = function(k) { return Engine.rule(Game, k); };
	var esc = function(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); };
	var enc = function(opt) { return Game.ruleOptionOn ? Game.ruleOptionOn(opt) : true; };

	var seccion = function(id, titulo, cuerpo) {
		return '<h3 id="ar-' + id + '" class="ar-h">' + esc(titulo) + '</h3>' + cuerpo;
	};
	var lista = function(items) { return '<ul class="ar-list"><li>' + items.join('</li><li>') + '</li></ul>'; };

	function indice(partes) {
		var s = '<p class="ar-index">';
		for (var i = 0; i < partes.length; i++)
			s += '<a href="javascript:void(0)" onclick="var e=document.getElementById(\'ar-' + partes[i][0] + '\');if(e)e.scrollIntoView();">' + esc(partes[i][1]) + '</a>';
		return s + '</p>';
	}

	function objetivo() {
		var vida = R("START_LIFE"), mana = R("START_MANA");
		var gana = [
			'Gana quien deja a su rival en <b>0 de vida</b>.'
		];
		if (R("VICTORIA_TRIADA"))
			gana.push('<b>Tríada Perfecta</b>: cada línea que formas enciende el marcador de su dirección (horizontal, vertical, diagonal). Si el rival forma una línea, se te apagan los tres. Si al terminar tu jugada tienes los tres encendidos, ganas al instante.');
		if (R("VICTORIA_NEXOS"))
			gana.push('<b>Conquista de Nexos</b>: si al terminar tu jugada tienes una carta de tu color en cada una de las ' + Engine.nexusCells(Game).length + ' casillas Nexo (las esquinas), ganas al instante.' + (Game.NEXOS_VIDA_CIERRE > 0 ? ' Solo mientras los dos tengan más de ' + Game.NEXOS_VIDA_CIERRE + ' de vida: en cuanto alguien baja a ' + Game.NEXOS_VIDA_CIERRE + ' o menos, los Nexos se apagan.' : ''));
		var pierde = [
			'Te quedas sin vida (0 o menos).',
			'Al colocar una carta, tu maná queda en 0 o menos: pierdes en el acto, aunque esa jugada fuera ganadora.'
		];
		if (R("NO_MOVES_LOSS"))
			pierde.push('Te quedas <b>sin jugadas</b>: al empezar tu turno no puedes colocar ninguna carta (ni sacrificando de la mano ni exhumando). Tener la mano vacía no es derrota por sí sola.');
		if (R("EMPTY_DECK_LOSS"))
			pierde.push('Debes robar al empezar tu turno y tu mazo está vacío.');
		return seccion("objetivo", "Objetivo: cómo se gana y se pierde",
			'<p>Gana quien deja al rival sin vida. Estas son las formas de ganar y de perder:</p>' +
				'<p>Cada jugador empieza con <b>' + vida + ' de vida</b> y <b>' + mana + ' de maná</b>.</p>' +
			'<p><b>Ganas</b></p>' + lista(gana) + '<p><b>Pierdes</b></p>' + lista(pierde) +
			'<p class="note">Si los dos quedan en 0 de vida a la vez, es empate.</p>');
	}

	function turno() {
		var n = R("AUCTION_MAX_CARDS"), v = R("EXHUMAR_LIFE_COST"), mano = R("MAX_HAND"), ini = R("HAND_SIZE");
		var items = [];
		if (R("START_AUCTION") && R("AUCTION_MODE") === "cartas")
			items.push('<b>Subasta de inicio.</b> Con tu mano inicial de ' + ini + ' cartas a la vista, cada jugador ofrece en secreto de 0 a ' + n + ' cartas de su mano. Solo se revela cuántas. Empieza quien ofrece más y sus cartas ofrecidas van al Destierro boca arriba (sin dar maná ni activar habilidades); el otro recupera las suyas sin mostrarlas. En empate (también 0 contra 0) se sortea y solo el ganador del sorteo destierra. Siempre te queda al menos una carta en la mano.');
		else if (R("START_AUCTION"))
			items.push('<b>Subasta de inicio.</b> Cada jugador ofrece en secreto maná por empezar; empieza quien ofrece más y lo paga. En empate se sortea.');
		else
			items.push('<b>Inicio.</b> Empieza quien decide el sorteo.');
		items.push('<b>Robar.</b> Cada jugador roba 1 carta al empezar su turno, salvo en su primer turno. ' + (mano > 0 ? 'Con ' + mano + ' cartas en la mano no se roba.' : 'La mano no tiene límite: se roba siempre, y si no puedes robar porque tu mazo está vacío, pierdes.'));
		items.push('<b>Sacrificar.</b> Antes de colocar puedes sacrificar de tu mano todas las cartas que quieras: cada una va al Destierro y te da su <b>coste en maná</b>' + (R("SACRIFICE_MANA_MULTIPLIER") !== 1 ? ' (multiplicado por ' + R("SACRIFICE_MANA_MULTIPLIER") + ')' : '') + '. Sacrificar no termina el turno.');
		if (R("BONUS_EXHUMAR"))
			items.push('<b>Exhumar.</b> También antes de colocar, puedes sacrificar cartas de <b>tu cementerio</b>: cada una te da maná' + (R("EXHUMAR_VALUE") === null ? ' igual a su coste' : ' (+' + R("EXHUMAR_VALUE") + ')') + (v ? ' y te cuesta <b>' + v + ' de vida</b>' : '') + ', y va al Destierro sin activar su habilidad.' + (R("EXHUMAR_PER_TURN") === null ? ' No hay límite por turno.' : ''));
		items.push('<b>Colocar.</b> Cada turno colocas <b>una carta</b> en una casilla vacía del tablero y <b>pagas su coste de maná en ese momento</b>, antes de que se resuelva. Colocar termina tu turno; no se puede pasar.');
		items.push('<b>Resolución.</b> Se pagan el coste, luego se hacen las capturas, después las líneas (o tablero lleno), los bonos y las habilidades, y por último se comprueba si alguien ganó.');
		if (R("SOLO_PROTECTION") && R("SOLO_PROTECTION_FIRST_ONLY"))
			items.push('<b>Protección de la primera carta.</b> La primera carta de la partida bloquea para el rival las casillas vacías de sus cuatro lados durante su primer turno: no puede colocar ahí. Se marca con un escudo azul.');
		return seccion("turno", "El turno", '<p>El maná es la esencia de la vida, y es limitada.</p>' + lista(items));
	}

	function cartas() {
		return seccion("cartas", "Las cartas",
			'<p>Cada carta es un espíritu; tu mazo, tu poder, que tiene fin.</p>' +
			lista([
				'Cada carta tiene <b>cuatro valores</b>, uno por lado: arriba, derecha, abajo, izquierda. Van del 1 al 10; el 10 se muestra como <b>X</b>.',
				'El <b>coste en maná</b> es la suma de los cuatro valores dividida entre 4, sin decimales. Ese mismo número es lo que te da sacrificarla.',
				'Tiene un <b>nivel</b> de 1 a 5 y puede tener un <b>elemento</b> (Fuego, Agua, Tierra, Rayo, Hielo, Viento, Veneno o Bosque) o ser neutral.',
				'Algunas cartas traen una <b>habilidad</b>. En este prototipo se muestran, pero sus efectos aún no se aplican.',
				'Un mazo legal tiene al menos ' + R("MIN_DECK_CARDS") + ' cartas, ninguna repetida y hasta ' + R("MAX_DECK_MANA") + ' de maná en total (no hace falta llegar justo: 299 o 250 también valen). ' + (R("MAX_HAND") > 0 ? 'Tu mano puede tener hasta ' + R("MAX_HAND") + ' cartas.' : 'Tu mano no tiene límite de cartas.')
			]));
	}

	function capturar() {
		var items = [
			'Al colocar una carta, se compara cada uno de sus lados con el lado que toca de la carta rival vecina. El <b>valor mayor gana</b> y esa carta rival pasa a ser tuya. Un empate no captura.',
			'Solo se captura por los <b>lados</b> (arriba, abajo, izquierda, derecha); las diagonales no cuentan.',
			'Las capturas de una jugada son simultáneas.',
			!R("ELEMENTAL") ? '<b>Sin elementos.</b> En esta partida el tablero no tiene casillas con elemento: cuentan solo los números de las cartas.' : '<b>Casillas con elemento.</b> Algunas casillas del tablero tienen un elemento. Si colocas allí una carta del <b>mismo elemento</b>, todos sus valores suben <b>+1</b> mientras esté en esa casilla; cualquier <b>otra</b> carta (incluida una neutral) tiene <b>−1</b>. Las casillas sin elemento no cambian nada. Cada partida sortea sus casillas con elemento.'
		];
		if (R("BONUS_NEXO"))
			items.push('<b>Casillas Nexo.</b> Son las 4 esquinas del tablero (baldosa más clara). <b>Nunca tienen elemento.</b> Colocar en una da el bono ¡NEXO!' + (R("VICTORIA_NEXOS") ? ' y tener las cuatro de tu color gana la partida' + (Game.NEXOS_VIDA_CIERRE > 0 ? ' mientras los dos tengan más de ' + Game.NEXOS_VIDA_CIERRE + ' de vida.' : '.') : '.'));
		else
			items.push('<b>Casillas Nexo.</b> Son las 4 esquinas del tablero y nunca tienen elemento.');
		return seccion("capturar", "Capturar", '<p>El tablero es el mundo y sus casillas, lugares.</p>' + lista(items));
	}

	function lineas() {
		var n = R("LINE_LENGTH");
		return seccion("lineas", "Líneas y tablero lleno",
			lista([
				'Si <b>' + n + ' o más cartas de un mismo jugador</b> quedan en línea (horizontal, vertical o diagonal), la línea <b>sale del tablero</b> hacia el cementerio y el rival pierde <b>1 de vida por cada carta</b> de la línea.',
				'Una línea normal de ' + n + ' cartas, sin nada más, no da maná. El maná extra llega por los bonos.',
				'Si el <b>tablero se llena</b> sin que se forme ninguna línea, salen todas las cartas; cada jugador pierde 1 de vida por cada carta que controlaba, se sortean de nuevo las casillas con elemento y la partida sigue.'
			]));
	}

	// Multiplicadores: el texto de la lista de opciones es «maná de los bonos de la jugada»; aquí se dice claro.
	var VALOR_MULT = function() { return 'Multiplica por 2 el maná de los bonos de la jugada (los multiplicadores se suman entre sí, hasta ×' + R("MULTIPLICADOR_MAX") + ')'; };

	function bonos() {
		var filas = '', apagados = '', grupo = {};
		for (var i = 0; i < Game.BONUS_OPTIONS.length; i++) {
			var o = Game.BONUS_OPTIONS[i];
			if (o.grupo === "victorias") continue;   // las victorias alternativas están en «Objetivo»
			var val = o.grupo === "multiplicadores" ? VALOR_MULT() : o.valor();
			var fila = '<tr><td class="t">' + esc(o.texto) + '</td><td>' + esc(o.desc()) + '</td><td class="v">' + esc(val) + '</td></tr>';
			if (enc(o)) filas += fila; else apagados += fila;
		}
		var cab = '<tr><th>Bono</th><th>Cuándo se gana</th><th>Valor</th></tr>';
		var s = '<p>Los bonos dan <b>maná extra</b> a quien coloca la carta, calculado al resolver su jugada. No dan daño. Quien pierde por maná al pagar no recibe bonos. Varios bonos en una jugada se suman.</p>' +
			'<table class="bonus-table ayuda-bonos">' + cab + filas + '</table>';
		if (apagados)
			s += '<details class="ar-off"><summary>Desactivados en esta partida</summary><table class="bonus-table ayuda-bonos">' + cab + apagados + '</table></details>';
		return seccion("bonos", "Bonos de maná", s);
	}

	return {
		html: function() {
			return '<div class="ayuda-reglas">' +
				'<p class="note">Borrador de la ayuda de reglas. Toca un apartado para saltar a él.</p>' +
				indice([["objetivo", "Objetivo"], ["turno", "El turno"], ["cartas", "Cartas"], ["capturar", "Capturar"], ["lineas", "Líneas"], ["bonos", "Bonos"]]) +
				objetivo() + turno() + cartas() + capturar() + lineas() + bonos() + '</div>';
		}
	};
})();
