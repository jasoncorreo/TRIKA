# TRIKA para Android (APK con NFC)

Envoltorio del juego con [Capacitor](https://capacitorjs.com) 9.2.0 y el plugin `@capgo/capacitor-nfc` 9.0.2. La versión web no depende de nada de esta carpeta.

## Una sola vez
1. Instala Android Studio 2025.2.1 o posterior (https://developer.android.com/studio). Trae el JDK. Ábrelo y acepta la instalación del SDK.
2. En una terminal, dentro de `apk/`: `npm install`.

## Cada vez que cambie el juego
1. Dentro de `apk/`: `npm run sincronizar` (copia la web a `www/` y al proyecto Android).
2. En Android Studio: **Open** → carpeta `apk/android`. Espera a que termine «Gradle Sync».
3. Menú **Build → Build App Bundle(s) / APK(s) → Build APK(s)**. Sale en `apk/android/app/build/outputs/apk/debug/app-debug.apk`.
4. Pásalo al teléfono e instálalo (Android pedirá permitir apps de origen desconocido), o conéctalo por USB con la depuración activada y pulsa ▶.

Requiere Android 8 o posterior. Sin NFC, el juego funciona igual y no muestra nada de NFC.

## Archivos
- `preparar_www.js`: crea `www/` (generada, fuera de git) y añade solo ahí los scripts de Capacitor.
- `prueba_puente.js` (`npm run prueba`): comprueba sin teléfono que el juego encontrará el plugin.
- `android/`: proyecto de Android Studio.
