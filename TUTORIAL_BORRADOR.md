# Aprender: borrador de las lecciones (para revisión)

Cada lección se juega contra una IA con guion, con cartas y semilla fijas. Los textos salen en un recuadro de guía; el jugador avanza al cumplir cada paso. Al cumplir la meta se desbloquea la siguiente lección (todas siguen disponibles para repetir).

Convenciones: «tú» = jugador azul, abajo. Las cartas del rival se ven invertidas porque su lado de arriba apunta hacia ti.

---

## Lección 1. Colocar y dominar

**Introducción:** En TRIKA cada carta tiene cuatro valores, uno por lado. Cuando colocas una carta junto a una rival, se comparan los lados que se tocan: si el tuyo es mayor, la dominas y pasa a ser tuya.

**Pasos:**
1. Arrastra la carta marcada de tu mano a la casilla marcada. *(Al soltarla, el turno pasa al rival.)*
2. El rival colocó una carta. Mira el lado que te toca: es su valor de abajo.
3. Coloca tu carta marcada al lado de la carta rival, con un valor mayor en el lado que se toca. *(Se ilumina la casilla correcta.)*
4. ¡La dominaste! Cambió a tu color. Un empate no domina.

**Meta:** domina 2 cartas rivales.

**Consejos:** La X vale 10 (como en números romanos). Pasa el cursor sobre cualquier carta para verla ampliada y al derecho. El 6 y el 9 van subrayados para no confundirlos.

---

## Lección 2. Líneas y vida

**Introducción:** Cada jugador empieza con 20 de vida. Si consigues 3 o más cartas de tu color en línea (horizontal, vertical o diagonal), salen del tablero y el rival pierde 1 de vida por cada carta de la línea.

**Pasos:**
1. Tienes dos cartas en fila. Coloca la tercera para completar la línea.
2. La línea salió del tablero y el rival perdió 3 de vida. Las cartas van al cementerio de su dueño.
3. Ahora completa una línea dominando una carta rival: también cuenta, porque ya es de tu color.

**Meta:** deja al rival en 14 de vida o menos.

**Consejos:** Si el tablero se llena sin líneas, se vacía y cada jugador quita 1 de vida al otro por cada carta suya. Gana quien deja al rival en 0.

---

## Lección 3. Maná y sacrificio

**Introducción:** Colocar una carta cuesta maná: su coste es la suma de sus cuatro valores dividida entre 4, sin decimales. Empiezas con 20. Se paga al colocar, y si tu maná queda en 0 o menos, pierdes en el acto.

**Pasos:**
1. Mira tu orbe de maná y el coste de la carta marcada. Colócala y observa cómo baja el maná.
2. Te queda poco maná. Arrastra una carta de tu mano a «Sacrificios»: va al Destierro y te da su coste en maná.
3. Ya puedes pagar la carta grande. Colócala.

**Meta:** coloca una carta de coste 7 o más después de sacrificar.

**Consejos:** Puedes sacrificar todas las cartas que quieras antes de colocar; el turno solo termina al colocar. Si no tienes ninguna jugada posible (ni sacrificando ni exhumando), pierdes por quedarte sin jugadas.

---

## Lección 4. Bonos de maná

**Introducción:** Las buenas jugadas dan maná extra. Cada bono sale con su nombre en el centro de la pantalla y su maná vuela a tu orbe.

**Pasos:**
1. **¡NEXO!** Coloca una carta en una esquina del tablero: las casillas Nexo dan +1.
2. **¡PLUS!** Completa una línea de 4: +1 por cada carta más allá de 3.
3. **¡SUPER!** Coloca la carta marcada donde domine 2 cartas a la vez: +1 por cada carta más allá de la primera.
4. **¡EXHUMAR!** Abre tu cementerio y exhuma una carta: te da su coste en maná y pierdes 1 de vida.

**Meta:** consigue 3 bonos distintos.

**Consejos:** Una línea solo de cartas con elemento da ¡PRISMA! (todos distintos), ¡AFINIDAD! (se repite alguno) o ¡ELEMENTAL! (todos iguales). Varios bonos en la misma jugada suman ¡COMBO!: +1 por cada tipo más allá del primero. Hay bonos raros, como ¡DOMINIO! (dominar una carta por su lado X) y ¡HUMILLACIÓN! (dominar con un 1). La ayuda «Bonos de maná» del menú los explica todos.

---

## Lección 5. Elementos

**Introducción:** Algunas casillas del tablero tienen un elemento (Fuego, Agua, Tierra, Rayo, Hielo, Viento, Veneno o Bosque). Una carta del mismo elemento recibe +1 en sus cuatro valores; cualquier otra carta, incluso una sin elemento, recibe −1. Las esquinas (Nexo) nunca tienen elemento.

**Pasos:**
1. Mira la casilla de Fuego. Coloca allí tu carta de Fuego: sus valores suben 1.
2. El rival colocó una carta neutral en una casilla de Agua: sus valores bajan 1. Aprovéchalo para dominarla.

**Meta:** domina una carta gracias al +1 o al −1 de un elemento.

**Consejos:** Las cartas con un 1 o una X nunca tienen elemento.

---

## Lección 6. Habilidades

**Introducción:** Muchas cartas tienen una habilidad, con un activador que dice cuándo se dispara: al colocarla, al sacrificarla, al dejar el tablero, mientras está en el tablero, en la mano, como condición para invocarla, al revivir o mientras está en el cementerio.

**Pasos:**
1. Pasa el cursor sobre la carta marcada: el recuadro «Habilidad» muestra su texto y su activador.
2. Colócala: su habilidad se activa y queda anotada en el historial (botón del rayo, arriba a la derecha).
3. Los efectos se resuelven en orden de lectura, como en un libro, empezando por la esquina del tablero marcada con un triángulo dorado. Esa esquina se sortea en cada partida y vale para los dos jugadores.

**Meta:** activa una habilidad (el historial se muestra en el paso 3).

**Nota para revisión:** los efectos de las habilidades aún no están programados (el prototipo solo muestra y cuenta los activadores). Esta lección se completará cuando definas las habilidades.


---

## Lección 7. Formas de ganar

(Reglas encendidas en esta lección: conquista de Nexos. La partida acaba con la jugada ganadora y la lección se da por superada.)

**Introducción:** Hasta ahora ganabas dejando a tu rival sin vida. En TRIKA hay más caminos hacia la victoria, y conocerlos te ayuda a atacar y también a defenderte.

**Pasos:**
1. Tu rival pierde si se queda sin vida, si su maná llega a 0 al pagar una carta, si al empezar su turno no puede robar porque su mazo está vacío, si no tiene ninguna jugada posible o si se rinde. Cualquier plan que lo empuje ahí es un plan para ganar. (Entendido)
2. Conquista de Nexos: si al terminar tu jugada las 4 esquinas tienen cartas de tu color, ganas al instante. No importa quién puso la carta: una carta que capturaste también cuenta. Fíjate en el aura de las esquinas: cuantos más Nexos tienes, más rápido late. (Entendido)
3. Coloca la carta marcada en la casilla marcada: dominará la carta roja de la esquina. (texto de práctica, redacción mía)

**Práctica:** tres esquinas azules (1, 4 y 13) y una roja (16) capturable.

**Meta:** captura la última esquina y conquista los 4 Nexos.

**Consejos:** Si tu rival tiene 3 Nexos, protege la cuarta esquina: ocúpala con una carta fuerte o recupera una de las suyas.

---

## Lección 8. La Tríada Perfecta

(Reglas encendidas en esta lección: Tríada Perfecta; empiezas con los marcadores horizontal y vertical ya encendidos.)

**Introducción:** Junto a tu marcador hay tres símbolos: horizontal, vertical y diagonal. Se encienden cuando formas líneas en esa dirección, y una sola jugada puede encender varios. Si los enciendes los tres, ganas.

**Pasos:**
1. Cuidado: si tu rival forma una línea, tus tres marcadores se apagan y empiezas de nuevo. Para defenderte, a veces basta con formar tu propia línea. (Entendido)
2. Coloca la carta marcada en la casilla marcada: completa la diagonal 1-6-11. (texto de práctica, redacción mía)
3. Más adelante conocerás cartas con habilidades especiales: algunas te harán ganar si reúnes ciertas piezas, como unas llaves. Cuando juegues con ellas, piénsalo dos veces antes de sacrificar una pieza: guardarla te acerca a la victoria. (Entendido, se lee después de la victoria)

**Práctica:** diagonal con dos cartas azules (1 y 6); falta la casilla 11.

**Meta:** forma una línea diagonal y completa la Tríada Perfecta.
