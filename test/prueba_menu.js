// Submenú «Reglas de prueba» (Game.RULE_OPTIONS, js/ajustes/settings.js; vista Game.Viewer.ruleOptionsHtml, js/interfaz/viewer.js) y panel
// «Bonos y combos» (Game.BONUS_OPTIONS, Game.alternarBono & co.; guardado permanente en trika.bonos; vista Game.Viewer.bonosHtml).
// Uso: node test/prueba_menu.js   (solo imprime el resumen y los fallos)
'use strict';
const fs = require('fs'), path = require('path');
const cargar = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); } }
const canon = x => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v)) ? Object.keys(v).sort().reduce((o, c) => { o[c] = v[c]; return o; }, {}) : v);   // objetos con las claves ordenadas
function eq(a, b, msg) { if (canon(a) !== canon(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
const t = cargar(), G = t.global('Game'), E = t.global('Engine');
const opt = id => G.RULE_OPTIONS.find(o => o.id === id);

prueba('las opciones: activas por defecto y EXPERIMENTAL (apagadas en Engine.DEFAULT_RULES)', () => {
	const exp = G.RULE_OPTIONS.filter(o => G.ruleOptionExperimental(o)).map(o => o.id);
	eq(exp, ['SUBASTA_MANA', 'ORIENTACION', 'SOLO_TODAS', 'REZAGADO', 'ULTIMO_ALIENTO', 'EXHUMAR_DOBLE', 'PENALIZA_LIDER', 'MAZO_CORTO', 'TOPE_MANO']);
	eq(G.RULE_OPTIONS.filter(o => !G.ruleOptionExperimental(o)).map(o => o.id), ['SUBASTA', 'ESQUINA', 'SOLO']);
	for (const o of G.RULE_OPTIONS) { if (!o.desc() || !o.valor()) throw new Error('sin descripción o valor: ' + o.id); eq(G.ruleOptionOn(o), !G.ruleOptionExperimental(o), o.id + ' en su valor por defecto'); }
});
prueba('encender/apagar cambia las reglas que lee el motor; restaurar vuelve a los valores por defecto', () => {
	G.toggleRuleOption('SUBASTA_MANA'); eq(E.rule(G, 'AUCTION_MODE'), 'mana'); eq(G.RULE_OPTIONS.some(o => o.id === 'VOLATIL' || o.id === 'OFRENDA'), false, 'maná volátil y Ofrenda eliminados del menú'); G.toggleRuleOption('SUBASTA');
	G.toggleRuleOption('REZAGADO'); eq([E.rule(G, 'TRAILING_MANA_LEAD'), E.rule(G, 'TRAILING_MANA')], [4, 1]);
	G.toggleRuleOption('ULTIMO_ALIENTO'); eq([E.rule(G, 'LOW_LIFE_SACRIFICE_LIFE'), E.rule(G, 'LOW_LIFE_SACRIFICE_MULTIPLIER')], [7, 3]);
	eq(E.sacrificeMana({mana: 2}, G, 6, 20), 6, 'con 6 de vida el sacrificio da el triple'); eq(E.sacrificeMana({mana: 2}, G, 7, 20), 2, 'con 7, normal');
	G.toggleRuleOption('EXHUMAR_DOBLE'); G.EXHUMAR_PER_TURN = 1; eq(E.exhumeLimit(G, 9), 2); eq(E.exhumeLimit(G, 10), 1); G.EXHUMAR_PER_TURN = E.DEFAULT_RULES.EXHUMAR_PER_TURN;   // solo cuenta con un límite por turno
	G.toggleRuleOption('PENALIZA_LIDER'); eq([E.rule(G, 'LEADER_NO_TEMPLANZA_LEAD'), E.rule(G, 'LEADER_NO_COMBO_LEAD')], [6, 6]);
	G.toggleRuleOption('MAZO_CORTO'); eq(E.rule(G, 'MIN_DECK_CARDS'), 8); G.toggleRuleOption('TOPE_MANO'); eq(E.rule(G, 'MAX_HAND'), 14);
	eq(G.RULE_OPTIONS.filter(o => G.ruleOptionOn(o) === G.ruleOptionExperimental(o)).length, 8, 'ocho cambiadas');
	G.resetRuleOptions();
	for (const o of G.RULE_OPTIONS) eq(G.ruleOptionOn(o), !G.ruleOptionExperimental(o), 'restaurada ' + o.id);
});
prueba('la vista tiene las dos secciones, un interruptor por regla y el botón de restaurar; el menú la abre', () => {
	const html = G.Viewer.ruleOptionsHtml();
	if (!/<h3>EXPERIMENTAL<\/h3>/.test(html) || !/Activas por defecto/.test(html) || !/rule-reset/.test(html)) throw new Error('faltan secciones o botón');
	eq((html.match(/data-rule="/g) || []).length, G.RULE_OPTIONS.length);
	const idx = html.indexOf('EXPERIMENTAL'); if (html.indexOf('data-rule="SUBASTA_MANA"') < idx || html.indexOf('data-rule="SUBASTA"') > idx) throw new Error('orden de secciones');
	if (!/id="rule-options"/.test(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'))) throw new Error('index.html sin el elemento del menú');
});

prueba('las opciones se guardan en el navegador y se recuperan al volver (solo lo cambiado); restaurar borra lo guardado', () => {
	const almacen = {}; G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
	t.global('window.localStorage = Game.__ls');
	G.toggleRuleOption('SOLO'); eq(E.rule(G, 'SOLO_PROTECTION'), false);
	const guardado = JSON.parse(almacen[G.OPTIONS_KEY]); eq(guardado.reglas, {SOLO_PROTECTION: false}, 'solo lo cambiado');
	G.SOLO_PROTECTION = true; G.loadOptions(); eq(E.rule(G, 'SOLO_PROTECTION'), false, 'se recupera al volver a abrir');
	G.resetRuleOptions(); eq(JSON.parse(almacen[G.OPTIONS_KEY]).reglas, {}); eq(E.rule(G, 'SOLO_PROTECTION'), true);
	t.global('delete window.localStorage');
});

prueba('Créditos: js/datos/creditos.js coincide con CREDITOS.md; el visor lo muestra con tabla y escapa HTML; el menú tiene el ítem', () => {
	const raiz = path.join(__dirname, '..');
	const esperado = require('../tools/creditos.js').generar(fs.readFileSync(path.join(raiz, 'CREDITOS.md'), 'utf8'));
	if (fs.readFileSync(path.join(raiz, 'js/datos/creditos.js'), 'utf8') !== esperado) throw new Error('js/datos/creditos.js desactualizado (npm run creditos)');
	const html = G.Viewer.creditsHtml();
	if (!/<table class="bonus-table">/.test(html) || html.indexOf('triple-triad-html5') < 0) throw new Error('falta tabla o texto');
	if (!/<a href="https:\/\/github\.com\/itdelatrisu\/triple-triad-html5" target="_blank" rel="noopener">/.test(html)) throw new Error('falta el enlace');
	const x = G.Viewer.markdownHtml('# <b>t</b>\n\n| a | b |\n|---|---|\n| <i>x</i> | **n** `c` |');
	if (/<b>t|<i>/.test(x) || x.indexOf('&lt;i&gt;x') < 0 || x.indexOf('<td><b>n</b> <code>c</code></td>') < 0) throw new Error('no escapa o no convierte: ' + x);
	const md = G.CREDITOS_MD; G.CREDITOS_MD = undefined;
	if (G.Viewer.creditsHtml().indexOf('Créditos no disponibles') < 0) throw new Error('sin aviso');
	G.CREDITOS_MD = md;
	const indexHtml = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
	if (!/data-creditos/.test(indexHtml)) throw new Error('index.html sin data-creditos');
	if (/id="credits-btn"/.test(indexHtml)) throw new Error('index.html aun tiene credits-btn');
	if (indexHtml.indexOf('Una carta puede cambiarlo todo.') < 0) throw new Error('index.html sin el lema nuevo');
	if (indexHtml.indexOf('Prueba del sistema de juego') >= 0) throw new Error('index.html con el lema antiguo');
});

// ---- Menú principal y modos (fase C, parte 1)
prueba('index.html: pantalla de título con Jugar / Aprender / Pruebas / Créditos, submenú de Jugar, 8 lecciones y «Menú principal»', () => {
	const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
	if (!/id="titulo"/.test(html)) throw new Error('sin #titulo');
	const principal = html.split('id="titulo-principal"')[1].split('id="titulo-jugar"')[0];
	for (const a of ['data-ir="jugar"', 'data-ir="invocador"', 'data-mazos', 'data-ir="pruebas"', 'data-mis-estadisticas', 'data-creditos']) if (principal.indexOf(a) < 0) throw new Error('falta ' + a);
	const delante = principal.split('id="titulo-pruebas"')[0], [ini, opciones] = delante.split('id="titulo-opciones"'), [raiz, invocador] = ini.split('id="titulo-invocador"'), orden = s => s.match(/<button[^>]*>.*?<\/button>/g).map(b => b.match(/<span>(.*?)<\/span>/)[1]), pruebas = principal.split('id="titulo-pruebas"')[1], css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
	eq(orden(raiz), ['Jugar', 'Invocador', 'Opciones', 'Salir', 'Instalar TRIKA'], 'menú principal');
	eq(orden(invocador), ['Mazos', 'Álbum', 'Mis estadísticas', 'Volver'], 'menú Invocador');
	eq(orden(opciones.split('id="titulo-sonido"')[0]), ['Sonido', 'Efectos y ayudas', 'Conectar teléfono', 'Pruebas', 'Modo básico', 'Créditos', 'Borrar progreso', 'Volver'], 'menú Opciones: Borrar progreso, al final');
	for (const a of ['data-modo="pruebas"', 'data-estadisticas', 'data-bonos']) if (pruebas.indexOf(a) < 0 || delante.indexOf(a) >= 0) throw new Error(a + ' va solo en el menú de Pruebas');
	if (!/id="historial-btn"/.test(html) || !/sin-pruebas #menu-pruebas/.test(css)) throw new Error('Estadísticas solo se abre desde el menú del modo Pruebas');
	for (const f of ['js/motor/mazos_logica.js', 'js/interfaz/mazos.js']) if (html.indexOf(f) < 0) throw new Error('index.html sin ' + f);
	if (html.indexOf('id="mazos"') < 0 || html.indexOf('id="mazos-aviso"') < 0) throw new Error('sin #mazos / #mazos-aviso');
	const jugar = html.split('id="titulo-jugar"')[1].split('id="titulo-aprender"')[0];
	const [enJugar, resto] = jugar.split('id="titulo-versus"');
	eq(orden(enJugar), ['Aprender', 'Historia', 'Versus', 'Volver'], 'menú Jugar'); eq(orden(resto.split('id="titulo-cpu"')[0]), ['Contra la CPU', 'En red', 'Dos jugadores en la misma pantalla', 'Volver'], 'menú Versus');
	const T = G.Titulo, ir = [['cpu', 'versus'], ['red', 'versus'], ['versus', 'jugar'], ['aprender', 'jugar'], ['jugar', 'principal'], ['invocador', 'principal'], ['pruebas', 'opciones'], ['sonido', 'opciones'], ['ayudas', 'opciones'], ['opciones', 'principal'], ['principal', 'principal']];
	for (const [de, a] of ir) { T.panel = de; T.tecla(27); eq(T.panel, a, 'Esc desde ' + de); }
	if (jugar.indexOf('data-ir="cpu"') < 0) throw new Error('falta el panel de Contra la CPU');   // abre el panel de niveles (titulo-cpu)
	if (jugar.indexOf('data-modo="local"') < 0) throw new Error('falta modo local');
	if (!/data-ir="red"/.test(jugar) || jugar.indexOf('Próximamente') >= 0 || html.indexOf('id="titulo-red"') < 0 || html.indexOf('js/red/red.js') < 0) throw new Error('«En red» debe abrir su panel (data-ir=red, titulo-red) y cargar js/red/red.js');
	const aprender = html.split('id="titulo-aprender"')[1];
	if (aprender.split('</div>')[0].indexOf('id="aprender-progreso"') < 0 || html.indexOf('id="aprender-lista"') < 0) throw new Error('el panel Aprender se genera desde Game.LECCIONES (#aprender-progreso, #aprender-lista)');   // la lista de lecciones la escribe js/juego/tutorial.js
	if (!/id="abandonar-btn"/.test(html) || !/id="abandonar"/.test(html)) throw new Error('sin «Abandonar…» (y su recuadro) en el menú de partida');
	for (const f of ['js/interfaz/titulo.js', 'js/datos/tutorial.js', 'js/interfaz/trika.js', 'js/interfaz/consejos.js', 'js/juego/tutorial_logica.js', 'js/juego/tutorial.js']) if (html.indexOf(f) < 0) throw new Error('index.html sin ' + f);
	if (!/sin-pruebas #menu-pruebas/.test(fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8'))) throw new Error('styles.css sin las reglas que ocultan las pruebas');
	if (!(G.LECCIONES.length >= 1)) throw new Error('sin lecciones'); eq(G.Tutorial.iniciar(G.LECCIONES.length + 1), false);
});

prueba('modos: cpu y local usan las reglas por defecto aunque haya opciones guardadas; pruebas las aplica; las herramientas de pruebas solo en pruebas', () => {
	const almacen = {trika_dummy: 1}; G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
	t.global('window.localStorage = Game.__ls');
	almacen['trika.opciones'] = JSON.stringify({v: 2, reglas: {SOLO_PROTECTION: false, BONUS_FURIA: true}, rules: {OPEN: true}, opponentAI: false, aiOpponent: 'OFFENSIVE'});
	const guardadoAntes = almacen['trika.opciones'];
	const body = () => t.global('document.body.className');
	eq(G.aplicarModo('cpu'), true);
	eq(G.modo, 'cpu'); eq(almacen['trika.modo'], 'cpu');
	eq([E.rule(G, 'SOLO_PROTECTION'), E.rule(G, 'BONUS_FURIA'), G.rules.OPEN], [true, true, false], 'cpu: reglas por defecto salvo los bonos (migrados a trika.bonos), que valen en todos los modos');
	eq(JSON.parse(almacen['trika.bonos']), {v: 1, reglas: {BONUS_FURIA: true}}, 'migración de los bonos de trika.opciones');
	eq(G.settings.OPPONENT_AI, true, 'cpu: IA activada'); eq(G.settings.GRAVEYARD_ACTIONS, false); eq(G.esPruebas(), false);
	if (!/sin-pruebas/.test(body())) throw new Error('cpu debe ocultar las herramientas (body.sin-pruebas)');
	G.toggleOpponentAI(); eq(G.settings.OPPONENT_AI, true, 'en cpu la tecla I no cambia el rival');
	G.cycleAIStyle(); eq(almacen['trika.opciones'], guardadoAntes, 'cpu no pisa las opciones de pruebas'); if (!almacen['trika.nivelIA']) throw new Error('el nivel de IA se recuerda aparte');
	eq(G.aplicarModo('local'), true);
	eq([G.settings.OPPONENT_AI, G.settings.GRAVEYARD_ACTIONS, E.rule(G, 'SOLO_PROTECTION')], [false, false, true], 'local: sin IA, mismas reglas y sin herramientas');
	if (!/sin-pruebas/.test(body())) throw new Error('local debe ocultar las herramientas');
	eq(G.aplicarModo('pruebas'), true);
	eq([E.rule(G, 'SOLO_PROTECTION'), E.rule(G, 'BONUS_FURIA'), G.rules.OPEN, G.settings.OPPONENT_AI, G.settings.AI_OPPONENT, G.settings.GRAVEYARD_ACTIONS], [false, true, true, false, 'OFFENSIVE', true], 'pruebas aplica lo guardado');
	if (/sin-pruebas/.test(body())) throw new Error('pruebas muestra las herramientas');
	eq(G.esPruebas(), true);
	eq(G.aplicarModo('red'), true, 'En red existe'); eq([G.settings.OPPONENT_AI, G.vistaInvertida, G.modo], [false, false, 'red'], 'en red no hay IA ni vista invertida'); eq(G.aplicarModo('xyz'), false); G.aplicarModo('pruebas');
	// guardado ANTIGUO (sin versión): BONUS_ULTRA (línea de borde a borde) se ignora y las reglas eliminadas no dan error; con v:2 el nuevo ULTRA sí se aplica
	delete almacen['trika.bonos']; almacen['trika.opciones'] = JSON.stringify({reglas: {BONUS_ULTRA: false, BONUS_MATAGIGANTES: true, ULTRA_VALUE: 3, SOLO_PROTECTION: false}});
	G.aplicarModo('pruebas'); eq([E.rule(G, 'BONUS_ULTRA'), E.rule(G, 'SOLO_PROTECTION'), 'BONUS_MATAGIGANTES' in E.DEFAULT_RULES], [true, false, false], 'sin versión: el ULTRA guardado no cuenta (queda el de por defecto)');
	delete almacen['trika.bonos']; almacen['trika.opciones'] = JSON.stringify({v: 2, reglas: {BONUS_ULTRA: true}});
	G.aplicarModo('pruebas'); eq(E.rule(G, 'BONUS_ULTRA'), true, 'v:2: el nuevo ULTRA se conserva');
	almacen['trika.opciones'] = ''; G.toggleRuleOption('SOLO'); G.saveOptions(); eq(JSON.parse(almacen['trika.opciones']).v, 2, 'el guardado lleva su versión');
	t.global('delete window.localStorage'); G.aplicarModo('pruebas');
});

prueba('elegir modo crea la partida (cpu con IA, local sin IA); sin modo no hay partida ni se dibuja; carta extra y F1 solo en pruebas', () => {
	const t2 = cargar();
	t2.global('Game.modo = undefined; Game.enMenu = false; var g2 = new Game(); g2.setup();');
	eq(t2.global('Game.enMenu'), true, 'sin modo: título');
	eq(t2.global('g2.getState()'), undefined, 'sin modo no hay partida');
	t2.global('g2.update(); g2.draw();');
	t2.global("Game.elegirModo('cpu')");
	eq(t2.global('[Game.enMenu, Game.modo, Game.settings.OPPONENT_AI]'), [false, 'cpu', true]);
	if (!t2.global('g2.getState()')) throw new Error('elegir cpu crea la partida');
	t2.global("Game.elegirModo('local')");
	eq(t2.global('Game.settings.OPPONENT_AI'), false);
	t2.global("window.confirm = function() { return true; }; Game.irAlMenuPrincipal();");
	eq(t2.global('Game.enMenu'), true, 'Menú principal vuelve al título');
	t2.global("Game.elegirModo('cpu'); Game.START_AUCTION = false; g2.nuevaPartida();");
	// carta extra (C) y asistencia (F1) no hacen nada fuera de pruebas; en pruebas sí
	const mano = () => t2.global('g2.getState().player.hand.length');
	for (let i = 0; i < 6000 && !t2.global('g2.isPlayerTurn()'); i++) t2.global('g2.update()');
	if (!t2.global('g2.isPlayerTurn()')) throw new Error('la prueba no llegó al turno del jugador');
	const antes = mano();
	t2.handlers.c();
	eq(mano(), antes, 'carta extra desactivada en cpu');
	t2.global("Game.aplicarModo('pruebas')"); t2.handlers.c();
	eq(mano(), antes + 1, 'carta extra activa en pruebas');
});

// ---- Panel «Bonos y combos» (fase 2, pieza A)
const BONOS_EXISTENTES = ['PLUS', 'SUPER', 'ELEMENTAL', 'DOMINIO', 'HUMILLACION', 'NEXO', 'COMBO', 'FURIA', 'EXHUMAR', 'TEMPLANZA'];
const BONOS_NUEVOS = ['TRIADA', 'VINCULO', 'ASEDIO', 'RACHA', 'UMBRAL', 'RETORNO'];
const BONOS_MULT = ['RESILIENCIA', 'VENTAJA', 'ULTRA'];   // ¡VENTAJA! sustituye a ¡PRIMER GOLPE! (17-dic-2026)
const VICTORIAS = ['VICTORIA_NEXOS', 'VICTORIA_TRIADA'];
/** Almacén falso de localStorage para un entorno (G) y su contexto (ent). */
function conAlmacen(ent, inicial) {
	const almacen = Object.assign({}, inicial || {}), g = ent.global('Game');
	g.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
	ent.global('window.localStorage = Game.__ls');
	return almacen;
}
/** Estado de todos los bonos como lista de [clave, valor] de las reglas en uso (para comparar con el guardado). */
const reglasBonos = (G2, E2) => { const o = {}; for (const k of G2.bonoClaves()) o[k] = E2.rule(G2, k); return o; };

prueba('bonos: lista completa por grupos (sin Ofrenda), variantes, valores por defecto, explicación en vivo; los bonos ya no están en las reglas de prueba', () => {
	const ids = g => G.BONUS_OPTIONS.filter(o => o.grupo === g).map(o => o.id);
	eq(ids('existentes'), BONOS_EXISTENTES); eq(ids('nuevos'), BONOS_NUEVOS); eq(ids('multiplicadores'), BONOS_MULT); eq(ids('victorias'), VICTORIAS);
	eq(G.BONUS_OPTIONS.length, 21); eq(G.BONUS_OPTIONS.some(o => o.id === 'OFRENDA'), false);
	for (const o of G.BONUS_OPTIONS) {
		if (!o.texto || !o.desc() || !o.valor()) throw new Error('sin texto, explicación o valor: ' + o.id);
		eq(G.ruleOptionOn(o, E.DEFAULT_RULES), ['FURIA', 'TEMPLANZA'].indexOf(o.id) < 0, 'por defecto ' + o.id);
		if (G.RULE_OPTIONS.some(r => r.id === o.id)) throw new Error('el bono sigue en RULE_OPTIONS: ' + o.id);
	}
	eq(G.BONUS_OPTIONS.filter(o => o.variante).map(o => o.variante.clave), ['ASEDIO_BORDES', 'RESILIENCIA_MODO']);
	eq(G.bonoPorId('RACHA').variante, undefined, 'RACHA solo por línea'); eq(G.bonoPorId('RESILIENCIA').variante.opciones.map(x => x.valor), ['absoluto', 'relativo']);
	eq(G.bonoPorId('ASEDIO').variante.opciones.map(x => x.valor), [true, false]); eq(E.DEFAULT_RULES.ASEDIO_BORDES, true);
	G.RESILIENCIA_MODO = 'relativo'; G.RESILIENCIA_DIFERENCIA = 7; if (!/7/.test(G.bonoPorId('RESILIENCIA').desc())) throw new Error('RESILIENCIA relativo usa el valor en vivo');
	G.RESILIENCIA_MODO = E.DEFAULT_RULES.RESILIENCIA_MODO; G.RESILIENCIA_DIFERENCIA = E.DEFAULT_RULES.RESILIENCIA_DIFERENCIA;
	G.modo = 'pruebas';
	const html = G.Viewer.bonosHtml();
	eq((html.match(/data-bono="/g) || []).length, 21); eq((html.match(/data-variante="/g) || []).length, 2 + 2);
	for (const a of ['Bonos existentes', 'Bonos nuevos', 'Multiplicadores', 'Victorias alternativas', '¡CONQUISTA DE NEXOS!', '¡TRÍADA PERFECTA!', 'bonos-reset', 'Restablecer valores por defecto', 'queda guardado']) if (html.indexOf(a) < 0) throw new Error('falta en el panel: ' + a);
	if (/disabled/.test(html)) throw new Error('en pruebas el panel es editable');
	G.modo = undefined;
});

prueba('victorias alternativas: interruptor de cada una junto a los bonos, guardado entre partidas y al reabrir, solo lectura fuera de Pruebas, restablecer y explicación en la ayuda', () => {
	const t1 = cargar(), G1 = t1.global('Game'), E1 = t1.global('Engine'), almacen = conAlmacen(t1);
	G1.aplicarModo('pruebas');
	eq([E1.rule(G1, 'VICTORIA_NEXOS'), E1.rule(G1, 'VICTORIA_TRIADA')], [true, true], 'activas por defecto');
	if (/Nexos[\s\S]*desactivada/.test(G1.Viewer.bonusHelp().split('Victorias alternativas')[1].split('Regla de apertura')[0])) throw new Error('la ayuda marca desactivada una regla activa');
	for (const a of ['¡CONQUISTA DE NEXOS!', '¡TRÍADA PERFECTA!', '4 esquinas', 'Protege la cuarta esquina', 'tres marcadores']) if (G1.Viewer.bonusHelp().indexOf(a) < 0) throw new Error('falta en la ayuda de reglas: ' + a);
	eq(G1.alternarBono('VICTORIA_NEXOS'), true); eq(E1.rule(G1, 'VICTORIA_NEXOS'), false); eq(E1.rule(G1, 'VICTORIA_TRIADA'), true, 'independientes');
	eq(JSON.parse(almacen['trika.bonos']).reglas, {VICTORIA_NEXOS: false});
	eq(G1.alternarBono('VICTORIA_TRIADA'), true); eq(JSON.parse(almacen['trika.bonos']).reglas, {VICTORIA_NEXOS: false, VICTORIA_TRIADA: false});
	const ayuda = G1.Viewer.bonusHelp().split('Victorias alternativas')[1].split('Regla de apertura')[0];
	eq((ayuda.match(/desactivada/g) || []).length, 2, 'la ayuda marca las dos apagadas');
	for (const modo of ['cpu', 'local', 'pruebas', 'red']) {   // «reabrir el navegador»: entorno nuevo con el mismo almacenamiento
		const t2 = cargar(), G2 = t2.global('Game'), E2 = t2.global('Engine'); conAlmacen(t2, almacen);
		eq(G2.aplicarModo(modo), true); eq([E2.rule(G2, 'VICTORIA_NEXOS'), E2.rule(G2, 'VICTORIA_TRIADA')], [false, false], 'tras recargar en ' + modo);
	}
	const t3 = cargar(), G3 = t3.global('Game'); conAlmacen(t3, almacen); G3.aplicarModo('cpu');
	eq(G3.bonosSoloLectura(), 'testeador'); eq(G3.alternarBono('VICTORIA_NEXOS'), false, 'fuera de Pruebas son de solo lectura'); if (!/data-bono="VICTORIA_NEXOS"[^>]*disabled/.test(G3.Viewer.bonosHtml())) throw new Error('interruptor no deshabilitado');
	eq(G1.validarBonos({VICTORIA_NEXOS: 'si', VICTORIA_TRIADA: false}), {VICTORIA_TRIADA: false}, 'valores no booleanos se ignoran');
	eq(G1.restablecerBonos(), true); eq([E1.rule(G1, 'VICTORIA_NEXOS'), E1.rule(G1, 'VICTORIA_TRIADA')], [true, true]); eq(JSON.parse(almacen['trika.bonos']), {v: 1, reglas: {}});
	const html = G1.Viewer.bonosHtml(); eq((html.match(/data-bono="VICTORIA_/g) || []).length, 2);
});

prueba('bonos: se guardan al cambiar (solo lo que difiere) y se recuperan tras recargar en cpu, local, pruebas y red; en cada modo igual', () => {
	const t1 = cargar(), G1 = t1.global('Game'), E1 = t1.global('Engine'), almacen = conAlmacen(t1);
	G1.aplicarModo('pruebas');
	eq(G1.alternarBono('TRIADA'), true); eq(G1.alternarBono('FURIA'), true); eq(G1.alternarBono('PLUS'), true); eq(G1.fijarVariante('RESILIENCIA', 'relativo'), true); eq(G1.fijarVariante('ASEDIO', false), true); eq(G1.alternarBono('VENTAJA'), true);
	const esperado = {BONUS_PLUS: false, BONUS_FURIA: true, BONUS_VENTAJA: false, BONUS_TRIADA: false, ASEDIO_BORDES: false, RESILIENCIA_MODO: 'relativo'};
	eq(JSON.parse(almacen['trika.bonos']), {v: 1, reglas: esperado}, 'solo lo que difiere');
	eq(G1.alternarBono('FURIA'), true); delete esperado.BONUS_FURIA; eq(JSON.parse(almacen['trika.bonos']).reglas, esperado, 'volver al valor por defecto lo quita del guardado');
	for (const modo of ['cpu', 'local', 'pruebas', 'red']) {
		const t2 = cargar(), G2 = t2.global('Game'), E2 = t2.global('Engine');   // «recarga»: entorno nuevo con el mismo almacenamiento
		conAlmacen(t2, almacen);
		eq(G2.aplicarModo(modo), true);
		eq([E2.rule(G2, 'BONUS_TRIADA'), E2.rule(G2, 'BONUS_FURIA'), E2.rule(G2, 'BONUS_PLUS'), E2.rule(G2, 'RESILIENCIA_MODO'), E2.rule(G2, 'ASEDIO_BORDES'), E2.rule(G2, 'BONUS_NEXO'), E2.rule(G2, 'BONUS_VENTAJA')],
			[false, false, false, 'relativo', false, true, false], 'tras recargar en ' + modo);
		G2.aplicarModo('cpu'); G2.aplicarModo(modo);   // cambiar de modo y volver tampoco los restablece
		eq(E2.rule(G2, 'BONUS_TRIADA'), false, 'cambio de modo ' + modo);
	}
	// restart / F5, Menú principal y nueva partida desde el título tampoco los restablecen (partida completa con la capa gráfica)
	const t3 = cargar(), almacen3 = conAlmacen(t3, almacen);
	t3.global('Game.modo = undefined; Game.enMenu = false; var g3 = new Game(); g3.setup(); Game.START_AUCTION = false;');
	t3.global("Game.elegirModo('cpu')");
	eq(t3.global('Game.BONUS_TRIADA'), false, 'al elegir modo'); eq(t3.global('Game.alternarBono("VINCULO")'), false, 'fuera de Pruebas no se cambian');
	if (!/disabled/.test(t3.global('Game.Viewer.bonosHtml()')) || !/Solo se cambian desde Pruebas/.test(t3.global('Game.Viewer.bonosHtml()'))) throw new Error('panel de solo lectura para los testeadores');
	t3.global('Game.enMenu = true; Game.Clave.abierta = true'); eq(t3.global('Game.alternarBono("VINCULO")'), true, 'menú Pruebas abierto'); t3.global('Game.enMenu = false; Game.Clave.abierta = false');
	t3.global('Game.START_AUCTION = false;'); t3.handlers.f5();
	eq(t3.global('[Game.BONUS_TRIADA, Game.BONUS_VINCULO, Game.BONUS_PLUS]'), [false, false, false], 'F5');
	t3.global("window.confirm = function() { return true; }; Game.irAlMenuPrincipal();"); eq(t3.global('Game.enMenu'), true);
	eq(t3.global('[Game.BONUS_TRIADA, Game.BONUS_VINCULO]'), [false, false], 'volver al título');
	t3.global("Game.elegirModo('local')"); eq(t3.global('[Game.BONUS_TRIADA, Game.BONUS_VINCULO, Game.RESILIENCIA_MODO]'), [false, false, 'relativo'], 'otra partida');
	eq(JSON.parse(almacen3['trika.bonos']).reglas.BONUS_VINCULO, false);
});

prueba('bonos: el tutorial usa siempre las reglas por defecto y no deja cambiar ni guardar; al salir vuelven los del jugador', () => {
	const t1 = cargar(), G1 = t1.global('Game'), E1 = t1.global('Engine'), almacen = conAlmacen(t1, {'trika.bonos': JSON.stringify({v: 1, reglas: {BONUS_TRIADA: false, BONUS_PLUS: false}})});
	G1.aplicarModo('cpu'); eq(E1.rule(G1, 'BONUS_TRIADA'), false);
	G1.aplicarModo('tutorial'); eq([E1.rule(G1, 'BONUS_TRIADA'), E1.rule(G1, 'BONUS_PLUS')], [true, true], 'defecto en el tutorial');
	const guardado = almacen['trika.bonos'];
	eq(G1.bonosSoloLectura(), 'tutorial'); eq(G1.alternarBono('SUPER'), false); eq(G1.fijarVariante('RESILIENCIA', 'relativo'), false); eq(G1.restablecerBonos(), false); eq(G1.guardarBonos(), false);
	eq(almacen['trika.bonos'], guardado, 'el tutorial no toca lo guardado'); if (!/disabled/.test(G1.Viewer.bonosHtml()) || !/Aprender/.test(G1.Viewer.bonosHtml())) throw new Error('panel de solo lectura en el tutorial');
	G1.aplicarModo('cpu'); eq([E1.rule(G1, 'BONUS_TRIADA'), E1.rule(G1, 'BONUS_PLUS')], [false, false]);
});

prueba('bonos: variantes (valores permitidos), restablecer y alternar', () => {
	const t1 = cargar(), G1 = t1.global('Game'), E1 = t1.global('Engine'), almacen = conAlmacen(t1);
	G1.aplicarModo('pruebas');
	eq(G1.fijarVariante('RESILIENCIA', 'nada'), false); eq(G1.fijarVariante('PLUS', 'x'), false, 'sin variante'); eq(G1.fijarVariante('NOEXISTE', 'x'), false); eq(G1.alternarBono('NOEXISTE'), false);
	eq(G1.fijarVariante('RESILIENCIA', 'relativo'), true); eq(E1.rule(G1, 'RESILIENCIA_MODO'), 'relativo'); eq(G1.fijarVariante('ASEDIO', false), true);
	G1.alternarBono('RESILIENCIA'); G1.alternarBono('ULTRA'); eq([E1.rule(G1, 'BONUS_RESILIENCIA'), E1.rule(G1, 'BONUS_ULTRA')], [false, false]);
	G1.alternarBono('PLUS'); G1.alternarBono('PLUS'); eq(E1.rule(G1, 'BONUS_PLUS'), true, 'alternar dos veces = como antes');
	if (/data-bono="RACHA"[^>]*disabled/.test(G1.Viewer.bonosHtml())) throw new Error('editable en pruebas');
	eq(G1.restablecerBonos(), true);
	eq(reglasBonos(G1, E1), (() => { const o = {}; for (const k of G1.bonoClaves()) o[k] = E1.DEFAULT_RULES[k]; return o; })(), 'todo en su valor por defecto');
	eq(JSON.parse(almacen['trika.bonos']), {v: 1, reglas: {}}, 'restablecer deja el guardado vacío');
});

prueba('bonos: datos dañados, claves o valores desconocidos y versiones ajenas se ignoran sin error', () => {
	const casos = [
		['no es JSON', '{{{', {}], ['null', 'null', {}], ['número', '7', {}], ['versión 2', JSON.stringify({v: 2, reglas: {BONUS_TRIADA: true}}), {}], ['sin versión', JSON.stringify({reglas: {BONUS_TRIADA: true}}), {}],
		['reglas array', JSON.stringify({v: 1, reglas: [1, 2]}), {}], ['reglas texto', JSON.stringify({v: 1, reglas: 'x'}), {}], ['vacío', '', {}],
		['mezcla', JSON.stringify({v: 1, reglas: {BONUS_TRIADA: 'si', BONUS_VINCULO: 1, BONUS_ESPEJO: true, BONUS_VENGANZA: true, FIRST_PLAYER_LINE_BONUS_DAMAGE: 7, XXX: true, BONUS_MATAGIGANTES: true, BONUS_OFRENDA: true, RACHA_CONDICION: 'nada', BONUS_PLUS: false, RESILIENCIA_MODO: 'relativo', START_LIFE: 99, ASEDIO_BORDES: false}}),
			{BONUS_PLUS: false, RESILIENCIA_MODO: 'relativo', ASEDIO_BORDES: false}]
	];
	for (const [nombre, raw, esperado] of casos) {
		const t1 = cargar(), G1 = t1.global('Game'), E1 = t1.global('Engine');
		conAlmacen(t1, {'trika.bonos': raw, 'trika.nivelIA': 'INICIADO'});
		G1.aplicarModo('cpu');
		const aplicado = {};
		for (const k of G1.bonoClaves()) if (JSON.stringify(E1.rule(G1, k)) !== JSON.stringify(E1.DEFAULT_RULES[k])) aplicado[k] = E1.rule(G1, k);
		eq(aplicado, esperado, nombre); eq(E1.rule(G1, 'START_LIFE'), E1.DEFAULT_RULES.START_LIFE, 'solo reglas de bonos');
	}
	const t2 = cargar(), G2 = t2.global('Game'); t2.global('delete window.localStorage'); G2.aplicarModo('pruebas'); eq(G2.alternarBono('TRIADA'), true, 'sin almacenamiento: solo esta sesión');
});

prueba('bonos: migración desde trika.opciones (una vez, respetando v:2 para ULTRA); los bonos ya no se guardan en trika.opciones', () => {
	const t1 = cargar(), G1 = t1.global('Game'), E1 = t1.global('Engine');
	const almacen = conAlmacen(t1, {'trika.opciones': JSON.stringify({v: 2, reglas: {BONUS_FURIA: true, BONUS_ULTRA: true, BONUS_MATAGIGANTES: true, SOLO_PROTECTION: false}, rules: {}})});
	G1.aplicarModo('local');
	eq([E1.rule(G1, 'BONUS_FURIA'), E1.rule(G1, 'BONUS_ULTRA'), E1.rule(G1, 'SOLO_PROTECTION')], [true, true, true], 'los bonos migran a todos los modos; SOLO_PROTECTION sigue siendo del modo pruebas');
	eq(JSON.parse(almacen['trika.bonos']), {v: 1, reglas: {BONUS_FURIA: true, BONUS_ULTRA: true}});
	G1.aplicarModo('pruebas'); G1.alternarBono('FURIA'); almacen['trika.opciones'] = JSON.stringify({v: 2, reglas: {BONUS_FURIA: true}});
	G1.aplicarModo('pruebas'); eq(E1.rule(G1, 'BONUS_FURIA'), false, 'trika.bonos manda sobre lo viejo de trika.opciones (que ya no se lee)');
	G1.toggleRuleOption('SOLO'); eq(Object.keys(JSON.parse(almacen['trika.opciones']).reglas), ['SOLO_PROTECTION'], 'trika.opciones ya no guarda bonos');
	const t2 = cargar(), G2 = t2.global('Game'), E2 = t2.global('Engine');   // guardado antiguo sin versión: ULTRA (línea de borde a borde) no vale
	const al2 = conAlmacen(t2, {'trika.opciones': JSON.stringify({reglas: {BONUS_ULTRA: false, BONUS_TRIADA: false}})});
	G2.aplicarModo('cpu'); eq([E2.rule(G2, 'BONUS_ULTRA'), E2.rule(G2, 'BONUS_TRIADA')], [true, false]); eq(JSON.parse(al2['trika.bonos']).reglas, {BONUS_TRIADA: false});
	const t3 = cargar(), G3 = t3.global('Game'), al3 = conAlmacen(t3, {'trika.opciones': JSON.stringify({v: 2, reglas: {SOLO_PROTECTION: false}})});
	G3.aplicarModo('cpu'); eq('trika.bonos' in al3, false, 'sin bonos que migrar no se escribe nada');
});

prueba('bonos en red: solo lectura para el invitado y para el anfitrión durante la partida; lo que recibe el invitado nunca se guarda y al salir recupera los suyos', () => {
	const t1 = cargar(), G1 = t1.global('Game'), E1 = t1.global('Engine');
	const almacen = conAlmacen(t1, {'trika.bonos': JSON.stringify({v: 1, reglas: {BONUS_VINCULO: false}})});
	const propio = almacen['trika.bonos'];
	G1.aplicarModo('red'); eq(E1.rule(G1, 'BONUS_VINCULO'), false); eq(G1.bonosSoloLectura(), 'testeador', 'fuera de Pruebas, solo lectura');
	// invitado: llegan las reglas del anfitrión (Game.Red.aplicarConfig + marca de ajenas, como hace recibirConfig)
	G1.Red.sesion = {anfitrion: false, estado: 'jugando', cerrar() {}};
	G1.Red.aplicarConfig({reglas: {BONUS_TRIADA: false, BONUS_VINCULO: true, RESILIENCIA_MODO: 'relativo'}}); G1.bonosAjenos = true;
	eq([E1.rule(G1, 'BONUS_TRIADA'), E1.rule(G1, 'BONUS_VINCULO')], [false, true], 'el invitado juega con las del anfitrión');
	eq(G1.bonosSoloLectura(), 'invitado');
	eq([G1.alternarBono('PLUS'), G1.fijarVariante('RESILIENCIA', 'absoluto'), G1.restablecerBonos(), G1.guardarBonos()], [false, false, false, false]);
	const html = G1.Viewer.bonosHtml();
	if (html.indexOf('Los elige el anfitrión') < 0 || /data-bono="[A-Z]+"(?![^>]*disabled)/.test(html)) throw new Error('aviso o interruptores activos');
	eq(almacen['trika.bonos'], propio, 'lo recibido nunca se guarda');
	G1.saveOptions(); eq(almacen['trika.bonos'], propio);
	G1.Red.sesion.estado = 'terminada'; eq(G1.bonosSoloLectura(), 'invitado', 'el invitado sigue en solo lectura mientras la sala existe');
	G1.Red.sesion = null;   // sale de la sala: el panel (o cualquier cambio) recupera los bonos propios
	eq(G1.bonosSoloLectura(), 'testeador'); eq([E1.rule(G1, 'BONUS_TRIADA'), E1.rule(G1, 'BONUS_VINCULO'), E1.rule(G1, 'RESILIENCIA_MODO'), G1.bonosAjenos], [true, false, 'absoluto', false]);
	// invitado que sale con aplicarModo
	G1.Red.sesion = {anfitrion: false, estado: 'jugando', cerrar() {}}; G1.Red.aplicarConfig({reglas: {BONUS_TRIADA: false}}); G1.bonosAjenos = true;
	G1.aplicarModo('cpu'); eq([E1.rule(G1, 'BONUS_TRIADA'), E1.rule(G1, 'BONUS_VINCULO'), G1.bonosAjenos], [true, false, false], 'al salir recupera los suyos');
	// anfitrión: solo lectura mientras dura la sala/partida; después, desde el menú Pruebas
	G1.aplicarModo('red'); G1.Red.sesion = {anfitrion: true, estado: 'jugando', cerrar() {}};
	eq(G1.bonosSoloLectura(), 'anfitrion'); eq(G1.alternarBono('PLUS'), false); eq(E1.rule(G1, 'BONUS_PLUS'), true);
	if (G1.Viewer.bonosHtml().indexOf('mientras dura la partida en red') < 0) throw new Error('aviso del anfitrión');
	for (const e of ['esperando', 'pausada']) { G1.Red.sesion.estado = e; eq(G1.bonosSoloLectura(), 'anfitrion', e); }
	G1.Red.sesion.estado = 'terminada'; eq(G1.bonosSoloLectura(), 'testeador'); G1.enMenu = true; G1.Clave.abierta = true; eq(G1.bonosSoloLectura(), ''); eq(G1.alternarBono('PLUS'), true); eq(JSON.parse(almacen['trika.bonos']).reglas.BONUS_PLUS, false);
	G1.Red.sesion = null;
});

prueba('contraseña de Pruebas: el botón del título, ?modo=pruebas y Ctrl+Mayús+H la piden; al salir del menú se vuelve a cerrar', () => {
	const t1 = cargar(), G1 = t1.global('Game'); conAlmacen(t1);
	const els = {}, base = t1.sb.document.getElementById;
	t1.sb.document.getElementById = id => els[id] || (els[id] = Object.assign(base(id) || {}, {hidden: true, focus() {}, select() {}, value: '', textContent: ''}));
	const boton = datos => ({getAttribute: a => a in datos ? datos[a] : null});
	let entro = 0; G1.Titulo.irA('principal');
	G1.Titulo.accion(boton({'data-ir': 'pruebas'}));
	eq([G1.Clave.visible(), G1.Clave.abierta, G1.Titulo.panel], [true, false, 'principal'], 'pide la clave');
	eq(G1.Clave.probar('0000'), false); eq([els['clave-error'].textContent, G1.Clave.visible()], ['Contraseña incorrecta', true]);
	eq(G1.Clave.probar('1983'), true); eq([G1.Clave.visible(), G1.Clave.abierta, G1.Titulo.panel], [false, true, 'pruebas']);
	G1.Titulo.accion(boton({'data-volver': ''})); eq([G1.Clave.abierta, G1.Titulo.panel], [false, 'opciones'], 'al volver se cierra');
	G1.Titulo.tecla(27); eq(G1.Titulo.panel, 'principal', 'Esc: de Opciones al menú principal');
	G1.Clave.pedir(() => entro++); G1.Clave.cancelar(); eq([G1.Clave.visible(), entro], [false, 0]);
	const inicio = fs.readFileSync(path.join(__dirname, '..', 'js/juego/inicio.js'), 'utf8');
	if (!/mm\[1\] !== "pruebas" && Game\.aplicarModo/.test(inicio)) throw new Error('?modo=pruebas no puede saltarse la contraseña');
});

prueba('Pruebas → Historia: página de revisión y reinicio de la historia', () => {
	const t1 = cargar(), G1 = t1.global('Game'), almacen = conAlmacen(t1), W = t1.sb.window || t1.sb, sesion = {};
	const boton = datos => ({getAttribute: a => a in datos ? datos[a] : null});
	W.sessionStorage = {setItem: (k, v) => { sesion[k] = v; }}; W.location = {href: ''};
	G1.Clave.abierta = true; G1.Titulo.irA('pruebas'); G1.Titulo.accion(boton({'data-ir': 'revision'}));
	eq([G1.Titulo.panel, G1.Clave.abierta], ['revision', true], 'el submenú no vuelve a pedir la contraseña');
	G1.Titulo.accion(boton({'data-revision': 'historia'}));
	eq([sesion['trika.revisor'], W.location.href], ['1', 'revision/index.html#historia']);
	const v = G1.Aventura.vacio(); v.nudos = 9; G1.Aventura.guardar(v);
	W.confirm = () => false; G1.Titulo.accion(boton({'data-reiniciar-historia': ''})); eq(G1.Aventura.leer().nudos, 9, 'sin confirmar no borra');
	W.confirm = () => true; G1.Titulo.accion(boton({'data-reiniciar-historia': ''})); eq(G1.Aventura.leer().nudos, 0);
	G1.Titulo.atras(); eq(G1.Titulo.panel, 'pruebas');
	const raiz = path.join(__dirname, '..'), html = fs.readFileSync(path.join(raiz, 'revision/index.html'), 'utf8');
	if (!/trika\.revisor/.test(html) || /h[ií]per ?rar|legendari|tools\/arte/i.test(html)) throw new Error('página de revisión sin puerta o con datos reservados: npm run revision');
	const faltan = Array.from(new Set(html.match(/\.\.\/(img|sounds)\/[^"\\)']+/g))).filter(r => !fs.existsSync(path.join(raiz, 'revision', decodeURIComponent(r))));
	eq(faltan, [], 'archivos de la página de revisión (npm run revision)');
});

prueba('niveles de IA: panel «Contra la CPU», nivel guardado, ciclo del menú y nombres', () => {
	const t1 = cargar(), G1 = t1.global('Game'), almacen = conAlmacen(t1);
	eq(Object.keys(G1.NIVELES_IA), ['NOVATO', 'INICIADO', 'APRENDIZ', 'GUARDIAN', 'HECHICERO', 'LEYENDA']);
	eq(G1.nivelGuardado(), 'NOVATO', 'por defecto, el más fácil');
	almacen['trika.nivelIA'] = 'APRENDIZ'; eq(G1.nivelGuardado(), 'APRENDIZ', 'quien ya había elegido Aprendiz sigue en él'); delete almacen['trika.nivelIA'];
	const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
	if (!/id="titulo-cpu"/.test(html) || !/data-ir="cpu"/.test(html)) throw new Error('falta el panel titulo-cpu');
	for (const n of Object.keys(G1.NIVELES_IA)) if (!html.includes('data-nivel="' + n + '"')) throw new Error('falta el botón ' + n);
	const boton = datos => ({getAttribute: a => a in datos ? datos[a] : null});
	G1.Titulo.accion(boton({'data-nivel': 'GUARDIAN'}));
	eq(almacen['trika.nivelIA'], 'GUARDIAN'); eq([G1.modo, G1.settings.AI_OPPONENT], ['cpu', 'GUARDIAN'], 'elegir nivel guarda y empieza');
	eq(G1.nombreIA('GUARDIAN'), 'Guardián'); eq(G1.nombreIA('BALANCED'), 'Balanceada');
	G1.cycleAIStyle(); eq(G1.settings.AI_OPPONENT, 'NOVATO', 'en cpu el ciclo salta los niveles cerrados');
	almacen['trika.desbloquearTodo'] = '1'; G1.settings.AI_OPPONENT = 'GUARDIAN';
	G1.cycleAIStyle(); eq(G1.settings.AI_OPPONENT, 'HECHICERO', 'con todo desbloqueado el ciclo recorre todos los niveles'); eq(almacen['trika.nivelIA'], 'HECHICERO');
	G1.aplicarModo('pruebas'); G1.settings.AI_OPPONENT = 'RANDOM'; G1.cycleAIStyle(); eq(G1.settings.AI_OPPONENT, 'NOVATO', 'en pruebas, tras los 5 perfiles vienen los niveles');
	G1.saveOptions(); G1.settings.AI_OPPONENT = 'BALANCED'; G1.loadOptions(); eq(G1.settings.AI_OPPONENT, 'NOVATO', 'pruebas guarda y carga niveles');
	G1.aplicarModo('cpu'); eq(G1.settings.AI_OPPONENT, 'HECHICERO', 'cpu usa el nivel guardado, no trika.estiloIA');
	delete almacen['trika.desbloquearTodo'];
	G1.aplicarModo('cpu'); eq(G1.settings.AI_OPPONENT, 'NOVATO', 'un nivel guardado pero cerrado no se juega');
});

prueba('Novato juega sin elementos; esas reglas no pasan a otro nivel, modo, título ni a lo guardado', () => {
	const t1 = cargar(), G1 = t1.global('Game'), E1 = t1.global('Engine'), almacen = conAlmacen(t1);
	const ver = () => [G1.ELEMENTAL, G1.BONUS_ELEMENTAL, G1.BONUS_VINCULO], hay = s => E1.createGame({rules: G1, seed: s, catalog: G1.CARTAS}).elements;
	const con = [true, true, true], sin = [false, false, false], empieza = n => { G1.guardarNivel(n); G1.aplicarModo('cpu'); };
	empieza('NOVATO'); eq(ver(), sin); for (let s = 1; s < 6; s++) eq((hay(s) || []).filter(Boolean).length, 0, 'casillas con elemento');
	if (!/Sin elementos/.test(G1.AyudaReglas.html()) || /VÍNCULO|PRISMA/.test(G1.AyudaReglas.html().split('Desactivados en esta partida')[0])) throw new Error('la ayuda explica elementos que no hay');
	empieza('NOVATO'); empieza('INICIADO'); eq(ver(), con, 'otro nivel'); eq(hay(3).some(Boolean), true);
	for (const m of ['local', 'red', 'pruebas', 'tutorial']) { empieza('NOVATO'); G1.saveOptions(); G1.aplicarModo(m); eq(ver(), con, m); }
	empieza('NOVATO'); G1.Titulo.mostrar(); eq(ver(), con, 'título'); G1.Clave.abierta = true; G1.guardarBonos(); eq(JSON.parse(almacen['trika.bonos']).reglas, {}, 'no se guardan');
	almacen['trika.bonos'] = JSON.stringify({v: 1, reglas: {BONUS_VINCULO: false}}); empieza('NOVATO'); empieza('APRENDIZ'); eq(ver(), [true, true, false], 'lo que la persona apagó sigue apagado');
	const F = f => G1.Estadisticas.filtrar([{modo: 'cpu', rival: 'NOVATO', reglas: {ELEMENTAL: false}}, {modo: 'cpu', rival: 'INICIADO', reglas: {}}], Object.assign({modo: 'personas'}, f)).map(p => p.rival);
	eq([F({}), F({rival: 'NOVATO'}), F({reglas: 'cambiadas'})], [['INICIADO'], ['NOVATO'], ['NOVATO']], 'estadísticas de equilibrio aparte');
});

prueba('ayuda de reglas: bonos activos con su valor, apagados fuera de la tabla, sin nombres internos', () => {
	const t2 = cargar(), G2 = t2.global('Game'), E2 = t2.global('Engine');
	let html = G2.AyudaReglas.html();
	const activos = G2.BONUS_OPTIONS.filter(o => o.grupo !== 'victorias' && G2.ruleOptionOn(o));
	if (activos.length < 15) throw new Error('pocos bonos activos: ' + activos.length);
	const plano = h => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
	for (const o of activos) {
		if (!html.includes(o.texto)) throw new Error('falta ' + o.texto);
		if (o.grupo !== 'multiplicadores' && !plano(html).includes(o.valor())) throw new Error('falta el valor de ' + o.texto);
	}
	if (html.includes('¡FURIA!') || html.includes('¡BONUS!')) { if (!/Desactivados/.test(html)) throw new Error('un bono apagado fuera del apartado plegado'); }
	const antes = html.indexOf('<details'), tabla = html.slice(0, antes < 0 ? html.length : antes);
	if (tabla.includes('¡FURIA!') || tabla.includes('¡BONUS!')) throw new Error('un bono apagado sale en la tabla');
	G2.alternarBono('HUMILLACION'); html = G2.AyudaReglas.html();
	const d = html.indexOf('<details'); if (d < 0 || html.slice(0, d).includes('¡HUMILLACIÓN!')) throw new Error('HUMILLACIÓN apagado sigue en la tabla');
	if (!html.slice(d).includes('¡HUMILLACIÓN!')) throw new Error('HUMILLACIÓN apagado no sale en Desactivados');
	if (/BONUS_|TEMPLANZA|VICTORIA_|_VALUE|undefined|NaN/.test(html)) throw new Error('nombre interno o valor roto en la ayuda');
	for (const id of ['objetivo', 'turno', 'cartas', 'capturar', 'lineas', 'bonos']) if (!html.includes('id="ar-' + id + '"')) throw new Error('falta el apartado ' + id);
});

// ---- Menú de partida y menú de Pruebas separados; Abandonar; Música / Efectos
prueba('menú de partida: Reglas y bonos, Opciones, Rendirse y Abandonar fuera de Pruebas; las herramientas, en un bloque #menu-pruebas que se oculta fuera de Pruebas', () => {
	const raiz = path.join(__dirname, '..'), html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8'), css = fs.readFileSync(path.join(raiz, 'styles.css'), 'utf8');
	const panel = html.split('id="menu-panel"')[1].split('id="fin-partida"')[0], antes = panel.split('id="menu-pruebas"')[0], pruebas = panel.split('id="menu-pruebas"')[1];
	const orden = ['id="reglas-btn"', 'id="opciones-btn"', 'id="rendirse"', 'id="abandonar-btn"'].map(a => antes.indexOf(a));
	if (orden.some(i => i < 0) || orden.some((i, k) => k && i < orden[k - 1])) throw new Error('orden del menú normal: ' + orden);
	for (const id of ['help_popup', 'sonido_popup']) if (antes.indexOf('id="' + id + '"') < 0 || antes.indexOf('id="' + id + '"') < antes.indexOf('id="opciones-sec"')) throw new Error(id + ' va dentro de Opciones');
	for (const id of ['auto', 'ai-style', 'bonos-btn', 'restart', 'historial-btn', 'moves', 'rule-options', 'rules_popup']) {
		if (pruebas.indexOf('id="' + id + '"') < 0 || antes.indexOf('id="' + id + '"') >= 0) throw new Error(id + ' es solo del bloque de Pruebas');
	}
	for (const id of ['bonus-help', 'menu-principal', 'id="sound"']) if (panel.indexOf(id.startsWith('id=') ? id : 'id="' + id + '"') >= 0) throw new Error('retirado del menú: ' + id);
	if (!/body\.sin-pruebas #menu-pruebas \{ display: none/.test(css)) throw new Error('el bloque de Pruebas se oculta fuera de Pruebas');
	const set = fs.readFileSync(path.join(raiz, 'js/ajustes/settings.js'), 'utf8').split('Game.aplicarModo = ')[1].split('Game.updateHelpDisplay')[0];
	eq((set.match(/F1: asistencia IA/g) || []).length, 1, 'el texto de teclas menciona F1 solo en Pruebas'); eq((set.match(/F5: reiniciar/g) || []).length, 1);
});

prueba('Opciones: la vista previa se muestra bloqueada («No disponible en este nivel») si Game.vistaPreviaPermitida() es falso y no cambia lo guardado', () => {
	const t1 = cargar(), G1 = t1.global('Game'), almacen = conAlmacen(t1), els = {}, base = t1.sb.document.getElementById;
	t1.sb.document.getElementById = id => els[id] || (els[id] = Object.assign(base(id) || {}, {hidden: true, innerHTML: ''}));
	G1.aplicarModo('cpu'); G1.helpSet('HELP_PREVIEW', true);
	if (/No disponible/.test(els.help_popup.innerHTML)) throw new Error('sin la Pista, permitida');
	G1.vistaPreviaPermitida = () => false; G1.updateHelpDisplay();
	if (!/Vista previa de la jugada<\/span><b class="off">No disponible en este nivel/.test(els.help_popup.innerHTML)) throw new Error('falta la nota: ' + els.help_popup.innerHTML.slice(0, 200));
	G1.toggleHelp('HELP_PREVIEW'); eq(G1.helpGet('HELP_PREVIEW'), true, 'no se cambia'); eq('trika.ayudas' in almacen, false, 'ni se guarda');
	G1.vistaPreviaPermitida = () => true; G1.toggleHelp('HELP_PREVIEW'); eq(G1.helpGet('HELP_PREVIEW'), false);
});

prueba('Opciones del menú principal: las mismas que en la partida; cambian lo mismo, se guardan y el silencio se recuerda', () => {
	const t1 = cargar(), G1 = t1.global('Game'), almacen = conAlmacen(t1), base = t1.sb.document.getElementById.bind(t1.sb.document), els = {};
	for (const id of ['help_popup', 'sonido_popup', 'ajustes-sonido', 'ajustes-ayudas']) els[id] = {innerHTML: '', scrollTop: 0};
	t1.sb.document.getElementById = id => els[id] || (/^sound-/.test(id) ? null : base(id));
	const T = G1.Titulo, textos = h => (h.match(/<span>[^<]*/g) || []).map(x => x.slice(6)), pulsar = i => T.accion({disabled: false, getAttribute: a => a === 'data-ajuste' ? String(i) : null});
	G1.enMenu = true; G1.vistaPreviaPermitida = () => false;
	T.irA('ayudas'); G1.updateHelpDisplay(); eq(textos(els['ajustes-ayudas'].innerHTML), textos(els.help_popup.innerHTML), 'ayudas'); eq(els['ajustes-ayudas'].innerHTML.indexOf('No disponible'), -1, 'en el menú se puede elegir');
	const i = G1.filasAyudas().findIndex(f => f.texto === 'Reducir efectos'), antes = G1.settings.REDUCED_FX; pulsar(i); eq([G1.settings.REDUCED_FX, JSON.parse(almacen['trika.ayudas']).REDUCED_FX], [!antes, !antes]);
	T.irA('sonido'); G1.Sound.actualizarMenu(); eq(textos(els['ajustes-sonido'].innerHTML), textos(els.sonido_popup.innerHTML), 'sonido'); eq(textos(els.sonido_popup.innerHTML)[0], 'Silencio');
	const mudo = !!G1.isMuted; pulsar(0); eq([G1.isMuted, almacen['trika.silencio'], G1.Sound.silencioGuardado()], [!mudo, mudo ? '0' : '1', !mudo]); if (!/class="si"/.test(els['ajustes-sonido'].innerHTML)) throw new Error('la fila no cambió');
	pulsar(1); eq(G1.Sound.musicaActiva(), false);
	if (!/isMuted = Game\.Sound\.silencioGuardado\(\)/.test(fs.readFileSync(path.join(__dirname, '..', 'js/juego/inicio.js'), 'utf8'))) throw new Error('el silencio no se recupera al abrir');
});

prueba('Sonido: Música, Ambiente, Voces y Efectos por separado, guardados en trika.sonido y aplicados al cargar', () => {
	const t1 = cargar(), G1 = t1.global('Game'), almacen = conAlmacen(t1), S = G1.Sound;
	t1.global("Game.__sonadas = 0; Game.__pausas = 0; Howl = function() { this.volume = function() {}; this.play = function() { Game.__sonadas++; }; };" +
		"Audio = function() { this.paused = false; this.pause = function() { this.paused = true; Game.__pausas++; }; this.play = function() { this.paused = false; return null; }; this.addEventListener = function() {}; };");
	const estado = () => [S.musicaActiva(), S.efectosActivos()], efecto = S.effect(['x.wav']);
	S.cargarPreferencias(); eq(estado(), [true, true], 'por defecto, todo encendido'); eq('trika.sonido' in almacen, false);
	t1.global('Game.isMuted = false'); G1.Sound.unlocked = true;
	efecto.play(); eq(G1.__sonadas, 1, 'Efectos Sí: suena');
	S.alternar('efectos'); eq(estado(), [true, false]); eq(JSON.parse(almacen['trika.sonido']), {musica: true, ambiente: true, efectos: false, voces: true});
	efecto.howl; const n = G1.__sonadas; efecto.play(); eq(G1.__sonadas, n, 'Efectos No: no suena');
	t1.global('Game.Sound.nodoMusica().pause = function() { Game.__pausas++; }'); S.alternar('musica'); eq(estado(), [false, false]); eq(JSON.parse(almacen['trika.sonido']), {musica: false, ambiente: true, efectos: false, voces: true}); eq(G1.__pausas, 1, 'Música No pausa la pista');
	S.alternar('nada'); eq(estado(), [false, false], 'clave desconocida: nada');
	S.alternar('ambiente'); S.alternar('voces'); eq([S.ambienteActivo(), S.vocesActivas()], [false, false]); eq(JSON.parse(almacen['trika.sonido']), {musica: false, ambiente: false, efectos: false, voces: false});
	const t2 = cargar(), G2 = t2.global('Game'); conAlmacen(t2, almacen); G2.Sound.cargarPreferencias(); eq([G2.Sound.musicaActiva(), G2.Sound.efectosActivos()], [false, false], 'se respeta al volver a cargar'); eq([G2.Sound.ambienteActivo(), G2.Sound.vocesActivas()], [false, false]);
	almacen['trika.sonido'] = '{{{'; const t3 = cargar(), G3 = t3.global('Game'), al3 = conAlmacen(t3, almacen); G3.Sound.cargarPreferencias(); eq([G3.Sound.musicaActiva(), G3.Sound.efectosActivos()], [true, true], 'datos dañados: se ignoran');
	al3['trika.sonido'] = JSON.stringify({musica: 'no', efectos: false}); G3.Sound.cargarPreferencias(); eq([G3.Sound.musicaActiva(), G3.Sound.efectosActivos()], [true, false], 'solo valores booleanos');
});

prueba('Sonido: «Ambiente» y «Voces» solo salen en Opciones si hay archivos', () => {
	const t1 = cargar(), G1 = t1.global('Game'), caja = {innerHTML: ''}, base = t1.sb.document.getElementById;
	t1.sb.document.getElementById = id => id === 'sonido_popup' ? caja : base(id);
	const filas = L => { G1.SONIDO_LUGARES = L; G1.Sound.actualizarMenu(); return [...caja.innerHTML.matchAll(/alternar\('(\w+)'\)/g)].map(m => m[1]); };
	eq(filas({ambiente: {}, voces: {}}), ['musica', 'efectos']);
	eq(filas({ambiente: {mar: 'x'}, voces: {'ulu-risa': ['y']}}), ['musica', 'ambiente', 'voces', 'efectos']);
});

prueba('Rendirse y Abandonar: preguntan antes, los dos cuentan como derrota (Progreso e Historial); Rendirse deja la Revancha y Abandonar va al título; F5 no reinicia fuera de Pruebas', () => {
	const t2 = cargar(), almacen = conAlmacen(t2), els = {}, base = t2.sb.document.getElementById;
	t2.sb.document.getElementById = id => els[id] || (els[id] = base(id));
	t2.global('Game.modo = undefined; Game.enMenu = false; var g2 = new Game(); g2.setup(); Game.START_AUCTION = false;');
	const nueva = modo => { t2.global("Game.elegirModo('" + modo + "'); Game.START_AUCTION = false; g2.nuevaPartida();"); };
	const listo = () => { for (let i = 0; i < 6000 && !t2.global('g2.isPlayerTurn()'); i++) t2.global('g2.update()'); if (!t2.global('g2.isPlayerTurn()')) throw new Error('no llegó al turno del jugador'); };
	const fin = () => { for (let i = 0; i < 300 && !t2.global('Game.FinPartida.visible()'); i++) t2.global('g2.update()'); eq(t2.global('Game.FinPartida.visible()'), true, 'recuadro final'); };
	nueva('cpu'); listo();
	for (const id of ['abandonar', 'fin-partida', 'rendirse', 'abandonar-texto']) t2.sb.document.getElementById(id);
	const caja = els.abandonar, fp = () => els['fin-partida'].innerHTML; caja.hidden = true; els['fin-partida'].hidden = true;
	const estado = () => t2.global('g2.getState()'), nivel = t2.global('Game.settings.AI_OPPONENT');
	const derrotas = () => (JSON.parse(almacen['trika.progreso'] || '{"derrotas":{}}').derrotas[nivel] || 0), historial = () => JSON.parse(almacen['trika.historial'] || '{"partidas":[]}').partidas;
	t2.global("window.confirm = function() { throw new Error('no debe usar window.confirm'); };");
	const s0 = estado(); t2.handlers.f5(); if (estado() !== s0) throw new Error('F5 reinició fuera de Pruebas');
	// los textos del menú según haya partida en curso
	t2.global('Game.Abandonar.menu()'); eq([els.rendirse.hidden, els['abandonar-texto'].textContent], [false, 'Abandonar e ir al menú principal']);
	// Rendirse: pregunta; Cancelar no hace nada; Sí = derrota y recuadro final con Revancha
	t2.global("Game.Abandonar.abrir('rendirse')"); eq(caja.hidden, false); if (!/¿Seguro que quieres rendirte\?/.test(caja.innerHTML)) throw new Error('no pregunta al rendirse');
	t2.global("Game.Abandonar.accion('cancelar')"); eq([caja.hidden, t2.global('g2.partidaEnCurso()'), derrotas()], [true, true, 0], 'Cancelar no hace nada');
	t2.global("Game.Abandonar.abrir('rendirse'); Game.Abandonar.accion('si')");
	eq([derrotas(), historial().length, historial()[0].motivo, historial()[0].gana, t2.global('Game.enMenu')], [1, 1, 'rendicion', 'rojo', false], 'derrota apuntada y sigue en la partida');
	fin(); if (!/data-fin="revancha"/.test(fp())) throw new Error('sin Revancha tras rendirse');
	// terminada: sin Rendirse, y volver al menú ni pregunta ni apunta otra derrota
	t2.global('Game.Abandonar.menu()'); eq([els.rendirse.hidden, els['abandonar-texto'].textContent], [true, 'Ir al menú principal']);
	t2.global("Game.Abandonar.abrir('rendirse')"); eq(caja.hidden, true);
	t2.global("Game.FinPartida.accion('revancha')"); eq(t2.global('g2.partidaEnCurso()'), true, 'Revancha: partida nueva'); if (estado() === s0) throw new Error('Revancha no creó una partida nueva'); listo();
	// Abandonar: pregunta, cuenta como derrota y va al título
	t2.global("Game.Abandonar.abrir('menu')"); if (!/menú principal\?/.test(caja.innerHTML) || !/cuenta como rendirse/.test(caja.innerHTML)) throw new Error('no pregunta al abandonar');
	t2.global("Game.Abandonar.accion('si')"); eq([t2.global('Game.enMenu'), derrotas(), historial().length], [true, 2, 2], 'título y derrota');
	nueva('cpu'); listo(); t2.global('g2.rendirse()'); eq(derrotas(), 3);
	t2.global("Game.Abandonar.abrir('menu')"); eq([caja.hidden, derrotas(), t2.global('Game.enMenu')], [true, 3, true], 'terminada: al título sin preguntar ni otra derrota');
	// dos jugadores: al rendirse también sale la Revancha
	nueva('local'); for (let i = 0; i < 1500; i++) t2.global('g2.update()'); t2.global("Game.Abandonar.abrir('rendirse'); Game.Abandonar.accion('si')"); fin(); if (!/data-fin="revancha"/.test(fp())) throw new Error('dos jugadores sin Revancha');
	const s2 = estado(); t2.global("Game.FinPartida.accion('revancha')"); eq(t2.global('g2.partidaEnCurso()'), true); if (estado() === s2) throw new Error('dos jugadores: sin partida nueva');
	// Aprender: salir no es una derrota
	if (/derrota|pierdes/i.test(t2.global("Game.Abandonar.html('menu', false)"))) throw new Error('en Aprender no se pierde nada');
	// F5 sí reinicia en Pruebas
	t2.global("Game.aplicarModo('pruebas'); Game.enMenu = false; Game.START_AUCTION = false; g2.nuevaPartida();"); listo(); const s1 = estado(); t2.handlers.f5(); if (estado() === s1) throw new Error('F5 no reinició en Pruebas');
});

console.log('menú de reglas: ' + ok + ' pruebas correctas, ' + fallas + ' fallidas');
if (fallas) process.exit(1);
