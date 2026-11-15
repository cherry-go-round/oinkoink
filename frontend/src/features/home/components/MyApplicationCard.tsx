import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { cardShadow, colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { ALL_STATUS_OPTIONS, getStepIndex, STATUS_FLOWS, STATUS_LABELS } from '@/utils/statusFlow';
import type {
  AgencyCode,
  HousingApplicationStatus,
  MyApplication,
  TerminationReason,
} from '../types';
import { MultipleApplicationNoticeRow } from '@/features/multipleApplication/components/MultipleApplicationNoticeRow';
import type { MultipleApplicationNoticeLine } from '@/features/multipleApplication/types';

import { ProgressEditMenu, type MenuAnchor } from '@/components/ProgressEditMenu';

// 진행 막대가 칸마다 채워지는 시간과, 계약 완료 막대가 다 찬 뒤 확인 팝업까지 기다리는 시간(Figma 모션 ⑧).
const STEP_FILL_DURATION = 250;
const CONTRACT_POPUP_DELAY = 300;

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
  /** 계약 완료 막대가 다 차고 잠시 뒤. 홈이 확인 팝업을 띄운다(이미 계약 완료로 온 기록도 같다) */
  onContractComplete: (applicationId: string) => void;
  /** 중복신청 안내의 「공고문 안내 보기 ›」 */
  onNoticeEvidencePress: (line: MultipleApplicationNoticeLine) => void;
  /** 중복신청 안내의 상태 등록·결과 등록 */
  onNoticeActionPress: (line: MultipleApplicationNoticeLine) => void;
}

/**
 * 내 공고 카드(Figma 홈 확정 `1987:1974`). 공고명·정정 표시, 진행 단계(막대 위 「진행 단계 · 수정 ⌄」, -795), 중복신청 안내.
 * 단계를 올리면 남은 막대가 왼쪽부터 칸마다 채워지고, 계약 완료면 다 찬 뒤 `onContractComplete`를 부른다.
 * 홈 카드에는 다음 일정을 넣지 않는다(명세 B1). 신청 상태 구성(statusFlow)이 없으면 진행 막대 없이 머리에 현재 상태를 쓴다.
 */
export function MyApplicationCard({
  application,
  onStatusChange,
  onTerminate,
  onContractComplete,
  onNoticeEvidencePress,
  onNoticeActionPress,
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
  const reachedStepCount = statusFlow ? currentStepIndex + 1 : 0;
  const stepFills = useStepFills(statusFlow?.steps.length ?? 0, reachedStepCount);

  // 막대가 다 찬 뒤(움직임이 없으면 바로) 잠시 기다렸다가 확인 팝업을 띄우게 한다.
  const isFilled = stepFills.filledCount === reachedStepCount;
  useEffect(() => {
    if (!isContractCompleted || !isFilled) {
      return;
    }
    const timer = setTimeout(() => onContractComplete(application.id), CONTRACT_POPUP_DELAY);
    return () => clearTimeout(timer);
  }, [application.id, isContractCompleted, isFilled, onContractComplete]);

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
          {application.noticeTitle}
        </Text>
        {application.isCorrected && (
          <View style={styles.correctionBadge}>
            <Text style={styles.correctionBadgeLabel}>정정</Text>
          </View>
        )}
      </View>

      <Text style={styles.summary}>{application.summary}</Text>

      {/* 막대 위 머리: 왼쪽 「진행 단계」, 오른쪽 「수정 ⌄」(신청 관리 진행 중 카드와 같다, -795).
          계약 완료면 확인 팝업 뒤 카드가 빠지므로 수정 버튼을 두지 않는다. */}
      <View style={styles.stepHeader}>
        <Text style={styles.stepHeaderLabel}>
          {statusFlow ? '진행 단계' : `현재 상태 · ${STATUS_LABELS[application.status]}`}
        </Text>
        {!isContractCompleted && (
          // TODO(S15P31A303-208): 신청 상태 변경 API가 생기면 고른 단계를 서버에 저장한다.
          <Pressable
            ref={stepEditButtonRef}
            accessibilityRole="button"
            accessibilityLabel="진행 단계 수정"
            accessibilityState={{ expanded: menuAnchor !== null }}
            hitSlop={spacing[8]}
            onPress={handleStepEditPress}
            style={styles.stepEditButton}
          >
            <Text style={styles.stepEditLabel}>수정</Text>
            <Image
              source={require('@/assets/icons/step-edit-expand.svg')}
              style={styles.stepEditIcon}
            />
          </Pressable>
        )}
      </View>

      {statusFlow && (
        <View style={styles.steps}>
          {statusFlow.steps.map((step, index) => {
            const isCurrent = index === currentStepIndex;
            return (
              <View key={step} style={styles.step}>
                <View style={styles.stepBar}>
                  <Animated.View
                    style={[
                      styles.stepBarFill,
                      { transform: [{ scaleX: stepFills.values[index] }] },
                    ]}
                  />
                </View>
                <Text style={isCurrent ? styles.currentStepLabel : styles.stepLabel}>{step}</Text>
              </View>
            );
          })}
        </View>
      )}

      {!isContractCompleted && application.multipleApplicationNotice !== null && (
        <MultipleApplicationNoticeRow
          line={application.multipleApplicationNotice}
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
    padding: spacing[16],
    borderRadius: radius[20],
    backgroundColor: colors.surface,
    boxShadow: cardShadow,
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
    overflow: 'hidden',
    backgroundColor: colors.border,
  },
  // 왼쪽에서 오른쪽으로 차도록 왼쪽 끝을 기준으로 늘린다.
  stepBarFill: {
    ...StyleSheet.absoluteFill,
    transformOrigin: 'left',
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
  stepEditButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[2],
  },
  stepEditLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  stepEditIcon: {
    width: sizes.iconSmall,
    height: sizes.iconSmall,
  },
});

/**
 * 진행 막대 칸마다의 채움 값(0~1). 단계가 올라가면 새로 닿은 칸을 왼쪽부터 하나씩 채우고,
 * 내려가거나 「동작 줄이기」면 바로 맞춘다. `filledCount`는 다 채운 칸 수다.
 */
function useStepFills(stepCount: number, reachedStepCount: number) {
  const isReduceMotion = useReduceMotion();
  const [values] = useState(() =>
    Array.from(
      { length: stepCount },
      (_, index) => new Animated.Value(index < reachedStepCount ? 1 : 0),
    ),
  );
  const [filledCount, setFilledCount] = useState(reachedStepCount);
  // 단계가 내려가거나 「동작 줄이기」면 움직이지 않고 바로 맞춘다(렌더 중 상태 맞추기).
  if (filledCount !== reachedStepCount && (reachedStepCount < filledCount || isReduceMotion)) {
    setFilledCount(reachedStepCount);
  }

  useEffect(() => {
    if (reachedStepCount <= filledCount) {
      values.forEach((value, index) => value.setValue(index < reachedStepCount ? 1 : 0));
      return;
    }
    const animation = Animated.sequence(
      values.slice(filledCount, reachedStepCount).map((value) =>
        Animated.timing(value, {
          toValue: 1,
          duration: STEP_FILL_DURATION,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ),
    );
    animation.start(({ finished }) => {
      if (finished) {
        setFilledCount(reachedStepCount);
      }
    });
    return () => animation.stop();
  }, [filledCount, reachedStepCount, values]);

  return { values, filledCount };
}
