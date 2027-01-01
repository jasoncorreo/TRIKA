// NOMBRES QUE YA SE HAN OÍDO (Game.Nombres; pedido de Yei, 1-ene-2027): el mapa no adelanta a nadie y en las conversaciones nadie tiene nombre hasta que se
// presenta o alguien lo dice. Uso: node test/prueba_nombres.js
'use strict';
const path = require('path'), raiz = path.join(__dirname, '..'), almacen = {}, T = require(path.join(raiz, 'tools/escenas.js'));
const t = require('./entorno')(raiz), G = t.global('Game');
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, x) => { almacen[k] = String(x); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');
const A = G.Aventura, N = G.Nombres, U = G.MapaUI;
let ok = 0, fallas = 0;
const cierto = (x, m) => { if (!x) throw Error(m || 'no se cumple'); }, eq = (a, b, m) => cierto(JSON.stringify(a) === JSON.stringify(b), (m || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a));
const prueba = (n, f) => { try { f(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + n + '\n   Error: ' + e.message); } };
/** Cuenta una sección entera contestando siempre `op`. @return {{S, di: [pasos]}} */
const cuenta = (esc, sec, v, op, o) => {
	const S = G.Novela.crear(esc, sec, v, Object.assign({}, o)), di = [];
	for (let i = 0; i < 2000; i++) { const p = G.Novela.avanzar(S); if (p.tipo === 'fin') return {S, di, fin: p}; if (p.tipo === 'elige') G.Novela.elegir(S, Math.min(op, p.l.length - 1)); else if (p.tipo === 'di') di.push(p); }
	throw Error(esc + ' no acaba');
};
const SECRETOS = Object.keys(G.NPCS).filter(q => G.NPCS[q].nombre === N.ANONIMO || /^paso_/.test(q));
const apellido = q => G.NPCS[q].nombre.split(',')[0];

prueba('todo el que tiene nombre tiene también cómo se le ve sin él, y esa etiqueta no lo delata', () => {
	for (const q in G.NPCS) if (SECRETOS.indexOf(q) < 0) { const a = G.NPCS[q].anonimo; cierto(a && a !== G.NPCS[q].nombre, q); apellido(q).split(' ').filter(x => x.length > 3).forEach(x => cierto(a.indexOf(x) < 0, q + ': ' + a)); }
	for (const q in G.VOCES_ANONIMAS) cierto(G.VOCES[q] && G.VOCES_ANONIMAS[q].indexOf(G.VOCES[q]) < 0, q);
});

prueba('ninguna frase de la narración llama a nadie por un nombre que quizá no se ha oído (y la comprobación detecta uno puesto a propósito)', () => {
	const r = T.construir(null); eq(r.err, []); eq(T.nombresAdelantados(r.C, r.esc), []);
	r.esc.t1_c2_faroles.s.antes.unshift({o: 'di', q: '', t: 'Tam espera al final del sendero.'}); eq(T.nombresAdelantados(r.C, r.esc).length, 1);
});

prueba('en cada escena del mapa, quien habla sale sin nombre hasta que se dice; al acabar, el rival con quien se juega ya se ha presentado', () => {
	const sin = [];
	A.todos().concat(Object.keys(G.ESCENAS).filter(e => /^(visita_|embaucador|practica_|trabajo_|pasaje_)/.test(e))).forEach(id => {
		const n = A.nodo(id), esc = n ? n.escena : id; if (!esc || !G.ESCENAS[esc] || !G.ESCENAS[esc].s.antes) return;
		for (const op of [0, 1]) for (const mano of ['abierta', 'cerrada']) {
			const v = A.vacio(); v.superados = ['umbra/molen']; v.mano = mano; const antes = v.nombres.length, r = cuenta(esc, 'antes', v, op, {nodo: n ? id : 'umbra/molen'}), oidos = new Set(['ulu']);
			eq(antes, 0); r.di.forEach(p => { if (!p.q || p.q === 'tu') return; if (p.a) cierto(!oidos.has(p.q) && p.a === N.anonimo(p.q), esc + ': ' + p.q); else oidos.add(p.q); });
			if (r.fin.duelo && G.NPCS[r.fin.duelo] && SECRETOS.indexOf(r.fin.duelo) < 0 && !N.sabe(r.fin.duelo, r.S.v)) sin.push(esc + ':' + r.fin.duelo);
		}
	});
	eq([...new Set(sin)].sort(), ['t1_c9_torre:corvin_dast', 't1_tejados:tesa'], 'se juega contra alguien sin nombre');   // esos dos se presentaron en la Plaza, por donde hay que pasar antes
	let v = cuenta('t1_c6_hora_repetida', 'antes', A.vacio(), 0, {nodo: 'ferrum/plaza'}).S.v; cierto(N.sabe('tesa', v)); v = cuenta('t1_c6_hora_repetida', 'victoria:otto', v, 0, {nodo: 'ferrum/plaza', npc: 'otto'}).S.v; cierto(N.sabe('corvin_dast', v) && N.sabe('otto', v));
});

prueba('la primera frase de cada uno: antes de presentarse, su etiqueta; al decirlo, su nombre; y en la siguiente escena ya se le llama por él', () => {
	const r = cuenta('t1_c3_molino_greta', 'antes', A.vacio(), 0, {nodo: 'umbra/molino_greta'}), suyas = r.di.filter(p => p.q === 'greta'); eq([suyas[0].a, suyas.some(p => !p.a && /Yo soy Greta/.test(p.t))], ['Molinera', true]);
	const i = suyas.findIndex(p => /Yo soy Greta/.test(p.t)); cierto(i > 0 && suyas.slice(i).every(p => !p.a) && suyas.slice(0, i).every(p => p.a === 'Molinera')); cierto(cuenta('t1_c3_molino_greta', 'repetir', r.S.v, 0, {nodo: 'umbra/molino_greta'}).di.every(p => p.q !== 'greta' || !p.a));
	const h = G.NovelaUI.htmlHistorial(suyas.slice(0, i + 1)); cierto(/<b>Molinera<\/b>/.test(h) && /<b>Greta<\/b>/.test(h)); eq(cuenta('prologo', 'antes', A.vacio(), 0).di.filter(p => p.q === 'ulu')[0].a, 'Lechuza de cristal');
});

prueba('el mapa no adelanta a nadie: con todo abierto y nadie conocido, ni un nombre, ni una cara, ni un nivel; lo que hay en juego, sí', () => {
	A.todos().forEach(id => {
		const n = A.nodo(id), v = A.vacio(); A.todos().forEach(x => { if (x !== id) v.superados.push(x); }); v.hitos = G.HITOS ? G.HITOS.map(h => h.id) : []; v.paso = 99; G.Atlas.revisar(v); if (!/abierto/.test(A.estado(id, v))) return;
		const r = A.regionDe(id), h = U.htmlPanel(id, v), todo = h + U.htmlMapa(r, v, id) + U.acciones(id, v).map(a => a.t).join();
		Object.keys(G.NPCS).filter(q => SECRETOS.indexOf(q) < 0 && !/^(ulu|nell|penny_fairweather)$/.test(q) && !(G.Actividades.de(id))).forEach(q => { apellido(q).split(' ').filter(x => x.length > 3 && !/^(Maestra|Lord|General)$/.test(x)).forEach(x => cierto(!new RegExp('(^|[^a-zñáéíóú])' + x + '([^a-zñáéíóú]|$)').test(todo.replace(/data-[a-z]+="[^"]*"|src="[^"]*"|Torre del Reloj/g, '')), id + ' dice «' + x + '»')); cierto(todo.indexOf('caras/' + q + '.webp') < 0, id + ': cara de ' + q); });
		if (n.npc && n.npc !== 'paso_*' && !n.region && !G.Actividades.de(id) && G.NPCS[n.npc].rango) cierto(/Alguien que aún no conoces/.test(h) && /Si pierdes/.test(h) && !/<dt>Nivel/.test(h), id + ': ' + h.slice(0, 300));
	});
});

prueba('un lugar con el nombre de alguien no lo dice hasta que se le conoce', () => {
	const v = A.vacio(); eq(N.lugar('umbra/molino_greta', v), 'Molino parado'); N.conocer('greta', v); eq([N.lugar('umbra/molino_greta', v), N.quien('greta', v)], ['Molino de Greta', 'Greta']);
});

prueba('los doce entrenadores se presentan la primera vez, en dos o tres frases, y después se juega sin escena', () => {
	const l = Object.keys(G.AVENTURA_ENTRENADORES), E = G.ESCENAS.entrenadores.s; eq(Object.keys(E).length, 12);
	l.forEach(id => { const q = G.AVENTURA_ENTRENADORES[id], r = cuenta('entrenadores', 'presenta:' + q, A.vacio(), 0, {nodo: id, npc: q}); eq(r.fin.duelo, q); cierto(N.sabe(q, r.S.v) && r.di.length <= 5 && r.di.filter(p => p.q === q).every(p => !p.a), q); });
	const contar = U.contar, combatir = U.combatir, pasos = [], id = l[0], q = G.AVENTURA_ENTRENADORES[id]; U.contar = o => { pasos.push(o.sec); return true; }; U.combatir = (a, b) => { pasos.push('duelo ' + b); };
	try { U.v = A.vacio(); U.v.superados = ['umbra/molen']; U.retar(id, q); N.conocer(q, U.v); U.retar(id, q); } finally { U.contar = contar; U.combatir = combatir; } eq(pasos, ['presenta:' + q, 'duelo ' + q]);
});

prueba('la Copa: Felix dice el nombre de cada concursante antes de su primer duelo, y los mercaderes dicen el suyo en su primera visita', () => {
	const t0 = G.Torneo.de('ferrum/coliseo'), E = G.ESCENAS[t0.anuncio].s; t0.inscritos.concat(t0.campeona).forEach(q => cierto(JSON.stringify(E['presenta:' + q]).indexOf('"p":["' + q) > 0 || JSON.stringify(E['presenta:' + q]).indexOf('"' + q + '"]') > 0, q));
	G.Mercaderes.ids().forEach(q => { const v = A.vacio(); v.superados = ['umbra/molen']; const r = cuenta(G.AVENTURA_MERCADERES[q].escena, 'antes', v, 0, {nodo: 'umbra/molen'}); [q].concat(G.NPCS[q].con || []).forEach(x => cierto(N.sabe(x, r.S.v), x)); });
});

prueba('en el duelo, el nombre solo si se ha oído', () => {
	for (const k in almacen) delete almacen[k]; const v = A.vacio(); v.superados = ['umbra/molen']; A.guardar(v); cierto(A.jugar('umbra/molen', 'milo')); eq([A.sinNombre, G.hudNombre(-G.duenoLocal()).nombre], ['Niña pelirroja', 'RIVAL']);
	N.conocer('milo', v); A.guardar(v); cierto(A.jugar('umbra/molen', 'milo')); eq([A.sinNombre, G.hudNombre(-G.duenoLocal()).nombre], ['', G.NPCS.milo.corto]); A.salir(); eq(A.sinNombre, '');
});

prueba('guardado: los nombres se conservan, también en otra travesía; a una partida de antes no se le olvida nadie', () => {
	const v = A.vacio(); v.nombres = ['milo', 'pyra']; eq(A.limpiar(JSON.parse(JSON.stringify(v))).nombres, ['milo', 'pyra']); const roto = JSON.parse(JSON.stringify(v)); roto.nombres = ['milo', 'milo', 'nadie', 7, 'toString']; eq(A.limpiar(roto).nombres, ['milo']);
	const viejo = JSON.parse(JSON.stringify(v)); delete viejo.nombres; viejo.npcs = {bram_kessel: {v: 1}, greta: {visto: 1}, tam: {}}; viejo.vistas = {'prologo:antes': 1}; eq(A.limpiar(viejo).nombres.sort(), ['bram_kessel', 'greta', 'pyra', 'ulu']);
	v.vistas['cierre_t1:antes'] = 1; cierto(A.nuevaTravesia(v)); eq(v.nombres, ['milo', 'pyra']); cierto(A.migrar({vencidos: ['agua']}).nombres.length >= 1, 'formato 1');
});

console.log('Nombres: ' + ok + ' OK' + (fallas ? ', ' + fallas + ' FALLAS' : ''));
process.exit(fallas ? 1 : 0);
