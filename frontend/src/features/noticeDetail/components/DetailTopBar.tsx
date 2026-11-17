import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { ScrapButton } from '@/components/ScrapButton';
import { colors } from '@/theme/colors';
import { radius, sizes, fineSpacing, spacing } from '@/theme/spacing';

interface DetailTopBarProps {
  onBackPress: () => void;
  /** 카카오톡 공유. 공고 요약이 없으면 undefined이고 버튼을 그리지 않는다 */
  onSharePress?: () => void;
  /** 스크랩 버튼을 누름(-778). 공고 요약이 없으면 undefined이고 버튼을 그리지 않는다 */
  onScrapPress?: () => void;
  isScrapped?: boolean;
  /** 스크랩 저장·해제 요청 중이면 버튼을 잠근다 */
  isScrapPending?: boolean;
}

/**
 * 공고 상세 위 앱 바: 뒤로 가기, 오른쪽에 카카오톡 공유 · 스크랩(Figma 05-1 확정 Top App Bar `760:1117`, 사이 4).
 * 공유는 Lucide `share`(11/13, 직접 그린 아이콘 대신), 스크랩은 같은 크기·색의 상단 바 모양(누르는 영역 36, 아이콘 22).
 */
export function DetailTopBar({
  onBackPress,
  onSharePress,
  onScrapPress,
  isScrapped = false,
  isScrapPending = false,
}: DetailTopBarProps) {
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
      <View style={styles.actions}>
        {onSharePress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="카카오톡으로 공유"
            onPress={onSharePress}
            style={styles.iconButton}
          >
            <Icon name="share" size={22} color={colors.textPrimary} />
          </Pressable>
        ) : null}
        {onScrapPress ? (
          <ScrapButton
            size="topBar"
            isScrapped={isScrapped}
            isDisabled={isScrapPending}
            onPress={onScrapPress}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: sizes.topAppBarHeight,
    // 오른쪽 끝(스크랩)까지 20. Figma Top App Bar 좌우 안쪽과 같다.
    paddingLeft: spacing[12],
    paddingRight: spacing[20],
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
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
