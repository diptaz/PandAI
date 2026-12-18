# PandAI Master Live E2E & Fault Injection Regression Suite

Runner satu perintah untuk memverifikasi integrasi nyata **`NestJS Core API <-> FastAPI ML Service v2 <-> PostgreSQL 18`** pada seluruh modul MVP aktif beserta *fault injection* (simulasi ML mati), isolasi multi-user (anti-IDOR), dan *rate limiting*.

## Cakupan Modul (39 Checks)

| Bagian | Modul & Tiket | Skenario Utama |
| :--- | :--- | :--- |
| **1. ML Service** | `KAN-25`, `KAN-26`, `NFR-SEC-03` | `GET /ml/health` live (`model_loaded=true`), penolakan tanpa `X-API-Key` (`401`), dan prediksi valid dengan `X-API-Key` (`min <= est <= max`) |
| **2. Auth & Session** | `KAN-36`, `TC-01`, `NFR-SEC-01` | Register (`201`, duplicate `409`, blank `400`), login (`200`, salah password `401`), `AuthGuard` (`401`), rotasi `POST /auth/refresh` + penolakan replay token lama (`401`) |
| **3. Onboarding & Courses** | `KAN-22`, `TC-04`, `FR-ONB-01..03` | Pre-onboarding `404`, regresi validasi nested `HH:mm` & overlap midnight (`400 string[]`), akurasi `@db.Time(6)` tanpa geser timezone, sync `onboarding_status`, CRUD Routines & Courses, BVA `[1..5]`, dan anti-IDOR `403` |
| **4. Tasks & ML Live** | `KAN-27`, `TC-05`, `FR-PRD-01` | `POST /tasks/create` dengan prediksi ML live (non-null), `GET /tasks/list` route precedence, tidak re-predict saat ubah title/deadline saja, monotonic re-predict saat ubah `size`, perubahan estimasi saat pindah `course_mastery`, auto-repredict via `PUT /courses/:id`, BVA `400` (`0%` HTTP 500), `404` course, dan anti-IDOR `403` |
| **5. Daily Priority** | `KAN-29`, `TC-07`, `FR-PRI-01..02` | Urutan route `/tasks/today` sebelum `/tasks/:task_id`, empty state, batas maksimal `7` tugas & `6` field kontrak, ranking overdue (`91..100`) > non-overdue (`<= 90`), isolasi multi-user, dan filter PostgreSQL `completion_status` (`Selesai`/`Dibatalkan` dibuang, `NULL` masuk) |
| **6. Fault Injection & Rate Limit** | `FR-PRD-02`, `NFR-RES-01..02`, `TC-14` | Instance NestJS terisolasi dengan ML tidak terjangkau (`0%` HTTP 500, `201` + fallback `null`, `PUT /courses/:id` tetap `200`, `GET /tasks/today` tetap `200` dengan `"estimasi belum tersedia"`), cascade delete, serta uji rate limit `429` Bahasa Indonesia (`5/15m` `/auth/login` & `60/m` REST global) |

## Prasyarat

1. Jalankan PostgreSQL dan ML Service via Docker Compose dari root repository:
   ```powershell
   docker compose up -d postgres-db ml-service
   ```
2. Pastikan file `.env` di root repository sudah terkonfigurasi (`POSTGRES_PORT`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `JWT_SECRET`, `ML_API_KEY`).
3. Pastikan skema Prisma sudah tersinkron dan NestJS sudah di-build di `apps/api`:
   ```powershell
   cd apps/api
   npx prisma generate
   npx prisma db push
   npm run build
   ```

## Cara Menjalankan

Jalankan dari direktori `apps/api`:

```powershell
npm run qa:e2e:live
```

## Isolasi & Kebersihan Data

- Runner menyalakan dua proses NestJS sementara pada port terpisah (`3095` untuk ML aktif dan `3096` untuk simulasi ML mati), sehingga tidak mengganggu container `backend` di port `3000` maupun mematikan container `ml-service` di port `8000`.
- Seluruh akun QA sintetis (`qa.master.*@example.com`) beserta data turunannya otomatis dihapus dari PostgreSQL pada blok `finally` setelah pengujian selesai.
