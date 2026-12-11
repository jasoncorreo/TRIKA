// Genera con Canvas (en un Chromium sin ventana) el arte del tablero y la cara de las cartas sin ilustración:
//   img/board-mat.jpg  fondo del tablero (la cuadrícula ocupa el 80 % de la altura, como espera main.js)
//   img/cards/0.png    cara por defecto de las cartas sin ilustración propia (256 x 256, fondo transparente)
//   img/card-back.png  dorso de las cartas (248 x 248)
// OJO: "tablero" reescribe img/board-mat.jpg sin las baldosas Nexo claras: guarda el resultado como img/board-mat-original.jpg y ejecuta después python3 tools/arte/tapete_nexo.py.
// Uso: node tools/arte/generar_arte.js [tablero] [carta] [dorso]   (sin argumentos genera los tres)
// Requiere Playwright (npm i -g playwright). Las medidas de las baldosas deben coincidir con FX.TILE y
// FX.TILE_RADIUS de js/grafica/fx.js (los efectos de cada casilla se recortan a su baldosa).
const path = require('path');
const fs = require('fs');
const {chromium} = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const quiero = process.argv.slice(2);
const todo = quiero.length === 0;

const TILE = 0.93, TILE_RADIUS = 0.06, CELLS = 4;

// --------------------------------------------------------------------------------------------- tablero
function tablero(W, H, CELLS, TILE, TILE_RADIUS) {
	const c = document.createElement('canvas');
	c.width = W; c.height = H;
	const g = c.getContext('2d');
	const GRID = H * 0.8, P = GRID / CELLS, X0 = (W - GRID) / 2, Y0 = (H - GRID) / 2;
	const CX = W / 2, CY = H / 2;
	let seed = 7;
	const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	const rr = (x, y, w, h, r) => {
		g.beginPath();
		g.moveTo(x + r, y);
		g.arcTo(x + w, y, x + w, y + h, r);
		g.arcTo(x + w, y + h, x, y + h, r);
		g.arcTo(x, y + h, x, y, r);
		g.arcTo(x, y, x + w, y, r);
		g.closePath();
	};
	const gold = (a) => `rgba(214, 178, 108, ${a})`;

	// fondo: penumbra violeta con viñeta
	let bg = g.createRadialGradient(CX, CY, H * 0.1, CX, CY, W * 0.62);
	bg.addColorStop(0, '#1d1a2b');
	bg.addColorStop(0.45, '#110f1a');
	bg.addColorStop(1, '#030305');
	g.fillStyle = bg;
	g.fillRect(0, 0, W, H);
	// polvo de estrellas
	for (let i = 0; i < 900; i++) {
		const x = rnd() * W, y = rnd() * H, r = rnd() * 1.6 + 0.3, a = rnd() * 0.35;
		g.fillStyle = `rgba(200, 190, 255, ${a})`;
		g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
	}
	// grano fino
	const grain = g.getImageData(0, 0, W, H), d = grain.data;
	for (let i = 0; i < d.length; i += 4) {
		const n = (rnd() - 0.5) * 9;
		d[i] += n; d[i + 1] += n; d[i + 2] += n;
	}
	g.putImageData(grain, 0, 0);

	// círculos arcanos detrás del tablero
	g.save();
	g.translate(CX, CY);
	const ring = (r, w, a) => { g.strokeStyle = gold(a); g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); };
	ring(GRID * 0.74, 2, 0.16); ring(GRID * 0.76, 1, 0.12); ring(GRID * 0.86, 1.5, 0.08);
	for (let i = 0; i < 120; i++) {
		const a = i / 120 * Math.PI * 2, r1 = GRID * 0.74, r2 = r1 + (i % 5 === 0 ? 26 : 12);
		g.strokeStyle = gold(i % 5 === 0 ? 0.2 : 0.1); g.lineWidth = 1.5;
		g.beginPath(); g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); g.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); g.stroke();
	}
	// tres arcos (TRIKA) cruzando el círculo exterior
	for (let k = 0; k < 3; k++) {
		const a = -Math.PI / 2 + k * Math.PI * 2 / 3;
		g.strokeStyle = gold(0.07); g.lineWidth = 2;
		g.beginPath(); g.arc(Math.cos(a) * GRID * 0.43, Math.sin(a) * GRID * 0.43, GRID * 0.43, 0, Math.PI * 2); g.stroke();
	}
	g.restore();

	// losa del tablero
	const M = P * 0.2, BX = X0 - M, BY = Y0 - M, BW = GRID + M * 2, BR = P * 0.12;
	g.save();
	g.shadowColor = 'rgba(0, 0, 0, 0.85)'; g.shadowBlur = P * 0.5; g.shadowOffsetY = P * 0.06;
	rr(BX, BY, BW, BW, BR);
	let slab = g.createLinearGradient(BX, BY, BX + BW, BY + BW);
	slab.addColorStop(0, '#1f1d27'); slab.addColorStop(0.5, '#15141b'); slab.addColorStop(1, '#0c0b10');
	g.fillStyle = slab; g.fill();
	g.restore();
	// vetas de piedra en la losa
	g.save(); rr(BX, BY, BW, BW, BR); g.clip();
	for (let i = 0; i < 60; i++) {
		let x = BX + rnd() * BW, y = BY + rnd() * BW;
		g.strokeStyle = `rgba(255, 255, 255, ${0.015 + rnd() * 0.02})`; g.lineWidth = 1 + rnd();
		g.beginPath(); g.moveTo(x, y);
		for (let s = 0; s < 6; s++) { x += (rnd() - 0.3) * P * 0.5; y += (rnd() - 0.5) * P * 0.3; g.lineTo(x, y); }
		g.stroke();
	}
	g.restore();
	// marco dorado doble
	let frame = g.createLinearGradient(BX, BY, BX + BW, BY + BW);
	frame.addColorStop(0, '#f3dca0'); frame.addColorStop(0.25, '#9c7838'); frame.addColorStop(0.5, '#e9c98a');
	frame.addColorStop(0.75, '#7d5c28'); frame.addColorStop(1, '#d9b46e');
	g.strokeStyle = frame; g.lineWidth = P * 0.028;
	rr(BX, BY, BW, BW, BR); g.stroke();
	g.lineWidth = P * 0.008; g.globalAlpha = 0.8;
	rr(BX + M * 0.38, BY + M * 0.38, BW - M * 0.76, BW - M * 0.76, BR * 0.6); g.stroke();
	g.globalAlpha = 1;
	// ornamentos en las esquinas y a mitad de cada lado
	const orn = (x, y, rot, big) => {
		g.save(); g.translate(x, y); g.rotate(rot);
		const s = P * (big ? 0.16 : 0.1);
		g.fillStyle = frame; g.strokeStyle = frame; g.lineWidth = P * 0.01;
		g.beginPath(); g.moveTo(0, -s * 0.55); g.lineTo(s * 0.55, 0); g.lineTo(0, s * 0.55); g.lineTo(-s * 0.55, 0); g.closePath(); g.fill();
		g.fillStyle = '#1a1820';
		g.beginPath(); g.moveTo(0, -s * 0.25); g.lineTo(s * 0.25, 0); g.lineTo(0, s * 0.25); g.lineTo(-s * 0.25, 0); g.closePath(); g.fill();
		g.fillStyle = '#c9a25a';
		g.beginPath(); g.arc(0, 0, s * 0.1, 0, Math.PI * 2); g.fill();
		if (big) for (const side of [-1, 1]) {
			g.beginPath(); g.moveTo(side * s * 0.6, 0);
			g.bezierCurveTo(side * s * 1.2, -s * 0.5, side * s * 1.8, s * 0.3, side * s * 2.3, -s * 0.05); g.stroke();
			g.beginPath(); g.arc(side * s * 2.35, -s * 0.05, s * 0.09, 0, Math.PI * 2); g.fill();
		}
		g.restore();
	};
	for (const [x, y, r] of [[BX, BY, Math.PI / 4], [BX + BW, BY, -Math.PI / 4 + Math.PI], [BX, BY + BW, -Math.PI / 4], [BX + BW, BY + BW, Math.PI / 4 + Math.PI]])
		orn(x, y, r, false);
	orn(CX, BY, 0, true); orn(CX, BY + BW, 0, true); orn(BX, CY, Math.PI / 2, true); orn(BX + BW, CY, Math.PI / 2, true);

	// ranuras doradas entre las casillas
	g.strokeStyle = gold(0.12); g.lineWidth = 1.5;
	for (let i = 1; i < CELLS; i++) {
		g.beginPath(); g.moveTo(X0 + i * P, Y0 + P * 0.1); g.lineTo(X0 + i * P, Y0 + GRID - P * 0.1); g.stroke();
		g.beginPath(); g.moveTo(X0 + P * 0.1, Y0 + i * P); g.lineTo(X0 + GRID - P * 0.1, Y0 + i * P); g.stroke();
	}
	for (let i = 1; i < CELLS; i++) for (let j = 1; j < CELLS; j++) {
		const x = X0 + i * P, y = Y0 + j * P, s = P * 0.03;
		g.fillStyle = gold(0.5);
		g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.closePath(); g.fill();
	}

	// baldosas
	const T = P * TILE, R = P * TILE_RADIUS;
	for (let row = 0; row < CELLS; row++) for (let col = 0; col < CELLS; col++) {
		const cx = X0 + (col + 0.5) * P, cy = Y0 + (row + 0.5) * P, x = cx - T / 2, y = cy - T / 2;
		// hundida en la losa: sombra interior
		g.save();
		rr(x, y, T, T, R);
		let tile = g.createLinearGradient(x, y, x + T, y + T);
		tile.addColorStop(0, '#2a2833'); tile.addColorStop(1, '#17161d');
		g.fillStyle = tile; g.fill();
		g.clip();
		let glow = g.createRadialGradient(cx, cy, 0, cx, cy, T * 0.6);
		glow.addColorStop(0, 'rgba(120, 110, 170, 0.10)'); glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
		g.fillStyle = glow; g.fillRect(x, y, T, T);
		// textura de piedra
		for (let i = 0; i < 260; i++) {
			g.fillStyle = rnd() < 0.5 ? 'rgba(255, 255, 255, 0.025)' : 'rgba(0, 0, 0, 0.06)';
			g.beginPath(); g.arc(x + rnd() * T, y + rnd() * T, rnd() * 2.2 + 0.4, 0, Math.PI * 2); g.fill();
		}
		g.shadowColor = 'rgba(0, 0, 0, 0.9)'; g.shadowBlur = P * 0.08; g.shadowOffsetX = P * 0.015; g.shadowOffsetY = P * 0.02;
		g.lineWidth = P * 0.06; g.strokeStyle = 'rgba(0, 0, 0, 0.9)';
		rr(x - P * 0.03, y - P * 0.03, T + P * 0.06, T + P * 0.06, R * 1.4); g.stroke();
		g.restore();
		// bisel: luz arriba a la izquierda, borde dorado fino
		g.save();
		rr(x, y, T, T, R);
		let bevel = g.createLinearGradient(x, y, x + T, y + T);
		bevel.addColorStop(0, gold(0.55)); bevel.addColorStop(0.5, gold(0.18)); bevel.addColorStop(1, gold(0.45));
		g.strokeStyle = bevel; g.lineWidth = P * 0.007; g.stroke();
		g.restore();

		// sello grabado: anillo de runas, rombo y estrella de cuatro puntas (bajo relieve: oscuro + luz desplazada)
		const engrave = (draw) => {
			g.save(); g.translate(1.2, 1.4); g.strokeStyle = 'rgba(255, 235, 200, 0.07)'; g.fillStyle = g.strokeStyle; draw(); g.restore();
			g.save(); g.strokeStyle = 'rgba(0, 0, 0, 0.55)'; g.fillStyle = g.strokeStyle; draw(); g.restore();
		};
		const r1 = P * 0.30, r2 = P * 0.255, r3 = P * 0.13;
		engrave(() => {
			g.lineWidth = P * 0.009;
			g.beginPath(); g.arc(cx, cy, r1, 0, Math.PI * 2); g.stroke();
			g.lineWidth = P * 0.005;
			g.beginPath(); g.arc(cx, cy, r2, 0, Math.PI * 2); g.stroke();
			for (let i = 0; i < 24; i++) {   // marcas de runas entre los dos anillos
				const a = i / 24 * Math.PI * 2, m = (r1 + r2) / 2, s = (r1 - r2) * 0.32;
				g.save(); g.translate(cx + Math.cos(a) * m, cy + Math.sin(a) * m); g.rotate(a);
				g.lineWidth = P * 0.004; g.beginPath();
				if (i % 3 === 0) { g.moveTo(-s, 0); g.lineTo(s, 0); }
				else if (i % 3 === 1) { g.moveTo(-s, -s * 0.6); g.lineTo(0, s * 0.6); g.lineTo(s, -s * 0.6); }
				else { g.arc(0, 0, s * 0.45, 0, Math.PI * 2); }
				g.stroke(); g.restore();
			}
			g.lineWidth = P * 0.006;
			g.beginPath();   // estrella de cuatro puntas
			for (let i = 0; i < 8; i++) {
				const a = i / 8 * Math.PI * 2 - Math.PI / 2, r = (i % 2 === 0) ? r2 * 0.92 : r3 * 0.55;
				const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
				if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
			}
			g.closePath(); g.stroke();
			g.beginPath(); g.arc(cx, cy, r3, 0, Math.PI * 2); g.stroke();
		});
		// pequeñas filigranas doradas en las esquinas de la baldosa
		g.strokeStyle = gold(0.38); g.lineWidth = P * 0.006;
		for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
			const ox = cx - sx * (T / 2 - P * 0.06), oy = cy - sy * (T / 2 - P * 0.06), s = P * 0.08;
			g.beginPath(); g.moveTo(ox, oy + sy * s); g.lineTo(ox, oy); g.lineTo(ox + sx * s, oy); g.stroke();
			g.beginPath(); g.arc(ox + sx * s * 0.35, oy + sy * s * 0.35, P * 0.008, 0, Math.PI * 2); g.fillStyle = gold(0.45); g.fill();
		}
	}
	return c.toDataURL('image/jpeg', 0.9);
}

// --------------------------------------------------------------------------------------------- carta
function carta(S) {
	const c = document.createElement('canvas');
	c.width = c.height = S;
	const g = c.getContext('2d');
	const C = S / 2, k = S / 256;
	// sello de TRIKA: tres arcos entrelazados dentro de un anillo con marcas, y una gema en el centro.
	// Trazos oscuros con un filo claro: se lee igual sobre el azul y el rojo (y sobre la parte clara de arriba).
	const sello = (dark) => {
		g.save();
		g.translate(C, C);
		g.lineCap = 'round'; g.lineJoin = 'round';
		const ink = dark ? 'rgba(14, 14, 32, 0.78)' : 'rgba(255, 255, 255, 0.55)';
		g.strokeStyle = ink; g.fillStyle = ink;
		const R = 76 * k;
		g.lineWidth = 5 * k; g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.stroke();
		g.lineWidth = 2 * k; g.beginPath(); g.arc(0, 0, R - 9 * k, 0, Math.PI * 2); g.stroke();
		for (let i = 0; i < 36; i++) {
			const a = i / 36 * Math.PI * 2, r1 = R - 9 * k, r2 = R - (i % 3 === 0 ? 1 : 5) * k;
			g.lineWidth = (i % 3 === 0 ? 2.5 : 1.4) * k;
			g.beginPath(); g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); g.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); g.stroke();
		}
		// triquetra: tres pétalos en forma de lente (vesica) que nacen del centro, y el círculo que los enlaza
		g.lineWidth = 5 * k;
		const minorArc = (cx, cy, rad, x0, y0, x1, y1) => {
			const a0 = Math.atan2(y0 - cy, x0 - cx), a1 = Math.atan2(y1 - cy, x1 - cx);
			let d = a1 - a0;
			while (d > Math.PI) d -= Math.PI * 2;
			while (d <= -Math.PI) d += Math.PI * 2;
			g.beginPath(); g.arc(cx, cy, rad, a0, a1, d < 0); g.stroke();
		};
		const len = 58 * k, h = len * 0.3;
		for (let i = 0; i < 3; i++) {
			const a = -Math.PI / 2 + i * Math.PI * 2 / 3;
			const px = Math.cos(a) * len, py = Math.sin(a) * len, mx = px / 2, my = py / 2;
			const nx = -Math.sin(a), ny = Math.cos(a), rad = Math.sqrt((len / 2) * (len / 2) + h * h);
			for (const sd of [-1, 1]) minorArc(mx + sd * nx * h, my + sd * ny * h, rad, 0, 0, px, py);
		}
		g.lineWidth = 3.5 * k;
		g.beginPath(); g.arc(0, 0, len * 0.5, 0, Math.PI * 2); g.stroke();
		// triángulo
		g.lineWidth = 2.2 * k;
		g.beginPath();
		for (let i = 0; i < 3; i++) {
			const a = Math.PI / 2 + i * Math.PI * 2 / 3, r = R - 14 * k;
			if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r); else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
		}
		g.closePath(); g.stroke();
		// gema
		g.beginPath(); g.arc(0, 0, 6 * k, 0, Math.PI * 2); g.fill();
		// tres puntos en los vértices del triángulo
		for (let i = 0; i < 3; i++) {
			const a = Math.PI / 2 + i * Math.PI * 2 / 3, r = R - 14 * k;
			g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 4.5 * k, 0, Math.PI * 2); g.fill();
		}
		g.restore();
	};
	// halo suave detrás
	const halo = g.createRadialGradient(C, C, 10 * k, C, C, 95 * k);
	halo.addColorStop(0, 'rgba(255, 255, 255, 0.28)'); halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
	g.fillStyle = halo; g.fillRect(0, 0, S, S);
	g.save(); g.translate(-1.2 * k, -1.2 * k); sello(false); g.restore();   // filo de luz
	g.save(); g.shadowColor = 'rgba(0, 0, 0, 0.35)'; g.shadowBlur = 6 * k; sello(true); g.restore();
	return c.toDataURL('image/png');
}

// --------------------------------------------------------------------------------------------- dorso
// Dorso de las cartas (el mismo para los dos jugadores): fondo índigo con trama de rombos, doble marco dorado
// con cantoneras, y un medallón central con el sello de TRIKA sobre un sol de rayos. Se dibuja al doble y se reduce.
function dorso(OUT) {
	const S = OUT * 2, k = S / 256, C = S / 2;
	const c = document.createElement('canvas');
	c.width = c.height = S;
	const g = c.getContext('2d');
	const gold = g.createLinearGradient(0, 0, S, S);
	gold.addColorStop(0, '#f8e7b4'); gold.addColorStop(0.28, '#b08a44'); gold.addColorStop(0.5, '#f0d595');
	gold.addColorStop(0.74, '#7a5a24'); gold.addColorStop(1, '#e0bd76');
	const rr = (x, y, w, h, r) => {
		g.beginPath(); g.moveTo(x + r, y);
		g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
		g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
	};
	// fondo
	const bg = g.createRadialGradient(C, C, 10 * k, C, C, 190 * k);
	bg.addColorStop(0, '#3a2a78'); bg.addColorStop(0.45, '#1c1648'); bg.addColorStop(1, '#090818');
	g.fillStyle = bg; g.fillRect(0, 0, S, S);
	// trama de rombos
	g.save();
	rr(16 * k, 16 * k, S - 32 * k, S - 32 * k, 12 * k); g.clip();
	g.strokeStyle = 'rgba(150, 130, 255, 0.13)'; g.lineWidth = 1 * k;
	for (let i = -S; i < S * 2; i += 16 * k) {
		g.beginPath(); g.moveTo(i, 0); g.lineTo(i + S, S); g.stroke();
		g.beginPath(); g.moveTo(i, 0); g.lineTo(i - S, S); g.stroke();
	}
	// puntitos dorados en los cruces
	g.fillStyle = 'rgba(240, 210, 140, 0.22)';
	for (let x = 0; x <= S; x += 16 * k) for (let y = 0; y <= S; y += 16 * k) {
		if (((x + y) / (16 * k)) % 2 === 0) { g.beginPath(); g.arc(x, y, 1.1 * k, 0, Math.PI * 2); g.fill(); }
	}
	// viñeta
	const vg = g.createRadialGradient(C, C, 70 * k, C, C, 180 * k);
	vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
	g.fillStyle = vg; g.fillRect(0, 0, S, S);
	g.restore();
	// marco: banda oscura, filete dorado grueso y filete fino
	g.strokeStyle = '#06050f'; g.lineWidth = 16 * k; rr(8 * k, 8 * k, S - 16 * k, S - 16 * k, 16 * k); g.stroke();
	g.strokeStyle = gold; g.lineWidth = 5 * k; rr(11 * k, 11 * k, S - 22 * k, S - 22 * k, 15 * k); g.stroke();
	g.lineWidth = 1.5 * k; rr(21 * k, 21 * k, S - 42 * k, S - 42 * k, 9 * k); g.stroke();
	// cantoneras: abanico y voluta en cada esquina
	for (let q = 0; q < 4; q++) {
		g.save(); g.translate(C, C); g.rotate(q * Math.PI / 2); g.translate(-C, -C);
		const ox = 22 * k, oy = 22 * k;
		g.fillStyle = gold; g.strokeStyle = gold;
		g.beginPath(); g.moveTo(ox, oy); g.lineTo(ox + 40 * k, oy); g.quadraticCurveTo(ox + 14 * k, oy + 14 * k, ox, oy + 40 * k); g.closePath();
		g.globalAlpha = 0.9; g.fill(); g.globalAlpha = 1;
		g.fillStyle = '#17123a';
		g.beginPath(); g.moveTo(ox + 5 * k, oy + 5 * k); g.lineTo(ox + 27 * k, oy + 5 * k); g.quadraticCurveTo(ox + 11 * k, oy + 11 * k, ox + 5 * k, oy + 27 * k); g.closePath(); g.fill();
		g.fillStyle = gold; g.beginPath(); g.arc(ox + 11 * k, oy + 11 * k, 2.6 * k, 0, Math.PI * 2); g.fill();
		g.lineWidth = 1.6 * k; g.lineCap = 'round';
		g.beginPath(); g.moveTo(ox + 42 * k, oy + 4 * k); g.bezierCurveTo(ox + 58 * k, oy + 2 * k, ox + 66 * k, oy + 14 * k, ox + 56 * k, oy + 16 * k); g.stroke();
		g.beginPath(); g.moveTo(ox + 4 * k, oy + 42 * k); g.bezierCurveTo(ox + 2 * k, oy + 58 * k, ox + 14 * k, oy + 66 * k, ox + 16 * k, oy + 56 * k); g.stroke();
		// rombo a mitad del lado de arriba
		g.beginPath(); g.moveTo(C, 15 * k); g.lineTo(C + 7 * k, 22 * k); g.lineTo(C, 29 * k); g.lineTo(C - 7 * k, 22 * k); g.closePath(); g.fill();
		g.fillStyle = '#7fd4ff'; g.beginPath(); g.moveTo(C, 18.5 * k); g.lineTo(C + 3.5 * k, 22 * k); g.lineTo(C, 25.5 * k); g.lineTo(C - 3.5 * k, 22 * k); g.closePath(); g.fill();
		g.restore();
	}
	// sol de rayos detrás del medallón
	g.save(); g.translate(C, C);
	for (let i = 0; i < 24; i++) {
		const a = i / 24 * Math.PI * 2, long = (i % 2 === 0), r1 = 62 * k, r2 = (long ? 92 : 78) * k, w = (long ? 0.055 : 0.04);
		g.fillStyle = long ? 'rgba(240, 212, 148, 0.85)' : 'rgba(240, 212, 148, 0.5)';
		g.beginPath(); g.moveTo(Math.cos(a - w) * r1, Math.sin(a - w) * r1); g.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); g.lineTo(Math.cos(a + w) * r1, Math.sin(a + w) * r1); g.closePath(); g.fill();
	}
	// medallón
	const halo = g.createRadialGradient(0, 0, 10 * k, 0, 0, 70 * k);
	halo.addColorStop(0, 'rgba(140, 110, 255, 0.55)'); halo.addColorStop(1, 'rgba(140, 110, 255, 0)');
	g.fillStyle = halo; g.beginPath(); g.arc(0, 0, 70 * k, 0, Math.PI * 2); g.fill();
	const disc = g.createRadialGradient(-12 * k, -14 * k, 4 * k, 0, 0, 60 * k);
	disc.addColorStop(0, '#4a3aa0'); disc.addColorStop(0.6, '#1d1650'); disc.addColorStop(1, '#0b0920');
	g.fillStyle = disc; g.beginPath(); g.arc(0, 0, 58 * k, 0, Math.PI * 2); g.fill();
	g.strokeStyle = gold; g.lineWidth = 5 * k; g.beginPath(); g.arc(0, 0, 58 * k, 0, Math.PI * 2); g.stroke();
	g.lineWidth = 1.4 * k; g.beginPath(); g.arc(0, 0, 50 * k, 0, Math.PI * 2); g.stroke();
	for (let i = 0; i < 36; i++) {   // perlas entre los dos aros
		const a = i / 36 * Math.PI * 2;
		g.fillStyle = gold; g.beginPath(); g.arc(Math.cos(a) * 54 * k, Math.sin(a) * 54 * k, 1.1 * k, 0, Math.PI * 2); g.fill();
	}
	// sello de TRIKA en oro: tres pétalos entrelazados, el círculo que los enlaza y el triángulo
	g.lineCap = 'round'; g.lineJoin = 'round';
	const minorArc = (cx, cy, rad, x0, y0, x1, y1) => {
		const a0 = Math.atan2(y0 - cy, x0 - cx), a1 = Math.atan2(y1 - cy, x1 - cx);
		let d = a1 - a0;
		while (d > Math.PI) d -= Math.PI * 2;
		while (d <= -Math.PI) d += Math.PI * 2;
		g.beginPath(); g.arc(cx, cy, rad, a0, a1, d < 0); g.stroke();
	};
	const sello = () => {
		const len = 40 * k, h = len * 0.3;
		g.lineWidth = 4 * k;
		for (let i = 0; i < 3; i++) {
			const a = -Math.PI / 2 + i * Math.PI * 2 / 3;
			const px = Math.cos(a) * len, py = Math.sin(a) * len, mx = px / 2, my = py / 2;
			const nx = -Math.sin(a), ny = Math.cos(a), rad = Math.sqrt((len / 2) * (len / 2) + h * h);
			for (const sd of [-1, 1]) minorArc(mx + sd * nx * h, my + sd * ny * h, rad, 0, 0, px, py);
		}
		g.lineWidth = 2.6 * k; g.beginPath(); g.arc(0, 0, len * 0.5, 0, Math.PI * 2); g.stroke();
		g.lineWidth = 1.6 * k; g.beginPath();
		for (let i = 0; i < 3; i++) {
			const a = Math.PI / 2 + i * Math.PI * 2 / 3, r = 44 * k;
			if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r); else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
		}
		g.closePath(); g.stroke();
	};
	g.save(); g.translate(1.5 * k, 2 * k); g.strokeStyle = 'rgba(0, 0, 0, 0.6)'; sello(); g.restore();
	g.strokeStyle = gold; g.shadowColor = 'rgba(255, 220, 140, 0.6)'; g.shadowBlur = 5 * k; sello();
	g.shadowBlur = 0;
	// gema central
	const gem = g.createRadialGradient(-1.5 * k, -1.5 * k, 0, 0, 0, 7 * k);
	gem.addColorStop(0, '#ffffff'); gem.addColorStop(0.4, '#8fe0ff'); gem.addColorStop(1, '#1b5fd0');
	g.fillStyle = gem; g.beginPath(); g.arc(0, 0, 6 * k, 0, Math.PI * 2); g.fill();
	g.strokeStyle = gold; g.lineWidth = 1.4 * k; g.stroke();
	g.restore();
	// reducir a la mitad (suaviza los trazos)
	const o = document.createElement('canvas');
	o.width = o.height = OUT;
	const og = o.getContext('2d');
	og.imageSmoothingQuality = 'high';
	og.drawImage(c, 0, 0, OUT, OUT);
	return o.toDataURL('image/png');
}

(async () => {
	const browser = await chromium.launch();
	const page = await browser.newPage();
	await page.setContent('<html><body></body></html>');
	const save = (file, dataUrl) => {
		fs.writeFileSync(path.join(ROOT, file), Buffer.from(dataUrl.split(',')[1], 'base64'));
		console.log('escrito', file);
	};
	if (todo || quiero.includes('tablero')) {
		const url = await page.evaluate(`(${tablero.toString()})(2880, 1680, ${CELLS}, ${TILE}, ${TILE_RADIUS})`);
		save('img/board-mat.jpg', url);
	}
	if (todo || quiero.includes('carta')) {
		const url = await page.evaluate(`(${carta.toString()})(256)`);
		save('img/cards/0.png', url);
	}
	if (todo || quiero.includes('dorso')) {
		const url = await page.evaluate(`(${dorso.toString()})(248)`);
		save('img/card-back.png', url);
	}
	await browser.close();
})();
