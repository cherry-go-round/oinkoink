import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { getApplicantTypeLabel, getSupplyClassLabel } from '@/features/announcementDetail/labels';
import { LinkLabel } from '@/components/LinkLabel';
import type { NoticeSummaryResponse } from '@/features/announcementDetail/types';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { HousingApplicationDetailResponse } from '../types';
import { HouseViewLink } from './HouseViewLink';

interface DetailHeaderProps {
  detail: HousingApplicationDetailResponse;
  /** A14. 공고에 연결하지 않았거나 아직 못 받았으면 null */
  notice: NoticeSummaryResponse | null;
}

/** 신청 구분 줄. 예: '청년 · 일반공급' */
function getTrackLine(detail: HousingApplicationDetailResponse): string | null {
  if (!detail.track) {
    return null;
  }
  const parts = [
    getApplicantTypeLabel(detail.track.applicantType),
    detail.track.supplyClass ? getSupplyClassLabel(detail.track.supplyClass) : null,
  ];
  return parts.filter((part): part is string => part !== null).join(' · ');
}

/**
 * 상세 머리말(Figma 07 `985:1826`·`1052:3218`). 기관·유형 칩, 공고명, 신청 구분, 「공고 상세 보기 ›」.
 * 직접 입력 기록은 「직접 입력」 칩과 입력한 공고명·공급기관만.
 */
export function DetailHeader({ detail, notice }: DetailHeaderProps) {
  const manualNotice = detail.manualNotice;
  const chipLabel = manualNotice
    ? '직접 입력'
    : [notice?.agency, notice?.supplyTypeName].filter(Boolean).join(' · ');
  const title = manualNotice ? manualNotice.name : (notice?.title ?? '');
  const subLine = manualNotice ? manualNotice.agency : getTrackLine(detail);
  const noticeId = detail.noticeId;
  const house = detail.house ?? null;

  return (
    <View style={styles.container}>
      {chipLabel !== '' && (
        <View style={styles.chip}>
          <Text style={styles.chipLabel}>{chipLabel}</Text>
        </View>
      )}
      <Text style={styles.title}>{title}</Text>
      {subLine && <Text style={styles.subLine}>{subLine}</Text>}
      {noticeId !== null && (
        <Pressable
          accessibilityRole="link"
          hitSlop={spacing[8]}
          onPress={() => router.push(`/announcements/${noticeId}`)}
        >
          <LinkLabel label="공고 상세 보기" style={styles.link} />
        </Pressable>
      )}
      {noticeId !== null && house !== null && <HouseViewLink noticeId={noticeId} house={house} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'flex-start',
    gap: spacing[8],
  },
  chip: {
    paddingVertical: fineSpacing[2],
    paddingHorizontal: spacing[8],
    borderRadius: radius.full,
    backgroundColor: colors.bgInfo,
  },
  chipLabel: {
    ...textStyles.caption11Bold,
    color: colors.textPrimary,
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  subLine: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  link: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});
