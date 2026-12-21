# Backend API Load & Latency Test (`NFR-PER-02` / `TC-07` / `TC-15`)

Skrip [backend-api.k6.js](./backend-api.k6.js) menguji latensi `GET /tasks/today` (ranking prioritas harian) dan `GET /tasks/list` menggunakan **Grafana k6** terhadap target **`NFR-PER-02`**:
- **P95 latency** `<= 800 ms`
- **P99 latency** `<= 1.500 ms`
- **Error rate** `0%` (mode `baseline`) / `< 0.5%` (mode `rps`, `NFR-SCA-01`)

## Cara Menjalankan

Pastikan seluruh layanan lokal aktif (`docker compose up -d`).

### Mode Default (`baseline`: 50 iterasi per endpoint, aman dari Rate Limit `60/menit`)

```powershell
docker run --rm `
  --network pandai_default `
  -v "${PWD}/apps/api/test/k6:/scripts:ro" `
  -e API_BASE_URL=http://backend:3000 `
  grafana/k6 run /scripts/backend-api.k6.js
```

> **Catatan:** Pada `setup()`, skrip mendaftarkan 1 akun QA baru, membuat 1 mata kuliah + 8 tugas (1 overdue, 7 aktif), menjalankan uji latensi, lalu menghapus mata kuliah tersebut (*cascade delete* seluruh tugas) pada `teardown()`.

### Mode Beban Puncak (`MODE=rps`: `20 -> 80 RPS`, `TC-15`)

```powershell
docker run --rm `
  --network pandai_default `
  -v "${PWD}/apps/api/test/k6:/scripts:ro" `
  -e API_BASE_URL=http://backend:3000 `
  -e MODE=rps `
  grafana/k6 run /scripts/backend-api.k6.js
```

> **Prasyarat `MODE=rps` (`NFR-RES-02`):** Backend membatasi `60 req/menit` per IP pada REST endpoint. Menjalankan `80 RPS` dari satu kontainer lokal akan memicu `HTTP 429` kecuali dijalankan terhadap instance load-test terisolasi dengan batas throttler dinaikkan atau dengan generator multi-IP.
