// Submenú «Reglas de maná y bonos» (Game.RULE_OPTIONS, js/ajustes/settings.js; vista Game.Viewer.ruleOptionsHtml, js/interfaz/viewer.js).
// Uso: node test/prueba_menu.js   (solo imprime el resumen y los fallos)
'use strict';
const fs = require('fs'), path = require('path');
const cargar = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); } }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
const t = cargar(), G = t.global('Game'), E = t.global('Engine');
const opt = id => G.RULE_OPTIONS.find(o => o.id === id);

prueba('las opciones: activas por defecto y EXPERIMENTAL (apagadas en Engine.DEFAULT_RULES)', () => {
	const exp = G.RULE_OPTIONS.filter(o => G.ruleOptionExperimental(o)).map(o => o.id);
	eq(exp, ['ULTRA', 'MATAGIGANTES', 'FURIA', 'TEMPLANZA', 'SUBASTA_MANA', 'SOLO_TODAS', 'REZAGADO', 'ULTIMO_ALIENTO', 'EXHUMAR_DOBLE', 'PENALIZA_LIDER']);
	eq(G.RULE_OPTIONS.filter(o => !G.ruleOptionExperimental(o)).map(o => o.id), ['PLUS', 'SUPER', 'ELEMENTAL', 'DOMINIO', 'HUMILLACION', 'NEXO', 'COMBO', 'EXHUMAR', 'SUBASTA', 'ORIENTACION', 'SOLO']);
	for (const o of G.RULE_OPTIONS) { if (!o.desc() || !o.valor()) throw new Error('sin descripción o valor: ' + o.id); eq(G.ruleOptionOn(o), !G.ruleOptionExperimental(o), o.id + ' en su valor por defecto'); }
});
prueba('encender/apagar cambia las reglas que lee el motor; restaurar vuelve a los valores por defecto', () => {
	G.toggleRuleOption('ULTRA'); eq(E.rule(G, 'BONUS_ULTRA'), true); G.toggleRuleOption('ULTRA'); eq(E.rule(G, 'BONUS_ULTRA'), false);
	G.toggleRuleOption('SUBASTA_MANA'); eq(E.rule(G, 'AUCTION_MODE'), 'mana'); eq(G.RULE_OPTIONS.some(o => o.id === 'VOLATIL' || o.id === 'OFRENDA'), false, 'maná volátil y Ofrenda eliminados del menú'); G.toggleRuleOption('SUBASTA');
	G.toggleRuleOption('REZAGADO'); eq([E.rule(G, 'TRAILING_MANA_LEAD'), E.rule(G, 'TRAILING_MANA')], [4, 1]);
	G.toggleRuleOption('ULTIMO_ALIENTO'); eq([E.rule(G, 'LOW_LIFE_SACRIFICE_LIFE'), E.rule(G, 'LOW_LIFE_SACRIFICE_MULTIPLIER')], [7, 3]);
	eq(E.sacrificeMana({mana: 2}, G, 6, 20), 6, 'con 6 de vida el sacrificio da el triple'); eq(E.sacrificeMana({mana: 2}, G, 7, 20), 2, 'con 7, normal');
	G.toggleRuleOption('EXHUMAR_DOBLE'); G.EXHUMAR_PER_TURN = 1; eq(E.exhumeLimit(G, 9), 2); eq(E.exhumeLimit(G, 10), 1); G.EXHUMAR_PER_TURN = E.DEFAULT_RULES.EXHUMAR_PER_TURN;   // solo cuenta con un límite por turno
	G.toggleRuleOption('PENALIZA_LIDER'); eq([E.rule(G, 'LEADER_NO_TEMPLANZA_LEAD'), E.rule(G, 'LEADER_NO_COMBO_LEAD')], [6, 6]);
	eq(G.RULE_OPTIONS.filter(o => G.ruleOptionOn(o) === G.ruleOptionExperimental(o)).length, 6, 'seis cambiadas');
	G.resetRuleOptions();
	for (const o of G.RULE_OPTIONS) eq(G.ruleOptionOn(o), !G.ruleOptionExperimental(o), 'restaurada ' + o.id);
});
prueba('la vista tiene las dos secciones, un interruptor por regla y el botón de restaurar; el menú la abre', () => {
	const html = G.Viewer.ruleOptionsHtml();
	if (!/<h3>EXPERIMENTAL<\/h3>/.test(html) || !/Activas por defecto/.test(html) || !/rule-reset/.test(html)) throw new Error('faltan secciones o botón');
	eq((html.match(/data-rule="/g) || []).length, G.RULE_OPTIONS.length);
	const idx = html.indexOf('EXPERIMENTAL'); if (html.indexOf('data-rule="ULTRA"') < idx || html.indexOf('data-rule="PLUS"') > idx) throw new Error('orden de secciones');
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
	if (!/id="credits-btn"/.test(fs.readFileSync(path.join(raiz, 'index.html'), 'utf8'))) throw new Error('index.html sin credits-btn');
});

// ---- Menú principal y modos (fase C, parte 1)
prueba('index.html: pantalla de título con Jugar / Aprender / Pruebas / Créditos, submenú de Jugar, 6 lecciones y «Menú principal»', () => {
	const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
	if (!/id="titulo"/.test(html)) throw new Error('sin #titulo');
	const principal = html.split('id="titulo-principal"')[1].split('id="titulo-jugar"')[0];
	for (const a of ['data-ir="jugar"', 'data-ir="aprender"', 'data-mazos', 'data-modo="pruebas"', 'data-creditos']) if (principal.indexOf(a) < 0) throw new Error('falta ' + a);
	eq((principal.match(/<button/g) || []).length, 5, 'entradas del título (Jugar, Aprender, Mazos, Pruebas, Créditos)');
	if (principal.indexOf('data-ir="aprender"') > principal.indexOf('data-mazos') || principal.indexOf('data-mazos') > principal.indexOf('data-modo="pruebas"')) throw new Error('«Mazos» va entre Aprender y Pruebas');
	for (const f of ['js/motor/mazos_logica.js', 'js/interfaz/mazos.js']) if (html.indexOf(f) < 0) throw new Error('index.html sin ' + f);
	if (html.indexOf('id="mazos"') < 0 || html.indexOf('id="mazos-aviso"') < 0) throw new Error('sin #mazos / #mazos-aviso');
	const jugar = html.split('id="titulo-jugar"')[1].split('id="titulo-aprender"')[0];
	for (const m of ['cpu', 'local']) if (jugar.indexOf('data-modo="' + m + '"') < 0) throw new Error('falta modo ' + m);
	if (!/data-ir="red"/.test(jugar) || jugar.indexOf('Próximamente') >= 0 || html.indexOf('id="titulo-red"') < 0 || html.indexOf('js/red/red.js') < 0) throw new Error('«En red» debe abrir su panel (data-ir=red, titulo-red) y cargar js/red/red.js');
	const aprender = html.split('id="titulo-aprender"')[1];
	eq((aprender.match(/data-leccion="\d"><span>/g) || []).length, 6, 'seis lecciones activas'); if (/disabled|En preparaci/.test(aprender.split('</div>')[0])) throw new Error('las lecciones ya no deben estar deshabilitadas');
	if (!/id="menu-principal"/.test(html)) throw new Error('sin «Menú principal» en el menú de opciones');
	for (const f of ['js/interfaz/titulo.js', 'js/datos/tutorial.js', 'js/juego/tutorial.js']) if (html.indexOf(f) < 0) throw new Error('index.html sin ' + f);
	if (!/sin-pruebas #moves/.test(fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8'))) throw new Error('styles.css sin las reglas que ocultan las pruebas');
	eq(G.LECCIONES.length, 6); eq(G.Tutorial.iniciar(9), false);
});

prueba('modos: cpu y local usan las reglas por defecto aunque haya opciones guardadas; pruebas las aplica; las herramientas de pruebas solo en pruebas', () => {
	const almacen = {trika_dummy: 1}; G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
	t.global('window.localStorage = Game.__ls');
	almacen['trika.opciones'] = JSON.stringify({reglas: {SOLO_PROTECTION: false, BONUS_ULTRA: true}, rules: {OPEN: true}, opponentAI: false, aiOpponent: 'OFFENSIVE'});
	const guardadoAntes = almacen['trika.opciones'];
	const body = () => t.global('document.body.className');
	eq(G.aplicarModo('cpu'), true);
	eq(G.modo, 'cpu'); eq(almacen['trika.modo'], 'cpu');
	eq([E.rule(G, 'SOLO_PROTECTION'), E.rule(G, 'BONUS_ULTRA'), G.rules.OPEN], [true, false, false], 'reglas por defecto en cpu');
	eq(G.settings.OPPONENT_AI, true, 'cpu: IA activada'); eq(G.settings.GRAVEYARD_ACTIONS, false); eq(G.esPruebas(), false);
	if (!/sin-pruebas/.test(body())) throw new Error('cpu debe ocultar las herramientas (body.sin-pruebas)');
	G.toggleOpponentAI(); eq(G.settings.OPPONENT_AI, true, 'en cpu la tecla I no cambia el rival');
	G.cycleAIStyle(); eq(almacen['trika.opciones'], guardadoAntes, 'cpu no pisa las opciones de pruebas'); if (!almacen['trika.estiloIA']) throw new Error('el estilo de IA se recuerda aparte');
	eq(G.aplicarModo('local'), true);
	eq([G.settings.OPPONENT_AI, G.settings.GRAVEYARD_ACTIONS, E.rule(G, 'SOLO_PROTECTION')], [false, false, true], 'local: sin IA, mismas reglas y sin herramientas');
	if (!/sin-pruebas/.test(body())) throw new Error('local debe ocultar las herramientas');
	eq(G.aplicarModo('pruebas'), true);
	eq([E.rule(G, 'SOLO_PROTECTION'), E.rule(G, 'BONUS_ULTRA'), G.rules.OPEN, G.settings.OPPONENT_AI, G.settings.AI_OPPONENT, G.settings.GRAVEYARD_ACTIONS], [false, true, true, false, 'OFFENSIVE', true], 'pruebas aplica lo guardado');
	if (/sin-pruebas/.test(body())) throw new Error('pruebas muestra las herramientas');
	eq(G.esPruebas(), true);
	eq(G.aplicarModo('red'), true, 'En red existe'); eq([G.settings.OPPONENT_AI, G.vistaInvertida, G.modo], [false, false, 'red'], 'en red no hay IA ni vista invertida'); eq(G.aplicarModo('xyz'), false); G.aplicarModo('pruebas');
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
	t2.global("Game.irAlMenuPrincipal = Game.irAlMenuPrincipal; window.confirm = function() { return true; }; Game.irAlMenuPrincipal();");
	eq(t2.global('Game.enMenu'), true, 'Menú principal vuelve al título');
	t2.global("Game.elegirModo('cpu'); Game.START_AUCTION = false;"); t2.handlers.f5();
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

console.log('menú de reglas: ' + ok + ' pruebas correctas, ' + fallas + ' fallidas');
if (fallas) process.exit(1);
