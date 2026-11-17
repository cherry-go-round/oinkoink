import type { Ref } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { BADGE_TONE_COLORS, type BadgeTone } from '@/components/Badge';
import { Icon } from '@/components/Icon';
import { useCrossfadeText } from '@/hooks/useCrossfadeText';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { RecordChipLook } from '../recordChip';

interface RecordChipButtonProps {
  ref?: Ref<View>;
  look: RecordChipLook;
  /** 화면 낭독기가 읽을 이름. 누르면 무엇을 하는지까지 쓴다(예: 「신청 기록 2건, 기록 목록 보기」) */
  accessibilityLabel: string;
  /** 팝오버·시트가 열려 있는지(화면 낭독기) */
  isExpanded?: boolean;
  isDisabled?: boolean;
  onPress: () => void;
}

/** 칩 모양 한 벌을 글자 하나로 묶는다. 바탕·글자·아이콘이 함께 크로스페이드되게 useCrossfadeText에 넘긴다. */
function getLookKey(look: RecordChipLook): string {
  return [look.tone, look.icon, look.label].join('|');
}

/** getLookKey를 되돌린다. 단계 이름에는 `|`가 없지만, 혹시 있어도 글자 쪽에 모은다. */
function parseLookKey(key: string): RecordChipLook {
  const [tone, icon, ...labelParts] = key.split('|');
  return {
    tone: tone as BadgeTone,
    icon: icon === 'plus' ? 'plus' : 'chevron-down',
    label: labelParts.join('|'),
  };
}

/**
 * 공고 상세 신청 기록 칩 하나(Figma 05 확정 `2876:2084`). 높이 32, 글자 Caption/12 Bold, 아이콘 14.
 * 기록이 없으면 앞에 +, 있으면 뒤에 ⌄. 모양이 바뀌면 칩 전체가 크로스페이드된다(150ms, 「동작 줄이기」면 바로).
 */
export function RecordChipButton({
  ref,
  look,
  accessibilityLabel,
  isExpanded = false,
  isDisabled = false,
  onPress,
}: RecordChipButtonProps) {
  const isReduceMotion = useReduceMotion();
  const { text: shownKey, opacity } = useCrossfadeText(getLookKey(look), isReduceMotion);
  const shown = parseLookKey(shownKey);
  const toneColors = BADGE_TONE_COLORS[shown.tone];
  const isAdd = shown.icon === 'plus';
  const icon = <Icon name={shown.icon} size={sizes.iconSmall} color={toneColors.text} />;

  return (
    <Animated.View style={{ opacity }}>
      <Pressable
        ref={ref}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ expanded: isExpanded, disabled: isDisabled }}
        disabled={isDisabled}
        hitSlop={fineSpacing[6]}
        onPress={onPress}
        style={[
          styles.container,
          isAdd ? styles.addPadding : styles.recordedPadding,
          { backgroundColor: toneColors.background },
        ]}
      >
        {isAdd && icon}
        <Text style={[styles.label, { color: toneColors.text }]} numberOfLines={1}>
          {shown.label}
        </Text>
        {!isAdd && icon}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    height: sizes.recordChipHeight,
    borderRadius: radius.full,
  },
  // + 신청 기록: 왼쪽 아이콘 10, 오른쪽 글자 12
  addPadding: {
    paddingLeft: fineSpacing[10],
    paddingRight: spacing[12],
  },
  // 기록됨: 왼쪽 글자 12, 오른쪽 ⌄ 8
  recordedPadding: {
    paddingLeft: spacing[12],
    paddingRight: spacing[8],
  },
  label: {
    ...textStyles.caption12Bold,
  },
});
