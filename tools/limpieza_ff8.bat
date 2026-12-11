@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul
REM ============================================================================
REM limpieza_ff8.bat - Borra del disco el material heredado de Final Fantasy VIII
REM que TRIKA ya no usa (decision del usuario, 10-dic-2026, para poder publicar).
REM
REM Uso:   tools\limpieza_ff8.bat            borra (pide confirmacion)
REM        tools\limpieza_ff8.bat /mover     en vez de borrar, mueve a respaldos\ff8_AAAA-MM-DD
REM
REM Solo toca la lista fija de abajo. NO toca sounds\sfx-*.wav (son propios).
REM ============================================================================

REM Se situa en la raiz del proyecto (esta carpeta esta en tools\).
cd /d "%~dp0.."

set "MOVER=0"
if /i "%~1"=="/mover" set "MOVER=1"

REM Fecha AAAA-MM-DD para la carpeta de respaldo.
set "FECHA=sin_fecha"
for /f %%d in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd"') do set "FECHA=%%d"
set "DESTINO=respaldos\ff8_%FECHA%"

REM Lista de lo que existe (archivos sueltos, comodines y la carpeta _original_ff8).
set "N=0"
for %%F in (
  img\card.png img\bonus.png img\rank.png img\result.png img\info-box.png img\info-text.png
  img\frame-1.png img\frame-2.png img\frame-3.png img\frame-4.png img\frame-5.png
  sounds\bgm.mp3
) do if exist "%%F" call :agregar "%%F"
for %%F in (img\icon-*.png sounds\sound-*.wav) do if exist "%%F" call :agregar "%%F"
if exist "sounds\_original_ff8\" call :agregar "sounds\_original_ff8"

if %N%==0 (
  echo No hay material de FF8 en el disco. Nada que hacer.
  pause
  exit /b 0
)

echo Raiz: %CD%
if %MOVER%==1 (echo Se MOVERAN a %DESTINO% :) else (echo Se BORRARAN:)
for /l %%i in (1,1,%N%) do echo   !ITEM%%i!
echo.
choice /c SN /m "¿Borrar estos archivos?"
if errorlevel 2 (
  echo Cancelado. No se toco nada.
  pause
  exit /b 1
)

for /l %%i in (1,1,%N%) do call :procesar "!ITEM%%i!"
echo.
echo Listo.
pause
exit /b 0

REM --- agregar: anota una ruta en la lista ---
:agregar
set /a N+=1
set "ITEM%N%=%~1"
exit /b 0

REM --- procesar: borra o mueve una ruta y lo informa ---
:procesar
set "RUTA=%~1"
if %MOVER%==1 goto :mover_uno
if exist "%RUTA%\" (rd /s /q "%RUTA%") else (del /f /q "%RUTA%")
if exist "%RUTA%" (echo   NO se pudo borrar: %RUTA%) else (echo   Borrado: %RUTA%)
exit /b 0

:mover_uno
for %%P in ("%DESTINO%\%RUTA%") do (
  if not exist "%%~dpP" mkdir "%%~dpP"
)
move /y "%RUTA%" "%DESTINO%\%RUTA%" >nul
if exist "%RUTA%" (echo   NO se pudo mover: %RUTA%) else (echo   Movido a %DESTINO%: %RUTA%)
exit /b 0