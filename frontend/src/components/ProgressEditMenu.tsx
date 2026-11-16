import { useState } from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ChoiceRow } from '@/components/ChoiceRow';
import { usePopoverMotion } from '@/hooks/usePopoverMotion';
import { colors, popoverShadow } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  TERMINATION_OPTIONS,
  type HousingApplicationStatus,
  type ProgressOption,
  type TerminationReason,
} from '@/utils/statusFlow';

/** 진행 단계 수정 버튼의 화면 위치. measureInWindow 결과. */
export interface MenuAnchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Android에서는 measureInWindow가 상태 표시줄 아래를 0으로 재고, statusBarTranslucent Modal은
// 화면 맨 위를 0으로 그린다. 그 차이(에뮬레이터 Pixel 8 기준 약 50dp)만큼 내려 준다.
const ANDROID_WINDOW_OFFSET = Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0;

interface ProgressEditMenuProps {
  anchor: MenuAnchor;
  options: ProgressOption[];
  /** 골라 둔 진행 상태. 종료 기록이면 null(계약 완료로 종료했으면 CONTRACTED) */
  selectedStatus: HousingApplicationStatus | null;
  /** 골라 둔 종료 사유. 종료 기록만 */
  selectedReason?: TerminationReason | 'OTHER' | null;
  onStatusSelect: (status: HousingApplicationStatus) => void;
  /** 미선정·취소·포기 */
  onTerminate: (reason: TerminationReason) => void;
  onClose: () => void;
  /** 선택지 아래 한 줄 안내. 신청 상세는 「잘못 고른 상태는 그냥 바꾸면 돼요」를 둔다 */
  footnote?: string;
  /**
   * 종료 기록용 선택지(Figma `1060:3238`). 넘기면 「그 외 종료」 줄을 더한다.
   * 「현재 상태 모름」은 두지 않는다(11/16 결정, -840). 홈·진행 중 상세는 넘기지 않는다.
   */
  onOtherClose?: () => void;
}

/** 안내 한 줄의 높이(위 여백 + 두 줄). 팝오버를 위로 띄울지 정할 때 쓴다. */
const FOOTNOTE_HEIGHT = spacing[8] + (textStyles.caption12Regular.lineHeight ?? 0) * 2;

/**
 * 진행 단계 수정 팝오버(Figma `325:92` 등). 버튼 아래 오른쪽 끝에 맞춰 뜨고,
 * 아래 공간이 모자라면 버튼 위로 뜬다. 바깥을 누르면 닫힌다.
 */
export function ProgressEditMenu({
  anchor,
  options,
  selectedStatus,
  onStatusSelect,
  onTerminate,
  onClose,
  footnote,
  selectedReason = null,
  onOtherClose,
}: ProgressEditMenuProps) {
  const [screenHeight, setScreenHeight] = useState<number | null>(null);
  const motion = usePopoverMotion();

  const hasClosedOptions = onOtherClose !== undefined;
  // 종료 기록이면 「그 외 종료」 한 줄이 더 있다.
  const rowCount = options.length + TERMINATION_OPTIONS.length + (hasClosedOptions ? 1 : 0);
  const dividerCount = 1; // 구분선 1 + 위아래 여백 4씩
  const menuHeight =
    fineSpacing[6] * 2 +
    rowCount * sizes.choiceRowHeight +
    dividerCount * (1 + spacing[4] * 2) +
    (footnote ? FOOTNOTE_HEIGHT : 0);
  const anchorTop = anchor.y + ANDROID_WINDOW_OFFSET;
  const belowTop = anchorTop + anchor.height + spacing[4];
  const isBelow = screenHeight === null || belowTop + menuHeight <= screenHeight;
  const top = isBelow ? belowTop : anchorTop - menuHeight - spacing[4];
  const left = Math.max(spacing[8], anchor.x + anchor.width - sizes.popoverWidth);
  // 닫기·고르기는 120ms 페이드 아웃 뒤에 한다(Figma 08 세 탭 확정 주석 ②).
  const close = () => motion.closeThen(onClose);

  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <Pressable
        accessibilityLabel="진행 단계 수정 닫기"
        style={StyleSheet.absoluteFill}
        onLayout={(event) => setScreenHeight(event.nativeEvent.layout.height)}
        onPress={close}
      />
      {screenHeight !== null && (
        // 수정 버튼에 붙은 모서리(아래로 뜨면 위 오른쪽, 위로 뜨면 아래 오른쪽)에서 커진다.
        <Animated.View
          accessibilityRole="menu"
          style={[
            styles.menu,
            { top, left, transformOrigin: isBelow ? 'top right' : 'bottom right' },
            motion.style,
          ]}
        >
          {options.map((option) => (
            <ChoiceRow
              key={option.status}
              variant="menu"
              label={option.label}
              isSelected={option.status === selectedStatus}
              onPress={() => motion.closeThen(() => onStatusSelect(option.status))}
            />
          ))}
          <View style={styles.divider} />
          {TERMINATION_OPTIONS.map((option) => (
            <ChoiceRow
              key={option.reason}
              variant="menu"
              label={option.label}
              isSelected={option.reason === selectedReason}
              onPress={() => motion.closeThen(() => onTerminate(option.reason))}
            />
          ))}
          {hasClosedOptions && (
            <ChoiceRow
              variant="menu"
              label="그 외 종료"
              isSelected={selectedReason === 'OTHER'}
              onPress={() => motion.closeThen(() => onOtherClose?.())}
            />
          )}
          {footnote && <Text style={styles.footnote}>{footnote}</Text>}
        </Animated.View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  // Figma P1: 바깥 모서리 16, 여백 6, 연한 테두리. 줄은 ChoiceRow(menu)
  menu: {
    position: 'absolute',
    width: sizes.popoverWidth,
    padding: fineSpacing[6],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
    boxShadow: popoverShadow,
  },
  divider: {
    height: 1,
    marginVertical: spacing[4],
    marginHorizontal: fineSpacing[6],
    backgroundColor: colors.divider,
  },
  footnote: {
    ...textStyles.caption12Regular,
    paddingTop: spacing[8],
    paddingHorizontal: fineSpacing[6],
    color: colors.textSecondary,
  },
});
