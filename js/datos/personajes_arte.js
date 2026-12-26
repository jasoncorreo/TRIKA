// Generado por tools/personajes_arte.js (npm run personajes). No editar a mano.
// {id del NPC: {alto: altura relativa en pantalla, e: expresiones con imagen}}; archivo: img/aventura/personajes/<id>_<expresión>.webp
var Game = Game || {};
Game.PERSONAJES_ARTE = {
	bram_kessel: {"alto":1,"e":["neutral"]}
};
/** Imagen de un NPC con esa expresión; si falta, la neutral; si no tiene ninguna, "". */
Game.personajeArte = function (id, expresion) {
	var a = Game.PERSONAJES_ARTE[id];
	if (!a) return "";
	var e = a.e.indexOf(expresion) >= 0 ? expresion : a.e.indexOf("neutral") >= 0 ? "neutral" : a.e[0];
	return e ? "img/aventura/personajes/" + id + "_" + e + ".webp" : "";
};
