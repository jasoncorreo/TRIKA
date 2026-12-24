# Diccionario de datos de TRIKA

Definido por el usuario y contrastado con la base `TRIKA` (SQL Server) el 22-dic-2026.
La base es la **fuente de insumos y se usa en solo lectura**; se trabaja en los archivos del juego.
Las notas marcadas con ▸ son comprobaciones hechas contra la base, no definiciones del usuario.

## 1. Lógica

```
CARTA  1 ── 1  CRIATURA  1 ── 1  HABILIDAD
```

- Cada carta, cada criatura y cada habilidad es única. Una carta tiene una criatura; una criatura tiene una habilidad.
- La habilidad es **de la criatura**; la carta la recibe por medio de ella.
- La carta se llama como su criatura.
- No se usan todas las cartas, criaturas ni habilidades: se incorporan poco a poco.

**Un vínculo es válido si:**

1. La carta, la criatura y la habilidad existen.
2. `criatura.Elemento = carta.Elemento` y `criatura.Lvl = carta.Lvl`.
3. La carta no tiene otra criatura, y la habilidad no la usa otra criatura.
4. Con habilidad, la criatura está completa. Mientras no la tenga, su carta ya muestra nombre e imagen y la habilidad queda pendiente.

## 2. Tablas en uso

### CAR_Deck — cartas (10 000; se genera una sola vez, es la base del juego)

| Campo | Significado | En `js/datos/cartas.js` |
|---|---|---|
| ID | Identificador, 1 a 10 000 (todas las combinaciones de A, B, C y D) | `id` |
| ValA, ValB, ValC, ValD | Valor superior, derecho, inferior e izquierdo, 1 a 10 (el 10 se muestra «X») | `ranks` |
| Valores | Los cuatro valores juntos, en sentido horario desde arriba ▸ en la base el 10 sigue escrito «A» | — |
| Total | Suma de los cuatro valores | — |
| Mana | Parte entera de Total / 4 | se calcula al cargar |
| Nombre | Sin uso: la carta se llama como su criatura | `name` («Carta N» si no tiene criatura) |
| MAXI, MINI | Valor máximo y mínimo | — |
| Elemento | 0 neutral, 1 a 8 (CAR_Elemento); lo asigna el script generador | `element` |
| Lvl | Nivel, 1 a 5; lo asigna el script generador | `level` |
| NoSet | Set, 1 a 100 (100 cartas cada uno, con las proporciones del total) | `set` |
| Criatura | Id de la criatura asignada | `criatura` (se pone al cargar) |
| Rareza | 1 a 7, según patrón y simetría (CAR_DeckRareza) | `rarity` |
| PatternType | Tipo de patrón; determina la rareza | — |
| SymmetryIndex, Entropy, Categoria, PuntuacionFinal, Gauss | Auxiliares de los scripts generadores | — |

### CAR_Criaturas — criaturas (▸ 755)

| Campo | Significado |
|---|---|
| idCriatura | Identificador único ▸ es también el número de su imagen, `img/cards/<id>-<Nombre>.png` |
| Nombre | Nombre único (lo impide la propia tabla: `UQ_CAR_Criaturas_Nombre`; máximo 100 caracteres) |
| Descrip | Descripción de la criatura |
| TipoCriatura | Id de CAR_CriaturaTipo |
| Elemento | Id de CAR_Elemento; igual al **elemento** de la carta asignada |
| Lvl | Nivel; igual al nivel de la carta asignada |
| IDHabilidad | Id de la habilidad asignada; no se repite; vacío o 0 = pendiente |

### CAR_CriaturaTipo y CAR_CriaturaGrupo — clasificación de criaturas

- **CAR_CriaturaTipo:** `idTipo`, `Nombre`, `NombreIng` (tipos de D&D), `Descrip` (cómo clasificar), `Ejemplo`, `Grupo`.
- **CAR_CriaturaGrupo:** `idGrupoCriatura`, `DescripGrupo` (grupos de D&D).

| Grupo | Tipos |
|---|---|
| 1 Mundanos | 2 Bestia, 8 Gigante, 9 Humanoide, 13 Planta |
| 2 Extraplanares | 1 Aberración, 3 Celestial, 6 Elemental, 7 Féérico, 12 Infernal |
| 3 Antinaturales/Arcanos | 4 Constructo, 5 Dragón, 10 Monstruosidad, 11 Limo, 14 No-muerto |
| 0 N/A | 15 Otro |

### CAR_Elemento — elementos de cartas, criaturas y tablero

`id`, `Descrip` (nombre), `Imagen` (sin uso ▸ guarda 8 PNG), `Det` (nombre en inglés, sin uso).
0 Neutral, 1 Fuego, 2 Agua, 3 Tierra, 4 Rayo, 5 Hielo, 6 Viento, 7 Veneno, 8 Bosque.

### CAR_Habilidad — habilidades (▸ 882)

| Campo | Significado | En la carta del juego |
|---|---|---|
| ID | Identificador | — |
| Tipo | Id de CAR_HTipo; orientativo | — |
| Activa | Id del activador (CAR_HActiva) | `activa` |
| Detalle | Descripción de la habilidad ▸ guarda solo el efecto, sin el activador | parte de `hability` |
| Turnos | Turnos que dura activa, si depende de turnos (0 = no depende) | `turnos` |
| Notas | Ideas de uso para el diseñador | — |
| Func | Sin uso; reservado ▸ 21 habilidades tienen 1 | — |
| Nivel | Nivel recomendado; orientativo, sin uso | — |
| PremioCastigo | Efecto positivo o negativo; orientativo, sin uso | — |

**Texto en pantalla y en el arte:** `CAR_HActiva.Descrip` + «; » + `CAR_Habilidad.Detalle`.

### CAR_HActiva — activadores

`id`, `Descrip` (texto del activador), `Detalle` (cuándo se activa). Siempre se muestra un mensaje de activación en el tablero.

| id | Activador | Cuándo |
|---|---|---|
| 1 | Al colocar esta carta en el tablero | De inmediato, al colocarla |
| 2 | Al sacrificar esta carta | Al llevarla al área de sacrificios; después queda desterrada |
| 3 | Cuando esta carta se retira del tablero | Al ir al cementerio al resolverse una jugada: línea, tablero lleno u otra habilidad |
| 4 | Mientras esta carta esté en el tablero | Efecto continuo; se revisa en cada acción (colocar, sacrificar, ejecutar otra habilidad) |
| 5 | Si esta carta está en tu mano | Pasiva, sin activador del sistema; el jugador puede usarla a voluntad para anular eventos o condiciones |
| 6 | Para invocar esta carta | Requisito para colocarla; el sistema comprueba si se cumple |
| 7 | Si esta carta revive y vuelve al tablero | Al colocarla por segunda vez; el sistema cuenta los usos. No aplica si se sacrifica en el segundo uso |
| 8 | Si esta carta está en el cementerio | Mientras esté en tu cementerio; para mazos de zombis o de reciclaje |

### CAR_HTipo — tipos de habilidad (orientativo)

`id`, `Descrip`, `Imagen` (sin uso), `Detalle`.
1 Turnos, 2 Bloqueo, 3 Maná, 4 Cartas, 5 Exilio, 6 Resurrección, 7 Suerte, 8 Elección, 9 Ver, 10 Vida, 11 Elemental.

### CAR_DeckRareza — rarezas

`id`, `Det` (nombre), `Cant` (cartas en las 10 000), `Porc` (porcentaje). ▸ Las cantidades coinciden con CAR_Deck.

| id | Rareza | Patrón | Cartas |
|---|---|---|---|
| 1 | Común | Todos distintos | 5040 |
| 2 | Poco común | Diagonales | 2880 |
| 3 | Infrecuente | Horizontal / vertical | 1440 |
| 4 | Rara | Triples | 360 |
| 5 | Muy rara | Pares diagonales | 180 |
| 6 | Híper rara | Cruz | 90 |
| 7 | Legendaria | Simetría perfecta | 10 |

## 3. Tablas sin uso

- **CAR_DeckAsignado:** experimental (sets de 100 cartas). `CodHabilidad` no debe usarse: la habilidad es de la criatura.
- **TEMP_CAR_Deck:** EN USO en el juego desde el 22-dic-2026: los 100 mazos hechos (uno por set, 60 cartas, 300 de maná como máximo). `ID` = carta, `Mazo` = set. `npm run mazos` los marca en `js/datos/cartas.js` (`"mazo": 1`).
  ▸ En la base, `ID` es el id de la **carta** y `Mazo` el set del que sale el sub-mazo.
- **CAR_Criaturas_2:** vacía desde el 24-dic-2026 (decisión del usuario). Sus 2065 criaturas pasaron a `CAR_Criaturas`, que desde ese día lleva los ids corridos, del 1 al 2820.
- **CAR_Log**, **CAR_Sensores** y **CAR_Set** (creación automatizada de cartas).

## 4. Diferencias entre la base y el juego (22-dic-2026)

1. **Vínculos asignados:** desde el 24-dic-2026 las 2820 criaturas tienen carta: 28 sets completos de 100 y 20 cartas sueltas (`ASIGNACION_MAZOS.md`). Solo las criaturas 1-755 tienen imagen. Ninguna tiene habilidad (`IDHabilidad` vacío).
2. **El vínculo carta-criatura está solo en `CAR_Deck.Criatura`** (0 = sin criatura). `CAR_Criaturas.IDCarta` se eliminó el 24-dic-2026.
3. **Habilidades de prueba:** las cartas 1433, 3232 y 4112 tienen una habilidad sin criatura (las usa la lección 19 de Aprender).
4. **`tools/creadores/criaturas.js`** (creador de criaturas) es una copia de la base que renueva `npm run base`. Antes de «Exportar SQL», ejecuta `npm run base` para no devolver a la base datos viejos.

## 5. En el juego

La base manda; nada de esto se escribe a mano.

1. Cambia la base (criatura, `CAR_Deck.Criatura` o `IDHabilidad`).
2. `npm run base` lo trae al juego local: `js/datos/criaturas.js` y `js/datos/habilidades.js`. `npm run compilar` también lo hace.
3. Se publica en GitHub.
4. `npm run consistencia` dice si la base, el juego local y el publicado son iguales.

`js/motor/vinculos.js` comprueba las reglas de la sección 1 y pone en la carta el nombre, la imagen y la habilidad.
