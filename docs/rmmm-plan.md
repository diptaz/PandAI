

**PandAI**

# **RISK MITIGATION, MONITORING, AND MANAGEMENT (RMMM) & SECURITY PLAN**

# **01 CONTEXT & SCOPE**

1. ## **Project Context**

PandAI adalah aplikasi mobile perencanaan belajar cerdas yang mengotomatisasi penyusunan jadwal kuliah dan tugas mahasiswa. Sistem dibangun dengan arsitektur terdistribusi: Mobile Client (Expo SDK 58 / React Native 0.88), Core Backend & Constraint Scheduler (NestJS 12 / Node.js 26 LTS), Machine Learning Inference Service (FastAPI / Python 3.15.2 / Scikit-learn 1.8), serta basis data relasional (PostgreSQL 18). Pelatihan model durasi tugas menggunakan dataset publik OULAD (Kuzilek dkk., 2017\) dan SiP Task Effort Estimation (Jones & Cullum, 2019).

2. ## **Scope & Intent of RMMM & Security Plan**

Dokumen RMMM (Risk Mitigation, Monitoring, and Management) ini disusun untuk memenuhi kriteria penilaian LO3 AoL Software Engineering (Risk Analysis, Security, and Testing) dan menjamin kepatuhan aturan AoL Machine Learning. Cakupan dokumen meliputi: (1) Identifikasi & kuantifikasi risiko proyek/teknis (12 User Story & 31 item Kanban KAN-21..52), (2) Strategi mitigasi proaktif, indikator monitoring, dan rencana kontingensi (management), serta (3) Analisis kerentanan keamanan (Secure SDLC) pada autentikasi, input AI/LLM, dan isolasi data.

# **02 RISK TAXONOMY DEFINITIONS**

| Likelihood Scale | Probability | Impact Scale | Definition |
| :---- | :---- | :---- | :---- |
| 1 (Very Unlikely) | 10-20% | 1 (Negligible) | Kesalahan kosmetik UI atau keterlambatan minor \< 2 jam yang tidak memengaruhi fungsi utama MVP. |
| 2 (Unlikely) | 25-35% | 2 (Marginal) | Fitur pendukung (Should/Could) terhambat sebagian, namun masih memiliki workaround manual yang jelas. |
| 3 (Likely) | 40-55% | 3 (Critical) | Degradasi performa signifikan atau kegagalan salah satu dari 6 fitur inti MVP (US-1, 4, 5, 6, 7, 11). |
| 4 (Highly Likely) | \>= 60% | 4 (Catastrophic) | Pelanggaran syarat mutlak AoL (latensi ML \>= 100 ms, memakai AutoML, atau aplikasi crash saat demo). |

## **Risk Assessment Matrix**

| IMPACT / LIKELIHOOD | Negligible<br>(1) | Marginal<br>(2) | Critical<br>(3) | Catastrophic<br>(4) |
| ----: | ----- | ----- | ----- | ----- |
| **Highly Likely (4)** | 4 | 8 | 12 | 16 |
| **Likely (3)** | 3 | 6 | 9 | 12 |
| **Unlikely (2)** | 2 | 4 | 6 | 8 |
| **Very Unlikely (1)** | 1 | 2 | 3 | 4 |

* **Zona Merah (9–16):** Skor 9 – 16 (HIGH / CRITICAL — Mitigation Required): Wajib dilakukan tindakan mitigasi arsitektural segera sebelum pengembangan fitur berlanjut dan diawasi ketat setiap minggu.  
* **Zona Kuning (4–8):** Skor 4 – 8 (MEDIUM — Monitor & Mitigate): Dikelola dengan kontrol otomatis pada CI/CD, skema validasi, dan fallback handling agar tidak naik ke zona merah.  
* **Zona Hijau (1–3):** Skor 1 – 3 (LOW — Accepted): Risiko diterima dengan pemantauan standar saat pengujian fungsional rutin.

# **03 RISK IDENTIFICATION METHOD**

| MITIGATION REQUIRED (High / Critical) | MONITOR & MITIGATE (Medium) | ACCEPTED (Low) |
| :---- | :---- | :---- |
| RSK-01:<br>Latensi ML FastAPI \>= 100 ms (Score: 8/Catastrophic) | RSK-05:<br>Timeout / Gagal Parsing LLM Teks & Vision (Score: 6 \- Medium) | RSK-09:<br>Perbedaan Minor Proporsi Layar Device Android/iOS (Score: 2 \- Low) |
| RSK-02:<br>Pelanggaran Aturan AoL ML / AutoML (Score: 8/Catastrophic) | RSK-06:<br>Domain Shift & Cold-Start User \< 5 Tugas (Score: 6 \- Medium) | RSK-10:<br>Keterlambatan Jadwal Responden UAT Eksternal (Score: 3 \- Low) |
| RSK-03:<br>Mismatch API Contract & DDL SQL (Score: 9 \- High) | RSK-07:<br>Inkonsistensi Environment Antar-Laptop (Score: 6 \- Medium) |  |
| RSK-04:<br>Bentrok Jadwal & Race Condition ACID (Score: 9 \- High) | RSK-08:<br>Scope Creep 31 Item Kanban vs Deadline MVP (Score: 6 \- Medium) |  |

# **04 MASTER RISK REGISTER & RISK EXPOSURE (RE) CALCULATION**

| Risk ID | Kategori & Jira | Risk Statement | Prob (L) | Impact (I) | Score | RE |
| ----- | ----- | ----- | ----- | ----- | ----- | ----- |
| **RSK-01** | Performance / ML (KAN-26) PIC: ML & QA | IF model regresi .pkl dimuat ulang dari disk setiap request HTTP, THEN latensi inferensi FastAPI melampaui batas wajib AoL ML (\< 100 ms). | 2 (30%) | 4 (Catastrophic) | 8 (Critical) | 3.0 jam |
| **RSK-02** | Academic Compliance (KAN-25) PIC: ML & QA | IF tim ML memakai pustaka AutoML, tidak melakukan preprocessing manual, atau memakai LLM sebagai model utama, THEN proyek didiskualifikasi pada penilaian AoL ML. | 2 (25%) | 4 (Catastrophic) | 8 (Critical) | 4.0 jam |
| **RSK-03** | Integration / DB (KAN-22, 26\) PIC: BE, FE & ML | IF skema JSON pada API Contract berbeda dengan DDL SQL PostgreSQL (mis. POST /auth/register belum mengirim field name & jam aktif yang NOT NULL di tabel users, atau 6 kolom logging ML pada Modul 9 belum ditambahkan ke CREATE TABLE tasks), THEN integrasi BE–FE–ML gagal (HTTP 500 / Query Error). | 3 (50%) | 3 (Critical) | 9 (High) | 6.0 jam |
| **RSK-04** | Data Integrity (KAN-31, 45, 52\) PIC: BE | IF algoritma auto-scheduler atau drag-and-drop berjalan paralel tanpa transaksi ACID, THEN sesi belajar menabrak jam tidur/kuliah (US-4) atau terjadi double-booking. | 3 (40%) | 3 (Critical) | 9 (High) | 4.8 jam |
| **RSK-05** | External AI API (KAN-23, 40\) PIC: BE & FE | IF API LLM eksternal mengalami timeout atau gagal membaca kalimat tugas (US-2) / screenshot buram (US-3), THEN aplikasi hang atau gagal menyimpan tugas. | 3 (45%) | 2 (Marginal) | 6 (Medium) | 3.6 jam |
| **RSK-06** | ML Generalization (KAN-25, 42\) PIC: ML | IF model yang dilatih dari dataset OULAD & SiP mengalami domain shift atau user baru belum punya 5 tugas selesai (US-5), THEN prediksi durasi meleset jauh. | 3 (40%) | 2 (Marginal) | 6 (Medium) | 3.2 jam |
| **RSK-07** | Environment / DevOps (All) PIC: QA | IF versi Python 3.15.2, Node 26, atau Postgres 18 berbeda antar-perangkat anggota tim, THEN aplikasi error saat digabung di branch integration/pandai. | 2 (35%) | 3 (Critical) | 6 (Medium) | 2.8 jam |
| **RSK-08** | Project Scope (KAN-21..52) PO | IF tim mengerjakan fitur Should/Could sebelum 6 fitur inti MVP (US-1, 4, 5, 6, 7, 11\) selesai, THEN aplikasi gagal demo tepat waktu pada target MVP. | 3 (45%) | 2 (Marginal) | 6 (Medium) | 4.5 jam |
| **RSK-09** | UI Compatibility (KAN-21..52) PIC: FE | IF komponen layar Expo tidak dibungkus SafeAreaView atau rasio kontras \< 4.5:1, THEN teks terpotong notch iPhone 16 (\~59px) atau sulit dibaca. | 1 (20%) | 2 (Marginal) | 2 (Low) | 0.8 jam |
| **RSK-10** | UAT Execution (AoL LO3) PIC: PO & QA | IF rekrutmen minimal 5 responden mahasiswa eksternal dilakukan terlalu mepet deadline, THEN pengolahan data Likert & kualitatif untuk PPT terlambat. | 1 (20%) | 3 (Critical) | 3 (Low) | 1.2 jam |

# **05 DETAILED RMMM PLAN**

| Risk ID & Referensi | Risk Mitigation (Pencegahan Proaktif) | Risk Monitoring (Indikator & Tools Ukur) | Risk Management (Contingency Plan) |
| :---- | :---- | :---- | :---- |
| RSK-01<br>Latensi ML \>= 100 ms<br>(NFR-PER-01) |  Menggunakan algoritma regresi klasik ringan (Ridge/Lasso/RandomForest/GradientBoosting dengan kedalaman pohon terkendali) di Scikit-learn 1.8. Memuat artefak model (.pkl) dan encoder/scaler satu kali ke memori RAM saat fase lifespan startup FastAPI (dilarang memanggil joblib.load() di dalam fungsi endpoint).  |  Eksekusi otomatis test\_predict\_duration\_latency\_under\_100ms di Pytest pada setiap Pull Request GitHub Actions. Pengujian beban 1.000 request beruntun menggunakan Grafana k6 (target P95 \<= 60 ms, P99 \< 100 ms).  |  Jika latensi \> 100 ms: kurangi parameter n\_estimators / max\_depth model tree-based, aktifkan caching hasil prediksi untuk vektor fitur identik, dan lakukan warm-up request saat kontainer menyala.  |
| RSK-02<br>Kepatuhan AoL ML<br>(NFR-COM-01) |  Menulis seluruh tahapan pembersihan data OULAD & SiP, encoding kategori, dan scaling secara manual menggunakan Pandas 3.0 & NumPy 2.0 sebelum split train/val/test. Membatasi LLM hanya sebagai parser teks/gambar di NestJS (US-2 & US-3), bukan model regresi utama.  |  Eksekusi otomatis qa-ci.yml untuk menjalankan perintah grep yang memblokir build jika ditemukan library AutoML (pycaret, auto-sklearn, lazypredict, tpot, flaml) di requirements.txt. Audit manual notebook KAN-25 oleh QA sebelum Week 6\.  |  Jika ditemukan fungsi otomatis terlarang: segera hapus dependensi tersebut dan ganti dengan pipeline manual Scikit-learn (Pipeline \+ ColumnTransformer \+ StandardScaler/OneHotEncoder).  |
| RSK-03<br>Mismatch API & SQL<br>(API Contract) |  Mengunci spesifikasi JSON pada dokumen API Contract & OpenAPI (Swagger) sebelum koding integrasi dimulai. Menyesuaikan DDL PostgreSQL 18 (membuat kolom jam tidur/produktif nullable saat register awal dan menambah kolom logging ML di tabel tasks).  |  Validasi kontrak otomatis menggunakan Pydantic v2 di FastAPI dan DTO class-validator di NestJS 12\. Pengujian E2E Contract Test menggunakan Vitest \+ Supertest di branch integration/pandai.  |  Jika terjadi perbedaan struktur field JSON saat integrasi FE-BE: buat adapter/mapper DTO di sisi NestJS agar komponen UI Expo tidak perlu dirombak ulang.  |
| RSK-04<br>Bentrok Jadwal & ACID<br>(NFR-RES-03) |  Menerapkan hard-constraint jam tidur dan agenda rutin (tabel routines dengan indeks GIST TSRANGE di PostgreSQL 18\) pada algoritma scheduler (KAN-31). Membungkus seluruh mutasi jadwal (US-7, US-9, US-11) dalam transaksi database atomik.  |  Pengujian Boundary & Concurrency Test (TC-04, TC-08, TC-12) dengan skenario jadwal penuh dan pergeseran drag-and-drop simultan di Vitest. Verifikasi 0% overlapping time\_range.  |  Jika total durasi tugas melebihi sisa slot kosong sebelum deadline: sistem otomatis memicu status overload warning (US-7) dan menampilkan opsi pemecahan durasi tugas (chunking) atau geser manual.  |
| RSK-05<br>Timeout / Gagal LLM<br>(NFR-RES-01) |  Memasang hard socket timeout maksimal 8.000 ms menggunakan AbortController pada setiap panggilan ke API LLM eksternal (KAN-23 & KAN-40). Merancang skema JSON parsial (mengizinkan nilai null pada field yang gagal terbaca).  |  Pengujian Fault Injection Test (TC-02 & TC-03) dengan mengirim kalimat ambigu, gambar jadwal buram, dan simulasi HTTP 503/timeout. Memastikan 0% Unhandled Exception (HTTP 500 \= 0).  |  Jika API LLM timeout atau gagal mengekstrak sebagian teks/gambar: NestJS langsung mengembalikan respons fallback dalam \<= 500 ms agar Expo membuka form dengan kolom kosong untuk diisi manual.  |
| RSK-06<br>Domain Shift & Cold-Start<br>(NFR-SCA-02) |  Mengombinasikan fitur kesulitan mata kuliah dari OULAD dengan target durasi aktual dari SiP Dataset menggunakan normalisasi skala. Menerapkan Baseline Global Model untuk 1–4 tugas pertama, serta mengaktifkan kalibrasi rasio kecepatan personal setelah \>= 5 tugas selesai (US-5).  |  Evaluasi metrik regresi pada test-set sebelum deployment (target MAE \<= 35 menit dan R^2 \>= 0.70). Pemantauan metrik akurasi estimasi per pengguna pada modul analitik mingguan (KAN-48).  |  Jika prediksi awal meleset pada pengguna baru: koefisien kalibrasi personal otomatis menyesuaikan estimasi tugas berikutnya berdasarkan data durasi aktual dari form review pasca-sesi (US-11).  |
| RSK-07 & RSK-08<br>Env & Scope Creep<br>(NFR-AVA-01, MNT-01) |  Standarisasi environment menggunakan docker-compose.yml (PostgreSQL 18, Python 3.15.2, Node 26 LTS) dan pipeline GitHub Actions. Menerapkan aturan Kanban WIP maksimal 2 subtask/orang dan memfokuskan Sprint awal hanya pada 6 fitur MVP.  |  Pemantauan status build CI hijau di setiap PR menuju integration/pandai. Peninjauan papan Kanban Jira setiap minggu bersama PO menjelang konsultasi Week 7 & Week 11\.  |  Jika waktu pengembangan menipis menjelang deadline AoL: tunda pengerjaan fitur berprioritas Could (US-3, US-9, US-12) dan pastikan 6 fitur inti MVP berjalan 100% stabil untuk demo.  |

# **06 SECURITY VULNERABILITY ANALYSIS & SECURE SDLC MITIGATION**

| Sec ID | Modul & User Story | Potensi Kerentanan (Vulnerability) | Kontrol & Mitigasi Teknis | Verifikasi QA |
| :---- | :---- | :---- | :---- | :---- |
| SEC-01 | Authentication & Session Management (US-1 / KAN-36, 37\) | Credential Brute-Force, Password Leak di Response/DB, atau Pencurian Token Sesi di Perangkat. | Hash password menggunakan bcrypt (work factor \>= 10); hapus field password dari seluruh response JSON; simpan JWT di Expo SecureStore (AES-256) dengan Access Token \<= 15 menit. | Inspeksi tabel users DB, audit payload response register/login, & uji JWT kadaluarsa (TC-01 / NFR-SEC-01). |
| SEC-02 | Broken Access Control / IDOR (US-1, US-4, US-7) | Mahasiswa A memanipulasi parameter UUID tugas/jadwal di endpoint API untuk melihat atau mengubah jadwal milik Mahasiswa B. | Terapkan JWT AuthGuard di seluruh controller NestJS 12 dan wajibkan filter WHERE user\_id \= req.user.id pada setiap query PostgreSQL. | Penetration testing otorisasi silang antar-akun (IDOR test) via Postman & scan OWASP ZAP (NFR-SEC-03). |
| SEC-03 | Prompt Injection & Malicious File Upload (US-2, US-3) | Manipulasi instruksi sistem LLM melalui input kalimat bebas (US-2) atau unggahan file berbahaya berkedok screenshot jadwal (US-3). | Batasi panjang teks US-2 \<= 300 karakter, pisahkan system prompt dari user input dengan output terstruktur JSON, serta validasi MIME-type (PNG/JPG) & ukuran file \<= 5 MB. | Pengujian input teks injeksi prompt & upload file non-gambar/oversize mengharapkan HTTP 400/422 (TC-02, TC-03). |
| SEC-04 | Malformed Payload & Boundary Bypass (US-4, US-5, US-11) | Pengiriman nilai rating pemahaman di luar skala 1–5 atau angka negatif ke model ML FastAPI yang memicu crash atau merusak kalibrasi. | Pasang strict schema validation menggunakan Pydantic v2 (Field ge=1, le=5) di FastAPI, class-validator di NestJS, serta CHECK constraint di tabel SQL PostgreSQL 18\. | Automated Boundary Value Analysis (nilai 0, 6, \-1, null) pada Pytest & Vitest (NFR-SEC-02). |
| SEC-05 | API Quota Exhaustion / DoS (US-2, US-3, US-5) | Spam request beruntun ke endpoint parsing LLM atau prediksi ML yang menghabiskan kuota API key berbayar dan membebani CPU. | Terapkan per-user Rate Limiting (maks 10 req/menit untuk endpoint LLM dan 60 req/menit untuk REST API umum) dengan respons HTTP 429, serta wajibkan autentikasi antar-layanan menggunakan header X-API-Key pada endpoint internal POST /ml/predict-duration. | Pengujian burst request otomatis via Postman Runner / k6 (NFR-RES-02). |
| SEC-06 | Secrets & Credentials Exposure (Repo & Deployment) | Kredensial database PostgreSQL, JWT\_SECRET, atau API Key LLM/Google OAuth ikut ter-commit ke repositori GitHub publik. | Simpan seluruh kunci rahasia di variabel lingkungan (.env), pastikan .env terdaftar di .gitignore, dan enkripsi token OAuth Google dengan AES-256-GCM di database. | Audit riwayat commit Git & pemeriksaan file .gitignore pada PR checklist. |

# **07 SPECIAL CONDITIONS, ESCALATION PATH & SDLC INTEGRATION**

## **Special Conditions & Escalation Protocol**

* **Kondisi Kritis 1**: Jika latensi inferensi endpoint /ml/predict-duration melewati ambang 100 ms atau ditemukan library AutoML pada saat PR menuju integration/pandai, QA Lead berhak memblokir merge PR (status Jira dikembalikan ke Dev In Progress) dan langsung mengeskalasikan ke ML Engineer & PO.  
* **Kondisi Kritis 2:** Jika ditemukan bug tingkat Severity 3 (Major: jadwal bentrok dengan jam tidur/kuliah) atau Severity 4 (Critical: aplikasi crash/HTTP 500\) pada 6 fitur MVP menjelang konsultasi Week 7 atau Week 11, seluruh pengembangan fitur Should/Could dihentikan sementara (feature freeze) hingga hotfix lulus regression test.

## **Integrasi RMMM ke dalam Siklus Agile Kanban & CI/CD**

| Fase SDLC Agile Kanban PandAI | Aktivitas Kontrol Risiko & Keamanan yang Dijalankan |
| :---- | :---- |
| Requirements & Design | Audit keselarasan User Story, ERD PostgreSQL 18, dan API Contract sebelum coding dimulai (mitigasi RSK-03); audit kontras Figma WCAG AA (mitigasi RSK-09). |
| Development (Feature Branches) | Developer bekerja di branch terisolasi (feature/front-end, feature/back-end, feature/ML-Data) dengan standar Docker environment (mitigasi RSK-07) dan batas WIP 2 subtask (mitigasi RSK-08). |
| Automated Verification (CI/CD) | Setiap PR ke integration/pandai memicu GitHub Actions (ubuntu-26.04, Python 3.15.2, Node 26 LTS) untuk menjalankan Pytest latency/boundary test, audit no-AutoML, Vitest, dan Oxlint (mitigasi RSK-01, RSK-02). |
| System, Security & UAT | Eksekusi k6 load test, OWASP ZAP security scan, dan Real User Testing pada \>= 5 mahasiswa eksternal sebelum PR final di-merge ke branch main (mitigasi RSK-04, RSK-06, RSK-10). |

