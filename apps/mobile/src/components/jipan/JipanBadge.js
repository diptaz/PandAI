import { StyleSheet, View } from 'react-native';

import { colors } from '../../theme/tokens';
import Part from './Part';

const a = {
  telinga: require('../../../assets/images/jipan-badge/telinga.svg'),
  tangan: require('../../../assets/images/jipan-badge/tangan.svg'),
  kaki: require('../../../assets/images/jipan-badge/kaki.svg'),
  badanKepala: require('../../../assets/images/jipan-badge/badan-kepala.svg'),
  garisHitamBadan: require('../../../assets/images/jipan-badge/garis-hitam-badan.svg'),
  syal: require('../../../assets/images/jipan-badge/syal.svg'),
  blushes: require('../../../assets/images/jipan-badge/blushes.svg'),
  mata: require('../../../assets/images/jipan-badge/mata.svg'),
  mata1: require('../../../assets/images/jipan-badge/mata-1.svg'),
  mata2: require('../../../assets/images/jipan-badge/mata-2.svg'),
  hidungMulut: require('../../../assets/images/jipan-badge/hidung-mulut.svg'),
};

// Figma: "JIPAN sage badge" (777:8567) — 48px sage circle with the small
// "JIPAN · yellow bandana" (35.9×42) inside.
export default function JipanBadge() {
  return (
    <View style={styles.badge}>
      <View style={styles.jipan}>
        <Part source={a.telinga} w={25.518} h={8.221} x={4.967} y={0} />
        <Part source={a.tangan} w={41.738} h={14.283} x={-2.917} y={15.88} />
        <Part source={a.kaki} w={22.836} h={13.016} x={6.307} y={28.984} />
        <Part source={a.badanKepala} w={25.69} h={35.623} x={4.881} y={1.478} />
        {/* Overlap 0.25px past the body edges to hide the anti-aliasing seam. */}
        <Part source={a.garisHitamBadan} w={25.69 + 0.5} h={6.98} x={4.881 - 0.25} y={18.614} />
        <Part source={a.syal} w={26.331} h={10.251} x={4.561} y={17.262} />
        <View style={styles.face}>
          <Part source={a.blushes} w={20.943} h={3.197} x={0} y={6.37} />
          <Part source={a.mata} w={7.82} h={7.82} x={1.17} y={0} />
          <Part source={a.mata1} w={7.82} h={7.82} x={11.96} y={0} transform={[{ scaleX: -1 }]} />
          <Part
            source={a.mata2}
            w={7.82}
            h={7.82}
            x={11.96}
            y={0}
            transform={[{ rotate: '180deg' }, { scaleY: -1 }]}
          />
          <Part source={a.hidungMulut} w={11.875} h={8.931} x={4.53} y={4.42} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    width: 48,
    height: 48,
    borderRadius: 999,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.courseSageBg,
  },
  jipan: { width: 35.918, height: 42 },
  face: { position: 'absolute', left: 7.255, top: 4.885, width: 20.943, height: 13.35 },
});
