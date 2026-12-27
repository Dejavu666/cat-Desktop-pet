@echo off
chcp 65001 >nul
set ELECTRON_RUN_AS_NODE=
set "DIST=E:\ai-roundtable\node_modules\electron\dist"
set "ELECTRON=%DIST%\CatCursorPet.exe"
if not exist "%ELECTRON%" copy /y "%DIST%\electron.exe" "%ELECTRON%" >nul
set "APPDIR=E:\CatCursorPet\electron"
set "BRIDGE=E:\CatCursorPet\bridge\bin\Release\net8.0-windows\CatInputBridge.exe"

if not exist "%BRIDGE%" (
    echo Dang build CatInputBridge...
    dotnet build "E:\CatCursorPet\bridge\CatInputBridge.csproj" -c Release
)
start "" "%ELECTRON%" "%APPDIR%" %*
