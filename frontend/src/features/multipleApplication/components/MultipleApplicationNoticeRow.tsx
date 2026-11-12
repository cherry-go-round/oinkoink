import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { InfoBox } from '@/components/InfoBox';
import { LinkLabel } from '@/components/LinkLabel';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { MultipleApplicationLabel, MultipleApplicationNoticeLine } from '../types';

interface MultipleApplicationNoticeRowProps {
  line: MultipleApplicationNoticeLine;
  /** 「공고문 안내 보기 ›」. 근거 시트(A8 DUPLICATE_RESTRICTION)를 연다 */
  onEvidencePress: (line: MultipleApplicationNoticeLine) => void;
  /** 상태 등록·결과 등록·상태 확인. 없으면 버튼을 숨긴다(07-6은 상태 수정 카드가 따로 있다) */
  onActionPress?: (line: MultipleApplicationNoticeLine) => void;
}

const ACTION_TEXTS = {
  STATUS: '상태 등록하기',
  RESULT: '결과 등록',
  CHECK: '상태 확인하기',
} as const;

/** 꼬리표 색. 색만으로 구분하지 않도록 꼬리표 글자를 늘 함께 쓴다(DUP 공통). */
const LABEL_STYLES: Record<MultipleApplicationLabel, { color: string; backgroundColor: string }> = {
  CURRENT_RESTRICTION: { color: colors.statusError, backgroundColor: colors.statusErrorBg },
  FUTURE_IMPACT: { color: colors.textAccent, backgroundColor: colors.stepNeed },
  STATUS_CHECK: { color: colors.textSecondary, backgroundColor: colors.surface },
};

/**
 * 중복신청 안내 한 줄. 꼬리표 + 문장 + (카드) 범위 줄 + 근거·상태 버튼. 카드와 02가 같이 쓴다.
 * 신청 버튼·판정 결과는 바꾸지 않는 알림이다.
 */
export function MultipleApplicationNoticeRow({
  line,
  onEvidencePress,
  onActionPress,
}: MultipleApplicationNoticeRowProps) {
  const labelStyle = LABEL_STYLES[line.label];
  const actionText = line.action && onActionPress ? ACTION_TEXTS[line.action] : null;

  return (
    <InfoBox tone="info" style={styles.container}>
      <View style={[styles.label, { backgroundColor: labelStyle.backgroundColor }]}>
        <Text style={[styles.labelText, { color: labelStyle.color }]}>{line.labelText}</Text>
      </View>
      <Text style={styles.message}>{line.message}</Text>
      {line.scopeText ? <Text style={styles.scope}>{line.scopeText}</Text> : null}
      <View style={styles.links}>
        {actionText ? (
          <Pressable accessibilityRole="button" onPress={() => onActionPress?.(line)} hitSlop={8}>
            <LinkLabel label={actionText} style={styles.action} />
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="link" onPress={() => onEvidencePress(line)} hitSlop={8}>
          <LinkLabel label="공고문 안내 보기" style={styles.link} />
        </Pressable>
      </View>
    </InfoBox>
  );
}

const styles = StyleSheet.create({
  // 하늘색(color/bg/info): 사용자가 확인할 일이 있는 안내. 상자 모양은 InfoBox
  container: {
    gap: fineSpacing[6],
  },
  label: {
    alignSelf: 'flex-start',
    paddingHorizontal: fineSpacing[6],
    paddingVertical: fineSpacing[2],
    borderRadius: radius[4],
  },
  labelText: {
    ...textStyles.caption11Bold,
  },
  message: {
    ...textStyles.caption12Regular,
    color: colors.textPrimary,
  },
  scope: {
    ...textStyles.caption11Medium,
    color: colors.textSecondary,
  },
  links: {
    flexDirection: 'row',
    gap: spacing[12],
    paddingTop: spacing[4],
  },
  action: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  link: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});
