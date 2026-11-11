import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { ProgressEditMenu, type MenuAnchor } from '@/components/ProgressEditMenu';
import { LinkLabel } from '@/components/LinkLabel';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import {
  ALL_STATUS_OPTIONS,
  STATUS_FLOWS,
  STATUS_LABELS,
  type HousingApplicationStatus,
  type TerminationReason,
} from '@/utils/statusFlow';

import { MultipleApplicationNoticeRow } from '@/features/multipleApplication/components/MultipleApplicationNoticeRow';
import type { MultipleApplicationNoticeLine } from '@/features/multipleApplication/types';

import type { DocumentProgressSummary } from '../documentProgress';
import { useDocumentProgress } from '../hooks/useDocumentProgress';
import type { ApplicationListItem, NextAction } from '../types';
import { AgencyLogo } from './AgencyLogo';
import { HouseViewLink } from './HouseViewLink';
import { StatusSteps } from './StatusSteps';

interface ActiveApplicationCardProps {
  application: ApplicationListItem;
  /** 중복신청 안내 한 줄(B15). 없으면 null */
  multipleApplicationNotice: MultipleApplicationNoticeLine | null;
  onStatusChange: (applicationId: string, status: HousingApplicationStatus) => void;
  onTerminate: (applicationId: string, reason: TerminationReason) => void;
  onNoticeEvidencePress: (line: MultipleApplicationNoticeLine) => void;
  onNoticeActionPress: (line: MultipleApplicationNoticeLine) => void;
}

/** D-day 칩 글자. 오늘이면 'D-day'. */
function getDaysLeftLabel(daysLeft: number): string {
  return daysLeft === 0 ? 'D-day' : `D-${daysLeft}`;
}

/** 기한 줄의 서류 글자. 해당자 서류만 있는 단계면 해당자 서류 수를 보인다(-649). */
function getDocumentText(documentProgress: DocumentProgressSummary): string {
  return documentProgress.total > 0
    ? `서류 ${documentProgress.total}개 중 ${documentProgress.prepared}개 준비`
    : `해당하면 내는 서류 ${documentProgress.conditionalCount}개`;
}

/** 기한 줄. 서류 단계면 서류 준비 수를 붙인다. 예: '10.30 (금) 마감 · 서류 8개 중 2개 준비' */
function getDueLine(
  nextAction: NextAction,
  documentProgress: DocumentProgressSummary | null,
): string | null {
  const documents = documentProgress ? getDocumentText(documentProgress) : null;
  const parts = [nextAction.dueText, documents].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * 신청 관리 진행 중 카드(Figma 07 `982:1776`).
 * 공고명·상태 배지·경로, 진행 단계 + 「수정 ⌄」, 다음 할 일 상자, 중복신청 안내.
 * 공고를 연결하지 않은 직접 입력 기록은 진행 막대 대신 현재 상태 한 줄.
 */
export function ActiveApplicationCard({
  application,
  multipleApplicationNotice,
  onStatusChange,
  onTerminate,
  onNoticeEvidencePress,
  onNoticeActionPress,
}: ActiveApplicationCardProps) {
  const editButtonRef = useRef<View>(null);
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);

  const statusFlow = application.statusFlow ? STATUS_FLOWS[application.statusFlow] : null;
  const isUnknown = application.status === 'UNKNOWN';
  const nextAction = application.nextAction;
  // 서류 준비 수는 서류 단계 카드만 B22로 받는다(명세 「신청 관리 호출 구성」, -621).
  const documentProgress = useDocumentProgress(
    application.id,
    nextAction !== null && application.status === 'DOCUMENT_TARGET',
  );
  const dueLine = nextAction ? getDueLine(nextAction, documentProgress) : null;

  function openDetail() {
    router.push(`/applications/${application.id}`);
  }

  function openMenu() {
    editButtonRef.current?.measureInWindow((x, y, width, height) => {
      setMenuAnchor({ x, y, width, height });
    });
  }

  function handleStatusSelect(status: HousingApplicationStatus) {
    setMenuAnchor(null);
    onStatusChange(application.id, status);
  }

  function handleTerminate(reason: TerminationReason) {
    setMenuAnchor(null);
    onTerminate(application.id, reason);
  }

  return (
    // 카드 어디를 눌러도 상세로 간다. 안에 「수정」 같은 버튼이 있어 카드 자체는 접근성 요소로 묶지 않고
    // (묶으면 안쪽 버튼을 화면 낭독기가 못 찾고, 웹에서는 button 안에 button이 된다) 공고명을 링크로 둔다.
    <Pressable accessible={false} onPress={openDetail} style={styles.container}>
      <View style={styles.titleRow}>
        <AgencyLogo agency={application.agency} />
        <Text
          accessibilityRole="link"
          accessibilityHint="신청 상세로 이동"
          onPress={openDetail}
          style={styles.title}
          numberOfLines={1}
        >
          {application.title}
        </Text>
        {application.isCorrected && <Badge label="정정" tone="error" />}
        <Badge
          label={isUnknown ? '상태 모름' : STATUS_LABELS[application.status]}
          tone={isUnknown ? 'neutral' : 'info'}
        />
      </View>

      <Text style={styles.summary}>{application.summary}</Text>
      {application.announcementId !== null && application.house !== null && (
        <HouseViewLink noticeId={application.announcementId} house={application.house} />
      )}

      <View style={styles.stepHeader}>
        <Text style={styles.stepHeaderLabel}>
          {statusFlow ? '진행 단계' : `현재 상태 · ${STATUS_LABELS[application.status]}`}
        </Text>
        <Pressable
          ref={editButtonRef}
          accessibilityRole="button"
          accessibilityLabel="진행 단계 수정"
          accessibilityState={{ expanded: menuAnchor !== null }}
          hitSlop={spacing[8]}
          onPress={openMenu}
          style={styles.editButton}
        >
          <Text style={styles.editLabel}>수정</Text>
          <Image source={require('@/assets/icons/step-edit-expand.svg')} style={styles.editIcon} />
        </Pressable>
      </View>

      {application.statusFlow && (
        <StatusSteps statusFlow={application.statusFlow} status={application.status} />
      )}

      {nextAction && (
        <View style={styles.nextAction}>
          <View style={styles.nextActionHeader}>
            <Text style={styles.nextActionHeaderLabel}>다음 할 일</Text>
            {nextAction.daysLeft !== null && (
              <View style={styles.daysLeftChip}>
                <Text style={styles.daysLeftLabel}>{getDaysLeftLabel(nextAction.daysLeft)}</Text>
              </View>
            )}
          </View>
          {isUnknown ? (
            <Pressable accessibilityRole="button" onPress={openMenu}>
              <LinkLabel label={nextAction.title} style={styles.unknownActionTitle} />
            </Pressable>
          ) : (
            <Text style={styles.nextActionTitle}>{nextAction.title}</Text>
          )}
          {isUnknown && (
            <Text style={styles.dueLine}>알려 주면 다음 할 일과 일정을 보여 드려요</Text>
          )}
          {!isUnknown && dueLine !== null && <Text style={styles.dueLine}>{dueLine}</Text>}
          {documentProgress !== null && documentProgress.total > 0 && (
            <View style={styles.documentTrack}>
              <View
                style={[
                  styles.documentFill,
                  { width: `${(documentProgress.prepared / documentProgress.total) * 100}%` },
                ]}
              />
            </View>
          )}
        </View>
      )}

      {multipleApplicationNotice !== null && (
        <MultipleApplicationNoticeRow
          line={multipleApplicationNotice}
          onEvidencePress={onNoticeEvidencePress}
          onActionPress={onNoticeActionPress}
        />
      )}

      {menuAnchor !== null && (
        <ProgressEditMenu
          anchor={menuAnchor}
          options={statusFlow?.options ?? ALL_STATUS_OPTIONS}
          selectedStatus={application.status}
          onStatusSelect={handleStatusSelect}
          onTerminate={handleTerminate}
          onClose={() => setMenuAnchor(null)}
        />
      )}
    </Pressable>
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  title: {
    ...textStyles.body16Bold,
    flex: 1,
    color: colors.textPrimary,
  },
  summary: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  stepHeaderLabel: {
    ...textStyles.caption12Medium,
    flex: 1,
    color: colors.textSecondary,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[2],
  },
  editLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  editIcon: {
    width: sizes.iconSmall,
    height: sizes.iconSmall,
  },
  // 연회색(color/bg/subtle): 다음 할 일 상자
  nextAction: {
    gap: spacing[4],
    padding: spacing[12],
    borderRadius: radius[10],
    backgroundColor: colors.bgSubtle,
  },
  nextActionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[6],
  },
  nextActionHeaderLabel: {
    ...textStyles.caption11Bold,
    flex: 1,
    color: colors.textSecondary,
  },
  daysLeftChip: {
    paddingVertical: fineSpacing[2],
    paddingHorizontal: fineSpacing[6],
    borderRadius: radius[6],
    backgroundColor: colors.statusErrorBg,
  },
  daysLeftLabel: {
    ...textStyles.caption11Bold,
    color: colors.statusError,
  },
  nextActionTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  unknownActionTitle: {
    ...textStyles.body16Bold,
    color: colors.textAccent,
  },
  dueLine: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  documentTrack: {
    height: sizes.progressBarHeight,
    marginTop: spacing[4],
    borderRadius: radius[2],
    overflow: 'hidden',
    backgroundColor: colors.border,
  },
  documentFill: {
    height: sizes.progressBarHeight,
    borderRadius: radius[2],
    backgroundColor: colors.textAccent,
  },
});
