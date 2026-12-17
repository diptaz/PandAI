import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import AuthScreenLayout from '../components/AuthScreenLayout';
import InlineLinkPrompt from '../components/InlineLinkPrompt';
import PasswordStrength from '../components/PasswordStrength';
import PrimaryButton from '../components/PrimaryButton';
import TextField from '../components/TextField';
import { useAuth, useLeaveWhenSignedIn } from '../context/AuthContext';
import { useFormValidation } from '../lib/useFormValidation';
import {
  validateEmail,
  validateName,
  validateNewPassword,
  validatePasswordConfirmation,
} from '../lib/validation';
import { colors, spacing, typography } from '../theme/tokens';

const validators = {
  name: (v) => validateName(v.name),
  email: (v) => validateEmail(v.email),
  password: (v) => validateNewPassword(v.password),
  confirmPassword: (v) => validatePasswordConfirmation(v.password, v.confirmPassword),
};

// Figma: "Daftar" (777:7898) — US-1 / KAN-37.
// "Konfirmasi Kata Sandi" is not in the Figma frame yet; it reuses Form Field.
export default function Daftar() {
  const { signUp } = useAuth();
  // New accounts land on "atur waktu aktif" (US-4) via onboarding_status.
  useLeaveWhenSignedIn();
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const confirmRef = useRef(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);

  const values = useMemo(
    () => ({ name, email, password, confirmPassword }),
    [name, email, password, confirmPassword],
  );
  const { errorFor, touch, validateAll, setServerErrors, clearServerError } =
    useFormValidation(values, validators);

  const submit = async () => {
    setFormError('');
    if (!validateAll()) return;

    setLoading(true);
    try {
      await signUp({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
    } catch (err) {
      // Contract: 409 "Email sudah terdaftar"; 400 validation; 429 rate limit.
      if (err.status === 409) setServerErrors({ email: `${err.message}. Silakan masuk.` });
      else setFormError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreenLayout
      title="Buat Akun"
      subtitle="Satu langkah cepat sebelum atur jadwalmu."
      footer={
        <InlineLinkPrompt
          prompt="Sudah punya akun?"
          linkLabel="Masuk"
          onPress={() => router.replace('/masuk')}
        />
      }
    >
      <View style={styles.formArea}>
        <View style={styles.fields}>
          <TextField
            label="Nama Panggilan"
            placeholder="John"
            value={name}
            onChangeText={setName}
            onBlur={() => touch('name')}
            error={errorFor('name')}
            maxLength={50}
            autoCapitalize="words"
            autoComplete="name-given"
            textContentType="nickname"
            returnKeyType="next"
            onSubmitEditing={() => emailRef.current?.focus()}
          />
          <TextField
            ref={emailRef}
            label="Email"
            placeholder="nama@email.com"
            value={email}
            onChangeText={(t) => {
              setEmail(t);
              clearServerError('email');
            }}
            onBlur={() => touch('email')}
            error={errorFor('email')}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <View style={styles.passwordGroup}>
            <TextField
              ref={passwordRef}
              label="Kata Sandi"
              placeholder="Minimal 8 karakter"
              value={password}
              onChangeText={setPassword}
              onBlur={() => touch('password')}
              error={errorFor('password')}
              secure
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="next"
              onSubmitEditing={() => confirmRef.current?.focus()}
            />
            <View style={styles.strength}>
              <PasswordStrength password={password} />
              <Text style={typography.captionMeta}>Gunakan kombinasi huruf & angka</Text>
            </View>
          </View>
          <TextField
            ref={confirmRef}
            label="Konfirmasi Kata Sandi"
            placeholder="Ulangi kata sandi"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            onBlur={() => touch('confirmPassword')}
            error={errorFor('confirmPassword')}
            secure
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={submit}
          />
        </View>

        {formError ? (
          <Text accessibilityRole="alert" style={styles.formError}>
            {formError}
          </Text>
        ) : null}
      </View>

      <PrimaryButton label="Daftar" onPress={submit} loading={loading} />
    </AuthScreenLayout>
  );
}

const styles = StyleSheet.create({
  formArea: { gap: spacing.sm, paddingTop: spacing.xs },
  fields: { gap: spacing.md },
  passwordGroup: { gap: spacing.md },
  strength: { gap: spacing.sm },
  formError: { ...typography.captionMeta, color: colors.danger },
});
