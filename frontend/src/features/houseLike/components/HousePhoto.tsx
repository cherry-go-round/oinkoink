import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes } from '@/theme/spacing';

import type { HouseLike } from '../types';

interface HousePhotoProps {
  house: HouseLike;
  style?: StyleProp<ViewStyle>;
}

/**
 * 월드컵 카드 사진 자리. F1 `complex.photo.url`이 있으면 그 사진(LH 단지 사진, 서명 주소 5분), 없으면 집 아이콘.
 * 평면도(A30)로 대신하지 않는다(-594 열린 질문 3).
 */
export function HousePhoto({ house, style }: HousePhotoProps) {
  const photoUrl = house.complex?.photo?.url ?? null;
  return (
    <View style={[styles.container, style]}>
      {photoUrl ? (
        <Image
          source={{ uri: photoUrl }}
          accessibilityLabel={house.complex?.photo?.label ?? '단지 사진'}
          contentFit="cover"
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <Image source={require('@/assets/icons/house.svg')} style={styles.icon} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: radius[12],
    backgroundColor: colors.bgInfo,
  },
  icon: {
    width: sizes.housingIcon,
    height: sizes.housingIcon,
  },
});
