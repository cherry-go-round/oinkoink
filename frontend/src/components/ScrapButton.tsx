import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { Icon } from '@/components/Icon';
import { colors } from '@/theme/colors';
import { sizes } from '@/theme/spacing';

/** card: 공고 카드 오른쪽 아래, topBar: 공고 상세 상단 바 공유 옆 */
type ScrapButtonSize = 'card' | 'topBar';

interface ScrapButtonProps {
  isScrapped: boolean;
  onPress: () => void;
  size?: ScrapButtonSize;
  /** 요청 중이면 다시 누를 수 없다 */
  isDisabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * 공고 스크랩 버튼(Figma `Scrap Button` `359:121`, -778). 저장함은 둘 다 남색 채움.
 * - card: 누르는 영역 40, 북마크 24, 저장 안 함 연회색. 카드 안의 보조 동작이라 제목보다 흐리게 둔다.
 * - topBar: 누르는 영역 36, 북마크 22, 저장 안 함 기본 글자색. 옆 공유 버튼과 같은 크기·색이다.
 */
export function ScrapButton({
  isScrapped,
  onPress,
  size = 'card',
  isDisabled = false,
  style,
}: ScrapButtonProps) {
  const isTopBar = size === 'topBar';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="스크랩"
      accessibilityState={{ selected: isScrapped, disabled: isDisabled }}
      disabled={isDisabled}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        isTopBar && styles.topBarButton,
        pressed && styles.pressed,
        style,
      ]}
    >
      <Icon
        name={isScrapped ? 'bookmark-filled' : 'bookmark'}
        size={isTopBar ? 22 : 24}
        color={isScrapped ? colors.textAccent : isTopBar ? colors.textPrimary : colors.textMuted}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.scrapButton,
    height: sizes.scrapButton,
  },
  topBarButton: {
    width: sizes.iconButton,
    height: sizes.iconButton,
  },
  pressed: {
    opacity: 0.6,
  },
});
