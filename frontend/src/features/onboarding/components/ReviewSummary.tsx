import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { SummarySection } from '../summary';
import { InfoCard } from './InfoCard';

// Figma 확인 목록 테두리(#E5E7EB)·줄 구분선(#EEEFF1)과 '확인 전' 글자색(#B54708). 최종 확인에서만 쓴다.
const LIST_BORDER = '#E5E7EB';
const ROW_DIVIDER = '#EEEFF1';
const UNKNOWN_TEXT_COLOR = '#B54708';

interface ReviewSummaryProps {
  sections: SummarySection[];
  onEditPress: (step: number) => void;
}

/** 최종 확인 목록(Figma `ON 9` 확인 목록). 영역마다 요약과 '수정'이 있다. */
export function ReviewSummary({ sections, onEditPress }: ReviewSummaryProps) {
  const hasUnknown = sections.some((section) => section.hasUnknown);

  return (
    <>
      <View style={styles.list}>
        {sections.map((section, index) => (
          <View
            key={section.step}
            style={[styles.row, index < sections.length - 1 && styles.dividedRow]}
          >
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{section.title}</Text>
              <Text style={[styles.rowSummary, section.hasUnknown && styles.unknownSummary]}>
                {section.text}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${section.title} 수정`}
              hitSlop={spacing[8]}
              onPress={() => onEditPress(section.step)}
            >
              <Text style={styles.edit}>수정</Text>
            </Pressable>
          </View>
        ))}
      </View>
      {hasUnknown && (
        <InfoCard
          title="확인이 필요한 정보가 있어요"
          body="일부 공고는 정확한 판정을 위해 추가 정보가 필요할 수 있어요."
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  list: {
    borderWidth: 1,
    borderColor: LIST_BORDER,
    borderRadius: radius[12],
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingHorizontal: spacing[16],
    paddingVertical: spacing[12],
  },
  dividedRow: {
    borderBottomWidth: 1,
    borderColor: ROW_DIVIDER,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  rowSummary: {
    ...textStyles.body13Regular,
    color: colors.textSecondary,
  },
  unknownSummary: {
    color: UNKNOWN_TEXT_COLOR,
  },
  edit: {
    ...textStyles.body13Bold,
    color: colors.textSecondary,
  },
});
