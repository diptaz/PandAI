# Master Test Plan & Requirements Traceability Matrix (RTM) - PandAI

- **Proyek:** PandAI (Study Planner Mobile App, NestJS Core API, FastAPI ML Service)
- **Versi Dokumen:** `1.2` (MVP Backend Complete + FE Wave Integration Baseline)
- **Tanggal Pembaruan:** 2027-01-02
- **PIC / QA Lead:** Maulidan Fazri (`@MaulidanFazri`)
- **Branch Baseline:** `integration/pandai` (`6df7d7d`, pasca-PR #49, #50, #44, & #45) & `docs/update-qa`
- **Dokumen Acuan:** `docs/fr.md`, `docs/nfr.md`, `docs/rtm.md`, `docs/rmmm-plan.md`, `docs/user-stories.md`, `docs/api-contract.md`

---

## Ringkasan Eksekutif Status QA (Baseline 2027-01-02)

| Area Verifikasi | Cakupan & Metrik Aktual | Target Kualitas | Status |
| :--- | :--- | :--- | :---: |
| **Backend Automated Suite (`apps/api`)** | `31/31` test files, **`283/283` tests PASS**; coverage **`95.40%` Stmts / `88.26%` Branch** (`schedule-reviews` `100%` Stmts / `98.11%` Branch); `oxlint --type-aware` `0` errors; `tsc --noEmit` & `nest build` PASS (seluruh modul MVP BE lengkap) | `NFR-MNT-01` (`>= 80%` coverage, CI hijau) | **PASS** |
| **ML Service Suite (`ml-service`)** | **`34` pytest cases PASS** (`30` contract & monotonic tests di `test_predict_contract.py` + `4` API key tests di `test_api_key.py`); `0%` AutoML; versi core terkunci (`scikit-learn==1.9.1`, `pandas==3.1.1`, `numpy==2.5.5`) | `NFR-COM-01`, `NFR-SEC-03` | **PASS** |
| **Performance & Load (`k6`, `TC-05`, `NFR-PER-02`)** | ML `k6`: **`1.000/1.000` req PASS**, `0.00%` err, **`P95 = 40.73 ms`**, **`P99 = 91.66 ms`**. Backend `k6` (`apps/api/test/k6/backend-api.k6.js`): **`200/200` checks PASS**, `0.00%` err (`GET /tasks/today` `P95 = 6.08 ms`, `GET /tasks/list` `P95 = 6.79 ms`) | `NFR-PER-01` (`P99 < 100 ms`), `NFR-PER-02` (`P95 <= 800 ms`) | **PASS (Baseline)** |
| **Live E2E, ACID & Fault Injection (Docker Stack)** | **`qa:e2e:auth`** (`16/16 PASS`), **`qa:e2e:live`** (`41/41 PASS`, `reporter.mjs` merged di PR #49), **`qa:e2e:schedules`** (`17/17 PASS`), **`qa:e2e:schedule-edge`** (`6/6 PASS`, 4x paralel ACID `CONC-01`), & **`qa:e2e:schedule-reviews`** (`14/14 PASS`, `FOR UPDATE` parallel accumulation & `200`/`409` race guard); `0%` HTTP 500 saat ML mati; `0%` celah IDOR | `FR-PRD-02`, `NFR-RES-01..03`, `NFR-SEC-03` | **PASS** |
| **Postman Shift-Left Collections** | `3` koleksi aktif (`116` total request, `138` `pm.test` assertions) + environment lokal di `apps/api/test/postman/` | Contract & Negative API Verification | **ACTIVE** |
| **MVP Feature Delivery (`6` Must Stories)** | `US-01` (`KAN-36`/`KAN-37` merged); `US-04` (`KAN-22`, `KAN-58`, & `KAN-21` PR #44 merged; FE `KAN-59` PR #46 *Request Changes*); `US-05` (`KAN-25..27` ML+BE merged; FE `KAN-28` PR #47 open/dirty); `US-06` (`KAN-29` BE + `KAN-30` FE PR #45 merged); `US-07` (`KAN-31` BE merged; FE `KAN-32` PR #48 open/dirty); `US-11` (`KAN-56` BE Session Review PR #50 merged; FE review & notifikasi pending) | Target MVP 20 Jan 2027 (`24` FR MVP) | **IN PROGRESS** |

---

## 1. Tujuan, Ruang Lingkup, & Strategi Pengujian

### 1.1 Tujuan
Dokumen ini menjadi acuan tunggal untuk seluruh aktivitas perencanaan uji, gerbang kualitas CI/CD (*quality gates*), verifikasi fungsional/non-fungsional, pengendalian risiko RMMM, dan pelacakan kebutuhan (*end-to-end traceability*) pada monorepo `diptaz/PandAI`.

### 1.2 Ruang Lingkup Pengujian
- **In-Scope MVP (Target Rilis: 20 Januari 2027):**
  - `6` User Story prioritas **Must**: `US-01` (Auth & Session), `US-04` (Onboarding Waktu Aktif, Rutinitas, Mata Kuliah), `US-05` (Prediksi Durasi ML), `US-06` (Prioritas Tugas Harian), `US-07` (Penjadwalan Otomatis & Overload Warning), dan `US-11` (Review Pasca-Sesi & Reschedule).
  - `24` Functional Requirements (`FR-AUT-01..05`, `FR-ONB-01..04`, `FR-TSK-01..02`, `FR-PRD-01..02`, `FR-PRI-01..02`, `FR-SCH-01..03`, `FR-NTF-01..02`, `FR-REV-01..04`) dan `20` Non-Functional Requirements (`NFR-PER-01` s.d. `NFR-COM-01`).
  - Catatan keputusan PO (2026-12-15): kolom *batas jam belajar per hari* pada `FR-ONB-01` dibatalkan/diabaikan untuk MVP.
- **Out-of-Scope MVP (Direncanakan Rilis 2: 21 Jan - 28 Feb 2027):**
  - `6` User Story **Should/Could** (`25` FR): `US-02` (LLM Text Parsing `POST /tasks/parse`), `US-03` (Google Calendar & Screenshot Vision Sync), `US-08` (Rekomendasi Self-Study), `US-09` (Kelas Batal & Drag-and-Drop), `US-10` (Push Notification H-10 & Snooze), `US-12` (Ringkasan Mingguan), serta kalibrasi personal adaptif `FR-PRD-03` dan aturan lanjutan `FR-REV-05..06`.

### 1.3 Strategi Pengujian Berlapis (Shift-Left Test Pyramid)

| Lapisan | Fokus Pengujian | Ketergantungan DB/Infra | Tool & Runner | Kapan Dijalankan |
| :--- | :--- | :--- | :--- | :--- |
| **L1. Static & Compliance Gate** | Lint, TypeScript typecheck, validasi Expo config, audit `0%` AutoML & versi dependency ML terkunci | Tidak ada | `oxlint --type-aware`, `tsc --noEmit`, `expo config`, `grep` CI | Setiap PR ke `integration/pandai` & `main` |
| **L2. Unit & HTTP Contract Test** | Logika bisnis, kalkulasi skor, DTO validation (`400`/`422`), `AuthGuard` (`401`), anti-IDOR (`403`), mocking ML/Prisma | **Tanpa DB** (mock-based) | `Vitest + Supertest` (`apps/api`), `Pytest + TestClient` (`ml-service`) | Setiap PR & lokal sebelum commit |
| **L3. Live Integration & E2E Test** | Alur nyata `Mobile/HTTP -> NestJS -> FastAPI ML v2 -> PostgreSQL 18`, *cascade delete*, SQL `NULL` edge cases | Docker Compose (`postgres-db`, `ml-service`, `backend`) | Postman Collections (`apps/api/test/postman/`), Node Live E2E scripts | Sebelum approve/merge PR fitur besar & regresi pra-rilis |
| **L4. Security, BVA & Fault Injection** | Boundary Value Analysis (`[1..5]`, `size <= 0`, format jam), IDOR lintas `user_id`, `X-API-Key`, rate limit `429`, simulasi ML/LLM mati (`0%` HTTP 500) | Lokal / Docker Compose | `Vitest`, `Pytest`, Postman, skrip Fault Injection, OWASP ZAP *(pra-rilis)* | Setiap PR endpoint baru & sebelum rilis `main` |
| **L5. Performance & Load Testing** | Latensi ML (`P95 <= 60 ms`, `P99 < 100 ms`), API ranking/scheduler (`P95 <= 800 ms`), stress ramp-up `20 -> 80 RPS` / `500 CCU` | Docker Compose (`pandai_default`) | `Grafana k6` (`ml-service/tests/k6/predict-duration.k6.js`), `EXPLAIN ANALYZE` | Milestone ML, Scheduler (`US-7`), & pra-rilis `main` |
| **L6. Mobile UI & UAT (`TC-15`)** | Alur Expo Go di perangkat/emulator, kontras WCAG 2.1 AA (`>= 4.5:1`), safe-area notch, UAT `>= 5` mahasiswa eksternal (`>= 4.0/5.0`) | Perangkat Android / Emulator + Backend aktif | Expo Go, RN Perf Monitor, Figma Contrast, Form UAT/SUS | Menjelang rilis MVP (`main`) & demo AoL |

### 1.4 Lingkungan Pengujian (Test Environments)

| Komponen | Spesifikasi Aktual di Repo | Endpoint Lokal |
| :--- | :--- | :--- |
| **Core Backend API** | Node.js `26 LTS`, NestJS `12`, Prisma `7.10.1`, TypeScript, Vitest `4.1`, Oxlint | `http://localhost:3000` (Swagger: `/docs`) |
| **ML Inference Service** | Python `3.15.2`, FastAPI, Uvicorn, `scikit-learn==1.9.1`, `pandas==3.1.1`, `numpy==2.5.5`, model `v2` (rollback `v1`) | `http://localhost:8000` (Health: `/ml/health`) |
| **Database** | PostgreSQL `18-alpine` (`docker-compose.yml`, port `${POSTGRES_PORT:-5432}:5432`) | `localhost:5432` (atau `5433` via `.env`) |
| **Mobile Client** | Expo SDK `58`, React Native `0.88`, Expo Router | Metro bundler / Expo Go (Android Emulator / Device) |
| **CI Pipeline** | GitHub Actions `.github/workflows/ci.yml` (`ubuntu-26.04`, `actions/checkout@v7`, `setup-node@v7`, `ci-quality-gate`) | Otomatis pada PR & push ke `integration/pandai` & `main` |

---

## 2. Quality Gates, Kriteria Entry/Exit, & Protokol Defect

### 2.1 Branching & Quality Gate Policy
- **Alur Merge Wajib:** `feat/KAN-XX-*` / `fix/*` / `docs/*` -> `integration/pandai` -> `main` (**tidak ada branch `develop`**).
- **Entry Criteria PR ke `integration/pandai`:**
  1. Target base branch tepat (`integration/pandai`), bebas konflik (`mergeable: clean`).
  2. Mengikuti Conventional Commits (`<type>(KAN-xx): <deskripsi>`) dan deskripsi PR memuat cara pengujian.
  3. Tidak ada secret/credential/file lokal (`.env`, `.agents/`, `.qa-docs/`) yang ikut ter-commit.
  4. Perubahan fitur/bug disertai unit/contract test (happy path & negative/boundary cases).
- **Exit Criteria Merge ke `integration/pandai`:**
  1. Required status check tunggal **`ci-quality-gate`** hijau (`ml-service-ci`, `backend-ci`, `mobile-ci` sukses atau *skipped* sesuai path filter).
  2. Code coverage modul inti Backend `>= 80%` (`NFR-MNT-01`) dan `0%` AutoML di ML (`NFR-COM-01`).
  3. **0 temuan `🔴 Blocker`** dan review QA Lead (`CODEOWNERS`) berstatus **Approve** atau **Approve with Comments**.
- **Exit Criteria Rilis `integration/pandai` -> `main`:**
  1. Seluruh job `PandAI CI` (`5/5`) hijau di commit terbaru dan `mergeable: clean`.
  2. Integrasi lintas service (`Mobile <-> Backend <-> ML <-> PostgreSQL`) telah terverifikasi live E2E tanpa regresi.
  3. Disetujui oleh Product Owner (`@diptaz`) dan status tiket Jira disinkronkan (status **Done** hanya setelah UAT PO lulus).

### 2.2 Klasifikasi Temuan Review & Eskalasi (Selaras RMMM)

| Klasifikasi | Definisi & Dampak Merge | Tindakan & Jalur Eskalasi |
| :--- | :--- | :--- |
| **🔴 Blocker** | *Blocking merge.* Bug fungsional/HTTP `500`, *breaking change* API tanpa koordinasi, celah keamanan/IDOR, test/CI gagal, latensi ML `>= 100 ms`, atau pelanggaran AutoML. | Tolak PR (`Request Changes`), kembalikan tiket Jira ke *Dev In Progress*. Jika terjadi pada 6 fitur MVP menjelang konsultasi Week 7/11 atau pelanggaran AoL ML -> eskalasi langsung ke PO & *feature freeze* fitur Should/Could hingga hotfix lulus regresi. |
| **🟡 Warning** | *Non-blocking merge.* Celah coverage minor, edge case risiko rendah, atau kebutuhan sinkronisasi lintas service yang sudah punya *fallback* aman. | Catat eksplisit di komentar PR dan buat tiket tindak lanjut di Jira. |
| **🟢 Nitpick** | *Non-blocking.* Saran kerapian kode, ekstraksi helper duplikat, atau penamaan test. | Opsional dikerjakan developer pada PR berikutnya. |
| **🔄 Spec Drift** | Perbedaan antara kode PR dan dokumen di `docs/` atau Google Docs tim. | Jangan langsung memvonis kode salah; paparkan perbandingan konkret (`Kode PR` vs `docs/`) dan konfirmasi ke PO/Tim mana yang menjadi *source of truth*. |

---

## 3. Master Test Suite Index & Runbook Eksekusi (`TC-01` s.d. `TC-15`)

### 3.1 Indeks Master Test Suite

| TC ID | Level Uji | Target US / FR / NFR | Artefak & Tool Verifikasi | Status Aktual (2027-01-02) | Bukti Singkat |
| :---: | :--- | :--- | :--- | :---: | :--- |
| **TC-01** | Unit & Integration | `US-01` (`KAN-36`, `KAN-37`), `FR-AUT-01..05`, `NFR-SEC-01` | `apps/api/src/auth/*.spec.ts`, `apps/api/test/e2e-live/auth-kan36-e2e.mjs`, `pandai-auth.postman_collection.json`, Expo Go | **PASS (BE Verified, FE KAN-37 Single-Flight Pending)** | PR #30, #33, #39, #41, & #49 merged; multi-device `user_sessions` (maks 5 sesi), dual-layer rate limit + `@AuthRateLimit` fail-closed + `Retry-After`, `16/16` live E2E PASS |
| **TC-02** | Integration & System | `US-02` (`KAN-23`, `KAN-24`), `FR-INP-01..03`, `NFR-PER-03`, `NFR-RES-01` | Vitest Mock LLM, Postman (`POST /tasks/parse`) | **PLANNED (Rilis 2)** | Scope Should (Rilis 2) |
| **TC-03** | Integration & System | `US-03` (`KAN-39..41`), `FR-IMP-01..05`, `NFR-CMP-01` | Vitest, Postman Multipart (`POST /schedules/sync/*`) | **PLANNED (Rilis 2)** | Scope Could (Rilis 2) |
| **TC-04** | Integration & System | `US-04` (`KAN-21`, `KAN-22`, `KAN-58`, `KAN-59`), `FR-ONB-01..04`, `NFR-RES-03` | `apps/api/src/{users,routines,courses,profile-completeness}/*.spec.ts`, `pandai-onboarding-courses.postman_collection.json`, `master-e2e.mjs`, Expo Go | **PARTIAL (BE+KAN-21 PASS, FE KAN-59 PR #46 Changes Requested)** | PR #32, #40 (`KAN-58`), & #44 (`KAN-21` splash/Jipan/wheel) merged; PR #46 (`KAN-59` banner & lock) *Request Changes* untuk 3 P1 + 1 Spec Drift |
| **TC-05** | Unit & Performance | `US-05` (`KAN-25`, `KAN-26`, `KAN-27`, `KAN-28`), `FR-PRD-01..02`, `NFR-PER-01` | `ml-service/tests/test_predict_contract.py` (`30` tests), `ml-service/tests/k6/predict-duration.k6.js`, `apps/api/src/{tasks,ml}/*.spec.ts`, `pandai-tasks-ml.postman_collection.json` (`55` req) | **PARTIAL (ML+BE PASS, FE PR #47 Open/Dirty)** | PR #22, #28, #34, #39 merged; k6 `1.000/1.000` PASS (`P95=40.73ms`, `P99=91.66ms`); Live E2E + Fault Injection PASS; menunggu rebase/review FE PR #47 (`KAN-28`) |
| **TC-06** | Unit & Compliance | `US-05`, `US-11` (`KAN-25`, `KAN-42`), `FR-PRD-03`, `NFR-COM-01` | `.github/workflows/ci.yml` (`ml-service-ci` grep AutoML & pinned deps), `machine-learning/ml.ipynb` | **PARTIAL (Compliance & Cold-Start PASS, Adaptif Pending)** | `0%` AutoML & pinned versions lulus CI; baseline cold-start `v2` lulus; data latih `actual_duration_hours` aktif via PR #50 (`KAN-56`); kalibrasi adaptif (`KAN-42`) menyusul |
| **TC-07** | Unit & Integration | `US-06` (`KAN-29`, `KAN-30`, `KAN-58`), `FR-PRI-01..02`, `NFR-PER-02` | `apps/api/src/today-priority/*.spec.ts`, `apps/api/test/k6/backend-api.k6.js`, `master-e2e.mjs`, Expo Go (`apps/mobile/src/app/hari-ini.js`) | **PASS (BE + FE KAN-30 Merged, Polish Follow-Up)** | PR #36, #39, #40, & #45 (`KAN-30` Homepage Hari Ini) merged; k6 `P95=6.08ms` & smoke test Android Emulator PASS (`Approve with Comments` + catatan `clock-focus.svg` & persistensi checkbox) |
| **TC-08** | Integration & Concurrency | `US-07` (`KAN-31`, `KAN-32`), `FR-SCH-01..03`, `NFR-PER-02`, `NFR-RES-03` | `apps/api/src/schedules/**/*.spec.ts`, `schedules-kan31-e2e.mjs`, `schedules-kan31-edge-e2e.mjs` | **PARTIAL (BE PASS, FE PR #48 Open/Dirty)** | PR #42 merged: `250/250` Vitest, `17/17` live E2E + `6/6` edge/ACID (`CONC-01` 4x paralel tanpa duplikat/overlap); menunggu rebase/review FE PR #48 (`KAN-32`) & k6 scheduler |
| **TC-09** | Integration & System | `US-08` (`KAN-43`, `KAN-44`), `FR-REC-01..03` | Vitest, Postman (`auto_fill_study=true`) | **PLANNED (Rilis 2)** | Scope Should (Rilis 2) |
| **TC-10** | Integration & UI Gesture | `US-09` (`KAN-50..52`), `FR-ADJ-01..05`, `NFR-PER-04` | Vitest, Postman (`POST /schedules/cancel-schedule`), RN Perf Monitor | **PLANNED (Rilis 2)** | Scope Could (Rilis 2) |
| **TC-11** | Integration & Cron | `US-10` (`KAN-33`, `KAN-34`), `FR-REM-01..04`, `NFR-PER-05`, `NFR-AVA-01` | Vitest Cron Benchmark, Expo Notifications Device Test | **PLANNED (Rilis 2)** | Scope Should (Rilis 2) |
| **TC-12** | Integration & System | `US-11` (`KAN-56`, `KAN-35`, `KAN-45`, `KAN-46`), `FR-REV-01..06`, `NFR-SCA-02` | `apps/api/src/schedule-reviews/*.spec.ts`, `apps/api/test/e2e-live/schedule-reviews-kan56-e2e.mjs` (`GET /schedules/pending-reviews`, `POST /schedules/{id}/review`), `EXPLAIN ANALYZE` | **PARTIAL (BE KAN-56 PASS, FE & Notifikasi Pending)** | PR #50 (`KAN-56`) merged: `100%` Stmts / `98.11%` Branch coverage, `14/14` live E2E PASS (`FOR UPDATE` akumulasi paralel, `200`/`409` race guard, integrasi `KAN-29`/`KAN-31`); menunggu UI FE & notifikasi |
| **TC-13** | Integration & Analytics | `US-12` (`KAN-47..49`), `FR-SUM-01..02`, `NFR-PER-05` | Vitest, Pytest, Postman (`GET /users/summary/weekly`) | **PLANNED (Rilis 2)** | Scope Could (Rilis 2) |
| **TC-14** | Security & Boundary | `NFR-SEC-01..03`, `NFR-RES-02`, `NFR-MON-01`, `SEC-01..06` | `test_api_key.py`, `*.http.spec.ts`, Postman BVA/IDOR/Throttle, Live E2E | **PASS (Seluruh Modul MVP BE Teruji)** | Auth `401`, refresh rotation, rate limit `429` (`5/15m` auth, `5/m` generate, `60/m` global), `X-API-Key` ML `401`, IDOR `403` (`users`, `routines`, `courses`, `tasks`, `today-priority`, `schedules`, `schedule-reviews`), anti-duplicate `409`, dan BVA `400`/`422` seluruhnya lulus; tersisa OWASP ZAP pra-rilis |
| **TC-15** | System, Load & Acceptance | `NFR-PER-02`, `NFR-SCA-01`, `NFR-AVA-01`, `NFR-USA-01..02`, `NFR-CMP-01` | `k6` (`MODE=rps` `80 RPS` / `500 CCU`), `docs/qa/UAT-AND-MOBILE-CHECKLIST.md`, Android Physical Device | **PLANNED (Pra-Rilis MVP)** | Paket protokol UAT (`>= 5` mahasiswa eksternal) & checklist mobile sudah siap; dieksekusi setelah 6 fitur MVP terintegrasi penuh di `integration/pandai` |

### 3.2 Runbook Perintah Eksekusi Pengujian

1. **Backend Static Analysis, Build, & Coverage (`apps/api`):**
   ```powershell
   cd apps/api
   npx prisma generate
   npm run lint
   npx tsc --noEmit
   npm run build
   npm run test:cov
   ```
2. **ML Service Contract & API Key Tests (`ml-service`):**
   ```powershell
   docker compose up -d --build ml-service
   docker compose exec ml-service pytest -v --cov=. --cov-report=term-missing
   ```
3. **Grafana k6 Load Test ML Service (`NFR-PER-01` / `TC-05`):**
   ```powershell
   # Mode default: 1.000 request beruntun (NFR-PER-01)
   docker run --rm --network pandai_default --env-file .env `
     -v "${PWD}/ml-service/tests/k6:/scripts:ro" `
     -e ML_BASE_URL=http://ml-service:8000 `
     grafana/k6 run /scripts/predict-duration.k6.js

   # Mode stress ramp-up: 20 -> 80 RPS (TC-15)
   docker run --rm --network pandai_default --env-file .env `
     -v "${PWD}/ml-service/tests/k6:/scripts:ro" `
     -e ML_BASE_URL=http://ml-service:8000 `
     -e MODE=rps `
     grafana/k6 run /scripts/predict-duration.k6.js
   ```
4. **Mobile Config & Static Check (`apps/mobile`):**
   ```powershell
   cd apps/mobile
   npx expo config --json > $null
   ```
5. **Postman API Regression Suite:**
   - Import 3 koleksi dari `apps/api/test/postman/` (`pandai-auth`, `pandai-onboarding-courses`, `pandai-tasks-ml`) dan jalankan via Collection Runner terhadap `http://localhost:3000` (pastikan stack Docker `postgres-db`, `ml-service`, `backend` aktif dan `docker compose exec backend npx prisma db push` sudah dijalankan).

---

## 4. Master Requirements Traceability Matrix (RTM - Live Status)

### 4.1 Functional Requirements Traceability Matrix (24 FR MVP)

| FR ID | Requirement | US & Jira | Endpoint / Modul Aktual | Mapped TC | Status Verifikasi | Bukti PR / Catatan |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| **FR-AUT-01** | Registrasi Akun | `US-01` (`KAN-36`, `KAN-37`, `KAN-55`) | `POST /auth/register`, `apps/mobile/src/app/daftar.js` | `TC-01`, `TC-14` | **VERIFIED (UAT Pending)** | PR #30, #24, #33 (merged ke `main`) |
| **FR-AUT-02** | Pengalihan ke Onboarding | `US-01` (`KAN-37`, `KAN-55`) | `AuthContext`, `onboarding_status`, `atur-waktu-aktif.js` | `TC-01`, `TC-15` | **VERIFIED (UAT Pending)** | PR #24, #32, #33 |
| **FR-AUT-03** | Login Kredensial Valid | `US-01` (`KAN-36`, `KAN-37`) | `POST /auth/login`, `masuk.js` | `TC-01` | **VERIFIED (UAT Pending)** | PR #30, #24, #33 |
| **FR-AUT-04** | Persistensi Sesi Login | `US-01` (`KAN-36`, `KAN-37`) | `POST /auth/refresh`, `GET /auth/profile`, `session.js`, `authedRequest.js` | `TC-01` | **VERIFIED (UAT Pending)** | PR #30, #24, #33 (SHA-256 hash + token rotation) |
| **FR-AUT-05** | Penolakan Kredensial Salah | `US-01` (`KAN-36`, `KAN-37`) | `POST /auth/login` (`401`) | `TC-01`, `TC-14` | **VERIFIED (UAT Pending)** | PR #30, #33 (`401` + rate limit `429`) |
| **FR-ONB-01** | Pengaturan Waktu Aktif *(batas jam belajar/hari dibatalkan PO)* | `US-04` (`KAN-22`, `KAN-21`) | `POST/GET/PUT /users/preferences`, `atur-waktu-aktif.js`, `TimePickerSheet.js` | `TC-04`, `TC-14` | **VERIFIED (BE + FE)** | PR #32 (`23/23` Live E2E), PR #24, & PR #44 (alarm-style scroll wheel `00-59`, splash blink, `JipanBounce` PNG) merged; catatan bug pre-existing `start === end` dilog untuk follow-up |
| **FR-ONB-02** | Agenda Rutin Berulang | `US-04` (`KAN-22`, `KAN-21`) | `GET/POST/PUT/DELETE /users/routines` | `TC-04`, `TC-14` | **PARTIAL (BE PASS)** | BE verified di PR #32 (`100%` coverage); menunggu UI FE |
| **FR-ONB-03** | Mata Kuliah & Pemahaman Awal (1-5) | `US-04` (`KAN-22`, `KAN-21`, `KAN-58`, `KAN-59`) | `POST /courses/create`, `GET /courses/list`, `GET/PUT/DELETE /courses/:id`, `GET /users/profile-completeness` | `TC-04`, `TC-14` | **PARTIAL (BE+KAN-58 PASS)** | BE verified di PR #32, #34, & #40 (`KAN-58` guard `403` + completeness endpoint); FE banner `KAN-59` (PR #46) *Request Changes* |
| **FR-ONB-04** | Batas Waktu Penjadwalan | `US-04` (`KAN-22`, `KAN-31`) | Data `users` + `routines` -> Scheduler `POST /schedules/generate` | `TC-04`, `TC-08` | **VERIFIED (BE Live)** | Terbukti live di PR #42 (`GEN-01`, `PROF-01`, `CONC-01`: patuh jam tidur, produktif, & agenda rutin, fallback default saat profil minimal) |
| **FR-TSK-01** | Input Tugas Manual | `US-05..07` (`KAN-27`, `KAN-28`) | `POST /tasks/create`, `GET /tasks/list`, `GET/PUT/DELETE /tasks/:id` | `TC-05`, `TC-14` | **PARTIAL (BE PASS)** | BE verified di PR #34 (`15/15` Live E2E); menunggu rebase/review UI FE PR #47 (`KAN-28`) |
| **FR-TSK-02** | Durasi Tugas Opsional (diisi sistem) | `US-05..07` (`KAN-27`) | `CreateTaskDto` (tanpa input durasi) -> `MlClientService` | `TC-05` | **PARTIAL (BE PASS)** | BE verified di PR #34 (durasi otomatis terisi dari ML v2) |
| **FR-PRD-01** | Estimasi Durasi Tugas (Rentang & Faktor) | `US-05` (`KAN-25`, `KAN-26`, `KAN-27`, `KAN-28`) | `POST /ml/predict-duration`, `GET /tasks/:task_id` | `TC-05` | **PARTIAL (ML+BE PASS)** | PR #22 & #34 verified live (`est`, `duration_range_hours`, `influencing_factors`, `model_version`); menunggu FE PR #47 (`KAN-28`) |
| **FR-PRD-02** | Fallback Model Tidak Aktif | `US-05` (`KAN-27`, `KAN-29`) | `MlClientService` (timeout `3s` -> `null`), `TodayPriorityService` (`"estimasi belum tersedia"`) | `TC-05`, `TC-07`, `TC-14` | **VERIFIED (BE Live FI)** | Terbukti live fault injection di PR #34 (`201` + `null`) & PR #36 (`"estimasi belum tersedia"`) |
| **FR-PRI-01** | Urutan Prioritas Harian | `US-06` (`KAN-29`, `KAN-30`) | `GET /tasks/today`, `apps/mobile/src/app/hari-ini.js` | `TC-07` | **VERIFIED (BE + FE, UAT Pending)** | PR #36 (BE `10/10` Live E2E) & PR #45 (FE Homepage Hari Ini, smoke test Emulator PASS) merged |
| **FR-PRI-02** | Alasan Prioritas | `US-06` (`KAN-29`, `KAN-30`) | `buildReason()` + `PriorityTaskCard.js` | `TC-07` | **VERIFIED (BE + FE, UAT Pending)** | PR #36 & PR #45 merged (`"Deadline 2 hari, estimasi 3.5 jam, pemahaman rendah"` tampil di kartu tugas) |
| **FR-SCH-01** | Penjadwalan Otomatis Tanpa Bentrok | `US-07` (`KAN-31`, `KAN-32`) | `POST /schedules/generate`, `GET /schedules` | `TC-08` | **PARTIAL (BE PASS, FE PR #48 Open/Dirty)** | PR #42 verified live (`17/17` + `6/6` edge/ACID PASS: chunking, break 15m, routines, prioritas, 4x paralel lock) |
| **FR-SCH-02** | Peringatan Jadwal Tidak Muat | `US-07` (`KAN-31`, `KAN-32`) | `POST /schedules/generate` (`warnings`) | `TC-08` | **PARTIAL (BE PASS, FE PR #48 Open/Dirty)** | PR #42 verified live (`ENG-01..03`, `WARN-01..02`: multi-day split & sisa jam tidak muat sebelum deadline) |
| **FR-SCH-03** | Saran Pecah atau Geser Tugas | `US-07` (`KAN-31`, `KAN-32`) | `POST /schedules/generate` (`warnings`) | `TC-08` | **PARTIAL (BE PASS, FE PR #48 Open/Dirty)** | PR #42 verified live (`WARN-02`: warning memuat sisa durasi & saran pecah/geser jadwal) |
| **FR-NTF-01** | Izin Notifikasi Android | `US-11`, `US-10` (`KAN-17`) | Expo Notifications (`apps/mobile`) | `TC-11`, `TC-15` | **NOT STARTED** | Menunggu sprint mobile `US-11` |
| **FR-NTF-02** | Penanganan Izin Ditolak | `US-11`, `US-10` (`KAN-17`) | Pengaturan Notifikasi (`apps/mobile`) | `TC-11`, `TC-15` | **NOT STARTED** | Menunggu sprint mobile `US-11` |
| **FR-REV-01** | Notifikasi Review Sesi | `US-11` (`KAN-56`, `KAN-45`, `KAN-46`) | `GET /schedules/pending-reviews` (`is_reminder_due`) + Expo Notifications | `TC-12` | **PARTIAL (BE Pending List PASS)** | Endpoint pending list + flag reminder 15m merged di PR #50 (`KAN-56`); menunggu trigger notifikasi mobile |
| **FR-REV-02** | Konfirmasi Durasi Aktual | `US-11` (`KAN-56`, `KAN-45`, `KAN-46`) | `POST /schedules/{id}/review` | `TC-12` | **PARTIAL (BE KAN-56 PASS)** | PR #50 merged (`0..24` jam desimal, `100%` Stmts / `98.11%` Branch, `14/14` live E2E PASS); menunggu form UI FE |
| **FR-REV-03** | Rating Pemahaman Sesi (1-5) | `US-11` (`KAN-56`, `KAN-45`, `KAN-46`) | `POST /schedules/{id}/review` -> `courses.confidence_level` | `TC-12`, `TC-14` | **PARTIAL (BE KAN-56 PASS)** | PR #50 merged (validasi integer `1..5`, update `courses.confidence_level` & berefek ke `GET /tasks/today`); menunggu form UI FE |
| **FR-REV-04** | Data Latih dari Durasi Aktual | `US-11` (`KAN-56`, `KAN-35`, `KAN-45`) | `POST /schedules/{id}/review` -> `tasks.actual_duration_hours` + Batch ML | `TC-06`, `TC-12` | **PARTIAL (BE Sync PASS)** | PR #50 merged (akumulasi atomik `FOR UPDATE` sesi non-`Dibatalkan` ke `tasks.actual_duration_hours` terbukti live); menunggu batch script retrain ML |

*Ringkasan Cakupan Rilis 2 (`25` FR - Status: `PLANNED Rilis 2`):* `FR-PRD-03`, `FR-REV-05..06`, `FR-INP-01..03` (`TC-02`), `FR-IMP-01..05` (`TC-03`), `FR-REC-01..03` (`TC-09`), `FR-ADJ-01..05` (`TC-10`), `FR-REM-01..04` (`TC-11`), `FR-SUM-01..02` (`TC-13`).

---

### 4.2 Non-Functional Requirements Traceability Matrix (20 NFR)

| NFR ID | Kategori | Target Kuantitatif | Risk/Sec ID | Mapped TC | Status Aktual | Bukti Pengukuran / Catatan |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **NFR-PER-01** | Performance (ML) | `P95 <= 60 ms`, `P99 < 100 ms`; load model `<= 2.0s` | `RSK-01` | `TC-05`, `TC-15` | **PASS (1.000 seq)** | k6 sequential: `P95 = 40.73 ms`, `P99 = 91.66 ms`, `0%` err (`QA-REPORT-NFR-PER-01-K6.md`); tersisa uji puncak `MODE=rps` (`80 RPS`) di `TC-15` |
| **NFR-PER-02** | Performance (BE) | `P95 <= 800 ms`, `P99 <= 1.500 ms` (500 CCU) | `RSK-04` | `TC-07`, `TC-08`, `TC-15` | **PARTIAL (Tasks/Today PASS)** | `apps/api/test/k6/backend-api.k6.js` live PASS (`GET /tasks/today` `P95=6.08ms`, `GET /tasks/list` `P95=6.79ms`, `0%` err); tersisa beban `POST /schedules/generate` & stress `500 CCU` di `TC-15` |
| **NFR-PER-03** | Performance (LLM) | Teks `<= 2.5s`, citra `<= 6.0s`, timeout `8.000 ms` | `RSK-05` | `TC-02`, `TC-03` | **PLANNED (Rilis 2)** | Endpoint LLM masuk Rilis 2 |
| **NFR-PER-04** | Performance (Client) | Cold start `<= 2.5s`, nav `<= 300 ms`, `>= 55-60 FPS`, RAM `<= 250 MB` | `RSK-09` | `TC-01`, `TC-10` | **NOT_RUN** | Diukur di perangkat fisik Android pada tahap `TC-15` |
| **NFR-PER-05** | Performance (Worker) | Cron `<= 15s`, batch `<= 60s`, CPU `<= 25%` | `RSK-06` | `TC-11`, `TC-13` | **PLANNED** | Menunggu worker `KAN-33`/`KAN-45` |
| **NFR-SCA-01** | Scalability (Throughput) | `80 RPS` pada `500 CCU` selama 15 menit, error `< 0.5%` | `RSK-04` | `TC-15` | **NOT_RUN** | Skrip k6 `MODE=rps` untuk ML sudah siap; menunggu Backend penuh di `TC-15` |
| **NFR-SCA-02** | Scalability (DB) | Query agregasi `100k` baris `< 150 ms` (P95) | `RSK-03`, `06` | `TC-12`, `TC-13` | **NOT_RUN** | Indeks `idx_tasks_deadline`, `idx_tasks_completion_status`, `idx_schedules_time` sudah ada di `schema.prisma`; `EXPLAIN ANALYZE` menyusul setelah `US-11` |
| **NFR-AVA-01** | Reliability (Availability) | Uptime `>= 99.5%`, Docker auto-restart RTO `<= 30s` | `RSK-07` | `TC-15` | **PARTIAL** | `restart: unless-stopped` & `pg_isready` healthcheck aktif di `docker-compose.yml`; simulasi RTO penuh di `TC-15` |
| **NFR-RES-01** | Reliability (Fault Tolerance) | `0%` HTTP 500 saat ML/LLM mati; fallback terstruktur | `RSK-05` | `TC-02`, `TC-05`, `TC-07` | **PASS (ML Path)** | Terbukti live fault injection di PR #34 (`POST /tasks/create` -> `201` + `null`, `PUT /courses/:id` -> `200`) & PR #36 (`GET /tasks/today` -> `200` + `"estimasi belum tersedia"`) |
| **NFR-RES-02** | Reliability (Throttling) | Auth dual-layer (login `5` gagal/15m IP+email + `60`/IP; reg `5`/email + `30`/IP), `5/m/user` (generate), `10/m` (AI), `60/m` (REST) -> `429` ID + `Retry-After` | `SEC-05` | `TC-14` | **PASS (Auth, Schedule & REST)** | Terbukti live di PR #41 (`16/16` incl. anti-bypass `/auth/Login` & `Retry-After`), PR #42 (`RL-01..03` `5/m/user` + `Retry-After`), & `master-e2e.mjs` (`60/m` global); AI limit menyusul di Rilis 2 |
| **NFR-RES-03** | Reliability (ACID) | `100%` mutasi jadwal atomik; `0%` bentrok | `RSK-04` | `TC-04`, `TC-08`, `TC-12` | **PASS (Onboarding, Scheduler & Review)** | Validasi overlap `users/preferences` & `routines` lulus; transaksi ACID `pg_advisory_xact_lock` (`KAN-31` `CONC-01` 4x paralel) & `FOR UPDATE` + race guard `200`/`409` (`KAN-56` PR #50) terbukti live |
| **NFR-SEC-01** | Security (Auth & Token) | `bcrypt >= 10`, Expo SecureStore, Access Token `<= 15m` | `SEC-01` | `TC-01`, `TC-14` | **PASS** | Terverifikasi di PR #30 & #24: bcrypt hash, `access_token` `15m`, `refresh_token` `7d` hash SHA-256 + rotasi, `expo-secure-store` |
| **NFR-SEC-02** | Security (Input Guard) | Strict schema validation (`400`/`422`), tolak `[1..5]` di luar batas | `SEC-03`, `04` | `TC-14` | **PASS (Seluruh Modul MVP BE)** | Global `ValidationPipe` (`string[]`), `ParseUUIDPipe`, & Pydantic v2 lulus BVA (`0%` HTTP 500) di `auth`, `users`, `routines`, `courses`, `tasks`, `schedules`, `schedule-reviews`, `ml-service` |
| **NFR-SEC-03** | Security (Isolation & Key) | `0%` IDOR lintas `user_id`, `X-API-Key` ML, TLS/OAuth | `SEC-02`, `06` | `TC-14` | **PASS (IDOR & Key)** | IDOR `403` terbukti live pada `routines`, `courses`, `tasks`, `today-priority`, & `schedule-reviews`; `X-API-Key` ML terbukti `401` (`test_api_key.py`); TLS/OWASP ZAP saat staging/pra-rilis |
| **NFR-USA-01** | Usability (UAT/SUS) | Skor SUS/UAT `>= 4.0/5.0` (`>= 5` penguji luar tim) | `RSK-10` | `TC-15` | **PLANNED** | Dieksekusi bersama PO menjelang rilis MVP |
| **NFR-USA-02** | Usability (Accessibility) | Kontras WCAG AA `>= 4.5:1`, target `>= 48dp`, `0%` notch clipping | `RSK-09` | `TC-15` | **PARTIAL** | Design tokens (`tokens.js`) & `SafeAreaView` aktif di layar onboarding; temuan status bar overlap saat scroll di `hari-ini.js` (PR #45) dicatat untuk polish sebelum `TC-15` |
| **NFR-CMP-01** | Compatibility | Android 11+ (API 30+), RFC 5545 & OAuth 2.0 | `RSK-09` | `TC-03`, `TC-15` | **PARTIAL** | Teruji di Android Emulator (`Pixel_10_Pro`) & perangkat fisik via Expo Go; RFC 5545/OAuth masuk Rilis 2 (`US-03`) |
| **NFR-MNT-01** | Maintainability (CI/Cov) | `100%` PR lulus `ci-quality-gate` & coverage `>= 80%` | `RSK-07`, `08` | `TC-01..14` | **PASS** | `.github/workflows/ci.yml` + `CODEOWNERS` aktif; seluruh `31/31` file (`283/283` tests, `95.40%` Stmts / `88.26%` Branch) lulus CI |
| **NFR-MON-01** | Maintainability (Logging) | JSON structured log `< 2 ms`, `0%` PII/token leak | `SEC-01`, `06` | `TC-14` | **PARTIAL** | 0 kebocoran password/token di response & log standar NestJS; migrasi ke JSON structured logger (mis. Pino) dicatat untuk hardening |
| **NFR-COM-01** | Compliance (AoL ML) | `0%` AutoML, manual preprocessing, cold-start `R^2 >= 0.55`, `MAE <= 2.0h`, coverage `>= 80%`; adaptif `-20% MAE` | `RSK-02`, `06` | `TC-06` | **PASS (Cold-Start & No-AutoML)** | Audit CI `0%` AutoML & pinned versions aktif; model `v2` (HGB + monotonic + CQR) lolos baseline; tahap adaptif menyusul `KAN-42` |

---

### 4.3 Status Mitigasi Risiko RMMM & Kontrol Keamanan (`RSK-01..10`, `SEC-01..06`)

| ID | Risiko / Kerentanan | Status Mitigasi Aktual | Bukti Kontrol |
| :---: | :--- | :---: | :--- |
| **RSK-01** | Latensi ML `>= 100 ms` | **MITIGATED** | Model dimuat 1x saat startup (`app.py:92`); uji k6 `1.000` req -> `P95 = 40.73 ms`, `P99 = 91.66 ms` |
| **RSK-02** | Pelanggaran AoL ML / AutoML | **MITIGATED** | Job `ml-service-ci` memblokir AutoML & mewajibkan pin `==` di `requirements.txt` |
| **RSK-03** | Mismatch API Contract & SQL | **MITIGATED (Ongoing)** | Prisma 7 + DTO `class-validator` + Swagger `/docs` + publikasi `docs/api-contract.md` |
| **RSK-04** | Bentrok Jadwal & ACID Race | **MITIGATED (BE)** | Validasi overlap `users/routines` & transaksi ACID `pg_advisory_xact_lock` di `KAN-31` lulus `CONC-01` (4x paralel -> `0` duplikat/overlap) |
| **RSK-05** | Timeout / Gagal Layanan AI/ML | **MITIGATED (ML)** | Timeout `3s` + fallback `null` lulus fault injection (PR #34 & #36); LLM `8s` timeout masuk Rilis 2 |
| **RSK-06** | Domain Shift & Cold-Start | **MONITORED** | Model global `v2` aktif dengan rentang CQR; kalibrasi personal menunggu `US-11` & `KAN-42` |
| **RSK-07** | Inkonsistensi Environment | **MITIGATED** | `docker-compose.yml` (Postgres 18, Python 3.15.2, Node 26) + `.env.example` + GitHub CI |
| **RSK-08** | Scope Creep vs Deadline MVP | **MITIGATED** | Seluruh PR terfokus pada MVP (`US-01`, `04`, `05`, `06`), PR #33 diverifikasi PO bebas fitur Rilis 2 |
| **RSK-09** | UI Clipping / Kontras Rendah | **MONITORED** | `SafeAreaView` & `tokens.js` dipakai di layar mobile; audit akhir pada `TC-15` |
| **RSK-10** | Keterlambatan Responden UAT | **OPEN (Planned)** | Rekrutmen `>= 5` mahasiswa eksternal perlu dijadwalkan bersama PO sebelum minggu terakhir MVP |
| **SEC-01..02** | Auth Brute-Force & IDOR | **MITIGATED** | `bcrypt`, `access_token 15m`, `refresh_token` SHA-256 + rotasi, rate limit `429`, anti-IDOR `403` terverifikasi live |
| **SEC-03** | Prompt Injection & Malicious Upload | **PLANNED (Rilis 2)** | Berlaku untuk `US-02` & `US-03` |
| **SEC-04..06** | BVA Bypass, DoS, Secret Exposure | **MITIGATED** | Strict DTO/Pydantic, `ThrottlerGuard`, `X-API-Key` ML, `.env` di `.gitignore`, audit commit `0` secret bocor |

---

## 5. Rekapitulasi Histori Verifikasi QA per PR & Open Action Items

### 5.1 Log Eksekusi QA per Pull Request

| PR | Branch / Scope | Keputusan QA | Bukti Utama |
| :-: | :--- | :---: | :--- |
| **#22** | `feat/KAN-25-training-data` (`KAN-25`, `KAN-26`) | **Approve** | Model `v2` + `30` contract tests PASS + `0%` AutoML + rollback `v1` |
| **#23/#25** | `docs/update-qa` (CI Pipeline) | **Merged** | Unified `.github/workflows/ci.yml` + `ci-quality-gate` |
| **#24/#29** | `feature/front-end` (`KAN-37`) | **Merged** | Splash Jipan, Auth, `Atur Waktu Aktif`, auto Metro `API_URL` + timeout |
| **#26/#27** | `feat/KAN-36-authentication-and-session` (Audit Awal) | **Request Changes** | `apps/api/test/QA-REPORT-KAN-36.md` menangkap `2` Blocker (`500` empty body & HTTP `201` login/refresh) |
| **#28** | `fix/ml-api-key-compose` | **Approve** | Proteksi `X-API-Key` ML (`4` tests PASS di `test_api_key.py`) + `.env.example` |
| **#30** | `feat/KAN-36-authentication-and-session` (Re-QA) | **Approve** | Prisma 7, Swagger, rate limit `429`, `36` tests PASS (`93.49%` coverage) |
| **#32** | `feat/KAN-22-profil-onboarding` (`KAN-22`) | **Request Changes -> Approve** | 3 Blocker awal ditutup di `de8ba8c`; `117/117` tests PASS (`96.19%` cov) + `23/23` Live E2E PASS |
| **#33** | `integration/pandai -> main` (Rilis Fondasi MVP) | **PO Approved & Merged** | `5/5` PandAI CI hijau (`ca07aaf`), mencakup PR `#22` s.d. `#35` |
| **#34** | `feat/KAN-27-task-estimate-duration` (`KAN-27`) | **Approve with Comments** | `145/145` tests PASS (`92.69%` cov), CI hijau, `15/15` Live E2E + Fault Injection ML mati PASS |
| **#35** | `docs/update-qa` (Revamp `README.md`) | **Merged** | Layout hero, setup `.env` + `prisma db push`, 27 badge tech stack |
| **#36** | `feat/KAN-29-priority-score` (`KAN-29`) | **Approve with Comments** | `158/158` tests PASS (`92.84%` cov, `today-priority` `93.54%`), CI hijau, `10/10` Live E2E + Fault Injection PASS |
| **#37** | `chore/codeowners` | **Merged** | Penetapan `@MaulidanFazri` sebagai CODEOWNER review PR ke `integration/pandai` |
| **#38** | `docs/update-qa` (Publish `docs/` & Master QA Plan) | **Merged** | Publikasi 6 spesifikasi resmi di `docs/`, perbaikan 119 karakter `U+000B`, & penambahan `MASTER-TEST-PLAN.md` + `UAT-AND-MOBILE-CHECKLIST.md` |
| **#39** | `qa/testing` (Master Live E2E, Postman, k6, & 2 Auth Fixes) | **Merged** | Fix double `ThrottlerGuard` & same-second `jti` collision; `180/180` Vitest, `39/39` Live E2E, `116` Postman reqs, & backend `k6` (`200/200` PASS) |
| **#40** | `feat/KAN-58-profile-completeness` (`KAN-58`) | **Approve with Comments** | `GET /users/profile-completeness`, `ProfileCompletenessGuard` `403`, presisi `Math.floor`; `201/201` Vitest (`97.25%` cov) + `7/7` live E2E PASS |
| **#41** | `feat/KAN-36-authentication` (`KAN-36` PB-01 & PB-02) | **Request Changes -> Approve with Comments** | 2 Blocker (`POST /auth/Login` bypass & `TRUST_PROXY=false` crash) ditutup di `1db332f`; `215/215` Vitest (`96.55%` Branch guard) + `16/16` live `qa:e2e:auth` PASS |
| **#42** | `feat/KAN-31-auto-scheduler` (`KAN-31`) | **Approve with Comments** | Auto-scheduler engine, ACID `pg_advisory_xact_lock`, rate limit `5/m/user` + `Retry-After`; `250/250` Vitest + `17/17` `qa:e2e:schedules` + `6/6` `qa:e2e:schedule-edge` PASS |
| **#49** | `qa/testing` (CLI Reporter & `KAN-58` Live E2E Sync) | **Merged** | Zero-dep `reporter.mjs` (`node:util` `styleText`), `16/16` `qa:e2e:auth` + `41/41` `qa:e2e:live` PASS (`ONB-10`, `PRI-06`/`CLN-01` `403`, `PRI-06B` multi-user) |
| **#50** | `feat/KAN-56-session-review` (`KAN-56`) | **Approve with Comments** | `GET /schedules/pending-reviews` + `POST /schedules/{id}/review`, ACID `FOR UPDATE` & `200`/`409` race guard; `31/31` files (`283/283` Vitest, `schedule-reviews` `100%` Stmts / `98.11%` Branch) + `14/14` live E2E PASS |
| **#44** | `feat/KAN-21-active-hours-and-routine` (`KAN-21`) | **Approve with Comments** | Splash blink, `JipanBounce` PNG `@3x`, `JipanBadge` seam fix, alarm-style scroll wheel `00-59`; smoke test Android Emulator PASS (3 pre-existing bug `start === end` dilog terpisah) |
| **#45** | `feat/KAN-30-homepage-today-priority` (`KAN-30`) | **Approve with Comments** | Homepage `Hari Ini` + integrasi `GET /tasks/today` (`KAN-29`), smoke test Android Emulator PASS (temuan `clock-focus.svg`, persistensi checkbox, status bar overlap, & bottom padding dicatat untuk polish) |
| **#46** | `feat/KAN-59-profile-completeness-banner` (`KAN-59`) | **Request Changes** | Base retargeted ke `integration/pandai` & CI hijau; ditahan untuk 3 P1 (`routines` opsional menyembunyikan `SessionProgressCard`, *fail-open* saat error/race `403`, belum `useFocusEffect`) + 1 Spec Drift copy |

### 5.2 Daftar Tindak Lanjut QA Terbuka (Non-Blocking Tracking)

| # | Prioritas | Item Tindak Lanjut | PIC | Target |
| :-: | :---: | :--- | :---: | :--- |
| 1 | **🟡 Medium** | Tambah alias `"soal_latihan": "praktikum"` dan `"belajar": "praktikum"` di `ALIAS_TYPE` pada `ml-service/app.py` + test di `test_predict_contract.py` (saat ini masih fallback ke `laporan` dengan catatan di `influencing_factors`). | ML (`@allanfisthiantara`) | Sebelum demo `US-05` |
| 2 | **🟡 Medium** | Tambahkan mekanisme *single-flight* / antrean pada `POST /auth/refresh` di `apps/mobile/src/lib/authedRequest.js` (`KAN-37`) agar dua request paralel `401` tidak saling memicu `clearSession()`. | FE (`@FriskaDeviana`) | Sprint `KAN-37` / MVP |
| 3 | **🟡 Medium** | Selesaikan gelombang PR Frontend MVP tersisa: re-QA PR #46 (`KAN-59` setelah revisi 3 P1 + Spec Drift), serta review PR #47 (`KAN-28`) dan PR #48 (`KAN-32`) setelah konflik merge (`dirty`) diselesaikan; plus follow-up bug `start === end` `KAN-21` & polish `KAN-30` (`clock-focus.svg`, persistensi checkbox, status bar mask). | FE / QA (`@FriskaDeviana`, `@MaulidanFazri`) | Sprint MVP aktif |
| 4 | **🟡 Medium** | Lengkapi branch coverage `< 80%` di `schedule-generate-rate-limit.guard.ts` (`54.54%`, `pruneStaleKeys`), `schedules.mapper.ts` (`62.5%`), dan unit mock `toActiveRoutineBlocks` (`schedules.service.ts`), serta sinkronkan koleksi Postman (`#36/#37/#38` untuk `KAN-58` + koleksi `KAN-31` & `KAN-56`). | BE / QA | Hardening sebelum rilis MVP |
| 5 | **🟡 Medium** | Jadwalkan eksekusi `TC-15` mengacu pada `docs/qa/UAT-AND-MOBILE-CHECKLIST.md`: `k6` peak ramp-up (`20 -> 80 RPS`, termasuk `POST /schedules/generate`), audit WCAG/safe-area mobile menyeluruh, dan UAT `>= 5` responden mahasiswa eksternal bersama PO (`KAN-55` & MVP). | QA & PO (`@diptaz`) | Pra-rilis MVP (`main`) |
| 6 | **🟢 Low** | Chore DX & hygiene: fallback baca `.env` root (`../../.env`) di `apps/api/prisma.config.ts`, bersihkan dead code `AUTH_THROTTLE_LIMIT` di `throttler.config.ts`, rapikan 3 warning `oxlint` di `schedule-reviews-kan56-e2e.mjs`, sambungkan `reporter.mjs` ke `schedules-kan31-*.mjs` & `schedule-reviews-kan56-e2e.mjs`, dan evaluasi structured JSON logger (`NFR-MON-01`). | BE / QA | Opsional / batch QA berikutnya |
