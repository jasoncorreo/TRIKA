"use strict";

/**
 * NIVELES DE IA (fase 1). Todo lo ajustable de los niveles está aquí; la lógica (js/motor/ia_niveles.js) no tiene números propios.
 *
 *  nombre / etiqueta   texto en pantalla (Game.nombreIA)
 *  frase / alGanar / alPerder   personalidad en su tarjeta, y lo que dice al final si gana o si pierde (Fase 3; borrador, sin revisar)
 *  perfil              BALANCED o STRATEGIST: de cuál hereda (apertura, subasta, pesos)
 *  error               probabilidad de equivocarse (jugar al azar entre las `errorEntre` mejores jugadas razonables)
 *  errorEntre          cuántas de las mejores jugadas entran en el sorteo del error
 *  umbralError         una jugada no es razonable si su valor queda más de esto por debajo de la mejor
 *  reglas              reglas que cambian solo en las partidas contra ese nivel (Game.ponerReglasDeNivel); sin este campo, las de siempre
 *  bonos               tipos de bono que valora al elegir (null = todos); no cambia los bonos que recibe de verdad
 *  exhumar             "apuro" (solo exhuma si no puede pagar ninguna carta, ni sacrificando) | "normal"
 *  ofensivo            0..1: mezcla de los pesos del perfil con los de OffensiveAI
 *  pesos               (opcional) factores sobre los pesos del perfil: {threat: 0.2} = casi no ve las amenazas de línea del rival
 *                      exhumeLife: lo que le cuesta la vida de Exhumar; stress: cuánto teme quedarse con poco maná
 *  busqueda            null | {candidatas, muestras, profundidad, minMuestras, pesoValor, escalaValor}
 *                        candidatas: las K mejores jugadas por valor de un turno que se simulan
 *                        muestras: partidas hipotéticas por candidata (el rival y el mazo propio se inventan en cada una, sin trampas)
 *                        profundidad: jugadas simuladas DESPUÉS de la candidata (1 = la mejor respuesta del rival)
 *                        minMuestras: muestras mínimas para comparar una candidata
 *                        pesosSim: (opcional) factores de las jugadas simuladas de los dos; si falta, `pesos`
 *                        pesoValor / escalaValor: peso (en probabilidad) y escala del valor de un turno en la nota final
 *  subasta             (opcional) puja por empezar: cartas [mín, máx] y extra; si falta, la del perfil (la Estratega pagaba de más: cada carta
 *                      que se destierra es maná y jugadas que faltan al final)
 *  limiteMs / margenMs límite público de tiempo por jugada; la búsqueda se corta en limiteMs - margenMs
 *  valoracion          (opcional) pesos propios de la posición final; si falta, Game.VALORACION_IA
 */
Game.NIVELES_IA = {
	// Novato e Iniciado (Yei, 31-dic-2026): quienes empezaban se atoraban con Aprendiz, que antes era el primero
	NOVATO: {nombre: "Novato", etiqueta: "Muy fácil", frase: "¿Las cartas van boca arriba, verdad?",
		alGanar: "¿Eso era ganar? ¡Se siente bien!", alPerder: "¡Qué divertido! ¿Me enseñas cómo lo hiciste?", perfil: "BALANCED", error: 0.85, errorEntre: 10, umbralError: 80,
		bonos: [], exhumar: "apuro", ofensivo: 0, pesos: {threat: 0, exposure: 0, stress: 0.7}, busqueda: null, subasta: {cartas: [0, 0], extra: 0}, limiteMs: 500, margenMs: 250,
		reglas: {ELEMENTAL: false, BONUS_ELEMENTAL: false, BONUS_VINCULO: false}},   // sin elementos: una cuenta menos para quien empieza (idea de Yei, 31-dic-2026)
	INICIADO: {nombre: "Iniciado", etiqueta: "Fácil", frase: "Anoche leí las reglas. Casi todas.",
		alGanar: "¡Funcionó! Justo como decía el libro.", alPerder: "Esa página todavía no la he leído.", perfil: "BALANCED", error: 0.65, errorEntre: 7, umbralError: 45,
		bonos: ["PLUS"], exhumar: "apuro", ofensivo: 0, pesos: {threat: 0.15, exposure: 0.2, stress: 0.7}, busqueda: null, subasta: {cartas: [0, 1], extra: 0}, limiteMs: 500, margenMs: 250},
	APRENDIZ: {nombre: "Aprendiz", etiqueta: "Normal", frase: "Aún me tiemblan las cartas, pero aprendo rápido.",
		alGanar: "¿Gané? ¡Gané! Que no se entere mi maestro de que fue suerte.", alPerder: "Bien jugado. Mañana practico el doble.", perfil: "BALANCED", error: 0.5, errorEntre: 5, umbralError: 25,
		bonos: ["PLUS"], exhumar: "apuro", ofensivo: 0, pesos: {threat: 0.2, exposure: 0.3, stress: 0.7}, busqueda: null, subasta: {cartas: [0, 1], extra: 0}, limiteMs: 500, margenMs: 250},
	GUARDIAN: {nombre: "Guardián", etiqueta: "Avanzado", frase: "Defiendo cada casilla como si fuera mi casa.",
		alGanar: "Las murallas resisten. Vuelve cuando quieras.", alPerder: "Abriste una brecha en mis murallas. Respeto.", perfil: "BALANCED", error: 0.2, errorEntre: 4, umbralError: 25,
		bonos: ["PLUS", "SUPER", "NEXO"], exhumar: "normal", ofensivo: 0.3, pesos: {exhumeLife: 10, stress: 0.5}, busqueda: null, subasta: {cartas: [0, 1], extra: 0}, limiteMs: 500, margenMs: 250},
	HECHICERO: {nombre: "Hechicero", etiqueta: "Difícil", frase: "Cada carta es un conjuro. Yo pienso varias jugadas por delante.",
		alGanar: "Lo vi venir hace tres turnos.", alPerder: "Ese hechizo no estaba en mis libros.", perfil: "STRATEGIST", error: 0, errorEntre: 1, umbralError: 25,
		bonos: null, exhumar: "normal", ofensivo: 0, pesos: {exhumeLife: 10, stress: 0.4},
		busqueda: {candidatas: 8, muestras: 3, profundidad: 1, minMuestras: 2, pesoValor: 0.05, escalaValor: 20},
		subasta: {cartas: [0, 1], extra: 0}, limiteMs: 1500, margenMs: 250},
	LEYENDA: {nombre: "Leyenda", etiqueta: "Legendario", frase: "Mil partidas, ninguna igual. Enséñame algo nuevo.",
		alGanar: "Las leyendas no caen tan fácil.", alPerder: "Hoy la historia la escribes tú.", perfil: "STRATEGIST", error: 0, errorEntre: 1, umbralError: 25,
		bonos: null, exhumar: "normal", ofensivo: 0.3, pesos: {exhumeLife: 10, stress: 0.4},
		busqueda: {candidatas: 10, muestras: 32, profundidad: 7, minMuestras: 3, pesoValor: 0.05, escalaValor: 20},
		subasta: {cartas: [0, 1], extra: 0}, limiteMs: 3000, margenMs: 250}
};

/** Pesos de la valoración de la posición final de una simulación (probabilidad = sigmoide de la combinación lineal). */
Game.VALORACION_IA = {
	vida: 0.16,        // por punto de diferencia de vida
	vidaBaja: 2.0,     // la diferencia de vida pesa hasta (1 + vidaBaja) veces más cuando alguno tiene poca vida
	vidaRef: 10,       // vida a partir de la cual se nota «poca vida»
	mana: 0.04,        // por punto de diferencia de maná (cada uno tope manaTope)
	manaTope: 12,
	manaMinimo: 3,     // por debajo de este maná propio se resta manaBajo por punto que falta
	manaBajo: 0.25,
	mano: 0.06,        // por carta de diferencia en la mano
	cementerio: 0.03,  // por punto de maná exhumable de diferencia
	racha: 0.04,       // por turno de racha de diferencia
	casillas: 0.05,    // por casilla del tablero de diferencia
	potMueve: 0.12,    // potencial de línea de quien mueve
	potOtro: 0.04,     // potencial de línea del otro
	nexo: 0.05,        // por nivel (0, 1, 3, 7) de esquinas: con 3 se está a una de ganar (VICTORIA_NEXOS)
	triada: 0.05,      // por nivel (0, 1, 3) de marcadores de Tríada encendidos (VICTORIA_TRIADA)
	escala: 1
};

/** Orden de los niveles (de menor a mayor). */
Game.idsNivelesIA = function() { return Object.keys(Game.NIVELES_IA); };

/** Nivel con el que empieza quien aún no eligió ninguno. */
Game.NIVEL_INICIAL = "NOVATO";

/**
 * REGLAS DE UN NIVEL (campo `reglas`): se ponen al empezar contra la CPU (Game.aplicarModo) y se quitan al cambiar de modo o volver al título. Nunca se guardan:
 * ni en trika.opciones ni en trika.bonos. El motor no sabe de niveles: solo lee sus reglas.
 */
Game.reglasPrevias = null;
Game.fijarRegla = function(k, v) { if (k === "ELEMENTAL") Game.rules.ELEMENTAL = v; else Game[k] = v; };   // Game.ELEMENTAL es de solo lectura
Game.reglasDeNivel = function(id) { return Game.NIVELES_IA[id] && Game.NIVELES_IA[id].reglas || null; };
Game.quitarReglasDeNivel = function() {
	var p = Game.reglasPrevias, k;
	Game.reglasPrevias = null;
	for (k in p || {}) Game.fijarRegla(k, p[k]);
};
Game.ponerReglasDeNivel = function(id) {
	var r = Game.reglasDeNivel(id), k;
	Game.quitarReglasDeNivel();
	if (!r) return;
	Game.reglasPrevias = {};
	for (k in r) { Game.reglasPrevias[k] = Game[k]; Game.fijarRegla(k, r[k]); }
};

/** ¿Este nivel lleva ayudas (Pista y vista previa de la jugada)? Hasta Aprendiz; de Guardián en adelante, ninguna. */
Game.nivelConAyudas = function(id) {
	var ids = Game.idsNivelesIA(), i = ids.indexOf(id);
	return i >= 0 && i <= ids.indexOf("APRENDIZ");
};

/** Nombre visible de una IA: perfil (Balanceada...) o nivel (Guardián...). */
Game.nombreIA = function(id) {
	if (Game.NIVELES_IA[id]) return Game.NIVELES_IA[id].nombre;
	return (Game.AI_STYLE_NAMES && Game.AI_STYLE_NAMES[id]) || id;
};

/** ¿Es un id de IA conocido (perfil o nivel)? */
Game.esIAValida = function(id) {
	return !!(Game.NIVELES_IA[id] || (Game.AI_STYLE_NAMES && Game.AI_STYLE_NAMES[id]));
};

/** Nivel guardado para jugar contra la CPU (localStorage trika.nivelIA; por defecto, Game.NIVEL_INICIAL). */
Game.NIVEL_KEY = "trika.nivelIA";
Game.nivelGuardado = function() {
	var v = null;
	try { v = window.localStorage.getItem(Game.NIVEL_KEY); } catch (e) { /* sin almacenamiento */ }
	return (v && Game.NIVELES_IA[v]) ? v : Game.NIVEL_INICIAL;
};
Game.guardarNivel = function(id) {
	if (!Game.NIVELES_IA[id]) return;
	try { window.localStorage.setItem(Game.NIVEL_KEY, id); } catch (e) { /* sin almacenamiento */ }
};
