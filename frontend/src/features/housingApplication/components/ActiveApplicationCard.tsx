import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { Icon } from '@/components/Icon';
import { ProgressEditMenu, type MenuAnchor } from '@/components/ProgressEditMenu';
import { useChangeFade } from '@/hooks/useChangeFade';
import { cardShadow, colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import {
  ALL_STATUS_OPTIONS,
  STATUS_FLOWS,
  type HousingApplicationStatus,
  type TerminationReason,
} from '@/utils/statusFlow';

import type { NoticeBar } from '@/features/multipleApplication/cardBar';
import { MultipleApplicationNoticeBar } from '@/features/multipleApplication/components/MultipleApplicationNoticeBar';

import {
  getFallbackFlow,
  getHouseText,
  getStatusBadgeLabel,
  isDocumentSubmittedShown,
} from '../cardText';
import type { DocumentProgressSummary } from '../documentProgress';
import { useDocumentProgress } from '../hooks/useDocumentProgress';
import { isNextTaskOpenable } from '../nextTaskScreen';
import type { ApplicationListItem } from '../types';
import { AgencyLogo } from './AgencyLogo';
import { StatusSteps } from './StatusSteps';

interface ActiveApplicationCardProps {
  application: ApplicationListItem;
  /** 중복신청 안내 한 줄(B15). 없으면 null */
  noticeBar: NoticeBar | null;
  onStatusChange: (applicationId: string, status: HousingApplicationStatus) => void;
  onTerminate: (applicationId: string, reason: TerminationReason) => void;
  /** 중복신청 안내 바를 누르면 안내 시트를 연다 */
  onNoticeWarningPress: (bar: NoticeBar) => void;
  /** 단계를 올리면 진행 막대를 왼쪽부터 칸마다 채운다. 홈 내 공고 카드만 켠다(-820) */
  isStepFillAnimated?: boolean;
  /** 움직여 채운 진행 막대가 다 찼을 때(`isStepFillAnimated`일 때만) */
  onStepFillEnd?: () => void;
}

const CARD_CHANGE_FADE_DURATION = 250;

/** D-day 칩 글자. 오늘이면 'D-day'. */
function getDaysLeftLabel(daysLeft: number): string {
  return daysLeft === 0 ? 'D-day' : `D-${daysLeft}`;
}

/** 기한 줄의 서류 글자. 숫자(「2/8」)만 굵게 보인다. 해당자 서류만 있는 단계면 해당자 서류 수(-649). */
function getDocumentParts(documentProgress: DocumentProgressSummary): {
  text: string;
  count: string | null;
} {
  return documentProgress.total > 0
    ? { text: '준비한 서류 ', count: `${documentProgress.prepared}/${documentProgress.total}` }
    : { text: `해당 시 제출 서류 ${documentProgress.conditionalCount}개`, count: null };
}

/**
 * 신청 관리 진행 중 카드(Figma 08 세 탭 확정 `2555:3612`, -795). 홈 「내 공고」도 같은 카드를 쓴다(-820).
 * 공고명·상태 배지 / 주택·유형 줄 / 진행 단계 + 「수정 ⌄」 / 다음 할 일 상자 / 중복신청 안내 한 줄.
 * 카드 빈 곳은 그 공고 상세로 간다. 공고를 연결하지 않은 직접 입력 기록은 할 일이 있을 때만 할 일 화면으로 가고,
 * 진행 막대 대신 현재 상태 한 줄을 보인다.
 */
export function ActiveApplicationCard({
  application,
  noticeBar,
  onStatusChange,
  onTerminate,
  onNoticeWarningPress,
  isStepFillAnimated = false,
  onStepFillEnd,
}: ActiveApplicationCardProps) {
  const editButtonRef = useRef<View>(null);
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);

  const statusFlow = application.statusFlow ? STATUS_FLOWS[application.statusFlow] : null;
  // 직접 입력처럼 절차를 모르는 기록도 막대를 그린다. 입주대상자 선정이면 물색형, 아니면 기본 절차로 본다(11/15).
  const shownFlow = application.statusFlow ?? getFallbackFlow(application.status);
  const isUnknown = application.status === 'UNKNOWN';
  const nextTask = application.nextTask;
  // 서류 준비 수는 다음 할 일이 서류 제출인 카드만 B22로 받는다(명세 「신청 관리 호출 구성」, -621).
  // 안내 코드(-837)가 있으면 그것으로 정해, 「제출했어요」 뒤에는 숨기고 당첨 먼저 공고의 당첨 뒤 서류 제출에는 보인다.
  const isSubmitTask =
    application.nextTaskGuide !== null
      ? application.nextTaskGuide === 'SUBMIT_DOCUMENTS'
      : application.status === 'DOCUMENT_TARGET';
  const documentProgress = useDocumentProgress(application.id, nextTask !== null && isSubmitTask);
  const isDocumentSubmitted = isDocumentSubmittedShown(
    application.status,
    application.nextTaskGuide,
  );
  const badgeLabel = getStatusBadgeLabel(application.status, application.nextTaskGuide);
  // 할 일 화면에서 「제출했어요」 뒤 돌아오면 배지·다음 할 일 글자가 250ms 페이드로 바뀐다(Figma 08 주석 ⑤).
  const badgeOpacity = useChangeFade(badgeLabel, CARD_CHANGE_FADE_DURATION);
  const nextTaskOpacity = useChangeFade(nextTask?.title ?? '', CARD_CHANGE_FADE_DURATION);
  const documentParts = documentProgress ? getDocumentParts(documentProgress) : null;
  const noticeId = application.noticeId;

  function openTasks() {
    router.push({
      pathname: '/applications/[applicationId]/tasks',
      params: { applicationId: application.id },
    });
  }

  /**
   * 다음 할 일 상자를 눌렀을 때. 할 일 화면을 여는 상태만 누를 수 있다(11/16 결정, -804).
   * 기다리기 상태는 화면에서 할 수 있는 일이 상태 바꾸기뿐이라 null이고, 상자는 글자만 보인다.
   * 상태 모름은 화면 대신 지금처럼 진행 단계 수정 팝오버를 연다.
   */
  function getNextTaskPress(): (() => void) | null {
    if (isUnknown) {
      return openMenu;
    }
    return isNextTaskOpenable(application.status) ? openTasks : null;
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

  const nextTaskPress = getNextTaskPress();
  // 카드를 눌렀을 때. 공고가 있으면 공고 상세로 간다. 공고를 연결하지 않은 직접 입력 기록은 공고 상세가 없어,
  // 할 일 화면을 여는 상태(다음 할 일 상자와 같은 기준)면 할 일 화면으로 가고, 기다리기·상태 모름이면 누를 수 없다(-821).
  const cardPress =
    noticeId !== null
      ? () => router.push({ pathname: '/announcements/[id]', params: { id: noticeId } })
      : !isUnknown && isNextTaskOpenable(application.status)
        ? openTasks
        : undefined;

  return (
    // 카드 빈 곳을 누르면 공고 상세로 간다. 안에 「수정」 같은 버튼이 있어 카드 자체는 접근성 요소로 묶지 않고
    // (묶으면 안쪽 버튼을 화면 낭독기가 못 찾고, 웹에서는 button 안에 button이 된다) 공고명을 링크로 둔다.
    <Pressable
      accessible={false}
      disabled={cardPress === undefined}
      onPress={cardPress}
      style={styles.container}
    >
      <View style={styles.titleRow}>
        <AgencyLogo agency={application.agency} />
        <Text
          accessibilityRole={cardPress ? 'link' : undefined}
          accessibilityHint={
            cardPress === undefined
              ? undefined
              : noticeId === null
                ? '할 일 화면으로 이동'
                : '공고 상세로 이동'
          }
          onPress={cardPress}
          style={styles.title}
          numberOfLines={1}
        >
          {application.title}
        </Text>
        {application.isCorrected && <Badge label="정정" tone="error" />}
        {/* 진행 중 기록은 신청은 한 것이라, 단계를 아직 안 알려 줬어도 지금 단계를 「신청 완료」로 쓴다(11/15).
            서류를 냈으면 「서류 제출 완료」(-840). */}
        <Animated.View style={{ opacity: badgeOpacity }}>
          <Badge label={badgeLabel} tone="info" />
        </Animated.View>
      </View>

      <View style={styles.info}>
        {application.house !== null && (
          <Text style={styles.house} numberOfLines={1}>
            {getHouseText(application.house.houseType)}
          </Text>
        )}
        {application.summary !== '' && <Text style={styles.summary}>{application.summary}</Text>}
      </View>

      <View style={styles.stepHeader}>
        <Text style={styles.stepHeaderLabel}>진행 단계</Text>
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

      <StatusSteps
        statusFlow={shownFlow}
        status={application.status}
        isAnimated={isStepFillAnimated}
        onFillEnd={onStepFillEnd}
        isDocumentSubmitted={isDocumentSubmitted}
      />

      {nextTask && (
        <NextTaskBox onPress={nextTaskPress} hint={isUnknown ? '진행 단계 고르기' : '할 일 보기'}>
          <View style={styles.nextTaskHeader}>
            <Text style={styles.nextTaskHeaderLabel}>다음 할 일</Text>
            {nextTask.daysLeft !== null && (
              <View style={styles.daysLeftChip}>
                <Text style={styles.daysLeftLabel}>{getDaysLeftLabel(nextTask.daysLeft)}</Text>
              </View>
            )}
          </View>
          <View style={styles.nextTaskTitleRow}>
            {/* 상태 모름(「진행 단계 알려 주기」)도 다른 할 일처럼 화살표를 오른쪽 끝에 둔다(Figma 5.2/신청 카드 「열기 화살표」, 11/16). */}
            <Animated.Text
              style={[
                styles.nextTaskTitle,
                isUnknown && styles.unknownActionTitle,
                { opacity: nextTaskOpacity },
              ]}
            >
              {nextTask.title}
            </Animated.Text>
            {nextTaskPress !== null && (
              <Icon name="chevron-right" size={18} color={colors.iconInactive} />
            )}
          </View>
          {isUnknown && (
            <Text style={styles.dueLine}>현재 단계를 알려 주면 다음 할 일을 안내해요</Text>
          )}
          {!isUnknown && (nextTask.dueText !== null || documentParts !== null) && (
            <Text style={styles.dueLine}>
              {[nextTask.dueText, documentParts?.text.trim() ? documentParts.text : null]
                .filter((part): part is string => part !== null)
                .join(' · ')}
              {documentParts?.count && <Text style={styles.dueCount}>{documentParts.count}</Text>}
            </Text>
          )}
        </NextTaskBox>
      )}

      {noticeBar !== null && (
        <MultipleApplicationNoticeBar
          bar={noticeBar}
          status={application.status}
          onPress={onNoticeWarningPress}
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

/**
 * 다음 할 일 회색 상자. 누를 곳이 있으면 버튼, 없으면 글자만 보이는 칸이다(11/16 결정, -804).
 * 누를 수 없는 상자는 눌러도 아무 데도 가지 않는다. 카드의 공고 상세 이동이 상자까지 번지지 않게
 * 누름을 받아 버린다(11/16 사용자 결정, -821). 초점·화면 낭독기에는 잡히지 않게 해 웹에서 tabindex도 남기지 않는다.
 */
function ignorePress() {}

function NextTaskBox({
  onPress,
  hint,
  children,
}: {
  onPress: (() => void) | null;
  hint: string;
  children: ReactNode;
}) {
  if (onPress === null) {
    return (
      <Pressable accessible={false} focusable={false} onPress={ignorePress} style={styles.nextTask}>
        {children}
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={hint}
      onPress={onPress}
      style={styles.nextTask}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Figma 흰 카드 + 그림자(모서리 20). 홈 카드와 같은 그림자다.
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
  title: {
    ...textStyles.body16Bold,
    flex: 1,
    color: colors.textPrimary,
  },
  info: {
    gap: spacing[4],
  },
  house: {
    ...textStyles.body14Medium,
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
  nextTask: {
    gap: spacing[4],
    padding: spacing[12],
    borderRadius: radius[10],
    backgroundColor: colors.bgSubtle,
  },
  nextTaskHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[6],
  },
  // 단계 라벨과 같은 카드라 같이 Caption/12로 올린다. 혼자 11이면 더 작아 보인다(-851).
  nextTaskHeaderLabel: {
    ...textStyles.caption12Bold,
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
    ...textStyles.caption12Bold,
    color: colors.statusError,
  },
  nextTaskTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  nextTaskTitle: {
    ...textStyles.body16Bold,
    flex: 1,
    color: colors.textPrimary,
  },
  unknownActionTitle: {
    color: colors.textAccent,
  },
  dueLine: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  dueCount: {
    ...textStyles.caption12Bold,
  },
});
