// DOM falso y reloj virtual para probar la vista del «Modo básico» en Node. Lo usa prueba_basico_partida.js.
// Solo lo que usa basico/js: createElement, appendChild, removeChild, firstChild, className, textContent, style, addEventListener.
// innerHTML lanza: la vista no debe usarlo. El tiempo es virtual: setTimeout y requestAnimationFrame van a una cola.
'use strict';

function Nodo(tag) {
	this.tagName = tag.toUpperCase();
	this.children = [];
	this.parentNode = null;
	this.className = '';
	this.style = {};
	this.attrs = {};
	this.oyentes = {};
	this.disabled = false;
	this.scrollLeft = 0;
	this.clientWidth = 0;
	this._texto = '';
}
Nodo.prototype.appendChild = function(n) {
	if (n.parentNode) n.parentNode.removeChild(n);
	n.parentNode = this;
	this.children.push(n);
	return n;
};
Nodo.prototype.removeChild = function(n) {
	const i = this.children.indexOf(n);
	if (i < 0) throw new Error('removeChild: no es hijo');
	this.children.splice(i, 1);
	n.parentNode = null;
	return n;
};
Object.defineProperty(Nodo.prototype, 'firstChild', {get() { return this.children[0] || null; }});
Object.defineProperty(Nodo.prototype, 'textContent', {
	get() { return this._texto + this.children.map(c => c.textContent).join(''); },
	set(v) { this.children.forEach(c => { c.parentNode = null; }); this.children = []; this._texto = String(v); }
});
Object.defineProperty(Nodo.prototype, 'innerHTML', {set() { throw new Error('la vista no debe usar innerHTML'); }, get() { throw new Error('innerHTML'); }});
Nodo.prototype.setAttribute = function(k, v) { this.attrs[k] = String(v); };
Nodo.prototype.addEventListener = function(tipo, fn) { (this.oyentes[tipo] = this.oyentes[tipo] || []).push(fn); };
Nodo.prototype.emitir = function(tipo) { (this.oyentes[tipo] || []).slice().forEach(fn => fn.call(this, {target: this, preventDefault() {}, stopPropagation() {}})); };
Nodo.prototype.click = function() { this.emitir('click'); };
Nodo.prototype.tiene = function(c) { return (' ' + this.className + ' ').indexOf(' ' + c + ' ') >= 0; };
/** Todos los descendientes (y él) que cumplen. */
Nodo.prototype.todos = function(fn, out) {
	out = out || [];
	if (fn(this)) out.push(this);
	for (const c of this.children) c.todos(fn, out);
	return out;
};
Nodo.prototype.porClase = function(c) { return this.todos(n => n.tiene(c)); };
Nodo.prototype.uno = function(c) { return this.porClase(c)[0]; };

function crear() {
	const reloj = {t: 0, cola: [], n: 0, intervalos: 0};
	const poner = (fn, ms) => { const id = ++reloj.n; reloj.cola.push({id, t: reloj.t + (ms || 0), fn}); return id; };
	const quitar = id => { reloj.cola = reloj.cola.filter(x => x.id !== id); };
	/** Ejecuta el siguiente temporizador pendiente. @return false si no queda ninguno */
	reloj.paso = () => {
		if (!reloj.cola.length) return false;
		let k = 0;
		for (let i = 1; i < reloj.cola.length; i++)
			if (reloj.cola[i].t < reloj.cola[k].t || (reloj.cola[i].t === reloj.cola[k].t && reloj.cola[i].id < reloj.cola[k].id)) k = i;
		const x = reloj.cola.splice(k, 1)[0];
		reloj.t = Math.max(reloj.t, x.t);
		x.fn(reloj.t);
		return true;
	};

	const body = new Nodo('body'), app = new Nodo('div');
	app.attrs.id = 'app';
	body.appendChild(app);
	const document = {
		body, documentElement: new Nodo('html'),
		createElement: tag => new Nodo(tag),
		getElementById: id => body.todos(n => n.attrs.id === id)[0] || null
	};
	const globales = {
		document, innerWidth: 1280, innerHeight: 752, location: {search: '', href: ''},
		setTimeout: poner, clearTimeout: quitar,
		setInterval: () => { reloj.intervalos++; return 0; }, clearInterval: () => {},
		requestAnimationFrame: fn => poner(fn, 16), cancelAnimationFrame: quitar
	};
	// ilustraciones y sonido (js/imagenes.js, js/sonido.js): la imagen «llega» por la cola virtual; el audio no suena
	globales.Image = function() {
		const img = this;
		Object.defineProperty(img, 'src', {set(v) { if (v) poner(() => { if (img.onload) img.onload(); }, 5); }, get() { return ''; }});
	};
	globales.Audio = function() { this.play = () => {}; this.pause = () => {}; this.load = () => {}; this.removeAttribute = () => {}; };
	return {document, app, body, reloj, globales};
}

module.exports = {crear, Nodo};
