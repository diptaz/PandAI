// Fake auth backend for trying the UI without running apps/api.
// Enable with EXPO_PUBLIC_USE_MOCK_API=true in apps/mobile/.env.
// Responses follow the API contract shapes.
//
// Test accounts:
//   - any email registered in this session (kept in memory)
//   - demo@pandai.app / demo1234  -> already onboarded, lands on Hari Ini
// Login with password "salah123" (or any wrong password) -> 401.
const wait = (ms = 600) => new Promise((r) => setTimeout(r, ms));

const users = new Map([
  ['demo@pandai.app', { user_id: 'mock-demo', name: 'Demo', email: 'demo@pandai.app', password: 'demo1234', onboarded: true }],
]);

const tokenFor = (user) => `mock.${user.user_id}`;

export function mockError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export const mockAuthApi = {
  async register({ name, email, password }) {
    await wait();
    if (users.has(email)) throw mockError(409, 'Email sudah terdaftar');
    const user = { user_id: `mock-${Date.now()}`, name, email, password, onboarded: false };
    users.set(email, user);
    return {
      statusCode: 201,
      message: 'Akun berhasil dibuat',
      user: { user_id: user.user_id, name, email },
    };
  },

  async login({ email, password }) {
    await wait();
    const user = users.get(email);
    if (!user || user.password !== password) throw mockError(401, 'Email atau password salah');
    return {
      statusCode: 200,
      message: 'Login berhasil',
      access_token: tokenFor(user),
      refresh_token: tokenFor(user),
      user: { user_id: user.user_id, name: user.name, email: user.email },
    };
  },

  async refresh(refreshToken) {
    await wait(300);
    const user = [...users.values()].find((u) => tokenFor(u) === refreshToken);
    if (!user) {
      throw mockError(401, 'Refresh token tidak valid atau telah kedaluwarsa. Silakan login kembali.');
    }
    return {
      statusCode: 200,
      message: 'Token berhasil diperbarui',
      access_token: tokenFor(user),
      refresh_token: tokenFor(user),
    };
  },

  async profile(accessToken) {
    await wait(300);
    const user = [...users.values()].find((u) => tokenFor(u) === accessToken);
    if (!user) throw mockError(401, 'Sesi telah berakhir, silakan login kembali');
    return {
      statusCode: 200,
      user_id: user.user_id,
      name: user.name,
      email: user.email,
      onboarding_status: user.onboarded,
    };
  },
};

export const mockUsersApi = {
  // POST /users/preferences — marks the mock user as onboarded.
  async savePreferences(accessToken, body) {
    await wait();
    const user = [...users.values()].find((u) => tokenFor(u) === accessToken);
    if (!user) throw mockError(401, 'Sesi tidak valid');
    user.onboarded = true;
    user.preferences = body;
    return { statusCode: 201, message: 'Preferensi berhasil disimpan', saved_courses: [] };
  },
};

const mockCoursesStore = [
  { course_id: 'course-db', name: 'Database Systems', confidence_level: 3 },
  { course_id: 'course-ml', name: 'Machine Learning', confidence_level: 2 },
  { course_id: 'course-calc', name: 'Kalkulus', confidence_level: 4 },
];

const mockTasksStore = new Map();

function estimateMockPrediction({ type, size, confidence_level }) {
  const basePerUnit = {
    laporan: 0.32,
    coding: 0.65,
    soal_latihan: 0.16,
    presentasi: 0.22,
    belajar: 0.12,
  };
  const masteryFactor = 1 + (3 - confidence_level) * 0.15;
  const raw = Math.max(0.5, (basePerUnit[type] || 0.25) * size * masteryFactor);
  const estimated = Math.round(raw * 10) / 10;
  const min = Math.max(0.5, Math.round((estimated * 0.75) * 10) / 10);
  const max = Math.round((estimated * 1.25) * 10) / 10;

  const factors = [
    `Tipe tugas ${type.replace('_', ' ')} dengan ukuran ${size}`,
    `Tingkat pemahaman mata kuliah ${confidence_level}/5`,
  ];
  if (confidence_level <= 2) {
    factors.push('Pemahaman masih rendah sehingga perlu waktu ekstra');
  }
  return {
    estimated_duration_hours: estimated,
    duration_range_hours: { min, max },
    influencing_factors: factors,
    model_version: 'v2-mock',
    predicted_at: new Date().toISOString(),
  };
}

export const mockCoursesApi = {
  async list(accessToken) {
    await wait(200);
    const user = [...users.values()].find((u) => tokenFor(u) === accessToken);
    if (!user) throw mockError(401, 'Sesi telah berakhir, silakan login kembali');
    return { statusCode: 200, courses: [...mockCoursesStore] };
  },

  async create(accessToken, { name, confidence_level }) {
    await wait(250);
    const user = [...users.values()].find((u) => tokenFor(u) === accessToken);
    if (!user) throw mockError(401, 'Sesi telah berakhir, silakan login kembali');
    const course = {
      course_id: `course-${Date.now()}`,
      name: name.trim(),
      confidence_level,
    };
    mockCoursesStore.push(course);
    return { statusCode: 201, message: 'Mata kuliah berhasil ditambahkan', course_id: course.course_id };
  },
};

export const mockTasksApi = {
  async create(accessToken, body) {
    await wait(450);
    const user = [...users.values()].find((u) => tokenFor(u) === accessToken);
    if (!user) throw mockError(401, 'Sesi telah berakhir, silakan login kembali');
    const course = mockCoursesStore.find((c) => c.course_id === body.course_id);
    if (!course) throw mockError(404, 'Course tidak ditemukan.');
    const taskId = `task-${Date.now()}`;
    const prediction = estimateMockPrediction({
      type: body.type,
      size: body.size,
      confidence_level: course.confidence_level,
    });
    const saved = {
      task_id: taskId,
      title: body.title.trim(),
      course_id: course.course_id,
      course_name: course.name,
      type: body.type,
      size: body.size,
      deadline: body.deadline,
      ...prediction,
      completion_status: 'Belum',
    };
    mockTasksStore.set(taskId, saved);
    return { statusCode: 201, message: 'Tugas berhasil disimpan', task_id: taskId };
  },

  async list(accessToken) {
    await wait(200);
    const user = [...users.values()].find((u) => tokenFor(u) === accessToken);
    if (!user) throw mockError(401, 'Sesi telah berakhir, silakan login kembali');
    return { statusCode: 200, tasks: [...mockTasksStore.values()] };
  },

  async detail(accessToken, taskId) {
    await wait(250);
    const user = [...users.values()].find((u) => tokenFor(u) === accessToken);
    if (!user) throw mockError(401, 'Sesi telah berakhir, silakan login kembali');
    const task = mockTasksStore.get(taskId);
    if (!task) throw mockError(404, 'Tugas dengan ID tersebut tidak ditemukan.');
    return { statusCode: 200, task };
  },

  async remove(accessToken, taskId) {
    await wait(250);
    const user = [...users.values()].find((u) => tokenFor(u) === accessToken);
    if (!user) throw mockError(401, 'Sesi telah berakhir, silakan login kembali');
    mockTasksStore.delete(taskId);
    return { statusCode: 200, message: 'Tugas berhasil dihapus' };
  },
};
