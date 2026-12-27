// Generado por tools/personajes_arte.js (npm run personajes). No editar a mano.
// {id del NPC: {alto: altura relativa en pantalla, e: expresiones con imagen}}; archivo: img/aventura/personajes/<id>_<expresión>.webp
var Game = Game || {};
Game.PERSONAJES_ARTE = {
	bram_kessel: {"alto":1,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	brann: {"alto":1.1,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	cirel: {"alto":0.86,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	corvin_dast: {"alto":1.06,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	edda_krell: {"alto":0.96,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	encadenador: {"alto":1.02,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	greta: {"alto":0.97,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	hob_calder: {"alto":1.03,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	invocador_desierto: {"alto":0.98,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	invocador_viento: {"alto":1.02,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	invocadora_tormentas: {"alto":0.98,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	isaura_cobre: {"alto":1.04,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	ivo_sarn: {"alto":1,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	lorne_vey: {"alto":0.98,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	lotte_brenn: {"alto":0.97,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	maestra_odila: {"alto":1.02,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	maren: {"alto":0.97,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	milo: {"alto":0.74,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	nell: {"alto":0.95,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	novato_del_torneo: {"alto":0.95,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	oren: {"alto":1.05,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	otto: {"alto":0.92,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	paso_calculista: {"alto":0.97,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	paso_curioso: {"alto":0.98,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	paso_veterano: {"alto":1.02,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	pyra: {"alto":0.4,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	rhea_vorn: {"alto":0.98,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	tam: {"alto":0.8,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	tesa: {"alto":0.95,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	varek: {"alto":1.06,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]},
	vesna: {"alto":1,"e":["neutral","alegre","enojo","sorpresa","tristeza","duda"]}
};
/** Imagen de un NPC con esa expresión; si falta, la neutral; si no tiene ninguna, "". */
Game.personajeArte = function (id, expresion) {
	var a = Game.PERSONAJES_ARTE[id];
	if (!a) return "";
	var e = a.e.indexOf(expresion) >= 0 ? expresion : a.e.indexOf("neutral") >= 0 ? "neutral" : a.e[0];
	return e ? "img/aventura/personajes/" + id + "_" + e + ".webp" : "";
};
