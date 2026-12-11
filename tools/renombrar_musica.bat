@echo off
setlocal
REM Renombra las pistas de musica actuales a los nombres que usa el juego (partida = bgm1, bgm2... ; menu = menu1, menu2...)
REM y regenera js\datos\musica.js con node tools\musica.js. No pisa archivos que ya existan. Se puede ejecutar con doble clic.
cd /d "%~dp0.."
set "D=sounds\musica"
if not exist "%D%\" (
  echo AVISO: no existe la carpeta %D%
  goto generar
)
REM pistas conocidas
call :renombrar "%D%\determined_pursuit_loop.wav" bgm1.wav
call :renombrar "%D%\evil_awaits.mp3" bgm2.mp3
REM pista propia de Yei: el primer archivo que empiece por loop (conserva su extension)
set "LOOPARCH="
for %%F in ("%D%\loop*.wav" "%D%\loop*.mp3" "%D%\loop*.ogg") do if not defined LOOPARCH set "LOOPARCH=%%~F"
if defined LOOPARCH (
  for %%G in ("%LOOPARCH%") do call :renombrar "%LOOPARCH%" bgm3%%~xG
) else (
  echo AVISO: no hay ningun archivo loop.wav, loop.mp3 o loop.ogg en %D%
)
:generar
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo AVISO: node no esta instalado o no esta en el PATH: no se pudo generar js\datos\musica.js
  goto fin
)
node tools\musica.js
:fin
echo.
pause
exit /b 0

REM :renombrar origen nuevo_nombre (el nuevo nombre va en la misma carpeta)
:renombrar
if not exist "%~1" (
  echo AVISO: no existe %~1
  exit /b 0
)
if exist "%D%\%~2" (
  echo AVISO: ya existe %D%\%~2, no se pisa; %~nx1 queda como estaba
  exit /b 0
)
ren "%~1" "%~2"
echo Renombrado: %~nx1 a %~2
exit /b 0
