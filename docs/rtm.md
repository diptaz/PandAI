
# **REQUIREMENTS TRACEBILITY MATRIX**

# **01 REQUIREMENT-TO-TEST CASE CROSS-REFERENCE MATRIX**

| Req ID | Requirement Description | Prio | T01 | T02 | T03 | T04 | T05 | T06 | T07 | T08 | T09 | T10 | T11 | T12 | T13 | T14 | T15 | Coverage Status | TC\# |
| :---- | :---- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **US-01** | Registrasi, login & penyimpanan sesi per pengguna | **MVP (Must)** | **✓** |  |  |  |  |  |  |  |  |  |  |  |  | **✓** | **✓** | **MVP Covered** | **3** |
| **US-02** | Input tugas 1 kalimat bebas (LLM) & form koreksi | **Should** |  | **✓** |  |  |  |  |  |  |  |  |  |  |  | **✓** |  | **Rilis 2 Planned** | **2** |
| **US-03** | Impor jadwal via Google Calendar & screenshot | **Could** |  |  | **✓** |  |  |  |  |  |  |  |  |  |  | **✓** |  | **Rilis 2 Planned** | **2** |
| **US-04** | Onboarding jam aktif, agenda rutin & pemahaman (1–5) | **MVP (Must)** |  |  |  | **✓** |  |  |  | **✓** |  |  |  |  |  | **✓** | **✓** | **MVP Covered** | **4** |
| **US-05** | Prediksi durasi regresi ML & kalibrasi personal | **MVP (Must)** |  |  |  |  | **✓** | **✓** |  |  |  |  |  |  |  | **✓** | **✓** | **MVP Covered** | **4** |
| **US-06** | Daftar urutan prioritas tugas harian & alasan singkat | **MVP (Must)** |  |  |  |  |  |  | **✓** |  |  |  |  |  |  |  | **✓** | **MVP Covered** | **2** |
| **US-07** | Plotting otomatis ke slot kosong & warning overload | **MVP (Must)** |  |  |  |  |  |  |  | **✓** |  |  |  |  |  | **✓** | **✓** | **MVP Covered** | **3** |
| **US-08** | Rekomendasi self-study matkul terlemah di jam kosong | **Should** |  |  |  |  |  |  |  |  | **✓** |  |  |  |  |  | **✓** | **Rilis 2 Planned** | **2** |
| **US-09** | Konfirmasi kelas batal & geser sesi (drag-and-drop) | **Could** |  |  |  |  |  |  |  |  |  | **✓** |  |  |  | **✓** |  | **Rilis 2 Planned** | **2** |
| **US-10** | Push notification pengingat H-10 menit & Tunda 15m | **Should** |  |  |  |  |  |  |  |  |  |  | **✓** |  |  |  |  | **Rilis 2 Planned** | **1** |
| **US-11** | Review pasca-sesi (durasi aktual) & reschedule sisa | **MVP (Must)** |  |  |  |  |  | **✓** |  |  |  |  |  | **✓** |  | **✓** | **✓** | **MVP Covered** | **4** |
| **US-12** | Dasbor ringkasan mingguan & highlight matkul turun | **Could** |  |  |  |  |  |  |  |  |  |  |  |  | **✓** |  |  | **Rilis 2 Planned** | **1** |

# **02 DETAILED END-TO-END FUNCTIONAL TRACEABILITY MATRIX**

| US ID & Prio | Jira Kanban ID | Acceptance Criteria | Komponen, Endpoint API & Tabel DB | Terkait NFR & Risk ID | Mapped Test Case & Level | Tools Verifikasi |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| US-01<br>(Epic A)<br>Must / MVP | KAN-36 (BE)<br>KAN-37 (FE) | Registrasi akun baru, login kredensial valid/invalid, & persistensi sesi multi-perangkat (maks 5 sesi aktif). | Expo 58 & NestJS 12 POST /auth/register POST /auth/login POST /auth/refresh GET /auth/profile Tabel SQL: users, user\_sessions | NFR-SEC-01<br>NFR-SEC-03<br>NFR-RES-02<br>NFR-PER-04<br>RSK-03, SEC-01 | TC-01 (Unit & Int)<br>TC-14 (Sec/IDOR)<br>TC-15 (UAT MVP) | Vitest, Supertest, Postman, Expo Go |
| US-02<br>(Epic A)<br>Should | KAN-23 (BE)<br>KAN-24 (FE) | Tambah tugas via 1 kalimat bebas (LLM parsing) & fallback kolom kosong jika gagal baca. | Expo 58 & NestJS 12 POST /tasks/parse POST /tasks Tabel SQL: tasks | NFR-PER-03<br>NFR-RES-01..02<br>NFR-SEC-02<br>RSK-05, SEC-03 | TC-02 (Int & Sys)<br>TC-14 (Prompt Inj & Rate Limit) | Vitest (Mock LLM Timeout), Postman |
| US-03<br>(Epic A)<br>Could | KAN-39 (BE)<br>KAN-40 (BE)<br>KAN-41 (FE) | Impor jadwal kuliah lewat sinkronisasi Google Calendar OAuth & ekstraksi screenshot (LLM Vision). | Expo 58 & NestJS 12 POST /schedules/sync/google-calendar POST /schedules/sync/screenshot Tabel: routines | NFR-PER-03<br>NFR-RES-01<br>NFR-SEC-02..03<br>NFR-CMP-01<br>RSK-05, SEC-03 | TC-03 (Int & Sys)<br>TC-14 (File \>5MB & MIME Guard) | Vitest, Postman Multipart Test |
| US-04<br>(Epic A)<br>Must / MVP | KAN-22 (BE)<br>KAN-21 (FE)<br>KAN-58 (BE)<br>KAN-59 (FE) | Onboarding jam tidur, jam produktif, jadwal rutin, pemahaman awal matkul (skala 1–5), & guard kelengkapan profil. | Expo 58 & NestJS 12 POST /users/preferences GET /users/profile-completeness Tabel SQL: users, courses, routines | NFR-RES-03<br>NFR-SEC-02<br>RSK-03, RSK-04<br>SEC-04 | TC-04 (Int & Sys)<br>TC-14 (BVA \[1..5\])<br>TC-15 (UAT MVP) | Vitest, Supertest, Maze / Expo Go |
| US-05<br>(Epic B)<br>Must / MVP | KAN-25 (ML)<br>KAN-26 (ML)<br>KAN-27 (BE)<br>KAN-28 (FE)<br>KAN-42 (ML) | Prediksi durasi tugas (rentang jam & faktor utama) via regresi ML & kalibrasi kecepatan kerja (\>= 5 tugas). | FastAPI, NestJS & Expo GET /ml/health POST /ml/predict-duration Dataset: OULAD & SiP | NFR-PER-01 (\<100ms)<br>NFR-SCA-02<br>NFR-COM-01<br>RSK-01, RSK-02, RSK-06 | TC-05 (Unit & Perf)<br>TC-06 (ML Calib & No-AutoML)<br>TC-14, TC-15 | Pytest, pytest-benchmark, k6, GitHub Actions |
| US-06<br>(Epic B)<br>Must / MVP | KAN-29 (BE)<br>KAN-30 (FE) | Urutan daftar prioritas tugas harian (deadline, durasi ML, bobot, mastery) & label alasan singkat. | Expo 58 & NestJS 12 GET /tasks/today Tabel SQL: tasks, courses | NFR-PER-02<br>NFR-USA-01<br>NFR-USA-02 | TC-07 (Unit & Int)<br>TC-15 (UAT MVP) | Vitest, Postman, Expo Go |
| US-07<br>(Epic C)<br>Must / MVP | KAN-31 (BE)<br>KAN-32 (FE) | Penjadwalan tugas otomatis ke slot kosong tanpa tabrakan & peringatan overload (pecah tugas). | Expo 58 & NestJS 12 POST /schedules/generate Tabel SQL: schedules, routines (GIST TSRANGE) | NFR-PER-02<br>NFR-RES-03 (ACID)<br>RSK-04 | TC-08 (Unit, Int & Concurrency)<br>TC-15 (UAT MVP) | Vitest, k6 Load Test, Expo Go |
| US-08<br>(Epic C)<br>Should | KAN-43 (BE)<br>KAN-44 (FE) | Rekomendasi kartu sesi belajar mandiri (self-study) pada sisa jam kosong untuk matkul mastery terendah. | Expo 58 & NestJS 12 POST /schedules/generate (auto\_fill\_study=true) Tabel SQL: schedules | NFR-PER-02<br>NFR-USA-01 | TC-09 (Int & Sys)<br>TC-15 (UAT) | Vitest, Postman, Expo Go |
| US-09<br>(Epic C)<br>Could | KAN-50 (BE)<br>KAN-51 (FE)<br>KAN-52 (FE) | Tandai kelas batal (muncul saran pengganti) & geser posisi sesi belajar (drag-and-drop) di timeline. | Expo 58 & NestJS 12 POST /schedules/cancel-schedule Tabel SQL: routines, schedules | NFR-PER-02<br>NFR-PER-04 (60fps)<br>NFR-RES-03<br>RSK-04 | TC-10 (Int & UI Gesture)<br>TC-14 (ACID Lock) | Vitest, RN Perf Monitor, Maze |
| US-10<br>(Epic E)<br>Should | KAN-33 (BE)<br>KAN-34 (FE) | Push notification pengingat 10 menit sebelum sesi belajar dimulai & fitur Tunda (Snooze) 15 menit. | Expo Notifications & NestJS Cron Worker Background Job KAN-33 | NFR-PER-05<br>NFR-AVA-01 | TC-11 (Int & Sys Cron Trigger) | Vitest Worker Benchmark, Expo Device |
| US-11<br>(Epic D)<br>Must / MVP | KAN-56 (BE)<br>KAN-35 (ML)<br>KAN-45 (BE)<br>KAN-46 (FE) | Daftar sesi menunggu review, form review pasca-sesi (durasi aktual, Selesai/Sebagian/Dibatalkan/Belum, rating 1–5), & auto-reschedule sisa durasi. | Expo, NestJS & FastAPI GET /schedules/pending-reviews POST /schedules/{id}/review Batch Feedback Loop Modul 9 | NFR-PER-05<br>NFR-SCA-02<br>NFR-RES-03<br>NFR-SEC-02<br>RSK-04, RSK-06 | TC-12 (Int & Sys)<br>TC-06 (ML Loop)<br>TC-14 (BVA \[1..5\])<br>TC-15 (UAT MVP) | Vitest, Pytest, PostgreSQL EXPLAIN ANALYZE |
| US-12<br>(Epic D)<br>Could | KAN-47 (BE)<br>KAN-48 (ML)<br>KAN-49 (FE) | Dasbor ringkasan belajar mingguan (rasio selesai, jam/matkul, tren mastery, & highlight matkul turun). | Expo, NestJS & FastAPI GET /users/summary/weekly Tabel SQL: tasks, schedules, courses | NFR-PER-05<br>NFR-SCA-02<br>NFR-COM-01 | TC-13 (Int & Sys Analytics) | Vitest, Pytest, PostgreSQL 18 |

# **03 NON-FUNCTIONAL REQUIREMENTS TRACEABILITY MATRIX**

| NFR ID | Category | Quantitative Metric | Risk/Sec ID | Mapped Test Suite |
| :---- | :---- | :---- | :---- | :---- |
| NFR-PER-01 | Performance (Time Behaviour) | Latensi inferensi ML FastAPI P95 \<= 60 ms, P99 \< 100 ms; load model \<= 2.0s. | RSK-01 | TC-05, TC-15 (Pytest & k6) |
| NFR-PER-02 | Performance (Time Behaviour) | Komputasi jadwal & prioritas NestJS P95 \<= 800 ms, P99 \<= 1.500 ms (500 CCU). | RSK-04 | TC-07, TC-08, TC-15 (k6) |
| NFR-PER-03 | Performance (AI Gateway) | Ekstraksi LLM teks P95 \<= 2.5s; citra \<= 6.0s; hard socket timeout 8.000 ms. | RSK-05 | TC-02, TC-03 (Vitest Mock) |
| NFR-PER-04 | Performance (Client Resource) | Cold start Expo \<= 2.5s; navigasi \<= 300 ms; gestur \>= 55–60 FPS; RAM \<= 250 MB. | RSK-09 | TC-01, TC-10 (RN Profiler) |
| NFR-PER-05 | Performance (Resource Usage) | Cron worker selesai \<= 15s/menit; batch mingguan \<= 60s; CPU kontainer \<= 25%. | RSK-06 | TC-11, TC-13 (Docker Stats) |
| NFR-SCA-01 | Scalability (Throughput) | Melayani beban puncak 80 RPS pada 500 CCU selama 15 menit (Error Rate \< 0.5%). | RSK-04 | TC-15 (k6 Stress Ramp-up) |
| NFR-SCA-02 | Scalability (Storage & DB) | Query agregasi histori PostgreSQL 18 pada 100.000 baris tetap \< 150 ms (P95). | RSK-03, 06 | TC-12, TC-13 (EXPLAIN ANALYZE) |
| NFR-AVA-01 | Reliability (Availability) | Uptime layanan \>= 99.5% (05.00–24.00 WIB); Docker auto-restart RTO \<= 30 detik. | RSK-07 | TC-15 (Docker Healthcheck) |
| NFR-RES-01 | Reliability (Fault Tolerance) | 0% HTTP 500 saat LLM/ML gagal; circuit-breaker fallback ke form manual \<= 500 ms. | RSK-05 | TC-02, TC-03 (Fault Injection) |
| NFR-RES-02 | Reliability (Traffic Control) | Auth dual-layer (login 5 gagal/15m per IP+email + 60/IP; register 5/email + 30/IP), 5 req/m/user (generate jadwal), 10 req/m/user (AI), & 60 req/m/user (REST); tolak HTTP 429 + header Retry-After. | SEC-05 | TC-14 (Burst Traffic Test) |
| NFR-RES-03 | Reliability (Data Integrity) | 100% mutasi jadwal dalam transaksi ACID; 0% race-condition / slot tumpang-tindih. | RSK-04 | TC-04, TC-08, TC-12 (Vitest) |
| NFR-SEC-01 | Security (Confidentiality) | Password bcrypt (cost \>= 10); JWT di Expo SecureStore (AES-256); TTL \<= 15 menit. | SEC-01 | TC-01, TC-14 (Security Audit) |
| NFR-SEC-02 | Security (Input Integrity) | Strict schema validation; tolak skala di luar \[1..5\], teks \>300 chr, file \>5MB (\<10ms, 400/422). | SEC-03, 04 | TC-14 (Pytest & Vitest BVA) |
| NFR-SEC-03 | Security (Data Isolation) | Komunikasi TLS 1.3; OAuth token AES-256-GCM; 0% celah IDOR lintas user\_id; X-API-Key ML. | SEC-02, 06 | TC-14 (Postman IDOR & ZAP) |
| NFR-USA-01 | Usability (Operability) | Rata-rata skor SUS/UAT \>= 4.0/5.0 dari \>= 5 penguji luar tim; durasi tugas inti \<= 15s. | RSK-10 | TC-15 (Maze & Tally UAT) |
| NFR-USA-02 | Usability (Accessibility) | Kontras teks WCAG 2.1 AA \>= 4.5:1; touch target \>= 48x48 dp; 0% clipping notch (\~59pt). | RSK-09 | TC-15 (Figma Contrast Plugin) |
| NFR-CMP-01 | Compatibility (Interoperability) | Kompatibel penuh Android 11+ & iOS 16+ (19.5:9–20:9); patuh protokol RFC 5545 & OAuth 2.0. | RSK-09 | TC-03, TC-15 (Device Test) |
| NFR-MNT-01 | Maintainability (Testability) | 100% PR wajib lulus CI (ubuntu-26.04, Node 26, Py 3.15.2, Oxlint) & coverage \>= 80%. | RSK-07, 08 | TC-01..TC-14 (GitHub Actions) |
| NFR-MON-01 | Maintainability (Observability) | Log JSON terstruktur asinkron (overhead \< 2 ms); 0% kebocoran password/token di log. | SEC-01, 06 | TC-14 (Docker Log Audit) |
| NFR-COM-01 | Compliance (AoL ML Standard) | 0% library AutoML; 100% manual preprocessing Pandas/Scikit-learn; MAE \<= 35m, R^2 \>= 0.70. | RSK-02, 06 | TC-06 (CI Grep & Notebook) |

# **04 MASTER TEST SUITE REFERENCE INDEX**

| TC ID | Test Level | Target US / NFR | Description |
| :---- | :---- | :---- | :---- |
| TC-01 | Unit & Integration | US-01 (KAN-36, 37\) | Verifikasi registrasi akun baru (201), login valid (JWT), penolakan password salah (401), dan persistensi sesi. |
| TC-02 | Integration & System | US-02 (KAN-23, 24\) | Verifikasi ekstraksi kalimat tugas via LLM (POST /tasks/parse) dan fallback form koreksi kosong saat kalimat ambigu/timeout. |
| TC-03 | Integration & System | US-03 (KAN-39, 40, 41\) | Verifikasi sinkronisasi event Google Calendar dan ekstraksi screenshot jadwal kuliah (beserta fallback gagal baca). |
| TC-04 | Integration & System | US-04 (KAN-21, 22\) | Verifikasi penyimpanan jam tidur, jam produktif, jadwal rutin, & pemahaman awal matkul (1–5) pada POST /users/preferences. |
| TC-05 | Unit & Performance | US-05 (KAN-25, 26, 28\) | Verifikasi prediksi durasi regresi ML (rentang jam & faktor utama) pada POST /ml/predict-duration dengan latensi P99 \< 100 ms. |
| TC-06 | Unit & Compliance | US-05, US-11 (KAN-25, 42\) | Verifikasi kalibrasi estimasi durasi personal setelah \>= 5 tugas selesai serta audit statis 0% pustaka AutoML di CI. |
| TC-07 | Unit & Integration | US-06 (KAN-29, 30\) | Verifikasi akurasi pengurutan skor prioritas harian pada GET /tasks/today beserta tampilan label alasan singkat di kartu tugas. |
| TC-08 | Integration & System | US-07 (KAN-31, 32\) | Verifikasi penempatan tugas otomatis ke slot kosong tanpa bentrok jam tidur/rutin serta peringatan overload & saran pecah tugas. |
| TC-09 | Integration & System | US-08 (KAN-43, 44\) | Verifikasi kemunculan kartu rekomendasi self-study pada sisa jam kosong untuk mata kuliah dengan confidence\_level terendah. |
| TC-10 | Integration & System | US-09 (KAN-50, 51, 52\) | Verifikasi pengosongan slot saat tombol Kelas Batal ditekan beserta saran pengganti dan penyimpanan posisi baru drag-and-drop. |
| TC-11 | Integration & System | US-10 (KAN-33, 34\) | Verifikasi pengiriman push notification pengingat tepat 10 menit sebelum sesi dimulai dan pengunduran jadwal \+15 menit saat Tunda. |
| TC-12 | Integration & System | US-11 (KAN-35, 45, 46\) | Verifikasi simpan form review pasca-sesi (POST /schedules/{id}/review) dan penjadwalan ulang otomatis untuk status Sebagian/Belum. |
| TC-13 | Integration & System | US-12 (KAN-47, 48, 49\) | Verifikasi kalkulasi rasio selesai, jam belajar per matkul, tren mastery, dan highlight matkul menurun pada GET /users/summary/weekly. |
| TC-14 | Security & Boundary | NFR-SEC-01..03, RES-02 | Verifikasi Boundary Value Analysis skala \[1..5\] (input 0, 6, \-1 ditolak 400/422), proteksi IDOR antar-user, X-API-Key ML, & Rate Limit 429\. |
| TC-15 | System & Acceptance | NFR-PER-02, USA-01..02 | Verifikasi Load Testing 500 CCU (k6), audit kontras Figma WCAG AA (\>= 4.5:1), dan Real User Testing (UAT \>= 5 mahasiswa luar tim, skor \>= 4.0). |

