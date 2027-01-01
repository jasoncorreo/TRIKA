// VALIDADOR DEL GRAFO DEL MAPA DE LA AVENTURA (docs/ATLAS.md). Usa las funciones reales del juego; no modifica Game ni guarda nada.
// Uso: node tools/atlas.js   ·   En otro script: require('./atlas.js').validar(G) -> lista de errores ([] = todo bien)
'use strict';
const path = require('path');

const MARGEN = 40;   // px mínimos entre un claro y el centro de un secreto

function validar(G) {
	const errores = [], A = G.Aventura, T = G.Atlas;
	const mal = t => { if (errores.indexOf(t) < 0) errores.push(t); };
	const mapas = T.regiones().map(q => ({q, g: A.grafo(q), nombre: q || 'mundo'}));
	const todos = A.todos(), llaves = Object.keys(G.AVENTURA_LLAVES), hazanas = G.HITOS.map(h => h.id);
	const secreto = id => !!A.nodo(id).abre && !A.nodo(id).capitulo;   // un capítulo que aparece solo (el camino de vuelta) no es un secreto: lo descubre la historia
	const cortes = () => [].concat(...mapas.map(m => T.cortesDe(m.q).map(x => Object.assign({g: m.g}, x))));
	const intenta = (que, f) => { try { f(); } catch (e) { mal('No se pudo comprobar ' + que + ': ' + e.message); } };

	// 1. Referencias y campos
	const existe = (id, donde) => { if (!A.nodo(id)) mal(donde + ' nombra un lugar que no existe: «' + id + '»'); };
	const vistos = [];
	mapas.forEach(({q, g, nombre}) => {
		const aqui = (id, donde) => { if (!Object.prototype.hasOwnProperty.call(g.NODOS, id)) mal(donde + ' nombra un lugar que no está en ese mapa: «' + id + '»'); };
		aqui(g.INICIO, 'INICIO de ' + nombre);
		if (q) { aqui(g.fin, 'fin de ' + nombre); if (!Object.prototype.hasOwnProperty.call(G.AVENTURA.NODOS, g.mundo)) mal('mundo de ' + nombre + ' nombra un lugar que no existe: «' + g.mundo + '»'); }
		Object.keys(g.NODOS).forEach(id => {
			const n = g.NODOS[id];
			if (q && id.indexOf(q + '/') !== 0) mal('El lugar «' + id + '» de ' + nombre + ' no lleva el prefijo «' + q + '/»');
			['requiere', 'muestra', 'sellos'].forEach(c => (n[c] || []).forEach(x => existe(x, id + '.' + c)));
			if (n.lleva) existe(n.lleva, id + '.lleva');
			if (n.region && !G.AVENTURA_REGIONES[n.region]) mal(id + '.region nombra una región que no existe: «' + n.region + '»');
		});
		g.RUTAS.forEach(r => {
			const ruta = 'La ruta ' + r.de + ' - ' + r.a, c = r.corte;
			aqui(r.de, ruta); aqui(r.a, ruta);
			if (!c) return;
			const paso = 'El corte «' + c.id + '»';
			if (!c.id) mal(ruta + ' tiene un corte sin id');
			else if (vistos.indexOf(c.id) >= 0) mal(paso + ' está repetido'); else vistos.push(c.id);
			['nombre', 'texto', 'hecho'].forEach(k => { if (!c[k]) mal(paso + ' no tiene ' + k); });
			if (c.llave) {
				if (!G.AVENTURA_LLAVES[c.llave]) mal(paso + ' pide una llave que no existe: «' + c.llave + '»');
				if (!c.accion) mal(paso + ' tiene llave y no tiene accion');
			} else {
				if (!r.abre) mal(paso + ' no tiene llave ni condición abre: nunca se abre');
				if (!c.pista) mal(paso + ' no tiene llave ni pista');
			}
		});
	});
	llaves.forEach(k => {
		const L = G.AVENTURA_LLAVES[k];
		existe(L.de, 'La llave «' + k + '».de');
		if (!G.CARTAS_HISTORIA[L.carta]) mal('La llave «' + k + '» usa una carta que no está en CARTAS_HISTORIA: «' + L.carta + '»');
	});
	if (errores.length) return errores;   // con referencias rotas, lo demás no se puede recorrer

	// 2. Lugares huérfanos (todas las rutas; al mundo también se llega por `lleva`)
	const atajos = todos.map(id => A.nodo(id).lleva).filter(Boolean);
	mapas.forEach(({q, g, nombre}) => {
		const ok = [g.INICIO].concat(q ? [] : atajos);
		for (let i = 0; i < ok.length; i++) g.RUTAS.forEach(r => {
			const x = r.de === ok[i] ? r.a : r.a === ok[i] ? r.de : '';
			if (x && ok.indexOf(x) < 0) ok.push(x);
		});
		Object.keys(g.NODOS).forEach(id => { if (ok.indexOf(id) < 0) mal('Lugar huérfano en ' + nombre + ': ninguna ruta une «' + id + '» con ' + g.INICIO); });
	});

	// Todo conseguido: superados, hazañas, llaves y pasos
	const completo = () => Object.assign(A.vacio(), {superados: todos.slice(), hitos: hazanas.slice(), llaves: llaves.slice(), pasos: cortes().map(x => x.c.id), mano: 'abierta', mapas: G.BAZAR.mapas.map(x => x.lugar), compras: G.BAZAR.llaves.map(x => x.id)});

	// Condiciones que no se cumplen ni con todo conseguido (las banderas dependen de las escenas: no se juzgan)
	intenta('las condiciones', () => {
		const v = completo(), w = Object.assign(completo(), {mano: 'cerrada'});
		const nunca = (c, donde) => { if (c && JSON.stringify(c).indexOf('bandera:') < 0 && !A.cumple(c, v) && !A.cumple(c, w)) mal(donde + ' tiene una condición abre que nunca se cumple: ' + JSON.stringify(c)); };
		mapas.forEach(({g}) => {
			Object.keys(g.NODOS).forEach(id => nunca(g.NODOS[id].abre, 'El lugar ' + id));
			g.RUTAS.forEach(r => nunca(r.abre, 'La ruta ' + r.de + ' - ' + r.a));
		});
	});

	// 3 y 4. Jugador que solo hace lo obligatorio: sin secretos, opcionales, viajes de pago, pasos con llave ni compras
	intenta('la historia principal', () => {
		const v = A.vacio(), opcional = ['opcional', 'copa', 'expedicion', 'region'];
		let cambia = true;
		while (cambia) {
			cambia = false;
			T.revisar(v);
			todos.forEach(id => {
				const n = A.nodo(id);
				if (v.superados.indexOf(id) >= 0 || secreto(id) || opcional.indexOf(n.tipo) >= 0 || G.ECONOMIA.viajes[id] > 0 || A.estado(id, v) !== 'abierto') return;
				v.superados.push(id);
				cambia = true;
				if (id === 'ferrum/talleres') v.mano = 'abierta';   // en el juego la decide la escena de ese capítulo
			});
			G.HITOS.forEach(h => {
				if (v.hitos.indexOf(h.id) < 0 && /^(victoria|todos)$/.test(h.condicion.tipo) && G.Hitos.cumple(h, v, null, null)) { v.hitos.push(h.id); cambia = true; }
			});
		}
		const sin = todos.filter(id => A.nodo(id).capitulo && !A.superado(id, v));
		sin.forEach(id => mal('Historia principal: no se alcanza «' + id + '» sin llaves, compras ni azar'));
		if (!A.temporada(v)) {
			['ferrum/torre', 'veneno'].forEach(id => { if (!A.hecho(id, v) && sin.indexOf(id) < 0) mal('Historia principal: no se alcanza «' + id + '» (cierre de la temporada) sin llaves, compras ni azar'); });
			if (!errores.length) mal('Historia principal: la temporada no se puede cerrar');
		}
		llaves.forEach(k => { const de = G.AVENTURA_LLAVES[k].de; if (!A.superado(de, v)) mal('La llave «' + k + '» está detrás de una puerta: «' + de + '» no se alcanza sin abrir pasos'); });
	});

	// 5. Cada paso con llave se abre de verdad, una sola vez
	intenta('los pasos con llave', () => cortes().filter(x => x.c.llave).forEach(x => {
		const v = completo();
		v.pasos = [];
		v.hitos = todos.map(id => A.nodo(id).abre).filter(c => typeof c === 'string' && c.indexOf(':') < 0);   // solo las hazañas que descubren lugares, no las que abren rutas
		if (A.rutaAbierta(x.r, v)) return;
		const p = T.paso(x.c.id, v);
		if (!p || !p.listo) return mal('El paso «' + x.c.id + '» no queda listo ni con todas las llaves y todo superado');
		if (!(T.abrirPaso(x.c.id, v) >= 0)) mal('El paso «' + x.c.id + '» no se puede abrir');
		else if (T.abrirPaso(x.c.id, v) !== -1) mal('El paso «' + x.c.id + '» se puede abrir (y cobrar) dos veces');
	}));

	// 6. Sin callejones: con todo abierto se va y se vuelve del INICIO de cada mapa
	intenta('los caminos de ida y vuelta', () => {
		const v = completo();
		mapas.forEach(({g, nombre}) => Object.keys(g.NODOS).forEach(id => {
			if (!A.camino(g.INICIO, id, v)) mal('No hay camino en ' + nombre + ' de ' + g.INICIO + ' a «' + id + '»');
			if (!A.camino(id, g.INICIO, v)) mal('Callejón sin regreso en ' + nombre + ': de «' + id + '» no se vuelve a ' + g.INICIO);
		}));
	});

	// Textos visibles de cortes, llaves y rutas
	const deCortes = [], otros = [];
	cortes().forEach(x => ['nombre', 'texto', 'pista', 'accion', 'hecho'].forEach(k => { if (x.c[k]) deCortes.push(['corte ' + x.c.id + '.' + k, x.c[k]]); }));
	llaves.forEach(k => ['texto', 'falta', 'pista', 'hace'].forEach(c => { if (G.AVENTURA_LLAVES[k][c]) deCortes.push(['llave ' + k + '.' + c, G.AVENTURA_LLAVES[k][c]]); }));
	mapas.forEach(({g}) => g.RUTAS.forEach(r => { if (r.nombre) otros.push(['nombre de la ruta ' + r.de + ' - ' + r.a, r.nombre]); }));
	todos.forEach(id => { const s = A.nodo(id).silueta; if (s) otros.push(['silueta de ' + id, s]); });

	// 7. Secretos filtrados
	const secretos = todos.filter(secreto);
	secretos.forEach(id => {
		const n = A.nodo(id), nombre = n.nombre.toLowerCase();
		deCortes.concat(otros).forEach(([donde, t]) => { if (t.toLowerCase().indexOf(nombre) >= 0) mal('El texto de ' + donde + ' nombra el secreto «' + n.nombre + '»'); });
		if (n.silueta) mal('El secreto «' + id + '» tiene silueta');
		if (n.zona) mal('El secreto «' + id + '» tiene zona');
		todos.forEach(x => { if ((A.nodo(x).muestra || []).indexOf(id) >= 0) mal('«' + x + '» muestra el secreto «' + id + '»'); });
		cortes().forEach(x => { if (x.r.de === id || x.r.a === id) mal('El corte «' + x.c.id + '» une el secreto «' + id + '»'); });
	});
	intenta('los claros', () => mapas.forEach(({q, g}) => {
		const claros = [];
		Object.keys(g.NODOS).filter(id => !secreto(id)).forEach(id => {
			const n = g.NODOS[id];
			claros.push(['el claro de ' + id, n.x, n.y, n.claro || T.CLARO]);
			if (n.zona) (typeof n.zona[0] === 'number' ? [n.zona] : n.zona).forEach(z => claros.push(['una zona de ' + id, z[0], z[1], z[2]]));
		});
		T.cortesDe(q).forEach(x => { const m = T.medio(g, x.r); claros.push(['el claro del paso ' + x.c.id, m.x, m.y, T.CLARO_ABIERTO]); });
		Object.keys(g.NODOS).filter(secreto).forEach(s => claros.forEach(([donde, x, y, r]) => {
			const d = Math.hypot(x - g.NODOS[s].x, y - g.NODOS[s].y) - r;
			if (d < MARGEN) mal('Secreto destapado: ' + donde + ' queda a ' + Math.round(d) + ' px de «' + s + '» (mínimo ' + MARGEN + ')');
		}));
	}));

	// 8. Siluetas que delatan y textos que cuentan
	todos.forEach(id => {
		const n = A.nodo(id), s = (n.silueta || '').toLowerCase();
		(n.nombre.toLowerCase().match(/\p{L}+/gu) || []).forEach(p => { if (p.length > 4 && s.indexOf(p) >= 0) mal('La silueta de ' + id + ' delata su nombre («' + p + '»)'); });
	});
	// «faltan» solo cuenta si va con una cantidad o habla de lugares («Faltan tablas en medio» no dice cuántos quedan)
	const cuenta = /\d|%|por ciento|(dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|varios|muchos|pocos) lugares|faltan\s+(por\b|lugares|un[oa]?\b|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|pocos|muchos)|(te|nos|aún|todavía) faltan/i;
	deCortes.forEach(([donde, t]) => { if (cuenta.test(t)) mal('El texto de ' + donde + ' dice cantidades: «' + t + '»'); });

	return errores;
}

module.exports = {validar};

if (require.main === module) {
	const raiz = path.join(__dirname, '..'), G = require('../test/entorno.js')(raiz).global('Game'), errores = validar(G);
	if (errores.length) { console.log(errores.join('\n')); process.exit(1); }
	const n = G.Atlas.regiones().reduce((s, q) => s + G.Aventura.grafo(q).RUTAS.length, 0);
	console.log('Atlas: ' + G.Aventura.todos().length + ' lugares y ' + n + ' rutas correctos');
	process.exit(0);
}
