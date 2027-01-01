"use strict";

/**
 * TRIKA — motor de reglas puro.
 *
 * Este módulo no sabe nada de pantalla, sonido ni animaciones: recibe un estado y una acción y devuelve
 * el estado actualizado y la lista de eventos que ocurrieron (captura, línea, combo, derrota...). La capa
 * gráfica (main.js) solo anima esos eventos; la IA, el simulador de equilibrio y las pruebas usan el motor
 * directamente, y un servidor o el tablero físico podrán usar el mismo archivo.
 *
 * Azar: el estado lleva un generador con semilla (mulberry32). Misma semilla + mismas acciones = misma
 * partida (ver state.seed y state.history), lo que permite repetir y depurar una partida exacta.
 *
 * Una jugada se aplica en tres fases, para que la pantalla pueda animar entre ellas:
 *   "play"    coloca la carta y la cobra (regla MANA_CHARGE = "start")
 *   "resolve" capturas, líneas, combos, tablero lleno (y el cobro si MANA_CHARGE = "end")
 *   "endTurn" empieza el turno del rival (robo, derrota por falta de cartas)
 * Engine.playTurn(state, index, position) encadena las tres (IA, simulador, pruebas).
 *
 * Tipos (JSDoc; se comprueban con `npx tsc` y el tsconfig.json de la carpeta):
 *
 * @typedef {boolean} Owner  true = jugador azul (PLAYER), false = rival rojo (OPPONENT)
 *
 * @typedef {Object} CardData  una carta del catálogo (Game.CARTAS, js/datos/cartas.js) o un objeto completo en un mazo
 * @property {number} id
 * @property {string} [name]
 * @property {number[]} ranks   [arriba, derecha, abajo, izquierda], de 1 a 10
 * @property {string|number} [element]   nombre (FUEGO...) o código (0 a 8)
 * @property {number} [level]
 * @property {string} [hability]
 * @property {number} [criatura]   id de la criatura de la carta (sin escribir = sin criatura)
 * @property {number} [activa]  activador de la habilidad (1 a 8)
 * @property {number} [turnos]  turnos que dura activa la habilidad (0 o sin escribir = sin límite)
 * @property {number} [set]     set del modelo SQL (1-100); lo usa E.setDeck para armar mazos de prueba
 * @property {number} [mazo]    1 = está en el mazo hecho de su set (E.mazoHecho)
 * @property {number} [rarity]  rareza 1-7 (4 = triples, 7 = simetría perfecta); E.setDeck excluye las de SET_DECK_EXCLUDE_RARITY
 *
 * @typedef {Object} EngineCard  una carta en juego (la capa gráfica puede añadirle campos de dibujo)
 * @property {number} uid        único dentro de la partida
 * @property {number} id
 * @property {string} name
 * @property {number[]} ranks
 * @property {number} mana       coste: parte entera de (suma de valores / 4)
 * @property {number} element    código 0 a 8
 * @property {number} level
 * @property {string} hability
 * @property {number} [criatura]
 * @property {number} activa
 * @property {number} turnos      turnos que dura la habilidad una vez activada (0 = sin límite: aura "infinita")
 * @property {number} turnosLeft  cuenta regresiva en marcha: turnos que le quedan (0 = no hay cuenta en marcha)
 * @property {Owner} owner        color actual (cambia al ser capturada)
 * @property {Owner} deckOwner    de qué mano salió: a ese cementerio vuelve
 * @property {Owner} originalOwner de qué mazo es (se devuelve al terminar la partida)
 * @property {number} position   casilla del tablero, o -1
 * @property {boolean} leftBoard ya salió del tablero alguna vez (activador 7 al volver)
 * @property {string|undefined} exileReason "sacrificio" | "destierro" | "subasta"
 * @property {number} firstBonus bonus de quien inicia (+1 a sus 4 lados; 0 = ninguno). Modo "first_card": persiste mientras la carta esté en el tablero y se borra al salir; modo "all_cards_attack": solo dura el turno de colocación. Informativo: la capa gráfica lo muestra; el motor lo recalcula con E.firstCardBonus
 * @property {number|null} orientacion orientación fija en el tablero (ORIENTACION_POR_DUENO): 0 (la colocó el jugador 1, azul) o 180 (el 2, rojo); null fuera del tablero o con la regla apagada (cuenta como 0). No cambia al capturarla
 *
 * @typedef {Object} Side  lo que tiene cada jugador
 * @property {EngineCard[]} deck       mazo (la última es la próxima que se roba)
 * @property {EngineCard[]} hand
 * @property {EngineCard[]} graveyard
 * @property {EngineCard[]} exile      "Destierro"
 * @property {number} mana
 * @property {number} damage           daño hecho al rival (su vida = startLife − damage del otro)
 * @property {number} startLife
 * @property {number} turns            turnos jugados (−1: salta el robo de su 2.º turno, experimento)
 * @property {number} manaActions      acciones de maná hechas en el turno en curso (sacrificio de mano, Exhumar): para TEMPLANZA
 * @property {number|undefined} prevManaActions  acciones de maná de su turno anterior (undefined: todavía no terminó su primer turno)
 * @property {{horizontal: boolean, vertical: boolean, diagonal: boolean}} triada  marcadores de VICTORIA_TRIADA (se sustituye por un objeto nuevo al cambiar, nunca se muta)
 *
 * @typedef {Object} GameState
 * @property {Object} rules           constantes (ver Engine.DEFAULT_RULES); se leen en vivo
 * @property {number} seed
 * @property {number} [esquina] esquina de inicio de los efectos (0-3, en sentido horario desde arriba a la izquierda); undefined con ESQUINA_INICIO apagada
 * @property {number} rngState
 * @property {Array<EngineCard|undefined>} board
 * @property {number[]|undefined} elements   elemento de cada casilla (undefined: regla apagada)
 * @property {Side} player
 * @property {Side} opponent
 * @property {Owner} turn
 * @property {Owner} first          quién inició la partida
 * @property {string} phase          "turn" | "placed" | "resolved" | "over"
 * @property {number} extraDraws     cartas extra tomadas en este turno
 * @property {number} exhumes        Exhumaciones hechas en este turno (límite EXHUMAR_PER_TURN)
 * @property {Owner|undefined} loser
 * @property {Array<Owner|undefined>} nexos  dueño actual de cada casilla de NEXUS_CELLS (mismo orden; undefined = libre); se sustituye por un array nuevo al cambiar (VICTORIA_NEXOS)
 * @property {boolean|undefined} anulada  partida anulada (acción "anular", juego en red): termina sin ganador
 * @property {string|undefined} loseReason  "nexos" | "triada" (condiciones de victoria alternativas: loser = el rival de quien las logra) | "rendicion" (acción rendirse) | "abandono" (acción abandono: desconexión en red) | "mana" | "moves" (sin jugadas: NO_MOVES_LOSS) | "deck" (no pudo hacer el robo obligatorio de su turno: EMPTY_DECK_LOSS) | "cards" (empieza su turno sin cartas) | "hand" (se quedó sin cartas en
 *   la mano en su propio turno, antes de colocar: el turno solo termina al poner una carta)
 * @property {{owner: Owner, cost: number}|undefined} pendingCost
 * @property {{card: EngineCard, position: number, captured: EngineCard[]}|undefined} lastPlay
 * @property {number} fullBoardCount
 * @property {number} sacrificedCount
 * @property {Array<{card: EngineCard, code: number, owner: Owner}>} abilityLog
 * @property {EngineCard[]} timed     cartas con una habilidad de duración limitada en marcha (turnosLeft > 0)
 * @property {Object[]} history      acciones aplicadas, en orden (para repetir la partida)
 * @property {number} nextUid
 *
 * @typedef {Object} Action
 * @property {"play"|"resolve"|"endTurn"|"sacrifice"|"drawExtra"|"banish"|"move"|"exhume"|"auction"|"graveyardSacrifice"} type
 *   "exhume" (EXHUMAR): sacrificar una carta del PROPIO cementerio del jugador en turno (coste simple), antes de colocar.
 *   "graveyardSacrifice": alias antiguo de "exhume" (con BONUS_EXHUMAR activa); con la regla apagada conserva el comportamiento
 *   anterior (sacrificio desde el cementerio de `owner`, ×SACRIFICE_MANA_MULTIPLIER, sin comprobar turno ni fase).
 * @property {number|"random"|"top"} [index]   carta (play, sacrifice, banish, exhume, graveyardSacrifice, move)
 * @property {number} [position]               casilla (play)
 * @property {Owner} [owner]                   graveyardSacrifice (con "exhume" es opcional: debe ser el jugador en turno)
 * @property {Owner} [fromOwner]               move
 * @property {"hand"|"deck"|"graveyard"} [from]  move
 * @property {Owner} [toOwner]                 move
 * @property {"hand"|"deck"|"graveyard"|"exile"} [to]  move
 *
 * @typedef {Object} GameEvent
 * @property {string} type
 *
 * EVENTOS DE LAS CONDICIONES DE VICTORIA ALTERNATIVAS (16-dic-2026; salen tras los bonos y la racha de la jugada y antes de "victoria"; con la regla apagada no sale ninguno):
 *   {type: "nexo", casilla, jugador, gana, nexos}   una casilla Nexo cambió de dueño: casilla (0-15), jugador = el dueño que la pierde (gana false) o la gana (gana true),
 *                                                   nexos = cuántas tiene ese dueño al terminar la jugada. Si cambia de color: primero el que la pierde, luego el que la gana
 *   {type: "triadaMarcador", jugador, direccion: "horizontal"|"vertical"|"diagonal", enciende}   solo en cambios reales
 *   {type: "victoria", jugador, motivo: "triada"|"nexos"}   justo antes de "gameOver" (cuyo reason es ese motivo)
 *
 * EVENTOS DE BONOS DE MANÁ (formato para la capa gráfica y la IA).
 * Cada concesión de maná de un bono emite UN evento (un bono por tipo y jugada; ELEMENTAL suma sus líneas en uno solo):
 *
 *   {type: "bonus", tipo, jugador, cantidad, origen, mana, nivel?, cartas?, carta?, danio?}
 *     tipo      "PLUS"|"SUPER"|"ELEMENTAL"|"DOMINIO"|"HUMILLACION"|"NEXO"|"COMBO"
 *               |"TRIADA"|"VINCULO"|"ASEDIO"|"RACHA"
 *               |"FURIA"|"EXHUMAR"|"UMBRAL"|"TEMPLANZA"
 *     jugador   Owner que RECIBE el maná (FURIA: quien recibió el daño; los demás: quien juega / actúa / empieza turno)
 *     cantidad  maná ganado (> 0)
 *     origen    number[] (posiciones del tablero de las cartas que lo originan; ver abajo) o, para los bonos de recursos,
 *               "cementerio" (EXHUMAR) | "vida" (FURIA) | "orbe" (TEMPLANZA)
 *     mana      maná del jugador DESPUÉS de esta concesión (para sincronizar el contador)
 *     nivel     solo ELEMENTAL: 1 (PRISMA) | 2 (AFINIDAD) | 3 (ELEMENTAL), el mejor nivel logrado en la jugada
 *     cartas    (PLUS, ELEMENTAL, TRIADA: posiciones de las cartas de las líneas que lo dan; SUPER, DOMINIO,
 *               HUMILLACION, ASEDIO: posiciones de las cartas capturadas que lo dan; VINCULO: las vecinas vinculadas;
 *               RACHA: [casilla colocada])
 *     carta     EXHUMAR: la EngineCard sacrificada
 *     danio     FURIA: el daño del golpe
 *     nivel     (también) RACHA: la racha lograda
 *   Orígenes de los bonos de jugada (number[]): PLUS/ELEMENTAL/TRIADA = casillas de las cartas de las líneas que lo dan
 *   (las cartas ya habrán salido al cementerio cuando llegue el evento, pero las posiciones se conservan); SUPER/ASEDIO =
 *   casillas de las cartas capturadas; DOMINIO/HUMILLACION = [casilla de la carta colocada] (las capturadas
 *   en `cartas`); NEXO, COMBO, RACHA = [casilla colocada]; VINCULO = la colocada y sus vecinas vinculadas.
 *   UMBRAL (no es bono de jugada: no cuenta para Combo ni multiplicadores): se emite justo después del bono EXHUMAR (origen "cementerio").
 *
 *   Orden: los bonos de jugada salen DEL MENOR AL MAYOR por `cantidad` (empate: E.BONUS_TIE_ORDER) y COMBO siempre el último.
 *   Van después de los eventos de capturas, líneas (y FURIA, que se emite justo después del daño), y antes del evento heredado "combo".
 *   EXHUMAR: "sacrifice", "exile", "ability" (si EXHUMAR_TRIGGERS) y por último "bonus".
 *   TEMPLANZA: después del evento "turn" del jugador que empieza.
 *
 *   MULTIPLICADORES (RESILIENCIA, ULTRA): tras sumar todos los bonos de jugada (incluidos NEXO y COMBO), si la suma `base` > 0 y el factor
 *   (1 + RESILIENCIA + ULTRA, tope MULTIPLICADOR_MAX) > 1, se emite {type: "multiplicador", jugador, tipos: ["RESILIENCIA","ULTRA"] (los
 *   activos), base, multiplicador, total, extra: total - base, mana} DESPUÉS de los "bonus" y ANTES de "combo". Los "bonus" conservan su
 *   cantidad sin multiplicar; `extra` se suma al maná del jugador. No afecta a daño, Sacrificio, Exhumar, Umbral, ¡BONUS! ni FURIA.
 *   RESILIENCIA: vida propia <= RESILIENCIA_VIDA ("absoluto") o vida rival - propia >= RESILIENCIA_DIFERENCIA ("relativo"), con las vidas
 *   ANTES del daño de la jugada. ULTRA: >= ULTRA_TIPOS tipos distintos de bono de jugada (sin NEXO ni COMBO).
 *   ¡VENTAJA! (BONUS_VENTAJA, 17-dic-2026, sustituye a ¡PRIMER GOLPE!): SOLO quien inicia la partida, en la jugada que forma su primera línea:
 *   suma VENTAJA_MULTIPLICADOR - 1 al factor (×2). Como los otros multiplicadores, solo si hay bonos (una línea de 3 sola no da maná; una de 4,
 *   con ¡PLUS!, sí): tipos incluye "VENTAJA".
 *   ¡RETORNO! (BONUS_RETORNO, 17-dic-2026): si quien ganó la subasta de cartas forma la PRIMERA línea de la partida (de los dos jugadores),
 *   recupera del Destierro a su mano cartas que desterró al pujar: 1 con una línea de 3, 2 con 4, 3 con 5... (cartas retiradas - LINE_LENGTH + 1),
 *   como mucho las que perdió y las que quepan en la mano, en el orden en que las ofreció. Si el rival forma línea antes, se pierde la ocasión.
 *   Evento {type: "retorno", jugador, cartas} tras los bonos; no es maná: no cuenta para Combo ni multiplicadores.
 *   ¡PRIMER GOLPE! (FIRST_PLAYER_LINE_BONUS_DAMAGE): {type: "primerGolpe", jugador, danio, posiciones} justo después de "lines"; da daño (ya
 *   incluido en lines.damage), no maná: no cuenta para Combo ni para los multiplicadores.
 *   RACHA: {type: "racha", jugador, nivel} cuando la racha de quien juega queda en >= 1 y {type: "rachaRota", jugador, nivel: anterior}
 *   al romperse una racha de >= 2; ambos se emiten al final de la resolución (después de "combo"), también con tablero lleno.
 *
 *   Compatibilidad: el evento heredado {type: "combo", owner, combo} se sigue emitiendo tras los bonos de jugada (nunca
 *   FURIA/EXHUMAR/UMBRAL/TEMPLANZA) cuando hay alguno; `combo` es {removed, plus, capture, elemental, elementalLevel,
 *   dominio, humillacion, nexo, multiple, triada, vinculo, asedio, racha, base, multiplicador,
 *   tiposMultiplicador, total, bonuses}: los campos antiguos se mantienen
 *   (capture = SUPER, multiple = COMBO, elemental = maná del bono ELEMENTAL) y `total` ya incluye todos los bonos de
 *   jugada y el multiplicador; `bonuses` es la lista de los eventos "bonus" de la jugada (sin multiplicar).
 *
 * Otros eventos nuevos: {type: "sacrifice", ...,
 * from: "graveyard", exhume: true} para EXHUMAR (el "sacrifice" de la mano no cambia).
 */
var Engine = (function() {
	var E = {};

	/** Jugadores. */
	E.PLAYER = true;
	E.OPPONENT = false;

	/** Códigos de los elementos (los mismos del GDD y del catálogo). */
	E.ELEMENTS = {NEUTRAL: 0, FUEGO: 1, AGUA: 2, TIERRA: 3, RAYO: 4, HIELO: 5, VIENTO: 6, VENENO: 7, BOSQUE: 8};
	E.NEUTRAL = 0;

	/** HABILIDADES: APAGADAS (decisión del usuario, 1-ene-2027: el juego de cartas no tiene habilidades). El catálogo ya no trae "hability", "activa" ni
	 *  "turnos", así que este mecanismo nunca se activa; se conserva inactivo, como otras reglas retiradas, para no tocar lo que funciona.
	 *  Activadores (campo "activa" de la carta): */
	E.TRIGGERS = [
		"",
		"Al colocar esta carta en el tablero,",           // 1
		"Al sacrificar esta carta,",                      // 2
		"Cuando esta carta se retira del tablero,",       // 3
		"Mientras esta carta esté en el tablero,",        // 4 (aura)
		"Mientras esta carta esté en tu mano,",           // 5
		"Para invocar esta carta,",                       // 6
		"Si esta carta revive y vuelve al tablero,",      // 7
		"Si esta carta está en tu cementerio,"            // 8 (aura)
	];
	E.AURA_BOARD = 4;
	E.AURA_GRAVEYARD = 8;

	/**
	 * Reglas por defecto. El juego en el navegador pasa `Game` (que define estas mismas constantes) para
	 * que el menú y las pruebas puedan cambiarlas en vivo.
	 */
	E.DEFAULT_RULES = {
		BOARD_SIZE: 4,
		HAND_SIZE: 7,
		// MANO SIN LÍMITE (decisión del usuario, 21-dic-2026): 0 = sin tope (por defecto); un número > 0 = tope de cartas en la mano como antes
		// (14; queda para experimentos en Pruebas). Úsese siempre E.handFull / E.handLimit.
		MAX_HAND: 0,
		// MAZO LEGAL (decisión del usuario, 21-dic-2026): al menos MIN_DECK_CARDS cartas (E.validateDeck). Las reglas guardadas de partidas
		// antiguas no traen esta clave: se aplica el mínimo anterior (HAND_SIZE + 1 con EMPTY_DECK_LOSS).
		MIN_DECK_CARDS: 33,
		CARD_COPIES: 1,
		START_LIFE: 20,
		START_MANA: 20,
		FIRST_PLAYER_EXTRA_MANA: 0,
		FIRST_PLAYER_EXTRA_LIFE: 0,
		// Bonificador de carta de quien inicia ("blindaje"). RETIRADO por decisión del usuario (13-nov-2026): FIRST_PLAYER_CARD_BONUS vale 0 por
		// defecto y no tiene ningún efecto (ni en el motor, ni en pantalla, ni en la IA). El código se conserva desactivado (como DOMINIO)
		// por si se retoma; las pruebas que lo cubren lo activan explícitamente. La regla que tuvo (13-nov-2026): "La primera carta colocada por quien comienza recibe +1 a
		// sus valores hasta que la carta abandone el tablero." Se suma al ±1 de la casilla elemental; no cambia el valor impreso (HUMILLACIÓN/
		// DOMINIO, maná y coste usan el impreso). MODE:
		//   "first_card" (defecto): solo la PRIMERA carta que coloca quien inicia (state.firstCardPlaced); el bonus es de la carta (card.firstBonus)
		//     y persiste mientras esté en el tablero: ataca y también se defiende con él. Se pierde al salir del tablero (línea, tablero lleno,
		//     destierro, lo que sea) y no se recupera si vuelve.
		//   "all_cards_attack" (decisión del 12-nov-2026): TODAS las cartas de quien inicia, solo al atacar al colocarlas (no persiste: se
		//     borra al acabar el turno). TURNS (solo en este modo): 0 = toda la partida; N = primeros N turnos propios de quien inicia.
		// KEEP_ON_CAPTURE (solo "first_card"): si la carta con bonus es capturada, true = lo conserva (regla literal), false = lo pierde.
		// CAP: tope del valor resultante (impreso + elemento + bonus); null = sin tope (puede llegar a 11 o más). El bonus nunca baja un valor
		// que ya superara el tope. FIRST_PLAYER_CARD_BONUS 0 = sin bonus.
		FIRST_PLAYER_CARD_BONUS: 0,
		FIRST_PLAYER_CARD_BONUS_MODE: "first_card",
		FIRST_PLAYER_CARD_BONUS_KEEP_ON_CAPTURE: true,
		FIRST_PLAYER_CARD_BONUS_TURNS: 0,
		FIRST_PLAYER_CARD_BONUS_CAP: 10,
		SECOND_PLAYER_EXTRA_CARDS: 0,       // cartas extra en la mano inicial del 2.º jugador (negativo = menos: p. ej. -1 = empieza con 6)
		SECOND_PLAYER_SKIPS_FIRST_DRAW: false,   // el 2.º jugador tampoco roba en su 2.º turno (hoy no roba en el 1.º y roba desde el 2.º)
		// ---- PALANCAS DE EQUILIBRIO (13-nov-2026; todas DESACTIVADAS por defecto: el usuario decidirá cuál usar; ver README, "Equilibrio")
		FIRST_PLAYER_EXTRA_CARDS: 0,             // cartas extra en la mano inicial de quien inicia (1 = empieza con 8)
		FIRST_PLAYER_DRAWS_FIRST_TURN: false,    // true: quien inicia también roba en su 1.er turno (equivale a FIRST_PLAYER_EXTRA_CARDS + 1)
		FIRST_PLAYER_MANA_PER_TURN: 0,           // maná que recibe quien inicia al empezar cada uno de sus primeros turnos (el 1.º incluido)
		FIRST_PLAYER_MANA_PER_TURN_TURNS: 0,     // cuántos de sus turnos lo recibe (0 = toda la partida)
		SECOND_PLAYER_NO_CAPTURE_FIRST_TURN: false,   // true: el 2.º jugador no captura con la primera carta que coloca (palanca antigua; con solo una carta en el tablero equivale a FIRST_CARD_PROTECTED)
		// PRIMERA CARTA PROTEGIDA (13-nov-2026; DESACTIVADA por defecto: el usuario la sustituyó por la regla de colocación D, ver abajo; el código se
		// conserva como palanca configurable). Con true: la primera carta de la partida (la de quien inicia) es inmune a captura durante el turno
		// siguiente (el primer turno del rival); al terminar ese turno pierde la protección. Es inmunidad POR CARTA (card.protected), no "el 2.º no
		// captura nada": el 2.º jugador sí puede colocar adyacente y cobra sus demás bonos (Nexo, etc.).
		FIRST_CARD_PROTECTED: false,
		// PROTECCIÓN EN SOLITARIO (decisión del usuario; unificada el 23-nov-2026: UNA sola mecánica, la de la primera carta): una carta
		// colocada sin ninguna carta en sus 4 lados (arriba, derecha, abajo, izquierda) BLOQUEA las casillas vacías de esos lados para el rival
		// durante su turno siguiente (velo y escudo; no puede colocar ahí, así que no puede voltearla) y lleva el escudo azul (card.soloProtected;
		// se quita al terminar ese turno). Si el bloqueo dejara al rival sin ninguna casilla, se levanta ese turno (y la carta sigue sin poder
		// capturarse).
		// 24-nov-2026 (decisión del usuario, para equilibrar): ACTIVA, pero SOLO para la primera carta de la partida (la de quien inicia,
		// SOLO_PROTECTION_FIRST_ONLY true); con FIRST_ONLY false, cualquier carta colocada sola durante toda la partida (opción experimental).
		SOLO_PROTECTION: true,
		SOLO_PROTECTION_FIRST_ONLY: true,
		// ORIENTACIÓN FIJA POR DUEÑO (decisión del usuario, 10-dic-2026): cada carta toma la orientación de quien la COLOCA: 0° el jugador 1
		// (azul, abajo) y 180° el jugador 2 (rojo, arriba); su valor "de arriba" apunta siempre hacia el rival (arriba<->abajo e izquierda<->derecha
		// para las de 180°). Al capturarla conserva su orientación; al salir del tablero la pierde. false = todas a 0° (como antes).
		// 14-dic-2026 (decisión del usuario): APAGADA por defecto: en pantalla todas las cartas van al derecho; el giro queda solo para el juego físico.
		ORIENTACION_POR_DUENO: false,
		// ESQUINA DE INICIO (decisión del usuario, 14-dic-2026): cada partida sortea una esquina del tablero (state.esquina) y todo efecto en serie se
		// resuelve desde ella como se lee un libro (E.ordenLectura). false = desde los ojos del jugador activo (regla anterior, 10-dic-2026).
		ESQUINA_INICIO: true,
		// SUBASTA DE INICIO (23-nov-2026; desactivada el 24-nov-2026 y REACTIVADA el 27-nov-2026, decisión del usuario): antes de
		// empezar cada jugador ofrece en secreto maná por iniciar; empieza quien ofrece más y se le descuenta; empate = sorteo. Máximo
		// AUCTION_MAX_BID (null = START_MANA − 1 = 19).
		START_AUCTION: true,
		// MODO DE LA SUBASTA (27-nov-2026, decisión del usuario): "cartas" (por defecto) = cada jugador ofrece en secreto de 0 a
		// AUCTION_MAX_CARDS cartas de SU mano; solo se revela la cantidad; quien ofrece más inicia y sus cartas van al Destierro boca arriba
		// (sin maná ni habilidades: no es un sacrificio); el otro las recupera sin revelarlas; empate (también 0/0) = sorteo, y solo el
		// ganador del sorteo destierra su oferta. "mana" = la subasta de maná anterior (AUCTION_MAX_BID).
		AUCTION_MODE: "cartas",
		AUCTION_MAX_CARDS: 6,             // 6 (27-nov-2026, decisión del usuario; antes 3): la mano inicial tiene 7 y hay que quedarse con 1 para jugar
		// MANÁ VOLÁTIL (decisión del usuario, 23-nov-2026; ACTIVO por defecto): el maná de los bonos de jugada de VOLATILE_BONUSES caduca al
		// final del siguiente turno de quien lo ganó si no lo gasta (al pagar se gasta primero el volátil, el más antiguo antes). HUMILLACIÓN
		// y NEXO (y sacrificios, Exhumar, ¡BONUS!, FURIA) son permanentes. Evento "volatile" {owner, amount, mana} al caducar.
		// MAZO VACÍO (decisión del usuario, 16-dic-2026; antes, desde el 23-nov-2026, era inmediata): pierde ("deck") quien al empezar su turno debe
		// robar y no tiene cartas en el mazo. Vaciar el mazo no hace perder: esa jugada y el turno del rival se juegan. No hay robo obligatorio
		// en el primer turno de cada jugador ni con la mano llena si MAX_HAND > 0.
		EMPTY_DECK_LOSS: true,
		// SIN JUGADAS (decisión del usuario, 27-nov-2026; ACTIVA): la mano vacía ya no es derrota por sí misma ("hand"); pierde ("moves") el
		// jugador en turno que no tiene ninguna colocación legal ni sacrificando de la mano ni exhumando (E.hasLegalPlay); se comprueba al
		// empezar su turno y tras cada acción suya (sacrificar la última carta deja sin jugadas). false = la regla anterior ("hand"/"cards").
		NO_MOVES_LOSS: true,
		VOLATILE_MANA: false,             // ELIMINADO el 24-nov-2026 (decisión del usuario: todo el maná en un solo contador); el código queda inactivo
		VOLATILE_BONUSES: ["PLUS", "SUPER", "ELEMENTAL", "DOMINIO", "COMBO"],
		AUCTION_MAX_BID: null,
		FIRST_PLAYER_LINE_BONUS_DAMAGE: 0,      // ¡PRIMER GOLPE! (activa del 15 al 17-dic-2026; la sustituye ¡VENTAJA!, BONUS_VENTAJA): daño extra de las líneas de quien inicia (se suma al número de cartas); 0 = apagada
		FIRST_PLAYER_LINE_BONUS_MODE: "first",   // "first" = solo su primera línea de la partida; un número N = sus primeras N líneas; "all" = todas sus líneas
		FIRST_PLAYER_FIRST_CARD_FREE: false,     // true: la primera carta de quien inicia no cuesta maná
		// REGLA DE COLOCACIÓN, opción D (decisión del usuario, 13-nov-2026; ACTIVA por defecto): la primera carta del 2.º jugador no puede colocarse en
		// las casillas de los LADOS (arriba, abajo, izquierda, derecha) de la primera carta de quien empieza, para protegerla (en TRIKA solo se captura
		// por los lados, así que las diagonales sí se permiten). 0 = desactivada; N = distancia mínima (con 2 y "manhattan": solo la adyacencia ortogonal).
		// Solo afecta a esa jugada (si la primera carta ya salió del tablero, o no queda ninguna casilla válida, no se aplica).
		SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE: 0,   // 0 desde el 23-nov-2026 (decisión del usuario): la protección de la primera carta es la PROTECCIÓN EN SOLITARIO (SOLO_PROTECTION) y se apaga con ella; antes 2
		SECOND_PLAYER_FIRST_CARD_DISTANCE_METRIC: "manhattan",   // "manhattan" (solo la adyacencia ortogonal: por defecto) | "chebyshev" (prohíbe también la diagonal)
		MANA_PER_TURN: 0,
		SACRIFICE_MANA_MULTIPLIER: 1,           // (20-nov-2026, experimento) el sacrificio de la mano da el coste simple; antes 2 (el doble)
		SACRIFICE_DOUBLE_ONLY_TRAILING: false,  // (18-nov-2026; desactivada el 20-nov-2026) el ×SACRIFICE_MANA_MULTIPLIER solo para quien tiene menos vida que el rival; si no, ×1
		LINE_LENGTH: 3,
		MANA_CHARGE: "start",
		EXTRA_DRAWS_PER_TURN: 1,
		ELEMENT_CHANCE: 0.4096,
		// Las casillas Nexo (NEXUS_CELLS, las 4 esquinas) son casillas especiales SIN elemento (decisión del 13-nov-2026): con BONUS_NEXO o VICTORIA_NEXOS activo el sorteo
		// de elementos del tablero (inicio y tras tablero lleno) no pone elemento en ellas; las otras 12 casillas conservan ELEMENT_CHANCE.
		NEXUS_NO_ELEMENT: true,
		ELEMENTAL: true,
		MAX_LEVEL: 5,
		MAX_DECK_MANA: 300,
		// Mazo de quien no trae uno (createGame con catálogo y sin decks). "mazo" (22-dic-2026, decisión del usuario) = uno de los 100 mazos
		// hechos de la base TRIKA, al azar (E.mazoHecho; si el catálogo no los trae, "set"). "set" (25-nov-2026) = sub-mazo sorteado de un set
		// (E.setDeck: misma lógica que el script 7 de la base TRIKA), "random" = cartas al azar de todo el catálogo (E.randomDeck, antes).
		// Si el catálogo no trae el campo `set` en al menos 2 sets, se usa "random".
		DECK_MODE: "mazo",
		SET_DECK_LEVELS: [6, 12, 24, 12, 6],   // cartas por nivel 1..5 (60 % de las 10/20/40/20/10 del set)
		SET_DECK_EXCLUDE_RARITY: [4, 7],       // sin triples (4) ni perfectas (7)
		SET_DECK_TRIES: 200,                   // sorteos para conseguir los 8 elementos

		// ---- bonos de maná (decisión del 12-nov-2026; cada uno se puede apagar para medirlo por separado)
		// Bonos de la jugada (los recibe quien coloca):
		BONUS_PLUS: true,                 // +1 por carta retirada del tablero más allá de LINE_LENGTH
		BONUS_SUPER: true,                // +1 por carta capturada más allá de la primera
		BONUS_ELEMENTAL: true,           // por línea de cartas todas elementales (elemento de la carta, no de la casilla)
		BONUS_ELEMENTAL_LEVELS: [1, 2, 3], // maná por nivel: [todas distintas (PRISMA), al menos 2 iguales (AFINIDAD), todas iguales (ELEMENTAL)]
		BONUS_DOMINIO: true,              // captura con un lado de valor IMPRESO A (10), sea cual sea su valor efectivo (9 en casilla con −1, 11 con +1); reactivado el 23-nov-2026 (maná volátil)
		DOMINIO_VALUE: 1,
		// (24-nov-2026, decisión del usuario) "defense": DOMINIO premia capturar una carta por su lado A (10 impreso): el A debilitado (−1 en una
		// casilla de otro elemento) cae ante un valor mayor, o un A normal ante un A reforzado; "attack" = la regla anterior (capturar con tu lado A)
		DOMINIO_MODE: "defense",
		BONUS_HUMILLACION: true,          // captura con un lado de valor IMPRESO 1
		HUMILLACION_VALUE: 2,
		// BONOS NUEVOS («bonos y combos»; encendidos por defecto desde el 15-dic-2026, paquete «Suave»). «Coste» = card.mana. Se evalúan en el tablero tras las capturas y
		// antes de retirar las líneas. Todos cuentan para COMBO.
		BONUS_TRIADA: true,               // por línea, todas las cartas con el mismo coste: +(n-2)
		BONUS_VINCULO: true,              // la carta colocada es elemental y tiene vecinas ortogonales tuyas de su mismo elemento: VINCULO_NIVELES[min(n,3)-1]
		VINCULO_NIVELES: [1, 2, 3],
		BONUS_ASEDIO: true,               // por carta capturada cuyas 4 vecinas ortogonales son tuyas: +ASEDIO_VALUE
		ASEDIO_VALUE: 2,
		ASEDIO_BORDES: true,              // true (por defecto desde el 15-dic-2026: sin bordes casi nunca ocurre): el borde del tablero cuenta como lado cerrado; false: una casilla de borde nunca cuenta
		BONUS_RACHA: true,                // turnos seguidos formando una línea: el n-ésimo da min(n-1, RACHA_MAX); si no formas línea, la racha vuelve a 0
		RACHA_MAX: 5,
		BONUS_UMBRAL: true,               // al exhumar con >= UMBRAL_MIN cartas en tu cementerio (antes de exhumar): +UMBRAL_VALUE (no es bono de jugada)
		UMBRAL_MIN: 7,
		UMBRAL_VALUE: 1,
		// MULTIPLICADORES de la suma de los bonos de jugada (NEXO y COMBO incluidos): factor = 1 + RESILIENCIA + ULTRA, tope MULTIPLICADOR_MAX
		BONUS_RESILIENCIA: true,          // con poca vida (o muy por detrás) los bonos de la jugada valen más
		RESILIENCIA_MODO: "absoluto",     // "absoluto": vida propia <= RESILIENCIA_VIDA | "relativo": vida rival - propia >= RESILIENCIA_DIFERENCIA (vidas antes del daño de la jugada)
		RESILIENCIA_VIDA: 5,
		RESILIENCIA_DIFERENCIA: 5,
		BONUS_ULTRA: true,                // (nuevo significado) >= ULTRA_TIPOS tipos distintos de bono de jugada (sin NEXO ni COMBO): suma +1 al factor; el ULTRA antiguo (línea de borde a borde) se eliminó
		ULTRA_TIPOS: 3,
		BONUS_VENTAJA: true,              // ¡VENTAJA! (17-dic-2026): solo quien inicia la partida, en la jugada de su primera línea, multiplica el maná de los bonos
		VENTAJA_MULTIPLICADOR: 2,         // ×2 (suma 1 al factor)
		BONUS_RETORNO: true,              // ¡RETORNO! (17-dic-2026): quien ganó la subasta de cartas recupera cartas desterradas si forma la primera línea de la partida
		MULTIPLICADOR_MAX: 3,
		BONUS_NEXO: true,                // colocar en una casilla Nexo (+NEXO_VALUE); retirado y devuelto el 17-dic-2026 (decisión del usuario: hace falta para el equilibrio)
		NEXO_VALUE: 1,
		NEXUS_CELLS: [0, 3, 12, 15],      // casillas Nexo (esquinas del 4x4; posiciones del motor: fila * BOARD_SIZE + columna); null = esquinas de BOARD_SIZE
		// CONDICIONES DE VICTORIA ALTERNATIVAS (decisión del usuario, 16-dic-2026): se miran al terminar de resolverse la jugada de quien las logra,
		// solo si nadie quedó a 0 de vida ni perdió ya (la vida manda; los dos a 0 = empate)
		VICTORIA_NEXOS: true,             // gana quien, al terminar su jugada, tiene cartas de su color en las 4 casillas de NEXUS_CELLS (cuenta el dueño actual; aunque BONUS_NEXO esté apagado)
		NEXOS_VIDA_CIERRE: 10,            // (24-dic-2026, decisión del usuario) la Conquista de Nexos solo vale mientras los DOS jugadores tengan más de esta vida; al bajar alguno, los Nexos se cierran (state.nexos vacío, evento "nexosCerrados"). 0 o ausente (partidas guardadas antiguas) = nunca
		VICTORIA_TRIADA: true,            // gana quien, al terminar su jugada, tiene encendidos los 3 marcadores side.triada (horizontal, vertical, diagonal); la línea del rival los apaga todos
		BONUS_COMBO: true,                // +1 por cada tipo de bono de jugada más allá del primero
		COMBO_MAX: null,                  // tope del bono COMBO (null = sin tope)
		COMBO_COUNTS: ["PLUS", "SUPER", "ELEMENTAL", "DOMINIO", "HUMILLACION", "TRIADA", "VINCULO", "ASEDIO", "RACHA"],  // tipos que cuentan para COMBO (NEXO no por defecto)
		// Bonos de recursos:
		BONUS_FURIA: false,               // (desactivada el 20-nov-2026, decisión del usuario; código y pruebas se conservan) quien recibe daño gana floor(daño / FURIA_DAMAGE_PER_MANA) de maná por golpe, salvo si queda con vida <= 0
		FURIA_DAMAGE_PER_MANA: 1,         // (20-nov-2026, experimento) 1 = +1 de maná por cada punto de daño recibido; antes 2 (la mitad)
		// EXHUMAR (rediseñado y ACTIVO desde el 23-nov-2026, decisión del usuario): sacrificar una o más cartas del propio cementerio, cada una
		// da EXHUMAR_VALUE de maná (1; no su coste), sin límite por turno y sin activar su habilidad «Al sacrificar». Valores anteriores (21-nov):
		// EXHUMAR_VALUE null (= coste × EXHUMAR_MULTIPLIER), EXHUMAR_PER_TURN 1, EXHUMAR_TRIGGERS true.
		BONUS_EXHUMAR: true,              // acción "exhume": sacrificar del propio cementerio
		EXHUMAR_VALUE: null,              // maná por carta exhumada (null = su coste × EXHUMAR_MULTIPLIER; desde el 25-nov-2026, decisión del usuario; antes 1)
		EXHUMAR_MULTIPLIER: 1,            // (solo con EXHUMAR_VALUE null) maná = coste × esto
		EXHUMAR_PER_TURN: null,           // máximo de exhumaciones por turno (null = sin límite)
		EXHUMAR_TRIGGERS: false,          // true: la carta exhumada activa su habilidad de activador 2 («Al sacrificar»)
		EXHUMAR_LIFE_COST: 1,             // (24-nov-2026, decisión del usuario) vida que pierde quien exhuma, por carta (0 = sin coste; con vida <= 0 pierde)
		// OFRENDA (acción "offering": carta superior del mazo al Destierro): ELIMINADA el 27-nov-2026 (decisión del usuario: chocaba con las otras mecánicas; queda Exhumar)
		BONUS_TEMPLANZA: false,           // (¡BONUS!; desactivado el 23-nov-2026, decisión del usuario; código y pruebas se conservan) +TEMPLANZA_VALUE al empezar el turno si en el anterior no hubo acciones de maná
		TEMPLANZA_VALUE: 1,
		// REGLAS DE VIDA BAJA / DE REMONTADA (13-nov-2026; TODAS DESACTIVADAS por defecto; se miden con `npm run palancas`). "vida < N" = vida estrictamente menor; 0 = regla apagada.
		// Dirección A (partidas más decididas): castigan a quien va mal de vida.
		LOW_LIFE_SACRIFICE_LIFE: 0,       // con vida < N, el sacrificio de la mano da coste × LOW_LIFE_SACRIFICE_MULTIPLIER en vez de × SACRIFICE_MANA_MULTIPLIER (1 = pierde el ×2; 3 = «último aliento»)
		LOW_LIFE_SACRIFICE_MULTIPLIER: 1,
		LOW_LIFE_NO_TEMPLANZA_LIFE: 0,    // con vida < N no recibes TEMPLANZA al empezar tu turno
		LOW_LIFE_NO_FURIA_LIFE: 0,        // si un golpe te deja con vida < N no ganas FURIA
		LOW_LIFE_NO_EXHUME_LIFE: 0,       // con vida < N no puedes Exhumar (error "life")
		// Dirección B (más remontadas): ayudan a quien va mal.
		FURIA_TRAILING_DAMAGE_PER_MANA: 0, // > 0: si tras el golpe tienes MENOS vida que el rival, FURIA da floor(daño / esto) (1 = +1 por daño) en vez de FURIA_DAMAGE_PER_MANA
		LOW_LIFE_LINE_BONUS_LIFE: 0,      // con vida < N (al empezar a resolver la jugada) tus líneas hacen LOW_LIFE_LINE_BONUS_DAMAGE de daño extra («último aliento»)
		LOW_LIFE_LINE_BONUS_DAMAGE: 1,
		LOW_LIFE_EXHUME_LIFE: 0,          // con vida < N puedes Exhumar LOW_LIFE_EXHUME_PER_TURN veces por turno
		LOW_LIFE_EXHUME_PER_TURN: 2,
		LEADER_NO_TEMPLANZA_LEAD: 0,      // si vas ganando por >= N de vida no recibes TEMPLANZA
		LEADER_NO_COMBO_LEAD: 0,          // si vas ganando por >= N de vida (al colocar) tu ¡COMBO! no da maná
		TRAILING_MANA_LEAD: 0,            // si empiezas tu turno con >= N de vida menos que el rival, ganas TRAILING_MANA de maná (sin evento ni bono visible)
		TRAILING_MANA: 1
	};

	/** Orden de los bonos de jugada con igual cantidad (de menor a mayor intensidad visual). COMBO va siempre al final. */
	E.BONUS_TIE_ORDER = ["NEXO", "SUPER", "PLUS", "DOMINIO", "TRIADA", "VINCULO", "ASEDIO", "RACHA", "ELEMENTAL", "HUMILLACION"];

	/**
	 * Valor de una regla; si el objeto de reglas no la define (p. ej. el `Game` del navegador, que copia las constantes
	 * una por una) se usa la de DEFAULT_RULES. `null` es un valor válido (COMBO_MAX = sin tope).
	 */
	E.rule = function(rules, key) {
		var v = rules[key];
		return (v === undefined) ? E.DEFAULT_RULES[key] : v;
	};
	var R = E.rule;

	/** Tope de cartas en la mano (MAX_HAND > 0) o Infinity si no hay límite (MAX_HAND 0, por defecto desde el 21-dic-2026). */
	E.handLimit = function(rules) {
		var m = R(rules, "MAX_HAND");
		return m > 0 ? m : Infinity;
	};
	/** true si una mano de `n` cartas no puede recibir otra (siempre false sin límite). */
	E.handFull = function(rules, n) {
		return n >= E.handLimit(rules);
	};

	/**
	 * Orientación (0 | 180) que tendría una carta colocada por `owner` (ORIENTACION_POR_DUENO): 0 el jugador 1 (azul), 180 el 2 (rojo); 0 si la regla está apagada.
	 * @param {Object} stateOrRules  un estado (usa state.rules) o las reglas
	 * @param {boolean} owner
	 * @return {number}
	 */
	E.orientacionDe = function(stateOrRules, owner) {
		// un estado tiene `board` y `rules`; el objeto Game (reglas) tiene un `rules` propio del menú, pero no `board`
		var rules = (stateOrRules.board !== undefined && stateOrRules.rules) ? stateOrRules.rules : stateOrRules;
		return (R(rules, "ORIENTACION_POR_DUENO") && owner === E.OPPONENT) ? 180 : 0;
	};

	/**
	 * Orden de resolución «como leer un libro». Es el orden de todo efecto en serie (cartas que salen del tablero, activadores 3, etc.), aunque
	 * la habilidad sea del rival. Con ESQUINA_INICIO (por defecto) empieza en la esquina sorteada de la partida, state.esquina (0 arriba a la
	 * izquierda, 1 arriba a la derecha, 2 abajo a la derecha, 3 abajo a la izquierda), y es el mismo para los dos jugadores: se mira el tablero
	 * con esa esquina arriba a la izquierda y se lee de izquierda a derecha y de arriba abajo. Sin ella, desde los ojos del jugador ACTIVO:
	 * 0..15 con el turno del azul y 15..0 con el del rojo.
	 * @param {GameState} state
	 * @return {number[]}
	 */
	E.ordenLectura = function(state) {
		var n = E.cells(state.rules), out = [], i;
		if (state.esquina === undefined) {
			for (i = 0; i < n; i++)
				out.push(state.turn === E.OPPONENT ? n - 1 - i : i);
			return out;
		}
		var lado = state.rules.BOARD_SIZE;
		for (i = 0; i < n; i++) {
			var f = Math.floor(i / lado), c = i % lado;   // fila y columna vistas desde la esquina
			out.push(state.esquina === 0 ? i : state.esquina === 1 ? c * lado + (lado - 1 - f) : state.esquina === 2 ? n - 1 - i : (lado - 1 - c) * lado + f);
		}
		return out;
	};

	/**
	 * Valor IMPRESO efectivo del lado de tablero `lado` (0 arriba, 1 derecha, 2 abajo, 3 izquierda, vistos desde el jugador 1) de una carta según su
	 * orientación: a 180° el lado d usa el valor impreso (d+2)%4. Sin orientación (null/0) = card.ranks[lado].
	 * @param {{ranks: number[], orientacion?: number|null}} card
	 * @param {number} lado
	 * @return {number}
	 */
	E.valorLado = function(card, lado) {
		return card.ranks[(card.orientacion === 180) ? (lado + 2) % 4 : lado];
	};

	/** Casillas Nexo de unas reglas (NEXUS_CELLS, o las 4 esquinas si es null). */
	E.nexusCells = function(rules) {
		var cells = R(rules, "NEXUS_CELLS"), n = rules.BOARD_SIZE;
		return cells || [0, n - 1, n * (n - 1), n * n - 1];
	};

	// ---------------------------------------------------------------- condiciones de victoria alternativas (16-dic-2026)

	/** Motivos de victoria alternativos (state.loseReason de quien pierde, evento "victoria"). */
	E.MOTIVOS_VICTORIA = ["nexos", "triada"];

	/** Dirección de una línea (array de posiciones de findLines): "horizontal" | "vertical" | "diagonal" (los dos sentidos). */
	E.direccionLinea = function(linea, rules) {
		var n = rules.BOARD_SIZE, a = linea[0], b = linea[1];
		if (Math.floor(a / n) === Math.floor(b / n)) return "horizontal";
		if (a % n === b % n) return "vertical";
		return "diagonal";
	};

	/** ¿Con estas vidas sigue abierta la Conquista de Nexos? (VICTORIA_NEXOS y las dos vidas por encima de NEXOS_VIDA_CIERRE) */
	E.nexosAbiertosCon = function(rules, vidaA, vidaB) {
		var cierre = rules.NEXOS_VIDA_CIERRE || 0;   // sin la clave (partidas guardadas antes del 24-dic-2026) no se cierran nunca
		return !!E.rule(rules, "VICTORIA_NEXOS") && (cierre <= 0 || Math.min(vidaA, vidaB) > cierre);
	};
	/** ¿Se puede ganar ahora por Nexos? La vida nunca sube: una vez cerrados, no se vuelven a abrir. */
	E.nexosAbiertos = function(state) {
		return E.nexosAbiertosCon(state.rules, E.life(state, E.PLAYER), E.life(state, E.OPPONENT));
	};

	/** Cuántas casillas Nexo (NEXUS_CELLS) tienen una carta de `owner` ahora mismo. */
	E.nexosDe = function(board, owner, rules) {
		var cells = E.nexusCells(rules), k = 0;
		for (var i = 0; i < cells.length; i++)
			if (board[cells[i]] !== undefined && board[cells[i]].owner === owner) k++;
		return k;
	};

	/**
	 * Marcadores de VICTORIA_TRIADA de un jugador después de una jugada: primero se encienden los de la dirección de cada una de sus
	 * líneas (lineasPropias) y después, si el rival formó alguna (lineasRival), se apagan todos. Devuelve un objeto NUEVO.
	 */
	E.triadaTras = function(marcadores, lineasPropias, lineasRival, rules) {
		var m = {horizontal: !!marcadores.horizontal, vertical: !!marcadores.vertical, diagonal: !!marcadores.diagonal};
		for (var i = 0; i < lineasPropias.length; i++)
			m[E.direccionLinea(lineasPropias[i], rules)] = true;
		if (lineasRival.length > 0)
			m.horizontal = m.vertical = m.diagonal = false;
		return m;
	};

	// ---------------------------------------------------------------- azar con semilla

	/**
	 * Siguiente número al azar en [0, 1) (mulberry32), avanzando el estado del generador.
	 * @param {GameState} state
	 * @return {number}
	 */
	E.random = function(state) {
		var t = state.rngState = (state.rngState + 0x6D2B79F5) | 0;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};

	/** Entero al azar en [0, n). */
	E.randomInt = function(state, n) {
		return Math.floor(E.random(state) * n);
	};

	/** Baraja un array en su sitio (Fisher-Yates) con el azar del estado. */
	E.shuffle = function(state, array) {
		for (var i = array.length - 1; i > 0; i--) {
			var j = E.randomInt(state, i + 1);
			var t = array[i]; array[i] = array[j]; array[j] = t;
		}
		return array;
	};

	// ---------------------------------------------------------------- cartas

	/**
	 * Coste de maná de una carta: parte entera del promedio de sus 4 valores.
	 * (1,1,1,1) -> 1; (1,2,3,4) -> 2; (10,5,1,7) -> 5.
	 * @param {number[]} ranks
	 * @return {number}
	 */
	E.manaCost = function(ranks) {
		var sum = 0;
		for (var i = 0; i < ranks.length; i++)
			sum += Number(ranks[i]) || 0;
		return Math.floor(sum / 4);
	};

	/**
	 * Maná que da sacrificar una carta: coste × SACRIFICE_MANA_MULTIPLIER. Con SACRIFICE_DOUBLE_ONLY_TRAILING (y las dos vidas
	 * conocidas) el multiplicador solo lo recibe quien tiene MENOS vida que el rival (estrictamente); si no, coste × 1.
	 */
	E.sacrificeMana = function(card, rules, life, foeLife) {
		rules = rules || E.DEFAULT_RULES;
		var mult = E.sacrificeMultiplier(rules, life, foeLife);
		// regla de vida baja: con `life` conocida y por debajo del umbral cambia el multiplicador
		if (life !== undefined && lowLife(rules, "LOW_LIFE_SACRIFICE_LIFE", life))
			mult = R(rules, "LOW_LIFE_SACRIFICE_MULTIPLIER");
		return card.mana * mult;
	};

	/** Multiplicador del sacrificio de la mano con las vidas dadas (sin la regla de vida baja LOW_LIFE_SACRIFICE_*). */
	E.sacrificeMultiplier = function(rules, life, foeLife) {
		rules = rules || E.DEFAULT_RULES;
		var mult = rules.SACRIFICE_MANA_MULTIPLIER;
		if (R(rules, "SACRIFICE_DOUBLE_ONLY_TRAILING") && life !== undefined && foeLife !== undefined && !(life < foeLife))
			mult = 1;
		return mult;
	};

	/** true si la regla de umbral `name` está encendida (> 0) y `life` es estrictamente menor. */
	function lowLife(rules, name, life) {
		var n = R(rules, name);
		return n > 0 && life < n;
	}

	/** Máximo de exhumaciones por turno para un jugador con esa vida (0 con LOW_LIFE_NO_EXHUME_LIFE; más con LOW_LIFE_EXHUME_LIFE). */
	/** Maná que da exhumar una carta: EXHUMAR_VALUE (1 por defecto) o, con null, su coste × EXHUMAR_MULTIPLIER. */
	E.exhumeMana = function(card, rules) {
		var v = R(rules || E.DEFAULT_RULES, "EXHUMAR_VALUE");
		return (v === null || v === undefined) ? card.mana * R(rules || E.DEFAULT_RULES, "EXHUMAR_MULTIPLIER") : v;
	};

	E.exhumeLimit = function(rules, life) {
		if (lowLife(rules, "LOW_LIFE_NO_EXHUME_LIFE", life)) return 0;
		var n = R(rules, "EXHUMAR_PER_TURN");
		if (n === null || n === undefined) n = Infinity;   // sin límite
		if (lowLife(rules, "LOW_LIFE_EXHUME_LIFE", life)) n = Math.max(n, R(rules, "LOW_LIFE_EXHUME_PER_TURN"));
		return n;
	};

	/** true si el COMBO de `owner` no da maná ahora (LEADER_NO_COMBO_LEAD: va ganando por >= N de vida). */
	E.leaderNoCombo = function(state, owner) {
		var n = R(state.rules, "LEADER_NO_COMBO_LEAD");
		return n > 0 && E.life(state, owner) - E.life(state, !owner) >= n;
	};

	/** Código de un elemento dado como nombre ("FUEGO") o número. */
	E.elementCode = function(value) {
		if (typeof value === "number")
			return value;
		var code = E.ELEMENTS[String(value || "NEUTRAL").toUpperCase()];
		return (code === undefined) ? E.NEUTRAL : code;
	};

	/**
	 * Crea una carta en juego a partir de sus datos. La capa gráfica puede pasar su propia fábrica
	 * (Card de card.js) a createGame; el motor solo usa los campos de EngineCard.
	 * @param {CardData} data
	 * @return {EngineCard}
	 */
	E.makeCard = function(data) {
		var level = parseInt(String(data.level), 10) || 1;
		var card = {
			uid: 0,
			id: data.id,
			name: (data.name === undefined || data.name === null) ? "Carta " + data.id : String(data.name),
			ranks: data.ranks.slice(),
			mana: E.manaCost(data.ranks),
			element: E.elementCode(data.element),
			level: Math.min(Math.max(level, 1), E.DEFAULT_RULES.MAX_LEVEL),
			hability: (data.hability === undefined || data.hability === null) ? "" : String(data.hability),
			activa: parseInt(String(data.activa), 10) || 0,
			turnos: Math.max(parseInt(String(data.turnos), 10) || 0, 0),
			turnosLeft: 0,
			owner: E.PLAYER,
			deckOwner: E.PLAYER,
			originalOwner: E.PLAYER,
			position: -1,
			leftBoard: false,
			exileReason: undefined,
			firstBonus: 0,
			orientacion: null
		};
		if (data.criatura) card.criatura = data.criatura;      // id de su criatura (js/datos/criaturas.js)
		return card;
	};

	/**
	 * Resuelve un mazo escrito como lista de entradas a una lista de datos de carta (CardData).
	 * Cada entrada puede ser: un NÚMERO (id del catálogo: se toma la carta con ese id; repetir el id repite la
	 * carta) o un OBJETO completo (formato antiguo de los mazos: se usa tal cual y sobrescribe al catálogo).
	 * Una entrada inválida (id que no existe en el catálogo, o ni número ni objeto con "ranks") se omite y
	 * se avisa con onError (por defecto console.error): la partida sigue con las demás cartas.
	 * @param {Array<number|CardData>} entries  lista de ids u objetos
	 * @param {CardData[]} catalog              catálogo maestro (Game.CARTAS)
	 * @param {function(string)} [onError]      recibe el mensaje de cada entrada omitida
	 * @param {string} [nombre]                 nombre del mazo para los mensajes ("deck1")
	 * @return {CardData[]}
	 */
	E.resolveDeck = function(entries, catalog, onError, nombre) {
		var report = onError || function(msg) { if (typeof console !== "undefined") console.error(msg); };
		var label = nombre || "mazo";
		var index = E.catalogIndex(catalog);
		var out = [];
		for (var i = 0; i < (entries || []).length; i++) {
			var e = entries[i];
			if (typeof e === "number") {
				var card = index[e];
				if (card === undefined)
					report("TRIKA: " + label + "[" + i + "]: el id " + e + " no existe en el catálogo (Game.CARTAS); la carta se omite.");
				else
					out.push(card);
			} else if (e && typeof e === "object" && Array.isArray(e.ranks)) {
				out.push(e);
			} else {
				report("TRIKA: " + label + "[" + i + "]: entrada inválida (" + JSON.stringify(e) + "): debe ser un id numérico del catálogo o una carta completa con \"ranks\"; se omite.");
			}
		}
		return out;
	};

	/** Maná total de un mazo (lista de datos de carta): suma de los costes de sus cartas. */
	E.deckMana = function(deck) {
		var total = 0;
		for (var i = 0; i < deck.length; i++)
			total += E.manaCost(deck[i].ranks);
		return total;
	};

	/**
	 * MAZO LEGAL (regla de juego, 21-nov-2026): maná total <= MAX_DECK_MANA (300) y sin cartas repetidas (mismo id) en el mazo.
	 * La misma carta sí puede estar en el mazo de cada jugador. También exige al menos MIN_DECK_CARDS cartas (33; 21-dic-2026).
	 * 300 es un máximo, no una cantidad exacta: un mazo de 299 o de 250 de maná es legal.
	 * @param {CardData[]} deck  datos de carta (resueltos con E.resolveDeck)
	 * @param {Object} [rules]
	 * @return {{valid: boolean, cards: number, mana: number, maxMana: number, repeated: number[], errors: string[]}}
	 */
	E.validateDeck = function(deck, rules) {
		rules = rules || E.DEFAULT_RULES;
		var max = R(rules, "MAX_DECK_MANA"), seen = {}, repeated = [], errors = [];
		for (var i = 0; i < deck.length; i++) {
			var id = deck[i].id;
			if (seen[id] === 1) repeated.push(id);
			seen[id] = (seen[id] || 0) + 1;
		}
		// mínimo de cartas: MIN_DECK_CARDS (21-dic-2026); si las reglas no traen la clave (partidas guardadas antiguas, anfitrión de otra versión)
		// vale el mínimo anterior: la mano inicial y la carta del primer robo obligatorio
		var mana = E.deckMana(deck), hand = (rules.MIN_DECK_CARDS !== undefined) ? rules.MIN_DECK_CARDS :
			(R(rules, "HAND_SIZE") || 7) + (R(rules, "EMPTY_DECK_LOSS") ? 1 : 0);
		if (mana > max) errors.push("maná total " + mana + " > " + max);
		if (repeated.length) errors.push("cartas repetidas: " + repeated.join(", "));
		if (deck.length < hand) errors.push("solo " + deck.length + " cartas (mínimo " + hand + ")");
		return {valid: errors.length === 0, cards: deck.length, mana: mana, maxMana: max, repeated: repeated, errors: errors};
	};

	/**
	 * MAZO PROPIO (pantalla «Mazos», 11-dic-2026): resuelve una lista de ids del catálogo y la valida con E.validateDeck. Sin avisos en consola.
	 * @param {number[]} ids  ids de cartas (una lista; cualquier otra cosa es un mazo inválido)
	 * @param {CardData[]} catalog  catálogo maestro
	 * @param {Object} [rules]
	 * @return {{valid: boolean, deck: CardData[], errors: string[]}}  `deck` es null si no es legal
	 */
	E.mazoDeIds = function(ids, catalog, rules) {
		if (!Array.isArray(ids) || !catalog || !catalog.length) return {valid: false, deck: null, errors: ["sin lista de cartas"]};
		var index = E.catalogIndex(catalog), deck = [], errors = [], desconocidas = [];
		for (var i = 0; i < ids.length; i++) {
			var c = (typeof ids[i] === "number") ? index[ids[i]] : undefined;
			if (c === undefined) desconocidas.push(ids[i]); else deck.push(c);
		}
		var v = E.validateDeck(deck, rules);
		errors = v.errors.slice();
		if (desconocidas.length) errors.push("ids que no existen en el catálogo: " + desconocidas.join(", "));
		return errors.length ? {valid: false, deck: null, errors: errors} : {valid: true, deck: deck, errors: []};
	};

	/** Posiciones del catálogo agrupadas por coste de maná (se calcula una vez por catálogo y se recuerda). */
	function catalogByCost(catalog) {
		if (catalog.__byCost && catalog.__byCostLen === catalog.length) return catalog.__byCost;
		var byCost = [];
		for (var i = 0; i < catalog.length; i++) {
			var c = E.manaCost(catalog[i].ranks);
			(byCost[c] || (byCost[c] = [])).push(i);
		}
		Object.defineProperty(catalog, "__byCost", {value: byCost, configurable: true, writable: true, enumerable: false});
		Object.defineProperty(catalog, "__byCostLen", {value: catalog.length, configurable: true, writable: true, enumerable: false});
		return byCost;
	}

	/**
	 * MAZO ALEATORIO (función pura; la usan el juego y las simulaciones): cartas del catálogo SIN repetir cuyo maná total es `maxMana`
	 * exacto si es posible (si no, el máximo posible <= maxMana; comprobar con E.deckMana). Algoritmo: recorre el catálogo en orden
	 * aleatorio (Fisher-Yates perezoso) y añade cada carta que quepa en el maná que falta; cuando faltan `closeFrom` o menos puntos busca
	 * al azar una carta sin usar cuyo coste sea justo el que falta (así cierra exacto sin recorrer todo el catálogo) y, si no hubiera,
	 * cambia una carta del mazo por otra de coste mayor en el que falta. El azar es el del motor (mulberry32).
	 * @param {CardData[]} catalog  catálogo maestro (Game.CARTAS)
	 * @param {number} maxMana  maná total del mazo (300)
	 * @param {number|{rngState: number}} rng  una semilla numérica, o un objeto con `rngState` (p. ej. el estado de la partida: se avanza)
	 * @param {{maxCards?: number, closeFrom?: number}} [options]  maxCards: tope de cartas; closeFrom: ver arriba (3 por defecto)
	 * @return {CardData[]}  los datos del catálogo (mismos objetos), en el orden en que salieron
	 */
	E.randomDeck = function(catalog, maxMana, rng, options) {
		options = options || {};
		var maxCards = options.maxCards || Infinity;
		var closeFrom = (options.closeFrom === undefined) ? 3 : options.closeFrom;
		var r = (typeof rng === "number") ? {rngState: rng | 0} : rng;
		var n = catalog.length, idx = new Array(n);
		for (var a = 0; a < n; a++) idx[a] = a;
		var deck = [], used = {}, total = 0;
		for (var i = 0; i < n && maxMana - total > closeFrom && deck.length < maxCards; i++) {
			var j = i + Math.floor(E.random(r) * (n - i));
			var k = idx[j]; idx[j] = idx[i]; idx[i] = k;
			var cost = E.manaCost(catalog[k].ranks);
			if (total + cost <= maxMana) { deck.push(catalog[k]); used[k] = true; total += cost; }
		}
		// cierre exacto: una carta sin usar del coste que falta
		var byCost = catalogByCost(catalog), missing = maxMana - total;
		if (missing > 0 && deck.length < maxCards) {
			var list = byCost[missing];
			if (list && list.length) {
				var start = Math.floor(E.random(r) * list.length);
				for (var s = 0; s < list.length; s++) {
					var p = list[(start + s) % list.length];
					if (!used[p]) { deck.push(catalog[p]); used[p] = true; total += missing; missing = 0; break; }
				}
			}
		}
		// último recurso: cambiar una carta del mazo (coste c) por una sin usar de coste c + lo que falta
		for (var d = 0; missing > 0 && d < deck.length; d++) {
			var c0 = E.manaCost(deck[d].ranks), alt = byCost[c0 + missing];
			if (!alt) continue;
			for (var u = 0; u < alt.length; u++) {
				if (!used[alt[u]]) {
					var old = catalog.indexOf(deck[d]);
					delete used[old]; deck[d] = catalog[alt[u]]; used[alt[u]] = true; total += missing; missing = 0; break;
				}
			}
		}
		return deck;
	};

	/** Posiciones del catálogo agrupadas por set (campo `set` > 0; se calcula una vez por catálogo y se recuerda). */
	function catalogBySet(catalog) {
		if (catalog.__bySet && catalog.__bySetLen === catalog.length) return catalog.__bySet;
		var bySet = {};
		for (var i = 0; i < catalog.length; i++) {
			var s = parseInt(String(catalog[i].set), 10);
			if (s > 0) (bySet[s] || (bySet[s] = [])).push(i);
		}
		Object.defineProperty(catalog, "__bySet", {value: bySet, configurable: true, writable: true, enumerable: false});
		Object.defineProperty(catalog, "__bySetLen", {value: catalog.length, configurable: true, writable: true, enumerable: false});
		return bySet;
	}

	/**
	 * Sets presentes en el catálogo (campo `set`), ordenados.
	 * @param {CardData[]} catalog
	 * @return {number[]}
	 */
	E.catalogSets = function(catalog) {
		if (!catalog) return [];
		return Object.keys(catalogBySet(catalog)).map(Number).sort(function(a, b) { return a - b; });
	};

	/**
	 * MAZO DE UN SET (función pura; 25-nov-2026, misma lógica que el script 7 de la base TRIKA): sub-mazo de un set del catálogo.
	 *  1. Por nivel saca al azar SET_DECK_LEVELS[nivel-1] cartas del set (6/12/24/12/6 = 60), sin las rarezas de
	 *     SET_DECK_EXCLUDE_RARITY (triples y perfectas); repite el sorteo (hasta SET_DECK_TRIES) hasta que estén los 8 elementos.
	 *  2. Si el maná pasa de `maxMana`, cambia cartas de una en una por otra del mismo set y nivel con menos maná (no repetida ni
	 *     excluida) sin perder ningún elemento: primero el cambio que más baja sin pasarse de lo que sobra (empates al azar), si no hay,
	 *     el que menos se pasa. Suele quedar justo en `maxMana`.
	 * @param {CardData[]} catalog  catálogo con `set` (y `rarity`) en cada carta
	 * @param {number} maxMana  maná máximo del mazo (MAX_DECK_MANA)
	 * @param {number|{rngState: number}} rng  semilla o estado de azar (se avanza)
	 * @param {{set?: number, levels?: number[], excludeRarity?: number[], tries?: number}} [options]  set: cuál (si no, uno al azar)
	 * @return {CardData[]}  las cartas (mismos objetos del catálogo); [] si el catálogo no tiene sets
	 */
	E.setDeck = function(catalog, maxMana, rng, options) {
		options = options || {};
		var r = (typeof rng === "number") ? {rngState: rng | 0} : rng;
		var sets = E.catalogSets(catalog);
		if (!sets.length) return [];
		var set = options.set || sets[Math.floor(E.random(r) * sets.length)];
		var quotas = options.levels || E.DEFAULT_RULES.SET_DECK_LEVELS;
		var exclude = options.excludeRarity || E.DEFAULT_RULES.SET_DECK_EXCLUDE_RARITY;
		var tries = options.tries || E.DEFAULT_RULES.SET_DECK_TRIES;
		var maxLevel = E.DEFAULT_RULES.MAX_LEVEL;
		var levelOf = function(c) { return Math.min(Math.max(parseInt(String(c.level), 10) || 1, 1), maxLevel); };
		var elem = function(c) { return E.elementCode(c.element); };
		var pool = [];
		for (var l = 0; l <= maxLevel; l++) pool.push([]);
		var members = catalogBySet(catalog)[set] || [];
		for (var m = 0; m < members.length; m++) {
			var card = catalog[members[m]];
			if (exclude.indexOf(parseInt(String(card.rarity), 10) || 0) < 0) pool[levelOf(card)].push(members[m]);
		}
		// 1. sorteo por nivel hasta tener los 8 elementos
		var deck = [], inDeck = {};
		for (var t = 0; t < tries; t++) {
			deck = []; inDeck = {};
			for (var lv = 1; lv <= maxLevel; lv++) {
				var list = pool[lv].slice(), want = Math.min(quotas[lv - 1] || 0, list.length);
				for (var k = 0; k < want; k++) {
					var j = k + Math.floor(E.random(r) * (list.length - k));
					var tmp = list[j]; list[j] = list[k]; list[k] = tmp;
					deck.push(list[k]); inDeck[list[k]] = true;
				}
			}
			var seen = {}, distinct = 0;
			for (var q = 0; q < deck.length; q++) {
				var e0 = elem(catalog[deck[q]]);
				if (e0 >= 1 && e0 <= 8 && !seen[e0]) { seen[e0] = true; distinct++; }
			}
			if (distinct === 8) break;
		}
		// 2. bajar el maná con cambios dentro del mismo nivel sin perder elementos
		var total = 0;
		for (var a = 0; a < deck.length; a++) total += E.manaCost(catalog[deck[a]].ranks);
		for (var guard = 0; total > maxMana && guard < 200; guard++) {
			var excess = total - maxMana, count = {};
			for (var b = 0; b < deck.length; b++) { var eb = elem(catalog[deck[b]]); count[eb] = (count[eb] || 0) + 1; }
			var best = null, bestKey = null, ties = 0;
			for (var x = 0; x < deck.length; x++) {
				var cx = catalog[deck[x]], costX = E.manaCost(cx.ranks), ex = elem(cx), cands = pool[levelOf(cx)];
				for (var y = 0; y < cands.length; y++) {
					if (inDeck[cands[y]]) continue;
					var cy = catalog[cands[y]], costY = E.manaCost(cy.ranks);
					if (costY >= costX) continue;
					if (ex >= 1 && ex <= 8 && elem(cy) !== ex && count[ex] <= 1) continue;   // ese elemento se perdería
					var dec = costX - costY, key = (dec <= excess) ? -dec : 1000 + dec;
					if (bestKey === null || key < bestKey) { best = [x, cands[y], dec]; bestKey = key; ties = 1; }
					else if (key === bestKey && E.random(r) * (++ties) < 1) best = [x, cands[y], dec];
				}
			}
			if (!best) break;
			delete inDeck[deck[best[0]]]; deck[best[0]] = best[1]; inDeck[best[1]] = true; total -= best[2];
		}
		var out = [];
		for (var o = 0; o < deck.length; o++) out.push(catalog[deck[o]]);
		return out;
	};

	/**
	 * Sets del catálogo que traen su mazo hecho (cartas con `mazo`: 1), ordenados.
	 * @param {CardData[]} catalog
	 * @return {number[]}
	 */
	E.setsConMazo = function(catalog) {
		return E.catalogSets(catalog).filter(function(set) { return catalogBySet(catalog)[set].some(function(i) { return !!catalog[i].mazo; }); });
	};

	/**
	 * MAZO HECHO de un set (función pura; tabla TEMP_CAR_Deck de la base TRIKA): sus cartas marcadas con `mazo`, por id.
	 * @param {CardData[]} catalog
	 * @param {number} set
	 * @return {CardData[]}  las cartas (mismos objetos del catálogo); [] si el set no tiene mazo
	 */
	E.mazoHecho = function(catalog, set) {
		return (catalogBySet(catalog)[set] || []).map(function(i) { return catalog[i]; }).filter(function(c) { return !!c.mazo; });
	};

	/** Índice id -> carta de un catálogo (se calcula una vez por catálogo y se recuerda). */
	E.catalogIndex = function(catalog) {
		if (!catalog) return {};
		if (catalog.__index && catalog.__indexLen === catalog.length) return catalog.__index;
		var index = {};
		for (var i = 0; i < catalog.length; i++)
			index[catalog[i].id] = catalog[i];
		Object.defineProperty(catalog, "__index", {value: index, configurable: true, writable: true, enumerable: false});
		Object.defineProperty(catalog, "__indexLen", {value: catalog.length, configurable: true, writable: true, enumerable: false});
		return index;
	};

	// ---------------------------------------------------------------- tablero (funciones puras)

	/**
	 * PROTECCIÓN EN SOLITARIO: true si la casilla `position` no tiene ninguna carta en sus 4 lados (arriba, derecha, abajo, izquierda).
	 * Las diagonales no cuentan. La casilla misma se ignora.
	 * @param {Array<EngineCard|undefined>} board
	 * @param {number} position
	 * @param {Object} [rules]
	 * @return {boolean}
	 */
	E.isAlone = function(board, position, rules) {
		var N = (rules && rules.BOARD_SIZE) || 4, cells = N * N;
		if (position % N != 0 && board[position - 1] !== undefined) return false;
		if (position % N != N - 1 && board[position + 1] !== undefined) return false;
		if (position >= N && board[position - N] !== undefined) return false;
		if (position < cells - N && board[position + N] !== undefined) return false;
		return true;
	};

	/**
	 * PROTECCIÓN EN SOLITARIO: ¿la carta que `owner` coloca ahora en `position` la recibe? Con SOLO_PROTECTION_FIRST_ONLY (por defecto,
	 * 24-nov-2026) solo la primera carta de la partida (la de quien inicia); si no, cualquier carta colocada sin vecinas.
	 * @param {GameState} state  antes de colocarla
	 * @param {{owner: number}} card
	 * @param {number} position
	 * @return {boolean}
	 */
	E.soloProtects = function(state, card, position) {
		var rules = state.rules;
		if (!R(rules, "SOLO_PROTECTION") && !R(rules, "SOLO_LOCK")) return false;   // SOLO_LOCK: nombre antiguo
		if (R(rules, "SOLO_PROTECTION_FIRST_ONLY") && !(card.owner === state.first && !state.firstCardPlaced)) return false;
		return E.isAlone(state.board, position, rules);
	};

	/** Número de casillas. */
	E.cells = function(rules) {
		return rules.BOARD_SIZE * rules.BOARD_SIZE;
	};

	/**
	 * Capturas de una carta al colocarse, con detalle: se comparan los lados que se tocan con los 4 vecinos
	 * ortogonales; captura el valor mayor (con ±1 por el elemento de cada casilla); el empate no.
	 * Cada captura lleva el lado de la carta colocada que la hizo y su valor IMPRESO (sin el ±1 del elemento),
	 * que usan DOMINIO (A = 10) y HUMILLACIÓN (1). Los valores comparados son los efectivos: con el bonus de quien inicia (`firstBonus`)
	 * de cada carta, tanto la que ataca como la que defiende.
	 * @param {Array<EngineCard|undefined>} board  el tablero (la carta ya está en él o no, da igual)
	 * @param {number[]|undefined} elements
	 * @param {EngineCard} card
	 * @param {number} position
	 * @param {Object} rules
	 * @param {number} [bonus]  bonus de ataque extra para la carta colocada si ella aún no lleva `firstBonus` (la IA, que simula con cartas
	 *   de la mano: E.firstCardBonus); el motor no lo usa: la carta colocada y las del tablero llevan su propio `firstBonus`
	 * @return {Array<{card: EngineCard, position: number, side: number, printed: number, defended: number}>}  side: 0 arriba, 1 derecha, 2 abajo, 3 izquierda;
	 *   defended: valor IMPRESO del lado de la carta capturada que se enfrentó (DOMINIO: A = 10)
	 */
	E.captureDetails = function(board, elements, card, position, rules, bonus) {
		var N = rules.BOARD_SIZE, cells = N * N;
		var captured = [];
		// [lado propio, desplazamiento, lado del vecino, ¿hay vecino?]  (0 arriba, 1 derecha, 2 abajo, 3 izquierda)
		var sides = [
			[3, -1, 1, position % N != 0],
			[1, 1, 3, position % N != N - 1],
			[0, -N, 2, position >= N],
			[2, N, 0, position < cells - N]
		];
		var cap = R(rules, "FIRST_PLAYER_CARD_BONUS_CAP");
		var protectOn = !!R(rules, "FIRST_CARD_PROTECTED");   // una carta con `protected` (la primera del tablero, el turno siguiente) no se captura
		var soloOn = !!R(rules, "SOLO_PROTECTION");           // ni una con `soloProtected` (colocada sin vecinas, el turno siguiente)
		/** Valor efectivo de un lado: impreso + elemento de la casilla + bonus de quien inicia de la carta (con tope, sin bajar de lo que ya tenía). */
		function rank(c, pos, side, extra) {
			var r = E.valorLado(c, side);   // valor impreso del lado según la orientación de la carta (ORIENTACION_POR_DUENO)
			if (elements !== undefined && elements[pos] != E.NEUTRAL)
				r += (c.element == elements[pos]) ? 1 : -1;
			var b = c.firstBonus || extra || 0;
			if (!b)
				return r;
			var t = r + b;
			return (cap === null || cap === undefined) ? t : Math.min(t, Math.max(cap, r));
		}
		for (var i = 0; i < sides.length; i++) {
			if (!sides[i][3])
				continue;
			var target = board[position + sides[i][1]];
			if (target !== undefined && target.owner != card.owner && !(target.protected && protectOn) && !(target.soloProtected && soloOn) &&
					rank(card, position, sides[i][0], bonus) > rank(target, position + sides[i][1], sides[i][2]))
				captured.push({card: target, position: position + sides[i][1], side: sides[i][0], printed: E.valorLado(card, sides[i][0]), defended: E.valorLado(target, sides[i][2])});
		}
		return captured;
	};

	/**
	 * Bonus de carta de quien inicia (FIRST_PLAYER_CARD_BONUS) que recibiría ahora la carta que coloque `owner` (por defecto el jugador en
	 * turno). 0 si no inició la partida o la regla vale 0. Modo "first_card": solo si aún no se colocó su primera carta (state.firstCardPlaced).
	 * Modo "all_cards_attack": siempre, salvo que ya pasaran FIRST_PLAYER_CARD_BONUS_TURNS turnos propios (0 = toda la partida; el turno en
	 * curso cuenta, el primero es el 1).
	 * @param {GameState} state
	 * @param {boolean} [owner]
	 * @return {number}
	 */
	E.firstCardBonus = function(state, owner) {
		if (owner === undefined) owner = state.turn;
		var v = R(state.rules, "FIRST_PLAYER_CARD_BONUS");
		if (!v || owner !== state.first)
			return 0;
		if (R(state.rules, "FIRST_PLAYER_CARD_BONUS_MODE") === "all_cards_attack") {
			var turns = R(state.rules, "FIRST_PLAYER_CARD_BONUS_TURNS");
			return (turns > 0 && E.side(state, owner).turns > turns) ? 0 : v;
		}
		return state.firstCardPlaced ? 0 : v;
	};

	/** Daño extra que haría ahora una línea de quien inicia (FIRST_PLAYER_LINE_BONUS_DAMAGE si aún le quedan líneas con bonus según el modo, si no 0). */
	function lineBonusLeft(state) {
		var lb = R(state.rules, "FIRST_PLAYER_LINE_BONUS_DAMAGE"), mode = R(state.rules, "FIRST_PLAYER_LINE_BONUS_MODE");
		if (!(lb > 0))
			return 0;
		var n = Number(mode);   // "first" = 1; un número N (también escrito "N") = sus primeras N líneas
		var max = (mode === "all") ? Infinity : (n >= 1 ? n : 1);
		return state.firstLines < max ? lb : 0;
	}

	function copiaTriada(t) { return {horizontal: !!t.horizontal, vertical: !!t.vertical, diagonal: !!t.diagonal}; }

	/**
	 * Palancas de equilibrio que cambian lo que puede hacer la próxima jugada de `owner` (todas desactivadas por defecto):
	 * `noCapture` (SECOND_PLAYER_NO_CAPTURE_FIRST_TURN: es la primera carta del 2.º jugador y no captura), `lineBonus` (daño extra de sus
	 * líneas, FIRST_PLAYER_LINE_BONUS_DAMAGE: solo quien inicia; con modo "first" solo hasta que haga su primera línea), `freeCard`
	 * (FIRST_PLAYER_FIRST_CARD_FREE: su primera carta no cuesta maná) y `cardBonus` (E.firstCardBonus). La IA recibe este objeto en
	 * `ai.update(..., {mods})` para conocer las mismas reglas que el motor.
	 * Además da los marcadores de VICTORIA_TRIADA (`triadaPropia`, `triadaRival`: copias {horizontal, vertical, diagonal}; ausentes con la regla
	 * apagada) para que la IA (y Montecarlo) valoren la victoria alternativa por la misma vía que el resto de palancas.
	 * @param {GameState} state
	 * @param {boolean} [owner]  por defecto el jugador en turno
	 * @return {{cardBonus: number, noCapture: boolean, lineBonus: number, noCombo: boolean, freeCard: boolean, forbidden: number[], racha: number, triadaPropia: (Object|undefined), triadaRival: (Object|undefined)}}
	 */
	E.turnModifiers = function(state, owner) {
		if (owner === undefined) owner = state.turn;
		var rules = state.rules, isFirst = (owner === state.first);
		var lb = isFirst ? lineBonusLeft(state) : 0;
		if (lowLife(rules, "LOW_LIFE_LINE_BONUS_LIFE", E.life(state, owner)))
			lb += R(rules, "LOW_LIFE_LINE_BONUS_DAMAGE");
		var restr = (owner === state.turn) ? E.placementRestriction(state) : null;   // opción D + bloqueo en solitario
		var mods = {
			cardBonus: E.firstCardBonus(state, owner),
			noCapture: !isFirst && !state.secondCardPlaced && !!R(rules, "SECOND_PLAYER_NO_CAPTURE_FIRST_TURN"),
			lineBonus: lb,
			noCombo: E.leaderNoCombo(state, owner),
			freeCard: isFirst && !state.firstCardPlaced && !!R(rules, "FIRST_PLAYER_FIRST_CARD_FREE"),
			forbidden: restr ? restr.forbidden.slice() : [],
			racha: E.side(state, owner).racha || 0,   // RACHA: la IA la necesita para valorar la jugada
			ventaja: isFirst && !state.firstLines && !!R(rules, "BONUS_VENTAJA"),   // ¡VENTAJA!: su próxima línea será la primera
			// PROTECCIÓN EN SOLITARIO: una carta colocada sola ahora la recibiría (con FIRST_ONLY, solo la primera carta de la partida)
			soloProtection: (!!R(rules, "SOLO_PROTECTION") || !!R(rules, "SOLO_LOCK")) &&
				(!R(rules, "SOLO_PROTECTION_FIRST_ONLY") || (isFirst && !state.firstCardPlaced))
		};
		if (R(rules, "VICTORIA_TRIADA")) {   // marcadores de VICTORIA_TRIADA (solo con la regla encendida: apagada, el objeto no cambia)
			mods.triadaPropia = copiaTriada(E.side(state, owner).triada);
			mods.triadaRival = copiaTriada(E.side(state, !owner).triada);
		}
		// ¡RETORNO! pendiente (nadie ha formado línea): cartas que recuperaría `owner` (> 0) o su rival (< 0); ausente si no hay
		if (state.retorno && R(rules, "BONUS_RETORNO"))
			mods.retorno = state.retorno.owner === owner ? state.retorno.uids.length : -state.retorno.uids.length;
		return mods;
	};

	/** Distancia entre dos casillas del tablero: "manhattan" (|dfila| + |dcolumna|) o "chebyshev" (el mayor de los dos; la diagonal vale 1). */
	E.cellDistance = function(a, b, n, metric) {
		var dr = Math.abs(Math.floor(a / n) - Math.floor(b / n)), dc = Math.abs((a % n) - (b % n));
		return (metric === "manhattan") ? dr + dc : Math.max(dr, dc);
	};

	/**
	 * OPCIÓN D (SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE > 0): restricción de la PRIMERA carta del 2.º jugador respecto a la primera de quien inicia.
	 * Devuelve null si no aplica: regla en 0, no es el turno del 2.º jugador o ya colocó su primera carta, quien inició aún no colocó la suya,
	 * esa carta ya salió del tablero (o fue sustituida), o la restricción dejaría sin casillas válidas. Si aplica devuelve
	 * {from: casilla de la primera carta, minDistance, metric, forbidden: casillas VACÍAS prohibidas, allowed: casillas vacías permitidas}.
	 * La misma función la usan el motor (acción play, preview), la IA (turnModifiers.forbidden) y la interfaz.
	 * @param {GameState} state
	 * @return {{from: number, minDistance: number, metric: string, forbidden: number[], allowed: number[]}|null}
	 */
	E.firstCardRestriction = function(state) {
		var rules = state.rules, min = R(rules, "SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE");
		if (!(min > 0) || state.turn === state.first || state.secondCardPlaced || !state.firstCardPlaced || state.firstCardPos === undefined)
			return null;
		var c = state.board[state.firstCardPos];
		if (c === undefined || c.uid !== state.firstCardUid)
			return null;
		var metric = (R(rules, "SECOND_PLAYER_FIRST_CARD_DISTANCE_METRIC") === "manhattan") ? "manhattan" : "chebyshev";
		var n = rules.BOARD_SIZE, forbidden = [], allowed = [];
		for (var i = 0, len = E.cells(rules); i < len; i++) {
			if (state.board[i] !== undefined) continue;
			if (E.cellDistance(i, state.firstCardPos, n, metric) < min) forbidden.push(i); else allowed.push(i);
		}
		if (forbidden.length === 0 || allowed.length === 0)
			return null;
		return {from: state.firstCardPos, minDistance: min, metric: metric, forbidden: forbidden, allowed: allowed};
	};

	/**
	 * BLOQUEO EN SOLITARIO (SOLO_LOCK, experimento del 20-nov-2026): casillas VACÍAS de los 4 lados de las cartas del rival colocadas en
	 * solitario (card.soloProtected) en su último turno: el jugador en turno no puede colocar ahí durante este turno.
	 * @param {GameState} state
	 * @return {number[]}  ordenadas, sin repetir ([] si la regla está apagada)
	 */
	E.soloLockCells = function(state) {
		var rules = state.rules, out = [];
		if (!R(rules, "SOLO_PROTECTION") && !R(rules, "SOLO_LOCK")) return out;   // SOLO_LOCK: nombre antiguo (antes era una opción aparte)
		var N = rules.BOARD_SIZE, cells = E.cells(rules);
		for (var i = 0; i < cells; i++) {
			var c = state.board[i];
			if (c === undefined || !c.soloProtected || c.owner === state.turn) continue;
			var nb = [];
			if (i % N != 0) nb.push(i - 1);
			if (i % N != N - 1) nb.push(i + 1);
			if (i >= N) nb.push(i - N);
			if (i < cells - N) nb.push(i + N);
			for (var k = 0; k < nb.length; k++)
				if (state.board[nb[k]] === undefined && out.indexOf(nb[k]) < 0) out.push(nb[k]);
		}
		return out.sort(function(a, b) { return a - b; });
	};

	/**
	 * Todas las casillas vacías donde el jugador en turno no puede colocar ahora: opción D (E.firstCardRestriction, motivo "distance") +
	 * bloqueo en solitario (E.soloLockCells, motivo "locked"). Nunca deja al jugador sin jugada: si juntas no dejan ninguna casilla libre,
	 * el bloqueo en solitario se levanta este turno (`lifted` true; queda solo D, que ya garantiza casillas libres). null si no hay nada prohibido.
	 * La usan el motor (play, preview), la IA (turnModifiers.forbidden) y la interfaz.
	 * @param {GameState} state
	 * @return {{forbidden: number[], allowed: number[], distance: number[], locked: number[], lifted: boolean}|null}
	 */
	E.placementRestriction = function(state) {
		var d = E.firstCardRestriction(state), dist = d ? d.forbidden : [];
		var lock = E.soloLockCells(state), lifted = false;
		var build = function(lk) {
			var forbidden = [], allowed = [];
			for (var i = 0, n = E.cells(state.rules); i < n; i++) {
				if (state.board[i] !== undefined) continue;
				if (dist.indexOf(i) >= 0 || lk.indexOf(i) >= 0) forbidden.push(i); else allowed.push(i);
			}
			return {forbidden: forbidden, allowed: allowed};
		};
		var r = build(lock);
		if (lock.length && r.allowed.length === 0) { lifted = true; lock = []; r = build(lock); }
		if (r.forbidden.length === 0) return lifted ? {forbidden: [], allowed: r.allowed, distance: [], locked: [], lifted: true} : null;
		return {forbidden: r.forbidden, allowed: r.allowed, distance: dist.slice(), locked: lock.filter(function(p) { return dist.indexOf(p) < 0; }), lifted: lifted};
	};

	/** Motivo de una casilla prohibida por E.placementRestriction: "distance" (opción D) o "locked" (bloqueo en solitario); undefined si se puede. */
	function restrictionReason(restr, position) {
		if (!restr || restr.forbidden.indexOf(position) < 0) return undefined;
		return (restr.distance.indexOf(position) >= 0) ? "distance" : "locked";
	}

	/** Textos claros de los motivos de acción inválida que lo necesitan (el evento "invalid" los trae en `message`). */
	E.INVALID_MESSAGES = {
		over: "La partida ya terminó.",
		player: "Jugador no válido: true (azul) o false (rojo).",
		distance: "Tu primera carta debe colocarse a una distancia mínima de la primera carta de quien empezó: no puede ir en las casillas de sus lados.",
		bid: "Oferta de la subasta no válida: un número entero de maná entre 0 y el máximo (19 con 20 de maná).",
		offer: "Oferta de la subasta no válida: de 0 al máximo de cartas (6; siempre te queda al menos 1) distintas de tu propia mano.",
		locked: "Casilla bloqueada: está al lado de una carta colocada en solitario por el rival; no se puede usar en este turno."
	};

	/** Cartas rivales que captura una carta al colocarse (ver captureDetails). */
	E.captures = function(board, elements, card, position, rules, bonus) {
		return E.captureDetails(board, elements, card, position, rules, bonus).map(function(d) { return d.card; });
	};

	/**
	 * Líneas de un jugador: tramos de LINE_LENGTH o más cartas seguidas (horizontal, vertical o diagonal).
	 * Un tramo de 4 es UNA línea de 4.
	 * @return {number[][]} arrays de posiciones, uno por línea
	 */
	E.findLines = function(board, owner, rules) {
		var lines = [];
		var segments = lineSegments(rules.BOARD_SIZE, rules.LINE_LENGTH);
		for (var k = 0; k < segments.length; k++) {
			var seg = segments[k], run = null;
			for (var i = 0; i <= seg.length; i++) {
				var card = (i < seg.length) ? board[seg[i]] : undefined;
				if (card !== undefined && card.owner === owner) {
					if (run === null)
						run = [];
					run.push(seg[i]);
				} else {
					if (run !== null && run.length >= rules.LINE_LENGTH)
						lines.push(run);
					run = null;
				}
			}
		}
		return lines;
	};

	/** Filas, columnas y diagonales de al menos LINE_LENGTH casillas (calculadas una vez por tamaño). */
	var segmentCache = {};
	function lineSegments(size, minLength) {
		var key = size + "x" + minLength;
		if (segmentCache[key])
			return segmentCache[key];
		var segs = [];
		var directions = [[0, 1], [1, 0], [1, 1], [1, -1]];
		for (var d = 0; d < directions.length; d++) {
			var dr = directions[d][0], dc = directions[d][1];
			for (var row = 0; row < size; row++) {
				for (var col = 0; col < size; col++) {
					// a segment starts where the previous cell in that direction is off the board
					var pr = row - dr, pc = col - dc;
					if (pr >= 0 && pr < size && pc >= 0 && pc < size)
						continue;
					var seg = [];
					for (var r = row, c = col; r >= 0 && r < size && c >= 0 && c < size; r += dr, c += dc)
						seg.push(r * size + c);
					if (seg.length >= minLength)
						segs.push(seg);
				}
			}
		}
		segmentCache[key] = segs;
		return segs;
	}

	/** RESILIENCIA: ¿está activa para quien tiene `vidaPropia` frente a `vidaRival`? (misma condición que usa comboMana; también la pantalla, para el brillo de los orbes). Pura. */
	E.resilienciaActiva = function(rules, vidaPropia, vidaRival) {
		if (!R(rules, "BONUS_RESILIENCIA") || vidaPropia === undefined || vidaRival === undefined) return false;
		return R(rules, "RESILIENCIA_MODO") === "relativo" ? vidaRival - vidaPropia >= R(rules, "RESILIENCIA_DIFERENCIA") : vidaPropia <= R(rules, "RESILIENCIA_VIDA");
	};

	/** UMBRAL: maná extra al exhumar una carta de un cementerio que tenía `tamano` cartas ANTES de exhumar (0 si la regla no aplica). Pura. */
	E.umbralMana = function(tamano, rules) {
		return (R(rules || E.DEFAULT_RULES, "BONUS_UMBRAL") && tamano >= R(rules || E.DEFAULT_RULES, "UMBRAL_MIN")) ? R(rules || E.DEFAULT_RULES, "UMBRAL_VALUE") : 0;
	};

	/**
	 * Bonos de maná de la JUGADA de quien colocó (PLUS, SUPER, ELEMENTAL, DOMINIO, HUMILLACION, NEXO, COMBO y los nuevos TRIADA,
	 * VINCULO, ASEDIO, RACHA), cada uno con su regla BONUS_*, y los MULTIPLICADORES (RESILIENCIA, ULTRA).
	 * Una línea normal de 3 no da nada. Ver el formato en GameEvent.
	 *  - PLUS:         +1 por cada carta retirada de más sobre LINE_LENGTH (todas las líneas de la jugada juntas)
	 *  - SUPER:        +1 por cada captura después de la primera, con o sin línea
	 *  - ELEMENTAL:    por línea con todas las cartas elementales (elemento de la carta; una neutral anula la línea):
	 *                  todas iguales BONUS_ELEMENTAL_LEVELS[2], si no al menos 2 iguales [1], todas distintas [0]
	 *  - DOMINIO:      DOMINIO_VALUE por carta capturada por su lado de valor IMPRESO 10 (DOMINIO_MODE "defense"; "attack": con tu lado A)
	 *  - HUMILLACION:  HUMILLACION_VALUE por carta capturada con un lado de valor IMPRESO 1
	 *  - NEXO:         NEXO_VALUE si la carta se colocó en una casilla de NEXUS_CELLS
	 *  - TRIADA (por línea, con el coste = card.mana), VINCULO, ASEDIO, RACHA: ver las reglas en DEFAULT_RULES;
	 *    necesitan `opts` (cartaEn, racha); sin ese contexto simplemente no salen
	 *  - COMBO:        +1 por cada tipo de COMBO_COUNTS con maná > 0 más allá del primero (tope COMBO_MAX; NEXO no cuenta por defecto)
	 *  - MULTIPLICADORES: sobre la suma de todo lo anterior (ver GameEvent): `base`, `multiplicador`, `tiposMultiplicador`; `total` ya multiplicado
	 * @param {number[][]} lines   líneas del jugador en esta jugada
	 * @param {number|Array<{card: EngineCard, position: number, side: number, printed: number}>} captured  número de cartas
	 *   capturadas (solo cuenta SUPER) o el detalle de E.captureDetails (necesario para DOMINIO, HUMILLACION y ASEDIO)
	 * @param {(pos: number) => number} elementAt  elemento de la carta en una casilla
	 * @param {Object} rules
	 * @param {{position: number, level: number}} [placed]  la carta colocada (necesaria para NEXO, VINCULO y ASEDIO)
	 * @param {{noCombo?: boolean, cartaEn?: (pos: number) => ?{mana: number, element: number, owner: Owner, uid: number}, vidaPropia?: number,
	 *   vidaRival?: number, racha?: number}} [opts]  noCombo: no calcula ¡COMBO! (LEADER_NO_COMBO_LEAD);
	 *   cartaEn: carta de una casilla con el dueño DESPUÉS de las capturas (undefined si está vacía); vidaPropia/vidaRival: antes del daño de la
	 *   jugada (RESILIENCIA); racha: la racha de quien juega ANTES de esta jugada (RACHA)
	 * @return {{removed: number, plus: number, capture: number, elemental: number, elementalLevel: number,
	 *   dominio: number, humillacion: number, nexo: number, multiple: number, triada: number,
	 *   vinculo: number, asedio: number, racha: number, base: number, multiplicador: number,
	 *   tiposMultiplicador: string[], total: number, bonuses: Object[]}}  `bonuses` son los eventos "bonus" ya ordenados (sin `jugador` ni `mana`, que pone quien los emite)
	 */
	E.comboMana = function(lines, captured, elementAt, rules, placed, opts) {
		var details = Array.isArray(captured) ? captured : null;
		var capturedCount = details ? details.length : /** @type {number} */ (captured);
		var cartaEn = opts && opts.cartaEn;
		var cellSet = {}, removed = 0, i, j;
		var elemCells = [], elemental = 0, elemLevel = 0;
		var levels = R(rules, "BONUS_ELEMENTAL_LEVELS");
		var bTri = !!cartaEn && !!R(rules, "BONUS_TRIADA");
		var triada = 0, triCells = [];
		for (i = 0; i < lines.length; i++) {
			var line = lines[i];
			for (j = 0; j < line.length; j++) {
				if (!cellSet[line[j]]) {
					cellSet[line[j]] = true;
					removed++;
				}
			}
			// TRIADA: todas las cartas de la línea con el mismo coste
			if (bTri && line.every(function(p) { return cartaEn(p).mana === cartaEn(line[0]).mana; })) {
				triada += line.length - 2;
				addCells(triCells, line);
			}
			// elemento de las cartas de la línea: todas elementales; todas iguales / al menos 2 iguales / todas distintas
			var kinds = {}, distinct = 0, neutral = false;
			for (j = 0; j < line.length; j++) {
				var el = elementAt(line[j]);
				if (el === undefined || el == E.NEUTRAL) { neutral = true; break; }
				if (!kinds[el]) { kinds[el] = true; distinct++; }
			}
			if (!neutral) {
				var level = (distinct === 1) ? 3 : (distinct < line.length ? 2 : 1);
				var value = levels[level - 1] || 0;
				if (value > 0) {
					elemental += value;
					elemLevel = Math.max(elemLevel, level);
					addCells(elemCells, line);
				}
			}
		}
		var out = {removed: removed, plus: 0, capture: 0, elemental: 0, elementalLevel: 0,
			dominio: 0, humillacion: 0, nexo: 0, multiple: 0, triada: 0, vinculo: 0, asedio: 0, racha: 0,
			base: 0, multiplicador: 1, tiposMultiplicador: [], total: 0, bonuses: []};
		var list = [];
		function add(tipo, cantidad, origen, extra) {
			if (cantidad <= 0) return;
			var b = {type: "bonus", tipo: tipo, cantidad: cantidad, origen: origen};
			for (var k in extra) b[k] = extra[k];
			list.push(b);
		}
		var capturedPositions = details ? details.map(function(d) { return d.position; }) : [];
		var placedOrigin = (placed && placed.position !== undefined) ? [placed.position] : [];
		var allCells = Object.keys(cellSet).map(Number);

		if (R(rules, "BONUS_PLUS") && removed > rules.LINE_LENGTH)
			add("PLUS", removed - rules.LINE_LENGTH, allCells, {cartas: allCells});
		if (R(rules, "BONUS_SUPER") && capturedCount > 1)
			add("SUPER", capturedCount - 1, capturedPositions, {cartas: capturedPositions});
		if (R(rules, "BONUS_ELEMENTAL") && elemental > 0)
			add("ELEMENTAL", elemental, elemCells, {nivel: elemLevel, cartas: elemCells});
		if (triada > 0) add("TRIADA", triada, triCells, {cartas: triCells});
		if (details) {
			var dom = [], hum = [];
			for (i = 0; i < details.length; i++) {
				if (R(rules, "DOMINIO_MODE") === "attack" ? details[i].printed === 10 : details[i].defended === 10) dom.push(details[i].position);
				if (details[i].printed === 1) hum.push(details[i].position);
			}
			if (R(rules, "BONUS_DOMINIO") && dom.length)
				add("DOMINIO", dom.length * R(rules, "DOMINIO_VALUE"), placedOrigin, {cartas: dom});
			if (R(rules, "BONUS_HUMILLACION") && hum.length)
				add("HUMILLACION", hum.length * R(rules, "HUMILLACION_VALUE"), placedOrigin, {cartas: hum});
		}
		if (R(rules, "BONUS_NEXO") && placed && E.nexusCells(rules).indexOf(placed.position) >= 0)
			add("NEXO", R(rules, "NEXO_VALUE"), placedOrigin, {});
		if (cartaEn && placed && placed.position !== undefined && (R(rules, "BONUS_VINCULO") || (R(rules, "BONUS_ASEDIO") && details && details.length))) {
			var pc = cartaEn(placed.position), size = rules.BOARD_SIZE || E.DEFAULT_RULES.BOARD_SIZE;
			if (pc) {
				var pr = Math.floor(placed.position / size), pcol = placed.position % size;
				// VINCULO: vecinas ortogonales tuyas (tras las capturas) de tu mismo elemento
				if (R(rules, "BONUS_VINCULO") && pc.element && pc.element != E.NEUTRAL) {
					var vn = [], dv = [[-1, 0], [0, 1], [1, 0], [0, -1]];
					for (j = 0; j < 4; j++) {
						var vr = pr + dv[j][0], vc = pcol + dv[j][1];
						if (vr < 0 || vr >= size || vc < 0 || vc >= size) continue;
						var vcard = cartaEn(vr * size + vc);
						if (vcard && vcard.owner === pc.owner && vcard.element == pc.element) vn.push(vr * size + vc);
					}
					if (vn.length) {
						var niv = R(rules, "VINCULO_NIVELES");
						add("VINCULO", niv[Math.min(vn.length, 3) - 1] || 0, [placed.position].concat(vn), {cartas: vn});
					}
				}
				// ASEDIO: cartas capturadas rodeadas por 4 vecinas tuyas (el borde solo cuenta como lado cerrado con ASEDIO_BORDES)
				if (R(rules, "BONUS_ASEDIO") && details && details.length) {
					var asedio = [], bordes = !!R(rules, "ASEDIO_BORDES"), da = [[-1, 0], [0, 1], [1, 0], [0, -1]];
					for (i = 0; i < details.length; i++) {
						var ap = details[i].position, ar = Math.floor(ap / size), ac = ap % size, cerrada = true;
						for (j = 0; j < 4 && cerrada; j++) {
							var nr = ar + da[j][0], nc = ac + da[j][1];
							if (nr < 0 || nr >= size || nc < 0 || nc >= size) { if (!bordes) cerrada = false; continue; }
							var ncard = cartaEn(nr * size + nc);
							if (!ncard || ncard.owner !== pc.owner) cerrada = false;
						}
						if (cerrada) asedio.push(ap);
					}
					if (asedio.length) add("ASEDIO", asedio.length * R(rules, "ASEDIO_VALUE"), asedio, {cartas: asedio});
				}
			}
		}
		// RACHA: turnos seguidos formando línea; el n-ésimo da min(n-1, RACHA_MAX)
		if (opts && opts.racha !== undefined && R(rules, "BONUS_RACHA") && lines.length > 0) {
			var nueva = opts.racha + 1;
			add("RACHA", Math.min(nueva - 1, R(rules, "RACHA_MAX")), placedOrigin, {nivel: nueva, cartas: placedOrigin});
		}

		// orden: del menor al mayor (empate: E.BONUS_TIE_ORDER); COMBO al final
		list.sort(function(x, y) {
			return (x.cantidad - y.cantidad) || (E.BONUS_TIE_ORDER.indexOf(x.tipo) - E.BONUS_TIE_ORDER.indexOf(y.tipo));
		});
		if (R(rules, "BONUS_COMBO") && !(opts && opts.noCombo)) {
			var counts = R(rules, "COMBO_COUNTS"), types = 0;
			for (i = 0; i < list.length; i++) {
				if (counts.indexOf(list[i].tipo) >= 0)
					types++;
			}
			var combo = Math.max(0, types - 1), max = R(rules, "COMBO_MAX");
			if (max !== null && max !== undefined)
				combo = Math.min(combo, max);
			add("COMBO", combo, placedOrigin, {});
		}
		var tiposJugada = 0;
		for (i = 0; i < list.length; i++) {
			var t = list[i];
			out.total += t.cantidad;
			if (t.tipo !== "NEXO" && t.tipo !== "COMBO") tiposJugada++;
			switch (t.tipo) {
				case "PLUS": out.plus = t.cantidad; break;
				case "SUPER": out.capture = t.cantidad; break;
				case "ELEMENTAL": out.elemental = t.cantidad; out.elementalLevel = t.nivel; break;
				case "DOMINIO": out.dominio = t.cantidad; break;
				case "HUMILLACION": out.humillacion = t.cantidad; break;
				case "NEXO": out.nexo = t.cantidad; break;
				case "COMBO": out.multiple = t.cantidad; break;
				case "TRIADA": out.triada = t.cantidad; break;
				case "VINCULO": out.vinculo = t.cantidad; break;
				case "ASEDIO": out.asedio = t.cantidad; break;
				case "RACHA": out.racha = t.cantidad; break;
			}
		}
		out.base = out.total;
		// MULTIPLICADORES de la suma (NEXO y COMBO incluidos): RESILIENCIA (poca vida) y ULTRA (muchos tipos distintos), tope MULTIPLICADOR_MAX
		if (out.total > 0 && (R(rules, "BONUS_RESILIENCIA") || R(rules, "BONUS_ULTRA") || R(rules, "BONUS_VENTAJA"))) {
			var mult = [], suma = 0;
			if (opts && E.resilienciaActiva(rules, opts.vidaPropia, opts.vidaRival))
				mult.push("RESILIENCIA");
			if (R(rules, "BONUS_ULTRA") && tiposJugada >= R(rules, "ULTRA_TIPOS"))
				mult.push("ULTRA");
			suma = mult.length;
			if (R(rules, "BONUS_VENTAJA") && opts && opts.ventaja && lines.length > 0) {   // ¡VENTAJA!: primera línea de quien inicia
				mult.push("VENTAJA");
				suma += Math.max((R(rules, "VENTAJA_MULTIPLICADOR") || 2) - 1, 0);
			}
			var factor = Math.min(1 + suma, R(rules, "MULTIPLICADOR_MAX"));
			if (factor > 1) {
				out.multiplicador = factor;
				out.tiposMultiplicador = mult;
				out.total = out.base * factor;
			}
		}
		out.bonuses = list;
		return out;
	};

	function addCells(target, cells) {
		for (var i = 0; i < cells.length; i++) {
			if (target.indexOf(cells[i]) < 0)
				target.push(cells[i]);
		}
	}

	/** Si todas las casillas tienen carta. */
	E.isBoardFull = function(board, rules) {
		for (var i = 0, n = E.cells(rules); i < n; i++) {
			if (board[i] === undefined)
				return false;
		}
		return true;
	};

	/**
	 * Elementos del tablero: cada casilla tiene elemento con probabilidad ELEMENT_CHANCE (la proporción de
	 * cartas con elemento del catálogo, 41 %); el elemento es uno de los 8 al azar. Con BONUS_NEXO y NEXUS_NO_ELEMENT (ambas true por defecto)
	 * las casillas Nexo (E.nexusCells, las 4 esquinas) nunca tienen elemento (ni se sortean: no gastan azar); las otras 12 conservan la misma
	 * probabilidad por casilla (media 12 x 0,4096 = 4,9 casillas elementales en vez de 6,5). Se usa al empezar y tras un tablero lleno.
	 * @return {number[]}
	 */
	E.randomElements = function(state) {
		var rules = state.rules, out = [];
		var nexus = ((R(rules, "BONUS_NEXO") || R(rules, "VICTORIA_NEXOS")) && R(rules, "NEXUS_NO_ELEMENT")) ? E.nexusCells(rules) : [];
		for (var i = 0, n = E.cells(rules); i < n; i++) {
			if (nexus.indexOf(i) >= 0)
				out[i] = E.NEUTRAL;
			else
				out[i] = (E.random(state) < R(rules, "ELEMENT_CHANCE")) ? 1 + E.randomInt(state, 8) : E.NEUTRAL;
		}
		return out;
	};

	// ---------------------------------------------------------------- estado

	/** Lado (Side) de un jugador. */
	E.side = function(state, owner) {
		return (owner === E.PLAYER) ? state.player : state.opponent;
	};

	/** Vida de un jugador: su vida inicial menos el daño que le hizo el rival. */
	E.life = function(state, owner) {
		return E.side(state, owner).startLife - E.side(state, !owner).damage - (E.side(state, owner).lifeLost || 0);   // lifeLost: vida pagada por el propio jugador (EXHUMAR)
	};

	/** Mano del jugador en turno. */
	E.turnHand = function(state) {
		return E.side(state, state.turn).hand;
	};

	/** Una zona de un jugador: "hand", "deck", "graveyard" o "exile" (el tablero no: sus cartas están en juego). */
	E.zone = function(state, owner, name) {
		var s = E.side(state, owner);
		switch (name) {
			case "hand": return s.hand;
			case "deck": return s.deck;
			case "graveyard": return s.graveyard;
			case "exile": return s.exile;
		}
		return undefined;
	};

	/** Si la partida terminó: alguien perdió por maná o cartas, o su vida llegó a 0 o menos. */
	E.isOver = function(state) {
		if (state.loser !== undefined || state.anulada)
			return true;
		return E.life(state, E.PLAYER) <= 0 || E.life(state, E.OPPONENT) <= 0;
	};

	/**
	 * Ganador: > 0 el jugador azul, < 0 el rojo, 0 empate (los dos a 0 de vida en la misma jugada, solo
	 * posible con el tablero lleno). Quien perdió por maná o por cartas pierde aunque tenga más vida.
	 * Con la partida en curso devuelve la diferencia de vida.
	 */
	E.winner = function(state) {
		if (state.anulada)
			return 0;   // partida anulada (red): sin ganador
		if (state.loser !== undefined)
			return (state.loser === E.PLAYER) ? -1 : 1;
		var pl = E.life(state, E.PLAYER), ol = E.life(state, E.OPPONENT);
		if (pl <= 0 && ol <= 0)
			return 0;
		if (pl <= 0)
			return -1;
		if (ol <= 0)
			return 1;
		return pl - ol;
	};

	/** Si el jugador en turno puede tomar la carta extra ahora. */
	E.canDrawExtra = function(state) {
		return state.phase === "turn" && !E.isOver(state) && state.extraDraws < state.rules.EXTRA_DRAWS_PER_TURN &&
			E.side(state, state.turn).deck.length > 0 && !E.handFull(state.rules, E.turnHand(state).length);
	};

	/**
	 * Ya no se pasa el turno: el turno solo termina al colocar una carta, y quien se queda sin cartas en la mano en
	 * su propio turno pierde en el acto (ver handEmptyLoss). Se conserva para el código que la llamaba: siempre false.
	 * @deprecated
	 */
	E.mustPassTurn = function(state) {
		return false;
	};

	/**
	 * SIN JUGADAS (NO_MOVES_LOSS, decisión del usuario, 27-nov-2026): si el jugador en turno tiene alguna colocación legal, contando el
	 * maná que aún podría conseguir sacrificando cartas de su mano y exhumando de su cementerio (la Ofrenda, que existió hasta el 27-nov-2026, se eliminó). Una colocación es
	 * legal si hay una casilla vacía permitida (E.placementRestriction) y una carta de la mano cuyo coste deja el maná por encima de 0
	 * (si no, perdería al pagar). Las condiciones de invocación (activador 6) aún no tienen efecto en el motor. `v` = cambios supuestos
	 * (E.legalPlayAfter): {hand, graveyard, mana, life, exhumes}.
	 * @return {boolean}
	 */
	E.hasLegalPlay = function(state, v) {
		v = v || {};
		var rules = state.rules, me = state.turn;
		var hand = v.hand || E.turnHand(state), grave = v.graveyard || E.side(state, me).graveyard;
		var mana = (v.mana !== undefined) ? v.mana : E.side(state, me).mana;
		var life = (v.life !== undefined) ? v.life : E.life(state, me), foe = E.life(state, !me);
		var exhumes = (v.exhumes !== undefined) ? v.exhumes : state.exhumes;
		if (hand.length < 1) return false;
		var restr = E.placementRestriction(state), free = 0;
		for (var c = 0, n = E.cells(rules); c < n; c++) if (state.board[c] === undefined) free++;
		if (free < 1 || (restr && restr.allowed.length < 1)) return false;
		// maná que podría conseguir exhumando: las de más maná primero, sin pasar del límite por turno ni dejar la vida en 0
		var extraEx = 0;
		if (R(rules, "BONUS_EXHUMAR") && grave.length) {
			var lifeCost = R(rules, "EXHUMAR_LIFE_COST") || 0, k = Math.max(0, E.exhumeLimit(rules, life) - exhumes);
			if (lifeCost > 0) k = Math.min(k, Math.max(0, Math.ceil(life / lifeCost) - 1));
			var gm = grave.map(function(g) { return E.exhumeMana(g, rules); }).sort(function(a, b) { return b - a; });
			for (var e = 0; e < Math.min(k, gm.length); e++) extraEx += Math.max(0, gm[e]) + E.umbralMana(grave.length - e, rules);
		}
		var sac = hand.map(function(h) { return E.sacrificeMana(h, rules, life, foe); }), sacTotal = 0;
		for (var s = 0; s < sac.length; s++) sacTotal += sac[s];
		var free1 = E.turnModifiers(state, me).freeCard;
		for (var i = 0; i < hand.length; i++)
			if (mana + extraEx + sacTotal - sac[i] - (free1 ? 0 : hand[i].mana) > 0) return true;
		return false;
	};

	/**
	 * SIN JUGADAS: si después de la acción (sacrifice / banish / exhume del jugador en turno) aún tendría alguna colocación legal. La
	 * interfaz la usa para avisar «te quedarías sin jugadas» antes de hacerla. Otras acciones: true.
	 */
	E.legalPlayAfter = function(state, action) {
		var me = state.turn, hand = E.turnHand(state), side = E.side(state, me);
		if (state.phase !== "turn" || E.isOver(state)) return true;
		if ((action.type === "sacrifice" || action.type === "banish") && hand[action.index]) {
			var card = hand[action.index], rest = hand.filter(function(c, i) { return i !== action.index; });
			var gain = action.type === "sacrifice" ? E.sacrificeMana(card, state.rules, E.life(state, me), E.life(state, !me)) : 0;
			return E.hasLegalPlay(state, {hand: rest, mana: side.mana + gain});
		}
		if (action.type === "exhume" && side.graveyard[action.index]) {
			var g = side.graveyard[action.index], cost = R(state.rules, "EXHUMAR_LIFE_COST") || 0;
			if (E.life(state, me) - cost <= 0) return false;
			return E.hasLegalPlay(state, {graveyard: side.graveyard.filter(function(c, i) { return i !== action.index; }),
				mana: side.mana + E.exhumeMana(g, state.rules) + E.umbralMana(side.graveyard.length, state.rules), life: E.life(state, me) - cost, exhumes: state.exhumes + 1});
		}
		return true;
	};

	/**
	 * Tras cada acción: SIN JUGADAS ("moves": el jugador en turno no tiene ninguna colocación legal ni sacrificando
	 * ni exhumando; con la mano vacía tampoco puede colocar). Con NO_MOVES_LOSS false, la regla anterior: pierde quien se queda con la
	 * mano vacía en su turno ("hand").
	 */
	function handEmptyLoss(state, events) {
		if (state.phase === "turn" && !E.isOver(state)) {   // (exhumar hasta 0 de vida es derrota por vida, no por falta de jugadas)
			if (R(state.rules, "NO_MOVES_LOSS")) {
				if (!E.hasLegalPlay(state)) { state.loser = state.turn; state.loseReason = "moves"; }
			} else if (E.turnHand(state).length < 1) {
				state.loser = state.turn;
				state.loseReason = "hand";
			}
		}
		gameOverEvent(state, events);
	}

	/**
	 * Crea una partida nueva: baraja los mazos, sortea los elementos y quién inicia, reparte HAND_SIZE
	 * cartas a cada uno y aplica la compensación de quien inicia.
	 * @param {Object} options
	 * @param {Object} [options.rules]  constantes (por defecto Engine.DEFAULT_RULES); se leen en vivo
	 * @param {number} [options.seed]   semilla del azar (por defecto una al azar)
	 * @param {{player: CardData[], opponent: CardData[]}} [options.decks]  cartas de cada mazo (sin él: mazos aleatorios de `options.catalog`)
	 * @param {{player: ?number[], opponent: ?number[]}} [options.mazosIds]  mazos propios por jugador (ids del catálogo `options.catalog`); los ilegales se ignoran
	 * @param {{maxCards?: number, closeFrom?: number}} [options.deckOptions]  opciones de E.randomDeck
	 * @param {CardData[]} [options.catalog]  catálogo para los mazos aleatorios (E.randomDeck; maná = MAX_DECK_MANA por jugador)
	 * @param {boolean} [options.ordenFijo]  mazos sin barajar (la primera carta de la lista se roba primero; Aprender)
	 * @param {boolean} [options.inicia]  quién empieza (true azul, false rojo) en vez del sorteo
	 * @param {number[]} [options.elementos]  elementos fijos del tablero (en vez de sortearlos)
	 * @param {(data: CardData) => EngineCard} [options.makeCard]  fábrica de cartas (por defecto Engine.makeCard)
	 * @return {GameState}
	 */
	E.createGame = function(options) {
		var rules = options.rules || E.DEFAULT_RULES;
		var makeCard = options.makeCard || E.makeCard;
		var seed = (options.seed === undefined) ? (Math.floor(Math.random() * 4294967296) >>> 0) : (options.seed >>> 0);
		var state = {
			rules: rules, seed: seed, rngState: seed,
			board: [], elements: undefined,
			player: newSide(), opponent: newSide(),
			turn: E.PLAYER, first: E.PLAYER, phase: "turn", extraDraws: 0, exhumes: 0,
			loser: undefined, loseReason: undefined, pendingCost: undefined, lastPlay: undefined,
			firstCardPlaced: false, secondCardPlaced: false, firstCardPos: undefined, firstCardUid: undefined, firstLines: 0, fullBoardCount: 0, sacrificedCount: 0, abilityLog: [], timed: [], history: [], nextUid: 1
		};
		for (var i = 0, n = E.cells(rules); i < n; i++)
			state.board[i] = undefined;
		state.nexos = E.nexusCells(rules).map(function() { return undefined; });   // VICTORIA_NEXOS: dueño de cada casilla Nexo (libres al empezar)
		if (options.triada) {   // marcadores iniciales de VICTORIA_TRIADA (Aprender): {player: {...}, opponent: {...}}, parcial; lo ausente = false
			["player", "opponent"].forEach(function(k) {
				var o = options.triada[k] || {};
				state[k].triada = {horizontal: !!o.horizontal, vertical: !!o.vertical, diagonal: !!o.diagonal};
			});
		}
		// esquina de inicio: sale de la semilla con un azar aparte, para no cambiar el reparto de las partidas con semilla
		if (R(rules, "ESQUINA_INICIO"))
			state.esquina = Math.floor(E.random({rngState: seed ^ 0x5BD1E995}) * 4);

		// mazos: CARD_COPIES copias de cada carta del archivo, barajadas
		var build = function(data, owner) {
			var deck = [];
			for (var c = 0; c < (rules.CARD_COPIES || 1); c++) {
				for (var k = 0; k < data.length; k++) {
					var card = makeCard(data[k]);
					card.uid = state.nextUid++;
					card.owner = owner;
					card.deckOwner = owner;
					card.originalOwner = owner;
					card.position = -1;
					card.leftBoard = false;
					card.exileReason = undefined;
					card.turnos = Math.max(parseInt(String(card.turnos), 10) || 0, 0);
					card.turnosLeft = 0;
					deck.push(card);
				}
			}
			if (options.ordenFijo) return deck.reverse();   // ordenFijo (Aprender): sin barajar; la primera carta de la lista es la primera que se roba
			return E.shuffle(state, deck);
		};
		// mazos: los de `options.decks`, o (sin ellos) mazos aleatorios del catálogo `options.catalog` con MAX_DECK_MANA de maná cada uno
		// (E.randomDeck con el azar de esta partida: distintos entre jugadores y repetibles con la semilla)
		// Con DECK_MODE "mazo" cada jugador recibe uno de los mazos hechos, y con "set" el sub-mazo sorteado de un set (E.setDeck), siempre de sets
		// distintos. Un catálogo sin mazos hechos usa "set"; con menos de 2 sets, E.randomDeck.
		var d1, d2, set1, set2;
		var deckMode = R(rules, "DECK_MODE"), hechos = (!options.decks && deckMode === "mazo") ? E.setsConMazo(options.catalog) : [];
		var catalogSets = (!options.decks && (deckMode === "set" || deckMode === "mazo")) ? E.catalogSets(options.catalog) : [];
		if (options.decks) {
			d1 = options.decks.player; d2 = options.decks.opponent;
		} else if (hechos.length >= 2) {
			set1 = hechos[E.randomInt(state, hechos.length)];
			do { set2 = hechos[E.randomInt(state, hechos.length)]; } while (set2 === set1);
			d1 = E.mazoHecho(options.catalog, set1); d2 = E.mazoHecho(options.catalog, set2);
		} else if (catalogSets.length >= 2) {
			var setOptions = {levels: R(rules, "SET_DECK_LEVELS"), excludeRarity: R(rules, "SET_DECK_EXCLUDE_RARITY"), tries: R(rules, "SET_DECK_TRIES")};
			set1 = catalogSets[Math.floor(E.random(state) * catalogSets.length)];
			do { set2 = catalogSets[Math.floor(E.random(state) * catalogSets.length)]; } while (set2 === set1);
			setOptions.set = set1; d1 = E.setDeck(options.catalog, R(rules, "MAX_DECK_MANA"), state, setOptions);
			setOptions.set = set2; d2 = E.setDeck(options.catalog, R(rules, "MAX_DECK_MANA"), state, setOptions);
		} else {
			d1 = E.randomDeck(options.catalog, R(rules, "MAX_DECK_MANA"), state, options.deckOptions);
			d2 = E.randomDeck(options.catalog, R(rules, "MAX_DECK_MANA"), state, options.deckOptions);
		}
		// MAZOS PROPIOS (options.mazosIds {player, opponent}: listas de ids; null = el de arriba): se usan si son legales (E.mazoDeIds con
		// options.catalog); si no, queda el aleatorio y deckInfo.<lado>.fuente = "ilegal" con los motivos en .errores. Sin la opción no cambia nada.
		var fuente = {player: "aleatorio", opponent: "aleatorio"}, errMazo = {};
		if (options.mazosIds) {
			["player", "opponent"].forEach(function(k) {
				if (!options.mazosIds[k]) return;
				var r = E.mazoDeIds(options.mazosIds[k], options.catalog, rules);
				if (r.valid) { fuente[k] = "propio"; if (k === "player") d1 = r.deck; else d2 = r.deck; }
				else { fuente[k] = "ilegal"; errMazo[k] = r.errors; }
			});
		}
		state.deckInfo = {player: {cards: d1.length, mana: E.deckMana(d1)}, opponent: {cards: d2.length, mana: E.deckMana(d2)}};
		if (set1) {
			if (fuente.player !== "propio") state.deckInfo.player.set = set1;
			if (fuente.opponent !== "propio") state.deckInfo.opponent.set = set2;
		}
		if (options.mazosIds) {
			state.deckInfo.player.fuente = fuente.player; state.deckInfo.opponent.fuente = fuente.opponent;
			if (errMazo.player) state.deckInfo.player.errores = errMazo.player;
			if (errMazo.opponent) state.deckInfo.opponent.errores = errMazo.opponent;
		}
		state.player.deck = build(d1, E.PLAYER);
		state.opponent.deck = build(d2, E.OPPONENT);

		if (rules.ELEMENTAL)
			state.elements = options.elementos ? options.elementos.slice() : E.randomElements(state);   // elementos: tablero fijo (Aprender)

		// mano inicial (sin activar habilidades)
		for (var h = 0; h < rules.HAND_SIZE; h++) {
			drawOne(state, E.PLAYER, false);
			drawOne(state, E.OPPONENT, false);
		}

		// quién inicia: al azar; con la SUBASTA DE INICIO (START_AUCTION) ese sorteo solo decide los empates y la partida queda en la
		// fase "auction" hasta la acción "auction" (las dos ofertas secretas), que llama a setupFirst con el ganador
		state.turn = (options.inicia !== undefined) ? !!options.inicia : ((E.random(state) < 0.5) ? E.PLAYER : E.OPPONENT);   // inicia: quien empieza fijo (Aprender)
		state.first = state.turn;
		if (R(rules, "START_AUCTION")) {
			state.phase = "auction";
			state.auctionDraw = state.turn;
			state.player.mana = state.opponent.mana = rules.START_MANA;   // lo que se ve mientras se puja
			state.player.startLife = state.opponent.startLife = rules.START_LIFE;
			return state;
		}
		setupFirst(state, state.turn);
		return state;
	};

	/**
	 * Quién inicia y su compensación (palancas de quien inicia, maná del primer turno, cartas de la mano inicial). La llaman
	 * createGame (sorteo) o la acción "auction" (subasta de inicio).
	 */
	function setupFirst(state, owner) {
		var rules = state.rules;
		state.turn = owner;
		state.first = owner;
		var first = E.side(state, state.turn), second = E.side(state, !state.turn);
		first.mana = rules.START_MANA + rules.FIRST_PLAYER_EXTRA_MANA;
		second.mana = rules.START_MANA;
		first.startLife = rules.START_LIFE + rules.FIRST_PLAYER_EXTRA_LIFE;
		second.startLife = rules.START_LIFE;
		for (var e = 0; e < rules.SECOND_PLAYER_EXTRA_CARDS; e++)
			drawOne(state, !state.turn, false);
		// palancas de equilibrio (desactivadas por defecto): cartas de la mano inicial
		var firstExtra = R(rules, "FIRST_PLAYER_EXTRA_CARDS") + (R(rules, "FIRST_PLAYER_DRAWS_FIRST_TURN") ? 1 : 0);
		for (var f1 = 0; f1 < firstExtra; f1++)
			drawOne(state, state.turn, false);
		for (var q = 0; q < -rules.SECOND_PLAYER_EXTRA_CARDS; q++) {   // menos cartas: la última de la mano va al fondo del mazo
			var h2 = E.side(state, !state.turn);
			if (h2.hand.length > 0)
				h2.deck.unshift(h2.hand.pop());
		}
		first.mana += rules.MANA_PER_TURN;  // maná del primer turno
		if (R(rules, "FIRST_PLAYER_MANA_PER_TURN") !== 0)
			first.mana += R(rules, "FIRST_PLAYER_MANA_PER_TURN");   // su 1.er turno cuenta entre los "primeros N"
		// el primer turno de cada uno se juega con la mano inicial (no se roba)
		first.turns = 1;
		second.turns = rules.SECOND_PLAYER_SKIPS_FIRST_DRAW ? -1 : 0;
	}

	/** SUBASTA DE INICIO: oferta máxima (AUCTION_MAX_BID; null = START_MANA − 1, para no quedarse en 0 de maná y perder). */
	E.auctionMaxBid = function(rules) {
		rules = rules || E.DEFAULT_RULES;
		var m = R(rules, "AUCTION_MAX_BID");
		return (m === null || m === undefined) ? Math.max(0, R(rules, "START_MANA") - 1) : m;
	};

	/**
	 * SUBASTA DE INICIO (acción "auction", fase "auction"): {player, opponent} = maná que ofrece en secreto cada uno (entero 0..máx.).
	 * Empieza quien ofrece más y se le descuenta su oferta; el otro no paga nada. Empate: decide el sorteo de createGame
	 * (state.auctionDraw, como sin subasta) y el ganador paga su oferta. Evento {type: "auction", bids, winner, tie, cost}.
	 */
	function auction(state, events, action) {
		if (state.phase !== "auction") return "phase";
		if (E.auctionMode(state.rules) === "cartas") return auctionCards(state, events, action);
		var max = E.auctionMaxBid(state.rules), ok = function(v) { return typeof v === "number" && Math.floor(v) === v && v >= 0 && v <= max; };
		if (!ok(action.player) || !ok(action.opponent)) return "bid";
		var tie = action.player === action.opponent;
		var winner = tie ? state.auctionDraw : (action.player > action.opponent ? E.PLAYER : E.OPPONENT);
		var cost = (winner === E.PLAYER) ? action.player : action.opponent;
		state.phase = "turn";
		setupFirst(state, winner);
		E.side(state, winner).mana -= cost;
		state.auction = {player: action.player, opponent: action.opponent, winner: winner, tie: tie, cost: cost};
		events.push({type: "auction", bids: {player: action.player, opponent: action.opponent}, winner: winner, tie: tie, cost: cost, mana: E.side(state, winner).mana});
		return undefined;
	}

	/** SUBASTA DE INICIO: "cartas" (por defecto) o "mana" (AUCTION_MODE; con START_AUCTION apagada no hay subasta). */
	E.auctionMode = function(rules) { return R(rules || E.DEFAULT_RULES, "AUCTION_MODE") === "mana" ? "mana" : "cartas"; };

	/** SUBASTA DE CARTAS: máximo de cartas que puede ofrecer cada jugador (AUCTION_MAX_CARDS; siempre le queda al menos 1 carta en la mano para jugar). */
	E.auctionMaxCards = function(rules, handLength) {
		var m = Math.max(0, R(rules || E.DEFAULT_RULES, "AUCTION_MAX_CARDS") | 0);
		return (handLength === undefined) ? m : Math.max(0, Math.min(m, handLength - 1));
	};

	/** Oferta de cartas válida: lista de índices enteros distintos de la mano, como mucho AUCTION_MAX_CARDS. */
	E.validAuctionOffer = function(state, owner, offer) {
		var hand = E.side(state, owner).hand;
		if (!Array.isArray(offer) || offer.length > E.auctionMaxCards(state.rules, hand.length)) return false;
		for (var i = 0; i < offer.length; i++) {
			var k = offer[i];
			if (typeof k !== "number" || Math.floor(k) !== k || k < 0 || k >= hand.length || offer.indexOf(k) !== i) return false;
		}
		return true;
	};

	/**
	 * SUBASTA DE CARTAS (AUCTION_MODE "cartas"): {player, opponent} = índices de la mano que ofrece cada uno en secreto. Gana quien
	 * ofrece más cartas (empate, también 0/0: el sorteo state.auctionDraw); sus cartas ofrecidas van al Destierro boca arriba con motivo
	 * "subasta" (sin maná, sin habilidades: no es un sacrificio); las del otro no se mueven (vuelven a su mano sin revelarse: el evento
	 * solo da su cantidad). Evento {type: "auction", mode: "cartas", bids (cantidades), winner, tie, cost (cartas del ganador), exiled}.
	 */
	function auctionCards(state, events, action) {
		if (!E.validAuctionOffer(state, E.PLAYER, action.player) || !E.validAuctionOffer(state, E.OPPONENT, action.opponent)) return "offer";
		var np = action.player.length, no = action.opponent.length, tie = np === no;
		var winner = tie ? state.auctionDraw : (np > no ? E.PLAYER : E.OPPONENT);
		var offer = (winner === E.PLAYER) ? action.player : action.opponent, side = E.side(state, winner), handLength = side.hand.length;
		var idx = offer.slice().sort(function(a, b) { return a - b; });   // en el orden de la mano
		var exiled = idx.map(function(k) { return side.hand[k]; }), uids = offer.map(function(k) { return side.hand[k].uid; });
		for (var d = idx.length - 1; d >= 0; d--) side.hand.splice(idx[d], 1);   // en el mismo array (la IA guarda la referencia a la mano)
		for (var i = 0; i < exiled.length; i++)
			toExile(state, events, exiled[i], winner, "subasta", "hand");
		state.phase = "turn";
		setupFirst(state, winner);
		// ¡RETORNO!: cartas que puede recuperar, en el orden en que las ofreció (nunca se muta: las copias de la IA lo comparten)
		state.retorno = exiled.length ? {owner: winner, uids: uids} : undefined;
		state.auction = {mode: "cartas", player: np, opponent: no, winner: winner, tie: tie, cost: idx.length};
		events.push({type: "auction", mode: "cartas", bids: {player: np, opponent: no}, winner: winner, tie: tie, cost: idx.length,
			exiled: exiled, indices: offer.slice().sort(function(a, b) { return a - b; }), handLength: handLength, mana: side.mana});
		return undefined;
	}

	function newSide() {
		return {deck: [], hand: [], graveyard: [], exile: [], mana: 0, damage: 0, lifeLost: 0, startLife: 0, turns: 0, manaActions: 0, prevManaActions: undefined, volatile: [], racha: 0, triada: {horizontal: false, vertical: false, diagonal: false}};
	}

	/** Roba una carta del mazo de un jugador a su mano (false si el mazo está vacío). */
	function drawOne(state, owner, triggers, events, reason) {
		var s = E.side(state, owner);
		if (s.deck.length < 1)
			return false;
		var card = s.deck.pop();
		card.owner = owner;
		card.deckOwner = owner;
		card.position = -1;
		s.hand.push(card);
		if (events)
			events.push({type: "draw", owner: owner, card: card, reason: reason || "turn"});
		if (triggers)
			ability(state, events, card, 5);
		return true;
	}

	/** Activa la habilidad de una carta si su activador es `code`: se registra y se emite el evento. */
	function ability(state, events, card, code) {
		if (!card || card.activa !== code)
			return;
		var entry = {card: card, code: code, owner: card.owner};
		state.abilityLog.push(entry);
		// duración limitada ("turnos" > 0): empieza (o vuelve a empezar) la cuenta regresiva
		if (card.turnos > 0) {
			card.turnosLeft = card.turnos;
			if (state.timed.indexOf(card) < 0)
				state.timed.push(card);
		}
		if (events)
			events.push({type: "ability", card: card, code: code, owner: card.owner, turnos: card.turnos || 0});
	}

	/** ¿El activador es un aura (efecto continuo mientras la carta está en su zona)? */
	E.isAura = function(code) {
		return code === E.AURA_BOARD || code === E.AURA_GRAVEYARD;
	};

	/** ¿Una carta con aura está en la zona que su aura exige (4: tablero, 8: un cementerio)? */
	function auraInPlace(state, card) {
		if (card.activa === E.AURA_BOARD)
			return card.position >= 0 && state.board[card.position] === card;
		if (card.activa === E.AURA_GRAVEYARD)
			return state.player.graveyard.indexOf(card) >= 0 || state.opponent.graveyard.indexOf(card) >= 0;
		return true;
	}

	/** Corta la cuenta regresiva de una carta (su aura salió de su zona). */
	function stopTimed(state, card) {
		card.turnosLeft = 0;
		var i = state.timed.indexOf(card);
		if (i >= 0)
			state.timed.splice(i, 1);
	}

	/**
	 * Al terminar cada turno (de cualquiera de los dos jugadores) las habilidades de duración limitada pierden
	 * un turno; al llegar a 0 dejan de estar activas (evento "abilityEnd"). Un aura que ya no está en su zona
	 * se corta sin más.
	 */
	function tickTimed(state, events) {
		var still = [];
		for (var i = 0; i < state.timed.length; i++) {
			var card = state.timed[i];
			if (E.isAura(card.activa) && !auraInPlace(state, card)) {
				card.turnosLeft = 0;
				continue;
			}
			card.turnosLeft--;
			if (card.turnosLeft > 0)
				still.push(card);
			else {
				card.turnosLeft = 0;
				events.push({type: "abilityEnd", card: card, code: card.activa, owner: card.owner});
			}
		}
		state.timed = still;
	}

	/**
	 * Turnos que le quedan a la habilidad de una carta: Infinity para un aura sin límite que está en su zona,
	 * un número mayor que 0 para una de duración limitada en marcha, y 0 si no está activa.
	 */
	E.abilityTurnsLeft = function(state, card) {
		var aura = E.isAura(card.activa);
		if (aura && !auraInPlace(state, card))
			return 0;
		if (card.turnos > 0)
			return (state.timed.indexOf(card) >= 0) ? card.turnosLeft : 0;
		return aura ? Infinity : 0;
	};

	/**
	 * Habilidades activas ahora: las auras que están en su zona (activador 4 en el tablero, 8 en un cementerio)
	 * y las de duración limitada que siguen en marcha, estén donde estén sus cartas.
	 * @return {Array<{card: EngineCard, code: number, owner: Owner, where: string, position: number, turnsLeft: number}>}
	 */
	E.activeAbilities = function(state) {
		var list = [], seen = [];
		var add = function(card, where, owner, position) {
			var left = E.abilityTurnsLeft(state, card);
			if (left > 0 && seen.indexOf(card) < 0) {
				seen.push(card);
				list.push({card: card, code: card.activa, owner: owner, where: where, position: position, turnsLeft: left});
			}
		};
		var orden = E.ordenLectura(state);
		for (var oi = 0; oi < orden.length; oi++) {
			var i = orden[oi], b = state.board[i];
			if (b !== undefined && (b.activa === E.AURA_BOARD || state.timed.indexOf(b) >= 0))
				add(b, "board", b.owner, i);
		}
		var owners = [E.PLAYER, E.OPPONENT];
		for (var o = 0; o < owners.length; o++) {
			var grave = E.side(state, owners[o]).graveyard;
			for (var g = 0; g < grave.length; g++) {
				if (grave[g].activa === E.AURA_GRAVEYARD || state.timed.indexOf(grave[g]) >= 0)
					add(grave[g], "graveyard", owners[o], -1);
			}
		}
		// el resto de las cuentas en marcha: cartas que ya están en una mano, un mazo o el Destierro
		for (var t = 0; t < state.timed.length; t++)
			add(state.timed[t], "other", state.timed[t].owner, -1);
		return list;
	};

	/** Una carta sale del tablero (o de otra zona) hacia el cementerio de quien la jugó desde su mano. */
	function toGraveyard(state, events, card) {
		var fromBoard = (card.position >= 0);
		card.position = -1;
		card.firstBonus = 0;   // el bonus de quien inicia termina al salir del tablero
		card.orientacion = null;   // la próxima colocación fija otra vez la orientación según quien la coloque
		E.side(state, card.deckOwner).graveyard.push(card);
		if (events)
			events.push({type: "toGraveyard", card: card, owner: card.deckOwner, fromBoard: fromBoard});
		if (fromBoard) {
			card.leftBoard = true;
			if (card.activa === E.AURA_BOARD)
				stopTimed(state, card);   // su aura del tablero termina al salir de él
			ability(state, events, card, 3);
		}
		ability(state, events, card, 8);
	}

	/** Una carta va al Destierro de un jugador: "sacrificio" (dio maná) o "destierro" (sin maná). */
	function toExile(state, events, card, owner, reason, from) {
		card.position = -1;
		card.firstBonus = 0;
		card.orientacion = null;
		card.exileReason = reason;
		E.side(state, owner).exile.push(card);
		if (events)
			events.push({type: "exile", card: card, owner: owner, reason: reason, from: from});
	}

	/** Cobra la carta colocada; con 0 de maná o menos se pierde (nadie gana con maná en 0 o negativo). */
	function chargePlay(state, events) {
		if (state.pendingCost === undefined)
			return;
		var owner = state.pendingCost.owner, cost = state.pendingCost.cost;
		var s = E.side(state, owner);
		s.mana -= cost;
		spendVolatile(s, cost);   // MANÁ VOLÁTIL: se paga primero con el que caduca antes
		state.pendingCost = undefined;
		events.push({type: "pay", owner: owner, cost: cost, mana: s.mana});
		if (s.mana <= 0 && state.loser === undefined) {
			state.loser = owner;
			state.loseReason = "mana";
		}
	}

	/** MANÁ VOLÁTIL: descuenta `amount` del maná volátil de un lado (primero el que caduca antes). */
	function spendVolatile(s, amount) {
		var v = s.volatile || [];
		for (var i = 0; i < v.length && amount > 0; i++) {
			var x = Math.min(v[i].amount, amount);
			v[i].amount -= x; amount -= x;
		}
		s.volatile = v.filter(function(e) { return e.amount > 0; });
	}

	/** MANÁ VOLÁTIL: al terminar el turno de `owner`, caduca el volátil que vence en este turno suyo (evento "volatile"). */
	function expireVolatile(state, events, owner) {
		var s = E.side(state, owner), lost = 0, keep = [];
		(s.volatile || []).forEach(function(e) { if (e.expires <= s.turns) lost += e.amount; else keep.push(e); });
		s.volatile = keep;
		if (lost > 0) {
			s.mana -= lost;
			events.push({type: "volatile", owner: owner, amount: lost, mana: s.mana});
		}
	}

	/**
	 * MANÁ VOLÁTIL de un jugador: {total, expiring} (expiring = lo que caduca al final de su turno en curso, o de su próximo turno si no
	 * es el suyo). Ver VOLATILE_MANA.
	 */
	E.volatileMana = function(state, owner) {
		var s = E.side(state, owner), total = 0, expiring = 0, limit = s.turns + (state.turn === owner ? 0 : 1);
		(s.volatile || []).forEach(function(e) { total += e.amount; if (e.expires <= limit) expiring += e.amount; });
		return {total: total, expiring: expiring};
	};

	/** Concede maná de un bono de recursos y emite su evento "bonus" (ver GameEvent). */
	function grantBonus(state, events, tipo, owner, cantidad, origen, extra) {
		var s = E.side(state, owner);
		s.mana += cantidad;
		var e = {type: "bonus", tipo: tipo, jugador: owner, cantidad: cantidad, origen: origen, mana: s.mana};
		for (var k in extra) e[k] = extra[k];
		events.push(e);
	}

	/**
	 * FURIA: quien recibió un golpe de `damage` gana floor(damage / FURIA_DAMAGE_PER_MANA) de maná, salvo que el golpe lo
	 * deje con vida <= 0 (ya perdió). Se llama cuando el daño de la jugada ya está aplicado a los dos jugadores.
	 */
	function furia(state, events, receiver, damage) {
		if (!R(state.rules, "BONUS_FURIA") || damage < 1 || E.life(state, receiver) <= 0)
			return;
		if (lowLife(state.rules, "LOW_LIFE_NO_FURIA_LIFE", E.life(state, receiver)))
			return;
		var amount = Math.floor(damage / E.furiaPer(state.rules, E.life(state, receiver), E.life(state, !receiver)));
		if (amount >= 1)
			grantBonus(state, events, "FURIA", receiver, amount, "vida", {danio: damage});
	}

	/** Divisor de FURIA: FURIA_DAMAGE_PER_MANA, o FURIA_TRAILING_DAMAGE_PER_MANA (si > 0) cuando el que la recibe queda con menos vida que el rival. */
	E.furiaPer = function(rules, recvLife, otherLife) {
		var t = R(rules, "FURIA_TRAILING_DAMAGE_PER_MANA");
		return (t > 0 && recvLife < otherLife) ? t : R(rules, "FURIA_DAMAGE_PER_MANA");
	};

	function gameOverEvent(state, events) {
		if (E.isOver(state) && state.phase !== "over") {
			state.phase = "over";
			events.push({type: "gameOver", winner: E.winner(state), loser: state.loser, reason: state.anulada ? "anulada" : (state.loseReason || "life")});
		}
	}

	// ---------------------------------------------------------------- acciones

	/**
	 * Aplica una acción. El estado se actualiza en su sitio (las cartas son objetos compartidos con la
	 * capa gráfica) y se devuelve junto con los eventos, en el orden en que ocurrieron.
	 * Una acción inválida no cambia nada y devuelve un evento {type: "invalid", reason}.
	 * @param {GameState} state
	 * @param {Action} action
	 * @return {{state: GameState, events: GameEvent[]}}
	 */
	E.apply = function(state, action) {
		var events = [];
		var reason = applyAction(state, action, events);
		if (reason)
			events.push({type: "invalid", action: action, reason: reason, message: E.INVALID_MESSAGES[reason]});
		else {
			state.history.push(action);
			handEmptyLoss(state, events);
		}
		return {state: state, events: events};
	};

	/** @return {string|undefined} motivo si la acción es inválida */
	function applyAction(state, action, events) {
		var rules = state.rules;
		switch (action.type) {

		case "play": {
			if (state.phase !== "turn") return "phase";
			if (E.isOver(state)) return "over";
			var hand = E.turnHand(state);
			if (!(action.index >= 0 && action.index < hand.length)) return "index";
			if (!(action.position >= 0 && action.position < E.cells(rules))) return "position";
			if (state.board[action.position] !== undefined) return "occupied";
			var why = restrictionReason(E.placementRestriction(state), action.position);   // opción D ("distance") y bloqueo en solitario ("locked")
			if (why) return why;
			var card = hand[action.index];
			hand.splice(action.index, 1);
			card.position = action.position;
			card.orientacion = R(rules, "ORIENTACION_POR_DUENO") ? E.orientacionDe(state, card.owner) : null;   // ORIENTACIÓN FIJA POR DUEÑO: la fija quien la coloca
			card.firstBonus = E.firstCardBonus(state, card.owner);   // "first_card": persiste en el tablero; "all_cards_attack": se borra en endTurn
			var mods = E.turnModifiers(state, state.turn);   // palancas de equilibrio (antes de marcar la primera carta)
			card.protected = (card.owner === state.first && !state.firstCardPlaced && !!R(rules, "FIRST_CARD_PROTECTED"));   // FIRST_CARD_PROTECTED: inmune hasta que acabe el turno del rival
			// PROTECCIÓN EN SOLITARIO (bloquea los lados y lleva el escudo): con SOLO_PROTECTION_FIRST_ONLY solo la primera carta de la partida;
			// si no, cualquier carta colocada sola; con la opción apagada, ninguna
			card.soloProtected = E.soloProtects(state, card, action.position);
			if (card.owner === state.first && !state.firstCardPlaced) {
				state.firstCardPos = action.position;   // para la opción D (E.firstCardRestriction)
				state.firstCardUid = card.uid;
			}
			if (card.owner === state.first)
				state.firstCardPlaced = true;   // la primera carta de quien inicia ya se colocó (con o sin bonus): las siguientes no
			if (state.turn !== state.first)
				state.secondCardPlaced = true;
			state.lastNoCapture = mods.noCapture;
			state.board[action.position] = card;
			events.push({type: "place", owner: card.owner, card: card, position: action.position, index: action.index, handLength: hand.length + 1});
			ability(state, events, card, 6);
			ability(state, events, card, 1);
			ability(state, events, card, 4);
			if (card.leftBoard)
				ability(state, events, card, 7);
			state.pendingCost = {owner: card.owner, cost: mods.freeCard ? 0 : card.mana};
			state.lastPlay = {card: card, position: action.position, captured: []};
			if (rules.MANA_CHARGE === "start")
				chargePlay(state, events);
			state.phase = "placed";
			if (state.loser !== undefined) {  // perdió al pagar: la jugada no se resuelve
				state.lastPlay = undefined;
				gameOverEvent(state, events);
			}
			return undefined;
		}

		case "resolve": {
			if (state.phase !== "placed") return "phase";
			if (state.loser === undefined && state.lastPlay !== undefined) {
				resolvePlay(state, events);
				comprobarVictoria(state, events);   // Tríada / Nexos (solo si nadie perdió ni quedó a 0 de vida)
			}
			state.phase = "resolved";
			gameOverEvent(state, events);
			return undefined;
		}

		case "endTurn": {
			// el turno termina solo después de colocar una carta (y resolver la jugada)
			if (state.phase !== "resolved") return "phase";
			if (E.isOver(state)) { gameOverEvent(state, events); return undefined; }
			if (state.lastPlay !== undefined && R(rules, "FIRST_PLAYER_CARD_BONUS_MODE") === "all_cards_attack")
				state.lastPlay.card.firstBonus = 0;   // en ese modo el bonus es solo de ataque: no se queda en la carta
			for (var pi = 0, pn = E.cells(rules); pi < pn; pi++) {   // FIRST_CARD_PROTECTED: al terminar el turno del rival la primera carta deja de estar protegida
				var pc = state.board[pi];
				if (pc !== undefined && pc.owner !== state.turn) {
					pc.protected = false;
					pc.soloProtected = false;   // PROTECCIÓN EN SOLITARIO: dura solo el turno del rival
				}
			}
			tickTimed(state, events);   // termina un turno: las habilidades de duración limitada pierden uno
			var leaving = E.side(state, state.turn);   // TEMPLANZA: recuerda si hizo acciones de maná en el turno que termina
			expireVolatile(state, events, state.turn);   // MANÁ VOLÁTIL: el que ganó en su turno anterior y no gastó, caduca ahora
			leaving.prevManaActions = leaving.manaActions;
			leaving.manaActions = 0;
			state.turn = !state.turn;
			state.extraDraws = 0;
			state.exhumes = 0;
			state.lastPlay = undefined;
			state.phase = "turn";
			var s = E.side(state, state.turn);
			// desde su 2.º turno (o con la mano vacía) roba una carta; sin tope de mano (solo con MAX_HAND > 0 no pasa de ese tope)
			if ((s.turns > 0 || s.hand.length < 1) && !E.handFull(rules, s.hand.length)) {
				if (s.deck.length < 1 && R(rules, "EMPTY_DECK_LOSS")) {   // MAZO VACÍO: no puede hacer el robo obligatorio
					state.loser = state.turn;
					state.loseReason = "deck";
				} else
					drawOne(state, state.turn, true, events, "turn");
			}
			s.turns++;
			s.mana += rules.MANA_PER_TURN;
			// palanca: maná por turno solo para quien inicia (sus primeros N turnos; N = 0: toda la partida)
			var fm = R(rules, "FIRST_PLAYER_MANA_PER_TURN"), fmt = R(rules, "FIRST_PLAYER_MANA_PER_TURN_TURNS");
			if (fm !== 0 && state.turn === state.first && (fmt === 0 || s.turns <= fmt))
				s.mana += fm;
			// regla de remontada: quien empieza el turno con >= N de vida menos que el rival gana maná (sin evento)
			var tl = R(rules, "TRAILING_MANA_LEAD");
			if (tl > 0 && E.life(state, !state.turn) - E.life(state, state.turn) >= tl)
				s.mana += R(rules, "TRAILING_MANA");
			events.push({type: "turn", owner: state.turn});
			// sin cartas en la mano ni en el mazo: no puede jugar, pierde ("moves" con NO_MOVES_LOSS; "cards" con la regla anterior)
			if (s.hand.length < 1 && state.loser === undefined) {   // (sin mano no hay jugada posible: pierde ya, antes de ¡BONUS!; el resto de casos, tras la acción)
				state.loser = state.turn;
				state.loseReason = R(rules, "NO_MOVES_LOSS") ? "moves" : "cards";
			}
			// TEMPLANZA: sin acciones de maná en su turno anterior (el primer turno de cada jugador no la da: prevManaActions undefined)
			var myLife = E.life(state, state.turn), foeLife = E.life(state, !state.turn);
			if (state.loser === undefined && R(rules, "BONUS_TEMPLANZA") && s.prevManaActions === 0 &&
					!lowLife(rules, "LOW_LIFE_NO_TEMPLANZA_LIFE", myLife) &&
					!(R(rules, "LEADER_NO_TEMPLANZA_LEAD") > 0 && myLife - foeLife >= R(rules, "LEADER_NO_TEMPLANZA_LEAD")))
				grantBonus(state, events, "TEMPLANZA", state.turn, R(rules, "TEMPLANZA_VALUE"), "orbe", {});
			gameOverEvent(state, events);
			return undefined;
		}

		case "sacrifice": {  // de la mano del jugador en turno: da el doble de su maná, va al Destierro
			if (state.phase !== "turn") return "phase";
			if (E.isOver(state)) return "over";
			var h = E.turnHand(state);
			if (!(action.index >= 0 && action.index < h.length)) return "index";
			var c = h.splice(action.index, 1)[0];
			var myLifeS = E.life(state, state.turn), foeLifeS = E.life(state, !state.turn);
			var gain = E.sacrificeMana(c, rules, myLifeS, foeLifeS);
			E.side(state, state.turn).mana += gain;
			state.sacrificedCount++;
			E.side(state, state.turn).manaActions++;
			var sacEv = {type: "sacrifice", owner: state.turn, card: c, mana: gain, index: action.index, from: "hand"};
			if (R(rules, "SACRIFICE_DOUBLE_ONLY_TRAILING") && myLifeS < foeLifeS && gain > c.mana)
				sacEv.doble = true;   // «Maná X2» en pantalla
			events.push(sacEv);
			toExile(state, events, c, state.turn, "sacrificio", "hand");
			ability(state, events, c, 2);
			return undefined;
		}

		case "exhume":
			return exhume(state, events, action);

		case "auction":
			return auction(state, events, action);

		case "rendirse": {  // RENDIRSE: válida en cualquier fase (también en la subasta) mientras la partida no haya terminado; quien se rinde pierde
			if (E.isOver(state) || state.phase === "over") return "over";
			if (action.player !== E.PLAYER && action.player !== E.OPPONENT) return "player";
			state.loser = action.player;
			state.loseReason = "rendicion";
			events.push({type: "rendicion", player: action.player});
			gameOverEvent(state, events);
			return undefined;
		}

		case "abandono": {  // JUEGO EN RED: el jugador se desconectó y no volvió a tiempo; como rendirse pero con motivo "abandono"
			if (E.isOver(state) || state.phase === "over") return "over";
			if (action.player !== E.PLAYER && action.player !== E.OPPONENT) return "player";
			state.loser = action.player;
			state.loseReason = "abandono";
			events.push({type: "abandono", player: action.player});
			gameOverEvent(state, events);
			return undefined;
		}

		case "anular": {  // JUEGO EN RED: se desconectaron los dos; la partida termina sin ganador (winner 0, motivo "anulada")
			if (E.isOver(state) || state.phase === "over") return "over";
			state.anulada = true;
			events.push({type: "anulada"});
			gameOverEvent(state, events);
			return undefined;
		}

		case "graveyardSacrifice": {  // alias de "exhume" (BONUS_EXHUMAR); apagada: la habilidad antigua de pruebas
			if (R(rules, "BONUS_EXHUMAR"))
				return exhume(state, events, action);
			var g = E.side(state, action.owner).graveyard;
			if (!(action.index >= 0 && action.index < g.length)) return "index";
			var gc = g.splice(action.index, 1)[0];
			var gm = E.sacrificeMana(gc, rules, E.life(state, action.owner), E.life(state, !action.owner));
			E.side(state, action.owner).mana += gm;
			events.push({type: "sacrifice", owner: action.owner, card: gc, mana: gm, index: action.index, from: "graveyard"});
			toExile(state, events, gc, action.owner, "sacrificio", "graveyard");
			ability(state, events, gc, 2);
			return undefined;
		}

		case "drawExtra": {
			if (!E.canDrawExtra(state)) return "cannot";
			drawOne(state, state.turn, true, events, "extra");
			state.extraDraws++;
			return undefined;
		}

		case "banish": {  // desterrar de la mano del jugador en turno, sin maná (botón de pruebas / habilidad)
			if (state.phase !== "turn") return "phase";
			if (E.isOver(state)) return "over";
			return moveCard(state, events, state.turn, "hand", action.index, state.turn, "exile");
		}

		case "move": {  // habilidades: mover una carta entre zonas
			return moveCard(state, events, action.fromOwner, action.from, action.index, action.toOwner, action.to);
		}
		}
		return "unknown";
	}

	/**
	 * EXHUMAR: el jugador en turno, antes de colocar, sacrifica una carta de SU cementerio (también una prestada que haya
	 * ido a él): da su coste simple (× EXHUMAR_MULTIPLIER), la carta va al Destierro y se activa su habilidad de activador 2.
	 * Máximo EXHUMAR_PER_TURN por turno (error "limit"). Cuenta como acción de maná para TEMPLANZA.
	 */
	function exhume(state, events, action) {
		var rules = state.rules;
		if (!R(rules, "BONUS_EXHUMAR")) return "disabled";
		if (state.phase !== "turn") return "phase";
		if (E.isOver(state)) return "over";
		if (action.owner !== undefined && action.owner !== state.turn) return "owner";
		var g = E.side(state, state.turn).graveyard;
		if (!(action.index >= 0 && action.index < g.length)) return "index";
		var exLimit = E.exhumeLimit(rules, E.life(state, state.turn));
		if (exLimit === 0 && lowLife(rules, "LOW_LIFE_NO_EXHUME_LIFE", E.life(state, state.turn))) return "life";
		if (state.exhumes >= exLimit) return "limit";
		var umbral = E.umbralMana(g.length, rules);   // UMBRAL: el cementerio tenía >= UMBRAL_MIN cartas antes de exhumar
		var card = g.splice(action.index, 1)[0];
		var gain = E.exhumeMana(card, rules);
		state.exhumes++;
		E.side(state, state.turn).manaActions++;
		events.push({type: "sacrifice", owner: state.turn, card: card, mana: gain, index: action.index, from: "graveyard", exhume: true});
		toExile(state, events, card, state.turn, "sacrificio", "graveyard");
		if (R(rules, "EXHUMAR_TRIGGERS"))
			ability(state, events, card, 2);   // desde el 23-nov-2026 no: la carta exhumada no tiene su efecto de sacrificio
		grantBonus(state, events, "EXHUMAR", state.turn, gain, "cementerio", {carta: card});
		if (umbral > 0)
			grantBonus(state, events, "UMBRAL", state.turn, umbral, "cementerio", {carta: card});
		// 24-nov-2026 (decisión del usuario): cada carta exhumada cuesta EXHUMAR_LIFE_COST de vida (con vida <= 0, derrota por vida)
		var lifeCost = R(rules, "EXHUMAR_LIFE_COST") || 0;
		if (lifeCost > 0) {
			var ex = E.side(state, state.turn), abiertos = E.nexosAbiertos(state);
			ex.lifeLost = (ex.lifeLost || 0) + lifeCost;
			events.push({type: "lifeLoss", owner: state.turn, amount: lifeCost, life: E.life(state, state.turn), reason: "exhumar"});
			if (abiertos && !E.nexosAbiertos(state)) cerrarNexos(state, events);
		}
		return undefined;
	}

	/** Si el jugador en turno puede exhumar ahora (BONUS_EXHUMAR, alguna carta en su cementerio y por debajo de EXHUMAR_PER_TURN). */
	E.canExhume = function(state) {
		return !!R(state.rules, "BONUS_EXHUMAR") && state.phase === "turn" && !E.isOver(state) && E.side(state, state.turn).graveyard.length > 0 &&
			state.exhumes < E.exhumeLimit(state.rules, E.life(state, state.turn));
	};

	/** Capturas, líneas, combos, tablero lleno y el cobro al final (MANA_CHARGE = "end"). */
	function resolvePlay(state, events) {
		var rules = state.rules;
		var card = state.lastPlay.card, position = state.lastPlay.position;
		var nexosAntes = E.nexosAbiertos(state) ? nexosDuenos(state, position) : undefined;   // dueños de las casillas Nexo antes de la jugada (sin la carta recién colocada)

		// capturas: todas a la vez, solo ataca la carta colocada
		var details = state.lastNoCapture ? [] : E.captureDetails(state.board, state.elements, card, position, rules);   // cada carta lleva su firstBonus
		var captured = details.map(function(d) { return d.card; });
		var loseOnCapture = !R(rules, "FIRST_PLAYER_CARD_BONUS_KEEP_ON_CAPTURE");
		for (var i = 0; i < captured.length; i++) {
			captured[i].owner = card.owner;
			if (loseOnCapture)
				captured[i].firstBonus = 0;
			events.push({type: "capture", owner: card.owner, card: captured[i], position: captured[i].position});
		}
		state.lastPlay.captured = captured;

		// líneas de los dos jugadores, buscadas antes de retirar nada
		var lines = {};
		lines[E.PLAYER] = E.findLines(state.board, E.PLAYER, rules);
		lines[E.OPPONENT] = E.findLines(state.board, E.OPPONENT, rules);
		var mover = card.owner;
		var board = state.board;
		var rachaAntes = E.side(state, mover).racha || 0;
		var combo = E.comboMana(lines[mover], details, function(pos) { return board[pos].element; }, rules, {position: position, level: card.level},
			{noCombo: E.leaderNoCombo(state, mover), cartaEn: function(pos) { return board[pos]; }, vidaPropia: E.life(state, mover), vidaRival: E.life(state, !mover),
				racha: rachaAntes, ventaja: mover === state.first && !state.firstLines});

		// daño (líneas o tablero lleno) y, ya aplicado a los dos, FURIA para quien lo recibe
		var hits = [];
		var lifeBefore = {}; lifeBefore[E.PLAYER] = E.life(state, E.PLAYER); lifeBefore[E.OPPONENT] = E.life(state, E.OPPONENT);   // vida al empezar a resolver (regla de vida baja de las líneas)
		var removed = Math.max(removeLines(state, events, lines[E.PLAYER], E.PLAYER, hits, lifeBefore), removeLines(state, events, lines[E.OPPONENT], E.OPPONENT, hits, lifeBefore));
		var fullBoard = false;
		if (removed < rules.LINE_LENGTH && E.isBoardFull(board, rules)) {
			fullBoard = true;
			resolveFullBoard(state, events, hits);
		}
		for (var h = 0; h < hits.length; h++)
			furia(state, events, hits[h].receiver, hits[h].damage);
		// tablero lleno sin líneas: ningún bono de jugada
		if (!fullBoard && combo.total > 0) {
			var ms = E.side(state, mover);
			for (var b = 0; b < combo.bonuses.length; b++) {
				var bonus = combo.bonuses[b];
				bonus.jugador = mover;
				ms.mana += bonus.cantidad;
				bonus.mana = ms.mana;
				if (R(rules, "VOLATILE_MANA") && R(rules, "VOLATILE_BONUSES").indexOf(bonus.tipo) >= 0) {   // MANÁ VOLÁTIL: caduca al final de su siguiente turno
					ms.volatile.push({amount: bonus.cantidad, expires: ms.turns + 1});
					bonus.volatil = true;
				}
				events.push(bonus);
			}
			if (combo.total > combo.base) {   // MULTIPLICADORES: el maná de más va después de los bonos (que conservan su cantidad)
				ms.mana += combo.total - combo.base;
				events.push({type: "multiplicador", jugador: mover, tipos: combo.tiposMultiplicador.slice(), base: combo.base, multiplicador: combo.multiplicador,
					total: combo.total, extra: combo.total - combo.base, mana: ms.mana});
			}
			events.push({type: "combo", owner: mover, combo: combo});
		}
		if (state.retorno && (lines[E.PLAYER].length || lines[E.OPPONENT].length))   // ¡RETORNO!: la primera línea de la partida lo resuelve, sea de quien sea
			retorno(state, events, lines);
		// RACHA: el contador se actualiza en cada jugada (también con tablero lleno); solo cambia con BONUS_RACHA
		if (R(rules, "BONUS_RACHA")) {
			var rs = E.side(state, mover);
			if (lines[mover].length > 0) {
				rs.racha = rachaAntes + 1;
				events.push({type: "racha", jugador: mover, nivel: rs.racha});
			} else {
				rs.racha = 0;
				if (rachaAntes >= 2)
					events.push({type: "rachaRota", jugador: mover, nivel: rachaAntes});
			}
		}
		if (rules.MANA_CHARGE !== "start")
			chargePlay(state, events);
		state.pendingCost = undefined;
		// CONDICIONES DE VICTORIA ALTERNATIVAS: marcadores y casillas Nexo (solo eventos y estado; quién gana lo decide "resolve")
		if (R(rules, "VICTORIA_TRIADA"))
			actualizarTriada(state, events, mover, lines);
		if (nexosAntes) {
			if (E.nexosAbiertos(state)) actualizarNexos(state, events, nexosAntes);
			else cerrarNexos(state, events);
		}
	}

	/** ¡RETORNO! (BONUS_RETORNO): primera línea de la partida; si es de quien ganó la subasta, sus cartas vuelven del Destierro a la mano. */
	function retorno(state, events, lines) {
		var r = state.retorno, side = E.side(state, r.owner), celdas = {}, cartas = [];
		state.retorno = undefined;
		if (!R(state.rules, "BONUS_RETORNO") || !lines[r.owner].length || state.loser !== undefined || E.life(state, E.PLAYER) <= 0 || E.life(state, E.OPPONENT) <= 0)
			return;
		lines[r.owner].forEach(function(l) { l.forEach(function(c) { celdas[c] = true; }); });
		var n = Object.keys(celdas).length - state.rules.LINE_LENGTH + 1;
		for (var i = 0; i < r.uids.length && cartas.length < n && !E.handFull(state.rules, side.hand.length); i++) {
			for (var k = 0; k < side.exile.length; k++) {
				if (side.exile[k].uid !== r.uids[i]) continue;
				var carta = side.exile.splice(k, 1)[0];
				carta.exileReason = undefined;
				side.hand.push(carta);
				cartas.push(carta);
				break;
			}
		}
		if (cartas.length)
			events.push({type: "retorno", jugador: r.owner, cartas: cartas});
	}

	/** Dueño de cada casilla de NEXUS_CELLS en el tablero (undefined = libre); `ignorar` = una posición que se cuenta como libre. */
	function nexosDuenos(state, ignorar) {
		return E.nexusCells(state.rules).map(function(c) { return (c !== ignorar && state.board[c] !== undefined) ? state.board[c].owner : undefined; });
	}

	/** VICTORIA_TRIADA: enciende los marcadores de las líneas de cada jugador y apaga los de quien vio una línea rival (eventos solo en cambios reales). */
	function actualizarTriada(state, events, mover, lines) {
		var dirs = ["horizontal", "vertical", "diagonal"], orden = [mover, !mover];
		for (var o = 0; o < 2; o++) {
			var who = orden[o], side = E.side(state, who), antes = side.triada;
			var despues = E.triadaTras(antes, lines[who], lines[!who], state.rules);
			for (var d = 0; d < 3; d++)
				if (antes[dirs[d]] !== despues[dirs[d]])
					events.push({type: "triadaMarcador", jugador: who, direccion: dirs[d], enciende: despues[dirs[d]]});
			if (dirs.some(function(k) { return antes[k] !== despues[k]; }))
				side.triada = despues;   // objeto nuevo: nunca se muta (clones superficiales de la IA)
		}
	}

	/** NEXOS_VIDA_CIERRE: alguien acaba de bajar a esa vida; desde ahora las esquinas no tienen dueño para la victoria. */
	function cerrarNexos(state, events) {
		state.nexos = E.nexusCells(state.rules).map(function() { return undefined; });
		events.push({type: "nexosCerrados", vida: state.rules.NEXOS_VIDA_CIERRE});
	}

	/** VICTORIA_NEXOS: compara los dueños de las casillas Nexo antes y después de la jugada y guarda state.nexos (array nuevo si cambió). */
	function actualizarNexos(state, events, antes) {
		var cells = E.nexusCells(state.rules), despues = nexosDuenos(state, -1), cuenta = {}, cambio = false;
		cuenta[E.PLAYER] = E.nexosDe(state.board, E.PLAYER, state.rules);
		cuenta[E.OPPONENT] = E.nexosDe(state.board, E.OPPONENT, state.rules);
		for (var i = 0; i < cells.length; i++) {
			if (antes[i] === despues[i])
				continue;
			cambio = true;
			if (antes[i] !== undefined)
				events.push({type: "nexo", casilla: cells[i], jugador: antes[i], gana: false, nexos: cuenta[antes[i]]});
			if (despues[i] !== undefined)
				events.push({type: "nexo", casilla: cells[i], jugador: despues[i], gana: true, nexos: cuenta[despues[i]]});
		}
		var previo = state.nexos;
		if (cambio || !previo || previo.length !== despues.length || previo.some(function(v, k) { return v !== despues[k]; }))
			state.nexos = despues;
	}

	/**
	 * Tras resolverse una jugada: si nadie perdió ya ni quedó a 0 de vida, gana quien jugó con los 3 marcadores de Tríada o con las 4
	 * casillas Nexo (Tríada primero). Pone loser/loseReason y emite "victoria" (justo antes de "gameOver").
	 */
	function comprobarVictoria(state, events) {
		var rules = state.rules, who = state.turn, motivo;
		if (state.loser !== undefined || E.life(state, E.PLAYER) <= 0 || E.life(state, E.OPPONENT) <= 0)
			return;
		var t = E.side(state, who).triada;
		if (R(rules, "VICTORIA_TRIADA") && t.horizontal && t.vertical && t.diagonal)
			motivo = "triada";
		else if (E.nexosAbiertos(state) && E.nexosDe(state.board, who, rules) === E.nexusCells(rules).length)
			motivo = "nexos";
		if (motivo === undefined)
			return;
		state.loser = !who;
		state.loseReason = motivo;
		events.push({type: "victoria", jugador: who, motivo: motivo});
	}

	/** Retira las líneas de un jugador: 1 de daño al rival por carta distinta. Devuelve las cartas retiradas. */
	function removeLines(state, events, lines, owner, hits, lifeBefore) {
		if (lines.length < 1)
			return 0;
		var seen = {}, cards = [];
		for (var i = 0; i < lines.length; i++) {
			for (var j = 0; j < lines[i].length; j++)
				seen[lines[i][j]] = true;
		}
		var orden = E.ordenLectura(state);   // las cartas salen en orden de lectura
		for (var oi = 0; oi < orden.length; oi++)
			if (seen[orden[oi]] && state.board[orden[oi]] !== undefined)
				cards.push(state.board[orden[oi]]);
		var dmg = cards.length, golpe = 0;
		if (owner === state.first && cards.length > 0) {   // palanca: daño extra de las líneas de quien inicia
			golpe = lineBonusLeft(state);
			dmg += golpe;
			state.firstLines++;
		}
		if (cards.length > 0 && lifeBefore && lowLife(state.rules, "LOW_LIFE_LINE_BONUS_LIFE", lifeBefore[owner]))
			dmg += R(state.rules, "LOW_LIFE_LINE_BONUS_DAMAGE");
		E.side(state, owner).damage += dmg;
		hits.push({receiver: !owner, damage: dmg});
		events.push({type: "lines", owner: owner, lines: lines, cards: cards, positions: cards.map(function(c) { return c.position; }), damage: dmg});
		if (golpe > 0)   // ¡PRIMER GOLPE!: ya va sumado en `damage`; el evento es para la pantalla
			events.push({type: "primerGolpe", jugador: owner, danio: golpe, posiciones: cards.map(function(c) { return c.position; })});
		for (var k = 0; k < cards.length; k++) {
			state.board[cards[k].position] = undefined;
			toGraveyard(state, events, cards[k]);
		}
		return cards.length;
	}

	/** Tablero lleno sin líneas: 1 de daño por carta de cada color, se vacía y se sortean los elementos. */
	function resolveFullBoard(state, events, hits) {
		var cards = [], counts = {};
		counts[E.PLAYER] = 0;
		counts[E.OPPONENT] = 0;
		var orden = E.ordenLectura(state);   // las cartas salen en orden de lectura
		for (var i = 0; i < orden.length; i++) {
			var card = state.board[orden[i]];
			if (card === undefined)
				continue;
			counts[card.owner]++;
			cards.push(card);
		}
		state.player.damage += counts[E.PLAYER];
		state.opponent.damage += counts[E.OPPONENT];
		hits.push({receiver: E.OPPONENT, damage: counts[E.PLAYER]}, {receiver: E.PLAYER, damage: counts[E.OPPONENT]});
		state.fullBoardCount++;
		events.push({type: "fullBoard", playerCards: counts[E.PLAYER], opponentCards: counts[E.OPPONENT], cards: cards, positions: cards.map(function(c) { return c.position; })});
		for (var k = 0; k < cards.length; k++) {
			state.board[cards[k].position] = undefined;
			toGraveyard(state, events, cards[k]);
		}
		if (state.elements !== undefined) {
			var fresh = E.randomElements(state);
			for (var e = 0; e < fresh.length; e++)
				state.elements[e] = fresh[e];  // el mismo array: la IA guarda una referencia
			events.push({type: "elements", elements: state.elements});
		}
	}

	/**
	 * Mueve una carta entre zonas (mano, mazo, cementerio, Destierro), propias o del rival. El tablero
	 * nunca; el Destierro solo como destino. A una mano o un mazo: la carta pasa a ser de ese jugador
	 * (a su cementerio cuando salga del tablero), al mazo en un lugar al azar; la mano llena (solo con MAX_HAND > 0)
	 * no recibe. Al Destierro: sin maná ("destierro"). index: número, "random" o "top".
	 * @return {string|undefined} motivo si no se pudo
	 */
	function moveCard(state, events, fromOwner, from, index, toOwner, to) {
		var source = E.zone(state, fromOwner, from), dest = E.zone(state, toOwner, to);
		if (source === undefined || dest === undefined || from === "exile") return "zone";
		if (from === to && fromOwner === toOwner) return "same";
		if (index === "random")
			index = E.randomInt(state, source.length);
		else if (index === "top")
			index = source.length - 1;
		if (!(index >= 0 && index < source.length)) return "index";
		if (to === "hand" && E.handFull(state.rules, dest.length)) return "full";

		var card = source.splice(index, 1)[0];
		card.position = -1;
		card.firstBonus = 0;
		card.orientacion = null;
		card.exileReason = undefined;
		events.push({type: "move", card: card, fromOwner: fromOwner, from: from, index: index, toOwner: toOwner, to: to});
		if (to === "exile") {
			toExile(state, events, card, toOwner, "destierro", from);
		} else {
			if (to === "hand" || to === "deck")
				card.owner = toOwner;
			card.deckOwner = toOwner;
			if (to === "deck")
				dest.splice(E.randomInt(state, dest.length + 1), 0, card);
			else
				dest.push(card);
			if (to === "hand")
				ability(state, events, card, 5);
			else if (to === "graveyard")
				ability(state, events, card, 8);
		}
		return undefined;
	}

	/**
	 * Vista previa de una jugada, SIN cambiar el estado: qué capturaría la carta `index` de la mano del jugador en
	 * turno colocada en `position`, qué líneas formaría, cuánto daño haría, los combos, el coste y el maná que le
	 * quedaría, y si perdería al pagar o ganaría la partida. Es la misma regla que "play" + "resolve" (la usan la
	 * pantalla al pasar el ratón por una casilla, y puede usarla la IA).
	 * @param {GameState} state
	 * @param {number} index  carta de la mano del jugador en turno
	 * @param {number} position  casilla
	 * @return {{valid: boolean, reason?: string, owner?: Owner, position?: number, captures?: number[],
	 *   lines?: number[][], lineCells?: number[], damage?: number, combo?: Object, fullBoard?: {player: number, opponent: number}|null,
	 *   furia?: {self: number, rival: number}, cost?: number, manaAfter?: number, losesByMana?: boolean, wins?: boolean,
	 *   element?: {cell: number, card: number, bonus: number}|null, firstBonus?: number}}
	 */
	E.preview = function(state, index, position) {
		var rules = state.rules;
		if (state.phase !== "turn" || E.isOver(state)) return {valid: false, reason: "phase"};
		var hand = E.turnHand(state);
		if (!(index >= 0 && index < hand.length)) return {valid: false, reason: "index"};
		if (!(position >= 0 && position < E.cells(rules))) return {valid: false, reason: "position"};
		if (state.board[position] !== undefined) return {valid: false, reason: "occupied"};
		var why = restrictionReason(E.placementRestriction(state), position);
		if (why) return {valid: false, reason: why};
		var owner = state.turn;
		var src = hand[index];
		// copia ligera del tablero: solo lo que leen las reglas
		/** @type {(c: EngineCard, pos: number) => EngineCard} */
		var copy = function(c, pos) { return /** @type {EngineCard} */ (/** @type {any} */ ({owner: c.owner, element: c.element, mana: c.mana, uid: c.uid, ranks: c.ranks, orientacion: (c.orientacion === undefined) ? null : c.orientacion, level: c.level, position: pos, firstBonus: c.firstBonus || 0, protected: !!c.protected, soloProtected: !!c.soloProtected})); };
		var board = [];
		for (var i = 0, n = E.cells(rules); i < n; i++)
			board[i] = (state.board[i] === undefined) ? undefined : copy(state.board[i], i);
		var card = copy(src, position);
		card.owner = owner;
		card.orientacion = R(rules, "ORIENTACION_POR_DUENO") ? E.orientacionDe(state, owner) : null;
		card.firstBonus = E.firstCardBonus(state, owner);
		var mods = E.turnModifiers(state, owner);
		board[position] = card;

		var mana = E.side(state, owner).mana;
		var cost = mods.freeCard ? 0 : src.mana;
		var payFirst = (rules.MANA_CHARGE === "start");
		var out = {valid: true, owner: owner, position: position, captures: [], lines: [], lineCells: [], damage: 0,
			combo: {removed: 0, plus: 0, capture: 0, elemental: 0, elementalLevel: 0, dominio: 0, humillacion: 0,
				nexo: 0, multiple: 0, triada: 0, vinculo: 0, asedio: 0, racha: 0, base: 0, multiplicador: 1,
				tiposMultiplicador: [], total: 0, bonuses: []}, fullBoard: null, furia: {self: 0, rival: 0},
			cost: cost, manaAfter: mana - cost, losesByMana: false, wins: false, element: null,
			firstBonus: E.firstCardBonus(state, owner)};
		// elemento de la casilla: +1 a los cuatro valores si la carta es del mismo elemento, −1 si no
		// (también una carta neutral); null si la casilla no tiene elemento o la regla está apagada
		var cellElement = (state.elements === undefined) ? E.NEUTRAL : state.elements[position];
		if (cellElement !== undefined && cellElement != E.NEUTRAL)
			out.element = {cell: cellElement, card: src.element, bonus: (src.element == cellElement) ? 1 : -1};
		if (payFirst && mana - cost <= 0) {  // pierde al pagar: la jugada no se resuelve
			out.losesByMana = true;
			return out;
		}
		var details = mods.noCapture ? [] : E.captureDetails(board, state.elements, card, position, rules);
		for (var k = 0; k < details.length; k++) {
			details[k].card.owner = owner;
			out.captures.push(details[k].position);
		}
		var lines = E.findLines(board, owner, rules);
		var combo = E.comboMana(lines, details, function(pos) { return board[pos].element; }, rules, {position: position, level: src.level},
			{noCombo: mods.noCombo, cartaEn: function(pos) { return board[pos]; }, vidaPropia: E.life(state, owner), vidaRival: E.life(state, !owner),
				racha: E.side(state, owner).racha || 0, ventaja: owner === state.first && !state.firstLines});
		out.lines = lines;
		var seen = {};
		for (var l = 0; l < lines.length; l++) {
			for (var m = 0; m < lines[l].length; m++) {
				if (!seen[lines[l][m]]) {
					seen[lines[l][m]] = true;
					out.lineCells.push(lines[l][m]);
				}
			}
		}
		out.damage = out.lineCells.length + (out.lineCells.length > 0 ? mods.lineBonus : 0);
		var rivalLife = E.life(state, !owner);
		if (out.damage < rules.LINE_LENGTH && E.isBoardFull(board, rules)) {
			var counts = {player: 0, opponent: 0};
			for (var f = 0; f < board.length; f++) {
				if (board[f].owner === E.PLAYER) counts.player++;
				else counts.opponent++;
			}
			out.fullBoard = counts;
			out.damage = (owner === E.PLAYER) ? counts.player : counts.opponent;
		} else {
			out.combo = combo;
		}
		// FURIA (informativa): maná que ganaría cada uno por el daño de esta jugada si no queda con vida <= 0
		if (R(rules, "BONUS_FURIA")) {
			var hitRival = out.damage, hitSelf = 0;
			if (out.fullBoard)
				hitSelf = (owner === E.PLAYER) ? out.fullBoard.opponent : out.fullBoard.player;
			var rivalAfter = rivalLife - hitRival, selfAfter = E.life(state, owner) - hitSelf;   // vidas tras todo el daño de la jugada (como en furia())
			if (rivalAfter > 0 && !lowLife(rules, "LOW_LIFE_NO_FURIA_LIFE", rivalAfter)) out.furia.rival = Math.floor(hitRival / E.furiaPer(rules, rivalAfter, selfAfter));
			if (selfAfter > 0 && !lowLife(rules, "LOW_LIFE_NO_FURIA_LIFE", selfAfter)) out.furia.self = Math.floor(hitSelf / E.furiaPer(rules, selfAfter, rivalAfter));
		}
		out.manaAfter = mana - cost + (out.fullBoard ? 0 : combo.total) + out.furia.self;
		if (!payFirst && out.manaAfter <= 0)
			out.losesByMana = true;
		var myLife = E.life(state, owner) - (out.fullBoard ? ((owner === E.PLAYER) ? out.fullBoard.opponent : out.fullBoard.player) : 0);
		out.wins = !out.losesByMana && rivalLife - out.damage <= 0 && myLife > 0;
		return out;
	};

	/** La jugada completa: play + resolve + endTurn (IA, simulador y pruebas). */
	E.playTurn = function(state, index, position) {
		var events = E.apply(state, {type: "play", index: index, position: position}).events;
		if (events.length && events[events.length - 1].type === "invalid")
			return {state: state, events: events};
		events = events.concat(E.apply(state, {type: "resolve"}).events);
		events = events.concat(E.apply(state, {type: "endTurn"}).events);
		return {state: state, events: events};
	};

	/** Repite una partida: misma semilla, mismos mazos y las acciones de otra, una por una. */
	E.replay = function(options, history) {
		var state = E.createGame(options);
		var events = [];
		for (var i = 0; i < history.length; i++)
			events = events.concat(E.apply(state, history[i]).events);
		return {state: state, events: events};
	};

	return E;
})();

if (typeof module !== "undefined" && module.exports)
	module.exports = Engine;
