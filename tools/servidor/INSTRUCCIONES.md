# Hoja central de partidas: instalación (unos 5 pasos, una sola vez)

Lo hace el dueño con su cuenta de Google. Ninguna clave se escribe en el código del juego.

1. Abre el libro «Registros». Las partidas van a la hoja «TRIKA», que debe estar vacía (si no existe, se crea). Las demás no se tocan.
2. **Extensiones → Apps Script**. Si ya hay un programa tuyo, no lo borres: avisa antes de seguir. Si está vacío, pega todo el contenido de `tools/servidor/Codigo.gs` y guarda.
3. Arriba, elige la función **preparar** y pulsa **Ejecutar**. Google pide permiso para usar tus hojas: acéptalo. En el registro sale
   «Clave de lectura: …». Apúntala: es la que pedirá la pantalla Estadísticas. No la publiques.
4. **Implementar → Nueva implementación → Aplicación web**. «Ejecutar como»: **yo**. «Quién tiene acceso»: **cualquier usuario** (la opción
   que no exige cuenta de Google). Copia la dirección que termina en `/exec`.
5. Pon esa dirección en `URL`, en `js/juego/central.js`. Esa dirección sí puede ser pública.

**Comprobar:** al abrir la dirección en una ventana privada debe verse `{"ok":true,"servicio":"TRIKA"}`. Si pide iniciar sesión, el acceso
del paso 4 no es el correcto.

## Uso

- Cada partida terminada es una fila de «TRIKA»: fecha, jugador (un código al azar), modo, rival, quién gana, minutos... La columna
  `datos` lleva la partida entera. No cambies el orden de las columnas. Para dejar de contar una partida, borra su fila.
- Una partida en red ocupa dos filas, una por jugador, con los tiempos de cada uno. Estadísticas las cuenta como una.
- En el juego: Pruebas → Estadísticas → «Ver los de todos los jugadores», con la clave. «Descargar todo» baja un archivo que también leen
  `npm run historial` y «Añadir archivos…».
- **Cambiar la clave:** Apps Script → Configuración del proyecto → Propiedades del script → `CLAVE_LECTURA`.
- **Cambiar el código:** pégalo, guarda y usa **Implementar → Gestionar implementaciones → editar → Versión: nueva**. Así se conserva la
  dirección. Con «Nueva implementación» la dirección sería otra.

## Límites

Enviar es público, porque el juego lo es: alguien podría mandar partidas falsas. El servidor solo acepta partidas con el formato correcto,
como mucho 20 por envío y 5000 al día, y nadie puede leer ni borrar sin la clave o tu cuenta.
