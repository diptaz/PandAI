// Design tokens from the PandAI Figma file (Mobile App Design).
export const colors = {
  brandPrimary: '#2f6b4f',
  brandPrimarySoft: '#e5f0ea',
  brandOnPrimary: '#ffffff',
  surfaceCanvas: '#faf8f4',
  surfaceCard: '#ffffff',
  borderHairline: '#e7e3da',
  inkPrimary: '#202a25',
  inkSecondary: '#55635c',
  inkPlaceholder: '#76837c',
  splashWordmark: '#faf8f4',
  splashTagline: '#cfe3d8',
  // Course / card palettes
  courseSageBg: '#e6f1eb',
  courseSageText: '#1e4d36',
  courseApricotBg: '#fbece2',
  courseApricotText: '#7c3f1d',
  courseSlateBg: '#e7f0f7',
  courseSlateText: '#1f4b6e',
  courseHoneyBg: '#fbf2dc',
  courseHoneyText: '#734f12',
  courseHoneyAccent: '#d49b2a',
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
  xl: 28,
  pill: 999,
};

// Keys match the names registered with useFonts in src/app/_layout.js.
export const fonts = {
  fredokaMedium: 'Fredoka_500Medium',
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
  headingH2: {
    fontFamily: fonts.fredokaMedium,
    fontSize: 18,
    lineHeight: 24,
    color: colors.inkPrimary,
  },
  titleCard: {
    fontFamily: fonts.jakartaBold,
    fontSize: 15,
    lineHeight: 21,
    color: colors.inkPrimary,
  },
  titleSection: {
    fontFamily: fonts.jakartaBold,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.13,
    color: colors.inkSecondary,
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
