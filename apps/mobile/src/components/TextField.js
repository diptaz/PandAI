import { Image } from 'expo-image';
import { forwardRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors, fonts, radius, spacing } from '../theme/tokens';

// Figma: "Form Field" (732:1439). Label above a white rounded input.
// Pass `secure` for a password field with the eye toggle.
const TextField = forwardRef(function TextField(
  { label, error, secure = false, style, ...inputProps },
  ref,
) {
  const [hidden, setHidden] = useState(true);

  return (
    <View style={[styles.field, style]}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.box, error && styles.boxError]}>
        <TextInput
          ref={ref}
          style={styles.input}
          placeholderTextColor={colors.inkPlaceholder}
          secureTextEntry={secure && hidden}
          autoCorrect={false}
          {...inputProps}
        />
        {secure && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Tampilkan kata sandi' : 'Sembunyikan kata sandi'}
            hitSlop={12}
            onPress={() => setHidden((h) => !h)}
            style={[styles.eye, !hidden && styles.eyeActive]}
          >
            <Image source={require('../../assets/icons/eye-outline.svg')} style={styles.eyeOutline} />
            <Image source={require('../../assets/icons/eye-pupil.svg')} style={styles.eyePupil} />
          </Pressable>
        )}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
});

export default TextField;

const styles = StyleSheet.create({
  field: { alignSelf: 'stretch', gap: 4 },
  label: {
    fontFamily: fonts.jakartaBold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.inkSecondary,
  },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderHairline,
    backgroundColor: colors.surfaceCard,
  },
  boxError: { borderColor: colors.danger },
  input: {
    flex: 1,
    padding: 0,
    minHeight: 16,
    fontFamily: fonts.jakartaSemiBold,
    fontSize: 12,
    lineHeight: 16,
    color: colors.inkPrimary,
  },
  eye: { width: 16, height: 16, alignItems: 'center', justifyContent: 'center', opacity: 0.55 },
  eyeActive: { opacity: 1 },
  eyeOutline: { position: 'absolute', width: 16, height: 11.077 },
  eyePupil: { position: 'absolute', width: 6.154, height: 6.154 },
  error: {
    fontFamily: fonts.jakartaSemiBold,
    fontSize: 12,
    lineHeight: 16,
    color: colors.danger,
  },
});
