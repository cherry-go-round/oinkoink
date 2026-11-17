import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { AgencyLogo } from '@/features/housingApplication/components/AgencyLogo';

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
import { DuplicateNoticeLine } from './RecordCards';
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

/**
 * ④ 등록 확인(Figma 08 「공고 상세에서 진입 · 확정」 `2906:22066`). 「이대로 기록할까요?」 + 돼지,
 * 흰 카드에 공고와 고른 항목(줄 사이 구분선·화살표 없음), 진행 중 기록이 있으면 빨간 중복신청 안내 줄.
 * 같은 기록이 있으면 막지 않고 한 번 확인받는다.
 */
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
      title="이대로 기록할까요?"
      description="기록하면 신청 관리에서 할 일과 일정을 챙겨 드려요."
      headerImage={
        <Image
          source={require('@/assets/images/mascot/pig-documents.png')}
          style={styles.mascot}
          contentFit="contain"
          accessible={false}
        />
      }
      buttonLabel="기록하기"
      isButtonDisabled={isRegistering || isWaitingForDuplicate}
      onButtonPress={onRegisterPress}
      errorMessage={isRegisterFailed ? '기록하지 못했어요. 다시 시도해 주세요.' : null}
    >
      <View style={styles.card}>
        <View style={styles.notice}>
          <AgencyLogo agency={form.notice.agency} />
          <View style={styles.noticeText}>
            <Text style={styles.noticeTitle}>{form.notice.title}</Text>
            <Text style={styles.noticeSubtitle}>{getNoticeSubtitle(form.notice)}</Text>
          </View>
        </View>
        <View style={styles.divider} />
        {FIELDS.filter((field) => isFieldShown(form, field)).map((field) => (
          <ConfirmRow
            key={field}
            label={FIELD_LABELS[field]}
            value={getAnswerLabel(form, answers, field)}
          />
        ))}
        <ConfirmRow label="현재 상태" value={getStatusChoiceLabel(statusChoice)} />
      </View>
      {hasActiveRecord ? <DuplicateNoticeLine /> : null}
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

function ConfirmRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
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
    <View style={[styles.card, styles.sameCard]}>
      <Text style={styles.sameTitle}>이미 같은 내용으로 등록된 신청이 있어요</Text>
      <Text style={styles.sameDescription}>
        {`공고·경로·항목이 같은 기록 ${records.length}건 · ${getRecordDateLabel(records[0].statusRecordedAt)} 등록`}
      </Text>
      {isAccepted ? (
        <Text style={styles.sameDescription}>추가하기로 했어요. 「기록하기」를 눌러 주세요.</Text>
      ) : (
        <>
          <Text style={styles.sameDescription}>그래도 추가할까요?</Text>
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
  mascot: {
    width: sizes.recordConfirmMascot,
    height: sizes.recordConfirmMascot,
  },
  card: {
    paddingHorizontal: spacing[16],
    paddingVertical: spacing[4],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: spacing[12],
  },
  noticeText: {
    flex: 1,
    gap: spacing[4],
  },
  noticeTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  noticeSubtitle: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[12],
    paddingVertical: spacing[12],
  },
  rowLabel: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  rowValue: {
    ...textStyles.body14Bold,
    flexShrink: 1,
    color: colors.textPrimary,
    textAlign: 'right',
  },
  sameCard: {
    gap: spacing[4],
    paddingVertical: spacing[16],
  },
  sameTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  sameDescription: {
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
