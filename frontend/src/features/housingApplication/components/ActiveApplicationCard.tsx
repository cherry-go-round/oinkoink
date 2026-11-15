import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { Icon } from '@/components/Icon';
import { ProgressEditMenu, type MenuAnchor } from '@/components/ProgressEditMenu';
import { LinkLabel } from '@/components/LinkLabel';
import { cardShadow, colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import {
  ALL_STATUS_OPTIONS,
  STATUS_FLOWS,
  STATUS_LABELS,
  type HousingApplicationStatus,
  type TerminationReason,
} from '@/utils/statusFlow';

import type { NoticeBar } from '@/features/multipleApplication/cardBar';
import { MultipleApplicationNoticeBar } from '@/features/multipleApplication/components/MultipleApplicationNoticeBar';

import { getHouseText } from '../cardText';
import type { DocumentProgressSummary } from '../documentProgress';
import { useDocumentProgress } from '../hooks/useDocumentProgress';
import type { ApplicationListItem } from '../types';
import { AgencyLogo } from './AgencyLogo';
import { StatusSteps } from './StatusSteps';

interface ActiveApplicationCardProps {
  application: ApplicationListItem;
  /** 중복신청 안내 한 줄(B15). 없으면 null */
  noticeBar: NoticeBar | null;
  onStatusChange: (applicationId: string, status: HousingApplicationStatus) => void;
  onTerminate: (applicationId: string, reason: TerminationReason) => void;
  /** 붉은 바(앞으로 영향·지금 제한)를 누르면 안내 시트를 연다. 남색 줄(상태 확인)은 카드가 진행 단계 메뉴를 연다 */
  onNoticeWarningPress: (bar: NoticeBar) => void;
}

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
    : { text: `해당하면 내는 서류 ${documentProgress.conditionalCount}개`, count: null };
}

/**
 * 신청 관리 진행 중 카드(Figma 08 세 탭 확정 `2555:3612`, -795).
 * 공고명·상태 배지 / 주택·유형 줄 / 진행 단계 + 「수정 ⌄」 / 다음 할 일 상자 / 중복신청 안내 한 줄.
 * 카드 빈 곳은 그 공고 상세로 간다. 공고를 연결하지 않은 직접 입력 기록은 공고가 없어 신청 상세로 가고,
 * 진행 막대 대신 현재 상태 한 줄을 보인다.
 */
export function ActiveApplicationCard({
  application,
  noticeBar,
  onStatusChange,
  onTerminate,
  onNoticeWarningPress,
}: ActiveApplicationCardProps) {
  const editButtonRef = useRef<View>(null);
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);

  const statusFlow = application.statusFlow ? STATUS_FLOWS[application.statusFlow] : null;
  const isUnknown = application.status === 'UNKNOWN';
  const nextTask = application.nextTask;
  // 서류 준비 수는 서류 단계 카드만 B22로 받는다(명세 「신청 관리 호출 구성」, -621).
  const documentProgress = useDocumentProgress(
    application.id,
    nextTask !== null && application.status === 'DOCUMENT_TARGET',
  );
  const documentParts = documentProgress ? getDocumentParts(documentProgress) : null;
  const noticeId = application.noticeId;

  function openNotice() {
    if (noticeId === null) {
      openDetail();
      return;
    }
    router.push({ pathname: '/announcements/[id]', params: { id: noticeId } });
  }

  // 다음 할 일 상자. 할 일 화면이 생기기 전까지는 할 일·서류·제출 기록이 있는 신청 상세로 간다(-804 전까지).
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

  function handleNoticeBarPress(bar: NoticeBar) {
    if (bar.tone === 'check') {
      openMenu();
    } else {
      onNoticeWarningPress(bar);
    }
  }

  return (
    // 카드 빈 곳을 누르면 공고 상세로 간다. 안에 「수정」 같은 버튼이 있어 카드 자체는 접근성 요소로 묶지 않고
    // (묶으면 안쪽 버튼을 화면 낭독기가 못 찾고, 웹에서는 button 안에 button이 된다) 공고명을 링크로 둔다.
    <Pressable accessible={false} onPress={openNotice} style={styles.container}>
      <View style={styles.titleRow}>
        <AgencyLogo agency={application.agency} />
        <Text
          accessibilityRole="link"
          accessibilityHint={noticeId === null ? '신청 상세로 이동' : '공고 상세로 이동'}
          onPress={openNotice}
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

      <View style={styles.info}>
        {application.house !== null && (
          <Text style={styles.house} numberOfLines={1}>
            {getHouseText(application.house.houseType)}
          </Text>
        )}
        <Text style={styles.summary}>{application.summary}</Text>
      </View>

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

      {nextTask && (
        <Pressable
          accessibilityRole="button"
          accessibilityHint={isUnknown ? '진행 단계 고르기' : '할 일 보기'}
          onPress={isUnknown ? openMenu : openDetail}
          style={styles.nextTask}
        >
          <View style={styles.nextTaskHeader}>
            <Text style={styles.nextTaskHeaderLabel}>다음 할 일</Text>
            {nextTask.daysLeft !== null && (
              <View style={styles.daysLeftChip}>
                <Text style={styles.daysLeftLabel}>{getDaysLeftLabel(nextTask.daysLeft)}</Text>
              </View>
            )}
          </View>
          <View style={styles.nextTaskTitleRow}>
            {isUnknown ? (
              <LinkLabel label={nextTask.title} style={styles.unknownActionTitle} />
            ) : (
              <Text style={styles.nextTaskTitle}>{nextTask.title}</Text>
            )}
            {!isUnknown && <Icon name="chevron-right" size={18} color={colors.iconInactive} />}
          </View>
          {isUnknown && (
            <Text style={styles.dueLine}>알려 주면 다음 할 일과 일정을 보여 드려요</Text>
          )}
          {!isUnknown && (nextTask.dueText !== null || documentParts !== null) && (
            <Text style={styles.dueLine}>
              {[nextTask.dueText, documentParts?.text.trim() ? documentParts.text : null]
                .filter((part): part is string => part !== null)
                .join(' · ')}
              {documentParts?.count && <Text style={styles.dueCount}>{documentParts.count}</Text>}
            </Text>
          )}
        </Pressable>
      )}

      {noticeBar !== null && (
        <MultipleApplicationNoticeBar bar={noticeBar} onPress={handleNoticeBarPress} />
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
  nextTaskHeaderLabel: {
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
    ...textStyles.body16Bold,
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
