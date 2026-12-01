import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import AuthScreenLayout from '../components/AuthScreenLayout';
import InlineLinkPrompt from '../components/InlineLinkPrompt';
import PrimaryButton from '../components/PrimaryButton';
import TextField from '../components/TextField';
import { useAuth, useLeaveWhenSignedIn } from '../context/AuthContext';
import { useFormValidation } from '../lib/useFormValidation';
import { validateEmail, validateLoginPassword } from '../lib/validation';
import { colors, spacing, typography } from '../theme/tokens';

const validators = {
  email: (v) => validateEmail(v.email),
  password: (v) => validateLoginPassword(v.password),
};

// Figma: "Masuk" (777:7877) — US-1 / KAN-37
export default function Masuk() {
  const { signIn } = useAuth();
  useLeaveWhenSignedIn();
  const passwordRef = useRef(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);

  const values = useMemo(() => ({ email, password }), [email, password]);
  const { errorFor, touch, validateAll } = useFormValidation(values, validators);

  const submit = async () => {
    setFormError('');
    if (!validateAll()) return;

    setLoading(true);
    try {
      await signIn({ email: email.trim().toLowerCase(), password });
    } catch (err) {
      // FR-AUT-05: the contract's 401 message is "Email atau password salah";
      // 429 = rate limit (5 failed logins per 15 minutes).
      setFormError(err.status === 401 ? err.message || 'Email atau password salah' : err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreenLayout
      title="Masuk"
      subtitle="Lanjutkan jadwal belajar dan tugasmu hari ini."
      footer={
        <InlineLinkPrompt
          prompt="Belum punya akun?"
          linkLabel="Daftar"
          onPress={() => router.replace('/daftar')}
        />
      }
    >
      <View style={styles.formArea}>
        <View style={styles.fields}>
          <TextField
            label="Email"
            placeholder="nama@email.com"
            value={email}
            onChangeText={setEmail}
            onBlur={() => touch('email')}
            error={errorFor('email')}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <TextField
            ref={passwordRef}
            label="Kata Sandi"
            placeholder="Masukkan kata sandi"
            value={password}
            onChangeText={setPassword}
            onBlur={() => touch('password')}
            error={errorFor('password')}
            secure
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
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

      <PrimaryButton label="Masuk" onPress={submit} loading={loading} />
    </AuthScreenLayout>
  );
}

const styles = StyleSheet.create({
  formArea: { gap: spacing.sm, paddingTop: spacing.xs },
  fields: { gap: spacing.md },
  formError: { ...typography.captionMeta, color: colors.danger },
});
