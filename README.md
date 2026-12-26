<div align="center">

# 🐾 Cat Cursor Pet (Rust Native)

**Bé mèo 3D tương tác siêu nhẹ chạy xuyên đa màn hình cho Windows 10/11 & macOS Apple Silicon (M1–M4)**

[![Download Latest Release](https://img.shields.io/github/v/release/thanhphu3495-hub/cat-Desktop-pet?label=T%E1%BA%A3i%20b%E1%BA%A3n%20m%E1%BB%9Bi%20nh%E1%BA%A5t&color=eab73c&style=for-the-badge)](https://github.com/thanhphu3495-hub/cat-Desktop-pet/releases/latest)
[![Build Status](https://img.shields.io/github/actions/workflow/status/thanhphu3495-hub/cat-Desktop-pet/build-release.yml?label=Auto%20Build&style=for-the-badge)](https://github.com/thanhphu3495-hub/cat-Desktop-pet/actions)

![Cat Cursor Pet — 12 Breeds Preview](docs/preview.png)

</div>

---

## ⬇️ Tải về & Cài đặt nhanh

> 👉 Vào trang **[Releases (Bản phát hành mới nhất)](https://github.com/thanhphu3495-hub/cat-Desktop-pet/releases/latest)** để tải file cài đặt trực tiếp (tự động build mới nhất cho cả Windows & MacBook M4):

| Hệ điều hành | File tải về | Dung lượng | Cách chạy |
| :--- | :--- | :---: | :--- |
| **Windows 10 / 11 (64-bit)** | [`CatCursorPet-Windows-x64.zip`](https://github.com/thanhphu3495-hub/cat-Desktop-pet/releases/latest) | **~800 KB** | Giải nén → bấm đúp **`CatCursorPet.exe`** (không cần cài Node hay .NET) |
| **macOS Apple Silicon (M1 / M2 / M3 / M4)** | [`CatCursorPet-macOS-M4.dmg`](https://github.com/thanhphu3495-hub/cat-Desktop-pet/releases/latest) | **~2 MB** | Mở `.dmg` → kéo **`CatCursorPet.app`** vào **Applications** |

> 💡 **Lưu ý lần đầu mở trên MacBook (M1–M4):**
> 1. Chuột phải `CatCursorPet.app` → **Open** (hoặc *System Settings → Privacy & Security → Open Anyway*).
> 2. Tick bật **CatCursorPet** 1 lần trong *System Settings → Privacy & Security → Accessibility* để bé mèo bắt được click, cuộn trackpad, kéo file Finder, chặn click quả bóng len và phím tắt `Ctrl + 1..9`.

---

## ✨ Tính năng nổi bật

- **Siêu nhẹ với lõi Rust Native (~1.4 MB, ~20 MB RAM)** — nhẹ hơn **100 lần** so với bản Electron (101 MB), không kèm Chromium, mở tức thì.
- **12 bé mèo 3D sống động** (xương 3D + marching-squares contour mượt mà + vòng cổ & chuông 3D ôm sát cổ ở mọi góc xoay & khi cuộn ngủ):
  - **6 dáng 3D mới thiết kế riêng**: **Hồ Ly Song Đuôi** (tai cáo cao + 2 đuôi bông vẫy lệch pha), **Tai Cụp Mochi** (tai cụp Scottish Fold + hoa đào sau lưng), **Tam Thể Đuôi Cụt** (Bobtail Nhật pom-pom), **Ragdoll Bờm Bông** (bờm ngực 3D + mắt sapphire), **BSH Mặt Béo** (má bánh bao tròn mập), **Đêm Sao Tai Dài** (trăng khuyết + ngân hà sao).
  - **6 bộ màu gốc**: Đen, Cam Vằn, Trắng Tuyết, Xám Khói, Kem Sữa, Quý Tộc Tuxedo.
- **Kéo file / thư mục siêu cưng**: Nhấn giữ chuột trái kéo bất kỳ file hay cửa sổ nào — bé mèo tự **vươn dài người đặt 2 bàn chân trước bám lên file kéo đi** và luôn nổi trên lớp cao nhất (không bị preview kéo file đè).
- **Cuộn len vật lý 3D không click nhầm bên dưới**: Click & kéo trực tiếp quả bóng len bằng chuột trái (Win32 Hook / macOS `CGEventTap` nuốt trọn click trên quả bóng len, không xuyên xuống app bên dưới); click phải vào quả bóng len để đá bóng cho mèo rượt theo.
- **Xuyên chuột, cuộn trang & đa màn hình 0% lag**: Cuộn trang web, kéo thanh trượt và rê chuột 1000Hz hoàn toàn mượt mà, chạy xuyên nhiều màn hình ghép ngang.
- **Bảng điều khiển nhanh (QuickPanel)**: Bấm vào icon chú mèo ở khay hệ thống (Windows) hoặc thanh Menu Bar góc trên phải (macOS) để đổi mèo, chỉnh kích thước `65%–200%`, bật âm thanh Meow/Gừ, chọn màn hình, thả thêm `+1 Bé mèo nữa` và tự khởi động cùng máy.

---

## ⌨️ Phím tắt toàn cục (`Ctrl + 1..9`)

| Phím tắt | Tác dụng | Phím tắt | Tác dụng |
| :---: | :--- | :---: | :--- |
| **`Ctrl + 1`** | Kêu **Meow!** (kèm bong bóng thoại) | **`Ctrl + 6`** | Đổi nhanh qua 12 bé mèo |
| **`Ctrl + 2`** | Gừ gừ xoay vòng thả tim | **`Ctrl + 7`** | Đổi chế độ (Theo chuột / Tự đi dạo / Ngủ Zzz) |
| **`Ctrl + 3`** | Chóng mặt ngã lăn quay | **`Ctrl + 8`** | Bật/tắt vòng tròn **Loading** trên trán |
| **`Ctrl + 4`** | Vươn vai | **`Ctrl + 9`** | Ẩn / Hiện bé mèo |
| **`Ctrl + 5`** | Ném cuộn len mới | *(Tùy chọn)* | Có thể đổi sang `Ctrl + Alt + 1..9` trong QuickPanel |

---

## 🛠️ Tự biên dịch từ mã nguồn (Dành cho Dev)

```bash
# Windows 10/11
cd rust
cargo build --release

# macOS Apple Silicon (M1–M4) — tự tạo CatCursorPet.app + CatCursorPet-macOS-M4.dmg
sh BUILD_MACBOOK_M4.command
```
