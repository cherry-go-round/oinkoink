import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LinkLabel } from '@/components/LinkLabel';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { AgencyLogo } from '@/features/housingApplication/components/AgencyLogo';
import { getApplicantTypeLabel } from '@/features/noticeDetail/labels';

import {
  isFieldAnswered,
  listApplicantTypes,
  listPriorityOptions,
  listSupplyClasses,
} from '../flow';
import {
  APPLICANT_DESCRIPTIONS,
  FIELD_QUESTIONS,
  getPriorityQualificationLabel,
  getSupplyOptionLabel,
  listPriorityRanks,
} from '../labels';
import type {
  ApplicationFormResponse,
  PriorityCategoryOption,
  RecordAnswers,
  RecordField,
} from '../types';
import { RecordChoiceRow } from './RecordChoiceRow';
import { StepLayout } from './StepLayout';

const UNKNOWN_ANSWER = { answerState: 'UNKNOWN' } as const;
const NOT_PROVIDED_ANSWER = { answerState: 'NOT_PROVIDED' } as const;

interface RecordItemStepProps {
  form: ApplicationFormResponse;
  answers: RecordAnswers;
  /** 이 화면에서 묻는 칸. ②는 칸 하나를 한 화면에 묻는다(-842) */
  field: RecordField;
  /** ②의 첫 화면이면 위에 공고 줄을 보인다 */
  isFirstField: boolean;
  onAnswerChange: <F extends RecordField>(field: F, answer: RecordAnswers[F]) => void;
  /** 「기억나지 않아요」처럼 고르면 바로 다음 화면으로 가는 답 */
  onAnswerAndNext: <F extends RecordField>(field: F, answer: RecordAnswers[F]) => void;
  onNextPress: () => void;
}

/**
 * ② 신청 항목(Figma 08 「공고 상세에서 진입 · 확정」 `2906:22066`). 칸 하나를 한 화면에 고르기 줄로 묻는다.
 * 첫 화면 위에는 로고와 회색 공고 이름 한 줄(바탕 없음)을 둔다. 고르면 「다음」이 켜진다.
 */
export function RecordItemStep({
  form,
  answers,
  field,
  isFirstField,
  onAnswerChange,
  onAnswerAndNext,
  onNextPress,
}: RecordItemStepProps) {
  return (
    <StepLayout
      topContent={
        isFirstField ? (
          <View style={styles.notice}>
            <AgencyLogo agency={form.notice.agency} />
            <Text style={styles.noticeTitle} numberOfLines={1}>
              {form.notice.title}
            </Text>
          </View>
        ) : null
      }
      title={FIELD_QUESTIONS[field]}
      description={field === 'priorityCategory' ? '신청서에 적은 순위를 골라 주세요.' : undefined}
      buttonLabel="다음"
      isButtonDisabled={!isFieldAnswered(answers, field)}
      onButtonPress={onNextPress}
    >
      {field === 'priorityCategory' ? (
        <PriorityPicker
          options={listPriorityOptions(form, answers)}
          answer={answers.priorityCategory}
          onAnswerChange={(answer) => onAnswerChange('priorityCategory', answer)}
        />
      ) : (
        <>
          {field === 'applicantType'
            ? listApplicantTypes(form).map((value) => (
                <RecordChoiceRow
                  key={value}
                  label={getApplicantTypeLabel(value)}
                  description={APPLICANT_DESCRIPTIONS[value]}
                  isSelected={isAnswered(answers.applicantType, value)}
                  onPress={() =>
                    onAnswerChange('applicantType', {
                      answerState: 'ANSWERED',
                      value,
                      basis: 'USER',
                    })
                  }
                />
              ))
            : listSupplyClasses(form, answers).map((value) => (
                <RecordChoiceRow
                  key={value}
                  label={getSupplyOptionLabel(value)}
                  isSelected={isAnswered(answers.supplyClass, value)}
                  onPress={() =>
                    onAnswerChange('supplyClass', { answerState: 'ANSWERED', value, basis: 'USER' })
                  }
                />
              ))}
          <Pressable
            accessibilityRole="button"
            onPress={() => onAnswerAndNext(field, UNKNOWN_ANSWER)}
            hitSlop={spacing[8]}
            style={styles.unknownLink}
          >
            <LinkLabel label="기억나지 않아요" style={styles.unknownLabel} />
          </Pressable>
        </>
      )}
    </StepLayout>
  );
}

function isAnswered(answer: RecordAnswers[RecordField], value: string): boolean {
  return answer.answerState === 'ANSWERED' && answer.value === value;
}

type RankTab = number | 'UNKNOWN';

interface PriorityPickerProps {
  options: PriorityCategoryOption[];
  answer: RecordAnswers['priorityCategory'];
  onAnswerChange: (answer: RecordAnswers['priorityCategory']) => void;
}

/**
 * 선정순위: 순위 탭(1순위·2순위·…·모름) + 그 순위의 자격이 여럿이면 자격 목록과 「여기에 없거나 잘 모르겠어요」.
 * 자격이 하나뿐인 순위는 탭을 누르면 바로 고른다. 「모름」은 순위를 모르는 답이다.
 */
function PriorityPicker({ options, answer, onAnswerChange }: PriorityPickerProps) {
  const answeredOption =
    answer.answerState === 'ANSWERED'
      ? options.find((option) => option.optionId === answer.value)
      : undefined;
  // 고른 자격의 순위를 처음 탭으로 연다. 자격 목록에서 「여기에 없거나」를 고르면 답은 모름이지만 탭은 그 순위에 둔다.
  const [chosenTab, setChosenTab] = useState<RankTab | null>(() => {
    if (answeredOption) {
      return answeredOption.rank;
    }
    return answer.answerState === 'UNKNOWN' ? 'UNKNOWN' : null;
  });
  const ranks = listPriorityRanks(options);
  const tabs: RankTab[] = [...ranks, 'UNKNOWN'];
  const rankOptions =
    typeof chosenTab === 'number' ? options.filter((option) => option.rank === chosenTab) : [];

  function handleTabPress(tab: RankTab) {
    setChosenTab(tab);
    if (tab === 'UNKNOWN') {
      onAnswerChange(UNKNOWN_ANSWER);
      return;
    }
    const tabOptions = options.filter((option) => option.rank === tab);
    if (tabOptions.length === 1) {
      onAnswerChange({ answerState: 'ANSWERED', value: tabOptions[0].optionId, basis: 'USER' });
    } else if (answeredOption?.rank !== tab) {
      onAnswerChange(NOT_PROVIDED_ANSWER);
    }
  }

  return (
    <>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {tabs.map((tab) => {
          const isSelected = tab === chosenTab;
          return (
            <Pressable
              key={tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: isSelected }}
              onPress={() => handleTabPress(tab)}
              style={[styles.tab, isSelected && styles.tabSelected]}
            >
              <Text style={isSelected ? styles.tabLabelSelected : styles.tabLabel}>
                {tab === 'UNKNOWN' ? '모름' : `${tab}순위`}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {rankOptions.length > 1 ? (
        <>
          <Text
            style={styles.qualificationQuestion}
          >{`어떤 자격으로 ${chosenTab}순위가 됐나요?`}</Text>
          {rankOptions.map((option) => (
            <RecordChoiceRow
              key={option.optionId}
              label={getPriorityQualificationLabel(option)}
              isSelected={answeredOption?.optionId === option.optionId}
              onPress={() =>
                onAnswerChange({ answerState: 'ANSWERED', value: option.optionId, basis: 'USER' })
              }
            />
          ))}
          <RecordChoiceRow
            label="여기에 없거나 잘 모르겠어요"
            isSelected={answer.answerState === 'UNKNOWN'}
            onPress={() => onAnswerChange(UNKNOWN_ANSWER)}
          />
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  noticeTitle: {
    ...textStyles.body14Medium,
    flex: 1,
    color: colors.textSecondary,
  },
  unknownLink: {
    alignSelf: 'center',
    marginTop: spacing[8],
  },
  unknownLabel: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  tabs: {
    flexDirection: 'row',
    gap: fineSpacing[2],
    padding: spacing[4],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: sizes.buttonMedium - spacing[4],
    borderRadius: radius[8],
  },
  tabSelected: {
    backgroundColor: colors.surface,
  },
  tabLabel: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
  tabLabelSelected: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
  qualificationQuestion: {
    ...textStyles.caption12Bold,
    marginTop: spacing[4],
    color: colors.textPrimary,
  },
});
