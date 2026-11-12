import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { isFieldShown } from '../flow';
import {
  FIELD_LABELS,
  getAnswerLabel,
  getNoticeSubtitle,
  getRecordDateLabel,
  getStatusChoiceLabel,
} from '../labels';
import type {
  ActiveRecordItem,
  ApplicationFormResponse,
  RecordAnswers,
  RecordField,
  RecordStatusChoice,
} from '../types';
import { DuplicateNoticeCard, NoticeSummaryCard, SummaryRow } from './RecordCards';
import { StepLayout } from './StepLayout';

const FIELDS: readonly RecordField[] = ['applicantType', 'supplyClass', 'priorityCategory'];

interface RecordConfirmStepProps {
  form: ApplicationFormResponse;
  answers: RecordAnswers;
  statusChoice: RecordStatusChoice;
  hasActiveRecord: boolean;
  duplicateRecords: ActiveRecordItem[];
  isDuplicateAccepted: boolean;
  onDuplicateAccept: () => void;
  onExistingRecordPress: () => void;
  isRegistering: boolean;
  isRegisterFailed: boolean;
  onRegisterPress: () => void;
}

/** ④ 등록 내용 확인(Figma `971:1549`·`971:1626`). 같은 기록이 있으면 막지 않고 한 번 확인받는다. */
export function RecordConfirmStep({
  form,
  answers,
  statusChoice,
  hasActiveRecord,
  duplicateRecords,
  isDuplicateAccepted,
  onDuplicateAccept,
  onExistingRecordPress,
  isRegistering,
  isRegisterFailed,
  onRegisterPress,
}: RecordConfirmStepProps) {
  const isWaitingForDuplicate = duplicateRecords.length > 0 && !isDuplicateAccepted;

  return (
    <StepLayout
      title="등록 내용을 확인해 주세요"
      description="언제든지 신청 상세에서 수정할 수 있어요."
      buttonLabel="등록하기"
      isButtonDisabled={isRegistering || isWaitingForDuplicate}
      onButtonPress={onRegisterPress}
      errorMessage={isRegisterFailed ? '등록하지 못했어요. 다시 시도해 주세요.' : null}
    >
      <NoticeSummaryCard
        variant="info"
        title={form.notice.title}
        subtitle={getNoticeSubtitle(form.notice)}
      />
      {FIELDS.filter((field) => isFieldShown(form, field)).map((field) => (
        <SummaryRow
          key={field}
          label={FIELD_LABELS[field]}
          value={getAnswerLabel(form, answers, field)}
        />
      ))}
      <SummaryRow label="현재 상태" value={getStatusChoiceLabel(statusChoice)} />
      {hasActiveRecord ? <DuplicateNoticeCard /> : null}
      {duplicateRecords.length > 0 ? (
        <SameRecordCard
          records={duplicateRecords}
          isAccepted={isDuplicateAccepted}
          onAcceptPress={onDuplicateAccept}
          onExistingRecordPress={onExistingRecordPress}
        />
      ) : null}
    </StepLayout>
  );
}

interface SameRecordCardProps {
  records: ActiveRecordItem[];
  isAccepted: boolean;
  onAcceptPress: () => void;
  onExistingRecordPress: () => void;
}

function SameRecordCard({
  records,
  isAccepted,
  onAcceptPress,
  onExistingRecordPress,
}: SameRecordCardProps) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>이미 같은 내용으로 등록된 신청이 있어요</Text>
      <Text style={styles.description}>
        {`공고·경로·항목이 같은 기록 ${records.length}건 · ${getRecordDateLabel(records[0].statusRecordedAt)} 등록`}
      </Text>
      {isAccepted ? (
        <Text style={styles.description}>추가하기로 했어요. 「등록하기」를 눌러 주세요.</Text>
      ) : (
        <>
          <Text style={styles.description}>그래도 추가할까요?</Text>
          <View style={styles.buttons}>
            <View style={styles.button}>
              <Button
                label="기존 기록 보기"
                variant="light"
                size="small"
                onPress={onExistingRecordPress}
              />
            </View>
            <View style={styles.button}>
              <Button label="추가" size="small" onPress={onAcceptPress} />
            </View>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing[4],
    padding: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[12],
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
  buttons: {
    flexDirection: 'row',
    gap: spacing[8],
    marginTop: spacing[8],
  },
  button: {
    flex: 1,
  },
});
