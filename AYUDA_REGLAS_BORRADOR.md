# Ayuda de reglas y bonos — BORRADOR para revisión de Yei

> Borrador (21-dic-2026), generado con los valores por defecto. Es el mismo texto de la pantalla «Reglas y bonos» del juego. No es el reglamento oficial.

## Objetivo: cómo se gana y se pierde

Gana quien deja al rival sin vida. Estas son las formas de ganar y de perder:

Cada jugador empieza con **20 de vida** y **20 de maná**.

**Ganas**

- Gana quien deja a su rival en **0 de vida**.
- **Tríada Perfecta**: cada línea que formas enciende el marcador de su dirección (horizontal, vertical, diagonal). Si el rival forma una línea, se te apagan los tres. Si al terminar tu jugada tienes los tres encendidos, ganas al instante.
- **Conquista de Nexos**: si al terminar tu jugada tienes una carta de tu color en cada una de las 4 casillas Nexo (las esquinas), ganas al instante.

**Pierdes**

- Te quedas sin vida (0 o menos).
- Al colocar una carta, tu maná queda en 0 o menos: pierdes en el acto, aunque esa jugada fuera ganadora.
- Te quedas **sin jugadas**: al empezar tu turno no puedes colocar ninguna carta (ni sacrificando de la mano ni exhumando). Tener la mano vacía no es derrota por sí sola.
- Debes robar al empezar tu turno y tu mazo está vacío.

Si los dos quedan en 0 de vida a la vez, es empate.

## El turno

- **Subasta de inicio.** Con tu mano inicial de 7 cartas a la vista, cada jugador ofrece en secreto de 0 a 6 cartas de su mano. Solo se revela cuántas. Empieza quien ofrece más y sus cartas ofrecidas van al Destierro boca arriba (sin dar maná ni activar habilidades); el otro recupera las suyas sin mostrarlas. En empate (también 0 contra 0) se sortea y solo el ganador del sorteo destierra. Siempre te queda al menos una carta en la mano.
- **Robar.** Cada jugador roba 1 carta al empezar su turno, salvo en su primer turno. La mano no tiene límite: se roba siempre, y si no puedes robar porque tu mazo está vacío, pierdes.
- **Sacrificar.** Antes de colocar puedes sacrificar de tu mano todas las cartas que quieras: cada una va al Destierro y te da su **coste en maná**. Sacrificar no termina el turno.
- **Exhumar.** También antes de colocar, puedes sacrificar cartas de **tu cementerio**: cada una te da maná igual a su coste y te cuesta **1 de vida**, y va al Destierro sin activar su habilidad. No hay límite por turno.
- **Colocar.** Cada turno colocas **una carta** en una casilla vacía del tablero y **pagas su coste de maná en ese momento**, antes de que se resuelva. Colocar termina tu turno; no se puede pasar.
- **Resolución.** Se pagan el coste, luego se hacen las capturas, después las líneas (o tablero lleno), los bonos y las habilidades, y por último se comprueba si alguien ganó.
- **Protección de la primera carta.** La primera carta de la partida bloquea para el rival las casillas vacías de sus cuatro lados durante su primer turno: no puede colocar ahí. Se marca con un escudo azul.

## Las cartas

- Cada carta tiene **cuatro valores**, uno por lado: arriba, derecha, abajo, izquierda. Van del 1 al 10; el 10 se muestra como **X**.
- El **coste en maná** es la suma de los cuatro valores dividida entre 4, sin decimales. Ese mismo número es lo que te da sacrificarla.
- Tiene un **nivel** de 1 a 5 y puede tener un **elemento** (Fuego, Agua, Tierra, Rayo, Hielo, Viento, Veneno o Bosque) o ser neutral.
- Algunas cartas traen una **habilidad**. En este prototipo se muestran, pero sus efectos aún no se aplican.
- Un mazo legal tiene al menos 33 cartas, ninguna repetida y hasta 300 de maná en total (no hace falta llegar justo: 299 o 250 también valen). Tu mano no tiene límite de cartas.

## Capturar

- Al colocar una carta, se compara cada uno de sus lados con el lado que toca de la carta rival vecina. El **valor mayor gana** y esa carta rival pasa a ser tuya. Un empate no captura.
- Solo se captura por los **lados** (arriba, abajo, izquierda, derecha); las diagonales no cuentan.
- Las capturas de una jugada son simultáneas.
- **Casillas con elemento.** Algunas casillas del tablero tienen un elemento. Si colocas allí una carta del **mismo elemento**, todos sus valores suben **+1** mientras esté en esa casilla; cualquier **otra** carta (incluida una neutral) tiene **−1**. Las casillas sin elemento no cambian nada. Cada partida sortea sus casillas con elemento.
- **Casillas Nexo.** Son las 4 esquinas del tablero (baldosa más clara). **Nunca tienen elemento.** Colocar en una da el bono ¡NEXO! y tener las cuatro de tu color gana la partida.

## Líneas y tablero lleno

- Si **3 o más cartas de un mismo jugador** quedan en línea (horizontal, vertical o diagonal), la línea **sale del tablero** hacia el cementerio y el rival pierde **1 de vida por cada carta** de la línea.
- Una línea normal de 3 cartas, sin nada más, no da maná. El maná extra llega por los bonos.
- Si el **tablero se llena** sin que se forme ninguna línea, salen todas las cartas; cada jugador pierde 1 de vida por cada carta que controlaba, se sortean de nuevo las casillas con elemento y la partida sigue.

## Bonos de maná

Los bonos dan **maná extra** a quien coloca la carta, calculado al resolver su jugada. No dan daño. Quien pierde por maná al pagar no recibe bonos. Varios bonos en una jugada se suman.

| Bono | Cuándo se gana | Valor |
|---|---|---|
| ¡PLUS! | Cartas retiradas del tablero más allá de 3 (suma las líneas) | +1 por carta |
| ¡SUPER! | Cartas capturadas más allá de la primera | +1 por carta |
| ¡PRISMA! / ¡AFINIDAD! / ¡ELEMENTAL! | Línea de cartas todas con elemento: todas distintas / 2 o más iguales / todas iguales (una neutral la anula) | +1 / +2 / +3 por línea |
| ¡DOMINIO! | Captura una carta por su lado X (10): la X debilitada por un elemento cae ante un valor mayor | +1 por carta |
| ¡HUMILLACIÓN! | Captura con un lado de valor impreso 1 | +2 por carta |
| ¡NEXO! | Colocar en una esquina (casilla Nexo, sin elemento) | +1 |
| ¡COMBO! | Por cada tipo de bono de la jugada más allá del primero (los desactivados y el Nexo no cuentan) | +1 por tipo |
| ¡EXHUMAR! | Antes de colocar, sacrificar una o más cartas de tu cementerio (van al Destierro; sin su efecto de sacrificio); cada una cuesta 1 de vida; sin límite | su coste |
| ¡TRÍADA! | Línea cuyas cartas tienen todas el mismo coste de maná | +1 con 3 cartas, +2 con 4, por línea |
| ¡VÍNCULO! | Colocas una carta elemental junto a cartas tuyas del mismo elemento (por los lados; las neutrales no cuentan) | 1 vecina +1, 2 vecinas +2, 3 o más +3 |
| ¡ASEDIO! | Capturas una carta que queda rodeada por los 4 lados por cartas tuyas (el borde del tablero cuenta como lado cerrado) | +2 por carta |
| ¡RACHA! | Formas una línea en turnos tuyos seguidos; se rompe el primer turno que no formas ninguna | +1 el 2.º turno seguido, +2 el 3.º... hasta +5 |
| ¡UMBRAL! | Al exhumar con 7 o más cartas en tu cementerio (se cuenta antes de exhumar) | +1 sobre el maná de Exhumar |
| ¡RETORNO! | Solo quien ganó la subasta de cartas: si forma la primera línea de la partida (antes que el rival), recupera cartas que desterró al pujar, en el orden en que las marcó | 1 carta con una línea de 3, 2 con una de 4, 3 con una de 5… |
| ¡RESILIENCIA! ×2 | Con 5 de vida o menos, los bonos de la jugada se multiplican | Multiplica por 2 el maná de los bonos de la jugada (los multiplicadores se suman entre sí, hasta ×3) |
| ¡VENTAJA! ×2 | Solo quien inicia la partida: en la jugada de su primera línea los bonos se multiplican (una línea de más de 3 cartas, con ¡PLUS!, ya da maná) | Multiplica por 2 el maná de los bonos de la jugada (los multiplicadores se suman entre sí, hasta ×3) |
| ¡ULTRA! ×2 | Una jugada con 3 o más tipos distintos de bono (no cuentan Nexo ni Combo): los bonos de la jugada se multiplican | Multiplica por 2 el maná de los bonos de la jugada (los multiplicadores se suman entre sí, hasta ×3) |

### Desactivados en esta partida

| Bono | Cuándo se gana | Valor |
|---|---|---|
| ¡FURIA! | Quien recibe daño gana maná en el golpe (no si queda sin vida) | +1 por punto de daño |
| ¡BONUS! | Al empezar tu turno, si en el anterior no hiciste ninguna acción de maná (no en el primer turno) | +1 |
