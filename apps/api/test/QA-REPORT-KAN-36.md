# Laporan QA Testing — Backend Auth (`KAN-36`)

- **Tanggal Uji:** 2026-12-01
- **Branch Acuan:** `integration/pandai` (`7d1da9f`, mencakup PR #27 `feat/KAN-36-authentication-and-session`) — diuji pada branch `qa/testing`
- **Cakupan Uji:** Static analysis, unit/E2E test (`apps/api`), dan pengujian REST API via Postman (`apps/api/test/postman/pandai-auth.postman_collection.json`, 17 skenario) terhadap PostgreSQL lokal (`postgres:18-alpine`)
- **Keputusan QA:** **`Request Changes`** *(ditemukan bug `500 Internal Server Error` pada input kosong/invalid dan ketidaksesuaian HTTP status code terhadap kontrak)*

---

## 1. Ringkasan Eksekusi

| Tahap Uji | Perintah / Tool | Hasil |
| :--- | :--- | :--- |
| Prisma Client | `prisma generate` (`v5.22.0`) & `prisma db push` | **Lolos** (schema tersinkron ke PostgreSQL) |
| Lint | `npm run lint` (`oxlint --type-aware src/ test/`) | **0 errors**, 1 warning (`apps/api/src/auth/auth.service.ts:135`) |
| Typecheck & Build | `npx tsc --noEmit` & `npm run build` | **Lolos** (0 errors) |
| Unit Test & Coverage | `npm run test:cov` (Vitest) | **4 passed** (4 file), total coverage **24.32%** (`auth.service.ts` **9.3%**, `auth.guard.ts` **14.28%**, `auth.controller.ts` **42.85%**) |
| E2E Test | `npm run test:e2e` (Vitest + Supertest) | **1 passed** (1 file: `GET /` saja; belum ada E2E untuk `/auth/*`) |
| Postman API Test | Collection Runner (Iteration 1, 17 skenario) | **5 request gagal** (`04`, `06`, `09`, `10`, `13`); endpoint non-gagal tidak muncul di daftar error |

---

## 2. Temuan & Klasifikasi QA

### 🔴 Blocker (Wajib Diperbaiki Sebelum Rilis/Merge)

1. **Input kosong / invalid pada `POST /auth/register` dan `POST /auth/login` menghasilkan `500 Internal Server Error`**
   - **Bukti Pengujian (Postman):**
     - `09. Register - Empty Body {}` → HTTP **`500`** (ekspektasi kontrak: `400`)
     - `10. Register - Invalid Email & Missing Password` → HTTP **`500`** (ekspektasi kontrak: `400`)
     - `13. Login - Empty Body {}` → HTTP **`500`** (ekspektasi kontrak: `400`)
   - **Akar Masalah:**
     - `apps/api/src/auth/auth.controller.ts` (baris 9–22) memakai `@Body() body: any` tanpa class DTO dan `apps/api/src/main.ts` belum mengaktifkan `ValidationPipe`.
     - `apps/api/src/auth/auth.service.ts` (baris 13–66) langsung meneruskan `email` / `password` yang bernilai `undefined` ke `this.prisma.user.findUnique({ where: { email } })` dan `bcrypt.hash(password, saltRounds)`, sehingga melempar unhandled exception (`500`).
   - **Rekomendasi Perbaikan:**
     - Buat class DTO (`RegisterDto`, `LoginDto`, `RefreshDto`) dengan validasi (`class-validator` + `ValidationPipe` global di `apps/api/src/main.ts`) atau validasi eksplisit di service yang mengembalikan `400 Bad Request`.

2. **`POST /auth/login` dan `POST /auth/refresh` mengembalikan HTTP `201 Created`, bukan `200 OK`**
   - **Bukti Pengujian (Postman):**
     - `04. Login - Happy Path` → HTTP **`201`** (ekspektasi kontrak: `200`)
     - `06. Refresh - Valid Refresh Token` → HTTP **`201`** (ekspektasi kontrak: `200`)
   - **Akar Masalah:**
     - JSON body dari `apps/api/src/auth/auth.service.ts` (baris 82 & 130) sudah menuliskan `"statusCode": 200` sesuai `.qa-docs/api-contract.md`, namun `@Post('login')` dan `@Post('refresh')` di `apps/api/src/auth/auth.controller.ts` (baris 14–22) belum diberi `@HttpCode(HttpStatus.OK)` sehingga NestJS mengirim status HTTP default `201`.
   - **Rekomendasi Perbaikan:**
     - Tambahkan decorator `@HttpCode(HttpStatus.OK)` pada handler `login` dan `refresh` di `apps/api/src/auth/auth.controller.ts`.

---

### 🟡 Warning (Tindak Lanjut Kualitas & Keamanan)

1. **Cakupan Unit & E2E Test modul Auth masih sangat minim**
   - `auth.service.spec.ts`, `auth.controller.spec.ts`, dan `prisma.service.spec.ts` masing-masing baru memiliki 1 smoke test `should be defined` (`auth.service.ts` **9.3%**, `auth.guard.ts` **14.28%**, `auth.controller.ts` **42.85%**).
   - `apps/api/test/app.e2e-spec.ts` baru menguji `GET /`.
   - **Tindak Lanjut:** Tambahkan unit test berbasis mock (`PrismaService`, `JwtService`) serta E2E test untuk skenario happy path dan negative cases (`400`, `401`, `409`) pada `/auth/*` dan `AuthGuard`.

2. **Fallback secret hardcoded di `AuthGuard`**
   - `apps/api/src/auth/auth.guard.ts` (baris 23) masih memiliki fallback `process.env.JWT_SECRET || 'password_not_given'`, tidak konsisten dengan `apps/api/src/auth/auth.module.ts` (baris 7–10) yang langsung melempar error fatal jika `JWT_SECRET` kosong.

3. **Kesiapan Docker Compose untuk menjalankan service `backend`**
   - `apps/api/Dockerfile` belum menjalankan `npx prisma generate` sebelum `npm run build`.
   - `docker-compose.yml` (baris 42–45) belum meneruskan environment `JWT_SECRET` ke container `backend`.

---

### 🔄 Spec Drift (Implementasi vs `.qa-docs/api-contract.md`)

1. **Masa berlaku `access_token` (`15m` vs `1d`)**
   - **Implementasi di kode:** `login` di `apps/api/src/auth/auth.service.ts` (baris 72) menandatangani `access_token` dengan `expiresIn: '15m'`, sedangkan `refresh` (baris 119) memakai `expiresIn: '1d'` (disertai komentar *`Diubah jadi 1 hari sesuai kontrak`*).
   - **Tertulis di `.qa-docs/api-contract.md`:** Baris 67 mencatat `Token expire dalam 1 hari`.
   - **Keputusan yang dibutuhkan:** Konfirmasi tim apakah `login` perlu disamakan menjadi `'1d'` atau sengaja `'15m'` (dan perbarui dokumen kontrak jika memang `'15m'`).

2. **Rate Limiting (`429 Too Many Requests`)**
   - **Tertulis di `.qa-docs/api-contract.md`:** Baris 54–67 mencantumkan respons `429` untuk `/auth/register` dan batas `5 kali gagal login setiap 15 menit` pada `/auth/login`.
   - **Implementasi di kode:** Belum ada guard/throttler rate limiting pada modul auth saat ini.

---

### 🟢 Nitpick

- Hapus atau tangani parameter `error` yang tidak dipakai pada blok `catch (error)` di `apps/api/src/auth/auth.service.ts` (baris 135) untuk menghilangkan warning lint (`eslint(no-unused-vars)`).

---

## 3. Artefak Pengujian Terkait

- Koleksi Postman: `apps/api/test/postman/pandai-auth.postman_collection.json`
- Panduan menjalankan ulang:
  1. Jalankan PostgreSQL dan set `DATABASE_URL` serta `JWT_SECRET`.
  2. Jalankan `npm run start:dev` di `apps/api`.
  3. Import dan jalankan koleksi Postman di atas menggunakan Collection Runner.
