**PandAI**

# **Functional Requirements Document**

# **Purpose of the Functional Requirements**

Dokumen ini mendefinisikan kebutuhan fungsional (Functional Requirements / FR) aplikasi PandAI, yaitu perilaku yang harus dapat dilakukan sistem untuk pengguna. Setiap FR diturunkan dari user story dan acceptance criteria di Product Backlog, ditulis atomik (satu perilaku per requirement), dan dapat diverifikasi oleh QA melalui test case. Atribut kualitas seperti latensi, keamanan, dan kompatibilitas tidak dibahas disini, melainkan di dokumen Non-Functional Requirements.

# **Overview of the Functional Requirements**

## **Summary of Requirements**

| FR ID | Requirement | User Story | Priority / Release |
| :---- | :---- | :---- | :---- |
| **FR-AUT-01** | Registrasi Akun | US-1 | Must / MVP |
| **FR-AUT-02** | Pengalihan ke Onboarding | US-1 | Must / MVP |
| **FR-AUT-03** | Login Kredensial Valid | US-1 | Must / MVP |
| **FR-AUT-04** | Persistensi Sesi Login | US-1 | Must / MVP |
| **FR-AUT-05** | Penolakan Kredensial Salah | US-1 | Must / MVP |
| **FR-ONB-01** | Pengaturan Waktu Aktif | US-4 | Must / MVP |
| **FR-ONB-02** | Agenda Rutin Berulang | US-4 | Must / MVP |
| **FR-ONB-03** | Mata Kuliah dan Pemahaman Awal | US-4 | Must / MVP |
| **FR-ONB-04** | Batas Waktu Penjadwalan | US-4 | Must / MVP |
| **FR-TSK-01** | Input Tugas Manual | US-5, US-6, US-7 | Must / MVP |
| **FR-TSK-02** | Durasi Tugas Opsional | US-5, US-6, US-7 | Must / MVP |
| **FR-PRD-01** | Estimasi Durasi Tugas | US-5 | Must / MVP |
| **FR-PRD-02** | Fallback Model Tidak Aktif | US-5 | Must / MVP |
| **FR-PRI-01** | Urutan Prioritas Harian | US-6 | Must / MVP |
| **FR-PRI-02** | Alasan Prioritas | US-6 | Must / MVP |
| **FR-SCH-01** | Penjadwalan Otomatis | US-7 | Must / MVP |
| **FR-SCH-02** | Peringatan Jadwal Tidak Muat | US-7 | Must / MVP |
| **FR-SCH-03** | Saran Pecah atau Geser Tugas | US-7 | Must / MVP |
| **FR-NTF-01** | Izin Notifikasi Android | US-11, US-10 | Must / MVP |
| **FR-NTF-02** | Penanganan Izin Ditolak | US-11, US-10 | Must / MVP |
| **FR-REV-01** | Notifikasi Review Sesi | US-11 | Must / MVP |
| **FR-REV-02** | Konfirmasi Durasi Aktual | US-11 | Must / MVP |
| **FR-REV-03** | Rating Pemahaman Sesi | US-11 | Must / MVP |
| **FR-REV-04** | Data Latih dari Durasi Aktual | US-11 | Must / MVP |
| **FR-PRD-03** | Personalisasi Estimasi | US-5 | Should / Rilis 2 |
| **FR-REV-05** | Penjadwalan Ulang Sisa Durasi | US-11 | Should / Rilis 2 |
| **FR-REV-06** | Sesi Tanpa Konfirmasi | US-11 | Should / Rilis 2 |
| **FR-INP-01** | Ekstraksi Tugas dari Kalimat | US-2 | Should / Rilis 2 |
| **FR-INP-02** | Koreksi Hasil Ekstraksi | US-2 | Should / Rilis 2 |
| **FR-INP-03** | Kolom Tidak Terbaca | US-2 | Should / Rilis 2 |
| **FR-IMP-01** | Koneksi Google Calendar | US-3 | Could / Rilis 2 |
| **FR-IMP-02** | Sinkronisasi Event Kalender | US-3 | Could / Rilis 2 |
| **FR-IMP-03** | Ekstraksi Screenshot Jadwal | US-3 | Could / Rilis 2 |
| **FR-IMP-04** | Konfirmasi Daftar Kelas | US-3 | Could / Rilis 2 |
| **FR-IMP-05** | Gagal Baca Screenshot | US-3 | Could / Rilis 2 |
| **FR-REC-01** | Saran Sesi Belajar | US-8 | Should / Rilis 2 |
| **FR-REC-02** | Terima Saran Sesi | US-8 | Should / Rilis 2 |
| **FR-REC-03** | Ganti Saran Sesi | US-8 | Should / Rilis 2 |
| **FR-ADJ-01** | Tandai Kelas Batal | US-9 | Could / Rilis 2 |
| **FR-ADJ-02** | Saran Kegiatan Pengganti | US-9 | Could / Rilis 2 |
| **FR-ADJ-03** | Terima Kegiatan Pengganti | US-9 | Could / Rilis 2 |
| **FR-ADJ-04** | Geser Sesi di Timeline | US-9 | Could / Rilis 2 |
| **FR-ADJ-05** | Preferensi dari Pergeseran | US-9 | Could / Rilis 2 |
| **FR-REM-01** | Pengingat Sebelum Sesi | US-10 | Should / Rilis 2 |
| **FR-REM-02** | Atur Jeda Pengingat | US-10 | Should / Rilis 2 |
| **FR-REM-03** | Tunda Sesi | US-10 | Should / Rilis 2 |
| **FR-REM-04** | Lewati Sesi | US-10 | Should / Rilis 2 |
| **FR-SUM-01** | Ringkasan Mingguan | US-12 | Could / Rilis 2 |
| **FR-SUM-02** | Penanda Pemahaman Turun | US-12 | Could / Rilis 2 |

## **Release & Scope Context**

* Platform: aplikasi mobile Android (Expo / React Native) dengan backend NestJS dan layanan ML FastAPI.  
* MVP (rilis 20 Januari 2027, 24 FR): US-1, US-4, US-5, US-6, US-7, dan US-11, ditambah FR pendukung input tugas manual (FR-TSK) dan izin notifikasi (FR-NTF).  
* Rilis 2 (21 Januari sampai 28 Februari 2027, 25 FR): US-2, US-3, US-8, US-9, US-10, US-12, serta acceptance criteria lanjutan US-5 dan US-11.  
* Prioritas mengikuti MoSCoW pada Product Backlog. Penomoran FR memakai kode area fitur: AUT (autentikasi), ONB (onboarding), TSK (tugas), PRD (prediksi), PRI (prioritas), SCH (penjadwalan), NTF (notifikasi), REV (review sesi), INP (input kalimat), IMP (impor jadwal), REC (rekomendasi), ADJ (penyesuaian jadwal), REM (pengingat), dan SUM (ringkasan).  
* Metode verifikasi mengacu pada ISO/IEC/IEEE 29148: Uji (menjalankan sistem dengan data uji dan membandingkan hasil), Demonstrasi, Inspeksi (memeriksa kode, database, atau konfigurasi), dan Analisis.

## **Detailed Functional Requirements**

| FR ID | User Story | Description | Acceptance Criteria | Verification Method |
| :---- | :---- | :---- | :---- | :---- |
| **FR-AUT-01** | US-1 (KAN-55) | Sistem harus memungkinkan pengguna membuat akun dengan nama, email, dan password; ketiga kolom wajib diisi. | Given pengguna belum punya akun, When mengisi nama, email, dan password yang valid lalu menekan Daftar, Then akun baru tersimpan. | Uji |
| **FR-AUT-02** | US-1 (KAN-55) | Sistem harus mengarahkan pengguna ke halaman pengaturan waktu aktif setelah registrasi berhasil. | Given registrasi berhasil, When akun tersimpan, Then halaman pengaturan waktu aktif ditampilkan. | Uji |
| **FR-AUT-03** | US-1 (KAN-55) | Sistem harus mengautentikasi pengguna dengan email dan password, lalu menampilkan halaman Hari Ini. | Given akun terdaftar, When login dengan email dan password yang benar, Then halaman Hari Ini ditampilkan. | Uji |
| **FR-AUT-04** | US-1 (KAN-55) | Sistem harus mempertahankan sesi login sehingga pengguna tidak perlu login ulang saat aplikasi dibuka kembali. | Given pengguna sudah login, When aplikasi ditutup lalu dibuka kembali, Then halaman Hari Ini tampil tanpa login ulang. | Uji |
| **FR-AUT-05** | US-1 (KAN-55) | Sistem harus menampilkan pesan "email atau password salah" saat kredensial tidak valid. | Given akun terdaftar, When login dengan password yang salah, Then pesan kesalahan tampil dan pengguna tetap di halaman login. | Uji |
| **FR-ONB-01** | US-4 (KAN-11) | Sistem harus menyediakan form onboarding untuk jam tidur dan jam produktif *(catatan PO 2026-12-15: batas jam belajar per hari dibatalkan/di-ignore untuk MVP)*. | Given pengguna baru selesai registrasi, When mengisi dan menyimpan form jam tidur dan jam produktif, Then kedua pengaturan tersimpan. | Uji |
| **FR-ONB-02** | US-4 (KAN-11) | Sistem harus memungkinkan pengguna menambahkan agenda rutin berulang dengan nama dan rentang waktu (jam mulai dan jam selesai) yang wajib diisi. | Given form agenda rutin terbuka, When nama atau rentang waktu dikosongkan lalu disimpan, Then penyimpanan ditolak dengan pesan kolom wajib. | Uji |
| **FR-ONB-03** | US-4 (KAN-11) | Sistem harus memungkinkan pengguna mendaftarkan mata kuliah aktif (nama wajib) beserta tingkat pemahaman awal skala 1 sampai 5\. | Given onboarding berjalan, When pengguna menambahkan mata kuliah dengan rating 1 sampai 5, Then mata kuliah dan rating tersimpan. | Uji |
| **FR-ONB-04** | US-4 (KAN-11) | Sistem harus menjadwalkan sesi belajar hanya di dalam jam aktif dan di luar waktu agenda rutin pengguna. | Given pengaturan waktu aktif tersimpan, When jadwal disusun, Then tidak ada sesi di luar jam aktif atau di waktu agenda rutin. | Uji |
| **FR-TSK-01** | US-5, US-6, US-7 (tiket Jira belum ada) | Sistem harus menyediakan form tambah tugas manual dengan nama tugas, mata kuliah, dan deadline sebagai kolom wajib. | Given form tugas terbuka, When nama tugas, mata kuliah, atau deadline kosong lalu disimpan, Then penyimpanan ditolak dengan pesan kolom wajib. | Uji |
| **FR-TSK-02** | US-5, US-6, US-7 (tiket Jira belum ada) | Sistem harus menerima tugas tanpa input durasi dari pengguna; kolom durasi bersifat opsional. | Given kolom durasi dikosongkan, When tugas disimpan, Then tugas tersimpan dan durasi diisi dari estimasi sistem. | Uji |
| **FR-PRD-01** | US-5 (KAN-12) | Sistem harus menampilkan estimasi durasi tugas dalam rentang jam beserta faktor utamanya pada detail tugas. | Given tugas tersimpan, When detail tugas dibuka, Then rentang estimasi durasi (jam) dan faktor utamanya tampil. | Uji |
| **FR-PRD-02** | US-5 (KAN-12) | Sistem harus tetap menyimpan dan menampilkan tugas dengan keterangan estimasi belum tersedia saat layanan prediksi tidak aktif. | Given layanan prediksi tidak dapat dihubungi, When tugas disimpan lalu dibuka, Then tugas tampil dengan keterangan estimasi belum tersedia. | Uji |
| **FR-PRI-01** | US-6 (KAN-13) | Sistem harus mengurutkan tugas di halaman Hari Ini berdasarkan skor prioritas dari deadline, estimasi durasi, bobot tugas, dan tingkat pemahaman mata kuliah. | Given ada beberapa tugas aktif, When halaman Hari Ini dibuka, Then tugas terurut dari skor prioritas tertinggi. | Uji |
| **FR-PRI-02** | US-6 (KAN-13) | Sistem harus menampilkan alasan prioritas pada setiap tugas yang memuat sisa waktu menuju deadline dan estimasi durasi. | Given daftar prioritas tampil, When pengguna melihat sebuah tugas, Then alasan seperti "deadline 2 hari, butuh sekitar 4 jam" tampil. | Uji |
| **FR-SCH-01** | US-7 (KAN-15) | Sistem harus menempatkan tugas ke waktu kosong sesuai urutan prioritas tanpa bentrok dengan kuliah, agenda rutin, dan jam tidur. | Given ada tugas dan waktu kosong, When jadwal dibuat, Then tidak ada sesi yang bentrok dan urutannya mengikuti prioritas. | Uji |
| **FR-SCH-02** | US-7 (KAN-15) | Sistem harus menampilkan peringatan jika total estimasi durasi tugas melebihi waktu kosong sebelum deadline. | Given total durasi melebihi waktu kosong sebelum deadline, When jadwal dibuat, Then peringatan jadwal tidak muat tampil. | Uji |
| **FR-SCH-03** | US-7 (KAN-15) | Sistem harus menyarankan tugas yang perlu dipecah atau digeser saat peringatan jadwal tidak muat ditampilkan. | Given peringatan jadwal tidak muat tampil, When pengguna membukanya, Then daftar tugas yang disarankan untuk dipecah atau digeser tampil. | Uji |
| **FR-NTF-01** | US-11, US-10 (KAN-17) | Sistem harus meminta izin notifikasi Android kepada pengguna sebelum notifikasi pertama dikirim. | Given aplikasi berjalan di Android 13 atau lebih baru dan izin belum diberikan, When notifikasi pertama akan diaktifkan, Then dialog izin notifikasi sistem Android muncul. | Uji |
| **FR-NTF-02** | US-11, US-10 (KAN-17) | Sistem harus menampilkan penjelasan dan tombol menuju pengaturan notifikasi Android jika izin notifikasi ditolak. | Given pengguna menolak izin notifikasi, When membuka pengaturan notifikasi di aplikasi, Then pesan notifikasi tidak aktif dan tombol Buka Pengaturan tampil. | Uji |
| **FR-REV-01** | US-11 (KAN-17) | Sistem harus mengirim notifikasi review hasil sesi setelah sesi belajar berakhir. | Given sesi belajar terjadwal dan izin notifikasi aktif, When waktu sesi berakhir, Then notifikasi review hasil sesi muncul. | Uji |
| **FR-REV-02** | US-11 (KAN-17) | Sistem harus memungkinkan pengguna mengonfirmasi durasi aktual sesi melalui form review. | Given form review dibuka, When pengguna mengisi durasi aktual dan menyimpan, Then durasi aktual tersimpan pada sesi. | Uji |
| **FR-REV-03** | US-11 (KAN-17) | Sistem harus memungkinkan pengguna memberi rating pemahaman skala 1 sampai 5 untuk setiap sesi. | Given form review dibuka, When pengguna memilih rating 1 sampai 5 dan menyimpan, Then rating tersimpan pada sesi. | Uji |
| **FR-REV-04** | US-11 (KAN-17) | Sistem harus menyimpan durasi aktual yang dikonfirmasi sebagai data latih model estimasi durasi. | Given durasi aktual dikonfirmasi, When data tersimpan, Then data tersebut tercatat di dataset latih model. | Inspeksi |
| **FR-PRD-03** | US-5 (KAN-12) | Sistem harus menyesuaikan estimasi durasi dengan kebiasaan pengguna setelah tercatat minimal 5 tugas dengan durasi aktual. | Given minimal 5 tugas memiliki durasi aktual, When tugas baru dibuat, Then estimasi memakai model yang dipersonalisasi. | Uji |
| **FR-REV-05** | US-11 (KAN-17) | Sistem harus memindahkan sisa durasi ke waktu kosong berikutnya sebelum deadline jika pengguna menjawab Sebagian atau Belum. | Given pengguna menjawab Sebagian atau Belum, When jadwal disusun ulang, Then sisa durasi terjadwal sebelum deadline. | Uji |
| **FR-REV-06** | US-11 (KAN-17) | Sistem harus menganggap sesi belum selesai jika tidak dikonfirmasi dalam 24 jam setelah sesi berakhir. | Given sesi tidak dikonfirmasi selama 24 jam, When jadwal disusun ulang, Then sesi berstatus belum selesai. | Uji |
| **FR-INP-01** | US-2 (KAN-9) | Sistem harus mengekstrak judul, mata kuliah, tipe, deadline, dan ukuran tugas dari satu kalimat bebas. | Given pengguna mengetik "laporan DB 10 halaman deadline Jumat", When kalimat dikirim, Then kelima kolom terisi otomatis sebelum tugas disimpan. | Uji |
| **FR-INP-02** | US-2 (KAN-9) | Sistem harus menampilkan hasil ekstraksi dalam form yang dapat dikoreksi pengguna sebelum tugas disimpan. | Given hasil ekstraksi tampil, When pengguna mengubah salah satu kolom lalu menyimpan, Then tugas tersimpan dengan nilai yang sudah dikoreksi. | Uji |
| **FR-INP-03** | US-2 (KAN-9) | Sistem harus mengosongkan kolom yang tidak dapat diekstrak dari kalimat agar diisi manual oleh pengguna. | Given sebagian kalimat tidak terbaca, When hasil ekstraksi tampil, Then kolom terkait kosong dan dapat diisi manual. | Uji |
| **FR-IMP-01** | US-3 (KAN-10) | Sistem harus memungkinkan pengguna menghubungkan akun Google Calendar ke PandAI. | Given pengguna belum terhubung, When menyelesaikan proses otorisasi Google, Then status Google Calendar tampil terhubung. | Uji |
| **FR-IMP-02** | US-3 (KAN-10) | Sistem harus menyinkronkan penambahan, perubahan, dan penghapusan event Google Calendar ke jadwal PandAI. | Given Google Calendar terhubung, When event ditambah, diubah, atau dihapus, Then perubahan yang sama muncul di jadwal PandAI. | Uji |
| **FR-IMP-03** | US-3 (KAN-10) | Sistem harus mengekstrak daftar kelas (mata kuliah, hari, jam, ruang) dari screenshot jadwal kuliah yang dipilih dari galeri perangkat. | Given screenshot jadwal yang terbaca, When diunggah, Then daftar kelas berisi mata kuliah, hari, jam, dan ruang dihasilkan. | Uji |
| **FR-IMP-04** | US-3 (KAN-10) | Sistem harus menampilkan daftar kelas hasil ekstraksi untuk dikonfirmasi pengguna sebelum disimpan. | Given daftar kelas hasil ekstraksi tampil, When pengguna menekan Konfirmasi, Then kelas tersimpan ke jadwal. | Uji |
| **FR-IMP-05** | US-3 (KAN-10) | Sistem harus menampilkan pesan gagal dan menawarkan input manual jika screenshot jadwal tidak terbaca. | Given screenshot tidak terbaca, When proses selesai, Then pesan gagal dan tombol input manual ditampilkan. | Uji |
| **FR-REC-01** | US-8 (KAN-14) | Sistem harus mengisi waktu kosong tersisa dengan saran sesi belajar (mata kuliah, topik, durasi) dari mata kuliah dengan tingkat pemahaman terendah. | Given masih ada waktu kosong setelah semua tugas terjadwal, When jadwal dibuat, Then saran sesi dari mata kuliah dengan pemahaman terendah tampil. | Uji |
| **FR-REC-02** | US-8 (KAN-14) | Sistem harus menyimpan saran sesi belajar ke jadwal saat pengguna menekan Terima. | Given saran sesi tampil, When pengguna menekan Terima, Then sesi tersimpan di jadwal. | Uji |
| **FR-REC-03** | US-8 (KAN-14) | Sistem harus menampilkan saran sesi belajar lain saat pengguna menekan Ganti. | Given saran sesi tampil, When pengguna menekan Ganti, Then saran yang berbeda ditampilkan. | Uji |
| **FR-ADJ-01** | US-9 (KAN-16) | Sistem harus memungkinkan pengguna menandai kelas sebagai batal. | Given kelas tampil di jadwal, When pengguna menekan Tandai Batal, Then status kelas berubah menjadi batal. | Uji |
| **FR-ADJ-02** | US-9 (KAN-16) | Sistem harus menampilkan saran kegiatan pengganti untuk waktu kelas yang batal. | Given kelas ditandai batal, When status tersimpan, Then saran kegiatan pengganti untuk waktu tersebut tampil. | Uji |
| **FR-ADJ-03** | US-9 (KAN-16) | Sistem harus menyimpan kegiatan pengganti ke jadwal saat pengguna menerima saran tersebut. | Given saran kegiatan pengganti tampil, When pengguna menekan Terima, Then kegiatan pengganti tersimpan pada waktu kelas yang batal. | Uji |
| **FR-ADJ-04** | US-9 (KAN-16) | Sistem harus memungkinkan pengguna menggeser sesi ke waktu lain di timeline dengan gestur tekan lama lalu geser, dan menyimpan perubahannya. | Given jadwal tampil di timeline, When pengguna menekan lama sebuah sesi lalu menggesernya, Then sesi tersimpan di waktu baru. | Uji |
| **FR-ADJ-05** | US-9 (KAN-16) | Sistem harus mencatat setiap pergeseran sesi oleh pengguna sebagai preferensi jadwal. | Given pengguna menggeser sesi, When perubahan tersimpan, Then catatan preferensi baru tersimpan di database. | Inspeksi |
| **FR-REM-01** | US-10 (KAN-18) | Sistem harus mengirim notifikasi pengingat sebelum sesi belajar dimulai dengan jeda default 10 menit. | Given ada sesi terjadwal dan izin notifikasi aktif, When 10 menit sebelum sesi dimulai, Then notifikasi pengingat muncul. | Uji |
| **FR-REM-02** | US-10 (KAN-18) | Sistem harus memungkinkan pengguna mengubah jeda waktu pengingat sebelum sesi. | Given pengguna mengubah jeda pengingat menjadi 30 menit, When 30 menit sebelum sesi berikutnya dimulai, Then notifikasi pengingat muncul. | Uji |
| **FR-REM-03** | US-10 (KAN-18) | Sistem harus menunda sesi selama 15 menit saat pengguna menekan Tunda pada notifikasi pengingat. | Given notifikasi pengingat tampil, When pengguna menekan Tunda, Then waktu mulai sesi mundur 15 menit. | Uji |
| **FR-REM-04** | US-10 (KAN-18) | Sistem harus menandai sesi sebagai dilewati saat pengguna menekan Lewati pada notifikasi pengingat. | Given notifikasi pengingat tampil, When pengguna menekan Lewati, Then status sesi berubah menjadi dilewati. | Uji |
| **FR-SUM-01** | US-12 (KAN-19) | Sistem harus menampilkan ringkasan mingguan berisi tugas selesai dibanding terencana, jam belajar dan tingkat pemahaman per mata kuliah, akurasi estimasi, serta perbandingan dengan minggu lalu. | Given sudah berjalan satu minggu, When halaman ringkasan dibuka, Then kelima komponen ringkasan tampil. | Uji |
| **FR-SUM-02** | US-12 (KAN-19) | Sistem harus memberi tanda pada mata kuliah yang tingkat pemahamannya turun dibanding minggu lalu. | Given pemahaman suatu mata kuliah turun dari minggu lalu, When ringkasan ditampilkan, Then mata kuliah tersebut diberi tanda. | Uji |
