# Blueprint Cat Cursor Pet

[Petunjuk pengguna](README.md) · [English](README.en.md)

## Komponen yang berjalan

```mermaid
flowchart LR
  OS["Mouse, keyboard, monitor"] --> Host["Host Rust · Tao"]
  Host <-->|"IPC panel"| Panel["Panel HTML · Wry"]
  Host -->|"Konfigurasi, aksi, koordinat"| Pet["Kanvas kucing dan bola"]
  Pet -->|"Posisi dan radius klik"| Host
  Host --> Hook["Filter klik bola"]
  Host <-->|"Baca dan simpan"| Settings["settings.json"]
  Locale["locales.json"] --> Host
```

| Lokasi | Tanggung jawab |
| --- | --- |
| `rust/src/main.rs` | Mengelola dua jendela, menu ikon kucing, pintasan, pesan panel dan perubahan layar. |
| `rust/src/platform.rs` | Membaca koordinat layar, area kerja, posisi kursor dan ukuran jendela aktual. |
| `rust/src/assets.rs` | Menyertakan HTML dan JavaScript dalam program serta menyediakan `panelAPI` dan `petAPI`. |
| `rust/src/config.rs` | Memuat pengaturan lama, memvalidasi perubahan, menyimpan bahasa dan menangani mulai otomatis. |
| `rust/src/input_hook.rs` | Membaca input global dan menahan klik pada bola agar aplikasi di bawahnya tidak ikut menerima klik. |
| `electron/panel.html`, `electron/locales.json` | Menyediakan panel dan terjemahan bersama untuk Rust dan Electron. |
| `electron/main.js` | Host Electron alternatif yang mengirimkan area kerja dalam satuan DIP. |
| `www/pet-app.js` | Menerjemahkan koordinat, memperbarui fisika bola dan mengirim balik area klik. |
| `www/engine/` | Mengatur pose, gerakan, gambar dan suara kucing. |

## Panel dan pilihan bahasa

1. Saat proses utama siap, host menampilkan panel kecuali dijalankan dengan `--hidden`. Proses tambahan `--multi` tidak membuka panel secara otomatis. `--show-panel` dapat memaksa panel Rust terbuka.
2. Tekanan tombol kiri di bagian judul mengirim pesan `drag` ke Rust. Windows menerima `WM_NCLBUTTONDOWN` dengan koordinat kursor bertanda dan macOS memakai `drag_window()` dari Tao. Electron memakai wilayah seret CSS. Tombol tutup berada di luar wilayah seret. Pada host Rust, klik pada panel mendapat prioritas saat bola berada di belakang panel.
3. Saat dibuka kembali, panel mempertahankan posisi selama bagian judul masih bisa dijangkau. Bila layar sudah dilepas, panel kembali ke layar utama. Isi panel dapat digulir pada layar pendek.
4. Kunci `language` bernilai `id` atau `en`. Pengaturan lama memakai `id`. Saat pilihan berubah, host menyimpan pengaturan proses utama, menyusun ulang menu dan mengirim teks baru ke kedua jendela. Untuk menambahkan teks, isi kunci yang sama pada kedua bahasa dan jalankan uji kesetaraan kamus.

## Koordinat dan fisika bola

Pesan `b:x,y,w,h[,x,y,w,h...]` berisi persegi panjang jendela aktual diikuti area kerja tiap monitor. Semua angka dalam satu pesan memakai sistem koordinat yang sama. Windows menggunakan piksel fisik pada host Rust, macOS menggunakan titik, dan Electron menggunakan DIP.

- Untuk sumbu X, posisi kanvas adalah `(x - overlay.x) × canvas.width / overlay.width`. Perhitungan Y menggunakan tinggi. Titik asal monitor boleh negatif. Setiap area dipotong terhadap kanvas agar mode satu layar tetap berlaku.
- Area kosong di luar monitor dikeluarkan dari perhitungan. Dua layar yang bersentuhan mendapat jalur sambungan hanya sepanjang sisi yang berimpit. Bola dapat melintasi sambungan tersebut tanpa terpantul oleh batas internal.
- Pusat yang terlihat berada di `(x, z × sin(elevasi) − (y + radius) × cos(elevasi))`. Posisi aman menyisakan radius bola ditambah 12 piksel CSS untuk interaksi. Ketinggian lemparan dibatasi agar gambar bola tidak melewati sisi atas.
- Saat bola meninggalkan area, pusatnya dikembalikan ke titik aman terdekat. Komponen kecepatan yang mengarah keluar dibalik dengan faktor 0,72 saat bola bebas. Saat dipegang, posisi dikoreksi tanpa pantulan. Ujung benang ikut dibatasi.
- Host Rust memeriksa susunan monitor setiap dua detik meskipun mouse diam. Perubahan ukuran kanvas, pemilihan layar, dan perubahan area kerja menghitung ulang batas serta mengirim ulang area klik. Electron menggunakan peristiwa perubahan layar. Tanpa daftar area kerja, renderer memakai seluruh kanvas sebagai cadangan.
- Di macOS, mode semua layar memindahkan jendela ke layar yang berisi kursor. Di Windows, jendela dapat mencakup beberapa monitor sekaligus.

## Verifikasi

Jalankan `node --test tests/pet.test.cjs` dari direktori utama. Simulasi memuat kode renderer aplikasi dan memeriksa posisi bola saat diseret, dilempar, melintasi sambungan, serta ketika monitor dilepas. Jalankan `cargo test --locked --manifest-path rust/Cargo.toml` pada Windows atau macOS untuk memeriksa penyimpanan bahasa serta prioritas klik pada panel.

| Pemeriksaan manual | Hasil yang diharapkan |
| --- | --- |
| Buka aplikasi, seret judul ke monitor kedua, tutup dengan × lalu buka lewat ikon. | Panel kembali ke posisi terakhir dan semua tombol tetap dapat diklik. |
| Ubah ke English, keluar, lalu buka ulang. | Panel, menu, dan pesan bola memakai bahasa Inggris. Pengaturan lain tetap tersimpan. |
| Tempatkan monitor 1080 × 1920 di kiri pada (−1080, −580) dan monitor 1920 × 1080 pada (0, 0). | Bola dapat melewati sambungan di tengah dan memantul pada bagian yang menghadap ruang kosong. |
| Uji ukuran 65%, 100%, dan 200%, DPI berbeda, seret ke sudut, lalu tekan Ctrl+5. | Bola terlihat dan dapat diklik pada posisinya, termasuk saat melayang. |
| Lepas layar yang berisi bola, lalu pilih satu monitor. | Bola kembali ke area aktif dan area klik lama tidak tertinggal. |
