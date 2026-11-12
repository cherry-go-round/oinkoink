import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Button } from '@/components/Button';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';

interface DetailBottomBarProps {
  /** 기기 아래 안전 영역 높이 */
  bottomInset: number;
  /** 공고문 파일도 기관 게시글 주소도 없으면 「공고 원문 보기」를 누를 수 없다 */
  isNoticeOpenDisabled: boolean;
  /** 기관 신청 주소가 없으면 「신청하러 가기」를 누를 수 없다 */
  isApplyDisabled: boolean;
  onNoticeOpenPress: () => void;
  onApplyPress: () => void;
  /** 토스트를 이 바 위에 띄우려고 높이를 잰다 */
  onLayout: (event: LayoutChangeEvent) => void;
}

/** 공고 상세 아래 버튼 바: 공고 원문 보기와 신청하러 가기. */
export function DetailBottomBar({
  bottomInset,
  isNoticeOpenDisabled,
  isApplyDisabled,
  onNoticeOpenPress,
  onApplyPress,
  onLayout,
}: DetailBottomBarProps) {
  return (
    <View
      style={[styles.bottomBar, { paddingBottom: bottomInset + spacing[12] }]}
      onLayout={onLayout}
    >
      <View style={styles.secondaryAction}>
        <Button
          label="공고 원문 보기"
          variant="light"
          isDisabled={isNoticeOpenDisabled}
          onPress={onNoticeOpenPress}
        />
      </View>
      <View style={styles.primaryAction}>
        {/* 기관의 공식 신청 페이지를 외부 브라우저로 연다. 주소가 없으면 누를 수 없다. */}
        <Button label="신청하러 가기" isDisabled={isApplyDisabled} onPress={onApplyPress} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bottomBar: {
    flexDirection: 'row',
    gap: spacing[8],
    paddingTop: spacing[12],
    paddingHorizontal: spacing[20],
    borderTopWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  secondaryAction: {
    flex: 2,
  },
  primaryAction: {
    flex: 3,
  },
});
