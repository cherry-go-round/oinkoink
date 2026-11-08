import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { ALL_STATUS_OPTIONS, getStepIndex, STATUS_FLOWS, STATUS_LABELS } from '@/utils/statusFlow';
import type {
  AgencyCode,
  HousingApplicationStatus,
  MyApplication,
  TerminationReason,
} from '../types';
import { ContractCompleteNotice } from './ContractCompleteNotice';
import { ProgressEditMenu, type MenuAnchor } from '@/components/ProgressEditMenu';

// Figma '01 Foundations'의 기관 로고 중 홈 디자인에 쓰인 LH만 내려받았다.
// TODO: SH·GH·iH 공고가 목 데이터에 들어오면 Figma `323:2`에서 로고를 내려받아 추가한다.
const AGENCY_LOGOS: Partial<Record<AgencyCode, number>> = {
  LH: require('@/assets/images/agency/lh.png'),
};

interface MyApplicationCardProps {
  application: MyApplication;
  /** 진행 단계 수정에서 고른 신청 상태 */
  onStatusChange: (applicationId: string, status: HousingApplicationStatus) => void;
  /** 진행 단계 수정에서 고른 미선정·취소·포기 */
  onTerminate: (applicationId: string, reason: TerminationReason) => void;
  /** 계약 완료 후 '신청 이력으로 옮기기' */
  onArchive: (applicationId: string) => void;
}

/**
 * 내 공고 카드. 공고명·정정 표시, 진행 단계, 중복신청 안내 또는 계약 완료 안내.
 * 홈 카드에는 다음 일정을 넣지 않는다(명세 B1). 신청 상태 구성(statusFlow)이 없으면 진행 막대 대신 현재 상태 한 줄.
 */
export function MyApplicationCard({
  application,
  onStatusChange,
  onTerminate,
  onArchive,
}: MyApplicationCardProps) {
  const stepEditButtonRef = useRef<View>(null);
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);

  // 직접 입력 기록은 기관을 글자로 입력하므로, 아는 코드일 때만 로고를 보인다.
  const agencyLogo = application.agency
    ? AGENCY_LOGOS[application.agency as AgencyCode]
    : undefined;
  const statusFlow = application.statusFlow ? STATUS_FLOWS[application.statusFlow] : null;
  const currentStepIndex = application.statusFlow
    ? getStepIndex(application.statusFlow, application.status)
    : 0;
  const isContractCompleted = application.status === 'CONTRACTED';

  function handleStepEditPress() {
    stepEditButtonRef.current?.measureInWindow((x, y, width, height) => {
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
    <View style={styles.container}>
      <View style={styles.titleRow}>
        {agencyLogo !== undefined && (
          <Image
            source={agencyLogo}
            contentFit="contain"
            style={styles.agencyLogo}
            accessibilityLabel={application.agency ?? undefined}
          />
        )}
        <Text style={styles.title} numberOfLines={1}>
          {application.announcementTitle}
        </Text>
        {application.isCorrected && (
          <View style={styles.correctionBadge}>
            <Text style={styles.correctionBadgeLabel}>정정</Text>
          </View>
        )}
      </View>

      <Text style={styles.summary}>{application.summary}</Text>

      {statusFlow ? (
        <View style={styles.steps}>
          {statusFlow.steps.map((step, index) => {
            const isReached = index <= currentStepIndex;
            const isCurrent = index === currentStepIndex;
            return (
              <View key={step} style={styles.step}>
                <View style={[styles.stepBar, isReached && styles.stepBarReached]} />
                <Text style={isCurrent ? styles.currentStepLabel : styles.stepLabel}>{step}</Text>
              </View>
            );
          })}
        </View>
      ) : (
        <Text
          style={styles.currentStatus}
        >{`현재 상태 · ${STATUS_LABELS[application.status]}`}</Text>
      )}

      {isContractCompleted ? (
        <ContractCompleteNotice onArchive={() => onArchive(application.id)} />
      ) : (
        <View style={styles.stepEditRow}>
          {/* TODO(S15P31A303-208): 신청 상태 변경 API가 생기면 고른 단계를 서버에 저장한다. */}
          <Pressable
            ref={stepEditButtonRef}
            accessibilityRole="button"
            accessibilityState={{ expanded: menuAnchor !== null }}
            onPress={handleStepEditPress}
            style={styles.stepEditButton}
          >
            <Text style={styles.stepEditLabel}>진행 단계 수정</Text>
            <Image
              source={require('@/assets/icons/step-edit-expand.svg')}
              style={styles.stepEditIcon}
            />
          </Pressable>
        </View>
      )}

      {!isContractCompleted && application.multipleApplicationNotice !== null && (
        <View style={styles.multipleApplicationNotice}>
          <Text style={styles.multipleApplicationNoticeTitle}>중복신청 안내</Text>
          <Text style={styles.multipleApplicationNoticeMessage}>
            {application.multipleApplicationNotice.message}
          </Text>
          {/* TODO: 제한 내용 화면(DUP-01, S15P31A303-213)이 생기면 연결한다. */}
          <Pressable accessibilityRole="link">
            <Text style={styles.multipleApplicationNoticeLink}>제한 내용 확인 ›</Text>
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
  agencyLogo: {
    width: sizes.agencyLogoWidth,
    height: sizes.agencyLogoHeight,
  },
  title: {
    ...textStyles.body16Bold,
    flex: 1,
    color: colors.textAccent,
  },
  // Figma의 정정 배지는 Badge 컴포넌트가 아니라 진한 빨강 바탕·흰 글자로 따로 그려져 있다.
  correctionBadge: {
    justifyContent: 'center',
    height: sizes.correctionBadgeHeight,
    paddingHorizontal: spacing[8],
    borderRadius: radius.full,
    backgroundColor: colors.statusError,
  },
  correctionBadgeLabel: {
    ...textStyles.caption11Bold,
    color: colors.textInverse,
  },
  summary: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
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
    backgroundColor: colors.textAccent,
  },
  stepLabel: {
    ...textStyles.caption11Medium,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  currentStepLabel: {
    ...textStyles.caption11Bold,
    textAlign: 'center',
    color: colors.textAccent,
  },
  currentStatus: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  // 다음 일정 줄을 뺀 뒤에도 버튼 위치는 그대로 오른쪽 끝.
  stepEditRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  stepEditButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    paddingVertical: spacing[8],
  },
  stepEditLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  stepEditIcon: {
    width: sizes.iconSmall,
    height: sizes.iconSmall,
  },
  // 하늘색(color/bg/info): 사용자가 확인할 일이 있는 안내.
  multipleApplicationNotice: {
    gap: fineSpacing[6],
    padding: spacing[12],
    borderRadius: radius[10],
    backgroundColor: colors.bgInfo,
  },
  multipleApplicationNoticeTitle: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  multipleApplicationNoticeMessage: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  multipleApplicationNoticeLink: {
    ...textStyles.caption11Medium,
    color: colors.textSecondary,
  },
});
