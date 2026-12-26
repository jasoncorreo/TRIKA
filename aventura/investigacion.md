# Investigación para la capa de aventura de TRIKA

Consulta hecha el 25-dic-2026. Los hallazgos resumen la fuente enlazada. Las recomendaciones son propuestas de diseño, no datos verificados. Los nombres de obras ajenas son solo para análisis y no van en el juego.

## a) Novela visual y capa narrativa entre combates

### Hallazgos
- Ren'Py, motor habitual del género, trae guardado, carga, autoguardado, guardado rápido, avance automático y preferencias para saltar texto. https://sources.debian.org/src/renpy/8.3.4%2Bdfsg-6/tutorial/game/tutorial_playing.rpy
- También permite retroceder a un estado anterior, algo que funciona casi como guardar al inicio de cada interacción. https://sources.debian.org/src/renpy/8.0.3%2Bdfsg-1/sphinx/source/save_load_rollback.rst
- El motor puede autoguardar justo antes de una decisión y detener el salto rápido al llegar a ella. https://sources.debian.org/src/renpy/6.17.6-1.1/doc/other.html
- El salto de texto ya leído es la defensa básica contra la repetición en juegos con varias rutas; aun así, repetir tramos muy largos cansa. https://towardstheendsky.blogspot.com/2024/05/the-skip-button-anatomy-of-visual-novels.html
- Inscryption alterna duelos con un mapa de caminos cortos y decisiones para mejorar el mazo. Su primer acto se elogió; los posteriores, que cambian la estructura, se recibieron peor. https://gamespot.com/reviews/inscryption-review-house-of-cards/1900-6417788/
- En ese juego, levantarse de la mesa para resolver acertijos entrega cartas nuevas: explorar alimenta el duelo. https://www.gameinformer.com/review/inscryption/inscryption-review-engraved-secrets
- En Persona 5 los vínculos con personajes dan ventajas de combate. https://www.digitaltrends.com/game-reviews/persona-5-review/
- Algunos jugadores le critican a ese mismo juego diálogo repetitivo y un calendario que daña el ritmo. Es opinión de reseñas de usuarios. https://backloggd.com/u/timrtabor123/review/584030/
- En Fire Emblem: Three Houses, una queja recurrente es el monasterio entre batallas: un centro obligatorio que alarga y diluye. https://www.digitallydownloaded.net/?p=42686
- Otra queja: el primer tramo es casi igual en todas las rutas, lo que pesa al volver a jugar. Es opinión de usuarios. https://www.backloggd.com/reviews/everyone/year/liked/fire-emblem-three-houses/
- En Ace Attorney un problema conocido es que el juego acepte solo una prueba concreta aunque el jugador ya entendió la respuesta. https://GameSpot.com/reviews/the-great-ace-attorney-chronicles-review-no-objections-here/1900-6417704/

### Qué conviene para TRIKA
1. Barra fija con Historial, Auto, Saltar leído, Guardar y Ocultar texto. «Saltar» se detiene en toda decisión.
2. Autoguardado antes de cada decisión mayor y antes de cada duelo. Permitir releer, pero no deshacer una decisión desde el historial.
3. Escenas cortas: como meta propia, de 8 a 15 globos antes del duelo y de 4 a 8 después.
4. En la revancha no se repite la escena: botón directo «Duelo», con la escena disponible en un diario.
5. Guardar banderas explícitas (mano, decisiones, caminos hallados, victorias por rival) en un solo objeto con número de versión, para migrar partidas guardadas.
6. Un pueblo debe ser un menú de 3 o 4 puntos, no un lugar que haya que recorrer obligatoriamente.
7. Que cada escena cambie algo visible: un camino, una carta, el color de Ulu o la forma en que un NPC saluda.

## b) Mapas tipo grafo

### Hallazgos
- En la saga Mario, las salidas secretas abren niveles alternos, atajos o premios opcionales. En Super Mario World, los puntos rojos avisan que ese nivel tiene otra salida. https://www.mariowiki.com/Secret_exit
- Los Star Road conectan cinco puntos del mapa con un mundo secreto y funcionan como red de teletransporte. https://mariowiki.com/Star_Road_(Super_Mario_World)
- En Super Mario Bros. 3, usar un martillo sobre una roca del mapa abre un camino hacia un premio especial. Además, unos enemigos se mueven por el mapa. https://www.giantbomb.com/profile/vookatos/blog/
- Los autores de Shovel Knight: King of Cards decidieron mostrar todos los caminos para que se pudiera planear, con color distinto para los secretos. También acortaron la repetición y añadieron sorpresas en el mapa. https://gamedeveloper.com/design/king-knight-s-map-building-secret-paths
- Slay the Spire revela el mapa de cada acto, con ramas de 1 a 3 entradas y salidas por sala y pisos fijos para tesoro, descanso y jefe. Así equilibra azar y ritmo. https://slaythespire.wiki.gg/wiki/Map_Generation
- Otra guía del mismo juego señala que los caminos no se cruzan y que los combates de élite y descansos no aparecen en los primeros pisos. https://kosgames.com/?p=26769
- La generación cíclica de Unexplored parte de un bucle: dos arcos entre inicio y meta, con candado en uno y llave en el otro; los atajos se insertan dentro del ciclo. https://www.gamedeveloper.com/design/unexplored-s-secret-cyclic-dungeon-generation-
- Un candado puede ser cualquier cosa que frene el avance, y una llave, cualquier cosa que lo permita. Pensarlo como grafo ayuda a diseñar y revisar. https://www.boristhebrave.com/2021/02/27/lock-and-key-dungeons
- Los callejones sin salida molestan cuando son largos y no dan nada; los bucles reducen el regreso tedioso. https://www.moddb.com/games/cogmind/news/map-design
- Un botín al final de un desvío sospechoso enseña al jugador que vale la pena explorar. https://www.g2a.com/news/features/gaming-entries/game-level-design-how-games-nudge-players-in-the-right-direction/

### Qué conviene para TRIKA
1. Romper la rueda: la Arena queda descentrada y los tres Nexos se ubican a distancias distintas del Bosque. Ningún nodo debe tener un «gemelo» por reflejo o giro.
2. Variar el grado de los nodos: el Bosque con 2 salidas, uno o dos cruces con 3 o 4 caminos, y al menos 2 puntas sin salida (ambas con premio).
3. Un bucle grande (una ruta fácil y larga, otra difícil y corta) y uno pequeño al inicio. Atajos que se abren desde el lado lejano.
4. Candados de varios tipos: historia, victorias repetidas, contrarreloj, estilo de victoria y Nexos ganados. Ningún reto opcional debe bloquear la historia.
5. Mostrar los caminos principales; los secretos, con una pista (niebla, una marca, una frase de Ulu). La Isla sin nombre es el único nodo sin silueta.
6. Dificultad en sierra: subir, luego dar un nodo amable (tienda, escena) y subir de nuevo. Veneno, después de la Arena, como pico opcional de historia.
7. Guardar el grafo como datos (nodos, aristas, condición de cada arista) y probar automáticamente que la meta siempre sea alcanzable.
8. Nivel 2 pequeño: Umbra y Ferrum con camino principal, un desvío con premio y un secreto; las demás regiones, 3 a 5 nodos.

## c) Economía

### Hallazgos
- Una economía se entiende por sus fuentes (por donde entra moneda) y sumideros (por donde sale). Si entra mucho más de lo que sale, hay inflación. https://dev.to/hiroshi_takamura_c851fe71/how-to-design-a-game-economy-sources-sinks-loops-and-balance-j05
- Las fuentes deben dar lo suficiente para que comprar siga siendo interesante sin volver pesado el juego. https://machinations.io/articles/what-is-game-economy-inflation-how-to-foresee-it-and-how-to-overcome-it-in-your-game-design
- Hearthstone permite fabricar la carta elegida con polvo, a precio fijo según rareza, y destruir cartas devuelve bastante menos de lo que cuesta crearlas. https://playhearthstone.com/en-gb/news/10245930
- Legends of Runeterra usa fragmentos con precio por rareza y convierte la cuarta copia de cartas comunes o raras en fragmentos; en las superiores entrega otra carta. https://support.riotgames.com/en-us/legends-of-runeterra/gameplay/duplicate-protection-and-shard-conversion-in-legends-of-runeterra
- Ese juego también frena el farmeo: la experiencia por victoria baja después de cierta cantidad diaria y las derrotas repetidas llegan a dar cero. https://wiki.leagueoflegends.com/en-us/LoR:Experience
- Pokémon TCG Pocket suma puntos por cada sobre, canjeables por una carta concreta: una red de seguridad contra la mala suerte. https://gamewith.net/pokemon-tcg-pocket/48555
- La tienda de Marvel Snap, al menos en su diseño de 2023, mostraba una carta que el jugador no tenía, rotaba cada 8 horas y permitía fijarla para ahorrar. https://outof.games/realms/marvel-snap/guides/278-a-guide-to-marvel-snaps-token-shop/
- Slay the Spire vende un surtido limitado, con una carta rebajada y un servicio para quitar cartas que se encarece al comprarlo. https://slaythespire.wiki.gg/wiki/Merchant
- En Pokémon, el premio de cada entrenador depende de su clase y del nivel de su última criatura, y perder puede costar dinero. https://bulbapedia.bulbagarden.net/wiki/Prize_money
- La guía británica para juegos usados por menores pide evaluar el riesgo de premios aleatorios y ofertas de tiempo limitado, evitar la presión por FOMO y favorecer pausas. Trata sobre todo de protección de datos, pero sirve de criterio de diseño. https://ico.org.uk/for-organisations/childrens-code-hub/top-tips-for-games-designers-how-to-comply-with-the-children-s-code
- Desde junio de 2026, PEGI clasifica como mínimo 7 las recompensas diarias, 12 las rachas que castigan al faltar o las ofertas limitadas, y 16 los artículos aleatorios pagados. La última regla es sobre pagos, que TRIKA no tiene. https://www.osborneclarke.com/insights/games-loot-boxes-get-16-plus-age-rating-europe-under-pegi-overhaul

### Qué conviene para TRIKA
1. Tienda sin azar: se ve la carta, su precio y se compra. Nada de sobres ni cofres sorpresa.
2. Nada diario: sin rachas, sin caducidad. Si la tienda rota, que rote por avance (cada N victorias) y con botón «Apartar».
3. Como no hay cartas repetidas, la tienda no ofrece las que ya se tienen y no hace falta convertir duplicados.
4. Pago decreciente por rival: primera victoria, carta fija más 40 nudos; revanchas, 15, luego 10 y después 5 fijos. Se cuenta por rival, sin reloj de calendario, y nunca llega a cero.
5. Perder no quita nudos. Puede dar una pequeña suma (por ejemplo 3) solo en la primera derrota ante cada rival, para que no convenga rendirse.
6. Precios de partida para simular: Común 60, Poco común 90, Infrecuente 140, Rara 220, Muy rara 350, Híper rara 550. Las Legendarias no se venden: se ganan con hitos.
7. Fuentes finitas (primeras victorias, hitos) como ingreso principal y revanchas como ingreso lento. Sumideros adicionales sin poder de juego: reversos, marcos, temas de tablero.
8. Programar una simulación que recorra el mapa y compruebe que un jugador sin repetir duelos puede comprar varias cartas, y que repetir 30 veces un rival fácil no compra lo mejor.

## d) Coleccionables y premios

### Hallazgos
- Los logros que miden qué tan bien se jugó sostienen mejor la motivación que los de simple cumplimiento; conviene una dificultad media y evitar logros burlones. https://www.gamedeveloper.com/design/the-cake-is-not-a-lie-how-to-design-effective-achievements
- Conviene que la mayoría de logros se conozcan de antemano, con pocos sorpresa; avisar en una pausa natural y guardarlos en una lista consultable. https://gamedeveloper.com/design/the-cake-is-not-a-lie-how-to-design-effective-achievements-part-2
- Un estudio en Computers in Human Behavior halló que los logros mejoraron el rendimiento y la persistencia, no el disfrute declarado, y que todo dependía de su diseño. https://ifp.nyu.edu/2019/journal-article-abstracts/s074756321930086x/
- Las recompensas tangibles, esperadas y poco ligadas a la habilidad pueden reducir las ganas propias de jugar (efecto de sobrejustificación). https://gamedeveloper.com/business/reward-fatigue
- Jugar solo para cobrar premios se ha asociado con motivación más externa y apatía, frente a jugar por el juego mismo. https://research-portal.uu.nl/ws/files/140472596/3549489.pdf
- En Super Mario World, dominar las salidas secretas abre mundos enteros: el premio de la destreza es más contenido. https://www.mariowiki.com/Star_World
- Pocket permite canjear por la carta concreta que falta, lo que ayuda a cerrar colecciones. https://bulbapedia.bulbagarden.net/wiki/Pack_point

### Qué conviene para TRIKA
1. El premio principal de un hito es contenido (camino, escena, carta, tema musical en una rocola), y los nudos son secundarios.
2. Sellos de maestría por rival: Victoria, Nexos, Tríada, contrarreloj, con más de 10 de vida. Son visibles y opcionales.
3. Dosificar: algo pequeño casi en cada duelo (nudos, una línea de diálogo), algo mediano cada 3 o 4 (carta, camino) y algo grande al cerrar región.
4. El álbum sigue sus cuatro estados y **nunca** muestra totales, porcentajes ni «faltan N». El avance se expresa con siluetas, páginas descubiertas y frases.
5. Vencer varias veces abre ruta con un número bajo (3, no 20) y con el progreso contado por Ulu en palabras.
6. Títulos según la forma de jugar (por ejemplo «Custodio de las esquinas»), elegibles en el perfil, sin ventaja en las reglas.
7. El contrarreloj es siempre opcional, con opción de desactivar el cronómetro visible, para no presionar a niños; la historia nunca depende de él.

## Números de referencia

| Dato verificado | Valor | Fuente |
|---|---|---|
| Hearthstone, fabricar Común / Rara / Épica / Legendaria | 40 / 100 / 400 / 1600 de polvo | https://hearthstone.wiki.gg/wiki/Arcane_Dust |
| Hearthstone, destruir Común / Rara / Épica / Legendaria | 5 / 20 / 100 / 400 | https://hearthstone.wiki.gg/wiki/Arcane_Dust |
| Hearthstone, antiguo premio por jugar (ya reemplazado) | 10 de oro cada 3 victorias, tope 100 al día | https://hearthstone.wiki.gg/wiki/Gold |
| Legends of Runeterra, Común / Rara / Épica / Campeón | 100 / 300 / 1200 / 3000 fragmentos | https://www.pcgamer.com/uk/Legends-of-runeterra-coins-microtransactions-economy/ |
| Runeterra, primeras victorias PvP del día (bono) | 400, 200 y 100 de experiencia | https://wiki.leagueoflegends.com/en-us/LoR:Experience |
| Runeterra, victorias contra IA | 100 de experiencia las primeras 10; luego 50 | https://wiki.leagueoflegends.com/en-us/LoR:Experience |
| Pocket, puntos por sobre | 5 | https://bulbapedia.bulbagarden.net/wiki/Pack_point |
| Pocket, canje de 1 / 2 / 3 / 4 rombos y corona | 35 / 70 / 150 / 500 y 2500 puntos | https://serebii.net/tcgpocket/boosterpacks.shtml |
| Marvel Snap, precios al lanzar la tienda (2022) por Serie 3 / 4 / 5 | 1000 / 3000 / 6000 fichas; luego cambiaron | https://www.marvel.com/articles/games/marvel-snap-announces-their-next-season-the-power-cosmic |
| Slay the Spire, carta Común / Poco común / Rara | 45–55 / 68–83 / 135–165 de oro | https://slaythespire.wiki.gg/wiki/Merchant |
| Slay the Spire, quitar una carta | 75 de oro, sube 25 por compra | https://slaythespire.wiki.gg/wiki/Merchant |

**Lectura para calibrar (cálculo propio).** La relación entre la carta más cara y la más barata de estas tablas es de 40 veces en Hearthstone, 30 en Runeterra, unas 71 en Pocket (corona) y cerca de 3 en Slay the Spire. TRIKA no vende sobres ni exige copias repetidas, así que una relación cercana a 10 (60 a 550) es un punto de partida razonable. Con 15 nudos por revancha, una Común equivale a 4 revanchas; con 5, a 12.
