import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { DeleteConfirmDialog } from '@/components/DeleteConfirmDialog';
import { DateField } from '@/components/form/DateField';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { formatDotDate, getTodayDateKey } from '@/utils/date';
import { isFutureDate, parseDateInput } from '@/utils/dateInput';

import { buildUnknownAnswers, getDateMessage } from '../answers';
import type { AdditionalQuestion, ListItem, SaveAnswerRequest } from '../types';
import { canAnswerUnknown } from '../unknownPolicy';
import { QuestionSheetLayout } from './QuestionSheetLayout';

type PeriodList = Extract<AdditionalQuestion['list'], { kind: 'PERIOD' }>;

const PERIOD_ORDER_MESSAGE = '종료일은 시작일 이후로 입력해 주세요.';

interface PeriodQuestionProps {
  question: AdditionalQuestion;
  list: PeriodList;
  eyebrow: string | null;
  errorMessage: string | null;
  isSaving: boolean;
  onSubmit: (answers: SaveAnswerRequest['answers']) => void;
  onClose: () => void;
}

/**
 * 기간 목록(T7, Q21-6). 항목 추가·수정·삭제는 시트 안에서만 하고 `저장하기`에서 배열을 통째로 보낸다.
 * 수정 화면의 `✕`는 그 항목을 버리고 목록으로 돌아간다.
 */
export function PeriodQuestion({
  question,
  list,
  eyebrow,
  errorMessage,
  isSaving,
  onSubmit,
  onClose,
}: PeriodQuestionProps) {
  const [items, setItems] = useState(list.items);
  // 수정 화면 상태. null이면 목록, index가 null이면 새 항목.
  const [editing, setEditing] = useState<{ index: number | null } | null>(null);

  function handleItemSave(item: ListItem) {
    const index = editing?.index ?? null;
    setItems(
      index === null
        ? [...items, item]
        : items.map((current, position) => (position === index ? item : current)),
    );
    setEditing(null);
  }

  function handleItemDelete(index: number) {
    setItems(items.filter((_, position) => position !== index));
    setEditing(null);
  }

  if (editing) {
    return (
      <PeriodForm
        question={question}
        list={list}
        eyebrow={eyebrow}
        index={editing.index}
        item={editing.index === null ? null : items[editing.index]}
        onSave={handleItemSave}
        onDelete={handleItemDelete}
        onCancel={() => setEditing(null)}
      />
    );
  }

  const [startField, endField] = list.itemFields;

  function handleSavePress() {
    onSubmit([
      {
        fieldKey: question.fields[0].fieldKey,
        subjectId: question.subjects[0].subjectId,
        answerState: 'ANSWERED',
        value: items,
      },
    ]);
  }

  return (
    <QuestionSheetLayout
      question={question}
      eyebrow={eyebrow}
      errorMessage={errorMessage}
      primaryLabel="저장하기"
      isPrimaryDisabled={items.length === 0}
      isSaving={isSaving}
      bottomAction={
        canAnswerUnknown(question.questionCode, question.allowUnknown)
          ? {
              label: '잘 모르겠어요, 넘어갈게요',
              onPress: () => onSubmit(buildUnknownAnswers(question)),
            }
          : null
      }
      onPrimaryPress={handleSavePress}
      onClosePress={onClose}
    >
      <View style={styles.list}>
        {items.length === 0 ? <Text style={styles.empty}>아직 추가한 기간이 없어요.</Text> : null}
        {items.map((item, index) => (
          <Pressable
            key={`${item[startField.fieldKey]}-${index}`}
            accessibilityRole="button"
            onPress={() => setEditing({ index })}
            style={styles.row}
          >
            <Text style={styles.rowLabel}>
              {formatDotDate(item[startField.fieldKey])} ~ {formatDotDate(item[endField.fieldKey])}
            </Text>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={() => setEditing({ index: null })}
          style={styles.row}
        >
          <Text style={styles.rowLabel}>+ 거주 기간 추가</Text>
        </Pressable>
      </View>
    </QuestionSheetLayout>
  );
}

interface PeriodFormProps {
  question: AdditionalQuestion;
  list: PeriodList;
  eyebrow: string | null;
  index: number | null;
  item: ListItem | null;
  onSave: (item: ListItem) => void;
  onDelete: (index: number) => void;
  onCancel: () => void;
}

function PeriodForm({
  question,
  list,
  eyebrow,
  index,
  item,
  onSave,
  onDelete,
  onCancel,
}: PeriodFormProps) {
  const [startField, endField] = list.itemFields;
  const [startText, setStartText] = useState(item ? formatDotDate(item[startField.fieldKey]) : '');
  const [endText, setEndText] = useState(item ? formatDotDate(item[endField.fieldKey]) : '');
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [today] = useState(() => getTodayDateKey());
  const startDate = parseDateInput(startText);
  const endDate = parseDateInput(endText);
  const isOrderWrong = startDate !== null && endDate !== null && endDate < startDate;
  const isFuture = [startDate, endDate].some((date) => date && isFutureDate(date, today));

  function handleSavePress() {
    if (startDate && endDate) {
      onSave({ [startField.fieldKey]: startDate, [endField.fieldKey]: endDate });
    }
  }

  return (
    <QuestionSheetLayout
      question={question}
      eyebrow={eyebrow}
      title={index === null ? '거주 기간을 추가해 주세요' : '거주 기간을 수정해 주세요'}
      errorMessage={null}
      primaryLabel="저장하기"
      isPrimaryDisabled={startDate === null || endDate === null || isOrderWrong || isFuture}
      isSaving={false}
      bottomAction={
        index === null
          ? null
          : { label: '거주 기간 삭제', isDanger: true, onPress: () => setIsDeleteDialogOpen(true) }
      }
      onPrimaryPress={handleSavePress}
      onClosePress={onCancel}
    >
      <DateField
        label={startField.label}
        text={startText}
        onChangeText={setStartText}
        message={getDateMessage(startText, today)}
      />
      <DateField
        label={endField.label}
        text={endText}
        onChangeText={setEndText}
        message={getDateMessage(endText, today) ?? (isOrderWrong ? PERIOD_ORDER_MESSAGE : null)}
      />
      {isDeleteDialogOpen && index !== null ? (
        <DeleteConfirmDialog
          title="이 기간을 삭제할까요?"
          description="삭제하면 입력한 내용이 사라져요."
          onConfirm={() => onDelete(index)}
          onCancel={() => setIsDeleteDialogOpen(false)}
        />
      ) : null}
    </QuestionSheetLayout>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing[12],
  },
  empty: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  row: {
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  rowLabel: {
    ...textStyles.body16Regular,
    color: colors.textPrimary,
  },
});
