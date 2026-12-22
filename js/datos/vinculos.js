"use strict";

/* VÍNCULOS en uso: qué criatura lleva cada carta y qué habilidad tiene la criatura (carta -> criatura -> habilidad).
 * ESTE ARCHIVO SE EDITA A MANO: es la lista de lo que ya entró en el juego. Tras cambiarlo, `npm run vinculos` trae de la base
 * TRIKA (solo lectura) los datos de esas criaturas y habilidades y escribe js/datos/criaturas.js y js/datos/habilidades.js.
 *
 * Cada línea: {"carta": id de CAR_Deck, "criatura": id de CAR_Criaturas, "habilidad": id de CAR_Habilidad}
 * Reglas (js/motor/vinculos.js; DICCIONARIO_DATOS.md): nada se repite, los tres son obligatorios y la criatura tiene el mismo
 * nivel y elemento que la carta. Una carta sin vínculo se llama «Carta N» y usa la imagen por defecto.
 */
Game.VINCULOS = [
];
