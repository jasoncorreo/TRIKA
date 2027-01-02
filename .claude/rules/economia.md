---
paths:
  - "aventura/economia.json"
  - "aventura/bazar.json"
  - "aventura/medallas.json"
  - "aventura/encargos.json"
  - "aventura/costura.json"
  - "aventura/reparto.json"
  - "js/juego/economia.js"
  - "js/juego/bazar.js"
  - "js/juego/medallas.js"
  - "js/juego/actividades.js"
  - "js/juego/torneo.js"
  - "js/juego/costura.js"
  - "js/juego/mercaderes.js"
  - "js/interfaz/tienda.js"
  - "js/interfaz/mochila.js"
  - "js/interfaz/premios.js"
  - "js/interfaz/codice_ui.js"
  - "js/interfaz/torneo_ui.js"
  - "js/grafica/adornos.js"
---

# Economía, tiendas, adornos, medallas y Copa

- **Bazar y Mochila** (pedido del usuario, 30-dic-2026): `aventura/bazar.json` → `Game.BAZAR`, `js/juego/bazar.js` (`Game.Bazar`), `js/interfaz/mochila.js`. Billetes de tren, barco y barco volador, mapas del tesoro, llaves, adornos y una vitrina con una sola carta Muy rara (única excepción a «se vende hasta Rara»). Los **adornos** (`js/grafica/adornos.js`, `trika.adornos`) solo cambian el dibujo, valen en todos los modos y se pueden apagar; por defecto todo queda como siempre. La historia nunca exige comprar. Precios de billetes, mapas del tesoro, fundas, tableros y álbumes confirmados por el usuario (1-ene-2027: «Sí, déjalos así»); los demás (bordes, accesorios, llaves, vitrina), provisionales. Los objetos van pintados en `img/aventura/objetos/<id>.webp` (`Game.MochilaUI.OBJETOS`). Prueba `test/prueba_bazar.js`. Detalle en `docs/AVENTURA.md`.
- **Dorso oficial y fundas pintadas** (decisión del usuario, 1-ene-2027): `img/card-back.png` es el dorso que entregó Yei (su logo en bronce sobre azul noche); no se genera ni se cambia. Fuera el nudo de tres pétalos: solo queda en las «Fundas antiguas», el dorso anterior, que Yei pidió conservar a la venta. Las fundas pintadas van en `img/aventura/fundas/<id>.webp` y en `PINTADAS` (`js/grafica/adornos.js`): una por elemento, el emblema violeta, la de niebla y oro (el dorso de la Historia) y cuatro de lujo, más caras. Precios confirmados (1-ene-2027). Originales en `tools/arte/originales/aprobados/dorsos/`. Detalle en `docs/AVENTURA.md`.
- **Medallas, vitrina y cosméticos pintados** (pedido del usuario, 1-ene-2027): hitos de la Historia en `aventura/medallas.json` → `Game.Medallas` (`js/juego/medallas.js`, `v.medallas`), de bronce a oro; solo se ganan, **nunca se venden** ni dan ventaja, y nunca se dice cuántas hay ni cuánto falta. Lo que se vende es el mueble (adornos `vitrina` y `medallero`), las cubiertas del Álbum y los tableros, que son lo más caro de diario. Pinturas en `img/aventura/{albumes,tableros,muebles}/<id>.webp` y en `PINTADAS`. Precios de cubiertas y tableros, confirmados (1-ene-2027); los de los muebles, provisionales. Al ganar una suena su metal; si llegan varias, solo el más alto (`Game.Medallas.sonido`). Prueba `test/prueba_medallas.js`. Detalle en `docs/AVENTURA.md`.
- **Álbum que se amplía** (pedido del usuario, 30-dic-2026): el Álbum empieza sencillo y sus funciones se compran con coronas (`album` en `aventura/bazar.json`; `Game.Bazar`, `Game.Album.espacio/utiles`, `Game.AlbumUI.tiene`). Lo necesario para jugar nunca se esconde. Una carta sin sitio queda en depósito: nunca se pierde. Quien ya jugaba no pierde cartas ni mazos. **Álbumes de personajes (cap. 2) y de Mentores (cap. 3)**: `aventura/fichas.json` → `Game.Fichas`; nadie sale antes de conocerlo, nunca se dicen totales y una ficha solo cuenta lo que ya contó una escena. Precios provisionales. Prueba `test/prueba_ampliaciones.js`. Detalle en `docs/AVENTURA.md`.
- **Copa de la Campana: torneo de 16** (reglas de Yei, 30-dic-2026): `js/juego/torneo.js` (`Game.Torneo`), `js/interfaz/torneo_ui.js`, bloque `torneo` en `aventura/economia.json`. Eliminación directa, cuadro sorteado en cada inscripción, Isaura siempre en la final, rondas al mejor de tres; quien pierde una ronda queda fuera, espera y paga otra vez. Es opcional y no cambia la historia ni las reglas del juego de cartas. No se enseñan los Mentores de los 14 participantes. Cuota (60 Cr) y premio (600 Cr) confirmados (1-ene-2027); espera y carta, provisionales. Los quince rivales tienen cara de derrota (`<id>_tristeza.webp`). Prueba `test/prueba_torneo.js`. Detalle en `docs/AVENTURA.md`.
- **Cartas de acceso limitado** (decisión del usuario, 31-dic-2026): de Rara en adelante, solo para premios: ningún rival las lleva. El premio normal es Infrecuente y, en raros casos, Rara. Qué cartas, dibujos y nombres pasan lo decide el usuario en la página privada `tools/aventura/cartas.html` (`node tools/aventura/cartas.js`).
- **Pasajes, Penny y Monty** (pedido del usuario, 31-dic-2026): `pasajes` en `aventura/economia.json`, `Game.Economia.pasaje/rescate`; Penny Fairweather vende todos los billetes; las tiendas compran adornos y trastos (`Game.Bazar.vendibles`), nunca nada esencial; Monty Flick sale una sola vez y su bolsa (`v.bolsa`) solo paga el pasaje. Precios confirmados (1-ene-2027); los dos retratos son diseños del usuario. Prueba `test/prueba_pasajes.js`. Detalle en `docs/AVENTURA.md`.
- **Economía de la Aventura, fase 1** (documento de Yei, 26-dic-2026): perder cuesta coronas pero nunca hay deuda; duelos con garantía, primer viaje de pago solo a destinos opcionales y trabajos de recuperación. **La historia solo pide un pasaje, el de Ferrum (15 Cr), y nadie puede quedar atascado por dinero** (Yei, 31-dic-2026; cambia la regla anterior de «nunca exige pagar»); el dinero no compra fama ni poder. Números de la fase 1 confirmados (26-dic-2026). **Fases 2 y 3** (`js/juego/actividades.js`): torneo, expediciones, tablón con acertijos y Códice, que es una pantalla aparte del Álbum y nunca dice cuántas piezas hay. **Sin cofres ni azar comprado; lo de mérito (copa, títulos, insignia) nunca se vende** (decisiones de Yei). Sin hacer: información y servicios, sede y relaciones, proyectos. **Las coronas, los personajes y todo lo demás de la economía solo existen en la Aventura** (Yei, 26-dic-2026): el modo libre (Versus, dos jugadores y red) no gana ni gasta nada. Detalle en `docs/AVENTURA.md`.
