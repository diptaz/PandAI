# PandAI Postman API Test Suite

Koleksi Postman QA untuk verifikasi kontrak REST API, validasi negatif/BVA, keamanan anti-IDOR, *token rotation*, integrasi live `Backend <-> ML Service`, dan *fault injection* (ML mati).

## Daftar File

| File | Cakupan Modul & Tiket | Jumlah Request |
| :--- | :--- | :---: |
| `pandai-local.postman_environment.json` | Environment lokal standar (`base_backend`, `base_ml`, `ml_api_key`, `testPassword`) | Environment |
| `pandai-auth.postman_collection.json` | `KAN-36` (`TC-01`, `TC-14`): Register, Login, Profile, Refresh Rotation, Negative & AuthGuard | `17` |
| `pandai-onboarding-courses.postman_collection.json` | `KAN-22` (`TC-04`, `TC-14`): Preferences, Overlap Validation, Routines CRUD, Courses CRUD, IDOR `403` | `44` |
| `pandai-tasks-ml.postman_collection.json` | `KAN-27` & `KAN-29` (`TC-05`, `TC-07`, `TC-14`): Tasks CRUD, `GET /tasks/list`, Live ML Prediction, Auto-Repredict via `PUT /courses/:id`, `GET /tasks/today` Priority Score, IDOR `403`, & Fault Injection ML mati | `55` |

## Cara Import & Jalankan

1. Nyalakan seluruh layanan lokal dari root repository:
   ```powershell
   docker compose up -d --build
   docker compose exec backend npx prisma db push
   ```
2. Di Postman: klik **Import**, lalu pilih `pandai-local.postman_environment.json` beserta file `*.postman_collection.json` yang ingin dijalankan.
3. Pilih environment **PandAI Local (Docker Compose)** di kanan atas Postman. Jika memanggil langsung endpoint `POST {{base_ml}}/ml/predict-duration`, isi nilai `ml_api_key` sesuai `.env` lokal kamu.
4. Jalankan melalui **Collection Runner** secara berurutan per folder.

## Catatan Rate Limit & Fault Injection

- **Auth Rate Limit (`5 req / 15 menit` per IP):**
  - `pandai-onboarding-courses` memakai `2` register + `2` login.
  - `pandai-tasks-ml` folder `tasks-ml` memakai `2` register + `2` login.
  - Jika kamu menjalankan beberapa koleksi berturut-turut dalam 15 menit dan terkena `HTTP 429`, restart container backend (`docker compose restart backend`) untuk mereset memori throttler lokal.
- **Menjalankan Folder `tasks-ml-fault-injection` (`FR-PRD-02` / `NFR-RES-01`):**
  1. Matikan sementara ML Service:
     ```powershell
     docker compose stop ml-service
     ```
  2. Jalankan **hanya folder `tasks-ml-fault-injection`** via Collection Runner (`9` request: memverifikasi `POST /tasks/create -> 201` dengan kolom ML `null`, `PUT /courses/:id -> 200`, dan `GET /tasks/today -> 200` dengan reason `"estimasi belum tersedia"`).
  3. Nyalakan kembali ML Service setelah selesai:
     ```powershell
     docker compose start ml-service
     ```

## Alternatif Otomasi Satu Perintah (Tanpa Postman)

Untuk eksekusi regresi live penuh + *fault injection* otomatis beserta auto-cleanup akun sintetis di PostgreSQL, gunakan runner Node di `apps/api/test/e2e-live/`:

```powershell
cd apps/api
npm run qa:e2e:live
```
