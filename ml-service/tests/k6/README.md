# ML Service Load & Latency Test (`NFR-PER-01` / `TC-05`)

Skrip [predict-duration.k6.js](./predict-duration.k6.js) menguji performa inferensi `POST /ml/predict-duration` menggunakan **Grafana k6** terhadap target kuantitatif **`NFR-PER-01`**:
- **P95 latency** `<= 60 ms`
- **P99 latency** `< 100 ms`
- **Error rate** `0%` & **100% contract schema checks lulus**

## Cara Menjalankan

Pastikan container `ml-service` sudah berjalan (`docker compose up -d ml-service`).

### Opsi A — Menggunakan Docker (`grafana/k6`, tanpa install k6 di host)

Dari root repository `PandAI` di PowerShell (memakai `--env-file .env` agar `ML_API_KEY` langsung diteruskan tanpa perlu mengetik secret di terminal):

```powershell
# Mode default: 1.000 request beruntun (RSK-01 / NFR-PER-01)
docker run --rm `
  --network pandai_default `
  --env-file .env `
  -v "${PWD}/ml-service/tests/k6:/scripts:ro" `
  -e ML_BASE_URL=http://ml-service:8000 `
  grafana/k6 run /scripts/predict-duration.k6.js
```

> **Catatan jaringan Docker:** Jika nama network compose bukan `pandai_default` (cek dengan `docker network ls`), ganti `--network ...` atau gunakan `--add-host=host.docker.internal:host-gateway` dengan `ML_BASE_URL=http://host.docker.internal:8000`.

### Mode Beban Normal → Puncak (`20 RPS` → `80 RPS`)

```powershell
docker run --rm `
  --network pandai_default `
  --env-file .env `
  -v "${PWD}/ml-service/tests/k6:/scripts:ro" `
  -e ML_BASE_URL=http://ml-service:8000 `
  -e MODE=rps `
  grafana/k6 run /scripts/predict-duration.k6.js
```

### Opsi B — Menggunakan `k6` Lokal (Jika Sudah Terpasang)

```powershell
$mlKey = (Select-String -Path .env -Pattern '^ML_API_KEY=').Line.Split('=', 2)[1].Trim().Trim('"').Trim("'")
k6 run -e ML_BASE_URL=http://127.0.0.1:8000 -e ML_API_KEY="$mlKey" ml-service/tests/k6/predict-duration.k6.js
```
