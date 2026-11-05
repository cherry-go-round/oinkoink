import { Pressable, StyleSheet, Text, View } from 'react-native';

import { isMockApi } from '@/api/config';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { listCatalogGroups } from '../mockCatalog';
import { listMockGroupQuestions } from '../mocks';
import type { AdditionalQuestion } from '../types';

interface MockQuestionGroupSwitcherProps {
  onGroupPress: (questions: AdditionalQuestion[]) => void;
}

/**
 * mock 모드 개발 번들의 「추가 질문 전체」 시나리오에서 묶음별로 시트를 바로 여는 칩.
 * 이미 답한 묶음도 다시 열 수 있다. API를 연결하면 지운다.
 */
export function MockQuestionGroupSwitcher({ onGroupPress }: MockQuestionGroupSwitcherProps) {
  if (!__DEV__ || !isMockApi) {
    return null;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>개발용 · 질문 묶음</Text>
      <View style={styles.chips}>
        {listCatalogGroups().map((group) => (
          <Pressable
            key={group}
            accessibilityRole="button"
            onPress={() => onGroupPress(listMockGroupQuestions(group))}
            style={styles.chip}
          >
            <Text style={styles.chipLabel}>{group}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[8],
    marginHorizontal: spacing[20],
    padding: spacing[12],
    borderRadius: radius[12],
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
  },
  title: {
    ...textStyles.caption11Bold,
    color: colors.textMuted,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
  },
  chip: {
    paddingHorizontal: spacing[8],
    paddingVertical: spacing[4],
    borderRadius: radius.full,
    backgroundColor: colors.bgSubtle,
  },
  chipLabel: {
    ...textStyles.caption11Bold,
    color: colors.textSecondary,
  },
});
