// Design tokens from the PandAI Figma file (Mobile App Design).
export const colors = {
  brandPrimary: '#2f6b4f',
  brandOnPrimary: '#ffffff',
  surfaceCanvas: '#faf8f4',
  surfaceCard: '#ffffff',
  borderHairline: '#e7e3da',
  inkPrimary: '#202a25',
  inkSecondary: '#55635c',
  inkPlaceholder: '#76837c',
  splashWordmark: '#faf8f4',
  splashTagline: '#cfe3d8',
  // Course / card palettes (Atur jam aktifmu)
  courseSageBg: '#e6f1eb',
  courseSageText: '#1e4d36',
  sleepBg: '#f2effa',
  sleepBorder: '#e2dbf5',
  sleepText: '#483475', // course-wisteria-text
  sleepBar: '#c5b6e8',
  focusBg: '#fbf4e2',
  focusBorder: '#f0e1b9',
  focusText: '#8a5a10',
  freeBar: '#efece6',
  // Not in the design yet; used for validation and server errors.
  danger: '#b3261e',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 20,
  xl: 24,
};

export const radius = {
  md: 16,
  lg: 22,
  pill: 999,
};

// Keys match the names registered with useFonts in src/app/_layout.js.
export const fonts = {
  fredokaSemiBold: 'Fredoka_600SemiBold',
  fredokaBold: 'Fredoka_700Bold',
  jakartaRegular: 'PlusJakartaSans_400Regular',
  jakartaMedium: 'PlusJakartaSans_500Medium',
  jakartaSemiBold: 'PlusJakartaSans_600SemiBold',
  jakartaBold: 'PlusJakartaSans_700Bold',
};

export const typography = {
  displayHero: {
    fontFamily: fonts.fredokaSemiBold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.28,
    color: colors.inkPrimary,
  },
  captionMeta: {
    fontFamily: fonts.jakartaSemiBold,
    fontSize: 12,
    lineHeight: 16,
    color: colors.inkSecondary,
  },
  labelButton: {
    fontFamily: fonts.jakartaBold,
    fontSize: 15,
    lineHeight: 20,
  },
  bodyDefault: {
    fontFamily: fonts.jakartaRegular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.inkSecondary,
  },
  bodyMedium: {
    fontFamily: fonts.jakartaMedium,
    fontSize: 14,
    lineHeight: 20,
  },
};
