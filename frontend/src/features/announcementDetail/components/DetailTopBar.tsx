import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { radius, sizes, fineSpacing, spacing } from '@/theme/spacing';

interface DetailTopBarProps {
  onBackPress: () => void;
  /** 카카오톡 공유. 공고 요약이 없으면 undefined이고 버튼을 그리지 않는다 */
  onSharePress?: () => void;
}

/** 공고 상세 위 앱 바: 뒤로 가기와 카카오톡 공유 버튼. */
export function DetailTopBar({ onBackPress, onSharePress }: DetailTopBarProps) {
  return (
    <View style={styles.topBar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="뒤로 가기"
        onPress={onBackPress}
        style={styles.iconButton}
      >
        <Image source={require('@/assets/icons/back.svg')} style={styles.topBarIcon} />
      </Pressable>
      {onSharePress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="카카오톡으로 공유"
          onPress={onSharePress}
          style={styles.iconButton}
        >
          <Image source={require('@/assets/icons/share.svg')} style={styles.topBarIcon} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: sizes.topAppBarHeight,
    // 오른쪽 공유 버튼은 공고 탭의 검색 버튼과 같은 위치에 둔다.
    paddingLeft: spacing[12],
    paddingRight: spacing[20],
  },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
    padding: fineSpacing[6],
  },
  topBarIcon: {
    width: sizes.iconLarge,
    height: sizes.iconLarge,
  },
});
