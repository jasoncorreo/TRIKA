// Aventura: valida aventura/ (escenas, NPC, hazañas, economía) y genera js/datos/escenas.js y js/datos/npcs.js. Uso: npm run escenas   (también en compilar)
//   node tools/escenas.js --comprobar [archivo.txt ...]   valida sin escribir (solo esos archivos, si se dan)
// Formato de las escenas: docs/AVENTURA_PLAN.md. Cualquier referencia a algo que no existe es un error y no se genera nada.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const EXPR = ['neutral', 'alegre', 'enojo', 'sorpresa', 'tristeza', 'duda'], GESTOS = ['habla', 'celebra', 'duda'], LADOS = {izquierda: 'i', centro: 'c', derecha: 'd'};
const POSTURAS = ['aliado', 'rival', 'neutral', 'desden', 'amenaza', 'enemigo'], FAMAS = ['novel', 'promesa', 'temible'];
const PERFIL = (() => { const G = {}; new Function('Game', fs.readFileSync(path.join(__dirname, '..', 'js/juego/perfil.js'), 'utf8'))(G); return G.Perfil.EJES; })();
const MAX = {ulu: 90, dialogo: 170, narracion: 190, opcion: 60};
// quien habla sin ser NPC: las guías astrales y la Voluntad. El nombre corto de un NPC también vale (Bram, Dast, Hob...).
const VOCES = {matamoscas: 'Matamoscas', sibila: 'Sibila', volantin: 'Volantín', pyra: 'Pyra', tic: 'Tic', corax: 'Corax', zenit: 'Zenit', cefiro: 'Céfiro', voluntad: 'La Voluntad', sombra: '???'};
// y cómo sale cada uno hasta que se oye su nombre (Game.Nombres); los personajes lo llevan en extras.json, `anonimo`
const VOCES_ANONIMAS = {matamoscas: 'Sapo con sombrero', sibila: 'Serpiente', volantin: 'Ardilla voladora', pyra: 'Salamandra', tic: 'Grillo de bronce', corax: 'Cuervo de hierro', zenit: 'Halcón dorado', cefiro: 'Colibrí de colores'};
// LAS CARTAS NO HABLAN (regla de Yei, 26-dic-2026): los espíritus sellados entran en escena como carta (su clave en extras.json, «cartas») y nunca dicen nada.
// Se muestran con su luz, «apagada» o con «candado»; lo que sienten lo cuentan Ulu o la narración.
// Tampoco tienen nombre propio (regla de Yei, misma fecha): en las escenas se escribe {clave} y aquí se cambia por el nombre de su criatura en la base ({caldera} = Water Elemental).
const LUCES = ['apagada', 'candado'];
const ALIAS = {bram: 'bram_kessel', rhea: 'rhea_vorn', dast: 'corvin_dast', odila: 'maestra_odila', hob: 'hob_calder', ivo: 'ivo_sarn', isaura: 'isaura_cobre', nell: 'nell', edda: 'edda_krell', lotte: 'lotte_brenn', lorne: 'lorne_vey',
	moxy: 'doxy', quincy: 'quincy_tack', penny: 'penny_fairweather', monty: 'monty_flick', felix: 'anunciador', novato: 'novato_del_torneo', oren: 'oren', voluntad: 'voluntad', caminante: 'paso_curioso', calculista: 'paso_calculista', veterano: 'paso_veterano'};
// nombres retirados
// aventura/lore/prohibidos.txt (fuera de git, opcional): una palabra por línea que ninguna escena puede decir
const RESERVADAS = fs.existsSync(path.join(__dirname, '..', 'aventura/lore/prohibidos.txt')) ? fs.readFileSync(path.join(__dirname, '..', 'aventura/lore/prohibidos.txt'), 'utf8').split(/\r?\n/).filter(Boolean) : [];
const PROHIBIDO = /\b(Fia|Somna|Gorm|Tobbin|Lira|Nocto|Nivi|Ebul|Septima|Bolt|Ember|Rivet|Holdfast|Libra|Wick|Bryo|Dial|Huff|Kaldra|Trika|Grajo|Brasa|Tuerca|Mirta|Gaspar|Benita|Umbr[ií]a|Ferrumbre|Molinar|Bruno|Pipo|Lalo|Berta|elfo|Final Fantasy|Novato del torneo|Encadenador)\b/;

const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8').replace(/^\uFEFF/, '');
const json = f => JSON.parse(leer(f));
const simple = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

/** Todo lo que una escena puede nombrar. */
function contexto() {
	const extras = json('aventura/extras.json'), npcs = json('aventura/npcs.json').npcs.concat(extras.npcs_propios), hitos = json('aventura/hitos.json');
	const sb = {Game: {}}; vm.createContext(sb); vm.runInContext(leer('js/datos/aventura.js'), sb);
	const G = sb.Game, nodos = Object.assign({}, G.AVENTURA.NODOS);
	Object.keys(G.AVENTURA_REGIONES).forEach(r => Object.assign(nodos, G.AVENTURA_REGIONES[r].NODOS));
	const quien = {ulu: 'ulu'}, nombreDe = {}, criaturas = {};
	vm.runInContext(leer('js/datos/criaturas.js'), sb); G.CRIATURAS.forEach(c => { criaturas[c.id] = c; });
	Object.keys(extras.cartas).forEach(k => { quien['{' + k + '}'] = k; nombreDe[k] = (criaturas[extras.cartas[k][0]] || {}).nombre || ''; });
	Object.keys(extras.atrezo).forEach(k => { nombreDe[k] = (criaturas[extras.atrezo[k]] || {}).nombre || ''; });   // cartas que solo se enseñan (las de Monty): se nombran, pero ni se ganan ni entran en escena
	npcs.forEach(n => { if (n.nombre !== '???') quien[simple(n.nombre)] = n.id; quien[n.id] = n.id; });   // a quien no ha dicho su nombre se le escribe por su clave
	Object.keys(extras.figuras).forEach(k => { quien[simple(extras.figuras[k][0])] = k; });   // apariciones con una sola imagen (Remiendo gigante): entran y salen, no hablan
	Object.keys(VOCES).forEach(k => { if (!quien[k]) quien[k] = k; quien[simple(VOCES[k])] = quien[simple(VOCES[k])] || k; });
	Object.keys(ALIAS).forEach(k => { quien[k] = ALIAS[k]; });
	const sonidos = new Set(); leer('js/sonido/sound.js').replace(/^\t([A-Z][A-Z0-9_]*): \[/gm, (m, k) => { sonidos.add(k); sonidos.add(k.replace(/_\d$/, '')); return m; });
	const pasajes = json('aventura/economia.json').pasajes, encargos = json('aventura/encargos.json'), objetos = new Set(); encargos.forEach(e => e.objetos.forEach(o => objetos.add(o.id)));
	const bazar = json('aventura/bazar.json');
	return {G, bazar, extras, npcs, nombreDe, criaturas, hitos, nodos, quien, sonidos, encargos, objetos, pasajes, npcIds: new Set(npcs.map(n => n.id)), hitoIds: new Set(hitos.map(h => h.id))};
}

/** Mete en el texto los trozos comunes: [incluye: x] = aventura/escenas/partes/x.txt. */
const incluir = (texto, mal) => texto.replace(/^\[incluye:\s*([a-z0-9_]+)\]\s*$/gm, (m, x) => { const f = 'aventura/escenas/partes/' + x + '.txt'; if (!fs.existsSync(path.join(RAIZ, f))) { mal('no existe ' + f); return ''; } return leer(f).replace(/\r\n?/g, '\n').trim(); });

/** Compila una escena. @return {{titulo, sec: {nombre: ops}}}; los errores van a `err`. */
function compilar(texto, id, C, err, elecciones) {
	const E = {t: '', s: {}}, lineas = incluir(texto.replace(/\r\n?/g, '\n'), m => err.push(id + '.txt: ' + m)).split('\n');
	let sec = null, pila = [], n = 0, ult = null, naipe = 0;
	const mal = m => err.push(id + '.txt:' + n + ': ' + m);
	const pon = op => { if (!sec) { mal('texto fuera de una sección (falta === antes)'); return op; } pila[pila.length - 1].ops.push(op); return op; };
	const quien = s => { const k = C.quien[simple(s)]; if (!k) mal('no existe el personaje «' + s + '»'); return k || simple(s); };
	const npc = s => { const k = quien(s); if (!C.npcIds.has(k)) mal('«' + s + '» no es un NPC'); return k; };
	const gesto = (q, e) => { if (C.extras.figuras[q]) { if (e) mal('esa figura tiene una sola imagen, sin expresiones'); return 'neutral'; } if (C.extras.cartas[q]) { if (e && LUCES.indexOf(e) < 0) mal('una carta solo puede estar «apagada» o con «candado», no «' + e + '»'); return e || 'neutral'; } if (e && (q === 'ulu' ? GESTOS : EXPR).indexOf(e) < 0) mal('expresión «' + e + '» no válida para ' + q); return e || (q === 'ulu' ? 'habla' : 'neutral'); };
	const nodo = s => { s = s.replace(/^mundo:/, ''); if (!C.nodos[s]) mal('no existe el lugar «' + s + '»'); return s; };
	const hito = s => { if (!C.hitoIds.has(s)) mal('no existe la hazaña «' + s + '»'); return s; };
	const condiciones = s => s.split(/\s+y\s+/).map(c => {
		let no = 0, m; c = c.trim(); if (/^no /.test(c)) { no = 1; c = c.slice(3).trim(); }
		const r = a => no ? ['no'].concat(a) : a;
		if ((m = /^mano (abierta|cerrada)$/.exec(c))) return r(['mano', m[1]]);
		if ((m = /^opci[oó]n (\d)$/.exec(c))) return r(['opcion', +m[1]]);
		if ((m = /^elecci[oó]n (\S+?)=(\d)$/.exec(c))) { usos.push([m[1], n]); return r(['eleccion', m[1], +m[2]]); }
		if ((m = /^bandera ([a-z_0-9]+)(?:=(\S+))?$/.exec(c))) return r(['bandera', m[1], m[2] || '']);
		if ((m = /^hito (\S+)$/.exec(c))) return r(['hito', hito(m[1])]);
		if ((m = /^postura (\S+?)=(\S+)$/.exec(c))) { const p = m[2].split('|'); p.forEach(x => { if (POSTURAS.indexOf(x) < 0) mal('postura «' + x + '» no existe'); }); return r(['postura', npc(m[1]), p]); }
		if ((m = /^perfil ([a-z]+)=(\S+)$/.exec(c))) { const p = m[2].split('|'), e = PERFIL[m[1]]; if (!e) mal('el perfil no tiene «' + m[1] + '»'); else p.forEach(x => { if (e.indexOf(x) < 0) mal('el perfil no conoce «' + m[1] + '=' + x + '»'); }); return r(['perfil', m[1], p]); }
		if ((m = /^fama (\S+)$/.exec(c))) { const p = m[1].split('|'); p.forEach(x => { if (FAMAS.indexOf(x) < 0) mal('fama «' + x + '» no existe'); }); return r(['fama', p]); }
		if ((m = /^visita (\d+)(\+?)$/.exec(c))) return r(['visita', +m[1], m[2] ? 1 : 0]);
		if ((m = /^traves[ií]a (\d+)(\+?)$/.exec(c))) return r(['travesia', +m[1], m[2] ? 1 : 0]);
		if ((m = /^venci[oó] (.+)$/.exec(c))) return r(['vencio', npc(m[1])]);
		if ((m = /^conoce (.+)$/.exec(c))) return r(['conoce', quien(m[1])]);   // ya se ha oído su nombre
		if (c === 'ya cosió Tabitha') return r(['cosida']);
		if ((m = /^lugar (\S+)$/.exec(c))) return r(['lugar', nodo(m[1])]);   // donde ocurre una escena que sirve para varios sitios
		if (/^tras derrota$/.test(c)) return r(['trasDerrota']);
		if ((m = /^superado (\S+)$/.exec(c))) return r(['superado', nodo(m[1])]);
		if ((m = /^alcanza (\S+)$/.exec(c))) { if (!C.pasajes[m[1]]) mal('no existe el pasaje «' + m[1] + '» (aventura/economia.json)'); return r(['pasaje', m[1]]); }
		if ((m = /^objeto (\S+)$/.exec(c))) { if (!C.objetos.has(m[1])) mal('no existe el objeto clave «' + m[1] + '» (aventura/encargos.json)'); return r(['objeto', m[1]]); }
		mal('condición desconocida: «' + c + '»'); return ['nunca'];
	});
	const usos = compilar.usos;
	for (const cruda of lineas) {
		n++;
		let l = cruda.trim(), m;
		if (!l || l[0] === '#') continue;
		if (RESERVADAS.some(p => l.toLowerCase().indexOf(p.toLowerCase()) >= 0)) mal('palabra reservada del lore');
		if (l[0] !== '[' && /\bnudos\b/i.test(l)) mal('la moneda son las coronas');
		if (PROHIBIDO.test(l)) mal('nombre que no puede salir: «' + PROHIBIDO.exec(l)[0] + '»');
		if (/^\{[a-z_]+\}(?: \([^)]+\))?:/.test(l) && !/^\{guia\}/.test(l)) { mal('las cartas no hablan: lo que siente ' + l.split(/[ :]/)[0] + ' lo cuentan Ulu o la narración'); continue; }
		if (l[0] !== '[') l = l.replace(/\{([a-z_]+)\}/g, (t, k) => { if (k === 'guia') return t; if (!C.nombreDe[k]) mal('no existe la carta de la historia «' + t + '»'); return C.nombreDe[k] || t; });
		if ((m = /^===\s*(antes|victoria|derrota|repetir|otra_travesia|ronda[1-4]|presenta|fuera|campeon|lectura|coser)(?::\s*(\S+))?\s*$/.exec(l))) {   // rondaN y presenta: el anunciador de un torneo; fuera y campeon: el veredicto de la jueza
			if (pila.length > 1) mal('sección nueva con un bloque sin [fin]');
			sec = m[1] + (m[2] ? ':' + (m[1] === 'victoria' && /^ronda[123]$/.test(m[2]) || m[1] === 'derrota' && m[2] === 'vuelco' ? m[2] : npc(m[2])) : '');   // rondaN: tras ganar esa ronda de un torneo; derrota:vuelco = en un duelo imposible, si antes hubo que repetir la partida
			if (E.s[sec]) mal('sección repetida: ' + sec);
			E.s[sec] = []; pila = [{ops: E.s[sec], tipo: 'sec'}]; ult = null; continue;
		}
		if (l[0] === '=') { mal('sección desconocida: ' + l); continue; }
		if (l[0] === '>') {
			if (!ult) { mal('opción fuera de [elección]'); continue; }
			m = /^>\s*(.*?)\s*(?:\(([^()]*)\))?$/.exec(l); const o = {t: m[1], e: []};
			if (!o.t || o.t.length > MAX.opcion) mal('opción vacía o de más de ' + MAX.opcion + ' letras');
			(m[2] || '').split(';').map(x => x.trim()).filter(Boolean).forEach(x => {
				let q;
				if ((q = /^mano (abierta|cerrada)$/.exec(x))) o.m = q[1];
				else if ((q = /^(confianza|respeto) (\S+) ([+-]\d)$/.exec(x))) o.e.push([q[1], npc(q[2]), +q[3]]);
				else if ((q = /^bandera ([a-z_0-9]+)=(\S+)$/.exec(x))) o.e.push(['bandera', q[1], q[2]]);
				else mal('efecto desconocido: «' + x + '»');
			});
			ult.l.push(o); continue;
		}
		if (ult && (ult.l.length < (ult.j || ult.z ? 3 : 2) || ult.l.length > 3)) mal('la elección «' + ult.id + '» debe tener 2 o 3 opciones (3, si son cartas o detalles de un mural)');
		ult = null;
		if (l[0] === '[') {
			if (!(m = /^\[([^:\]]+)(?::\s*(.*?))?\]$/.exec(l))) { mal('marca mal escrita: ' + l); continue; }
			const k = simple(m[1]), v = (m[2] || '').trim(); let q;
			if (k === 'titulo') { E.t = v; continue; }
			if (k === 'si') { const op = pon({o: 'si', c: condiciones(v), a: [], b: []}); pila.push({ops: op.a, op, tipo: 'si'}); continue; }
			if (k === 'si no') { const p = pila[pila.length - 1]; if (p.tipo !== 'si') mal('[si no] sin [si: …]'); else { p.ops = p.op.b; p.tipo = 'sino'; } continue; }
			if (k === 'varia') { const op = pon({o: 'varia', l: [[]]}); pila.push({ops: op.l[0], op, tipo: 'varia'}); continue; }
			if (k === 'o') { const p = pila[pila.length - 1]; if (p.tipo !== 'varia') mal('[o] fuera de [varía]'); else { p.op.l.push([]); p.ops = p.op.l[p.op.l.length - 1]; } continue; }
			if (k === 'fin') { if (pila.length < 2) mal('[fin] de más'); else { const p = pila.pop(); if (p.tipo === 'varia' && p.op.l.some(x => !x.length)) mal('variante vacía'); } continue; }
			if (k === 'fondo') { if (v !== 'lugar' && !C.extras.fondos[v]) mal('no existe el fondo «' + v + '»'); pon({o: 'fondo', v}); continue; }
			if (k === 'mirada') {   // la cámara sobre un mural (js/interfaz/murales.js): x y acercamiento inicial y final y, de pie, de dónde a dónde lo recorre
				const z = v === 'entera' ? [] : v.split(/\s+/).map(Number), en = (i, a, b) => i.every(j => z[j] === undefined || (z[j] >= a && z[j] <= b));
				if (v !== 'entera' && (!(z.length === 4 || z.length === 6) || !en([0, 1, 4, 5], 0, 100) || !en([2, 3], 1, 2))) mal('[mirada: x y z0 z1 p0 p1] (x, y, p en %; z de 1 a 2) o [mirada: entera]');
				pon({o: 'mirada', v: z}); continue;
			}
			if (k === 'musica') { if (!C.extras.musica[v]) mal('no existe la música «' + v + '»'); pon({o: 'musica', v}); continue; }
			if (k === 'cuento') { if (!/^(sí|no)$/.test(v)) mal('[cuento: sí] o [cuento: no]'); pon({o: 'cuento', v: v === 'sí' ? 1 : 0}); continue; }   // narración centrada, para la introducción
			if (k === 'sonido') { if (!C.sonidos.has(v)) mal('no existe el sonido «' + v + '»'); pon({o: 'sonido', v}); continue; }
			if (k === 'entra') {
				if (!(q = /^(.+?)(?:\s*\((\S+)\))?\s+(izquierda|centro|derecha)$/.exec(v))) { mal('falta la posición: ' + l); continue; }
				const p = quien(q[1]); if (p === 'ulu') mal('Ulu no entra: siempre está sobre la caja'); pon({o: 'entra', q: p, e: gesto(p, q[2]), p: LADOS[q[3]]}); continue;
			}
			if (k === 'sale' || k === 'se desvanece') { pon(Object.assign({o: 'sale', q: quien(v)}, k === 'sale' ? null : {l: 1})); continue; }   // «se desvanece»: no se marcha, se apaga despacio
			if (k === 'dibujo') {   // otro retrato de alguien, o de un Mentor, desde aquí hasta el final de la sección: [dibujo: Ivo, pluma]; solo el nombre, el de siempre
				const p = v.split(',').map(x => x.trim()); if (p.length > 2 || p[1] !== undefined && !/^[a-z_]+$/.test(p[1])) mal('se escribe [dibujo: Nombre, dibujo]'); pon({o: 'dibujo', q: quien(p[0]), v: p[1] || ''}); continue;
			}
			if (/^(sin mentor|con mentor|mentor aqui)$/.test(k)) {   // desde cuándo se ve al Mentor de alguien sobre el cuadro: «con», desde aquí y en las escenas siguientes; «aquí», solo en esta sección; «sin», ahora no está
				const p = quien(v); if (!(C.npcs.find(n => n.id === p) || {}).guia) mal(v + ' no tiene Mentor'); pon({o: 'mentor', q: p, n: k === 'sin mentor' ? 1 : k === 'con mentor' ? 0 : 2}); continue;
			}
			if (k === 'naipe') { if (!C.extras.atrezo[v]) mal('no existe la carta de atrezo «' + v + '» (aventura/extras.json)'); naipe = C.extras.atrezo[v]; continue; }   // la frase siguiente la enseña
			if (k === 'trile') {   // una elección con las tres opciones como tres cartas boca abajo que se mueven: la que se busca y la que siempre sale
				if (!(q = /^([a-z0-9_]+) ([a-z_]+) ([a-z_]+)$/.exec(v)) || !C.extras.atrezo[q[2]] || !C.extras.atrezo[q[3]] || q[2] === q[3]) { mal('[trile: id buscada la-que-sale], con dos cartas distintas de atrezo'); continue; }
				if (elecciones[q[1]]) mal('elección repetida en ' + elecciones[q[1]]);
				elecciones[q[1]] = id; ult = pon({o: 'elige', id: q[1], l: [], j: [C.extras.atrezo[q[2]], C.extras.atrezo[q[3]]]}); continue;
			}
			if (k === 'detalles') {   // una elección que se contesta tocando un detalle del mural: x y ancho alto de cada uno, en %
				const z = v.replace(/^\S+\s*/, '').split('/').map(x => x.trim().split(/\s+/).map(Number)), i = v.split(' ')[0];
				if (!/^[a-z0-9_]+$/.test(i) || z.length !== 3 || !z.every(d => d.length === 4 && d.every(n => n > 0) && d[0] + d[2] <= 100 && d[1] + d[3] <= 100)) { mal('[detalles: id x y ancho alto / … / …], tres zonas en %'); continue; }
				if (elecciones[i]) mal('elección repetida en ' + elecciones[i]);
				elecciones[i] = id; ult = pon({o: 'elige', id: i, l: [], z}); continue;
			}
			if (k === 'eleccion') {
				if (!/^[a-z0-9_]+$/.test(v)) mal('la elección necesita un id: [elección: algo]'); if (elecciones[v] && elecciones[v] !== id) mal('elección repetida en ' + elecciones[v]);
				elecciones[v] = id; ult = pon({o: 'elige', id: v, l: []}); continue;
			}
			if (k === 'duelo') { pon({o: 'duelo', q: v === 'paso_*' ? v : npc(v)}); continue; }
			if (k === 'duelo imposible' || k === 'duelo ganado') { pon({o: 'duelo', q: npc(v), f: k === 'duelo ganado' ? 2 : 1}); continue; }   // final que pide la trama (js/juego/trama.js): 1 = se pierde siempre, 2 = se gana siempre
			if (k === 'carta' || k === 'sellar') { if (!C.extras.cartas[v]) mal('no existe la carta de la historia «' + v + '»'); pon(k === 'sellar' ? {o: 'carta', v, s: 1} : {o: 'carta', v}); continue; }   // sellar = un espíritu suelto entra en la carta (animación)
			if (k === 'carta rota' || k === 'carta cosida') { pon({o: k.slice(6)}); continue; }   // la de este lugar, partida en dos, o la que acaban de coser (js/juego/costura.js)
			if (k === 'nudos' || k === 'coronas') { if (!(+v > 0 && +v <= 100)) mal('coronas fuera de 1-100'); pon({o: 'nudos', v: +v}); continue; }
			if (k === 'bolsa') { if (!C.pasajes[v]) mal('no existe el pasaje «' + v + '» (aventura/economia.json)'); pon({o: 'bolsa', v}); continue; }
			if (k === 'adorno') { if (!C.bazar.adornos.some(a => a.id === v)) mal('no existe el adorno «' + v + '» (aventura/bazar.json)'); pon({o: 'adorno', v}); continue; }   // regalo de la historia: Game.Bazar.dar
			if (k === 'hito') { pon({o: 'hito', v: hito(v)}); continue; }
			if (k === 'bandera') { if (!(q = /^([a-z_0-9]+)=(\S+)$/.exec(v))) mal('[bandera: x=y]'); else pon({o: 'bandera', k: q[1], v: q[2]}); continue; }
			if (k === 'confianza' || k === 'respeto') { if (!(q = /^(\S+) ([+-]\d)$/.exec(v))) mal('[' + k + ': npc +1]'); else pon({o: k, q: npc(q[1]), n: +q[2]}); continue; }
			if (k === 'decision') { if (v !== 'mano') mal('solo existe [decisión: mano]'); pon({o: 'decision'}); continue; }
			if (k === 'tienda') { const t = npc(v); if (!(C.npcs.find(x => x.id === t) || {}).tienda) mal(v + ' no tiene tienda'); pon({o: 'tienda', q: t}); continue; }
			if (k === 'ir') { pon({o: 'ir', v: nodo(v)}); continue; }
			if (k === 'superado' || k === 'pausa') { pon({o: k}); continue; }
			mal('marca desconocida: ' + l); continue;
		}
		if ((m = /^([A-ZÁÉÍÓÚÑ][^:().!?¿¡«»,]{1,38}?)(?: \(([^)]+)\))?: (.+)$/.exec(l)) && (m[2] || C.quien[simple(m[1])]) ||
			(m = /^([a-z][a-z0-9_]*)(?: \(([^)]+)\))?: (.+)$/.exec(l)) && (m[2] || C.npcIds.has(m[1])) ||
			(m = /^(\?\?\?|[^:({]{1,38}?)(?: \(([^)]+)\))?: (.+)$/.exec(l)) && C.quien[simple(m[1])]) {   // «???», Rugo «El rojo»; por su clave, quien aún no ha dicho su nombre
			const q = quien(m[1]); if (C.extras.figuras[q]) { mal('«' + m[1] + '» no habla'); continue; }
			const e = gesto(q, m[2]), max = q === 'ulu' ? MAX.ulu : MAX.dialogo;
			if (m[3].length > max) mal('línea de ' + m[1] + ' con ' + m[3].length + ' letras (máximo ' + max + ')');
			pon({o: 'di', q, e, t: m[3]}); continue;
		}
		if (l.length > MAX.narracion) mal('narración de ' + l.length + ' letras (máximo ' + MAX.narracion + ')');
		if (/^[^.:]{1,40} \([a-zñ]+\): /.test(l) || /^\?\?\?/.test(l)) mal('parece un diálogo y saldría como narración: ' + l.slice(0, 40));
		pon(naipe ? {o: 'di', t: l, n: naipe} : {o: 'di', t: l}); naipe = 0;
	}
	if (pila.length > 1) mal('falta [fin]');
	if (!E.t) mal('falta [título: …]');
	if (!E.s.antes && !E.s.ronda1 && !Object.keys(E.s).some(k => /^presenta:/.test(k))) mal('falta la sección === antes');
	Object.keys(E.s).forEach(k => presentar(E.s[k], C));
	return E;
}
compilar.usos = [];

// ---------------------------------------------------------------- nombres (pedido de Yei, 1-ene-2027)
// Nadie sabe cómo se llama alguien hasta que lo oye. Cada frase lleva en `p` los nombres que enseña: los de quienes están en esa sección y se dicen en voz alta.
const TITULOS = /^(Maestra|Lord|General|Pop|Mask)$/, LETRA = 'A-Za-zÁÉÍÓÚÜÑáéíóúüñ';
/** Palabras por las que se reconoce a alguien: su nombre y su apellido, sin títulos ni oficios. */
const palabras = nombre => nombre.split(',')[0].replace(/[«»]/g, '').split(' ').filter(x => /^[A-ZÁÉÍÓÚÑ]/.test(x) && x.length > 2 && !TITULOS.test(x));
const suena = l => { const p = l.concat(l.map(x => x.toUpperCase())).join('|'); return l.length ? Object.assign(new RegExp('(^|[^' + LETRA + '])(' + p + ')(?![' + LETRA + '])'), {palabras: p}) : null; };
/** {clave: expresión} de toda la gente, las voces y los Mentores con nombre. */
function oidos(C) {
	if (C.oidos) return C.oidos;
	const o = {}; C.nombres = Object.assign({}, VOCES);
	C.npcs.forEach(n => { C.nombres[n.id] = n.nombre; if (n.nombre !== '???' && !/^paso_/.test(n.id)) o[n.id] = suena(palabras(n.nombre)); });
	json('aventura/fichas.json').mentores.forEach(m => { if (m.nombre && m.id !== 'ulu') { C.nombres[m.id] = m.nombre; o[m.id] = suena(palabras(m.nombre)); } });
	Object.keys(VOCES_ANONIMAS).forEach(k => { o[k] = o[k] || suena(palabras(VOCES[k])); });
	return (C.oidos = o);
}
/** Nombres que enseña una frase, de entre `l`: dicho en voz alta, con «se llama X» o, los Mentores, con «X, su ardilla, …». */
function ensena(op, l, C) {
	const O = oidos(C);
	return l.filter(q => O[q] && O[q].test(op.t) && (op.q || new RegExp('se llaman? (' + O[q].palabras + ')').test(op.t) || !C.npcIds.has(q) && new RegExp('(' + O[q].palabras + '), (su|la|el) ').test(op.t)));
}
/** Marca en cada frase de una sección los nombres que enseña (`p`): los de quienes están en ella. */
function presentar(ops, C) {
	const hay = new Set();
	recorrer(ops, op => { if ((op.o === 'entra' || op.o === 'di') && op.q) hay.add(op.q); });
	C.npcs.forEach(n => { if (n.guia && hay.has(n.id)) Object.keys(VOCES_ANONIMAS).forEach(k => { if (VOCES[k] === n.guia.split(',')[0]) hay.add(k); }); });   // su Mentor está con él aunque calle
	recorrer(ops, op => {
		const l = op.o === 'di' ? ensena(op, [...hay].filter(q => C.npcIds.has(q) || VOCES_ANONIMAS[q]), C) : [];
		if (l.length) op.p = l;
	});
}
/**
 * La narración y las opciones no pueden llamar a nadie por un nombre que quien juega quizá no haya oído. Recorre una sección con lo que se sabe seguro al empezar
 * (`sabe`, que no se toca), mira todas las ramas y devuelve lo que se sabe seguro al acabar; `mal(clave, texto)` recibe cada nombre adelantado.
 */
function adelantos(ops, sabe, C, mal) {
	const O = oidos(C), todos = Object.keys(O), cruce = l => new Set([...l[0]].filter(x => l.every(y => y.has(x)))), con = (s, q) => { s.add(q); (C.mentorDe[q] || []).forEach(m => s.add(m)); };
	let S = new Set(sabe), manos = {};
	const mira = t => todos.forEach(q => { if (O[q] && !S.has(q) && O[q].test(t)) mal(q, t); });
	ops.forEach(op => {
		if (op.o === 'di') { ensena(op, todos, C).forEach(q => S.add(q)); if (!op.q) mira(op.t); }
		else if (op.o === 'elige') op.l.forEach(x => mira(x.t));
		else if (op.o === 'varia') S = cruce(op.l.map(x => adelantos(x, S, C, mal)));
		else if (op.o === 'si') {
			const a = new Set(S), b = new Set(S);
			op.c.forEach(c => {   // lo que la propia condición da por sabido
				if (c[0] === 'conoce' || c[0] === 'vencio' || (c[0] === 'postura' && c[2].indexOf('neutral') < 0)) con(a, c[1]);
				if (c[0] === 'no' && c[1] === 'conoce' && op.c.length === 1) con(b, c[2]);
				if (c[0] === 'superado') (C.sabidos[c[1]] || []).forEach(q => a.add(q));
				if (c[0] === 'bandera') (BANDERAS[c[1]] || []).forEach(q => a.add(q));
				if (c[0] === 'travesia' && c[1] > 1) todos.forEach(q => a.add(q));
			});
			const x = adelantos(op.a, a, C, mal), y = adelantos(op.b, b, C, mal);
			S = cruce([x, y]);
			if (op.c.length === 1 && op.c[0][0] === 'mano' && !op.b.length) { manos[op.c[0][1]] = x; if (manos.abierta && manos.cerrada) cruce([manos.abierta, manos.cerrada]).forEach(q => S.add(q)); }   // [si: mano abierta] … y [si: mano cerrada] … cubren todo
		}
	});
	return S;
}
// banderas que solo se ponen al presentarse alguien, y capítulo que seguro se ha pasado al llegar a lo que no es un capítulo (sin él, el 5: ya se salió de Umbra)
const BANDERAS = {moxy: ['doxy', 'matamoscas'], oso: ['remiendo'], cefiro: ['tabitha', 'cefiro']};
const TRAS = {prologo: 0, entrenadores: 1, embaucador: 1, practica_novato_del_torneo: 1, t1_pozas: 1, t1_atajo_rio: 1, visita_gemelas: 2, t1_quemado: 2, t1_claro_santuarios: 3, visita_celia: 3, visita_doxy: 3, visita_buhonero: 4, tesoro_templo: 4, tesoro_desvan: 4, tesoro_pozo: 4, tesoro_cala: 4, carta_rota: 4,
	pasaje_ferrum: 6, trabajo_edda_krell: 7, torneo_anuncio: 7, copa_campana: 7, t1_mercado: 7, t1_relojeria: 7, t1_tejados: 7, t1_canales: 7, expedicion_astillero: 8, t1_galeria_horas: 7, t1_pararrayos: 8, cierre_t1: 10};
/** Todos los nombres adelantados de la temporada, siguiendo el orden de los capítulos. @return {Array<string>} */
function nombresAdelantados(C, esc) {
	const N = C.nodos, out = [], nada = () => {}, seguro = [new Set(['ulu'])], lugar = {};
	C.mentorDe = {}; C.sabidos = {};
	json('aventura/fichas.json').mentores.forEach(m => { if (m.de && m.nombre) C.mentorDe[m.de] = (C.mentorDe[m.de] || []).concat(m.id); });
	Object.keys(N).forEach(k => { lugar[N[k].escena] = N[k]; });
	Object.keys(N).forEach(k => { if (esc[N[k].escena]) C.sabidos[k] = [...adelantos(esc[N[k].escena].s.antes, new Set(), C, nada)]; });
	Object.keys(N).filter(k => N[k].capitulo).sort((a, b) => N[a].capitulo - N[b].capitulo).forEach(k => {
		const s = esc[N[k].escena].s; let v = adelantos(s.antes, seguro[seguro.length - 1], C, nada), libre = false;
		recorrer(s.antes, op => { if (op.o === 'superado') libre = true; });
		if (!libre) Object.keys(s).filter(x => /^victoria/.test(x)).forEach(x => { v = adelantos(s[x], v, C, nada); });   // para seguir hay que ganar
		seguro.push(v);
	});
	Object.keys(esc).forEach(id => {
		const s = esc[id].s, n = TRAS[id] !== undefined ? TRAS[id] : lugar[id] && lugar[id].capitulo ? lugar[id].capitulo - 1 : 5, base = id === 'prologo' ? new Set() : seguro[Math.min(n, seguro.length - 1)];
		const mal = k => (q, t) => out.push(id + ' (' + k + '): la narración llama «' + (C.nombres[q] || q) + '» a alguien cuyo nombre quizá no se ha oído: ' + t.slice(0, 70));
		const tras = s.antes ? adelantos(s.antes, base, C, mal('antes')) : new Set([...base].concat(s.ronda1 ? ['anunciador'] : []));
		Object.keys(s).filter(k => k !== 'antes').forEach(k => adelantos(s[k], k === 'otra_travesia' ? new Set(Object.keys(oidos(C))) : k === 'victoria:otto' ? adelantos(s['victoria:tesa'], tras, C, nada) : tras, C, mal(k)));
	});
	return [...new Set(out)];
}

/** {invocador: ["escena:sección"]} de cada [con mentor: …]. */
function mentoresVistos(esc) {
	const r = {};
	Object.keys(esc).forEach(e => Object.keys(esc[e].s).forEach(s => recorrer(esc[e].s[s], op => { if (op.o === 'mentor' && op.n === 0 && (r[op.q] = r[op.q] || []).indexOf(e + ':' + s) < 0) r[op.q].push(e + ':' + s); })));
	return r;
}

/** Recorre las operaciones, también dentro de los bloques. */
function recorrer(ops, f) { ops.forEach(op => { f(op); if (op.o === 'si') { recorrer(op.a, f); recorrer(op.b, f); } if (op.o === 'varia') op.l.forEach(x => recorrer(x, f)); }); }

function construir(soloArchivos) {
	const C = contexto(), err = [], esc = {}, elecciones = {}, dir = path.join(RAIZ, 'aventura/escenas');
	compilar.usos = [];
	const archivos = (soloArchivos && soloArchivos.length) ? soloArchivos.map(f => path.basename(f)) : fs.readdirSync(dir).filter(f => /\.txt$/.test(f)).sort();
	archivos.forEach(f => { const id = f.replace(/\.txt$/, ''); esc[id] = compilar(leer('aventura/escenas/' + f), id, C, err, elecciones); });
	Object.keys(esc).forEach(id => Object.keys(esc[id].s).forEach(k => tapados(esc[id].s[k], {i: '', c: '', d: ''}, {}, []).slice(0, 1).forEach(x => err.push(id + ' (' + k + '): ' + x[0] + ' habla, pero ' + x[1] + ' ocupa su sitio'))));
	const todo = !(soloArchivos && soloArchivos.length);
	if (todo) {
		compilar.usos.forEach(u => { if (!elecciones[u[0]]) err.push('condición con una elección que no existe: ' + u[0]); });
		Object.keys(C.nodos).forEach(id => {
			const nd = C.nodos[id]; if (nd.region) return;
			if (!esc[nd.escena]) { err.push('falta la escena ' + nd.escena + ' (' + id + ')'); return; }
			const s = esc[nd.escena].s, rivales = nd.duelos || (nd.npcSegunMano ? [nd.npcSegunMano.abierta, nd.npcSegunMano.cerrada] : nd.npc ? [nd.npc] : []), hay = [];
			Object.keys(s).forEach(k => recorrer(s[k], op => { if (op.o === 'duelo') hay.push(op.q); if (op.o === 'superado') hay.push('superado'); }));
			rivales.forEach(r => { if (hay.indexOf(r) < 0) err.push(nd.escena + ': falta [duelo: ' + r + ']'); });
			Object.keys(s).forEach(k => recorrer(s[k], op => { if (op.o !== 'duelo') return; if (nd.unica && !op.f) err.push(nd.escena + ': el lugar es `unica`: su duelo va con [duelo imposible] o [duelo ganado]'); if (!op.f) return; if (k !== 'antes') err.push(nd.escena + ' (' + k + '): un duelo de la trama solo va en la sección antes: después, el duelo es normal'); if (rivales.indexOf(op.q) < 0 || nd.tipo === 'copa' || nd.tipo === 'expedicion') err.push(nd.escena + ': un duelo de la trama necesita al rival del lugar, fuera de la Copa y las expediciones'); }));
			if (rivales.length) { let ganado = false; Object.keys(s).forEach(k => recorrer(s[k], op => { if (op.o === 'duelo' && op.f === 2) ganado = true; })); if (!s.derrota && !ganado) err.push(nd.escena + ': falta === derrota'); if (!s.victoria && !nd.unica && !rivales.every(r => s['victoria:' + r])) err.push(nd.escena + ': falta === victoria'); }
			else if (hay.indexOf('superado') < 0) err.push(nd.escena + ': sin duelo, falta [superado]');
			const ret = nd.retador, x = ret && esc[ret.escena];
			if (ret && (!x || !esc[ret.tras] || !C.npcIds.has(ret.npc) || !['antes', 'repetir', 'victoria', 'derrota'].every(k => x.s[k]))) err.push(id + ': retador: npc, escena (antes, repetir, victoria y derrota) o tras');
			else if (ret) {
				['antes', 'repetir'].forEach(k => { let d = 0; recorrer(x.s[k], op => { if (op.o === 'duelo' && op.q === ret.npc) d = 1; }); if (!d) err.push(ret.escena + ' (' + k + '): falta [duelo: ' + ret.npc + ']'); });
				if (!ret.aviso || ret.aviso.length > MAX.ulu || !ret.acercarse || PROHIBIDO.test(ret.aviso + ret.acercarse)) err.push(id + ': retador: aviso (máximo ' + MAX.ulu + ' letras) o acercarse');
			}
		});
		Object.keys(C.G.AVENTURA_VISITAS).forEach(k => {
			const r = C.G.AVENTURA_VISITAS[k], x = esc[r.escena];
			if (r.npc !== k || !C.npcIds.has(k) || !(C.extras.npcs[k] || {}).secreto || !C.nodos[r.tras] || !(r.cada > 0) || ![r.dia, r.noche, r.suma].every(p => p > 0 && p <= 1)) err.push('visita ' + k + ': npc, lugar «tras», cada o probabilidad');
			if (!x || !['antes', 'repetir', 'victoria', 'derrota'].every(s => x.s[s])) { err.push('visita ' + k + ': faltan secciones en ' + r.escena); return; }
			['antes', 'repetir'].forEach(s => { let d = 0; recorrer(x.s[s], op => { if (op.o === 'duelo' && op.q === k) d = 1; }); if (!d) err.push(r.escena + ' (' + s + '): falta [duelo: ' + k + ']'); });
			if (r.aviso.length > MAX.ulu || PROHIBIDO.test(r.aviso + r.acercarse)) err.push('visita ' + k + ': aviso (máximo ' + MAX.ulu + ' letras)');
		});
		nombresAdelantados(C, esc).forEach(x => err.push(x));
		mercaderes(C, esc, err);
		bazar(C, err);
		medallas(err);
		costura(C, esc, err);
		fichas(C, err);
		Object.keys(C.extras.fondos).forEach(k => { const f = C.extras.fondos[k][4]; if (f && !fs.existsSync(path.join(RAIZ, f))) err.push('extras.json: falta la imagen ' + f); });
		Object.keys(C.extras.atrezo).forEach(k => { const n = C.extras.atrezo[k]; if (!C.criaturas[n] || !C.criaturas[n].carta || !fs.readdirSync(path.join(RAIZ, 'img/cards')).some(f => f.indexOf(n + '-') === 0) || C.extras.cartas[k]) err.push('extras.json: atrezo «' + k + '»: criatura con carta e ilustración, y clave propia'); });
		Object.keys(C.extras.figuras).forEach(k => { const f = C.extras.figuras[k]; if (!fs.existsSync(path.join(RAIZ, f[1])) || !(f[2] > 0 && f[2] <= 1.3) || (f[3] !== undefined && f[3] !== 'ancha') || C.npcIds.has(k) || C.extras.cartas[k]) err.push('extras.json: figura «' + k + '»: imagen, altura o clave'); });
		C.npcs.forEach(x => { if (C.extras.cartas[x.id]) err.push('npcs.json: ' + x.id + ' es una carta, y las cartas no son personajes'); });
		Object.keys(C.extras.cartas).forEach(k => { const x = C.extras.cartas[k], c = C.criaturas[x[0]]; if (x.length !== 1) err.push('extras.json: la carta «' + k + '» lleva solo el número de su criatura; las cartas no tienen nombre propio'); if (!c || !c.carta) err.push('extras.json: la carta «' + k + '» apunta a una criatura sin carta (' + x[0] + ')'); });
		C.npcs.forEach(x => { const m = PROHIBIDO.exec(JSON.stringify([x.frases, x.motivacion, x.espiritu_emblematico])); if (m) err.push('npcs.json: ' + x.id + ' usa un nombre que no puede salir: «' + m[0] + '»'); });
		C.npcs.forEach(x => { if (!C.extras.npcs[x.id]) err.push('extras.json: falta el NPC ' + x.id); });
		C.npcs.forEach(x => { const e = C.extras.npcs[x.id], ia = e && e.ia; if (ia && !(Object.keys(ia).every(k => k === 'ofensivo' || k === 'pesos' || k === 'azar' || k === 'copia' || k === 'espejo') && Object.values(ia.pesos || {}).every(v => v >= 0 && v <= 10))) err.push('extras.json: estilo de juego mal escrito en ' + x.id); });
		C.npcs.forEach(x => { const a = (C.extras.npcs[x.id] || {}).aviso || ''; if (x.rango && !a) err.push('extras.json: falta el aviso de ' + x.id + ' (cómo juega; lo dice la guía antes del duelo)'); if (a.length > MAX.ulu || PROHIBIDO.test(a)) err.push('extras.json: aviso de ' + x.id + ' demasiado largo o con un nombre que no puede salir'); });
		const codice = json('aventura/codice.json'), eco = json('aventura/economia.json');
		codice.forEach(p => { const d = p.de, lugar = d.nodo || d.actividad; if (lugar && !C.nodos[lugar]) err.push('codice.json: ' + p.id + ': no existe ' + lugar); if (d.actividad && !eco.actividades[d.actividad]) err.push('codice.json: ' + p.id + ': ' + d.actividad + ' no es una actividad'); if (d.tienda && !(C.npcs.find(x => x.id === d.tienda) || {}).tienda) err.push('codice.json: ' + p.id + ': ' + d.tienda + ' no tiene tienda'); if (!p.nombre || !p.texto || !p.pista || PROHIBIDO.test(p.nombre + p.texto + p.pista)) err.push('codice.json: ' + p.id + ': textos'); });
		const pone = {}; Object.keys(esc).forEach(id => Object.keys(esc[id].s).forEach(k => recorrer(esc[id].s[k], op => { if (op.o === 'bandera') pone[op.k + '=' + op.v] = 1; if (op.o === 'elige') op.l.forEach(x => x.e.forEach(y => { if (y[0] === 'bandera') pone[y[1] + '=' + y[2]] = 1; })); })));
		C.encargos.forEach(e => {
			if (!C.npcIds.has(e.quien)) err.push('encargos.json: ' + e.id + ': no existe ' + e.quien);
			['busca', 'listo'].forEach(x => { if (!pone[e.id + '=' + x]) err.push('encargos.json: ninguna escena pone [bandera: ' + e.id + '=' + x + ']'); });
			if (!C.nodos[e.abre] || !e.empezar || !e.aviso || e.aviso.length > MAX.ulu) err.push('encargos.json: ' + e.id + ': cómo empieza (abre, empezar y aviso)');
			if (!e.nombre || !e.texto || !e.volver || !e.accion || PROHIBIDO.test(JSON.stringify(e)) || RESERVADAS.some(p => JSON.stringify(e).toLowerCase().indexOf(p.toLowerCase()) >= 0)) err.push('encargos.json: ' + e.id + ': textos');
			e.objetos.forEach(o => { const t = Object.keys(o.tiendas); if (!t.length || t.some(x => !(C.npcs.find(y => y.id === x) || {}).tienda)) err.push('encargos.json: ' + o.id + ': quien lo vende no tiene tienda'); if (!(o.precio > 0 && o.precio <= 100) || !o.nombre || !o.texto || !o.pista) err.push('encargos.json: ' + o.id + ': precio (1-100) o textos'); });
		});
		Object.keys(esc).forEach(id => { if (Object.keys(esc[id].s).some(x => /^victoria:ronda/.test(x)) && !Object.keys(eco.actividades).some(k => eco.actividades[k].torneo && C.nodos[k] && C.nodos[k].escena === id)) err.push(id + ': victoria:rondaN solo sirve en un torneo'); });
		Object.keys(eco.pasajes).forEach(k => { const p = eco.pasajes[k]; if (!C.nodos[k] || C.nodos[k].tipo !== 'region' || eco.viajes[k] || !(p.precio > 0 && p.precio <= Math.min(...Object.values(eco.victoria_base))) || !esc[p.escena] || !esc[p.rescate] || !p.asientos.every(a => C.bazar.billetes[a])) err.push('economia.json: pasaje ' + k + ': una región, escenas y asientos que existan, y un precio que se gane en un solo duelo fácil'); });
		Object.keys(eco.actividades).forEach(k => { if (!C.nodos[k] || !C.nodos[k].duelos) err.push('economia.json: la actividad ' + k + ' no es un lugar con varios duelos'); });
		Object.keys(eco.actividades).forEach(k => {
			const t = eco.actividades[k].torneo; if (!t) return; const todos = t.inscritos.concat(t.campeona);
			if (t.inscritos.length !== 14 || new Set(todos).size !== 15 || !todos.every(q => t.fuerza[(C.npcs.find(x => x.id === q) || {}).rango] > 0) || !(t.gana > 0) || !(t.espera >= 0)) err.push('economia.json: torneo de ' + k + ': 14 inscritos distintos y una campeona, con nivel y fuerza');
			const an = t.anuncio && esc[t.anuncio]; if (t.anuncio && (!an || !C.npcIds.has(t.anunciador) || !['ronda1', 'ronda2', 'ronda3', 'ronda4'].every(x => an.s[x]) || !todos.every(q => { let d = 0; recorrer(an.s['presenta:' + q] || [], op => { if (op.o === 'duelo') d = op.q === q ? 1 : -1; }); return d > 0; }))) err.push('economia.json: ' + k + ': el anuncio necesita anunciador, ronda1-4 y una presentación de cada rival que termine en su duelo');
			const s = C.nodos[k] && (esc[C.nodos[k].escena] || {}).s; if (s && !['ronda1', 'ronda2', 'ronda3', t.campeona].every(x => s['victoria:' + x])) err.push(C.nodos[k].escena + ': falta === victoria: ronda1, ronda2, ronda3 o ' + t.campeona);
		});
		C.hitos.forEach(h => h.efecto.forEach(e => { if (e.abrir_nodo && !C.nodos[e.abrir_nodo]) err.push('hazaña ' + h.id + ': no existe ' + e.abrir_nodo); }));
	}
	return {err, esc, C};
}

/** Medallas de la Historia (aventura/medallas.json): tres metales, cada uno con su cuenta y su frase. Que cada una se mida y tenga su grabado lo comprueba test/prueba_medallas.js. */
function medallas(err) {
	const ids = {};
	json('aventura/medallas.json').forEach(m => {
		const t = [m.nombre].concat(m.texto || []).join(' ');
		if (!/^[a-z_]+$/.test(m.id || '') || ids[m.id]) err.push('medallas.json: id repetido o raro: ' + m.id); ids[m.id] = 1;
		if (!m.nombre || (m.texto || []).length !== 3 || m.texto.some(x => !x || x.length > 80) || (m.n || []).length !== 3 || !(m.n[0] > 0 && m.n[1] > m.n[0] && m.n[2] > m.n[1])) err.push('medallas.json: ' + m.id + ' necesita nombre, tres cuentas que suban y tres frases de hasta 80 letras');
		if (PROHIBIDO.test(t) || RESERVADAS.some(p => t.toLowerCase().indexOf(p.toLowerCase()) >= 0)) err.push('medallas.json: ' + m.id + ' dice algo que no se puede');
	});
}
/** Cartas rotas y revisión de Tabitha (aventura/costura.json). Que las cartas sean Raras y tengan dibujo lo comprueba test/prueba_costura.js. */
function costura(C, esc, err) {
	const D = json('aventura/costura.json'), mal = m => err.push('costura.json: ' + m), R = D.revision, t = JSON.stringify([R, D.frases]), ids = Object.values(D.rotas).map(x => x.carta), tiene = (id, k, o) => { let si = false; recorrer(((esc[id] || {s: {}}).s[k]) || [], op => { if (op.o === o) si = true; }); return si; };
	Object.keys(D.rotas).forEach(k => { if (!C.nodos[k] || C.nodos[k].tipo !== 'tesoro' || !(D.rotas[k].precio > 0 && D.rotas[k].precio <= 400)) mal(k + ': no es un lugar del tesoro o le falta el precio'); });
	Object.keys(C.nodos).forEach(k => { if (C.nodos[k].tipo === 'tesoro' && !D.rotas[k]) mal('falta la carta rota de ' + k); });
	if (new Set(ids).size !== ids.length) mal('dos puertas con la misma carta');
	if (!(R.precio > 0 && R.precio <= 100) || ['nombre', 'texto', 'gratis', 'cuenta', 'pie'].some(k => !R[k]) || ['igual', 'variedad', 'medalla'].some(k => !D.frases[k]) || PROHIBIDO.test(t) || RESERVADAS.some(p => t.toLowerCase().indexOf(p.toLowerCase()) >= 0)) mal('revisión: precio o textos');
	if (/\b(re)?sella|rehac|devolver/i.test(t)) mal('Tabitha cose el papel, no el sello');
	if (!tiene('carta_rota', 'antes', 'rota') || !tiene('visita_tabitha', 'coser', 'cosida')) mal('faltan [carta rota] en carta_rota o [carta cosida] en visita_tabitha');
}
/** Lo que se vende y se gana fuera de las cartas (aventura/bazar.json). */
function bazar(C, err) {
	const B = C.bazar, ids = {}, mal = m => err.push('bazar.json: ' + m), tienda = (x, donde) => (x || []).forEach(t => { if (!(C.npcs.find(n => n.id === t) || {}).tienda) mal(donde + ': ' + t + ' no tiene tienda'); });
	const bien = (x, donde) => { if (!x.nombre || !x.texto || x.texto.length > 110 || PROHIBIDO.test(x.nombre + ' ' + x.texto) || RESERVADAS.some(p => (x.nombre + ' ' + x.texto).toLowerCase().indexOf(p.toLowerCase()) >= 0)) mal(donde + ': nombre o texto (máximo 110 letras)'); if (x.id) { if (ids[x.id]) mal('id repetido: ' + x.id); ids[x.id] = 1; } tienda(x.tiendas, donde); };
	const lugar = (id, tipo, abre) => { const n = C.nodos[id]; if (!n || n.abre !== abre || (tipo && n.tipo !== tipo)) mal('el lugar ' + id + ' tiene que llevar abre: "' + abre + '"' + (tipo ? ' y ser de tipo ' + tipo : '')); };
	B.mapas.forEach(m => { bien(m, m.lugar); lugar(m.lugar, 'tesoro', 'mapa:' + m.lugar); });
	Object.keys(C.nodos).forEach(id => { if (C.nodos[id].tipo === 'tesoro' && !B.mapas.some(m => m.lugar === id)) mal('nadie vende el mapa de ' + id); });
	B.llaves.forEach(x => { bien(x, x.id); lugar(x.lugar, '', 'compra:' + x.id); if (C.nodos[x.lugar] && C.nodos[x.lugar].capitulo) mal(x.id + ': la historia principal no puede exigir una compra'); });
	Object.keys(B.billetes).forEach(t => { bien(B.billetes[t], t); B.billetes[t].red.forEach(id => { if (!C.nodos[id]) mal(t + ': no existe ' + id); }); });
	B.adornos.forEach(a => { bien(a, a.id); if (['tablero', 'funda', 'borde', 'album', 'acabado', 'caja', 'vitrina', 'medallero', 'ulu'].indexOf(a.tipo) < 0) mal(a.id + ': tipo desconocido'); if (!!a.tiendas !== a.precio > 0) mal(a.id + ': precio y tiendas van juntos'); });
	B.chatarra.forEach(x => bien(x, x.id));
	if (!(B.venta.factor > 0 && B.venta.factor < 1) || !(B.venta.trasto > 0)) mal('venta: se compra siempre por menos de lo que vale');
	B.moxy.adornos.forEach(id => { const a = B.adornos.find(x => x.id === id); if (!a || a.tiendas) mal('moxy: ' + id + ' no existe o se vende'); });
	tienda(B.vitrina.tiendas, 'vitrina');
	B.album.funciones.concat([B.album.paginas, B.album.huecos]).forEach(x => { bien(x, x.id || x.nombre); if (!x.tiendas || !(x.precios || [x.precio]).every(p => p > 0)) mal(x.nombre + ': le falta precio o tienda'); });
	['cronica', 'leyendas', 'familias', 'personajes', 'mentores'].forEach(q => { if (!B.album.funciones.some(x => x.id === q)) mal('falta la función del Álbum ' + q); });
}

/** Condición de una ficha o de un chisme: ¿existe lo que nombra? */
function condicion(c, C) {
	if (!c) return true;
	if (c.y || c.o) return (c.y || c.o).every(q => condicion(q, C));
	const k = c.slice(0, c.indexOf(':')), x = c.slice(c.indexOf(':') + 1);
	return !!(k === 'lugar' ? C.nodos[x] : k === 'conoce' || k === 'vence' ? C.npcIds.has(x) : k === 'mano' ? /^(abierta|cerrada)$/.test(x) : k === 'bandera' ? /^\w+=\w+$/.test(x) : k === 'mapa' ? C.bazar.mapas.some(m => m.lugar === x) : k === 'compra' ? C.bazar.llaves.some(m => m.id === x) : false);
}
/** Mercaderes de paso (js/datos/aventura.js) y lo que cuentan Tik y Tok (aventura/chismes.json). */
function mercaderes(C, esc, err) {
	const M = C.G.AVENTURA_MERCADERES, D = json('aventura/chismes.json'), mal = m => err.push('chismes.json: ' + m), ids = {}, veta = s => PROHIBIDO.test(s) || RESERVADAS.some(p => s.toLowerCase().indexOf(p.toLowerCase()) >= 0);
	Object.keys(M).forEach(k => {
		const r = M[k], s = (esc[r.escena] || {s: {}}).s.antes; let t = 0; if (s) recorrer(s, op => { if (op.o === 'tienda' && op.q === k) t = 1; });
		if (!(C.npcs.find(x => x.id === k) || {}).tienda || !C.nodos[r.tras] || !(r.cada > 0) || !(r.queda > 0) || !(r.prob > 0 && r.prob <= 1) || !(r.suma > 0) || !/^(noticias|mapas|lecturas|costura)$/.test(r.vende)) err.push('mercader ' + k + ': tienda, lugar «tras», cada, queda o probabilidad');
		if (!t) err.push('mercader ' + k + ': la escena ' + r.escena + ' tiene que terminar en su tienda');
		if (r.aviso.length > MAX.ulu || r.aviso.indexOf('{lugar}') < 0 || !r.acercarse || !r.seVa || veta(r.aviso + r.acercarse + r.seVa)) err.push('mercader ' + k + ': textos (aviso, máximo ' + MAX.ulu + ' letras)');
	});
	Object.keys(C.extras.npcs).forEach(k => { const c = C.extras.npcs[k].con; if (c && !C.npcIds.has(c)) err.push('extras.json: ' + k + ': no existe su pareja ' + c); });
	Object.keys(D.clases).forEach(k => { const c = D.clases[k]; if (!c.nombre || !c.texto || !(c.precio > 0 && c.precio <= (k === 'paradero' ? 400 : 100)) || !(c.a_la_vez > 0 || c.sorpresa)) mal('clase ' + k); });
	Object.keys(M).filter(k => M[k].vende === 'mapas').concat('doxy').forEach(k => { const p = String((D.paraderos || {})[k] || '').split(' | '); if ((p.length !== 2 || p.some(q => !q || q.length > MAX.dialogo) || p.join('').indexOf('{lugar}') < 0 || veta(p.join(' ')))) mal('paradero de ' + k); });
	const L = json('aventura/lecturas.json'), vistas = {};   // las lecturas de Celia
	if (!(L.precio > 0 && L.precio <= 100) || !L.nombre || !L.texto || !L.destino || L.destino.length > MAX.dialogo || veta(L.nombre + L.texto + L.destino) || !(esc.visita_celia || {s: {}}).s.lectura) err.push('lecturas.json: precio, textos o la escena de la primera lectura');
	L.lista.forEach(x => { if (!x.id || vistas[x.id] || x.id === 'destino' || !x.t || x.t.length > MAX.dialogo || veta(x.t)) err.push('lecturas.json: ' + x.id + ': repetida, vacía, larga o con una palabra que no va'); vistas[x.id] = 1; });
	D.lista.forEach(x => {
		if (ids[x.id]) mal('repetido: ' + x.id); ids[x.id] = 1;
		const p = String(x.texto).split(' | ');
		if (!D.clases[x.clase] || !x.titulo || x.titulo.length > 40 || p.length !== 2 || p.some(q => !q || q.length > MAX.dialogo) || veta(x.titulo + ' ' + x.texto)) mal(x.id + ': clase, título (40 letras) o texto («Tik | Tok», ' + MAX.dialogo + ' letras cada una)');
		if (!x.si || !condicion(x.si, C) || !condicion(x.hasta, C)) mal(x.id + ': condición desconocida');
		if (x.hito && !C.hitoIds.has(x.hito)) mal(x.id + ': no existe la hazaña ' + x.hito);
		if (x.clase === 'historia' && !x.hasta) mal(x.id + ': una pista de la historia necesita «hasta»');
	});
}

/** Álbum de personajes y de Mentores (aventura/fichas.json): cada condición existe, cada dibujo está y nada supera el tamaño de una página. */
function fichas(C, err) {
	const D = json('aventura/fichas.json'), mal = m => err.push('fichas.json: ' + m), ids = {}, npc = new Set(C.npcIds);
	const cond = (c, donde) => { if (!condicion(c, C)) mal(donde + ': condición desconocida «' + JSON.stringify(c) + '»'); };
	['personajes', 'mentores'].forEach(l => D[l].forEach(x => {
		const d = l + '.' + x.id; if (ids[d]) mal('repetido: ' + d); ids[d] = 1;
		if (l === 'personajes' ? !npc.has(x.id) || !x.oficio || !x.lugar : !x.que || (x.de && !npc.has(x.de)) || !(x.nombre || x.alias) || (x.nombre_si && !x.alias)) mal(d + ': faltan datos');
		cond(x.si, d); cond(x.nombre_si, d);
		if (!x.paginas.length || x.paginas[0].si) mal(d + ': la primera página se lee siempre');
		x.paginas.forEach(p => { cond(p.si, d); if (!p.t || p.t.length > 330) mal(d + ': página vacía o de más de 330 letras'); });
		const t = [x.nombre, x.alias, x.oficio, x.que, x.lugar].concat(x.paginas.map(p => p.t)).filter(Boolean).join(' ');
		if (PROHIBIDO.test(t) || RESERVADAS.some(p => t.toLowerCase().indexOf(p.toLowerCase()) >= 0)) mal(d + ': palabra que no se puede usar');
		if (l === 'mentores') [x.imagen || x.id].concat(x.paginas.map(p => p.imagen)).filter(Boolean).forEach(i => { if (!fs.existsSync(path.join(RAIZ, 'img/aventura/mentores', i + '.webp'))) mal(d + ': falta el dibujo ' + i); });
	}));
}

/** Quien habla después de que otro personaje ocupara su sitio en pantalla: [[quién, por quién]]. */
function tapados(ops, p, sin, out) {
	ops.forEach(o => {
		if (o.o === 'fondo') { p.i = p.c = p.d = ''; Object.keys(sin).forEach(q => delete sin[q]); }
		else if (o.o === 'entra' || o.o === 'sale') {
			['i', 'c', 'd'].forEach(k => { if (p[k] === o.q) p[k] = ''; });
			delete sin[o.q];
			if (o.o === 'entra') { if (p[o.p]) sin[p[o.p]] = o.q; p[o.p] = o.q; }
		} else if (o.o === 'di' && sin[o.q]) out.push([o.q, sin[o.q]]);
		[o.a, o.b].concat(o.o === 'varia' ? o.l : []).forEach(l => { if (l) tapados(l, Object.assign({}, p), Object.assign({}, sin), out); });
	});
	return out;
}

const CAB = '// GENERADO por tools/escenas.js (npm run escenas) desde aventura/: no editar a mano. «{guia}» = Game.GUIDE_NAME (Game.conGuia).\n"use strict";\n';
/** El nombre de la guía va como ficha: su única fuente es Game.GUIDE_NAME (js/datos/personajes.js). */
const sinNombre = s => s.replace(/\bUlu\b/g, '{guia}').replace(/\bULU\b/g, '{GUIA}');
function escribir(r) {
	const C = r.C, npcs = {}, x = C.extras, MAZOS = json('aventura/mazos.json').mazos;   // tools/mazos_npc.js los arma y los comprueba
	C.npcs.forEach(n => {
		const e = x.npcs[n.id], o = {nombre: n.nombre.replace(/^Invocador de paso: (.)/, (m, a) => a.toUpperCase()), region: n.region, rango: n.rango, guia: n.guia ? n.guia.split(',')[0] : '', quien: n.motivacion, rasgos: n.rasgos, mano: n.ante_la_mano, f: n.frases};
		if (n.tienda) o.tienda = n.tienda;
		npcs[n.id] = Object.assign(o, {corto: e.corto || n.nombre.split(' ')[0].toUpperCase()}, e.anonimo ? {anonimo: e.anonimo} : {}, {mazo: e.mazo, prefiere: e.prefiere, color: e.color}, e.aviso ? {aviso: e.aviso} : {}, e.elemento ? {elemento: e.elemento} : {}, e.elemento2 ? {elemento2: e.elemento2} : {}, e.gusta ? {gusta: e.gusta} : {}, e.mana ? {mana: e.mana} : {}, MAZOS[n.id] ? {cartas: MAZOS[n.id].map(q => parseInt(q, 10))} : {}, e.secreto ? {secreto: 1} : {}, e.con ? {con: e.con} : {}, e.ia ? {ia: e.ia} : {});
	});
	const J = o => sinNombre(JSON.stringify(o)), lista = (n, o) => n + ' = {\n' + Object.keys(o).map(k => '\t' + J(k) + ': ' + J(o[k])).join(',\n') + '\n};\n';
	fs.writeFileSync(path.join(RAIZ, 'js/datos/npcs.js'), CAB + lista('Game.NPCS', npcs) + '/** Secciones que enseñan por primera vez al Mentor de cada invocador ([con mentor: …]): vista una, sale con él (Game.NovelaUI.mentorDe). */\nGame.MENTORES_VISTOS = ' + J(mentoresVistos(r.esc)) + ';\n' + lista('Game.VOCES', VOCES) + lista('Game.VOCES_ANONIMAS', VOCES_ANONIMAS) + lista('Game.CARTAS_HISTORIA', x.cartas) + lista('Game.FONDOS', x.fondos) + lista('Game.FIGURAS', x.figuras) + lista('Game.MUSICA_LUGARES', x.musica) +
		'Game.HITOS = ' + J(C.hitos) + ';\nGame.MEDALLAS = ' + J(json('aventura/medallas.json')) + ';\nGame.ECONOMIA = ' + J(json('aventura/economia.json')) + ';\nGame.CODICE = ' + J(json('aventura/codice.json')) + ';\nGame.ENCARGOS = ' + J(C.encargos) + ';\nGame.BAZAR = ' + J(Object.assign({}, C.bazar, {nota: undefined})) + ';\nGame.CHISMES = ' + J(Object.assign({}, json('aventura/chismes.json'), {nota: undefined})) + ';\nGame.LECTURAS = ' + J(Object.assign({}, json('aventura/lecturas.json'), {nota: undefined})) + ';\nGame.COSTURA = ' + J(Object.assign({}, json('aventura/costura.json'), {nota: undefined})) + ';\nGame.FICHAS = ' + J(Object.assign({}, json('aventura/fichas.json'), {nota: undefined})) + ';\nGame.REPARTO = ' + J(require('./reparto.js').paraJuego(json('aventura/reparto.json'))) + ';\nGame.conGuia(Game.NPCS); Game.conGuia(Game.HITOS); Game.conGuia(Game.VOCES); Game.conGuia(Game.BAZAR); Game.conGuia(Game.FICHAS); Game.conGuia(Game.CHISMES); Game.conGuia(Game.LECTURAS);\n', 'utf8');
	fs.writeFileSync(path.join(RAIZ, 'js/datos/escenas.js'), CAB + lista('Game.ESCENAS', r.esc) + 'Game.conGuia(Game.ESCENAS);\n', 'utf8');
}
module.exports = {construir, compilar, contexto, recorrer, tapados, nombresAdelantados};

if (require.main === module) {
	const arg = process.argv.slice(2), comprobar = arg[0] === '--comprobar', r = construir(comprobar ? arg.slice(1) : null);
	if (r.err.length) { console.log(r.err.slice(0, 60).join('\n') + '\n' + r.err.length + ' errores: no se generó nada'); process.exit(1); }
	if (!comprobar) escribir(r);
	console.log('Escenas: ' + Object.keys(r.esc).length + ' correctas' + (comprobar ? ' (sin escribir)' : '; js/datos/escenas.js y js/datos/npcs.js generados'));
}
