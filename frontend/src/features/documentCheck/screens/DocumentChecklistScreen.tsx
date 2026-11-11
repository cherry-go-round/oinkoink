import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { isMockApi } from '@/api/config';
import { getRequestState } from '@/api/queryState';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Toast } from '@/components/Toast';
import { TopBar } from '@/components/TopBar';
import { Icon } from '@/components/Icon';
import { LinkLabel } from '@/components/LinkLabel';
import { getAsOfDate } from '@/features/announcements/receipt';
import { getHousingApplicationDetail, getNextTasks } from '@/features/application/api';
import { useReviewSubmission } from '@/features/application/hooks/useApplicationDetail';
import { applicationKeys } from '@/features/application/queryKeys';
import { EvidenceSheet } from '@/features/evidence/components/EvidenceSheet';
import { getDocumentRouteParams } from '@/features/evidence/routeParams';
import type { EvidenceItem, EvidenceSubject } from '@/features/evidence/types';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { formatMonthDotDayWeekday, getDayDiff, type DateKey } from '@/utils/date';

import { getDocumentProgress, listApplicationDocuments, saveDocumentCheck } from '../api';
import {
  countProgress,
  DOCUMENT_STATE_LABELS,
  flattenDocuments,
  getCopiesLabel,
  getDocumentSubText,
  getGroupLabel,
  groupConditionalDocuments,
  replaceTargetStates,
  splitDocumentsByDecision,
  summarizeDocument,
} from '../checklist';
import { DocumentPreviewSection } from '../components/DocumentPreviewSection';
import { DocumentStateSheet } from '../components/DocumentStateSheet';
import { documentCheckKeys } from '../queryKeys';
import type {
  ApplicationDocument,
  ApplicationDocumentsResponse,
  DocumentCheckState,
  DocumentStage,
  DocumentTarget,
} from '../types';

const DEADLINE_LABELS: Record<DocumentStage, string> = {
  APPLY: '접수 마감',
  REVIEW: '제출 마감',
  CONTRACT: '계약',
  AFTER_HOUSING: '마감',
};

/**
 * 「해당하면 내는 서류」에서 내 묶음(B20 `myConditionGroups`)이 없을 때 처음부터 펼쳐 두는 묶음 수.
 * 내 묶음이 있으면 내 묶음만 펼친다. 나머지는 소제목만 보인다(-642).
 */
const OPEN_CONDITION_GROUP_COUNT = 2;

/** 기기 날짜. 서버 기준 시각(B17 asOf)이 없을 때만 쓴다. */
function getDeviceToday(): DateKey {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

interface DocumentChecklistScreenProps {
  applicationId: string;
}

/**
 * 서류 체크(10·10-2, Figma 07 `PRE-02·03·05 서류 체크리스트·상세 · 확정`).
 * B20 목록의 필수 서류는 출처별 묶음으로, 해당자 서류는 그 아래 「해당하면 내는 서류」로 보인다(-638).
 * 체크는 서류 × 사람(B16)으로 저장한다. 진행률은 같은 대상(B22와 같음)을 화면에서 세어 저장 즉시 바뀌게 하고,
 * 제출 마감은 B22를 쓴다. 「제출했어요」 뒤에는 읽기 전용이다.
 */
export function DocumentChecklistScreen({ applicationId }: DocumentChecklistScreenProps) {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  // 사용자가 직접 펼치거나 접은 대상 유형 묶음. 기본 펼침(isOpenByDefault)을 뒤집는다
  const [toggledConditionGroups, setToggledConditionGroups] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const [sheetRequirementId, setSheetRequirementId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  // 개발용: mock 모드에서 저장 실패를 본다.
  const [isMockSaveFailure, setIsMockSaveFailure] = useState(false);
  const [evidenceSubject, setEvidenceSubject] = useState<EvidenceSubject | null>(null);
  const [isEvidenceSheetHidden, setIsEvidenceSheetHidden] = useState(false);

  // 원문 뷰어에서 돌아오면 근거 시트를 다시 보인다(공고 상세와 같다).
  useFocusEffect(
    useCallback(() => {
      setIsEvidenceSheetHidden(false);
    }, []),
  );

  const listKey = documentCheckKeys.list(applicationId);
  const documentsQuery = useQuery({
    queryKey: listKey,
    queryFn: () => listApplicationDocuments(applicationId),
  });
  const documents = getRequestState(documentsQuery);
  // 다음 단계 서류 미리 보기(10-3, -212). B20을 `nextStage`로 한 번 더 부른다. 실패하면 섹션만 숨긴다.
  const nextStage =
    documentsQuery.data?.documentInfo === 'AVAILABLE' ? documentsQuery.data.nextStage : null;
  const previewQuery = useQuery({
    queryKey: documentCheckKeys.preview(applicationId, nextStage ?? 'APPLY'),
    queryFn: () => listApplicationDocuments(applicationId, nextStage ?? undefined),
    enabled: nextStage !== null,
  });
  const progressQuery = useQuery({
    queryKey: documentCheckKeys.progress(applicationId),
    queryFn: () => getDocumentProgress(applicationId),
  });
  const detailQuery = useQuery({
    queryKey: applicationKeys.detail(applicationId),
    queryFn: () => getHousingApplicationDetail(applicationId),
  });
  const nextTasksQuery = useQuery({
    queryKey: applicationKeys.nextTasks(applicationId),
    queryFn: () => getNextTasks(applicationId),
  });
  const submission = useReviewSubmission(applicationId);

  const saveMutation = useMutation({
    mutationFn: async ({
      document,
      targetKeys,
      state,
    }: {
      document: ApplicationDocument;
      targetKeys: string[];
      state: DocumentCheckState;
    }) => {
      if (isMockApi && isMockSaveFailure) {
        throw new ApiError(500, 'INTERNAL_ERROR', '개발용 저장 실패');
      }
      for (const targetKey of targetKeys) {
        await saveDocumentCheck(applicationId, {
          requirementId: document.requirementId,
          stage: document.stage,
          targetKey,
          state,
          issuedOn: null,
        });
      }
    },
    // 화면에 먼저 반영하고, 실패하면 되돌린다(Figma 「10 서류 체크 · 저장 실패」).
    onMutate: async ({ document, targetKeys, state }) => {
      await queryClient.cancelQueries({ queryKey: listKey });
      const previous = queryClient.getQueryData<ApplicationDocumentsResponse>(listKey);
      if (previous) {
        queryClient.setQueryData(
          listKey,
          replaceTargetStates(previous, document.requirementId, targetKeys, state),
        );
      }
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(listKey, context.previous);
      }
      setToastMessage('저장하지 못했어요. 체크를 되돌렸어요.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: documentCheckKeys.all });
      queryClient.invalidateQueries({ queryKey: applicationKeys.nextTasks(applicationId) });
      queryClient.invalidateQueries({ queryKey: ['application', 'list'] });
    },
  });

  const data = documents.data;
  const stage = data?.currentStage ?? null;
  const isSubmitted =
    stage !== null &&
    (detailQuery.data?.submissions ?? []).some((record) => record.stage === stage);
  const canSubmit = stage === 'REVIEW';
  const today = nextTasksQuery.data ? getAsOfDate(nextTasksQuery.data.asOf) : getDeviceToday();
  const sheetDocument =
    sheetRequirementId === null
      ? null
      : (data?.groups
          .flatMap((group) => group.documents)
          .find((document) => document.requirementId === sheetRequirementId) ?? null);

  const noticeId = detailQuery.data?.noticeId ?? null;

  // 서류 근거(A8 DOCUMENT_REQUIREMENT, -334). 공고 연결 기록이고 근거 조항이 있는 서류만 연다.
  function getEvidencePressHandler(document: ApplicationDocument): (() => void) | null {
    if (noticeId === null || document.evidenceClauseIds.length === 0) {
      return null;
    }
    return () =>
      setEvidenceSubject({
        subjectType: 'DOCUMENT_REQUIREMENT',
        subjectId: document.requirementId,
        title: document.name,
        result: null,
        assessmentId: null,
        noticeId,
      });
  }

  function handleEvidenceDocumentOpen(subject: EvidenceSubject, item: EvidenceItem) {
    setIsEvidenceSheetHidden(true);
    router.push({
      pathname: '/documents/[documentId]',
      params: { ...getDocumentRouteParams(subject, item) },
    });
  }

  function openDocumentDetail(document: ApplicationDocument) {
    router.push({
      pathname: '/applications/[applicationId]/documents/[requirementId]',
      params: { applicationId, requirementId: document.requirementId },
    });
  }

  function toggleConditionGroup(label: string) {
    setToggledConditionGroups((current) => {
      const next = new Set(current);
      if (next.has(label)) {
        next.delete(label);
      } else {
        next.add(label);
      }
      return next;
    });
  }

  function save(document: ApplicationDocument, targetKeys: string[], state: DocumentCheckState) {
    saveMutation.mutate({ document, targetKeys, state });
  }

  // 체크 칸: 모두 준비면 준비 전으로, 아니면 준비 완료로 한 번에 바꾼다.
  function handleCheckPress(document: ApplicationDocument) {
    const { isChecked } = summarizeDocument(document);
    save(
      document,
      document.targets.map((target) => target.targetKey),
      isChecked ? 'UNPREPARED' : 'PREPARED',
    );
  }

  function renderBody() {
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
    const { requiredGroups, conditionalDocuments } = splitDocumentsByDecision(data.groups);
    const total = countProgress(flattenDocuments(data.groups));
    const conditionGroups = groupConditionalDocuments(conditionalDocuments, data.myConditionGroups);
    const hasMyGroup = conditionGroups.some((group) => group.isMine);
    const deadline = progressQuery.data?.deadline ?? null;
    const daysLeft =
      deadline?.dateStatus === 'FIXED' && deadline.date ? getDayDiff(today, deadline.date) : null;

    return (
      <>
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
          <View style={styles.track}>
            <View
              style={[
                styles.bar,
                { width: `${total.total > 0 ? (total.prepared / total.total) * 100 : 0}%` },
              ]}
            />
          </View>
          {isSubmitted ? (
            <Text style={styles.summaryNote}>
              제출했다고 기록했어요. 이제 이 단계 체크는 바꿀 수 없어요.
            </Text>
          ) : (
            deadline?.date && (
              <Text style={styles.summaryNote}>
                {`${DEADLINE_LABELS[data.currentStage]} ${formatMonthDotDayWeekday(deadline.date)}${deadline.time ? ` ${deadline.time}` : ''}`}
              </Text>
            )
          )}
          {conditionalDocuments.length > 0 && (
            <Text style={styles.summaryNote}>
              모두 내는 서류만 세요. 해당하는 서류는 체크하면 더해져요.
            </Text>
          )}
          {data.totalCount === 0 && (
            <Text style={styles.summaryNote}>
              지금 단계에 낼 서류가 없어요. 다음 단계 서류를 미리 볼 수 있어요.
            </Text>
          )}
        </View>

        {data.trackNeeded && (
          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>신청 구분을 고르지 않아 공통 서류만 보여요</Text>
            <Pressable
              accessibilityRole="link"
              onPress={() =>
                router.push({
                  pathname: '/applications/[applicationId]',
                  params: { applicationId },
                })
              }
            >
              <LinkLabel label="신청 구분 고르기" style={styles.noticeLink} />
            </Pressable>
          </View>
        )}

        {requiredGroups.map((group) => {
          const groupProgress = countProgress(group.documents);
          return (
            <View key={group.acquireType} style={styles.group}>
              <View style={styles.groupHead}>
                <Text style={styles.groupTitle}>{getGroupLabel(group.acquireType)}</Text>
                <Text style={styles.groupCount}>
                  {`${groupProgress.prepared}/${groupProgress.total}`}
                </Text>
              </View>
              <View style={styles.list}>
                {group.documents.map((document, index) => (
                  <DocumentRow
                    key={document.requirementId}
                    document={document}
                    isFirst={index === 0}
                    isReadOnly={isSubmitted}
                    onCheckPress={() => handleCheckPress(document)}
                    onStatePress={() => setSheetRequirementId(document.requirementId)}
                    onEvidencePress={getEvidencePressHandler(document)}
                    onDetailPress={() => openDocumentDetail(document)}
                  />
                ))}
              </View>
            </View>
          );
        })}

        {conditionalDocuments.length > 0 && (
          <View style={styles.group}>
            <View style={styles.conditionalHead}>
              <View style={styles.groupHead}>
                <Text style={styles.groupTitle}>해당하면 내는 서류</Text>
                <Text style={styles.groupCount}>{conditionalDocuments.length}</Text>
              </View>
              <Text style={styles.summaryNote}>
                내 경우에 해당하는 묶음의 서류만 내요. 해당하면 체크해 주세요.
              </Text>
            </View>
            {conditionGroups.map((group, groupIndex) => {
              const isOpenByDefault = hasMyGroup
                ? group.isMine
                : groupIndex < OPEN_CONDITION_GROUP_COUNT;
              const isOpen = isOpenByDefault !== toggledConditionGroups.has(group.label);
              return (
                <View key={group.label} style={styles.conditionGroup}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                    onPress={() => toggleConditionGroup(group.label)}
                    style={styles.conditionGroupHead}
                  >
                    <View style={styles.conditionGroupTitleRow}>
                      <Text style={styles.conditionGroupTitle}>
                        {group.label}{' '}
                        <Text style={styles.groupCount}>{group.documents.length}</Text>
                      </Text>
                      {group.isMine && (
                        <View style={[styles.chip, styles.myMyChip]}>
                          <Text style={[styles.chipLabel, styles.myMyChipLabel]}>내 신청 유형</Text>
                        </View>
                      )}
                    </View>
                    <LinkLabel
                      label={isOpen ? '접기' : '펼치기'}
                      style={styles.expandLabel}
                      hasArrow={!isOpen}
                    />
                  </Pressable>
                  {isOpen && (
                    <View style={styles.list}>
                      {group.documents.map((document, index) => (
                        <DocumentRow
                          key={document.requirementId}
                          document={document}
                          isFirst={index === 0}
                          isReadOnly={isSubmitted}
                          onCheckPress={() => handleCheckPress(document)}
                          onStatePress={() => setSheetRequirementId(document.requirementId)}
                          onEvidencePress={getEvidencePressHandler(document)}
                          onDetailPress={() => openDocumentDetail(document)}
                        />
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {nextStage !== null && previewQuery.data && (
          <DocumentPreviewSection
            key={nextStage}
            preview={previewQuery.data}
            onDetailPress={openDocumentDetail}
          />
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
      </>
    );
  }

  const showsFooter = data?.documentInfo === 'AVAILABLE' && canSubmit;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <TopBar title="서류 체크" onBackPress={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>{renderBody()}</ScrollView>
      {showsFooter && (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing[16] }]}>
          {isSubmitted ? (
            <Button
              label="제출 취소"
              variant="light"
              isDisabled={submission.isSaving}
              onPress={submission.cancel}
            />
          ) : (
            <Button
              label="제출했어요"
              isDisabled={submission.isSaving}
              onPress={submission.submit}
            />
          )}
        </View>
      )}
      {sheetDocument && (
        <DocumentStateSheet
          document={sheetDocument}
          onSelect={(targetKeys, state) => save(sheetDocument, targetKeys, state)}
          onClose={() => setSheetRequirementId(null)}
        />
      )}
      {evidenceSubject && !isEvidenceSheetHidden && (
        <EvidenceSheet
          key={evidenceSubject.subjectId}
          subject={evidenceSubject}
          onOpenDocument={(item) => handleEvidenceDocumentOpen(evidenceSubject, item)}
          onClose={() => setEvidenceSubject(null)}
        />
      )}
      {toastMessage && (
        <Toast
          message={toastMessage}
          bottomOffset={
            (showsFooter ? sizes.buttonLarge + spacing[32] : spacing[16]) + insets.bottom
          }
          onHide={() => setToastMessage(null)}
        />
      )}
    </View>
  );
}

interface DocumentRowProps {
  document: ApplicationDocument;
  isFirst: boolean;
  isReadOnly: boolean;
  onCheckPress: () => void;
  onStatePress: () => void;
  /** 「공고문에서 보기 ›」. 근거가 없거나 공고가 없는 기록이면 null이라 링크를 두지 않는다 */
  onEvidencePress: (() => void) | null;
  /** 서류 이름을 누르면 서류 상세(10-1)로 간다 */
  onDetailPress: () => void;
}

/**
 * 서류 한 줄. 여러 사람이 다르게 준비했으면 줄 아래에 사람별로 펼친다. 해당자 서류는 이름을 한 단계 가볍게 쓴다.
 * 대상은 묶음 소제목이 말하므로 줄에는 준비 상태 칩만 둔다(-642).
 */
function DocumentRow({
  document,
  isFirst,
  isReadOnly,
  onCheckPress,
  onStatePress,
  onEvidencePress,
  onDetailPress,
}: DocumentRowProps) {
  const summary = summarizeDocument(document);
  const subText = getDocumentSubText(document);
  const copiesLabel = getCopiesLabel(document.copies);
  const isConditional = document.decision === 'CONDITIONAL';
  const chip = getRowChip(summary);

  return (
    <View style={!isFirst && styles.rowDivider}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={`${document.name} 준비`}
          accessibilityState={{ checked: summary.isChecked, disabled: isReadOnly }}
          disabled={isReadOnly}
          hitSlop={spacing[8]}
          onPress={onCheckPress}
          style={[styles.checkbox, summary.isChecked && styles.checkboxChecked]}
        >
          {summary.isChecked && <Icon name="check" size={16} color={colors.textInverse} />}
        </Pressable>
        <View style={styles.rowTexts}>
          <Text
            accessibilityRole="link"
            accessibilityHint="서류 상세로 이동"
            onPress={onDetailPress}
            style={[styles.rowName, isConditional && styles.conditionalName]}
          >
            {document.name}
            {copiesLabel && <Text style={styles.rowCopies}>{`  ${copiesLabel}`}</Text>}
          </Text>
          {subText && <Text style={styles.rowSub}>{subText}</Text>}
          {onEvidencePress && (
            <Pressable accessibilityRole="link" hitSlop={spacing[8]} onPress={onEvidencePress}>
              <LinkLabel label="공고문에서 보기" style={styles.evidenceLink} />
            </Pressable>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${document.name} 준비 상태 고르기`}
          disabled={isReadOnly}
          hitSlop={spacing[8]}
          onPress={onStatePress}
          style={[styles.chip, chip.style]}
        >
          <Text style={[styles.chipLabel, chip.labelStyle]}>{chip.label}</Text>
        </Pressable>
      </View>
      {summary.needsReconfirmation && !summary.isSplit && (
        <Text style={styles.reconfirm}>공고가 정정됐어요. 기준이 바뀌었는지 확인해 주세요.</Text>
      )}
      {document.checkQuestion && (
        <View style={styles.question}>
          <Text style={styles.questionText}>{document.checkQuestion}</Text>
        </View>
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
  const chip = getStateChip(target.state, target.needsReconfirmation);
  return (
    <View style={styles.person}>
      <Text style={styles.personName}>{target.label}</Text>
      <View style={[styles.chip, chip.style]}>
        <Text style={[styles.chipLabel, chip.labelStyle]}>{chip.label}</Text>
      </View>
    </View>
  );
}

function getStateChip(state: DocumentCheckState, needsReconfirmation: boolean) {
  if (needsReconfirmation) {
    return { label: '다시 확인', style: styles.dueChip, labelStyle: styles.dueChipLabel };
  }
  if (state === 'PREPARED') {
    return {
      label: DOCUMENT_STATE_LABELS.PREPARED,
      style: styles.doneChip,
      labelStyle: styles.doneChipLabel,
    };
  }
  if (state === 'REPLACED_BY_MYMY') {
    return {
      label: DOCUMENT_STATE_LABELS.REPLACED_BY_MYMY,
      style: styles.myMyChip,
      labelStyle: styles.myMyChipLabel,
    };
  }
  return { label: DOCUMENT_STATE_LABELS.UNPREPARED, style: styles.todoChip, labelStyle: null };
}

function getRowChip(summary: ReturnType<typeof summarizeDocument>) {
  if (summary.isSplit) {
    return {
      label: `${summary.prepared}/${summary.total} 준비`,
      style: styles.todoChip,
      labelStyle: null,
    };
  }
  return getStateChip(summary.commonState ?? 'UNPREPARED', summary.needsReconfirmation);
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    gap: spacing[16],
    paddingTop: spacing[8],
    paddingHorizontal: spacing[20],
    paddingBottom: spacing[24],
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
    gap: spacing[4],
    paddingVertical: spacing[12],
    paddingHorizontal: fineSpacing[14],
    borderRadius: radius[12],
    backgroundColor: colors.bgInfo,
  },
  noticeTitle: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  noticeLink: {
    ...textStyles.caption12Medium,
    color: colors.textAccent,
  },
  group: {
    gap: spacing[8],
  },
  groupHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  groupTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  groupCount: {
    ...textStyles.caption12Bold,
    color: colors.textSecondary,
  },
  list: {
    paddingHorizontal: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[12],
    paddingVertical: fineSpacing[14],
  },
  checkbox: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.checkbox,
    height: sizes.checkbox,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius[6],
    backgroundColor: colors.surface,
  },
  checkboxChecked: {
    borderColor: colors.textAccent,
    backgroundColor: colors.textAccent,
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
  conditionalName: {
    ...textStyles.body16Medium,
  },
  rowCopies: {
    ...textStyles.body16Bold,
    color: colors.textSecondary,
  },
  evidenceLink: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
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
  todoChip: {
    backgroundColor: colors.bgSubtle,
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
    marginTop: -fineSpacing[6],
    paddingBottom: fineSpacing[14],
    paddingLeft: sizes.checkbox + spacing[12],
    color: colors.statusError,
  },
  question: {
    marginBottom: fineSpacing[14],
    marginLeft: sizes.checkbox + spacing[12],
    padding: spacing[12],
    borderRadius: radius[12],
    backgroundColor: colors.bgInfo,
  },
  questionText: {
    ...textStyles.caption12Medium,
    color: colors.textPrimary,
  },
  people: {
    gap: spacing[8],
    paddingBottom: fineSpacing[14],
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
  conditionalHead: {
    gap: fineSpacing[2],
    paddingTop: spacing[4],
  },
  conditionGroup: {
    gap: spacing[8],
  },
  conditionGroupHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: fineSpacing[10],
    paddingHorizontal: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  conditionGroupTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  conditionGroupTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  expandLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  footer: {
    paddingTop: spacing[12],
    paddingHorizontal: spacing[20],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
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
