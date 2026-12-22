# Servidor privado de TRIKA (Cloudflare Pages)

> **En pausa desde el 22-dic-2026.** El juego se publica en GitHub Pages. Esto queda preparado por si se retoma.

Aquí se minifica, ofusca y publica una **copia** del juego. La versión web de desarrollo no cambia: se sigue abriendo con `index.html` y se compila como siempre. Lo ofuscado solo vive en `publicar/dist/`, que se rehace entera cada vez y no se guarda en git.

El nombre del proyecto de Cloudflare y la rama de producción están en `config.json` y en ningún otro sitio.

## Una sola vez

1. Instalar las herramientas, desde `publicar/`: `npm install`.
2. Preparar Cloudflare (abajo).

## Preparar Cloudflare (una sola vez)

Todo cabe en el plan gratuito de **Cloudflare Pages**. No uses **Zero Trust** (pide tarjeta) ni mejores el plan. El orden importa: proyecto vacío, contraseña, puerta, cierre y, al final, el juego. `npm run publicar` se niega a subir si el sitio no pide la contraseña. Todas las órdenes, en `publicar/`.

1. `npx wrangler login`: se abre el navegador; inicia sesión y autoriza.
2. `npx wrangler pages project create trika-privado --production-branch main`. Si la dirección que muestra no es `https://trika-privado.pages.dev`, escríbela en `direccion` de `config.json`. No se puede cambiar después.
3. `npm run clave` (o, desde la raíz del proyecto, `npm --prefix publicar run clave`): escribe la contraseña de los testers (no se ve al escribirla). Mínimo 12 caracteres; mejor varias palabras y que no la uses en otro sitio.
4. `npm run puerta`: sube solo la página de contraseña, sin el juego. Debe decir «Cerrado».
5. En el panel: **Workers & Pages** → **trika-privado** → **Settings** → **Runtime** → **Fail open / closed** → **Fail closed**. Así, si se agota el límite gratuito del día, el sitio se cierra en vez de quedar abierto. Ninguna orden puede comprobar este ajuste: hay que mirarlo.

**Límite gratuito:** 100.000 peticiones al día. Abrir el juego gasta unas 170.

**Cambiar la contraseña** (o echar a un tester): repite el paso 3 y publica de nuevo; el cambio vale desde la siguiente publicación y todos tienen que volver a entrar. Las publicaciones antiguas conservan su propia dirección (`https://<código>.trika-privado.pages.dev`) y pueden seguir aceptando la contraseña anterior: bórralas en **Deployments**.

## Cada versión nueva

1. En la raíz del proyecto: `npm run compilar -- "qué cambió"`.
2. En `publicar/`: `npm run publicar`.

`publicar` comprueba que la versión está registrada en `docs/VERSIONES.md`, construye, prueba el juego ofuscado, exige que el sitio ya pida la contraseña, sube y al final vuelve a mirarlo **sin sesión**. Lo correcto es «Cerrado». Si sale **ABIERTO**, lo puede usar cualquiera: hay que arreglarlo antes de compartir la dirección.

| Orden (en `publicar/`) | Qué hace |
|---|---|
| `npm run construir` | crea `dist/` |
| `npm run probar` | corre las pruebas del juego sobre lo ofuscado y compara la IA (necesita `dist/`) |
| `npm run publicar -- --seco` | todo menos subir |
| `npm run publicar` | construir, probar, subir y comprobar |
| `npm run puerta` | sube solo la página de contraseña, **sin el juego** (sustituye a lo publicado) |
| `npm run probar:acceso` | pruebas de la página de contraseña, sin red |
| `npm run comprobar -- <url>` | solo mira si la dirección está abierta |

## Qué lleva `dist/`

- El juego, con los `.js` propios ofuscados (`js/lib/`, los `*.min.js` y el catálogo `js/datos/cartas.js` van tal cual).
- `codigo-fuente.zip`: el código legible. TRIKA es GPL v3 y quien recibe el juego tiene derecho a él; la pantalla Créditos de la copia publicada dice dónde está. No lleva imágenes, sonidos, `docs/`, `CLAUDE.md` ni claves.
- `_headers` y `robots.txt`: sin indexación en buscadores; el código se revalida siempre (la versión nueva llega al reabrir) y `img/` y `sounds/` se guardan un día. Si cambias una imagen o un sonido sin cambiarle el nombre, puede tardar un día en verse.

La ofuscación dificulta copiar el código, pero no lo protege de verdad: la protección del sitio es la contraseña (`functions/_middleware.js`). La sesión dura 30 días en cada navegador.

## Si algo falla

| Mensaje | Qué hacer |
|---|---|
| «…la primera fila de docs/VERSIONES.md dice…» | compila la versión (`npm run compilar`) |
| «archivos de más de 25 MiB» | reduce o quita los archivos listados (límite de Cloudflare) |
| «…ha cambiado: no se encuentra…» | cambió una prueba o `main.js`: ajustar `probar.js` |
| «fallan con el juego ofuscado» | no se sube nada; si las pruebas pasan sin ofuscar (`npm test`), revisar las opciones de `construir.js` |
| «falta wrangler» o «Cannot find module» | `npm install` en `publicar/` |
| Wrangler pide iniciar sesión o falla al subir | `npx wrangler login` en `publicar/` y repetir |
| «el sitio no pide todavía la contraseña» | no se subió nada: completar «Preparar Cloudflare» |
| «falta la contraseña o tiene menos de 12 caracteres» | repetir el paso 3 y después `npm run puerta` |
| **ABIERTO** | revisar el paso 5 y la contraseña, y repetir `npm run comprobar -- <url>` |
| «Sin saber» | esperar un minuto y repetir `comprobar`; mirar en una ventana privada |

Para volver a una versión anterior: en el panel de Cloudflare, proyecto de Pages, «Deployments», «Rollback».
