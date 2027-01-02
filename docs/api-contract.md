# **1\. Modul Autentikasi (NestJS)** 

---

Mengelola pendaftaran, login, dan sesi pengguna. 

#  **POST  /auth/register** 

**Fungsi**: Mendaftarkan akun baru agar data tugas dan jadwal tersimpan per pengguna. 

**Note:** `Rate limiting (PB-02 / SP-07): dual-layer maks 30 request / 15 menit per IP + 5 request / 15 menit per IP + email (HTTP 429 + header Retry-After). Validasi input (400) mengembalikan pesan spesifik per field dalam Bahasa Indonesia (contoh: "Nama tidak boleh kosong", "Format email tidak valid", "Password minimal 8 karakter"), dengan fallback "Data yang dikirimkan tidak sesuai dengan format yang diizinkan."` 

Request Body 

```json
{ 
"name": "Budi Santoso", 
"email": "user@example.com", 
"password": "securepassword123!" 
} 
```

Response (201 Created) 

```json
{ 
"statusCode": 201, 
"message": "Akun berhasil dibuat", 
"user": { 
"user_id": "123e4567-e89b-12d3-a456-426614174000", 
"name": "Budi Santoso", 
"email": "user@example.com" 
} 
} 
```

Response (400 Bad Request (Validation Error) )

```json
{ 
"statusCode": 400, 
"message": "Format email tidak valid",
"error": "Bad Request" 
} 
```

Response (409 Conflict (Email Already Exists) )

```json
{ 
"statusCode": 409, 
"message": "Email sudah terdaftar", 
"error": "Conflict" 
} 
```

Response (429 Too Many Requests (Rate Limit Exceeded) )

```json
{ 
"statusCode": 429, 
"message": "Terlalu banyak percobaan pendaftaran. Silakan coba lagi dalam 15 menit.",
"error": "Too Many Requests"
} 
```

#  **POST  /auth/login**

**Fungsi**: Masuk ke aplikasi dan mengamankan sesi.  

**Note:** `Access token expire dalam 15 menit (refresh token 7 hari, disimpan ter-hash SHA-256 per sesi di tabel user_sessions, maks 5 sesi aktif per akun dengan rotasi atomik - PB-01 / SP-03). Rate limiting (PB-02 / SP-07): dual-layer maks 5 percobaan gagal / 15 menit per IP + email (di-reset saat login sukses, kuota akun dikembalikan pada error non-401) + 60 request / 15 menit per IP (HTTP 429 + header Retry-After). Validasi input (400) mengembalikan pesan spesifik per field dalam Bahasa Indonesia.` 

Request Body 

```json
{ 
"email": "user@example.com", 
"password": "securepassword" 
} 
```

Response (200 OK) 

```json
{ 
"statusCode": 200, 
"message": "Login berhasil", 
"access_token": "eyJhbGci0iJIUzI1NiIsInR5cCI...", 
"refresh_token": "def502005df53528b9...", 
"user": { 
"user_id": "123e4567-e89b-12d3-a456-426614174000", 
"name": "Budi Santoso", 
"email": "user@example.com" 
} 
} 

```

Response (400 Bad Request (Validation Error) )

```json
{ 
"statusCode": 400, 
"message": "Format email tidak valid",
"error": "Bad Request" 
} 
```

Response (401 Unauthorized (Wrong Credentials or Unverified Email) )

```json
{ 
"statusCode": 401, 
"message": "Email atau password salah", 
"error": "Unauthorized" 
} 
```

Response (429 Too Many Requests (Rate Limit Exceeded) )

```json
{
  "statusCode": 429,
  "message": "Terlalu banyak percobaan login. Silakan coba lagi dalam 15 menit.",
  "error": "Too Many Requests"
}

```

 **GET  /auth/profile** 

**Fungsi:** Mengambil profil pengguna yang sedang login (menggunakan Bearer Access Token di Header; refresh\_token ditolak dengan 401\) saat FE baru dimuat ulang.

**Headers**: Authorization: Bearer jwt\_token\_here

Response (200 OK):

```json
{
"statusCode": 200,
"user_id": "a3f9e8... (UUID)",
"name": "Budi Santoso",
"email": "user@example.com",
"onboarding_status": true
}
```

Response (401 Unauthorized (Token Invalid / Expired) )

```json
{ 
"statusCode": 401, 
"message": "Sesi telah berakhir, silakan login kembali", 
"error": "Unauthorized" 
} 
```

#  **POST  /auth/refresh** 

**Fungsi:** Memperbarui access token (15 menit) yang telah kedaluwarsa tanpa mengharuskan pengguna login ulang, menggunakan refresh token (7 hari) yang valid dan cocok dengan hash tersimpan di database (token rotation; access\_token ditolak dengan 401).

Request Body

```json
{ "refresh_token": "def502005df53528b9..." } 
```

Response (200 OK)

```json
{ 
"statusCode": 200, 
"message": "Token berhasil diperbarui", 
"access_token": "eyJhbGci0iJIUzI1NiIsInR5cCI...", 
"refresh_token": "def502005df53528b9..." 
} 
```

Response (400 Bad Request (Validation Error))

```json
{
  "statusCode": 400,
  "message": "Refresh token wajib dilampirkan.",
  "error": "Bad Request"
}
```

Response (401 Unauthorized (Token Invalid / Expired))

```json
{
  "statusCode": 401,
  "message": "Refresh token tidak valid atau telah kedaluwarsa. Silakan login kembali.",
  "error": "Unauthorized"
}

```

# **2\. Modul Profil & Onboarding (NestJS)** 

---

#  **POST   /users/preferences** 

**Fungsi**: Mengatur preferensi awal agar algoritma penjadwalan memiliki batas waktu yang jelas. 

**Headers**: Authorization: Bearer \<jwt\_token\>

Request Body 

```json
{ 
"sleep_hours": {"start": "23:00", "end": "05:00"}, 
"productive_hours": {"start": "08:00", "end": "20:00"} 
} 
```

Response (201 Created)

```json
{ 
"statusCode": 201, 
"message": "Preferensi berhasil disimpan" 
}
```

Response (400 Bad Request (Validation / Logic Error) )

```json
{ 
"statusCode": 400, 
"message": [ 
"Jam tidur dan jam produktif tidak boleh tumpang tindih" 
], 
"error": "Bad Request" 
}
```

Response (401 Unauthorized)

```json
{ 
"statusCode": 401, 
"message": "Sesi tidak valid", 
"error": "Unauthorized" 
}
```

#  **GET  /users/preferences** 

**Fungsi**: Mengambil data preferensi pengguna saat ini (untuk ditampilkan di halaman Profil/Pengaturan). 

**Headers**: Authorization: Bearer jwt\_token\_here

Response (200 OK):

```json
{ 
"statusCode": 200, 
"sleep_hours": {"start": "23:00", "end": "05:00"}, 
"productive_hours": {"start": "08:00", "end": "20:00"} 
} 
```

Response (404 Not Found)

```json
{
  "statusCode": 404,
  "message": "Data preferensi belum ditemukan.",
  "error": "Not Found"
}
```

Response (401 Unauthorized)

```json
{ 
"statusCode": 401, 
"message": "Sesi tidak valid", 
"error": "Unauthorized" 
} 
```

#  **PUT   /users/preferences**

**Fungsi**: Memperbarui (menimpa/menyesuaikan) data preferensi pengguna yang sudah ada, seperti mengubah jam tidur, jam produktif

**Headers**: Authorization: Bearer \<jwt\_token\>

Request Body

```json
{ 
"sleep_hours": {"start": "22:00", "end": "04:30"}, 
"productive_hours": {"start": "09:00", "end": "21:00"} 
}
```

Response (200 OK)

```json
{ 
"statusCode": 200, 
"message": "Preferensi berhasil diperbarui" 
} 
```

Response (400 Bad Request )

```json
{ 
"statusCode": 400, 
"message": [ 
"Jam tidur dan jam produktif tidak boleh tumpang tindih" 
], 
"error": "Bad Request" 
} 
```

Response (404 Not Found)

```json
{ 
"statusCode": 404, 
"message": "Data preferensi belum ditemukan. Silakan lengkapi onboarding terlebih dahulu.", 
"error": "Not Found" 
} 
```

Response (401 Unauthorized (Masalah Token JWT) )

```json
{ 
"statusCode": 401, 
"message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.", 
"error": "Unauthorized" 
} 
```

# **3\. Modul Agenda Routine(NestJS)** 

---

#  **GET  /users/routines** 

**Fungsi:** Mengambil seluruh daftar agenda rutin mingguan milik pengguna yang sedang login.

**Headers**: Authorization: Bearer \<jwt\_token\>

Response (200 OK)

```json
{ 
"statusCode": 200, 
"message": "Data agenda rutin berhasil diambil", 
"routines": [ 
{ 
"schedule_id": "998e1200-e29b-41d4-a716-446655440000", 
"activity_name": "Rapat Organisasi", 
"day_of_week": "Friday", 
"start_time": "16:00", 
"end_time": "18:00" 
} 
] 
} 
```

Response (401 Unauthorized)

```json
{ 
"statusCode": 401, 
"message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.", 
"error": "Unauthorized" 
} 
```

#  **POST  /users/routines**

**Fungsi**: Menambahkan satu agenda rutin berulang baru ke dalam jadwal mingguan pengguna.

**Headers**: Authorization: Bearer \<jwt\_token\>

Request Body

```json
{
"activity_name": "Rapat Organisasi",
"day_of_week": "Friday",
"start_time": "16:00",
"end_time": "18:00"
}
```

Response (201 Created)

```json
{
"statusCode": 201,
"message": "Agenda rutin berhasil ditambahkan",
  	"routine": {
    		"schedule_id": "998e1200-e29b-41d4-a716-446655440000",
    		"activity_name": "Rapat Organisasi",
    		"day_of_week": "Friday",
    		"start_time": "16:00",    	
"end_time": "18:00"
  	}
}
```

Response (400 Bad Request — Validation / Logic Error)

```json
{
"statusCode": 400,
  	"message": [
    		"Nama aktivitas rutin tidak boleh kosong",
    		"day_of_week harus berupa Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, atau Sunday",
    		"Format start_time dan end_time harus HH:mm",
    		"Waktu selesai harus lebih akhir dari waktu mulai"
  	],
  	"error": "Bad Request"
}
```

Response (401 Unauthorized)

```json
{
  	"statusCode": 401,
  	"message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.",
  	"error": "Unauthorized"
}
```

#  **PUT  /users/routines/{schedule\_id}**

**Fungsi:** Memperbarui detail agenda rutin yang sudah tersimpan (nama aktivitas, hari, atau jam pelaksanaan). 

**Headers**: Authorization: Bearer \<jwt\_token\>

**Path Parameter:**

* `schedule_id` (UUID) — ID agenda rutin yang akan diubah.

Request Body

```json
{
  	"activity_name": "Asisten Lab",
  	"day_of_week": "Wednesday",
  	"start_time": "13:00",
  	"end_time": "15:00"
}
```

Response (200 OK)

```json
{
  	"statusCode": 200,
  	"message": "Agenda rutin berhasil diperbarui",
  	"routine": {
    		"schedule_id": "998e1200-e29b-41d4-a716-446655440000",
    		"activity_name": "Asisten Lab",
    		"day_of_week": "Wednesday",
    		"start_time": "13:00",
    		"end_time": "15:00"
  	}
}
```

Response (400 Bad Request — Validation Error)

```json
{
  	"statusCode": 400,
  	"message": [
    		"Format schedule_id tidak valid (harus UUID)",
    		"Waktu selesai harus lebih akhir dari waktu mulai"
  	],
  	"error": "Bad Request"
}
```

Response (403 Forbidden)

```json
{
  	"statusCode": 403,
  	"message": "Anda tidak memiliki izin untuk mengubah agenda rutin ini.",
  	"error": "Forbidden"
}
```

Response (404 Not Found)

```json
{
  	"statusCode": 404,
  	"message": "Agenda rutin dengan ID tersebut tidak ditemukan.",
  	"error": "Not Found"
}
```

Response (401 Unauthorized)

```json
{
  	"statusCode": 401,
  	"message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.",
  	"error": "Unauthorized"
}
```

#  **DELETE   /users/routines/{schedule\_id}**

**Fungsi:** Menghapus agenda rutin secara permanen agar slot waktu tersebut kembali tersedia untuk penjadwalan otomatis. 

**Headers**: Authorization: Bearer \<jwt\_token\>

**Path Parameter:**

* `schedule_id` (UUID) — ID agenda rutin yang akan dihapus.

Response (200 OK)

```json
{
  	"statusCode": 200,
  	"message": "Agenda rutin berhasil dihapus"
}
```

Response (403 Forbidden)

```json
{
  	"statusCode": 403,
  	"message": "Anda tidak memiliki izin untuk menghapus agenda rutin ini.",
  	"error": "Forbidden"
}
```

Response (404 Not Found)

```json
{
  	"statusCode": 404,
  	"message": "Agenda rutin dengan ID tersebut tidak ditemukan.",
  	"error": "Not Found"
}
```

Response (401 Unauthorized)

```json
{
  	"statusCode": 401,
  	"message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.",
  	"error": "Unauthorized"
}
```

# **4\. Modul Manajemen Tugas (NestJS)** 

---

#  **POST   /tasks/parse** 

**Fungsi**: Melakukan parsing teks tugas menggunakan LLM dari satu kalimat bebas. 

**Headers**: Authorization: Bearer \<jwt\_token\>

Note: rate limit 15x/menit

Request Body 

```json
{"text": "laporan DB 10 halaman deadline Jumat"} 
```

Response (200 OK)

```json
{ 
"statusCode": 200, 
"title": "Laporan DB", 
"course": "Database", 
"type": "laporan",
"deadline": "2026-11-13T23:59:00Z", 
"size": "10 halaman" 
} 
```

Response (400 Bad Request (Kesalahan Input) )

```json
{ 
"statusCode": 400, 
"message": [ 
"Teks tidak boleh kosong", 
"Teks maksimal terdiri dari 500 karakter" 
], 
"error": "Bad Request" 
} 
```

Response (502 Bad Gateway (Layanan LLM *Down*/*Timeout*) )

```json
{ 
"statusCode": 502, 
"message": "Layanan AI saat ini tidak dapat diakses. Silakan coba beberapa saat lagi atau gunakan form input manual.", 
"error": "Bad Gateway" 
} 
```

Response (429 Too Many Requests )

```json
{ 
"statusCode": 429, 
"message": "Anda terlalu sering melakukan generate jadwal. Silakan tunggu beberapa saat sebelum mencoba lagi.", 
"error": "Too Many Requests" 
} 
```

#  **POST   /tasks/create**

**Fungsi**: Menyimpan tugas melalui form input manual (untuk data yang diketik mandiri atau koreksi hasil parse).

**Headers**: Authorization: Bearer \<jwt\_token\>

Note (for BE) Validasi `course_id` ke token user. 

Request Body 

```json

{
"title": "Laporan DB",
"course_id": "550e8400-e29b-41d4-a716-446655440000",
"type": "Laporan",
"deadline": "2026-11-13T23:59:00Z",
"size": 10
}
```

Response (201 Created)

```json
{ 
"statusCode": 201, 
"message": "Tugas berhasil disimpan", 
"task_id": "123e4567-e89b-12d3-a456-426614174000" 
} 
```

Response (400 Bad Request (Format Tidak Valid) )

```json
{ 
"statusCode": 400, 
"message": [ 
"Format tanggal deadline tidak sesuai", 
"Parameter size harus berupa angka (integer)" 
], 
"error": "Bad Request" 
} 
```

Response (403 Forbidden )

```json
{ 
"statusCode": 403, 
"message": "Anda tidak memiliki izin untuk menyimpan tugas pada mata kuliah ini.", 
"error": "Forbidden" 
} 
```

Response (404 Not Found (Data Mata Kuliah Tidak Ada) )

```json
{ 
"statusCode": 404, 
"message": "Course tidak ditemukan.", 
"error": "Not Found" 
} 
```

#  **GET   /tasks/today** 

**Fungsi**: Menampilkan daftar urutan prioritas tugas harian berdasarkan skor. 

**Note**: hanya akan menampilkan 7 tugas teratas saja

Headers: Authorization: Bearer \<jwt\_token\>

Response (200 OK) 

```json
{
  "statusCode": 200,
  "tasks": [
    {
      "task_id": "be376d7a-0df0-4b9d-910e-bd9bc2f1eb61",
      "title": "Test ML Sync",
      "course_name": "Basis Data Lanjut",
      "deadline": "2026-12-25T23:59:00.000Z",
      "priority_score": 45.15,
      "reason": "Deadline 9 hari, estimasi 8 jam"
    },
    {
      "task_id": "6abbb2c7-34db-4dfb-bdc1-079f58ce3c59",
      "title": "Tugas 2",
      "course_name": "Basis Data Lanjut",
      "deadline": "2026-12-25T23:59:00.000Z",
      "priority_score": 26.97,
      "reason": "Deadline 9 hari, estimasi 3.2 jam"
    }
  ]
}
```

Response (401 Unauthorized (Masalah Token JWT) )

```json
{ 
"statusCode": 401, 
"message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.", 
"error": "Unauthorized" 
} 
```

Response (403 Forbidden \- Data Profil Wajib Belum Lengkap)

```json
{
  "statusCode": 403,
  "message": "Akses fitur dibatasi. Lengkapi minimal satu mata kuliah beserta tingkat pemahamannya terlebih dahulu.",
  "missing_data": [
    {
      "field": "courses",
      "label": "Mata kuliah beserta tingkat pemahaman",
      "reason": "Pengguna belum memiliki minimal 1 mata kuliah beserta tingkat pemahaman (1-5)."
    }
  ],
  "error": "Forbidden"
}
```

#  **GET   /tasks/list**

**Fungsi**: Mengambil seluruh daftar tugas milik pengguna yang sedang login beserta estimasi durasi dan status penyelesaiannya. 

Headers: Authorization: Bearer \<jwt\_token\>

Response (200 OK) 

```json
{
  "statusCode": 200,
  "message": "Data tugas berhasil diambil",
  "tasks": [
    {
      "task_id": "123e4567-e89b-12d3-a456-426614174000",
      "title": "Laporan DB",
      "course_id": "550e8400-e29b-41d4-a716-446655440000",
      "course_name": "Database",
      "type": "laporan",
      "deadline": "2026-12-25T23:59:00.000Z",
      "estimated_duration_hours": 4.4,
      "completion_status": "Belum"
    }
  ]
}

```

Response (200 OK) no task

```json
{
  "statusCode": 200,
  "message": "Data tugas berhasil diambil",
  "tasks": []
}
```

Response (401 Unauthorized (Masalah Token JWT)) 

```json
{
  "statusCode": 401,
  "message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.",
  "error": "Unauthorized"
}
```

# 

#  **GET   /tasks/{task\_id}** 

**Fungsi**: Mengambil detail satu tugas milik pengguna beserta hasil estimasi durasi ML (rentang jam, faktor utama, dan versi model).

Headers: Authorization: Bearer \<jwt\_token\>

Response (200 OK) 

```json
{
  "statusCode": 200,
  "task": {
    "task_id": "123e4567-e89b-12d3-a456-426614174000",
    "title": "Laporan DB",
    "course_id": "550e8400-e29b-41d4-a716-446655440000",
    "course_name": "Database",
    "type": "Laporan",
    "size": 10,
    "deadline": "2026-11-13T23:59:00.000Z",
    "estimated_duration_hours": 4.4,
    "duration_range_hours": { "min": 3.5, "max": 5.5 },
    "influencing_factors": [
      "Tingkat pemahaman mata kuliah (course_mastery) rendah (2), sehingga menambah estimasi waktu."
    ],
    "model_version": "baseline-v0.1",
    "predicted_at": "2026-11-10T08:00:00.000Z",
    "completion_status": "Belum"
  }
}
```

Response (400 Bad Request (Format ID Tidak Valid)) 

```json
{
  "statusCode": 400,
  "message": [
    "Format task_id tidak valid (harus UUID)"
  ],
  "error": "Bad Request"
}
```

Response (401 Unauthorized (Masalah Token JWT)) 

```json
{
  "statusCode": 401,
  "message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.",
  "error": "Unauthorized"
}
```

Response (403 Forbidden) 

```json
{
  "statusCode": 403,
  "message": "Anda tidak memiliki izin untuk mengakses tugas ini.",
  "error": "Forbidden"
}
```

Response (404 Not Found) 

```json
{
  "statusCode": 404,
  "message": "Tugas dengan ID tersebut tidak ditemukan.",
  "error": "Not Found"
}
```

#  **PUT   /tasks/{task\_id}**

**Fungsi**: Memperbarui data tugas yang sudah ada (misalnya jika ada perubahan deadline, salah ketik judul, atau koreksi ukuran halaman).

**Headers**: Authorization: Bearer \<jwt\_token\>

Path Parameter: task\_id (UUID)

Request Body

```json
{ 
"title": "Laporan DB Revisi Akhir", 
"course_id": "550e8400-e29b-41d4-a716-446655440000", 
"type": "Laporan", 
"deadline": "2026-11-15T23:59:00Z", 
"size": 15 
} 
```

Response (200 OK)

```json
{ 
"statusCode": 200, 
"message": "Data tugas berhasil diperbarui" 
} 
```

Response (400 Bad Request )

```json
{ 
"statusCode": 400, 
"message": [ 
"Format tanggal deadline tidak sesuai", 
"Parameter size harus berupa angka (integer)" 
], 
"error": "Bad Request" 
} 
```

Response (403 Forbidden )

```json
{ 
"statusCode": 403, 
"message": "Anda tidak memiliki izin untuk mengubah tugas ini.", 
"error": "Forbidden" 
} 
```

Response (404 Not Found )

```json
{ 
"statusCode": 404, 
"message": "Tugas dengan ID tersebut tidak ditemukan.", 
"error": "Not Found" 
} 
```

#  **DELETE  /tasks/{task\_id}**

**Fungsi**: Menghapus tugas dari sistem secara permanen. (di database sifat tugas dan schedule seharusnya cascade)

**Headers**: Authorization: Bearer \<jwt\_token\>

**Path Parameter**: task\_id (UUID)

Response (200 OK)

```json
{ 
"statusCode": 200, 
"message": "Tugas berhasil dihapus beserta jadwal yang terkait dengannya" 
} 
```

Response (403 Forbidden)

```json

{
  "statusCode": 403,
  "message": "Anda tidak memiliki izin untuk menghapus tugas ini.",
  "error": "Forbidden"
}
```

Response (404 Not Found)

```json
{ 
"statusCode": 404, 
"message": "Tugas dengan ID tersebut tidak ditemukan.", 
"error": "Not Found" 
} 
```

Response (401 Unauthorized)

```json
{ 
"statusCode": 401, 
"message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.", 
"error": "Unauthorized" 
} 
```

# **5\. Modul Penjadwalan Otomatis (NestJS)** 

---

#  **POST   /schedules/generate** 

**Fungsi**: Menyusun plotting otomatis tugas ke jam kosong di kalender dan memberikan saran selfstudy. 

Headers: Authorization: Bearer \<jwt\_token\>

Request Body 

```json
{ 
"target_date": "2026-11-10", 
"auto_fill_study": true 
} 
```

Response (200 OK) 

```json
{ 
"statusCode": 200, 
"status": "success", 
"warnings": [ "Laporan DB perlu dipecah ke hari lain" ], 
"schedule": [ 
{ 
"schedule_id": "111e4567-e89b-12d3-a456-426614174000", "task_id": "222e4567-e89b-12d3-a456-426614174000", 
"title": "Mengerjakan Laporan DB", 
"start_time": "2026-11-10T14:00:00Z", 
"end_time": "2026-11-10T16:00:00Z", 
"type": "self-study" 
} 
] 
} 
```

Response (400 Bad Request (Validasi Input & Logika Tanggal) )

```json
{ 
"statusCode": 400, 
"message": [ 
"Format target_date harus YYYY-MM-DD", 
"Tanggal tidak boleh di masa lalu", 
"auto_fill_study harus berupa nilai boolean (true/false)" 
], 
"error": "Bad Request" 
} 
```

Response (429 Too Many Requests) 

```json
{ 
"statusCode": 429, 
"message": "Anda terlalu sering melakukan generate jadwal. Silakan tunggu 1 menit sebelum mencoba lagi.",
"error": "Too Many Requests" 
} 
```

Response (401 Unauthorized (Masalah Token JWT) )

```json
{ 
"statusCode": 401, 
"message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.", 
"error": "Unauthorized" 
} 
```

Response (403 Forbidden \- Data Profil Wajib Belum Lengkap)

```json
{
  "statusCode": 403,
  "message": "Akses fitur dibatasi. Lengkapi minimal satu mata kuliah beserta tingkat pemahamannya terlebih dahulu.",
  "missing_data": [
    {
      "field": "courses",
      "label": "Mata kuliah beserta tingkat pemahaman",
      "reason": "Pengguna belum memiliki minimal 1 mata kuliah beserta tingkat pemahaman (1-5)."
    }
  ],
  "error": "Forbidden"
}
```

#  **POST   /schedules/cancel-schedule** 

**Fungsi**: Menandai kelas batal, mengosongkan slot waktu, dan memberikan saran kegiatan pengganti. 

Headers: Authorization: Bearer \<jwt\_token\>

Note: rate limit: 10x/menit

Request Body 

```json
{ "schedule_id": "333e4567-e89b-12d3-a456-426614174000" } 
```

Response (200 OK)

```json
{
"statusCode": 200, 
"message": "Jadwal kelas dibatalkan dan slot waktu telah dikosongkan",
  	"freed_time_slot": {
    		"start_time": "2026-11-10T10:00:00Z",
    		"end_time": "2026-11-10T12:00:00Z"
  	},
  	"suggested_replacements": [
    		{
      		"task_id": "222e4567-e89b-12d3-a456-426614174000",
      		"title": "Laporan DB",
      		"reason": "Prioritas tertinggi dengan estimasi durasi cocok dengan slot kosong"
    		}
  	]
}
```

Response (400 Bad Request (Validasi Input & Logika Tanggal) )

```json
{ 
"statusCode": 400, 
"message": [ 
"Format target_date harus YYYY-MM-DD", 
"Tanggal tidak boleh di masa lalu", 
"auto_fill_study harus berupa nilai boolean (true/false)" 
], 
"error": "Bad Request" 
} 
```

Response (429 Too Many Requests) 

```json
{ 
"statusCode": 429, 
"message": "Anda terlalu sering melakukan generate jadwal. Silakan tunggu 1 menit sebelum mencoba lagi.",
"error": "Too Many Requests" 
} 
```

Response (403 Forbidden (Course ID) ) 

```json
{ 
"statusCode": 403, 
"message": "Anda tidak memiliki izin untuk membatalkan atau mengubah jadwal ini.", 
"error": "Forbidden" } 
```

Response (404 Not Found (Data Jadwal Tidak Ada) )

```json
{ 
"statusCode": 404, 
"message": "Jadwal dengan ID tersebut tidak ditemukan.", 
"error": "Not Found" 
} 
```

Response (401 Unauthorized (Masalah Token JWT) )

```json
{ 
"statusCode": 401, 
"message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.", 
"error": "Unauthorized" 
} 
```

#  **GET   /schedules**

**Fungsi:** Mengambil daftar jadwal pengguna dalam rentang waktu tertentu untuk dirender pada antarmuka kalender mingguan atau bulanan di *frontend*. 

Headers: Authorization: Bearer \<jwt\_token\>

Query Parameters:

* start\_date (Wajib, format: YYYY-MM-DD)  
* end\_date (Wajib, format: YYYY-MM-DD)

Response (200 OK)

```json
{
"statusCode": 200, 
  	"message": "Data jadwal berhasil diambil",
  	"date_range": {
    		"start": "2026-11-01",
    		"end": "2026-11-30"
  	},
  	"schedules": [
{
      			"schedule_id": "444e4567-e89b-12d3-a456-426614174000",
      			"task_id": null,
      			"title": "Kelas Database",
      			"type": "class",
      			"start_time": "2026-11-12T08:00:00Z",
      			"end_time": "2026-11-12T10:00:00Z",
      			"completion_status": null
    		},
    		{
      			"schedule_id": "111e4567-e89b-12d3-a456-426614174000",
      			"task_id": "222e4567-e89b-12d3-a456-426614174000",
      			"title": "Mengerjakan Laporan DB",
      			"type": "self-study",
      			"start_time": "2026-11-13T14:00:00Z",
      			"end_time": "2026-11-13T16:00:00Z",
      			"completion_status": "Selesai"
    		}
  	]
}
```

Note: Kalau schedule kosong, bisa return empty array  
Response (400 Bad Request (Validasi Query Parameter & Rentang Tanggal) )

```json
{ 
"statusCode": 400, 
"message": [ 
"Parameter start_date dan end_date wajib diisi", 
"Format tanggal harus YYYY-MM-DD", 
"end_date tidak boleh lebih awal dari start_date", 
"Rentang pencarian maksimal adalah 60 hari" 
], 
"error": "Bad Request" 
} 
```

Response (401 Unauthorized (Masalah Token JWT) )

```json
{ 
"statusCode": 401, 
"message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.", 
"error": "Unauthorized" 
} 
```

# **6\. Modul Impor Jadwal (NestJS)** 

---

#  **POST  /schedules/sync/google-calendar** 

**Fungsi:** Mengimpor jadwal kuliah dengan menyinkronkan akun Google Calendar 

Headers: Authorization: Bearer \<jwt\_token\>

Request Body

```json
{ 
"google_access_token": "ya29.a0AfB_by...", 
"sync_start_date": "2026-08-01", 
"sync_end_date": "2026-12-31" 
} 
```

Response (200 Success)

```json
{ 
"statusCode": 200, 
"message": "Sinkronisasi Google Calendar berhasil", 
"imported_events_count": 5, 
"schedules": [ 
{ 
"schedule_id": "444e4567-e89b-12d3-a456-426614174000", 
"title": "Kelas Database", 
"start_time": "2026-11-12T08:00:00Z", 
"end_time": "2026-11-12T10:00:00Z" 
} 
] 
} 
```

Response (400 Bad Request (Invalid Google Token) )

```json
{ 
"statusCode": 400, 
"message": "Token akses Google tidak valid atau telah kedaluwarsa. Silakan integrasi ulang Google Account Anda.", 
"error": "Bad Request" 
} 
```

Response (502 Bad Gateway (Google API Down) )

```json
{ 
"statusCode": 502, 
"message": "Service google calender saat ini sedang tidak dapat diakses. Silakan coba beberapa saat lagi.", 
"error": "Bad Gateway" 
} 
```

#  **POST  /schedules/sync/screenshot** 

**Fungsi**: Mengekstraksi jadwal kuliah dari unggahan screenshot menggunakan LLM Vision. 

Headers: 

* Authorization: Bearer \<jwt\_token\>  
* Content-Type: multipart/form-data

Note: hanya boleh JPEG/JPG/PNG/, batas maksimal file 5MB, Rate limit 20x/hari

Request Body   
file: (Binary File / Gambar Screenshot Jadwal)

Response (200 OK) 

```json
{ 
"statusCode": 200, 
"message": "Ekstraksi gambar berhasil", 
"extracted_schedules": [ 
{ 
"title": "Kalkulus Lanjut", 
"day_of_week": "Monday", 
"start_time": "10:00:00", 
"end_time": "12:00:00", 
"confidence_score": 0.95 
}, 
{ 
"title": "Jaringan Komputer", 
"day_of_week": "Wednesday", 
"start_time": "13:00:00", 
"end_time": "15:00:00", 
"confidence_score": 0.88 
} 
]
} 
```

Response (415 Unsupported Media Type (Bukan Gambar) )

```json
{ 
"statusCode": 415, 
"message": "Format file tidak didukung. Harap unggah gambar berformat JPEG, JPG atau PNG.", 
"error": "Unsupported Media Type" 
} 
```

Response (413 Payload Too Large (Ukuran Gambar Kebesaran) )

```json
{ 
"statusCode": 413, 
"message": "Ukuran gambar terlalu besar. Maksimal ukuran file adalah 5MB.", 
"error": "Payload Too Large" } 
```

Response (422 Unprocessable Entity (Gagal Ekstrak Jadwal) )

```json
{ 
"statusCode": 422, 
"message": "Sistem tidak dapat menemukan teks jadwal yang valid pada gambar tersebut. Pastikan gambar jelas dan tidak terpotong.", 
"error": "Unprocessable Entity" 
} 
```

Response (429 Too Many Requests (Rate Limit LLM Vision) )

```json
{ 
"statusCode": 429, 
"message": "Batas harian unggah screenshot Anda telah habis. Silakan input manual atau coba lagi besok.",
"error": "Too Many Requests" 
} 
```

Response (401 Unauthorized (Masalah Token JWT) )

```json
{ 
"statusCode": 401, 
"message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.", 
"error": "Unauthorized" 
} 
```

# **7\. Modul Feedback Loop & Review (NestJS)** 

---

 

#  **GET  /schedules/pending-reviews** 

**Fungsi**: Mengambil daftar sesi belajar (`Tugas` / `Self-Study`) yang sudah berakhir dan belum direview untuk ditampilkan sebagai pengingat review pasca-sesi. 

Headers: Authorization: Bearer \<jwt\_token\>

Query Parameters (Optional): `?include_expired=false` (default `false`; jika `false`, hanya menampilkan sesi yang belum melewati batas 24 jam pasca-sesi / `end_time + 24 jam`)

Response (200 OK)

```json
{
  "statusCode": 200,
  "message": "Daftar sesi menunggu review berhasil diambil",
  "pending_count": 1,
  "pending_reviews": [
    {
      "schedule_id": "550e8400-e29b-41d4-a716-446655440000",
      "task_id": "be376d7a-0df0-4b9d-910e-bd9bc2f1eb61",
      "course_id": "fb0d0fbb-2b70-4b2a-93ee-5dc04c694196",
      "course_name": "Basis Data Lanjut",
      "title": "Laporan Normalisasi Database",
      "start_time": "2027-01-02T09:00:00.000Z",
      "end_time": "2027-01-02T11:00:00.000Z",
      "planned_duration_hours": 2,
      "minutes_since_ended": 20,
      "is_reminder_due": true,
      "auto_unconfirmed_at": "2027-01-03T11:00:00.000Z"
    }
  ]
}
```

Response (400 Bad Request (Validasi Query Parameter) )

```json
{
  "statusCode": 400,
  "message": [
    "Parameter include_expired harus berupa nilai boolean ('true' atau 'false')"
  ],
  "error": "Bad Request"
}
```

Response (401 Unauthorized (Masalah Token JWT) )

```json
{
  "statusCode": 401,
  "message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.",
  "error": "Unauthorized"
}
```

#  **POST  /schedules/{id}/review** 

**Fungsi**: Menyimpan form review pasca-sesi (durasi aktual, status penyelesaian, rating pemahaman baru), memperbarui `courses.confidence_level`, serta mengakumulasi `tasks.actual_duration_hours` (non-`Dibatalkan`) dan menyinkronkan status tugas secara atomik (`FOR UPDATE`). 

**Note**:
* Hanya berlaku untuk `session_type` `'Tugas'` atau `'Self-Study'` yang sudah berakhir (`now >= end_time`).
* `actual_duration_hours`: angka desimal `0` s.d. `24` jam per sesi (dibulatkan 2 desimal).
* `completion_status`: `'Selesai'`, `'Sebagian'`, `'Dibatalkan'`, atau `'Belum'`.
* `new_confidence_rating`: integer `1` s.d. `5`.

Headers: Authorization: Bearer \<jwt\_token\>

Path Parameter: schedule\_id (UUID)

Request Body 

```json
{ 
"actual_duration_hours": 2, 
"completion_status": "Sebagian", 
"new_confidence_rating": 4 
} 
```

Response (200 OK)

```json
{
  "statusCode": 200,
  "message": "Review berhasil disimpan",
  "updated_schedule_status": "Sebagian",
  "actual_duration_hours": 2,
  "updated_course_confidence": 4,
  "needs_reschedule": true,
  "next_action_suggestion": "Tugas belum selesai, algoritma akan merekomendasikan sisa durasi di penjadwalan berikutnya"
}
```

*(Catatan field respons: `updated_course_confidence` bernilai `null` jika jadwal tidak terhubung ke mata kuliah; `needs_reschedule` bernilai `true` untuk `'Sebagian'` / `'Belum'` dan `false` untuk `'Selesai'` / `'Dibatalkan'`.)*

Response (400 Bad Request (Validasi Input / Parameter / State Sesi) )

```json
{
  "statusCode": 400,
  "message": [
    "actual_duration_hours tidak boleh bernilai negatif",
    "actual_duration_hours maksimal 24 jam per sesi",
    "completion_status harus berupa 'Selesai', 'Sebagian', 'Dibatalkan', atau 'Belum'",
    "new_confidence_rating harus bernilai antara 1 hingga 5"
  ],
  "error": "Bad Request"
}
```

*(Kondisi 400 lainnya: format `schedule_id` bukan UUID, jadwal bertipe `'Kelas'` -> `"Jadwal kelas tidak memerlukan review sesi belajar."`, atau sesi belum berakhir -> `"Sesi belajar belum berakhir sehingga belum dapat direview."`.)*

Response (403 Forbidden (Schedule ID))

```json
{ 
"statusCode": 403, 
"message": "Anda tidak memiliki izin untuk menyimpan review pada jadwal ini.", 
"error": "Forbidden" 
} 
```

Response (404 Not Found (Data Jadwal Tidak Ada) )

```json
{ 
"statusCode": 404, 
"message": "Jadwal dengan ID tersebut tidak ditemukan.", 
"error": "Not Found" 
} 
```

Response (409 Conflict (Mencegah Review Ganda) )

```json
{ 
"statusCode": 409, 
"message": "Jadwal ini sudah pernah direview sebelumnya dan tidak dapat diubah lagi.", 
"error": "Conflict" 
} 
```

Response (401 Unauthorized (Masalah Token JWT) )

```json
{ 
"statusCode": 401, 
"message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.", 
"error": "Unauthorized" 
} 
```

# **8\. Modul Analitik (NestJS)** 

---

#  **GET   /users/summary/weekly**

**Fungsi:** Menampilkan dasbor evaluasi mingguan pengguna.

Headers: Authorization: Bearer \<jwt\_token\>

Query Parameters (Optional): ?week\_start=2026-11-02

Response (200 OK)

```json
{ 
"statusCode": 200, 
"completion_ratio": "80%", 
"total_hours_per_course": {
"Database": 4, 
"Algoritma": 2
}, 
"mastery_trends": { 
"Database": {"previous": 3, "current": 4, "highlight": false}, 
"Kalkulus": {"previous": 4, "current": 3, "highlight": true} 
} 
} 
```

Response (200 OK, new user)

```json
{ 
"statusCode": 200, 
"completion_ratio": "0%", 
"total_hours_per_course": {}, 
"mastery_trends": {} 
} 
```

Response (400 Bad Request (Validasi Query Parameter) )

```json
{ 
"statusCode": 400, 
"message": [ 
"Format week_start tidak valid, harus menggunakan standar YYYY-MM-DD", 
"Tahun week_start berada di luar batas yang diizinkan" 
], 
"error": "Bad Request" 
} 
```

Response (401 Unauthorized (Masalah Token JWT) )

```json
{ 
"statusCode": 401, 
"message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.", 
"error": "Unauthorized" 
} 
```

# **9\. Modul Machine Learning (FastAPI)** 

---

#  **GET  /ml/health** 

**Fungsi**: Mengecek layanan ML hidup dan model ter-load. Dipakai oleh QA, MLOps, dan BE sebelum memanggil prediksi. Tidak butuh X-API-Key.

Response (200 OK) 

```json
{
  "status": "ok",
  "model_loaded": true,
  "model_version": "v2",
  "model_name": "pandai-duration-v2"
}
```

Response (503 Service Unavailable) 

```json
{
  "status": "degraded",
  "model_loaded": false,
  "model_version": null
}
```

#  **POST   /ml/predict-duration** 

**Fungsi:** Memprediksi estimasi durasi pengerjaan tugas (jam), rentang min–max, dan faktor utama berdasarkan model regresi klasik Scikit-learn (selaras dengan ml-service/app.py).

Headers: X-API-Key: \<secret\_key\_internal\> (wajib saat ML\_API\_KEY di-set di environment)

Note features.type:

* Tipe utama: `laporan`, `coding`, `presentasi`, `praktikum` (case-insensitive, auto-trim).  
* Mapping alias:  
  * `laporan`: `esai`, `makalah`, `paper`, `proposal`  
  * `presentasi`: `ppt`, `slide`  
  * `coding`: `program`, `pemrograman`  
  * `praktikum`: `lab`, `latihan`, `kuis`, `ujian`, `uts`, `uas`  
* Fallback: Input di luar daftar di atas tidak ditolak, tapi otomatis dihitung sebagai `laporan` plus catatan di `factors`.  
* Pending (FE-BE-ML): Mapping untuk `soal_latihan` dan `belajar` menyusul bareng tim ML.

Request Body

```json
{
  "task_id": "123e4567-e89b-12d3-a456-426614174000",
  "user_id": "a3f9e800-e29b-41d4-a716-446655440000",
  "features": {
    "size": 10,
    "type": "laporan",
    "course_mastery": 2
  }
}
```

Response (200 OK)

```json
{
  "estimated_duration_hours": 4.4,
  "duration_range_hours": { "min": 3.5, "max": 5.5 },
  "factors": [
    "Ukuran tugas sedang",
    "Pemahaman matkul rendah"
  ]
}
```

Response (422 Unprocessable Entity )

```json
{
  "detail": [
    {
      "loc": ["body", "features", "course_mastery"],
      "msg": "Input should be less than or equal to 5",
      "type": "less_than_equal"
    },
    {
      "loc": ["body", "features", "size"],
      "msg": "Input should be greater than 0",
      "type": "greater_than"
    }
  ]
}
```

Response (401 Unauthorized (API Key Salah/Hilang) )

```json
{
  "detail": "X-API-Key tidak valid"
}
```

Response (500 Internal Server Error )

```json
{
  "detail": "Terjadi kesalahan pada komputasi model ML. Gagal menghasilkan prediksi."
}
```

 

# **10\. Skema Feedback Loop & Retrain Model** 

---

Retrain model ML tidak lewat endpoint. Algoritma akan berjalan secara otomatis melalui Batch Script dengan kondisi pemicu (Trigger): sudah lebih dari seminggu sejak retrain terakhir DAN jumlah data \*task\* baru telah melewati \*threshold\* tertentu. 

Backend WAJIB menyimpan kolom berikut di dalam tabel tugas: 

| Kolom  | Tipe  | Diisi Saat  | Sumber Data  |
| :---- | :---- | :---- | :---- |
| predicted\_input  | JSON  | Memanggil prediksi  | Salinan **request** dari /ml/predict-duration  |
| estimated\_Hours  | Float | Memanggil prediksi  | **Response** dari layanan ML  |
| predicted\_min\_hours | Float | Memanggil prediksi  | Response dari layanan ML (Modul 9\)  |
| predicted\_max\_hours  | Float | Memanggil prediksi  | Response dari layanan ML (Modul 9\) |
| influencing\_factors  | JSON  | Memanggil prediksi  | Response dari layanan ML (Modul 9\) |
| model\_version  | String / Null  | Memanggil prediksi  | si **Response** dari layanan ML (atau Health)  |
| predicted\_at  | Timestamp  | Memanggil prediksi | Waktu server sistem Backend  |
| actual\_duration\_hours | Float | Pengguna isi review  | POST /schedules/{id}/review  |
| completion\_status  | Enum  | Pengguna isi review  | POST /schedules/{id}/review |

# **11\. Quality Assurance (QA) & CI/CD Requirements** 

---

# **A. ML Requirements**

Pipeline QA akan memverifikasi dependensi ini. Pustaka AutoML (pycaret, auto-sklearn, autosklearn, lazypredict, tpot, flaml) **DILARANG KERAS** dan akan menyebabkan build gagal. 

```py
# ==========================================
# 1. Core Classical ML & Data Processing (Pinned)
# ==========================================
numpy==2.5.5
pandas==3.1.1
scikit-learn==1.9.1
joblib>=1.4.0,<2.0.0

# ==========================================
# 2. Data Visualization & EDA
# ==========================================
matplotlib>=3.9.0,<4.0.0
seaborn>=0.13.0,<1.0.0

# ==========================================
# 3. API Deployment Framework (< 100ms)
# ==========================================
fastapi>=0.115.0,<1.0.0
uvicorn[standard]>=0.30.0,<1.0.0
pydantic>=2.9.0,<3.0.0

# ==========================================
# 4. Quality Assurance & Automated Testing
# ==========================================
pytest>=8.2.0,<9.0.0
httpx>=0.27.0,<1.0.0
```

# **B. Docker Configurations** 

Konfigurasi Container standardisasi untuk Backend (`apps/api/Dockerfile`) dan ML (`ml-service/Dockerfile`). 

```dockerfile
FROM node:26-alpine
RUN apk add --no-cache openssl
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx prisma generate
RUN npm run build
EXPOSE 3000
CMD ["node", "dist/main.js"]
```

# **C. CI/CD GitHub Actions (`.github/workflows/ci.yml`)** 

Alur otomasi yang dijalankan pada setiap PR atau Push ke branch `integration/pandai` atau `main` dengan *path filtering* dan satu required check `ci-quality-gate`:

- **`ml-service-ci`**: Audit 0% AutoML + versi pinned (`numpy`, `pandas`, `scikit-learn`), build Docker image Python `3.15.2-slim`, dan eksekusi `pytest -v --cov=. --cov-report=term-missing` (latensi `< 100ms`).
- **`backend-ci`**: Node.js 26 LTS -> `npm ci`, `npx prisma generate`, `npm run lint` (Oxlint), `npx tsc --noEmit`, `npm run build`, dan `npm run test:cov` (Vitest mock-based, coverage `>= 80%`).
- **`mobile-ci`**: Validasi `expo config --json` serta static analysis / unit test jika tersedia (tanpa native/EAS build).
- **`ci-quality-gate`**: Required status check tunggal yang menggabungkan hasil seluruh job di atas.

# **12\. Modul Course (NestJS)** 

---

#  **POST   /courses/create** 

**Fungsi**: Menambahkan mata kuliah baru beserta tingkat pemahaman awal (confidence\_level) milik pengguna. 

**Headers**: Authorization: Bearer \<jwt\_token\>

**Note**: Maksimal 20 mata kuliah per pengguna; confidence\_level bernilai integer 1–5 (dipakai sebagai course\_mastery saat prediksi durasi ML). 

Request Body 

```json
{
  "name": "Database",
  "confidence_level": 2
}
```

Response (201 Created)

```json
{
  "statusCode": 201,
  "message": "Mata kuliah berhasil ditambahkan",
  "course": {
    "course_id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "Database",
    "confidence_level": 2
  }
}
```

Response (400 Bad Request (Kesalahan Input) )

```json
{
  "statusCode": 400,
  "message": [
    "Nama mata kuliah tidak boleh kosong",
    "confidence_level harus berada di antara 1 dan 5",
    "Maksimal mata kuliah yang diizinkan adalah 20"
  ],
  "error": "Bad Request"
}
```

Response (401 Unauthorized)

```json
{
  "statusCode": 401,
  "message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.",
  "error": "Unauthorized"
}
```

#  **GET   /courses/list** 

**Fungsi**: Mengambil seluruh daftar mata kuliah milik pengguna yang sedang login beserta jumlah tugasnya (dipakai untuk dropdown form tugas & halaman Daftar Mata Kuliah). 

Headers: Authorization: Bearer \<jwt\_token\>

Response (200 OK) 

```json
{
  "statusCode": 200,
  "message": "Data mata kuliah berhasil diambil",
  "courses": [
    {
      "course_id": "fb0d0fbb-2b70-4b2a-93ee-5dc04c694196",
      "name": "Basis Data Lanjut",
      "confidence_level": 4,
      "total_tasks": 3,
      "created_at": "2026-12-11T07:30:29.641Z"
    },
    {	
      "course_id": "ad17ae7b-5467-4492-aaac-9c379c4b8239",
      "name": "Calculus",
      "confidence_level": 5,
      "total_tasks": 2,
      "created_at": "2026-12-15T09:03:37.016Z"
    }
  ]
}

```

Response (200 OK \- Created Empty)

```json
{
  "statusCode": 200,
  "message": "Data mata kuliah berhasil diambil",
  "courses": []
}
```

Response (401 Unauthorized) 

```json
{
  "statusCode": 401,
  "message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.",
  "error": "Unauthorized"
}
```

#  **GET   /courses/{course\_id}** 

**Fungsi**: Mengambil detail satu mata kuliah beserta daftar tugas yang terkait dengannya. 

**Headers**: Authorization: Bearer \<jwt\_token\>

**Path Parameter:** course\_id (UUID) 

Response (200 OK) 

```json
{
  "statusCode": 200,
  "message": "Detail mata kuliah berhasil diambil",
  "course": {
    "course_id": "ad17ae7b-5467-4492-aaac-9c379c4b8239",
    "name": "Calculus",
    "confidence_level": 5,
    "created_at": "2026-12-15T09:03:37.016Z",
    "tasks": [
      {
        "task_id": "324cf576-b1d5-45fc-b218-202630bf6b75",
        "title": "Tugas H-1 UTC Calculus",
        "type": "soal_latihan",
        "deadline": "2026-12-25T23:59:00.000Z",
        "estimated_duration_hours": 2.8,
        "completion_status": "Belum"
      },
      {
        "task_id": "3e425585-40aa-47e1-b319-423194004678",
        "title": "Belajar Calculus before UAC",
        "type": "belajar",
        "deadline": "2027-01-02T23:59:00.000Z",
        "estimated_duration_hours": 1.2,
        "completion_status": "Belum"
      }
    ]
  }
}

```

Response (400 Bad Request (Format ID Tidak Valid)) 

```json
{
  "statusCode": 400,
  "message": [
    "Format course_id tidak valid (harus UUID)"
  ],
  "error": "Bad Request"
}
```

Response (401 Unauthorized (Masalah Token JWT)) 

```json
{
  "statusCode": 401,
  "message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.",
  "error": "Unauthorized"
}
```

Response (403 Forbidden) 

```json
{
  "statusCode": 403,
  "message": "Anda tidak memiliki izin untuk mengakses mata kuliah ini.",
  "error": "Forbidden"
}
```

Response (404 Not Found) 

```json
{
  "statusCode": 404,
  "message": "Mata kuliah dengan ID tersebut tidak ditemukan.",
  "error": "Not Found"
}
```

#  **PUT   /courses/{course\_id}** 

**Fungsi**: Memperbarui nama mata kuliah atau tingkat pemahaman (confidence\_level). 

**Headers**: Authorization: Bearer \<jwt\_token\>

**Path Parameter:** course\_id (UUID) 

Request Body

```json
{
  "name": "Basis Data Lanjut",
  "confidence_level": 4
}
```

Response (200 OK)

```json
{
  "statusCode": 200,
  "message": "Mata kuliah berhasil diperbarui",
  "course": {
    "course_id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "Basis Data Lanjut",
    "confidence_level": 4
  }
}

```

Response (400 Bad Request )

```json
{
  "statusCode": 400,
  "message": [
    "Format course_id tidak valid (harus UUID)",
    "Nama mata kuliah tidak boleh kosong",
    "confidence_level harus berada di antara 1 dan 5"
  ],
  "error": "Bad Request"
}

```

Response (403 Forbidden )

```json
{
  "statusCode": 403,
  "message": "Anda tidak memiliki izin untuk mengubah mata kuliah ini.",
  "error": "Forbidden"
}

```

Response (404 Not Found )

```json
{
  "statusCode": 404,
  "message": "Mata kuliah dengan ID tersebut tidak ditemukan.",
  "error": "Not Found"
}

```

Response (401 Unauthorized) 

```json
{
  "statusCode": 401,
  "message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.",
  "error": "Unauthorized"
}

```

#  **DELETE  /courses/{course\_id}** 

**Fungsi**: Menghapus mata kuliah secara permanen (tugas dan jadwal terkait ikut terhapus secara *cascade*). 

**Headers**: Authorization: Bearer \<jwt\_token\>

**Path Parameter:** course\_id (UUID) 

Response (200 OK)

```json
{
  "statusCode": 200,
  "message": "Mata kuliah berhasil dihapus"
}
```

Response (403 Forbidden)

```json
{
  "statusCode": 403,
  "message": "Anda tidak memiliki izin untuk menghapus mata kuliah ini.",
  "error": "Forbidden"
}
```

Response (404 Not Found)

```json
{
  "statusCode": 404,
  "message": "Mata kuliah dengan ID tersebut tidak ditemukan.",
  "error": "Not Found"
}
```

Response (401 Unauthorized)

```json
{
  "statusCode": 401,
  "message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.",
  "error": "Unauthorized"
}
```

# **13\. Modul Kelengkapan Profile (NestJS)**

---

#  **GET  /users/profile-completeness** 

**Fungsi**: Mengambil status kelengkapan 3 komponen profil pengguna (jam aktif, agenda rutin, dan mata kuliah beserta tingkat pemahaman) untuk menampilkan atau menyembunyikan banner pengingat di halaman Hari Ini. 

**Headers**: Authorization: Bearer \<jwt\_token\> 

Note:

* active\_hours lengkap jika pengguna sudah mengisi preferensi sleep\_hours dan productive\_hours (POST /users/preferences).  
* routines lengkap jika pengguna memiliki minimal 1 jadwal rutin (POST /users/routines). Bersifat non-blocking (tidak mengunci fitur).  
* courses lengkap jika pengguna memiliki minimal 1 mata kuliah beserta nilai confidence\_level 1-5 (POST /courses/create). Bersifat blocking (wajib untuk mengakses GET /tasks/today dan POST /schedules/generate).

Response (200 OK \- Profil Lengkap) 

```json
{
  "statusCode": 200,
  "message": "Status kelengkapan profil berhasil diambil",
  "is_profile_complete": true,
  "can_access_features": true,
  "components": {
    "active_hours": {
      "is_complete": true,
      "is_blocking": false
    },
    "routines": {
      "is_complete": true,
      "total_routines": 3,
      "is_blocking": false
    },
    "courses": {
      "is_complete": true,
      "total_courses": 4,
      "is_blocking": true
    }
  },
  "missing_items": []
}
```

Response (200 OK \- Profil Belum Lengkap / Pengguna Baru) 

```json
{
  "statusCode": 200,
  "message": "Status kelengkapan profil berhasil diambil",
  "is_profile_complete": false,
  "can_access_features": false,
  "components": {
    "active_hours": {
      "is_complete": false,
      "is_blocking": false
    },
    "routines": {
      "is_complete": false,
      "total_routines": 0,
      "is_blocking": false
    },
    "courses": {
      "is_complete": false,
      "total_courses": 0,
      "is_blocking": true
    }
  },
  "missing_items": [
    {
      "field": "active_hours",
      "label": "Jam aktif dan jam tidur",
      "is_blocking": false,
      "message": "Lengkapi jam tidur dan jam produktif agar batas waktu penjadwalan lebih akurat."
    },
    {
      "field": "routines",
      "label": "Agenda rutin mingguan",
      "is_blocking": false,
      "message": "Tambahkan agenda rutin agar jadwal tetap tidak bertabrakan (opsional, tidak mengunci fitur)."
    },
    {
      "field": "courses",
      "label": "Mata kuliah beserta tingkat pemahaman",
      "is_blocking": true,
      "message": "Minimal 1 mata kuliah beserta tingkat pemahaman (1-5) wajib diisi untuk mengakses prioritas Hari Ini dan penjadwalan otomatis."
    }
  ]
}
```

Response (401 Unauthorized \- Masalah Token JWT) 

```json
{
  "statusCode": 401,
  "message": "Sesi Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.",
  "error": "Unauthorized"
}

```

Guard Pembatasan Akses Fitur (ProfileCompletenessGuard)

Endpoint yang Dilindungi:

* GET /tasks/today (Modul 4 \- Daftar prioritas tugas Hari Ini)  
* POST /schedules/generate (Modul 5 \- Penyusunan jadwal otomatis)

Perilaku Guard:

* Jika pengguna sudah memiliki minimal 1 mata kuliah dengan confidence\_level valid (1-5), request diteruskan ke controller meskipun agenda rutin (routines) masih kosong.  
* Jika pengguna belum memiliki minimal 1 mata kuliah, request langsung ditolak sebelum masuk ke service dengan status 403 Forbidden dan daftar data yang kurang pada properti missing\_data.

Response (403 Forbidden \- Data Profil Wajib Belum Lengkap)

```json
{
  "statusCode": 403,
  "message": "Akses fitur dibatasi. Lengkapi minimal satu mata kuliah beserta tingkat pemahamannya terlebih dahulu.",
  "missing_data": [
    {
      "field": "courses",
      "label": "Mata kuliah beserta tingkat pemahaman",
      "reason": "Pengguna belum memiliki minimal 1 mata kuliah beserta tingkat pemahaman (1-5)."
    }
  ],
  "error": "Forbidden"
}

```

# **14\. Modul Priority Score (BE)**

---

Sistem penilaian prioritas tugas dibagi menjadi dua rentang utama untuk memisahkan dengan tegas antara tugas yang masih dalam batas waktu dan tugas yang sudah melewati tenggat (*overdue*).

## **1\. Rentang Normal (Belum Lewat Deadline)** 

**Rentang Skor:** 0.00 – 90.00

$\text{Score}=90\times \left({0.45\cdot {U}_{\text{deadline}}+0.25\cdot {D}_{\text{ml}}+0.20\cdot {W}_{\text{task}}+0.10\cdot {M}_{\text{mastery}}}\right)$

**Komponen Penilaian**

1. ${U}_{\text{deadline}}$ **(45%) — Urgensi Tenggat Waktu** Menggunakan fungsi peluruhan eksponensial agar nilainya halus tanpa lonjakan ekstrem:  
   ${U}_{\text{deadline}}={e}^{-\text{sisaHari}/5}$  
   * *Contoh nilai:*  
     * 0 hari \= 1.00  
     * 1 hari $\approx$ 0.82  
     * 2 hari $\approx$ 0.67  
     * 7 hari $\approx$ 0.25

2. ${D}_{\text{ml}}$ **(25%) — Estimasi Durasi (Machine Learning)**  
   ${D}_{\text{ml}}=\min\limits_{}\left({1,\frac{\text{estimated\_duration\_hours}}{10}}\right)$  
   * *Catatan:* Jika prediksi ML masih null (misalnya saat layanan ML sedang gagal atau *timeout*), sistem akan menggunakan durasi *fallback* ringan per kategori type untuk perhitungan skor sementara. Namun, teks *reason* tetap ditulis secara jujur dengan keterangan *"estimasi belum tersedia"*.

3. ${W}_{\text{task}}$ **(20%) — Bobot Tugas (Type & Size)**  
   ${W}_{\text{task}}=0.6\cdot \text{bobotTipe}+0.4\cdot \min\limits_{}\left({1,\frac{\text{size}}{\text{batasReferensiTipe}}}\right)$  
   * Dengan pembagian batas Referensi Tipe berikut, angka size menjadi sebanding antara kategori dan *outlier* besar otomatis dibatasi (*cap*) pada nilai 1.0:

| Type | batasReferensiTipe | bobotTipe | durasi fallback  |
| :---- | :---- | :---- | :---- |
| laporan | 10 | 1 | 2.5 |
| coding | 5 | 0.9 | 3 |
| presentasi | 10 | 0.8 | 2 |
| soal\_latihan | 10 | 0.65 | 1.5 |
| belajar | 30 | 0.5 | 1.5 |

4. ${M}_{\text{mastery}}$ **(10%) — Tingkat Penguasaan Materi**  
   ${M}_{\text{mastery}}=\frac{5-\text{clamp}(\text{confidence\_level},1,5)}{4}$  
   * mastery 1 bernilai 1.00 (butuh perhatian ekstra)  
   * mastery 5 bernilai 0.00

## **2\. Rentang Overdue (Melewati Deadline)** 

**Rentang Skor:** 91.00 – 100.00

$\text{Score}=\min\limits_{}\left({100,91+6\cdot \min\limits_{}\left({1,\frac{\text{jamTerlambat}}{168}}\right)+3\cdot \left({0.5\cdot {D}_{\text{ml}}+0.3\cdot {W}_{\text{task}}+0.2\cdot {M}_{\text{mastery}}}\right)}\right)$

**Mekanisme Prioritas**  
Batas bawah **91.00** menjamin setiap tugas yang *overdue* (bahkan yang baru terlambat beberapa menit dan berbobot ringan) akan selalu memiliki skor lebih tinggi daripada tugas non-overdue maksimal (90.00). Di antara sesama tugas *overdue*, tugas yang lebih lama terlambat dan lebih berat otomatis akan menempati urutan yang lebih atas.

**Aturan *Tie-Breaker* (jika `priority_score` sama):**
1. `deadline` paling awal
2. `estimated_duration_hours` terbesar (`null` dihitung `0`)
3. Judul tugas berurutan alfabetis A–Z (`localeCompare('id')`)

