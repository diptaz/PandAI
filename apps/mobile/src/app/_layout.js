import { Fredoka_500Medium, Fredoka_600SemiBold, Fredoka_700Bold } from '@expo-google-fonts/fredoka';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';

import AnimatedSplash from '../components/splash/AnimatedSplash';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { colors } from '../theme/tokens';

// Keep the native splash (brand green) up until fonts are ready; the animated
// splash in src/app/index.js takes over from there.
SplashScreen.preventAutoHideAsync();

function RootStack() {
  const { status } = useAuth();
  const signedIn = status === 'signedIn';
  const [splashDone, setSplashDone] = useState(false);

  // Animated splash on every cold start, whatever the URL (web reloads keep
  // the current path). The screens mount only after it has played and the
  // saved session has been checked, so their own animations start fresh.
  if (!splashDone || status === 'loading') {
    return <AnimatedSplash onFinish={() => setSplashDone(true)} />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.surfaceCanvas },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="index" options={{ animation: 'none' }} />
      <Stack.Screen name="selamat-datang" options={{ animation: 'fade' }} />
      <Stack.Screen name="masuk" />
      <Stack.Screen name="daftar" />

      {/* Only reachable with a valid session. */}
      <Stack.Protected guard={signedIn} redirectTo="/masuk">
        <Stack.Screen name="atur-waktu-aktif" options={{ animation: 'fade' }} />
        <Stack.Screen name="hari-ini" options={{ animation: 'fade' }} />
        <Stack.Screen name="jadwal" options={{ animation: 'fade' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Fredoka_500Medium,
    Fredoka_600SemiBold,
    Fredoka_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <AuthProvider>
      <RootStack />
    </AuthProvider>
  );
}
