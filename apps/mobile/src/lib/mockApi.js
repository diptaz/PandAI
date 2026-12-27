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

function makeLocalIso(yyyyMmDd, hour, minute = 0) {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute, 0).toISOString();
}

function buildMockDaySchedules(dateStr) {
  return [
    {
      schedule_id: `mock-class-1-${dateStr}`,
      task_id: null,
      title: 'Software Engineering',
      type: 'class',
      start_time: makeLocalIso(dateStr, 8, 0),
      end_time: makeLocalIso(dateStr, 9, 30),
      completion_status: null,
    },
    {
      schedule_id: `mock-class-2-${dateStr}`,
      task_id: null,
      title: 'Software Engineering',
      type: 'class',
      start_time: makeLocalIso(dateStr, 10, 0),
      end_time: makeLocalIso(dateStr, 11, 30),
      completion_status: null,
    },
    {
      schedule_id: `mock-class-3-${dateStr}`,
      task_id: null,
      title: 'Basis Data Lanjut',
      type: 'class',
      start_time: makeLocalIso(dateStr, 13, 0),
      end_time: makeLocalIso(dateStr, 14, 30),
      completion_status: null,
    },
    {
      schedule_id: `mock-study-1-${dateStr}`,
      task_id: 'mock-task-1',
      title: 'Laporan Normalisasi Database',
      type: 'self-study',
      start_time: makeLocalIso(dateStr, 15, 0),
      end_time: makeLocalIso(dateStr, 17, 0),
      completion_status: 'Belum',
      recommended: true,
    },
    {
      schedule_id: `mock-study-2-${dateStr}`,
      task_id: 'mock-task-2',
      title: 'EDA Dataset OULAD',
      type: 'self-study',
      start_time: makeLocalIso(dateStr, 19, 0),
      end_time: makeLocalIso(dateStr, 21, 0),
      completion_status: 'Belum',
    },
  ];
}

export const mockScheduleApi = {
  async list(accessToken, { startDate, endDate }) {
    await wait(300);
    const user = [...users.values()].find((u) => tokenFor(u) === accessToken);
    if (!user) throw mockError(401, 'Sesi telah berakhir, silakan login kembali');
    return {
      statusCode: 200,
      message: 'Jadwal berhasil diambil',
      date_range: { start: startDate, end: endDate },
      schedules: buildMockDaySchedules(startDate),
    };
  },

  async generate(accessToken, { targetDate }) {
    await wait(450);
    const user = [...users.values()].find((u) => tokenFor(u) === accessToken);
    if (!user) throw mockError(401, 'Sesi telah berakhir, silakan login kembali');
    return {
      statusCode: 200,
      status: 'success',
      warnings: [
        'Tugas "Laporan Normalisasi Database" tidak muat sepenuhnya di slot produktif hari ini (sisa 1.5 jam perlu dipindahkan ke hari berikutnya).',
      ],
      schedule: buildMockDaySchedules(targetDate),
    };
  },
};
