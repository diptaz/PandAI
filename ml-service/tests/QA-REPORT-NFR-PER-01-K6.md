# Laporan QA Performance & Load Testing — ML Service (`NFR-PER-01` / `TC-05`)

- **Tanggal & Waktu Uji:** 2026-12-15, ~22:02 WIB
- **Branch Acuan:** `qa/testing` (`7f5cbb4`, menggunakan `ml-service` yang sudah terintegrasi di `integration/pandai`)
- **Tool Pengujian:** Grafana k6 (`grafana/k6:latest`, eksekusi kontainer ke kontainer dalam network Docker `pandai_default`)
- **Skrip Uji:** `ml-service/tests/k6/predict-duration.k6.js`
- **Target Endpoint:** `POST http://ml-service:8000/ml/predict-duration` (dengan header `X-API-Key`, pre-check `GET /ml/health`, dan 5x warm-up)
- **Keputusan QA (`NFR-PER-01` / `TC-05`):** **`PASS`**

---

## 1. Konfigurasi Pengujian

- **Skenario:** `sequential_1000` (`1 VU`, `1.000` iterasi beruntun — sesuai spesifikasi verifikasi `NFR-PER-01` dan `RSK-01`).
- **Variasi Payload:** 12 kombinasi matriks fitur mencakup seluruh kategori inti (`laporan`, `coding`, `presentasi`, `praktikum`) dan alias (`esai`, `PPT`, `kuis`, `Makalah`), rentang `size` `3–25`, dan `course_mastery` `1–5`.
- **Model Aktif:** `model_version = v2` (`model_loaded = true`).
- **Durasi Total Eksekusi:** `25.3 detik` (`~39.71 req/s` pada 1 VU).

---

## 2. Hasil Metrik vs Target Kuantitatif (`NFR-PER-01`)

| Metrik | Target `NFR-PER-01` | Hasil Aktual (`endpoint:predict`) | Status |
| :--- | :---: | :---: | :---: |
| **Inference Latency P95** | `<= 60 ms` | **`40.73 ms`** | **PASS** |
| **Inference Latency P99** | `< 100 ms` | **`91.66 ms`** | **PASS** |
| **Error Rate (`http_req_failed`)** | `0%` | **`0.00%`** (`0 / 1.000`) | **PASS** |
| **Contract & Monotonic Schema Checks** | `100%` | **`100.00%`** (`2.002 / 2.002`) | **PASS** |

### Distribusi Lengkap Latensi (`http_req_duration{endpoint:predict}`)

| Min | Median (P50) | Average | P90 | P95 | P99 | Max |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `16.04 ms` | `21.17 ms` | `24.92 ms` | `32.00 ms` | `40.73 ms` | `91.66 ms` | `278.22 ms` |

---

## 3. Catatan Analisis & Rekomendasi Risiko (`RSK-01`)

1. **Stabilitas & Kepatuhan Kontrak:** 100% dari 1.000 request mengembalikan `HTTP 200 OK` dengan invariant `0 < duration_range_hours.min <= estimated_duration_hours <= duration_range_hours.max` dan minimal 2 faktor penjelasan.
2. **Observasi Margin P99 (`91.66 ms` vs batas `100 ms`) & Outlier Max (`278.22 ms`):**
   - Median (`21.17 ms`) dan P95 (`40.73 ms`) memiliki margin aman yang lebar.
   - P99 (`91.66 ms`) masih lolos `< 100 ms` dengan margin `8.34 ms`, dan terdapat outlier `max = 278.22 ms`. Hal ini wajar pada single-worker Uvicorn lokal + pembuatan `pd.DataFrame` 40 titik grid per request (`ml-service/app.py:145`).
   - **Tindak Lanjut Menjelang Uji Beban Puncak `80 RPS` (`MODE=rps`):** Disarankan menjalankan mode `MODE=rps` (`20 -> 80 RPS`) saat fase integrasi akhir (`TC-15`); jika P99 mendekati `100 ms` di bawah konkurensi tinggi, terapkan contingency plan `RSK-01` (caching prediksi untuk vektor fitur identik atau menambah `--workers` Uvicorn).

---

## 4. Reproduksibilitas Perintah

```powershell
docker run --rm `
  --network pandai_default `
  --env-file .env `
  -v "${PWD}/ml-service/tests/k6:/scripts:ro" `
  -e ML_BASE_URL=http://ml-service:8000 `
  grafana/k6 run /scripts/predict-duration.k6.js
```
