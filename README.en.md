<div align="center">

# 🐾 Cat Cursor Pet

[Tiếng Việt](README.md) | **English**

[![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D6?style=flat-square&logo=windows&logoColor=white)](https://github.com/thanhphu3495-hub/cat-Desktop-pet/releases/latest)
[![macOS](https://img.shields.io/badge/macOS-Apple%20Silicon%20M1--M4-000000?style=flat-square&logo=apple&logoColor=white)](https://github.com/thanhphu3495-hub/cat-Desktop-pet/releases/latest)
[![Rust](https://img.shields.io/badge/Rust-Native%20~1.4MB-DEA584?style=flat-square&logo=rust&logoColor=black)](#build-from-source)

[![License](https://img.shields.io/github/license/thanhphu3495-hub/cat-Desktop-pet?style=flat-square&color=22c55e)](LICENSE)
[![Release](https://img.shields.io/github/v/release/thanhphu3495-hub/cat-Desktop-pet?style=flat-square&color=3b82f6)](https://github.com/thanhphu3495-hub/cat-Desktop-pet/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/thanhphu3495-hub/cat-Desktop-pet/total?style=flat-square&color=16a34a)](https://github.com/thanhphu3495-hub/cat-Desktop-pet/releases)

</div>

| 12 Procedural 3D Cats | Quick Control Panel |
| :---: | :---: |
| <img src="docs/preview.png" alt="12 3D Cats" width="560" /> | <img src="docs/panel.png" alt="QuickPanel" width="230" /> |

**Cat Cursor Pet** is an ultra-lightweight **Rust Native** (~1.4 MB) procedural 3D desktop pet for **Windows 10/11** and **macOS Apple Silicon (M1–M4)**. Your cat follows your cursor smoothly across multiple monitors, stretches out to help drag your files/folders on top of drag previews, plays with a 3D physics yarn ball without clicking through to apps underneath, and stays completely out of your way.

---

## ⬇️ Download

Grab the latest pre-built binaries from **[Releases](https://github.com/thanhphu3495-hub/cat-Desktop-pet/releases/latest)**:

| Platform | Asset | Size | How to Run |
| :--- | :--- | :---: | :--- |
| **Windows 10 / 11 (x64)** | [`CatCursorPet-Windows-x64.zip`](https://github.com/thanhphu3495-hub/cat-Desktop-pet/releases/latest) | **~800 KB** | Unzip → double-click **`CatCursorPet.exe`** |
| **macOS Apple Silicon (M1–M4)** | [`CatCursorPet-macOS-M4.dmg`](https://github.com/thanhphu3495-hub/cat-Desktop-pet/releases/latest) | **~2 MB** | Open `.dmg` → drag **`CatCursorPet.app`** to **Applications** |

> 💡 **First run on macOS (M1–M4):** Right-click `CatCursorPet.app` → **Open**, then grant **Accessibility** permission once (*System Settings → Privacy & Security → Accessibility*) for global clicks, trackpad rolling, yarn click-blocking, and `Ctrl + 1..9` hotkeys.

---

## ✨ Features

- **Ultra-light Rust Native host (~1.4 MB, ~20 MB RAM)** with zero mouse stutter (60Hz off-hook cursor polling).
- **12 procedural 3D cats** with depth-tested 3D collars & bells: 6 custom 3D-morphed breeds (*Twin-Tail Kitsune, Scottish Fold Mochi, Japanese Bobtail Calico, Fluffy-Ruff Ragdoll, Chubby British Shorthair, Long-Eared Galaxy*) + 6 classic coats (*Black, Orange Tabby, Snow White, Smoke Grey, Cream, Tuxedo*).
- **File/window drag stretch**: Hold & drag any file or window and the cat stretches its front paws onto it while staying strictly above OS drag previews.
- **Non-pass-through 3D Yarn Ball**: Drag the yarn ball directly with left click (clicks on the yarn are swallowed natively so apps underneath are never accidentally clicked); right-click the yarn to kick it.
- **Multi-monitor & global hotkeys (`Ctrl + 1..9`)**: Meow, purr, spin-fall, stretch, toss yarn, cycle breeds, switch mode (*Follow / Free Roam / Sleep*), loading spinner, hide/show, plus `+1 Extra Cat` & Auto-start.

---

## 🛠️ Build from Source

```bash
# Windows
cd rust && cargo build --release

# macOS Apple Silicon (M1–M4)
sh BUILD_MACBOOK_M4.command
```

## 📄 License

Open source under the [MIT License](LICENSE).
