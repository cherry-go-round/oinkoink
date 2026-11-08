import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { ProgressEditMenu, type MenuAnchor } from '@/components/ProgressEditMenu';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import {
  ALL_STATUS_OPTIONS,
  getStepIndex,
  STATUS_FLOWS,
  STATUS_LABELS,
  type HousingApplicationStatus,
  type TerminationReason,
} from '@/utils/statusFlow';

import type { ApplicationListItem, NextAction } from '../types';
import { AgencyLogo } from './AgencyLogo';

interface ActiveApplicationCardProps {
  application: ApplicationListItem;
  onStatusChange: (applicationId: string, status: HousingApplicationStatus) => void;
  onTerminate: (applicationId: string, reason: TerminationReason) => void;
}

/** D-day 칩 글자. 오늘이면 'D-day'. */
function getDaysLeftLabel(daysLeft: number): string {
  return daysLeft === 0 ? 'D-day' : `D-${daysLeft}`;
}

/** 기한 줄. 서류 단계면 서류 준비 수를 붙인다. 예: '10.30 (금) 마감 · 서류 8개 중 2개 준비' */
function getDueLine(nextAction: NextAction): string | null {
  const documents = nextAction.documents
    ? `서류 ${nextAction.documents.total}개 중 ${nextAction.documents.prepared}개 준비`
    : null;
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
  onStatusChange,
  onTerminate,
}: ActiveApplicationCardProps) {
  const editButtonRef = useRef<View>(null);
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);

  const statusFlow = application.statusFlow ? STATUS_FLOWS[application.statusFlow] : null;
  const currentStepIndex = application.statusFlow
    ? getStepIndex(application.statusFlow, application.status)
    : 0;
  const isUnknown = application.status === 'UNKNOWN';
  const nextAction = application.nextAction;
  const dueLine = nextAction ? getDueLine(nextAction) : null;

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

  // TODO(S15P31A303-208): 카드를 누르면 신청 상세(07-6)로 간다.
  return (
    <View style={styles.container}>
      <View style={styles.titleRow}>
        <AgencyLogo agency={application.agency} />
        <Text style={styles.title} numberOfLines={1}>
          {application.title}
        </Text>
        {application.isCorrected && <Badge label="정정" tone="error" />}
        <Badge
          label={isUnknown ? '상태 모름' : STATUS_LABELS[application.status]}
          tone={isUnknown ? 'neutral' : 'info'}
        />
      </View>

      <Text style={styles.summary}>{application.summary}</Text>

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

      {statusFlow && (
        <View style={styles.steps}>
          {statusFlow.steps.map((step, index) => {
            const isReached = !isUnknown && index <= currentStepIndex;
            const isCurrent = !isUnknown && index === currentStepIndex;
            return (
              <View key={step} style={styles.step}>
                <View style={[styles.stepBar, isReached && styles.stepBarReached]} />
                <Text style={isCurrent ? styles.currentStepLabel : styles.stepLabel}>{step}</Text>
              </View>
            );
          })}
        </View>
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
              <Text style={styles.unknownActionTitle}>{`${nextAction.title} ›`}</Text>
            </Pressable>
          ) : (
            <Text style={styles.nextActionTitle}>{nextAction.title}</Text>
          )}
          {isUnknown && (
            <Text style={styles.dueLine}>알려 주면 다음 할 일과 일정을 보여 드려요</Text>
          )}
          {!isUnknown && dueLine !== null && <Text style={styles.dueLine}>{dueLine}</Text>}
          {nextAction.documents && nextAction.documents.total > 0 && (
            <View style={styles.documentTrack}>
              <View
                style={[
                  styles.documentFill,
                  {
                    width: `${(nextAction.documents.prepared / nextAction.documents.total) * 100}%`,
                  },
                ]}
              />
            </View>
          )}
        </View>
      )}

      {application.multipleApplicationNotice !== null && (
        <View style={styles.multipleApplicationNotice}>
          <Text style={styles.multipleApplicationTitle}>중복신청 안내</Text>
          <Text style={styles.multipleApplicationMessage}>
            {application.multipleApplicationNotice}
          </Text>
          {/* TODO(S15P31A303-213): 중복신청 제한 내용 화면(DUP-01)이 생기면 연결한다. */}
          <Pressable accessibilityRole="link">
            <Text style={styles.multipleApplicationLink}>자세히 보기 ›</Text>
          </Pressable>
        </View>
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
    </View>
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
  steps: {
    flexDirection: 'row',
    gap: spacing[4],
  },
  step: {
    flex: 1,
    gap: fineSpacing[6],
  },
  stepBar: {
    height: sizes.progressBarHeight,
    borderRadius: radius[2],
    backgroundColor: colors.border,
  },
  stepBarReached: {
    backgroundColor: colors.textPrimary,
  },
  stepLabel: {
    ...textStyles.caption11Medium,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  currentStepLabel: {
    ...textStyles.caption11Bold,
    textAlign: 'center',
    color: colors.textPrimary,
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
  // 하늘색(color/bg/info): 사용자가 확인할 일이 있는 안내
  multipleApplicationNotice: {
    gap: spacing[4],
    paddingVertical: fineSpacing[10],
    paddingHorizontal: spacing[12],
    borderRadius: radius[10],
    backgroundColor: colors.bgInfo,
  },
  multipleApplicationTitle: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  multipleApplicationMessage: {
    ...textStyles.caption12Regular,
    color: colors.textPrimary,
  },
  multipleApplicationLink: {
    ...textStyles.caption12Bold,
    color: colors.textSecondary,
  },
});
