import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Button } from '@/components/Button';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';

import { NOTICE_FILE_BUTTON_LABEL } from '../labels';

interface DetailBottomBarProps {
  /** 기기 아래 안전 영역 높이 */
  bottomInset: number;
  /** 공고문 파일도 기관 게시글 주소도 없으면 「공고문 보기」를 누를 수 없다 */
  isNoticeOpenDisabled: boolean;
  /** 오른쪽 버튼 글자. 접수 상태로 갈린다(`getNoticeApplyButtonLabel`) */
  applyLabel: string;
  /** 기관 주소가 없으면 오른쪽 버튼을 누를 수 없다 */
  isApplyDisabled: boolean;
  onNoticeOpenPress: () => void;
  onApplyPress: () => void;
  /** 토스트를 이 바 위에 띄우려고 높이를 잰다 */
  onLayout: (event: LayoutChangeEvent) => void;
}

/**
 * 공고 상세 아래 버튼 바(Figma 11/14 `2483:1962` ⑦): 왼쪽 「공고문 보기」, 오른쪽 기관 사이트.
 * 신청 관리로는 가지 않는다. 오른쪽 글자는 접수 상태로 갈리고 가는 곳은 늘 같다.
 */
export function DetailBottomBar({
  bottomInset,
  isNoticeOpenDisabled,
  applyLabel,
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
          label={NOTICE_FILE_BUTTON_LABEL}
          variant="light"
          isDisabled={isNoticeOpenDisabled}
          onPress={onNoticeOpenPress}
        />
      </View>
      <View style={styles.primaryAction}>
        {/* 기관 웹페이지·신청 페이지를 바깥 브라우저로 연다. 주소가 없으면 누를 수 없다. */}
        <Button label={applyLabel} isDisabled={isApplyDisabled} onPress={onApplyPress} />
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
