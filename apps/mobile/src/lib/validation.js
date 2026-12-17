// Client-side checks for the Masuk/Daftar forms. Each validator returns an
// error message, or null when the value is fine. The server (NestJS) still
// validates everything; these just give faster, clearer feedback.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(email) {
  return EMAIL_PATTERN.test(email.trim());
}

export function validateName(name) {
  const value = name.trim();
  if (!value) return 'Nama panggilan wajib diisi.';
  if (value.length > 50) return 'Nama panggilan maksimal 50 karakter.';
  return null;
}

export function validateEmail(email) {
  const value = email.trim();
  if (!value) return 'Email wajib diisi.';
  if (value.length > 254 || !EMAIL_PATTERN.test(value)) {
    return 'Format email tidak valid, contoh: nama@email.com';
  }
  return null;
}

// Rules for a new password (Daftar). The design hint is
// "Gunakan kombinasi huruf & angka"; 72 is bcrypt's input limit.
export function validateNewPassword(password) {
  if (!password) return 'Kata sandi wajib diisi.';
  if (password.length < 8) return 'Kata sandi minimal 8 karakter.';
  if (password.length > 72) return 'Kata sandi maksimal 72 karakter.';
  if (/\s/.test(password)) return 'Kata sandi tidak boleh mengandung spasi.';
  if (!/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
    return 'Kata sandi harus berisi kombinasi huruf & angka.';
  }
  return null;
}

export function validatePasswordConfirmation(password, confirmation) {
  if (!confirmation) return 'Konfirmasi kata sandi wajib diisi.';
  if (confirmation !== password) return 'Konfirmasi kata sandi tidak sama.';
  return null;
}

// Masuk only checks that something was typed; the server decides if it's right.
export function validateLoginPassword(password) {
  return password ? null : 'Kata sandi wajib diisi.';
}
