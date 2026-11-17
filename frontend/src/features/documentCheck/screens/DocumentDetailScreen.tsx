import { router } from 'expo-router';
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

import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { TopBar } from '@/components/TopBar';
import { LinkLabel } from '@/components/LinkLabel';
import { useEvidenceOpener } from '@/features/evidence/hooks/useEvidenceOpener';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getCopiesLabel, getGroupLabel, summarizeDocument } from '../checklist';
import {
  getDetailRows,
  getFillRuleItems,
  getFormDetailRows,
  isFormDocument,
  type DetailRow,
} from '../documentDetail';
import { useStageDocuments } from '../hooks/useApplicationDocuments';
import { useDocumentDetail } from '../hooks/useDocumentDetail';
import { usePrepareDocument } from '../hooks/usePrepareDocument';
import { DOCUMENT_STAGE_LABELS } from '../labels';
import type { ApplicationDocument } from '../types';

interface DocumentDetailScreenProps {
  applicationId: string;
  requirementId: string;
}

/** 대상·부수 줄. 예: '본인·부모 1·부모 2 · 3부'. 한 사람만 내면 부수만. */
function getTargetLine(document: ApplicationDocument | null): string | null {
  if (!document) {
    return null;
  }
  const targets =
    document.targets.length > 1 ? document.targets.map((target) => target.label).join('·') : null;
  const parts = [targets, getCopiesLabel(document.copies)].filter(
    (part): part is string => part !== null,
  );
  return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * 서류 상세 10-1a·10-1b(Figma 07 `1642:1739`·`1721:3759`·`1642:1766`).
 * B21은 공고에 적힌 값만 내린다. 그 값은 「공고 기준」, 서류 사전 값은 「일반 안내」로 칩을 붙인다.
 * 발급 기준일은 B21 문구를 그대로 보여 날짜를 새로 만들지 않는다. 「왜 필요해요?」·대상·체크 상태는 B20 목록에서 가져온다.
 */
export function DocumentDetailScreen({ applicationId, requirementId }: DocumentDetailScreenProps) {
  const insets = useSafeAreaInsets();
  const { detailQuery, listQuery, applicationQuery } = useDocumentDetail(
    applicationId,
    requirementId,
  );

  const detail = detailQuery.data;
  // 지금 단계가 아닌 서류(10-3 미리 보기에서 들어온 다음 단계 서류)는 B16이 409로 막아 체크하지 않는다.
  // 「왜 필요해요?」·대상은 그 단계 목록(B20 `stage`, 서류 체크의 미리 보기와 같은 캐시)에서 찾는다(-630).
  const currentStage = listQuery.data?.currentStage;
  const isOtherStage =
    detail !== undefined && currentStage !== undefined && detail.stage !== currentStage;
  const stageListQuery = useStageDocuments(applicationId, detail?.stage, isOtherStage);
  const documentList = isOtherStage ? stageListQuery.data : listQuery.data;
  const document =
    documentList?.groups
      .flatMap((group) => group.documents)
      .find((item) => item.requirementId === requirementId) ?? null;
  const isPreview = isOtherStage && listQuery.data?.nextStage === detail.stage;
  // 그 단계를 「제출했어요」로 기록했으면 체크는 읽기 전용이다(서류 체크 화면과 같다).
  // 지금 단계가 아닌 서류도 체크하지 않는다.
  const isReadOnly =
    detail !== undefined &&
    (isOtherStage ||
      (applicationQuery.data?.submissions ?? []).some((record) => record.stage === detail.stage));

  // 「공고문에서 확인하기」: 근거 시트 없이 공고문을 바로 연다(-813). 앱에서 못 여는 파일만 시트
  const evidenceOpener = useEvidenceOpener();

  // 서류 근거(A8 DOCUMENT_REQUIREMENT, -334). 공고 연결 기록이고 근거 조항이 있는 서류만 연다.
  const noticeId = applicationQuery.data?.noticeId ?? null;
  const canOpenEvidence =
    detail !== undefined && noticeId !== null && detail.evidenceClauseIds.length > 0;

  function openEvidence() {
    if (!detail || noticeId === null) {
      return;
    }
    void evidenceOpener.openEvidence({
      subjectType: 'DOCUMENT_REQUIREMENT',
      subjectId: detail.requirementId,
      title: detail.name,
      result: null,
      assessmentId: null,
      noticeId,
    });
  }

  const isPrepared = document !== null && summarizeDocument(document).isChecked;
  const isReplaced =
    document !== null && summarizeDocument(document).commonState === 'REPLACED_BY_MYMY';
  // 공고 서류표에 MyMy 가능인 서류만 마이데이터로 대체할 수 있다. 양식 받기가 있는 서류는 그쪽을 둔다.
  const canReplaceByMyMy = document?.myMyAvailable === true && detail?.formFile == null;

  // 여러 사람이 내는 서류는 모든 사람을 한 번에 저장한다(11/10 결정). 되돌리기는 서류 탭 체크 칸에서 한다.
  const prepareMutation = usePrepareDocument(applicationId, requirementId, document, () =>
    router.back(),
  );

  function openFormFile() {
    if (!detail?.formFile) {
      return;
    }
    // 양식 쪽으로 바로 열기는 1차 범위 밖이라 파일 처음부터 연다(티켓).
    router.push({
      pathname: '/documents/[documentId]',
      params: { documentId: detail.formFile.fileId },
    });
  }

  function openSource() {
    if (detail?.sourceUrl) {
      Linking.openURL(detail.sourceUrl).catch(() => undefined);
    }
  }

  let content;
  if (detailQuery.isPending) {
    content = (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.textAccent} />
      </View>
    );
  } else if (detailQuery.isError) {
    content = <ErrorState error={detailQuery.error} onRetryPress={detailQuery.refetch} />;
  } else {
    const isForm = isFormDocument(detailQuery.data.acquireTypes);
    const primaryType = detailQuery.data.acquireTypes.find((type) => type !== 'MYMY') ?? 'MYMY';
    const targetLine = getTargetLine(document);
    const fillRules = getFillRuleItems(detailQuery.data.fillRules);
    const formRows = isForm ? getFormDetailRows(detailQuery.data) : [];
    content = (
      <View style={styles.body}>
        <View style={styles.header}>
          <Text style={styles.typeLabel}>{getGroupLabel(primaryType)}</Text>
          <Text style={styles.title}>{detailQuery.data.name}</Text>
          {targetLine && <Text style={styles.targetLine}>{targetLine}</Text>}
        </View>

        {isPreview && (
          <View style={styles.previewNotice}>
            <Text style={styles.boxText}>
              {`${DOCUMENT_STAGE_LABELS[detailQuery.data.stage]} 단계가 되면 체크할 수 있어요. 발급 기한이 있는 서류는 그때 떼세요.`}
            </Text>
          </View>
        )}

        {isForm ? (
          <>
            {document?.reasonText && (
              <View style={styles.reasonBox}>
                <Text style={styles.boxTitle}>왜 필요해요?</Text>
                <Text style={styles.boxText}>{document.reasonText}</Text>
              </View>
            )}
            {fillRules.length > 0 && (
              <View style={styles.fillRules}>
                <Text style={styles.sectionTitle}>작성 요령</Text>
                {fillRules.map((rule) => (
                  <Text key={rule} style={styles.fillRule}>{`• ${rule}`}</Text>
                ))}
              </View>
            )}
            {formRows.length > 0 && (
              <View style={styles.rows}>
                {formRows.map((row, index) => (
                  <DetailRowView key={row.label} row={row} isFirst={index === 0} />
                ))}
              </View>
            )}
            {detailQuery.data.formFile === null && (
              <View style={styles.formNotice}>
                <Text style={styles.boxTitle}>공고문 안에 양식이 있어요</Text>
                <Text style={styles.boxText}>
                  따로 받을 수 있는 양식 파일이 없어요. 공고문을 열어 양식 쪽을 확인해 주세요.
                </Text>
                {detailQuery.data.sourceUrl && (
                  <Pressable accessibilityRole="link" hitSlop={spacing[8]} onPress={openSource}>
                    <LinkLabel label="공고문 열기" style={styles.link} />
                  </Pressable>
                )}
              </View>
            )}
          </>
        ) : (
          <View style={styles.rows}>
            {getDetailRows(detailQuery.data).map((row, index) => (
              <DetailRowView key={row.label} row={row} isFirst={index === 0} />
            ))}
          </View>
        )}

        {detailQuery.data.disqualifyNotes && (
          <View style={styles.disqualifyBox}>
            <Text style={styles.disqualifyTitle}>이렇게 내면 실격될 수 있어요</Text>
            <Text style={styles.boxText}>{detailQuery.data.disqualifyNotes}</Text>
          </View>
        )}
        {canOpenEvidence && (
          <Pressable accessibilityRole="link" hitSlop={spacing[8]} onPress={openEvidence}>
            <LinkLabel label="공고문에서 확인하기" style={styles.evidenceLink} />
          </Pressable>
        )}
        {prepareMutation.isError && (
          <Text style={styles.saveError}>저장하지 못했어요. 잠시 후 다시 시도해 주세요.</Text>
        )}
      </View>
    );
  }

  const hasFormFile = detail?.formFile != null;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <TopBar title="서류 상세" onBackPress={() => router.back()} />
      <ScrollView contentContainerStyle={styles.scrollContent}>{content}</ScrollView>
      {detail && (hasFormFile || !isReadOnly) && (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing[16] }]}>
          {hasFormFile && (
            <View style={styles.footerButton}>
              <Button label="양식 받기" variant="light" onPress={openFormFile} />
            </View>
          )}
          {/* 마이데이터 가능 서류는 「마이데이터로 대체」를 왼쪽에 둔다(11/16 안 1). 이미 대체했으면 버튼 하나만. */}
          {!isReadOnly && isReplaced && (
            <View style={styles.footerButton}>
              <Button label="마이데이터로 대체함" isDisabled />
            </View>
          )}
          {!isReadOnly && !isReplaced && canReplaceByMyMy && (
            <View style={styles.footerButton}>
              <Button
                label="마이데이터로 대체"
                variant="light"
                isDisabled={document === null || prepareMutation.isPending}
                onPress={() => prepareMutation.mutate('REPLACED_BY_MYMY')}
              />
            </View>
          )}
          {!isReadOnly && !isReplaced && (
            <View style={styles.footerButton}>
              <Button
                label={isPrepared ? '준비 완료' : '준비 완료로 표시'}
                isDisabled={isPrepared || document === null || prepareMutation.isPending}
                onPress={() => prepareMutation.mutate('PREPARED')}
              />
            </View>
          )}
        </View>
      )}
      {evidenceOpener.sheet}
    </View>
  );
}

/** 10-1b 한 행. 값 아래에 「공고 기준」·「일반 안내」 칩을 붙인다(색과 글자를 함께). */
function DetailRowView({ row, isFirst }: { row: DetailRow; isFirst: boolean }) {
  return (
    <View style={[styles.row, !isFirst && styles.rowDivider]}>
      <Text style={styles.rowLabel}>{row.label}</Text>
      <View style={styles.rowValueGroup}>
        <Text style={styles.rowValue}>{row.value}</Text>
        {row.source && (
          <View style={[styles.sourceChip, row.source === 'GENERAL' && styles.generalChip]}>
            <Text style={[styles.sourceLabel, row.source === 'GENERAL' && styles.generalLabel]}>
              {row.source === 'NOTICE' ? '공고 기준' : '일반 안내'}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing[20],
    paddingTop: spacing[16],
    paddingBottom: spacing[24],
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    gap: spacing[20],
  },
  header: {
    gap: spacing[8],
  },
  typeLabel: {
    ...textStyles.caption12Bold,
    color: colors.textSecondary,
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  targetLine: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  reasonBox: {
    gap: spacing[4],
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  boxTitle: {
    ...textStyles.caption12Bold,
    color: colors.textPrimary,
  },
  boxText: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  fillRules: {
    gap: spacing[8],
  },
  sectionTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  fillRule: {
    ...textStyles.body14Regular,
    color: colors.textPrimary,
  },
  formNotice: {
    gap: spacing[4],
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgInfo,
  },
  link: {
    ...textStyles.caption12Bold,
    marginTop: spacing[4],
    color: colors.textAccent,
  },
  // 서류 체크 목록의 「공고문에서 확인하기 ›」와 같은 모양
  evidenceLink: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  previewNotice: {
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  rows: {
    paddingHorizontal: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
  },
  row: {
    flexDirection: 'row',
    gap: spacing[12],
    paddingVertical: spacing[16],
  },
  rowDivider: {
    borderTopWidth: 1,
    borderColor: colors.divider,
  },
  rowLabel: {
    ...textStyles.body14Regular,
    width: 80,
    color: colors.textSecondary,
  },
  rowValueGroup: {
    flex: 1,
    alignItems: 'flex-start',
    gap: fineSpacing[6],
  },
  rowValue: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  sourceChip: {
    paddingVertical: fineSpacing[2],
    paddingHorizontal: fineSpacing[6],
    borderRadius: radius[6],
    backgroundColor: colors.bgInfo,
  },
  // 일반 안내는 공고 값이 아니라서 회색으로 낮춘다
  generalChip: {
    backgroundColor: colors.bgSubtle,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sourceLabel: {
    ...textStyles.caption11Bold,
    color: colors.textAccent,
  },
  generalLabel: {
    color: colors.textSecondary,
  },
  disqualifyBox: {
    gap: spacing[4],
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.statusErrorBg,
  },
  disqualifyTitle: {
    ...textStyles.caption12Bold,
    color: colors.statusError,
  },
  saveError: {
    ...textStyles.caption12Bold,
    color: colors.statusError,
  },
  footer: {
    flexDirection: 'row',
    gap: spacing[8],
    paddingTop: spacing[12],
    paddingHorizontal: spacing[20],
    backgroundColor: colors.surface,
  },
  footerButton: {
    flex: 1,
  },
});
