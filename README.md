# Cat Cursor Pet · Meong Congkok

**Bahasa Indonesia** · [English](README.en.md) · [Blueprint teknis](BLUEPRINT.md) · [Lisensi MIT](LICENSE)

Kucing desktop untuk Windows 10/11 x64 dan macOS Apple Silicon. Kucing bisa mengikuti kursor, berjalan sendiri, atau tidur. Pilih satu dari 12 tampilan, ubah ukuran dari 65% sampai 200%, lalu ajak kucing bermain bola benang.

| Bahasa Indonesia (bawaan) | English |
| --- | --- |
| ![Panel kontrol bahasa Indonesia](docs/panel-id.png) | ![Control panel in English](docs/panel-en.png) |

## Mulai menggunakan aplikasi

1. Tutup versi lama lewat ikon kucing di area notifikasi. Jalankan `CatCursorPet.exe` dari folder Windows yang sudah diekstrak. Biarkan `WebView2Loader.dll` di samping berkas EXE jika disertakan.
2. **Seret bagian judul panel** di sebelah titik hijau untuk memindahkannya ke arah mana pun, termasuk ke monitor lain. Panel terbuka saat aplikasi dijalankan seperti biasa. Tombol **×** menutup panel saja. Klik ikon kucing untuk membukanya lagi di posisi terakhir selama sesi berjalan.
3. Pilih **Bahasa → English** untuk mengganti bahasa panel, menu ikon kucing, dan pesan di layar. Pilihan tersimpan otomatis. Pengaturan lama tanpa pilihan bahasa akan memakai bahasa Indonesia.
4. Untuk keluar sepenuhnya, pilih **Keluar**. Opsi `--hidden` menjalankan kucing tanpa membuka panel. Opsi `--multi` menambah kucing dalam mode jalan bebas tanpa menimpa pengaturan utama.

Di macOS, pindahkan `CatCursorPet.app` ke Applications. Berikan izin Accessibility melalui System Settings → Privacy & Security bila ingin memakai pintasan dan interaksi mouse global.

## Bola benang dan beberapa monitor

- Pilih **Layar → Semua layar** atau satu layar tertentu. Seret bola dengan tombol kiri, lalu lepaskan untuk melempar. Klik kanan untuk menyentilnya. Tekan **Ctrl+5** untuk melempar bola baru di dekat kursor.
- Di Windows, bola dapat melewati sisi yang bersambung antara dua layar. Pada sisi yang menghadap ruang kosong, bola memantul. Ukuran bola, tinggi lemparan, area bilah tugas, dan posisi layar potret ikut diperhitungkan.
- Di macOS, pilihan semua layar memindahkan area permainan ke layar tempat kursor berada. Di Windows, area permainan membentang di seluruh monitor.
- Saat layar dilepas atau susunannya berubah, aplikasi memeriksa ulang batas dan area klik bola. Jika memilih satu layar, tempatkan kursor di layar tersebut sebelum menekan **Ctrl+5**.

## Pintasan

| Tombol | Aksi | Tombol | Aksi |
| --- | --- | --- | --- |
| Ctrl+1 | Meong | Ctrl+6 | Ganti kucing |
| Ctrl+2 | Kirim hati | Ctrl+7 | Ganti mode |
| Ctrl+3 | Pusing | Ctrl+8 | Animasi memuat |
| Ctrl+4 | Meregang | Ctrl+9 | Sembunyikan atau tampilkan |
| Ctrl+5 | Lempar bola | Ctrl+Alt+Shift+Q | Keluar darurat |

Panel juga menyediakan kombinasi **Ctrl+Alt+1–9**. Saat menyeret berkas atau jendela, kucing bisa mengulurkan kaki ke kursor.

## Pengaturan dan model VRM

Di Windows, aplikasi menyimpan `settings.json` di folder `data` di samping EXE, dengan cadangan di `%LOCALAPPDATA%\CatCursorPet` bila lokasi itu tidak dapat ditulis. Di macOS, lokasinya `~/Library/Application Support/CatCursorPet`. Untuk mode VRM eksperimental, buat subfolder `vrm` di lokasi data dan masukkan model `.vrm` milik Anda. Buka kembali panel, pilih **Jenis peliharaan → VRM berkaki empat**, lalu pilih model.

## Build dan pengujian

Versi utama memakai Rust, Tao, Wry, dan WebView2 di Windows atau WKWebView di macOS. HTML dan JavaScript disertakan ke berkas aplikasi saat kompilasi. Mengubah kode sumber tidak mengubah EXE yang pernah diunduh.

Di Windows, gunakan Rust stable dengan toolchain MSVC, Visual Studio Build Tools untuk C++, dan WebView2 Runtime. Dari direktori proyek jalankan perintah berikut.

```powershell
cargo test --locked --manifest-path rust/Cargo.toml
cargo build --release --locked --manifest-path rust/Cargo.toml
.\rust\target\release\CatCursorPet.exe
```

Untuk macOS Apple Silicon, jalankan `bash BUILD_MACBOOK_M4.command` dari Terminal. Paket hasil build ada di `dist_macos/`.

Jalankan `node --test tests/pet.test.cjs` dengan Node.js 20 atau lebih baru untuk menguji simulasi layar dan bahasa. [Blueprint](BLUEPRINT.md) menjelaskan alur data dan cara memeriksa perilaku pada dua monitor fisik.

[Pratinjau 12 kucing](docs/preview.png) · [Demo animasi](docs/demo.gif) · [Video](docs/CatCursorPet_Review.mp4) · [Proyek asal](https://github.com/thanhphu3495-hub/cat-Desktop-pet)
