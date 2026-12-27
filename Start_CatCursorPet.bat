@echo off
setlocal
cd /d "%~dp0"
if exist "CatCursorPet.exe" (
    start "" "CatCursorPet.exe" %*
    exit /b
)
if exist "dist_win\CatCursorPet\CatCursorPet.exe" (
    start "" "dist_win\CatCursorPet\CatCursorPet.exe" %*
    exit /b
)
if not exist "rust\target\release\CatCursorPet.exe" (
    echo Menyiapkan Cat Cursor Pet dengan Rust...
    cargo build --locked --release --manifest-path rust\Cargo.toml
    if errorlevel 1 (
        echo Build gagal. Lihat bagian Build di README.md.
        pause
        exit /b 1
    )
)
start "" "rust\target\release\CatCursorPet.exe" %*
