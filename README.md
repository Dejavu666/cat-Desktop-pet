<div align="center">

# 🐾 Cat Cursor Pet

**Tiếng Việt** | [English](README.en.md)

[![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D6?style=flat-square&logo=windows&logoColor=white)](https://github.com/thanhphu3495-hub/cat-Desktop-pet/releases/latest)
[![macOS](https://img.shields.io/badge/macOS-Apple%20Silicon%20M1--M4-000000?style=flat-square&logo=apple&logoColor=white)](https://github.com/thanhphu3495-hub/cat-Desktop-pet/releases/latest)
[![Rust](https://img.shields.io/badge/Rust-Native%20~1.4MB-DEA584?style=flat-square&logo=rust&logoColor=black)](#t%E1%BB%B1-bi%C3%AAn-d%E1%BB%8Bch-t%E1%BB%AB-m%C3%A3-ngu%E1%BB%93n)

[![License](https://img.shields.io/github/license/thanhphu3495-hub/cat-Desktop-pet?style=flat-square&color=22c55e)](LICENSE)
[![Release](https://img.shields.io/github/v/release/thanhphu3495-hub/cat-Desktop-pet?style=flat-square&color=3b82f6)](https://github.com/thanhphu3495-hub/cat-Desktop-pet/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/thanhphu3495-hub/cat-Desktop-pet/total?style=flat-square&color=16a34a)](https://github.com/thanhphu3495-hub/cat-Desktop-pet/releases)
[![Build](https://img.shields.io/github/actions/workflow/status/thanhphu3495-hub/cat-Desktop-pet/build-release.yml?style=flat-square&label=auto-build)](https://github.com/thanhphu3495-hub/cat-Desktop-pet/actions)

</div>

| 12 Bé Mèo 3D (6 Dáng Mới + 6 Màu Gốc) | Bảng Điều Khiển Nhanh (QuickPanel) |
| :---: | :---: |
| <img src="docs/preview.png" alt="12 bé mèo 3D" width="560" /> | <img src="docs/panel.png" alt="QuickPanel" width="230" /> |

**Cat Cursor Pet** là chú mèo 3D sống động đồng hành ngay trên màn hình Desktop cho **Windows 10/11** và **macOS Apple Silicon (M1–M4)**. Được viết lại bằng **Rust Native** siêu nhẹ (**~1.4 MB**, ~20 MB RAM), bé mèo chạy theo con trỏ chuột xuyên đa màn hình, vươn dài người ôm kéo file cùng bạn, chơi cuộn len 3D mà không bao giờ gây click nhầm hay cản trở công việc.

---

## ⬇️ Tải về & Cài đặt

Tải bản cài đặt mới nhất trực tiếp tại mục **[Releases](https://github.com/thanhphu3495-hub/cat-Desktop-pet/releases/latest)**:

| Nền tảng | File tải về | Dung lượng | Hướng dẫn mở |
| :--- | :--- | :---: | :--- |
| **Windows 10 / 11 (x64)** | [`CatCursorPet-Windows-x64.zip`](https://github.com/thanhphu3495-hub/cat-Desktop-pet/releases/latest) | **~800 KB** | Giải nén → bấm đúp **`CatCursorPet.exe`** (không cần cài Node/.NET) |
| **macOS Apple Silicon (M1–M4)** | [`CatCursorPet-macOS-M4.dmg`](https://github.com/thanhphu3495-hub/cat-Desktop-pet/releases/latest) | **~2 MB** | Mở `.dmg` → kéo **`CatCursorPet.app`** vào **Applications** |

> 💡 **Lưu ý lần đầu mở trên MacBook (M1–M4):**
> 1. Chuột phải `CatCursorPet.app` → **Open** (hoặc *System Settings → Privacy & Security → Open Anyway*).
> 2. Bật quyền **Accessibility** 1 lần (*System Settings → Privacy & Security → Accessibility → CatCursorPet*) để bé mèo nhận click, cuộn trackpad, kéo file Finder, chặn click quả bóng len và phím tắt `Ctrl + 1..9`.

---

## ✨ Tính năng nổi bật

- **Siêu nhẹ với Rust Native**: Toàn bộ engine 3D, âm thanh MP3, 12 icon khay hệ thống và Win32/CoreGraphics Hook gói gọn trong **~1.4 MB**, ăn ~20 MB RAM, mở lên tức thì, **0% lag chuột** kể cả chuột gaming 1000Hz.
- **12 bé mèo 3D sống động** (vòng cổ & chuông 3D ôm sát cổ ở mọi góc xoay và tự ẩn gọn khi cuộn ngủ):
  - **6 dáng 3D thiết kế riêng**: **Hồ Ly Song Đuôi** (tai cáo cao + 2 đuôi bông vẫy lệch pha), **Tai Cụp Mochi** (Scottish Fold + hoa đào sau lưng), **Tam Thể Đuôi Cụt** (Bobtail Nhật pom-pom), **Ragdoll Bờm Bông** (bờm ngực 3D + mắt sapphire), **BSH Mặt Béo** (má bánh bao tròn), **Đêm Sao Tai Dài** (trăng khuyết + ngân hà sao).
  - **6 bộ màu gốc**: Đen, Cam Vằn, Trắng Tuyết, Xám Khói, Kem Sữa, Quý Tộc Tuxedo.
- **Hiệu ứng nhấn giữ kéo file/thư mục**: Khi kéo file trên Desktop, File Explorer hoặc Finder, bé mèo tự **vươn dài người đặt 2 bàn chân trước ôm kéo theo** và luôn nổi ở tầng cao nhất (không bị hình preview kéo file đè lên).
- **Cuộn len 3D không click nhầm bên dưới**: Click trái kéo thả thẳng quả bóng len (click trúng bóng len được nuốt ngay tại tầng Hook OS nên không xuyên xuống ứng dụng bên dưới); click phải vào bóng len để đá bóng cho bé mèo đuổi theo.
- **Xuyên chuột, cuộn trang & chạy xuyên đa màn hình**: Cuộn chuột, kéo thanh trượt mượt mà; chạy xuyên nhiều màn hình ghép ngang (Windows) & xuyên Spaces/Fullscreen (macOS); khóa không gian màu `sRGB` chống chớp HDR.
- **Bảng điều khiển nhanh gọn**: Bấm icon bé mèo dưới khay hệ thống (Windows) hoặc thanh Menu Bar góc trên phải (macOS) để đổi mèo, chỉnh kích thước `65%–200%`, bật âm thanh Meow/Gừ, thả thêm `+1 Bé mèo nữa`, và tự khởi động cùng máy.

---

## ⌨️ Phím tắt toàn cục (`Ctrl + 1..9`)

| Phím tắt | Tác dụng | Phím tắt | Tác dụng |
| :---: | :--- | :---: | :--- |
| **`Ctrl + 1`** | Kêu **Meow!** (kèm bong bóng thoại) | **`Ctrl + 6`** | Đổi nhanh qua 12 bé mèo |
| **`Ctrl + 2`** | Gừ gừ xoay vòng thả tim | **`Ctrl + 7`** | Đổi chế độ (Theo chuột / Tự đi dạo / Ngủ Zzz) |
| **`Ctrl + 3`** | Chóng mặt ngã lăn quay | **`Ctrl + 8`** | Bật/tắt vòng tròn **Loading** trên trán |
| **`Ctrl + 4`** | Vươn vai | **`Ctrl + 9`** | Ẩn / Hiện bé mèo |
| **`Ctrl + 5`** | Ném cuộn len mới | *(Tùy chọn)* | Hỗ trợ đổi sang `Ctrl + Alt + 1..9` |

---

## 🛠️ Tự biên dịch từ mã nguồn

```bash
# Windows 10/11 (x64)
cd rust
cargo build --release

# macOS Apple Silicon (M1–M4) — tự tạo CatCursorPet.app & CatCursorPet-macOS-M4.dmg
sh BUILD_MACBOOK_M4.command
```

---

## ⭐ Star History

[![Star History Chart](https://api.star-history.com/svg?repos=thanhphu3495-hub/cat-Desktop-pet&type=Date)](https://star-history.com/#thanhphu3495-hub/cat-Desktop-pet&Date)

## 📄 License

Cat Cursor Pet là mã nguồn mở theo giấy phép [MIT License](LICENSE).
