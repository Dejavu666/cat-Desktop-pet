# Cat Cursor Pet · Meong Congkok

[Bahasa Indonesia](README.md) · **English** · [Technical blueprint in Indonesian](BLUEPRINT.md)

A desktop companion for Windows 10/11 x64 and Apple Silicon Macs. Choose from 12 cats, adjust the size from 65% to 200%, and switch between following the cursor, free roaming and sleeping.

![English control panel](docs/panel-en.png)

## Quick start

- Exit the previous instance first. On Windows, extract the Windows package and run `CatCursorPet.exe` with the bundled DLL alongside it. On macOS, drag the app to Applications and grant Accessibility permission for global mouse input and shortcuts.
- The panel opens at launch. **Drag the header next to the green dot** to move it across displays. **×** hides the panel. Click the tray or menu bar icon to reopen it at its last reachable position during the session.
- Indonesian is the default. Select **Bahasa → English**. The panel, tray menu and notifications switch immediately. The main instance saves your choice.
- Select **Display → All displays** or choose one screen. Drag and release the yarn to throw it, right-click to kick it, or press **Ctrl+5** to toss it near the pointer. On Windows the ball rolls across connected edges, bounces away from gaps and stays in the work areas. On macOS the overlay follows the pointer between displays.
- Use **Quit** to exit. Launch with `--hidden` to keep the panel closed or `--multi` for an extra roaming cat.

## Shortcuts

| Key | Action | Key | Action |
| --- | --- | --- | --- |
| Ctrl+1 | Meow | Ctrl+6 | Next cat |
| Ctrl+2 | Hearts | Ctrl+7 | Next mode |
| Ctrl+3 | Dizzy | Ctrl+8 | Loading spinner |
| Ctrl+4 | Stretch | Ctrl+9 | Hide or show |
| Ctrl+5 | Toss yarn | Ctrl+Alt+Shift+Q | Emergency exit |

Switch to Ctrl+Alt+1–9 in the panel if needed. The cat also reaches for files and windows as you drag them.

## Configuration and builds

On Windows, `settings.json` lives in `data` beside the executable or in `%LOCALAPPDATA%\CatCursorPet` if necessary. On macOS, use `~/Library/Application Support/CatCursorPet`. Put your own VRM files in the `vrm` subfolder and select **Pet type → Four-legged VRM** to try the experimental crawler.

Windows builds require Rust stable (MSVC), Visual Studio C++ Build Tools and WebView2 Runtime. Run `cargo build --release --locked --manifest-path rust/Cargo.toml` and open `rust/target/release/CatCursorPet.exe`. On Apple Silicon run `bash BUILD_MACBOOK_M4.command` for the DMG. Run `cargo test --locked --manifest-path rust/Cargo.toml` on a supported OS and `node --test tests/pet.test.cjs` with Node.js 20+.

[Cat gallery](docs/preview.png) · [Demo](docs/demo.gif) · [Upstream](https://github.com/thanhphu3495-hub/cat-Desktop-pet) · [MIT license](LICENSE)
