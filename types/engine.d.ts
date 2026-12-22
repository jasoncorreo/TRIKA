declare const Engine_1: {
    /** Jugadores. */
    PLAYER: boolean;
    OPPONENT: boolean;
    /** Códigos de los elementos (los mismos del GDD y del catálogo). */
    ELEMENTS: {
        NEUTRAL: number;
        FUEGO: number;
        AGUA: number;
        TIERRA: number;
        RAYO: number;
        HIELO: number;
        VIENTO: number;
        VENENO: number;
        BOSQUE: number;
    };
    NEUTRAL: number;
    /** Activadores de las habilidades (campo "activa" de la carta). */
    TRIGGERS: string[];
    AURA_BOARD: number;
    AURA_GRAVEYARD: number;
    /**
     * Reglas por defecto. El juego en el navegador pasa `Game` (que define estas mismas constantes) para
     * que el menú y las pruebas puedan cambiarlas en vivo.
     */
    DEFAULT_RULES: {
        BOARD_SIZE: number;
        HAND_SIZE: number;
        MAX_HAND: number;
        MIN_DECK_CARDS: number;
        CARD_COPIES: number;
        START_LIFE: number;
        START_MANA: number;
        FIRST_PLAYER_EXTRA_MANA: number;
        FIRST_PLAYER_EXTRA_LIFE: number;
        FIRST_PLAYER_CARD_BONUS: number;
        FIRST_PLAYER_CARD_BONUS_TURNS: number;
        FIRST_PLAYER_CARD_BONUS_CAP: number | null;
        SECOND_PLAYER_EXTRA_CARDS: number;
        SECOND_PLAYER_SKIPS_FIRST_DRAW: boolean;
        FIRST_PLAYER_EXTRA_CARDS: number;
        FIRST_PLAYER_DRAWS_FIRST_TURN: boolean;
        FIRST_PLAYER_MANA_PER_TURN: number;
        FIRST_PLAYER_MANA_PER_TURN_TURNS: number;
        SECOND_PLAYER_NO_CAPTURE_FIRST_TURN: boolean;
        FIRST_CARD_PROTECTED: boolean;
        SOLO_PROTECTION: boolean;
        START_AUCTION: boolean;
        AUCTION_MAX_BID: number | null;
        FIRST_PLAYER_LINE_BONUS_DAMAGE: number;
        FIRST_PLAYER_LINE_BONUS_MODE: string | number;
        FIRST_PLAYER_FIRST_CARD_FREE: boolean;
        SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE: number;
        SECOND_PLAYER_FIRST_CARD_DISTANCE_METRIC: string;
        MANA_PER_TURN: number;
        SACRIFICE_MANA_MULTIPLIER: number;
        LINE_LENGTH: number;
        MANA_CHARGE: string;
        EXTRA_DRAWS_PER_TURN: number;
        ELEMENT_CHANCE: number;
        NEXUS_NO_ELEMENT: boolean;
        ELEMENTAL: boolean;
        MAX_LEVEL: number;
        MAX_DECK_MANA: number;
        BONUS_PLUS: boolean;
        BONUS_SUPER: boolean;
        BONUS_ULTRA: boolean;
        ULTRA_VALUE: number;
        BONUS_ELEMENTAL: boolean;
        BONUS_ELEMENTAL_LEVELS: number[];
        BONUS_DOMINIO: boolean;
        DOMINIO_VALUE: number;
        BONUS_HUMILLACION: boolean;
        HUMILLACION_VALUE: number;
        BONUS_MATAGIGANTES: boolean;
        MATAGIGANTES_VALUE: number;
        BONUS_NEXO: boolean;
        NEXO_VALUE: number;
        NEXUS_CELLS: number[];
        BONUS_COMBO: boolean;
        COMBO_MAX: any;
        COMBO_COUNTS: string[];
        BONUS_FURIA: boolean;
        FURIA_DAMAGE_PER_MANA: number;
        BONUS_EXHUMAR: boolean;
        EXHUMAR_MULTIPLIER: number;
        EXHUMAR_PER_TURN: number;
        BONUS_OFRENDA: boolean;
        OFRENDA_MULTIPLIER: number;
        OFRENDA_PER_TURN: number;
        BONUS_TEMPLANZA: boolean;
        TEMPLANZA_VALUE: number;
    };
    /** Orden de los bonos de jugada con igual cantidad (de menor a mayor intensidad visual). COMBO va siempre al final. */
    BONUS_TIE_ORDER: string[];
    /**
     * Valor de una regla; si el objeto de reglas no la define (p. ej. el `Game` del navegador, que copia las constantes
     * una por una) se usa la de DEFAULT_RULES. `null` es un valor válido (COMBO_MAX = sin tope).
     */
    rule: (rules: any, key: any) => any;
    /** Casillas Nexo de unas reglas (NEXUS_CELLS, o las 4 esquinas si es null). */
    nexusCells: (rules: any) => any;
    /**
     * Resuelve un mazo (lista de ids del catálogo u objetos de carta completos) a datos de carta;
     * las entradas inválidas se omiten y se avisan con onError (por defecto console.error).
     */
    resolveDeck: (entries: (number | CardData)[], catalog: CardData[], onError?: (msg: string) => void, nombre?: string) => CardData[];
    /** Índice id -> carta de un catálogo (se calcula una vez por catálogo). */
    catalogIndex: (catalog: CardData[]) => {
        [id: number]: CardData;
    };
    /**
     * Siguiente número al azar en [0, 1) (mulberry32), avanzando el estado del generador.
     * @param {GameState} state
     * @return {number}
     */
    random: (state: GameState) => number;
    /** Entero al azar en [0, n). */
    randomInt: (state: any, n: any) => number;
    /** Baraja un array en su sitio (Fisher-Yates) con el azar del estado. */
    shuffle: (state: any, array: any) => any;
    /**
     * Coste de maná de una carta: parte entera del promedio de sus 4 valores.
     * (1,1,1,1) -> 1; (1,2,3,4) -> 2; (10,5,1,7) -> 5.
     * @param {number[]} ranks
     * @return {number}
     */
    manaCost: (ranks: number[]) => number;
    /** Maná que da sacrificar una carta (coste × SACRIFICE_MANA_MULTIPLIER). */
    sacrificeMana: (card: any, rules: any, life?: number, foeLife?: number) => number;
    sacrificeMultiplier: (rules: any, life?: number, foeLife?: number) => any;
    /** Máximo de exhumaciones por turno para un jugador con esa vida (reglas de vida baja). */
    exhumeLimit: (rules: any, life: number) => number;
    /** true si el COMBO de `owner` no da maná ahora (LEADER_NO_COMBO_LEAD). */
    leaderNoCombo: (state: GameState, owner: boolean) => boolean;
    /** Divisor de FURIA según la vida del que la recibe y la del rival (FURIA_TRAILING_DAMAGE_PER_MANA). */
    furiaPer: (rules: any, recvLife: number, otherLife: number) => number;
    /** Código de un elemento dado como nombre ("FUEGO") o número. */
    elementCode: (value: any) => any;
    /**
     * Crea una carta en juego a partir de sus datos. La capa gráfica puede pasar su propia fábrica
     * (Card de card.js) a createGame; el motor solo usa los campos de EngineCard.
     * @param {CardData} data
     * @return {EngineCard}
     */
    makeCard: (data: CardData) => EngineCard;
    /** Número de casillas. */
    cells: (rules: any) => number;
    isAlone: (board: Array<EngineCard | undefined>, position: number, rules?: any) => boolean;
    /**
     * Capturas de una carta al colocarse, con detalle: se comparan los lados que se tocan con los 4 vecinos
     * ortogonales; captura el valor mayor (con ±1 por el elemento de cada casilla); el empate no.
     * Cada captura lleva el lado de la carta colocada que la hizo y su valor IMPRESO (sin el ±1 del elemento),
     * que usan DOMINIO (A = 10) y HUMILLACIÓN (1).
     * @param {Array<EngineCard|undefined>} board  el tablero (la carta ya está en él o no, da igual)
     * @param {number[]|undefined} elements
     * @param {EngineCard} card
     * @param {number} position
     * @param {Object} rules
     * @param {number} [bonus]  bonificador de quien inicia (E.firstCardBonus) a los cuatro lados de la carta colocada; 0 si no hay
     * @return {Array<{card: EngineCard, position: number, side: number, printed: number}>}  side: 0 arriba, 1 derecha, 2 abajo, 3 izquierda
     */
    captureDetails: (board: Array<EngineCard | undefined>, elements: number[] | undefined, card: EngineCard, position: number, rules: any, bonus?: number) => Array<{
        card: EngineCard;
        position: number;
        side: number;
        printed: number;
    }>;
    /**
     * Bonificador de carta de quien inicia (FIRST_PLAYER_CARD_BONUS) que recibiría ahora la carta que coloque `owner`
     * (por defecto el jugador en turno): 0 si no inició la partida, si la regla vale 0 o si ya pasaron
     * FIRST_PLAYER_CARD_BONUS_TURNS turnos propios (0 = toda la partida). El turno en curso cuenta (el primero es el 1).
     * @param {GameState} state
     * @param {boolean} [owner]
     * @return {number}
     */
    firstCardBonus: (state: GameState, owner?: boolean) => number;
    /**
     * Palancas de equilibrio (desactivadas por defecto) que cambian la próxima jugada de `owner`: noCapture, lineBonus, freeCard, cardBonus y forbidden
     * (casillas prohibidas por la opción D, ver firstCardRestriction).
     * @param {GameState} state
     * @param {boolean} [owner]  por defecto el jugador en turno
     */
    turnModifiers: (state: GameState, owner?: boolean) => {
        cardBonus: number;
        noCapture: boolean;
        lineBonus: number;
        noCombo: boolean;
        freeCard: boolean;
        forbidden: number[];
    };
    /** Distancia entre dos casillas del tablero: "manhattan" (|dfila| + |dcolumna|) o "chebyshev" (el mayor de los dos; la diagonal vale 1). */
    cellDistance: (a: number, b: number, n: number, metric: string) => number;
    /**
     * OPCIÓN D (SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE > 0): restricción de la primera carta del 2.º jugador respecto a la primera de quien inicia;
     * null si no aplica (regla en 0, no es su primera carta, la carta de quien inicia ya salió del tablero o no quedarían casillas válidas).
     */
    soloLockCells: (state: GameState) => number[];
    auctionMaxBid: (rules?: any) => number;
    placementRestriction: (state: GameState) => {
        forbidden: number[];
        allowed: number[];
        distance: number[];
        locked: number[];
        lifted: boolean;
    } | null;
    firstCardRestriction: (state: GameState) => {
        from: number;
        minDistance: number;
        metric: string;
        forbidden: number[];
        allowed: number[];
    } | null;
    /** Textos claros de los motivos de acción inválida que lo necesitan (el evento "invalid" los trae en `message`). */
    INVALID_MESSAGES: {
        distance: string;
    };
    /** Maná total de un mazo (suma de los costes de sus cartas). */
    deckMana: (deck: CardData[]) => number;
    /**
     * Mazo aleatorio sin cartas repetidas con `maxMana` de maná exacto si es posible (si no, el máximo <= maxMana).
     * `rng`: una semilla numérica o un objeto con `rngState` (se avanza). Opciones: maxCards, closeFrom (3 por defecto).
     */
    randomDeck: (catalog: CardData[], maxMana: number, rng: number | {
        rngState: number;
    }, options?: {
        maxCards?: number;
        closeFrom?: number;
    }) => CardData[];
    /** Cartas rivales que captura una carta al colocarse (ver captureDetails). */
    captures: (board: any, elements: any, card: any, position: any, rules: any, bonus: any) => EngineCard[];
    /**
     * Líneas de un jugador: tramos de LINE_LENGTH o más cartas seguidas (horizontal, vertical o diagonal).
     * Un tramo de 4 es UNA línea de 4.
     * @return {number[][]} arrays de posiciones, uno por línea
     */
    findLines: (board: any, owner: any, rules: any) => number[][];
    /**
     * Bonos de maná de la JUGADA de quien colocó (PLUS, SUPER, ULTRA, ELEMENTAL, DOMINIO, HUMILLACION, MATAGIGANTES, NEXO
     * y COMBO), cada uno con su regla BONUS_*. Una línea normal de 3 no da nada. Ver el formato en GameEvent.
     *  - PLUS:         +1 por cada carta retirada de más sobre LINE_LENGTH (todas las líneas de la jugada juntas)
     *  - SUPER:        +1 por cada captura después de la primera, con o sin línea
     *  - ULTRA:        ULTRA_VALUE por cada línea de BOARD_SIZE cartas (de borde a borde); se suma al PLUS
     *  - ELEMENTAL:    por línea con todas las cartas elementales (elemento de la carta; una neutral anula la línea):
     *                  todas iguales BONUS_ELEMENTAL_LEVELS[2], si no al menos 2 iguales [1], todas distintas [0]
     *  - DOMINIO:      DOMINIO_VALUE por carta capturada con un lado de valor IMPRESO 10
     *  - HUMILLACION:  HUMILLACION_VALUE por carta capturada con un lado de valor IMPRESO 1
     *  - MATAGIGANTES: MATAGIGANTES_VALUE por carta capturada de nivel mayor que el de la colocada
     *  - NEXO:         NEXO_VALUE si la carta se colocó en una casilla de NEXUS_CELLS
     *  - COMBO:        +1 por cada tipo de COMBO_COUNTS con maná > 0 más allá del primero (tope COMBO_MAX; NEXO no cuenta por defecto)
     * @param {number[][]} lines   líneas del jugador en esta jugada
     * @param {number|Array<{card: EngineCard, position: number, side: number, printed: number}>} captured  número de cartas
     *   capturadas (solo cuenta SUPER) o el detalle de E.captureDetails (necesario para DOMINIO, HUMILLACION y MATAGIGANTES)
     * @param {(pos: number) => number} elementAt  elemento de la carta en una casilla
     * @param {Object} rules
     * @param {{position: number, level: number}} [placed]  la carta colocada (necesaria para NEXO y MATAGIGANTES)
     * @return {{removed: number, plus: number, capture: number, elemental: number, elementalLevel: number, ultra: number,
     *   dominio: number, humillacion: number, matagigantes: number, nexo: number, multiple: number, total: number,
     *   bonuses: Object[]}}  `bonuses` son los eventos "bonus" ya ordenados (sin `jugador` ni `mana`, que pone quien los emite)
     */
    comboMana: (lines: number[][], captured: number | Array<{
        card: EngineCard;
        position: number;
        side: number;
        printed: number;
    }>, elementAt: (pos: number) => number, rules: any, placed?: {
        position: number;
        level: number;
    }, opts?: {
        noCombo?: boolean;
    }) => {
        removed: number;
        plus: number;
        capture: number;
        elemental: number;
        elementalLevel: number;
        ultra: number;
        dominio: number;
        humillacion: number;
        matagigantes: number;
        nexo: number;
        multiple: number;
        total: number;
        bonuses: any[];
    };
    /** Si todas las casillas tienen carta. */
    isBoardFull: (board: any, rules: any) => boolean;
    /**
     * Elementos del tablero: cada casilla tiene elemento con probabilidad ELEMENT_CHANCE (la proporción de
     * cartas con elemento del catálogo, 41 %); el elemento es uno de los 8 al azar. Con BONUS_NEXO y NEXUS_NO_ELEMENT (ambas true por defecto)
     * las casillas Nexo (E.nexusCells, las 4 esquinas) nunca tienen elemento (ni se sortean: no gastan azar); las otras 12 conservan la misma
     * probabilidad por casilla (media 12 x 0,4096 = 4,9 casillas elementales en vez de 6,5). Se usa al empezar y tras un tablero lleno.
     * @return {number[]}
     */
    randomElements: (state: any) => number[];
    /** Lado (Side) de un jugador. */
    side: (state: any, owner: any) => any;
    /** Vida de un jugador: su vida inicial menos el daño que le hizo el rival. */
    life: (state: any, owner: any) => number;
    /** Mano del jugador en turno. */
    turnHand: (state: any) => any;
    /** Una zona de un jugador: "hand", "deck", "graveyard" o "exile" (el tablero no: sus cartas están en juego). */
    zone: (state: any, owner: any, name: any) => any;
    /** Si la partida terminó: alguien perdió por maná o cartas, o su vida llegó a 0 o menos. */
    isOver: (state: any) => boolean;
    /**
     * Ganador: > 0 el jugador azul, < 0 el rojo, 0 empate (los dos a 0 de vida en la misma jugada, solo
     * posible con el tablero lleno). Quien perdió por maná o por cartas pierde aunque tenga más vida.
     * Con la partida en curso devuelve la diferencia de vida.
     */
    winner: (state: any) => number;
    /** Si el jugador en turno puede tomar la carta extra ahora. */
    canDrawExtra: (state: any) => boolean;
    /**
     * Ya no se pasa el turno: el turno solo termina al colocar una carta, y quien se queda sin cartas en la mano en
     * su propio turno pierde en el acto (ver handEmptyLoss). Se conserva para el código que la llamaba: siempre false.
     * @deprecated
     */
    mustPassTurn: (state: any) => boolean;
    /**
     * Crea una partida nueva: baraja los mazos, sortea los elementos y quién inicia, reparte HAND_SIZE
     * cartas a cada uno y aplica la compensación de quien inicia.
     * @param {Object} options
     * @param {Object} [options.rules]  constantes (por defecto Engine.DEFAULT_RULES); se leen en vivo
     * @param {number} [options.seed]   semilla del azar (por defecto una al azar)
     * @param {{player: CardData[], opponent: CardData[]}} options.decks  cartas de cada mazo
     * @param {(data: CardData) => EngineCard} [options.makeCard]  fábrica de cartas (por defecto Engine.makeCard)
     * @return {GameState}
     */
    createGame: (options: {
        rules?: any;
        seed?: number;
        decks?: {
            player: CardData[];
            opponent: CardData[];
        };
        catalog?: CardData[];
        deckOptions?: {
            maxCards?: number;
            closeFrom?: number;
        };
        makeCard?: (data: CardData) => EngineCard;
    }) => GameState;
    /** ¿El activador es un aura (efecto continuo mientras la carta está en su zona)? */
    isAura: (code: any) => boolean;
    /**
     * Turnos que le quedan a la habilidad de una carta: Infinity para un aura sin límite que está en su zona,
     * un número mayor que 0 para una de duración limitada en marcha, y 0 si no está activa.
     */
    abilityTurnsLeft: (state: any, card: any) => any;
    /**
     * Habilidades activas ahora: las auras que están en su zona (activador 4 en el tablero, 8 en un cementerio)
     * y las de duración limitada que siguen en marcha, estén donde estén sus cartas.
     * @return {Array<{card: EngineCard, code: number, owner: Owner, where: string, position: number, turnsLeft: number}>}
     */
    activeAbilities: (state: any) => Array<{
        card: EngineCard;
        code: number;
        owner: Owner;
        where: string;
        position: number;
        turnsLeft: number;
    }>;
    /**
     * Aplica una acción. El estado se actualiza en su sitio (las cartas son objetos compartidos con la
     * capa gráfica) y se devuelve junto con los eventos, en el orden en que ocurrieron.
     * Una acción inválida no cambia nada y devuelve un evento {type: "invalid", reason}.
     * @param {GameState} state
     * @param {Action} action
     * @return {{state: GameState, events: GameEvent[]}}
     */
    apply: (state: GameState, action: Action) => {
        state: GameState;
        events: GameEvent[];
    };
    /** Si el jugador en turno puede exhumar ahora (BONUS_EXHUMAR y alguna carta en su cementerio). */
    canExhume: (state: any) => boolean;
    /** Si el jugador en turno puede hacer una Ofrenda ahora (BONUS_OFRENDA, mazo no vacío y por debajo de OFRENDA_PER_TURN). */
    canOffer: (state: any) => boolean;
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
    preview: (state: GameState, index: number, position: number) => {
        valid: boolean;
        reason?: string;
        owner?: Owner;
        position?: number;
        captures?: number[];
        lines?: number[][];
        lineCells?: number[];
        damage?: number;
        combo?: any;
        fullBoard?: {
            player: number;
            opponent: number;
        } | null;
        furia?: {
            self: number;
            rival: number;
        };
        cost?: number;
        manaAfter?: number;
        losesByMana?: boolean;
        wins?: boolean;
        element?: {
            cell: number;
            card: number;
            bonus: number;
        } | null;
        firstBonus?: number;
    };
    /** La jugada completa: play + resolve + endTurn (IA, simulador y pruebas). */
    playTurn: (state: any, index: any, position: any) => {
        state: any;
        events: GameEvent[];
    };
    /** Repite una partida: misma semilla, mismos mazos y las acciones de otra, una por una. */
    replay: (options: any, history: any) => {
        state: GameState;
        events: any[];
    };
};
export = Engine_1;
export type Owner = boolean;
export type CardData = {
    id: number;
    name?: string;
    /**
     * [arriba, derecha, abajo, izquierda], de 1 a 10
     */
    ranks: number[];
    /**
     * nombre (FUEGO...) o código (0 a 8)
     */
    element?: string | number;
    level?: number;
    hability?: string;
    criatura?: number;
    habilidad?: number;
    /**
     * activador de la habilidad (1 a 8)
     */
    activa?: number;
    /**
     * turnos que dura activa la habilidad (0 o sin escribir = sin límite)
     */
    turnos?: number;
};
export type EngineCard = {
    /**
     * único dentro de la partida
     */
    uid: number;
    id: number;
    name: string;
    ranks: number[];
    /**
     * coste: parte entera de (suma de valores / 4)
     */
    mana: number;
    /**
     * código 0 a 8
     */
    element: number;
    level: number;
    hability: string;
    criatura?: number;
    habilidad?: number;
    activa: number;
    /**
     * turnos que dura la habilidad una vez activada (0 = sin límite: aura "infinita")
     */
    turnos: number;
    /**
     * cuenta regresiva en marcha: turnos que le quedan (0 = no hay cuenta en marcha)
     */
    turnosLeft: number;
    /**
     * color actual (cambia al ser capturada)
     */
    owner: Owner;
    /**
     * de qué mano salió: a ese cementerio vuelve
     */
    deckOwner: Owner;
    /**
     * de qué mazo es (se devuelve al terminar la partida)
     */
    originalOwner: Owner;
    /**
     * casilla del tablero, o -1
     */
    position: number;
    /**
     * ya salió del tablero alguna vez (activador 7 al volver)
     */
    leftBoard: boolean;
    /**
     * "sacrificio" | "destierro" | "ofrenda"
     */
    exileReason: string | undefined;
    /**
     * bonus de quien inicia con el que se colocó (solo mientras dura su turno de colocación; 0 = ninguno). Informativo: la capa gráfica lo muestra; el motor lo recalcula con E.firstCardBonus
     */
    firstBonus: number;
    /**
     * FIRST_CARD_PROTECTED: true mientras la primera carta de la partida es inmune a captura (hasta que acabe el primer turno del rival)
     */
    protected: boolean;
    /**
     * SOLO_PROTECTION: true mientras la carta, colocada sin vecinas en sus 4 lados, es inmune a captura (hasta que acabe el turno del rival)
     */
    soloProtected?: boolean;
};
export type Side = {
    /**
     * mazo (la última es la próxima que se roba)
     */
    deck: EngineCard[];
    hand: EngineCard[];
    graveyard: EngineCard[];
    /**
     * "Destierro"
     */
    exile: EngineCard[];
    mana: number;
    /**
     * daño hecho al rival (su vida = startLife − damage del otro)
     */
    damage: number;
    startLife: number;
    /**
     * turnos jugados (−1: salta el robo de su 2.º turno, experimento)
     */
    turns: number;
    /**
     * acciones de maná hechas en el turno en curso (sacrificio de mano, Exhumar, Ofrenda): para TEMPLANZA
     */
    manaActions: number;
    /**
     * acciones de maná de su turno anterior (undefined: todavía no terminó su primer turno)
     */
    prevManaActions: number | undefined;
};
export type GameState = {
    /**
     * constantes (ver Engine.DEFAULT_RULES); se leen en vivo
     */
    rules: any;
    seed: number;
    rngState: number;
    board: Array<EngineCard | undefined>;
    /**
     * elemento de cada casilla (undefined: regla apagada)
     */
    elements: number[] | undefined;
    player: Side;
    opponent: Side;
    turn: Owner;
    /**
     * quién inició la partida
     */
    first: Owner;
    /**
     * "turn" | "placed" | "resolved" | "over"
     */
    phase: string;
    /**
     * cartas extra tomadas en este turno
     */
    extraDraws: number;
    /**
     * Ofrendas hechas en este turno (límite OFRENDA_PER_TURN)
     */
    offerings: number;
    /**
     * Exhumaciones hechas en este turno (límite EXHUMAR_PER_TURN)
     */
    exhumes: number;
    loser: Owner | undefined;
    /**
     * "mana" | "cards" (empieza su turno sin cartas) | "hand" (se quedó sin cartas en
     * la mano en su propio turno, antes de colocar: el turno solo termina al poner una carta)
     */
    loseReason: string | undefined;
    pendingCost: {
        owner: Owner;
        cost: number;
    } | undefined;
    lastPlay: {
        card: EngineCard;
        position: number;
        captured: EngineCard[];
    } | undefined;
    fullBoardCount: number;
    sacrificedCount: number;
    abilityLog: Array<{
        card: EngineCard;
        code: number;
        owner: Owner;
    }>;
    /**
     * cartas con una habilidad de duración limitada en marcha (turnosLeft > 0)
     */
    timed: EngineCard[];
    /**
     * acciones aplicadas, en orden (para repetir la partida)
     */
    history: any[];
    nextUid: number;
};
export type Action = {
    /**
     *   "exhume" (EXHUMAR): sacrificar una carta del PROPIO cementerio del jugador en turno (coste simple), antes de colocar.
     *   "offering" (OFRENDA): la carta superior del PROPIO mazo va al Destierro (coste simple); sin index.
     *   "graveyardSacrifice": alias antiguo de "exhume" (con BONUS_EXHUMAR activa); con la regla apagada conserva el comportamiento
     *   anterior (sacrificio desde el cementerio de `owner`, ×SACRIFICE_MANA_MULTIPLIER, sin comprobar turno ni fase).
     */
    type: "play" | "resolve" | "endTurn" | "sacrifice" | "drawExtra" | "banish" | "move" | "exhume" | "offering" | "graveyardSacrifice";
    /**
     * carta (play, sacrifice, banish, exhume, graveyardSacrifice, move)
     */
    index?: number | "random" | "top";
    /**
     * casilla (play)
     */
    position?: number;
    /**
     * graveyardSacrifice (con "exhume" es opcional: debe ser el jugador en turno)
     */
    owner?: Owner;
    /**
     * move
     */
    fromOwner?: Owner;
    /**
     * move
     */
    from?: "hand" | "deck" | "graveyard";
    /**
     * move
     */
    toOwner?: Owner;
    /**
     * move
     */
    to?: "hand" | "deck" | "graveyard" | "exile";
};
export type GameEvent = {
    /**
     * EVENTOS DE BONOS DE MANÁ (formato para la capa gráfica y la IA).
     * Cada concesión de maná de un bono emite UN evento (un bono por tipo y jugada; ELEMENTAL suma sus líneas en uno solo):
     *
     *   {type: "bonus", tipo, jugador, cantidad, origen, mana, nivel?, cartas?, carta?, danio?}
     *     tipo      "PLUS"|"SUPER"|"ULTRA"|"ELEMENTAL"|"DOMINIO"|"HUMILLACION"|"MATAGIGANTES"|"NEXO"|"COMBO"
     *               |"FURIA"|"EXHUMAR"|"OFRENDA"|"TEMPLANZA"
     *     jugador   Owner que RECIBE el maná (FURIA: quien recibió el daño; los demás: quien juega / actúa / empieza turno)
     *     cantidad  maná ganado (> 0)
     *     origen    number[] (posiciones del tablero de las cartas que lo originan; ver abajo) o, para los bonos de recursos,
     *               "cementerio" (EXHUMAR) | "mazo" (OFRENDA) | "vida" (FURIA) | "orbe" (TEMPLANZA)
     *     mana      maná del jugador DESPUÉS de esta concesión (para sincronizar el contador)
     *     nivel     solo ELEMENTAL: 1 (PRISMA) | 2 (AFINIDAD) | 3 (ELEMENTAL), el mejor nivel logrado en la jugada
     *     cartas    (PLUS, ULTRA, ELEMENTAL: posiciones de las cartas de las líneas que lo dan; SUPER, DOMINIO, HUMILLACION,
     *               MATAGIGANTES: posiciones de las cartas capturadas que lo dan)
     *     carta     EXHUMAR / OFRENDA: la EngineCard sacrificada / revelada (en OFRENDA se ve por primera vez aquí)
     *     danio     FURIA: el daño del golpe
     *   Orígenes de los bonos de jugada (number[]): PLUS/ULTRA/ELEMENTAL = casillas de las cartas de las líneas que lo dan
     *   (las cartas ya habrán salido al cementerio cuando llegue el evento, pero las posiciones se conservan); SUPER =
     *   casillas de las cartas capturadas; DOMINIO/HUMILLACION/MATAGIGANTES = [casilla de la carta colocada] (las capturadas
     *   en `cartas`); NEXO = [casilla colocada]; COMBO = [casilla colocada].
     *
     *   Orden: los bonos de jugada salen DEL MENOR AL MAYOR por `cantidad` (empate: NEXO, SUPER, PLUS, DOMINIO, MATAGIGANTES,
     *   ELEMENTAL, ULTRA, HUMILLACION) y COMBO siempre el último. Van después de los eventos de capturas, líneas
     *   (y FURIA, que se emite justo después del daño), y antes del evento heredado "combo".
     *   EXHUMAR y OFRENDA: "sacrifice"/"offering", "exile" y (EXHUMAR) "ability" y por último "bonus".
     *   TEMPLANZA: después del evento "turn" del jugador que empieza.
     *
     *   Compatibilidad: el evento heredado {type: "combo", owner, combo} se sigue emitiendo tras los bonos de jugada (nunca
     *   FURIA/EXHUMAR/OFRENDA/TEMPLANZA) cuando hay alguno; `combo` es {removed, plus, capture, elemental, elementalLevel,
     *   ultra, dominio, humillacion, matagigantes, nexo, multiple, total, bonuses}: los campos antiguos se mantienen
     *   (capture = SUPER, multiple = COMBO, elemental = maná del bono ELEMENTAL) y `total` ya incluye todos los bonos de
     *   jugada; `bonuses` es la lista de los eventos "bonus" de la jugada.
     *
     * Otros eventos nuevos: {type: "offering", owner, card, mana} (OFRENDA; la carta se revela aquí) y {type: "sacrifice", ...,
     * from: "graveyard", exhume: true} para EXHUMAR (el "sacrifice" de la mano no cambia).
     */
    type: string;
};
