import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  LayoutAnimation,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { isMockApi } from '@/api/config';
import { getRequestState } from '@/api/queryState';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { FadeInView } from '@/components/FadeInView';
import { Checkbox } from '@/components/form/Checkbox';
import { Icon } from '@/components/Icon';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { formatMonthDotDayWeekday, getAsOfDate, getDayDiff, getTodayDateKey } from '@/utils/date';

import {
  countProgress,
  DOCUMENT_STATE_LABELS,
  fillSubmittedDocuments,
  flattenDocuments,
  getCopiesLabel,
  getDocumentSubText,
  groupConditionalDocuments,
  sortDocumentsForList,
  splitDocumentsByDecision,
  summarizeDocument,
} from '../checklist';
import { useDocumentCheckSave } from '../hooks/useDocumentCheckSave';
import { useDocumentChecklist } from '../hooks/useDocumentChecklist';
import type { ApplicationDocument, DocumentStage, DocumentTarget } from '../types';

const DEADLINE_LABELS: Record<DocumentStage, string> = {
  APPLY: '접수 마감',
  REVIEW: '제출 마감',
  CONTRACT: '계약',
  AFTER_HOUSING: '마감',
};

// 움직임(Figma 08 주석 ②·③). 체크 칸 160ms, 요약 막대 250ms, 화살표 200ms, 펼친 내용 150ms.
const CHECK_POP_DURATION = 160;
const BAR_DURATION = 250;
const CHEVRON_DURATION = 200;
// 「해당하는 경우 제출」 높이 220ms, 펼친 조건 묶음은 그 뒤 40ms 간격으로 페이드 인(주석 ③).
const EXPAND_DURATION = 220;
const GROUP_STAGGER = 40;

interface DocumentChecklistPanelProps {
  applicationId: string;
  /** 저장 실패 같은 알림. 토스트는 할 일 화면이 띄운다 */
  onToast: (message: string) => void;
}

/**
 * 할 일 화면 「서류」 탭(Figma 08 「진행 중 · 다음 할 일 → 할 일 화면 · 확정」 `2829:6848`, -840).
 * 옛 서류 체크리스트(10) 화면을 탭 안으로 옮겼다. 그 단계 서류만 보이고, 필수 서류는 묶음 없이 한 목록
 * (마이데이터로 대체한 서류는 맨 아래), 해당자 서류는 「해당하는 경우 제출 · n개」를 펼치면 조건별로 보인다.
 * 체크는 서류 × 사람(B16)으로 저장하고, 「제출했어요」 뒤에는 읽기 전용이다.
 */
export function DocumentChecklistPanel({ applicationId, onToast }: DocumentChecklistPanelProps) {
  const [isConditionalOpen, setIsConditionalOpen] = useState(false);
  const isReduceMotion = useReduceMotion();
  // 개발용: mock 모드에서 저장 실패를 본다.
  const [isMockSaveFailure, setIsMockSaveFailure] = useState(false);

  const { documentsQuery, progressQuery, detailQuery, nextTasksQuery } =
    useDocumentChecklist(applicationId);
  const documents = getRequestState(documentsQuery);
  const saveMutation = useDocumentCheckSave(applicationId, {
    isMockSaveFailure,
    onSaveFailed: () => onToast('저장하지 못했어요. 체크를 되돌렸어요.'),
  });

  const data = documents.data;
  const stage = data?.currentStage ?? null;
  const isSubmitted =
    stage !== null &&
    (detailQuery.data?.submissions ?? []).some((record) => record.stage === stage);
  const today = nextTasksQuery.data ? getAsOfDate(nextTasksQuery.data.asOf) : getTodayDateKey();

  function openDocumentDetail(document: ApplicationDocument) {
    router.push({
      pathname: '/applications/[applicationId]/documents/[requirementId]',
      params: { applicationId, requirementId: document.requirementId },
    });
  }

  // 「해당하는 경우 제출」: 그 자리에서 높이가 늘고 준다(주석 ③ 220ms). 웹은 LayoutAnimation이 없어 바로 바뀐다.
  function toggleConditional() {
    if (!isReduceMotion) {
      LayoutAnimation.configureNext({
        duration: EXPAND_DURATION,
        update: { type: LayoutAnimation.Types.easeInEaseOut },
      });
    }
    setIsConditionalOpen((value) => !value);
  }

  // 체크 칸: 모두 준비면 준비 전으로, 아니면 준비 완료로 한 번에 바꾼다.
  function handleCheckPress(document: ApplicationDocument) {
    const { isChecked } = summarizeDocument(document);
    saveMutation.mutate({
      document,
      targetKeys: document.targets.map((target) => target.targetKey),
      state: isChecked ? 'UNPREPARED' : 'PREPARED',
    });
  }

  if (documents.error) {
    return <ErrorState error={documents.error} onRetryPress={documents.reload} />;
  }
  if (!data) {
    return <ActivityIndicator color={colors.textAccent} style={styles.loading} />;
  }
  if (data.documentInfo === 'MISSING') {
    return (
      <EmptyState
        message="제출서류를 확인하지 못했어요"
        description="공고문에서 서류 목록을 찾지 못했어요. 원문에서 직접 확인해 주세요."
        actions={
          data.sourceUrl
            ? [{ label: '공고 원문 보기', onPress: () => Linking.openURL(data.sourceUrl ?? '') }]
            : []
        }
      />
    );
  }

  // 제출 뒤에는 필수 서류를 모두 체크한 모양으로 잠가 보인다.
  const groups = isSubmitted ? fillSubmittedDocuments(data.groups) : data.groups;
  const { requiredGroups, conditionalDocuments } = splitDocumentsByDecision(groups);
  const requiredDocuments = sortDocumentsForList(flattenDocuments(requiredGroups));
  const total = countProgress(flattenDocuments(groups));
  const conditionGroups = groupConditionalDocuments(conditionalDocuments, data.myConditionGroups);
  const deadline = progressQuery.data?.deadline ?? null;
  const daysLeft =
    deadline?.dateStatus === 'FIXED' && deadline.date ? getDayDiff(today, deadline.date) : null;
  // 요약의 「제출 마감 10.30 (금) · 청약플러스 온라인 제출」. 제출 방법은 B17 서류 제출 행동의 방법 원문이다.
  const submitMethod =
    data.currentStage === 'REVIEW'
      ? (nextTasksQuery.data?.tasks.find((task) => task.actionKind === 'DOC_SUBMIT')?.methodText ??
        null)
      : null;

  function renderRow(document: ApplicationDocument) {
    return (
      <DocumentRow
        key={document.requirementId}
        document={document}
        isReadOnly={isSubmitted}
        onCheckPress={() => handleCheckPress(document)}
        onDetailPress={() => openDocumentDetail(document)}
      />
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.summary}>
        <View style={styles.summaryHead}>
          <Text style={styles.summaryTitle}>
            서류 준비{' '}
            <Text style={styles.summaryCount}>{`${total.prepared} / ${total.total}`}</Text>
          </Text>
          {isSubmitted ? (
            <View style={[styles.chip, styles.doneChip]}>
              <Text style={[styles.chipLabel, styles.doneChipLabel]}>제출함</Text>
            </View>
          ) : (
            daysLeft !== null &&
            daysLeft >= 0 && (
              <View style={[styles.chip, styles.dueChip]}>
                <Text style={[styles.chipLabel, styles.dueChipLabel]}>
                  {daysLeft === 0 ? '마감 D-day' : `마감 D-${daysLeft}`}
                </Text>
              </View>
            )
          )}
        </View>
        <ProgressBar ratio={total.total > 0 ? total.prepared / total.total : 0} />
        {isSubmitted ? (
          <Text style={styles.summaryNote}>
            제출했다고 기록했어요. 이제 이 단계 체크는 바꿀 수 없어요.
          </Text>
        ) : (
          deadline?.date && (
            <Text style={styles.summaryNote} numberOfLines={1}>
              {[
                `${DEADLINE_LABELS[data.currentStage]} ${formatMonthDotDayWeekday(deadline.date)}${deadline.time ? ` ${deadline.time}` : ''}`,
                submitMethod,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          )
        )}
        {data.totalCount === 0 && (
          <Text style={styles.summaryNote}>지금 단계에 낼 서류가 없어요.</Text>
        )}
      </View>

      {data.trackNeeded && (
        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>신청 구분을 고르지 않아 공통 서류만 보여요</Text>
        </View>
      )}

      {requiredDocuments.length > 0 && (
        <View style={styles.list}>{requiredDocuments.map(renderRow)}</View>
      )}

      {conditionalDocuments.length > 0 && (
        <View style={styles.conditional}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: isConditionalOpen }}
            accessibilityLabel={`해당하는 경우 제출 ${conditionalDocuments.length}개, ${isConditionalOpen ? '접기' : '펼치기'}`}
            onPress={toggleConditional}
            style={styles.conditionalHead}
          >
            <Text style={styles.conditionalTitle}>
              {`해당하는 경우 제출 · ${conditionalDocuments.length}개`}
            </Text>
            <Chevron isOpen={isConditionalOpen} />
          </Pressable>
          {isConditionalOpen && (
            <View style={styles.conditionalBody}>
              {/* 높이가 다 늘어난 뒤 묶음마다 40ms 간격으로 페이드 인(주석 ③). */}
              {conditionGroups.map((group, index) => (
                <FadeInView
                  key={group.label}
                  isLifted={false}
                  delay={EXPAND_DURATION + index * GROUP_STAGGER}
                  style={styles.conditionGroup}
                >
                  <Text style={styles.conditionGroupTitle}>
                    {`${group.label} · ${group.documents.length}`}
                  </Text>
                  {group.documents.map(renderRow)}
                </FadeInView>
              ))}
            </View>
          )}
        </View>
      )}

      {isMockApi && __DEV__ && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setIsMockSaveFailure((value) => !value)}
          style={styles.mockToggle}
        >
          <Text style={styles.mockToggleLabel}>
            {isMockSaveFailure ? '개발용 · 저장 정상으로' : '개발용 · 저장 실패 보기'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

interface DocumentRowProps {
  document: ApplicationDocument;
  isReadOnly: boolean;
  onCheckPress: () => void;
  /** 서류 이름을 누르면 서류 상세(10-1)로 간다 */
  onDetailPress: () => void;
}

/**
 * 서류 한 줄. 체크 칸은 두 줄 글자의 세로 가운데, 줄 사이는 선 없이 여백으로 나눈다(11/16).
 * 준비 전·완료 칩은 두지 않고, 마이데이터로 대체한 서류만 칩을 단다.
 * 여러 사람이 다르게 준비했으면 줄 아래에 사람별로 펼친다.
 */
function DocumentRow({ document, isReadOnly, onCheckPress, onDetailPress }: DocumentRowProps) {
  const summary = summarizeDocument(document);
  const subText = getDocumentSubText(document);
  const copiesLabel = getCopiesLabel(document.copies);
  const isReplaced = summary.commonState === 'REPLACED_BY_MYMY';

  return (
    <View style={isReadOnly && styles.rowLocked}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={`${document.name} 준비`}
          accessibilityState={{ checked: summary.isChecked, disabled: isReadOnly }}
          disabled={isReadOnly}
          hitSlop={spacing[8]}
          onPress={onCheckPress}
        >
          <PoppingCheckbox isChecked={summary.isChecked} />
        </Pressable>
        <View style={styles.rowTexts}>
          <Text
            accessibilityRole="link"
            accessibilityHint="서류 상세로 이동"
            onPress={onDetailPress}
            style={styles.rowName}
          >
            {document.name}
            {copiesLabel && <Text style={styles.rowCopies}>{`  ${copiesLabel}`}</Text>}
          </Text>
          {subText && <Text style={styles.rowSub}>{subText}</Text>}
        </View>
        {isReplaced && (
          // 서류 상세에서 대체하고 돌아오면 칩이 페이드로 들어온다(마이데이터 주석).
          <FadeInView isLifted={false} style={[styles.chip, styles.myMyChip]}>
            <Text style={[styles.chipLabel, styles.myMyChipLabel]}>
              {DOCUMENT_STATE_LABELS.REPLACED_BY_MYMY}
            </Text>
          </FadeInView>
        )}
      </View>
      {summary.needsReconfirmation && !summary.isSplit && (
        <Text style={styles.reconfirm}>공고가 정정됐어요. 기준이 바뀌었는지 확인해 주세요.</Text>
      )}
      {summary.isSplit && (
        <View style={styles.people}>
          {document.targets.map((target) => (
            <TargetLine key={target.targetKey} target={target} />
          ))}
        </View>
      )}
    </View>
  );
}

/** 사람 한 줄. */
function TargetLine({ target }: { target: DocumentTarget }) {
  return (
    <View style={styles.person}>
      <Text style={styles.personName}>{target.label}</Text>
      <Text style={styles.personState}>
        {target.needsReconfirmation ? '다시 확인' : DOCUMENT_STATE_LABELS[target.state]}
      </Text>
    </View>
  );
}

/** 체크하면 칸이 0.9에서 1로 살짝 커진다(주석 ②). 「동작 줄이기」면 그대로. */
function PoppingCheckbox({ isChecked }: { isChecked: boolean }) {
  const isReduceMotion = useReduceMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const previous = useRef(isChecked);
  useEffect(() => {
    if (previous.current === isChecked) {
      return;
    }
    previous.current = isChecked;
    if (!isChecked || isReduceMotion) {
      return;
    }
    scale.setValue(0.9);
    Animated.timing(scale, {
      toValue: 1,
      duration: CHECK_POP_DURATION,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [isChecked, isReduceMotion, scale]);
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Checkbox isChecked={isChecked} />
    </Animated.View>
  );
}

/** 요약 막대. 비율이 바뀌면 250ms에 걸쳐 늘거나 준다(주석 ②). */
function ProgressBar({ ratio }: { ratio: number }) {
  const isReduceMotion = useReduceMotion();
  const [value] = useState(() => new Animated.Value(ratio));
  useEffect(() => {
    if (isReduceMotion) {
      value.setValue(ratio);
      return;
    }
    Animated.timing(value, {
      toValue: ratio,
      duration: BAR_DURATION,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [ratio, isReduceMotion, value]);
  const width = value.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.bar, { width }]} />
    </View>
  );
}

/** 펼치기 화살표. 공통 아이콘 chevron-down을 180° 돌려 접기를 보인다(주석 ③). */
function Chevron({ isOpen }: { isOpen: boolean }) {
  const isReduceMotion = useReduceMotion();
  const [value] = useState(() => new Animated.Value(isOpen ? 1 : 0));
  useEffect(() => {
    if (isReduceMotion) {
      value.setValue(isOpen ? 1 : 0);
      return;
    }
    Animated.timing(value, {
      toValue: isOpen ? 1 : 0,
      duration: CHEVRON_DURATION,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [isOpen, isReduceMotion, value]);
  const rotate = value.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  return (
    <Animated.View style={{ transform: [{ rotate }] }}>
      <Icon name="chevron-down" size={18} color={colors.iconInactive} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[16],
  },
  loading: {
    paddingVertical: spacing[40],
  },
  summary: {
    gap: fineSpacing[10],
    padding: spacing[16],
    borderRadius: radius[16],
    backgroundColor: colors.bgSubtle,
  },
  summaryHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  summaryCount: {
    color: colors.textAccent,
  },
  track: {
    height: fineSpacing[6],
    borderRadius: radius.full,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    borderRadius: radius.full,
    backgroundColor: colors.textAccent,
  },
  summaryNote: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  notice: {
    paddingVertical: spacing[12],
    paddingHorizontal: fineSpacing[14],
    borderRadius: radius[12],
    backgroundColor: colors.bgInfo,
  },
  noticeTitle: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  // 묶음 테두리·줄 구분선 없이 여백으로만 나눈다(11/16).
  list: {
    gap: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: spacing[8],
  },
  // 제출 뒤 잠긴 줄: 흐리게 해 바꿀 수 없음을 보인다
  rowLocked: {
    opacity: 0.55,
  },
  rowTexts: {
    flex: 1,
    gap: fineSpacing[3],
  },
  rowName: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  rowSub: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  rowCopies: {
    ...textStyles.body16Bold,
    color: colors.textSecondary,
  },
  chip: {
    paddingVertical: fineSpacing[3],
    paddingHorizontal: spacing[8],
    borderRadius: radius.full,
  },
  chipLabel: {
    ...textStyles.caption11Bold,
    color: colors.textSecondary,
  },
  doneChip: {
    backgroundColor: colors.statusSuccessBg,
  },
  doneChipLabel: {
    color: colors.statusSuccess,
  },
  myMyChip: {
    backgroundColor: colors.bgInfo,
  },
  myMyChipLabel: {
    color: colors.textAccent,
  },
  dueChip: {
    backgroundColor: colors.statusErrorBg,
  },
  dueChipLabel: {
    color: colors.statusError,
  },
  reconfirm: {
    ...textStyles.caption12Regular,
    paddingBottom: spacing[8],
    paddingLeft: sizes.checkbox + spacing[12],
    color: colors.statusError,
  },
  people: {
    gap: spacing[8],
    paddingBottom: spacing[8],
    paddingLeft: sizes.checkbox + spacing[12],
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
  },
  personName: {
    ...textStyles.caption12Medium,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  personState: {
    ...textStyles.caption12Bold,
    color: colors.textSecondary,
  },
  // 「해당하는 경우 제출」 한 칸: 연회색 바탕 하나에 머리와 펼친 내용을 담는다(흰 목록 바탕 없음).
  conditional: {
    paddingHorizontal: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  conditionalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: fineSpacing[14],
  },
  conditionalTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  conditionalBody: {
    gap: spacing[12],
    paddingBottom: spacing[12],
  },
  conditionGroup: {
    gap: spacing[4],
  },
  // Figma 「한부모가족이면 · 1」 14 Bold 기본 글자색
  conditionGroupTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  mockToggle: {
    alignSelf: 'center',
    paddingVertical: spacing[8],
    paddingHorizontal: spacing[12],
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    borderRadius: radius[12],
  },
  mockToggleLabel: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
});
