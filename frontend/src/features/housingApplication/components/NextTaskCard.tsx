import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { LinkLabel } from '@/components/LinkLabel';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { formatMonthDotDayWeekday, getAsOfDate } from '@/utils/date';

import { getDocumentEntryLabel, type DocumentProgressSummary } from '../documentProgress';
import { getDueLine, getGuideCopy } from '../nextTaskGuide';
import type { NextTask, NextTasksResponse } from '../types';

interface NextTaskCardProps {
  nextTasks: NextTasksResponse;
  /** B3에 REVIEW 제출 기록이 있는지 */
  isSubmitted: boolean;
  isSaving: boolean;
  onSubmit: () => void;
  onCancelSubmission: () => void;
  /** 상태 모름 기록의 「상태 등록하기」. 진행 단계 수정 팝오버를 연다 */
  onRegisterStatus: () => void;
  /** B22 「서류 준비 n / m」. 지금 단계에 체크할 서류가 없거나 불러오지 못하면 null이라 줄을 숨긴다 */
  documentProgress: DocumentProgressSummary | null;
  /** 「서류 준비 n / m」을 누르면 서류 체크(10)를 연다 */
  onOpenDocuments: () => void;
}

/** 할 일 목록을 카드에 그대로 보이는 안내. 그 밖의 안내는 제목·기한만 보이고 할 일은 펼쳐 보기에 둔다. */
const TASK_LIST_GUIDES = new Set(['SEARCH_HOUSE', 'SELECT_HOUSE_AND_CONTRACT']);

/** 펼쳐 보기 줄의 기한. 검증하지 못한 공고 행동은 원문을 보라고 안내한다. */
function getTaskDueText(task: NextTask): string | null {
  if (task.completed) {
    return '완료';
  }
  if (!task.verified) {
    return '공고 원문에서 확인';
  }
  if (!task.due) {
    return null;
  }
  if (task.due.dateStatus === 'TBD') {
    return '일정 미정';
  }
  if (task.due.dateStatus === 'INDIVIDUAL_NOTICE' || task.due.date === null) {
    return '개별 안내';
  }
  return formatMonthDotDayWeekday(task.due.date);
}

/**
 * 신청 상세 「다음 할 일」 카드(Figma 07 `985:1826`·`985:1883`·`985:1931`·`985:1975`·`985:2020`).
 * B17 `guide`로 제목을, `due`로 기한 줄을 만든다. 서류 제출이면 「제출했어요」(B5), 제출 뒤에는 「제출 취소」(B6).
 * 나머지 할 일은 「펼쳐 보기」에 출처(공고 안내·직접 추가)와 함께 보인다.
 */
export function NextTaskCard({
  nextTasks,
  isSubmitted,
  isSaving,
  onSubmit,
  onCancelSubmission,
  onRegisterStatus,
  documentProgress,
  onOpenDocuments,
}: NextTaskCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const { guide, due, tasks } = nextTasks;
  // 공고에 연결하지 않은 기록은 공고 일정·행동이 없어 안내 카드 없이 직접 추가 할 일만 보인다(Figma `1052:3218`).
  const copy =
    nextTasks.noticeLinked || guide === 'REGISTER_STATUS' ? getGuideCopy(guide, isSubmitted) : null;
  const today = getAsOfDate(nextTasks.asOf);

  const showsTaskList = TASK_LIST_GUIDES.has(guide);
  const cardTasks = showsTaskList ? tasks.filter((task) => task.current) : [];
  const firstTask = tasks[0] ?? null;
  // 서류 제출 할 일은 카드 본문(제출했어요·제출 취소)이 대신 보여 주므로 펼쳐 보기에서 뺀다.
  const otherTasks = tasks.filter(
    (task) => !cardTasks.includes(task) && !(task.documentStage !== null && !showsTaskList),
  );
  const isSubmitStep = guide === 'SUBMIT_DOCUMENTS';
  const isSubmittedStep = guide === 'WAIT_RESULT_ANNOUNCE' && isSubmitted;
  const methodText = isSubmitStep && firstTask?.current ? firstTask.methodText : null;
  const documentEntryLabel = documentProgress
    ? getDocumentEntryLabel(documentProgress, isSubmitStep || isSubmittedStep)
    : null;
  const dueLine = due
    ? [getDueLine(due, today), methodText].filter((part): part is string => !!part).join(' · ')
    : null;

  if (guide === 'REGISTER_STATUS') {
    return (
      <View style={styles.registerGroup}>
        <Text style={styles.sectionLabel}>다음 할 일</Text>
        {copy && (
          <View style={styles.registerNotice}>
            <Text style={styles.registerHeading}>{copy.heading}</Text>
            {copy.description && <Text style={styles.description}>{copy.description}</Text>}
          </View>
        )}
        <Button label="진행 단계 등록하기" isDisabled={isSaving} onPress={onRegisterStatus} />
      </View>
    );
  }

  if (copy === null && otherTasks.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      {/* 제목은 지금 할 일만 쓰고(11/15 문구 통일) 「다음 할 일」은 위 작은 글자로 둔다. 목록 카드 상자와 같다. */}
      <Text style={styles.sectionLabel}>다음 할 일</Text>
      {copy && (
        <View style={styles.headingRow}>
          <Text style={styles.heading}>{copy.heading}</Text>
          {isSubmittedStep && (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: isSaving }}
              disabled={isSaving}
              hitSlop={spacing[8]}
              onPress={onCancelSubmission}
            >
              <Text style={styles.cancelLabel}>제출 기록 취소</Text>
            </Pressable>
          )}
        </View>
      )}
      {copy?.description && <Text style={styles.description}>{copy.description}</Text>}
      {dueLine && <Text style={styles.description}>{dueLine}</Text>}
      {firstTask?.current && !firstTask.verified && (
        <Text style={styles.description}>기한·방법은 공고 원문에서 확인해 주세요.</Text>
      )}

      {cardTasks.length > 0 && (
        <View style={styles.taskRows}>
          {cardTasks.map((task, index) => (
            <View key={task.taskKey} style={styles.taskRow}>
              <Text style={index === 0 ? styles.currentTaskTitle : styles.taskTitle}>
                {task.title}
              </Text>
              {index === 0 && (
                <View style={styles.nowChip}>
                  <Text style={styles.nowChipLabel}>지금 할 일</Text>
                </View>
              )}
            </View>
          ))}
        </View>
      )}

      {/* 서류 체크 입구. 서류 제출 단계뿐 아니라 당첨·예비·계약처럼 지금 단계에 체크할 서류가 있으면 보인다(-650). */}
      {documentProgress && (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${documentEntryLabel}, 서류 확인 열기`}
          onPress={onOpenDocuments}
          style={styles.documentRow}
        >
          <Text style={isSubmittedStep ? styles.description : styles.documentTitle}>
            {documentEntryLabel}
          </Text>
          {isSubmittedStep && <Text style={styles.readOnlyLabel}>확인만 가능</Text>}
          <LinkLabel label="서류 확인" style={styles.documentLink} />
        </Pressable>
      )}

      {isSubmitStep && (
        <>
          <Button label="제출했어요" isDisabled={isSaving} onPress={onSubmit} />
          <Text style={styles.note}>
            누르면 다음 할 일이 &apos;결과 발표 기다리기&apos;로 바뀌어요. 준비 체크만으로는 제출로
            보지 않아요.
          </Text>
        </>
      )}
      {isSubmittedStep && (
        <Text style={styles.note}>
          제출 기록 취소는 앱 기록만 바뀌고 기관에 낸 서류는 취소되지 않아요.
        </Text>
      )}

      {otherTasks.length > 0 && (
        <View style={styles.more}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: isExpanded }}
            hitSlop={spacing[8]}
            onPress={() => setIsExpanded((value) => !value)}
            style={styles.moreButton}
          >
            <Text style={styles.moreLabel}>
              {isExpanded ? '접기' : `할 일 ${otherTasks.length}개 더 보기`}
            </Text>
            <Image
              source={require('@/assets/icons/step-edit-expand.svg')}
              style={[styles.moreIcon, isExpanded && styles.moreIconExpanded]}
            />
          </Pressable>
          {isExpanded &&
            otherTasks.map((task) => {
              const dueText = getTaskDueText(task);
              const isNotice = task.source === 'NOTICE';
              return (
                <View key={task.taskKey} style={styles.otherTask}>
                  <View style={styles.sourceRow}>
                    <View
                      style={[styles.sourceDot, isNotice ? styles.noticeDot : styles.customDot]}
                    />
                    <Text style={styles.sourceLabel}>{isNotice ? '공고 안내' : '직접 추가'}</Text>
                  </View>
                  <View style={styles.otherTaskBody}>
                    <Text style={styles.otherTaskTitle}>{task.title}</Text>
                    {dueText && <Text style={styles.otherTaskDue}>{dueText}</Text>}
                  </View>
                  {task.memo && <Text style={styles.description}>{task.memo}</Text>}
                </View>
              );
            })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionLabel: {
    ...textStyles.caption11Bold,
    color: colors.textSecondary,
  },
  container: {
    gap: spacing[12],
    padding: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  heading: {
    ...textStyles.body16Bold,
    flex: 1,
    color: colors.textPrimary,
  },
  cancelLabel: {
    ...textStyles.caption12Bold,
    color: colors.textSecondary,
  },
  description: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  taskRows: {
    gap: spacing[8],
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  currentTaskTitle: {
    ...textStyles.body14Bold,
    flex: 1,
    color: colors.textPrimary,
  },
  taskTitle: {
    ...textStyles.body14Regular,
    flex: 1,
    color: colors.textSecondary,
  },
  nowChip: {
    paddingVertical: fineSpacing[2],
    paddingHorizontal: spacing[8],
    borderRadius: radius.full,
    backgroundColor: colors.bgInfo,
  },
  nowChipLabel: {
    ...textStyles.caption11Bold,
    color: colors.textAccent,
  },
  documentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  documentTitle: {
    ...textStyles.body14Bold,
    flex: 1,
    color: colors.textPrimary,
  },
  readOnlyLabel: {
    ...textStyles.caption12Bold,
    marginLeft: 'auto',
    color: colors.textSecondary,
  },
  documentLink: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  note: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  more: {
    gap: spacing[12],
    paddingTop: spacing[12],
    borderTopWidth: 1,
    borderColor: colors.divider,
  },
  moreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[2],
  },
  moreLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  moreIcon: {
    width: sizes.iconSmall,
    height: sizes.iconSmall,
  },
  moreIconExpanded: {
    transform: [{ rotate: '180deg' }],
  },
  otherTask: {
    gap: spacing[4],
  },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
  sourceDot: {
    width: sizes.scheduleDot * 2,
    height: sizes.scheduleDot * 2,
    borderRadius: radius.full,
  },
  // 출처는 색 점과 문구를 함께 보인다(색만으로 구분하지 않는다, 티켓)
  noticeDot: {
    backgroundColor: colors.statusError,
  },
  customDot: {
    backgroundColor: colors.highlightYellow,
  },
  sourceLabel: {
    ...textStyles.caption11Medium,
    color: colors.textSecondary,
  },
  otherTaskBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  otherTaskTitle: {
    ...textStyles.body14Medium,
    flex: 1,
    color: colors.textPrimary,
  },
  otherTaskDue: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  registerGroup: {
    gap: spacing[16],
  },
  registerNotice: {
    gap: spacing[4],
    padding: spacing[16],
    borderRadius: radius[16],
    backgroundColor: colors.bgSubtle,
  },
  registerHeading: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
});
