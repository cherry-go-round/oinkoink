import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { PURPOSE_TAGS } from '../labels';
import type { AdditionalQuestion } from '../types';

// 카드에 이름을 보여 줄 질문 수. 나머지는 버튼의 개수로만 알린다.
const MAX_VISIBLE_QUESTIONS = 3;

interface AdditionalQuestionEntryCardProps {
  questions: AdditionalQuestion[];
  onStartPress: () => void;
}

/** 내 분석의 추가 질문 입구 카드(Figma `1245:5552`). 남은 질문이 없으면 그리지 않는다. */
export function AdditionalQuestionEntryCard({
  questions,
  onStartPress,
}: AdditionalQuestionEntryCardProps) {
  if (questions.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>추가로 확인할 정보 {questions.length}개</Text>
      <Text style={styles.description}>입력하면 이 공고 기준으로 순위와 가점을 계산해요.</Text>
      <View style={styles.list}>
        {questions.slice(0, MAX_VISIBLE_QUESTIONS).map((question, index) => (
          <View key={question.questionId} style={styles.row}>
            <View style={styles.number}>
              <Text style={styles.numberLabel}>{index + 1}</Text>
            </View>
            <Text style={styles.rowName} numberOfLines={1}>
              {question.label}
            </Text>
            {question.purpose ? (
              <Text style={styles.rowTag}>{PURPOSE_TAGS[question.purpose]}</Text>
            ) : null}
          </View>
        ))}
      </View>
      <Button
        label={`정보 ${questions.length}개 더 입력하기`}
        size="medium"
        onPress={onStartPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
    padding: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  title: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  list: {
    gap: spacing[12],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  number: {
    alignItems: 'center',
    justifyContent: 'center',
    width: spacing[20],
    height: spacing[20],
    borderRadius: radius.full,
    backgroundColor: colors.bgSubtle,
  },
  numberLabel: {
    ...textStyles.caption11Bold,
    color: colors.textSecondary,
  },
  rowName: {
    ...textStyles.body14Regular,
    flex: 1,
    color: colors.textPrimary,
  },
  rowTag: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});
