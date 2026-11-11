import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { getAsOfDate } from '@/features/announcements/receipt';
import type { SavedHouseItem } from '@/features/houseLike/types';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getDaysLeft, getDueText } from '../nextAction';
import { AgencyLogo } from './AgencyLogo';
import { HouseViewLink } from './HouseViewLink';

interface SavedHouseCardProps {
  item: SavedHouseItem;
  /** F6 `asOf`. D-day 기준 */
  asOf: string;
}

/**
 * 신청 관리 「진행 중」 탭 맨 위 「저장됨」 카드(05, Figma 09 `1776:2574`, F6). 신청 기록이 아직 없는 공고의 저장한 주택이다.
 * 진행 단계 「아직 신청 전」, 다음 할 일 「신청하기 · 접수 마감」, 「주택 바로보기 ›」. 카드를 누르면 공고 상세로 간다.
 * 고른 주택 이름 줄은 두지 않는다(-538).
 */
export function SavedHouseCard({ item, asOf }: SavedHouseCardProps) {
  const schedule = item.nextSchedule;
  const daysLeft = schedule ? getDaysLeft(schedule, getAsOfDate(asOf)) : null;

  function openNotice() {
    router.push({ pathname: '/announcements/[id]', params: { id: item.noticeId } });
  }

  return (
    <Pressable accessible={false} onPress={openNotice} style={styles.container}>
      <View style={styles.titleRow}>
        <AgencyLogo agency={item.agency} />
        <Text
          accessibilityRole="link"
          accessibilityHint="공고 상세로 이동"
          onPress={openNotice}
          style={styles.title}
          numberOfLines={1}
        >
          {item.noticeTitle}
        </Text>
        {item.corrected && <Badge label="정정" tone="error" />}
        <Badge label="저장됨" />
      </View>
      <HouseViewLink
        noticeId={item.noticeId}
        house={{ recruitUnitId: item.recruitUnitId, houseType: item.houseType }}
      />

      <Text style={styles.stepHeaderLabel}>진행 단계</Text>
      <View style={styles.beforeApply}>
        <Text style={styles.beforeApplyTitle}>아직 신청 전이에요</Text>
        <Text style={styles.dueLine}>신청 기록을 등록하면 진행 단계가 시작돼요</Text>
      </View>

      <View style={styles.nextAction}>
        <View style={styles.nextActionHeader}>
          <Text style={styles.nextActionHeaderLabel}>다음 할 일</Text>
          {daysLeft !== null && (
            <View style={styles.daysLeftChip}>
              <Text style={styles.daysLeftLabel}>{daysLeft === 0 ? 'D-day' : `D-${daysLeft}`}</Text>
            </View>
          )}
        </View>
        <Text style={styles.nextActionTitle}>신청하기</Text>
        <Text style={styles.dueLine}>{schedule ? getDueText(schedule) : '접수 마감'}</Text>
      </View>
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
  stepHeaderLabel: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  beforeApply: {
    gap: fineSpacing[2],
    padding: spacing[12],
    borderRadius: radius[10],
    backgroundColor: colors.bgInfo,
  },
  beforeApplyTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  // 연회색(color/bg/subtle): 다음 할 일 상자. 진행 중 카드와 같다.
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
  dueLine: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});
