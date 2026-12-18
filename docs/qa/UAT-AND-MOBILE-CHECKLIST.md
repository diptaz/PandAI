# PandAI UAT & Mobile QA Checklist (`TC-15`)

- **Ruang Lingkup:** Evaluasi Usability (`NFR-USA-01`), Aksesibilitas & Layout (`NFR-USA-02`), Performa Mobile (`NFR-PER-04`), Kompatibilitas Android (`NFR-CMP-01`), dan Mitigasi `RSK-09` / `RSK-10`
- **Cakupan Fitur:** `6` User Story MVP (`US-01`, `US-04`, `US-05`, `US-06`, `US-07`, `US-11`)
- **PIC:** QA Lead (`@MaulidanFazri`) & Product Owner (`@diptaz`)
- **Status Eksekusi:** `PLANNED` (dijalankan menjelang rilis MVP ke `main` setelah seluruh layar MVP siap)

---

## 1. Kriteria Kelulusan & Mitigasi `RSK-10`

| Metrik | Target Wajib (`docs/nfr.md`) | Sumber Bukti |
| :--- | :--- | :--- |
| **Jumlah Responden (`RSK-10`)** | Minimal `5` mahasiswa aktif **di luar tim pengembang** | Daftar peserta & log sesi |
| **Skor UAT / SUS (`NFR-USA-01`)** | Rata-rata `>= 4.0 / 5.0` (skala Likert `1-5`) | Rekap Google Form / Tally |
| **Efisiensi Alur Inti (`NFR-USA-01`)** | Durasi transaksi inti `<= 15 detik`, *misclick rate* `< 10%` | Stopwatch / screen recording |
| **Aksesibilitas (`NFR-USA-02`)** | Kontras `>= 4.5:1` (WCAG AA), target sentuh `>= 48x48 dp`, `0%` *notch clipping* | Audit layar & Figma Contrast |
| **Performa Klien (`NFR-PER-04`)** | Cold start `<= 2.5s`, navigasi `<= 300 ms`, `>= 55-60 FPS`, RAM `<= 250 MB` | RN Perf Monitor (perangkat fisik) |
| **Kompatibilitas (`NFR-CMP-01`)** | Berjalan stabil di Android `11+` (API `30+`) | Uji perangkat Android fisik |

**Langkah Mitigasi `RSK-10`:** Jadwalkan minimal `7` kandidat responden mahasiswa (cadangan `2` orang) paling lambat H-7 sebelum demo MVP agar pengolahan skor Likert dan umpan balik kualitatif tidak mepet deadline PPT AoL.

---

## 2. Protokol Pelaksanaan Sesi UAT (`15-20` Menit / Responden)

1. **Persiapan:** Pastikan stack Backend + ML + PostgreSQL aktif dan aplikasi terbuka di perangkat Android fisik (`Android 11+`, Expo Go / dev build) menggunakan akun bersih.
2. **Briefing (`2` menit):** Jelaskan bahwa yang diuji adalah aplikasinya, bukan kemampuan peserta. Minta peserta berbicara keras (*think-aloud*) saat kebingungan.
3. **Observasi (`10-12` menit):** Berikan `6` skenario di Bagian 3 satu per satu **tanpa menunjuk tombol**. Catat durasi (detik), jumlah *misclick*, dan apakah selesai mandiri (`Pass`), dibantu (`Partial`), atau gagal (`Fail`).
4. **Kuesioner (`3-5` menit):** Peserta mengisi `8` pernyataan Likert (`1-5`) dan `3` pertanyaan terbuka di Bagian 4 segera setelah selesai.

---

## 3. Skenario Tugas UAT MVP (`UAT-01` s.d. `UAT-06`)

| ID | User Story | Instruksi Skenario untuk Responden | Kriteria Sukses | Target Waktu |
| :---: | :---: | :--- | :--- | :---: |
| **UAT-01** | `US-01` | Daftar akun baru, tutup lalu buka ulang aplikasi (atau login ulang) untuk memastikan sesi tetap aktif. | Registrasi berhasil, otomatis masuk onboarding, dan sesi login tersimpan tanpa error. | `<= 30s` (input akun) |
| **UAT-02** | `US-04` | Atur jam tidur (`23:00-05:00`), jam produktif (`08:00-20:00`), tambah 1 agenda rutin kuliah, dan tambah 2 mata kuliah dengan tingkat pemahaman berbeda (`1` dan `5`). | Semua preferensi tersimpan; input jam overlap ditolak dengan pesan yang mudah dipahami. | `<= 60s` (setup awal) |
| **UAT-03** | `US-05` | Tambah 1 tugas baru (`Laporan`, ukuran `10` halaman, deadline 2 hari lagi) lalu buka detail tugasnya. | Tugas tersimpan cepat; estimasi durasi ML (rentang jam + faktor penyebab) terbaca jelas. | `<= 15s` (alur inti) |
| **UAT-04** | `US-06` | Buka halaman **Hari Ini** dan sebutkan tugas mana yang paling mendesak dikerjakan serta alasannya. | Responden tepat mengidentifikasi tugas prioritas #1 dan memahami label alasan singkatnya. | `<= 10s` (alur inti) |
| **UAT-05** | `US-07` | Jalankan penjadwalan otomatis ke kalender; cek apakah ada sesi yang menabrak jam tidur/kuliah (dan amati pesan jika jadwal *overload*). | Slot belajar muncul di jam kosong tanpa bentrok; pesan *overload* / saran pecah tugas dipahami. | `<= 15s` (alur inti) |
| **UAT-06** | `US-11` | Isi form *review* pasca-sesi dengan durasi aktual, status `"Sebagian"`, dan rating pemahaman baru (`1-5`). | Form review tersimpan dan sisa durasi otomatis dijadwalkan ulang sebelum deadline. | `<= 15s` (alur inti) |

---

## 4. Kuesioner UAT (`NFR-USA-01`, Skala Likert `1-5`)

*Skala: `1` = Sangat Tidak Setuju, `2` = Tidak Setuju, `3` = Netral, `4` = Setuju, `5` = Sangat Setuju.*

### 4.1 Pernyataan Kuantitatif
1. Alur pendaftaran dan pengaturan waktu aktif/mata kuliah saat *onboarding* mudah diikuti tanpa penjelasan tambahan.
2. Formulir penambahan tugas cepat diisi dan tidak membingungkan.
3. Estimasi durasi pengerjaan tugas (rentang jam dan faktor pengaruh) terasa masuk akal dan membantu perencanaan saya.
4. Daftar urutan prioritas di halaman **Hari Ini** beserta label alasannya membantu saya memilih tugas yang harus dikerjakan lebih dulu.
5. Jadwal belajar otomatis yang disusun aplikasi bebas bentrok dengan jam tidur maupun jadwal kuliah saya.
6. Alur konfirmasi *review* pasca-sesi dan penjadwalan ulang sisa tugas mudah dipahami.
7. Tampilan teks, warna, tombol, dan tata letak aplikasi nyaman dibaca dan mudah ditekan di layar HP saya.
8. Secara keseluruhan, saya bersedia memakai PandAI untuk membantu mengatur tugas kuliah sehari-hari.

### 4.2 Pertanyaan Kualitatif (Terbuka)
1. Bagian atau tombol mana yang paling membuat kamu sempat ragu atau salah klik?
2. Apakah ada informasi di kartu tugas, estimasi durasi, atau jadwal yang masih kurang jelas?
3. Satu perbaikan apa yang paling kamu harapkan sebelum aplikasi ini dipakai rutin?

### 4.3 Log Rekapitulasi Responden (`Min. 5 Eksternal`)

| Responden | Perangkat & OS Android | Task Pass (`x/6`) | Rerata Waktu Inti (s) | Misclick Rate (%) | Skor Likert (`/5.0`) | Catatan Temuan Utama |
| :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| **R1** | *Isi tipe HP + Android ver* | - | - | - | - | - |
| **R2** | *Isi tipe HP + Android ver* | - | - | - | - | - |
| **R3** | *Isi tipe HP + Android ver* | - | - | - | - | - |
| **R4** | *Isi tipe HP + Android ver* | - | - | - | - | - |
| **R5** | *Isi tipe HP + Android ver* | - | - | - | - | - |
| **Rerata** | **Target: Android 11+** | **>= 5/6** | **`<= 15s`** | **`< 10%`** | **`>= 4.0`** | **Lulus jika seluruh target terpenuhi** |

---

## 5. Checklist Audit Mobile QA (`NFR-USA-02`, `NFR-PER-04`, `NFR-CMP-01`)

### 5.1 Aksesibilitas & Tata Letak (`NFR-USA-02`, `RSK-09`)
- [ ] Seluruh teks utama, label alasan prioritas, dan tombol aksi memenuhi kontras WCAG 2.1 AA (`>= 4.5:1`).
- [ ] Seluruh tombol, input, dan chip pilihan memiliki area sentuh minimal `48x48 dp` tanpa tumpang tindih.
- [ ] Tidak ada teks/header terpotong *notch* / *status bar* (`SafeAreaView` aktif) maupun tertutup *navigation bar* bawah.
- [ ] Saat *keyboard* Android muncul pada form daftar, login, onboarding, tambah tugas, dan review, tombol simpan tetap dapat diakses (scroll tidak macet).
- [ ] Judul tugas dan nama mata kuliah panjang (mis. `> 40` karakter) ter-wrap atau *ellipsize* rapi tanpa meluap keluar kartu.

### 5.2 Performa & Stabilitas Klien (`NFR-PER-04`)
- [ ] *Cold start* aplikasi sampai layar pertama interaktif `<= 2.5 detik` di perangkat fisik.
- [ ] Perpindahan antar-tab/layar utama (`Hari Ini`, `Tugas`, `Jadwal`, `Profil`) terasa responsif (`<= 300 ms`).
- [ ] *Scroll* daftar tugas dan kalender stabil di `>= 55-60 FPS` (pantau lewat RN Perf Monitor, frame drop `< 2%`).
- [ ] Konsumsi RAM selama 5 menit pemakaian normal tetap `<= 250 MB` tanpa *force close*.

### 5.3 Kompatibilitas & Kondisi Tepi (`NFR-CMP-01`, `FR-PRD-02`)
- [ ] Teruji di minimal 1 perangkat fisik Android `11+` (API `30+`) dengan rasio layar `19.5:9` atau `20:9`.
- [ ] Saat koneksi internet/backend terputus sementara, muncul pesan error Bahasa Indonesia yang jelas dan aplikasi tidak *crash* (tidak *infinite loading*).
- [ ] Saat `ml-service` mati, tugas tetap dapat dibuat dan tampilan menampilkan teks fallback `"estimasi belum tersedia"` dengan rapi.
- [ ] Saat token sesi habis / tidak valid, aplikasi mengarahkan kembali ke layar login dengan bersih tanpa data akun lama tertinggal.

---

## 6. Kriteria Go / No-Go Rilis MVP (`integration/pandai -> main`)

- **GO:** Seluruh `>= 5` responden selesai, rata-rata Likert `>= 4.0/5.0`, `0` bug *crash* / *blocker* pada `6` skenario MVP, dan seluruh item kritis di Bagian 5 lulus.
- **NO-GO:** Ditemukan *crash* / `HTTP 500` pada alur MVP, teks terpotong menghalangi tombol utama, atau skor UAT `< 4.0/5.0` -> catat temuan di Jira, lakukan perbaikan, lalu ulangi verifikasi skenario terdampak.
