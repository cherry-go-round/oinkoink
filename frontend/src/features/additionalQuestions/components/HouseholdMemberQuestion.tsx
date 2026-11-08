import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/apiError';
import { DateField } from '@/features/onboarding/components/DateField';
import { YesNoCards } from '@/features/onboarding/components/YesNoCards';
import {
  formatDotDate,
  getTodayDateKey,
  isFutureDate,
  parseDateInput,
} from '@/features/onboarding/dates';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { addHouseholdMember, deleteHouseholdMember, updateHouseholdMember } from '../api';
import { getDateMessage } from '../answers';
import {
  getMemberSummary,
  MEMBER_GONE_MESSAGE,
  MEMBER_NOT_DELETABLE_MESSAGE,
  MEMBER_RELATION_LABELS,
  SAVE_FAILED_MESSAGE,
} from '../labels';
import type {
  AdditionalQuestion,
  HouseholdMember,
  HouseholdMemberRequest,
  HouseholdMembersResponse,
  MemberRelation,
} from '../types';
import { ChoiceChips } from './ChoiceChips';
import { DeleteConfirmDialog } from '@/components/DeleteConfirmDialog';
import { QuestionSheetLayout } from './QuestionSheetLayout';

const RELATION_OPTIONS = (Object.entries(MEMBER_RELATION_LABELS) as [MemberRelation, string][]).map(
  ([value, label]) => ({ value, label }),
);

function hasErrorCode(error: unknown, code: string): boolean {
  return error instanceof ApiError && error.code === code;
}

interface HouseholdMemberQuestionProps {
  question: AdditionalQuestion;
  initialMembers: HouseholdMember[];
  eyebrow: string;
  onMembersChange: () => void;
  onMembersReload: () => Promise<HouseholdMember[] | null>;
  onComplete: () => void;
  onClose: () => void;
}

/**
 * 세대원 카드 목록(Q05-1). 사람별 질문이 `memberId`를 쓰므로 카드마다 A24~A26으로 바로 저장한다.
 * 목록의 `완료`는 API를 부르지 않고, 카드 화면의 `✕`는 그 카드를 저장하지 않는다.
 * 카드가 서버에서 사라졌으면(404) A22로 목록을 다시 받고, 실패하면 그 카드만 뺀다.
 */
export function HouseholdMemberQuestion({
  question,
  initialMembers,
  eyebrow,
  onMembersChange,
  onMembersReload,
  onComplete,
  onClose,
}: HouseholdMemberQuestionProps) {
  const [members, setMembers] = useState(initialMembers);
  // 카드 화면 상태. null이면 목록, member가 null이면 새 카드.
  const [editing, setEditing] = useState<{ member: HouseholdMember | null } | null>(null);
  const [listMessage, setListMessage] = useState<string | null>(null);

  function handleMembersSaved(response: HouseholdMembersResponse) {
    setMembers(response.members);
    setEditing(null);
    setListMessage(null);
    onMembersChange();
  }

  async function handleMemberGone(memberId: string) {
    setEditing(null);
    setListMessage(MEMBER_GONE_MESSAGE);
    onMembersChange();
    const reloaded = await onMembersReload().catch(() => null);
    setMembers((current) => reloaded ?? current.filter((member) => member.memberId !== memberId));
  }

  if (editing) {
    return (
      <MemberForm
        question={question}
        eyebrow={eyebrow}
        member={editing.member}
        onSaved={handleMembersSaved}
        onMemberGone={handleMemberGone}
        onCancel={() => setEditing(null)}
      />
    );
  }

  return (
    <QuestionSheetLayout
      question={question}
      eyebrow={eyebrow}
      errorMessage={listMessage}
      primaryLabel="완료"
      isPrimaryDisabled={false}
      isSaving={false}
      onPrimaryPress={onComplete}
      onClosePress={onClose}
    >
      <View style={styles.list}>
        {members.length === 0 ? (
          <Text style={styles.empty}>아직 추가한 세대원이 없어요.</Text>
        ) : null}
        {members.map((member) => (
          <Pressable
            key={member.memberId}
            accessibilityRole="button"
            onPress={() => setEditing({ member })}
            style={styles.card}
          >
            <Text style={styles.cardName}>{member.label}</Text>
            <Text style={styles.cardSummary}>{getMemberSummary(member)}</Text>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={() => setEditing({ member: null })}
          style={styles.card}
        >
          <Text style={styles.addLabel}>
            {members.length === 0 ? '+ 세대원 추가' : '+ 따로 사는 가족 추가'}
          </Text>
        </Pressable>
      </View>
    </QuestionSheetLayout>
  );
}

interface MemberFormProps {
  question: AdditionalQuestion;
  eyebrow: string;
  member: HouseholdMember | null;
  onSaved: (response: HouseholdMembersResponse) => void;
  onMemberGone: (memberId: string) => void;
  onCancel: () => void;
}

function MemberForm({
  question,
  eyebrow,
  member,
  onSaved,
  onMemberGone,
  onCancel,
}: MemberFormProps) {
  const [today] = useState(() => getTodayDateKey());
  const [relation, setRelation] = useState<MemberRelation | null>(member?.relation ?? null);
  const [birthText, setBirthText] = useState(
    member?.birthDate.value ? formatDotDate(member.birthDate.value) : '',
  );
  const [isResident, setIsResident] = useState<boolean | null>(
    member?.isResidentTogether.value ?? null,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const isResidentLocked = member?.origin === 'ONBOARDING';
  const birthDate = parseDateInput(birthText);
  const isFutureBirth = birthDate !== null && isFutureDate(birthDate, today);
  const canSave = relation !== null && birthDate !== null && !isFutureBirth && isResident !== null;

  async function runSave(save: () => Promise<HouseholdMembersResponse>) {
    setIsSaving(true);
    setErrorMessage(null);
    try {
      onSaved(await save());
    } catch (error) {
      setIsSaving(false);
      if (member && hasErrorCode(error, 'MEMBER_NOT_FOUND')) {
        onMemberGone(member.memberId);
      } else if (hasErrorCode(error, 'MEMBER_NOT_DELETABLE')) {
        setErrorMessage(MEMBER_NOT_DELETABLE_MESSAGE);
      } else {
        setErrorMessage(SAVE_FAILED_MESSAGE);
      }
    }
  }

  function handleSavePress() {
    if (relation === null || !canSave) {
      return;
    }
    const body: HouseholdMemberRequest = {
      relation,
      birthDate: { answerState: 'ANSWERED', value: birthDate },
      isResidentTogether: { answerState: 'ANSWERED', value: isResident },
    };
    runSave(() =>
      member ? updateHouseholdMember(member.memberId, body) : addHouseholdMember(body),
    );
  }

  function handleDeleteConfirm() {
    setIsDeleteDialogOpen(false);
    if (member) {
      runSave(() => deleteHouseholdMember(member.memberId));
    }
  }

  return (
    <QuestionSheetLayout
      question={question}
      eyebrow={eyebrow}
      title={member ? '세대원 정보를 수정해 주세요' : '세대원을 추가해 주세요'}
      errorMessage={errorMessage}
      primaryLabel="저장하기"
      isPrimaryDisabled={!canSave}
      isSaving={isSaving}
      bottomAction={
        member?.deletable
          ? { label: '세대원 삭제', isDanger: true, onPress: () => setIsDeleteDialogOpen(true) }
          : null
      }
      onPrimaryPress={handleSavePress}
      onClosePress={onCancel}
    >
      <View style={styles.formField}>
        <Text style={styles.fieldLabel}>관계</Text>
        <ChoiceChips
          options={RELATION_OPTIONS}
          value={relation}
          onChange={setRelation}
          isDisabled={member?.relationLocked ?? false}
        />
      </View>
      <DateField
        label="생년월일"
        text={birthText}
        onChangeText={setBirthText}
        message={getDateMessage(birthText, today)}
      />
      <View style={styles.formField}>
        <Text style={styles.fieldLabel}>같은 등본에 있나요?</Text>
        {/* 온보딩 카드는 같은 등본이 고정이라 생년월일만 바꾼다. */}
        <View
          pointerEvents={isResidentLocked ? 'none' : 'auto'}
          style={isResidentLocked && styles.locked}
        >
          <YesNoCards yesLabel="네" noLabel="아니요" value={isResident} onChange={setIsResident} />
        </View>
      </View>
      {isDeleteDialogOpen ? (
        <DeleteConfirmDialog
          title="이 세대원을 삭제할까요?"
          description="삭제하면 입력한 내용이 사라져요."
          onConfirm={handleDeleteConfirm}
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
  card: {
    gap: fineSpacing[2],
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  cardName: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  cardSummary: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  addLabel: {
    ...textStyles.body16Regular,
    color: colors.textPrimary,
  },
  formField: {
    gap: spacing[8],
  },
  locked: {
    opacity: 0.5,
  },
  fieldLabel: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
});
