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
  [
    'demo@pandai.app',
    {
      user_id: 'mock-demo',
      name: 'Demo',
      email: 'demo@pandai.app',
      password: 'demo1234',
      onboarded: true,
      hasRoutines: true,
      hasCourses: true,
    },
  ],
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
    user.hasRoutines = Array.isArray(body?.routine_schedules) && body.routine_schedules.length > 0;
    user.hasCourses = Array.isArray(body?.courses) && body.courses.length > 0;
    return { statusCode: 201, message: 'Preferensi berhasil disimpan', saved_courses: [] };
  },
};

const daysFromNowIso = (days) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

const MOCK_DEMO_TASKS = [
  {
    task_id: 'mock-task-1',
    title: 'Laporan Normalisasi Database',
    course_name: 'Database Systems',
    deadline: daysFromNowIso(2),
    priority_score: 84.5,
    reason: 'Deadline 2 hari, estimasi 3.5 jam, pemahaman rendah',
  },
  {
    task_id: 'mock-task-2',
    title: 'EDA Dataset OULAD',
    course_name: 'Machine Learning',
    deadline: daysFromNowIso(4),
    priority_score: 68.2,
    reason: 'Deadline 4 hari, estimasi 2 jam',
  },
  {
    task_id: 'mock-task-3',
    title: 'Latihan Soal Integral',
    course_name: 'Kalkulus',
    deadline: daysFromNowIso(7),
    priority_score: 52.1,
    reason: 'Deadline 7 hari, estimasi 1.5 jam',
  },
];

export const mockHomeApi = {
  async getProfileCompleteness(accessToken) {
    await wait(250);
    const user = [...users.values()].find((u) => tokenFor(u) === accessToken);
    if (!user) throw mockError(401, 'Sesi telah berakhir, silakan login kembali');

    const hasActiveHours = Boolean(user.onboarded);
    const hasRoutines = Boolean(user.hasRoutines);
    const hasCourses = Boolean(user.hasCourses);

    const missing_items = [];
    if (!hasActiveHours) {
      missing_items.push({
        field: 'active_hours',
        label: 'Jam aktif dan jam tidur',
        is_blocking: false,
        message: 'Lengkapi jam tidur dan jam produktif agar batas waktu penjadwalan lebih akurat.',
      });
    }
    if (!hasRoutines) {
      missing_items.push({
        field: 'routines',
        label: 'Agenda rutin mingguan',
        is_blocking: false,
        message: 'Tambahkan agenda rutin agar jadwal tetap tidak bertabrakan (opsional, tidak mengunci fitur).',
      });
    }
    if (!hasCourses) {
      missing_items.push({
        field: 'courses',
        label: 'Mata kuliah beserta tingkat pemahaman',
        is_blocking: true,
        message: 'Minimal 1 mata kuliah beserta tingkat pemahaman (1-5) wajib diisi untuk mengakses prioritas Hari Ini dan penjadwalan otomatis.',
      });
    }

    return {
      statusCode: 200,
      message: 'Status kelengkapan profil berhasil diambil',
      is_profile_complete: hasActiveHours && hasRoutines && hasCourses,
      can_access_features: hasCourses,
      components: {
        active_hours: { is_complete: hasActiveHours, is_blocking: false },
        routines: { is_complete: hasRoutines, total_routines: hasRoutines ? 3 : 0, is_blocking: false },
        courses: { is_complete: hasCourses, total_courses: hasCourses ? 3 : 0, is_blocking: true },
      },
      missing_items,
    };
  },

  async getTodayTasks(accessToken) {
    await wait(300);
    const user = [...users.values()].find((u) => tokenFor(u) === accessToken);
    if (!user) throw mockError(401, 'Sesi telah berakhir, silakan login kembali');
    if (!user.hasCourses) {
      throw mockError(
        403,
        'Lengkapi minimal 1 mata kuliah beserta tingkat pemahaman (1-5) sebelum mengakses fitur ini.',
      );
    }
    return {
      statusCode: 200,
      tasks: user.user_id === 'mock-demo' ? MOCK_DEMO_TASKS : [],
    };
  },
};
