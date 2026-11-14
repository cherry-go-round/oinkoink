import { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { Tossface } from '@/components/Tossface';
import { getPlaceTossface } from '@/features/noticeDetail/complexMap';
import type { ApplicantType } from '@/features/noticeDetail/types';
import { cardPressedShadow, cardShadow, colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { textStyles } from '@/theme/typography';

import type { HouseLike } from '../types';
import { getHouseName } from '../worldCup';
import {
  findNearestStation,
  listDuelFacilities,
  listDuelRows,
  NO_STATION_TEXT,
  type DuelFacility,
} from '../worldCupCompare';

/** 카드 누름(Figma 확정 메모 ④): 0.98배 + 그림자 약하게, 100ms */
const PRESSED_SCALE = 0.98;
const PRESS_DURATION = 100;

/** 노선 배지 색(서울교통공사 노선 색). 모르는 노선은 남색 */
const LINE_COLORS: Record<string, string> = {
  '1': '#0052A4',
  '2': '#009D3E',
  '3': '#EF7C1C',
  '4': '#00A5DE',
  '5': '#996CAC',
  '6': '#CD7C2F',
  '7': '#747F00',
  '8': '#E6186C',
  '9': '#BDB092',
  공항: '#0090D2',
  경춘: '#0C8E72',
  경의중앙: '#77C4A3',
  수인분당: '#F5A200',
  신분당: '#D4003B',
};

interface WorldCupDuelCardProps {
  house: HouseLike;
  /** 견줄 상대. 나은 값 옆에 차이를 적고, 시설은 가까운 쪽을 굵게 한다 */
  rival: HouseLike;
  /** 이 주택의 출퇴근 분(A29). 장소를 저장하지 않았으면 null */
  commuteMinutes: number | null;
  rivalCommuteMinutes: number | null;
  /** 주변 시설 네 번째 칸을 가르는 신청 유형. 모르면 편의점 */
  applicantType: ApplicantType | null;
  onPress: () => void;
}

/**
 * 04-1 대결 카드(Figma 05-2 확정 `2294:20111`, -790). 사진 없이 이름 → 가까운 역 → 비교 네 줄
 * (보증금 · 월 임대료 · 전용면적 · 직장까지) → 구분선 → 주변 시설 네 칸으로 두 주택을 같은 자리에서 견준다.
 * 나은 값 옆에만 차이를 적고(포인트 파랑), 시설은 가까운 쪽을 굵게 한다. 카드를 누르면 이 주택이 올라간다.
 */
export function WorldCupDuelCard({
  house,
  rival,
  commuteMinutes,
  rivalCommuteMinutes,
  applicantType,
  onPress,
}: WorldCupDuelCardProps) {
  const isReduceMotion = useReduceMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const station = findNearestStation(house);
  const rows = listDuelRows(house, rival, commuteMinutes, rivalCommuteMinutes);
  const facilities = listDuelFacilities(house, rival, applicantType);

  function animateScale(toValue: number) {
    if (isReduceMotion) {
      return;
    }
    Animated.timing(scale, {
      toValue,
      duration: PRESS_DURATION,
      useNativeDriver: true,
    }).start();
  }

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${getHouseName(house)} 고르기`}
        onPress={onPress}
        onPressIn={() => animateScale(PRESSED_SCALE)}
        onPressOut={() => animateScale(1)}
        style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      >
        <Text style={styles.title} numberOfLines={2}>
          {getHouseName(house)}
        </Text>
        {station ? (
          <View style={styles.station}>
            {station.lineBadges.length > 0 ? (
              <View style={styles.lineBadges}>
                {station.lineBadges.map((badge) => (
                  <View
                    key={badge}
                    style={[
                      styles.lineBadge,
                      { backgroundColor: LINE_COLORS[badge] ?? colors.textAccent },
                    ]}
                  >
                    <Text style={styles.lineBadgeText}>{badge}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            <Text style={styles.stationName}>{station.name}</Text>
            <Text style={styles.stationDistance}>{station.distanceText}</Text>
          </View>
        ) : (
          <Text style={styles.noStation}>{NO_STATION_TEXT}</Text>
        )}

        <View style={styles.rows}>
          {rows.map((row) => (
            <View key={row.label} style={styles.row}>
              <Text style={styles.rowLabel}>{row.label}</Text>
              <Text style={[styles.rowValue, row.isMissing && styles.rowValueMissing]}>
                {row.value}
              </Text>
              {row.differenceText ? (
                <Text style={styles.difference}>{row.differenceText}</Text>
              ) : null}
            </View>
          ))}
        </View>

        <View style={styles.divider} />

        <View style={styles.facilities}>
          {facilities.map((facility) => (
            <FacilityCell key={facility.code} facility={facility} />
          ))}
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** 주변 시설 한 칸: 그림 · 종류 이름 · 거리. 가까운 쪽은 거리를 굵게, 반경 밖은 흐리게 */
function FacilityCell({ facility }: { facility: DuelFacility }) {
  const tossface = getPlaceTossface(facility.code);

  return (
    <View style={styles.facility}>
      {tossface ? <Tossface name={tossface} size={16} /> : null}
      <Text style={styles.facilityLabel}>{facility.label}</Text>
      <Text
        style={[
          styles.facilityDistance,
          facility.isCloser && styles.facilityDistanceCloser,
          facility.isMissing && styles.facilityDistanceMissing,
        ]}
      >
        {facility.distanceText}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Figma `2294:20111`: 흰 카드, 모서리 20, 위아래 18 · 좌우 20
  card: {
    paddingVertical: fineSpacing[18],
    paddingHorizontal: spacing[20],
    borderRadius: radius[20],
    backgroundColor: colors.surface,
    boxShadow: cardShadow,
  },
  // 누르는 동안 그림자만 약하게(확정 메모 ④). 크기는 0.98로 따로 줄인다
  cardPressed: {
    boxShadow: cardPressedShadow,
  },
  // 공고 상세 주택 카드(`RecruitUnitCard`)와 같은 단 수: 이름 16 Bold · 금액 값 14 Bold.
  // Figma 대결 카드(18/16)보다 한 단 작아 세로 800인 폰에서도 두 카드가 들어간다(-790).
  title: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  station: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[6],
    marginTop: spacing[4],
  },
  lineBadges: {
    flexDirection: 'row',
    gap: fineSpacing[3],
  },
  lineBadge: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: sizes.lineBadge,
    height: sizes.lineBadge,
    paddingHorizontal: fineSpacing[5],
    borderRadius: radius.full,
  },
  lineBadgeText: {
    ...textStyles.caption11Bold,
    color: colors.textInverse,
  },
  stationName: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
  noStation: {
    ...textStyles.body14Regular,
    marginTop: spacing[4],
    color: colors.textMuted,
  },
  stationDistance: {
    ...textStyles.body14Regular,
    color: colors.textMuted,
  },
  rows: {
    gap: spacing[8],
    marginTop: fineSpacing[14],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowLabel: {
    ...textStyles.body14Regular,
    width: sizes.duelRowLabel,
    color: colors.textSecondary,
  },
  rowValue: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  rowValueMissing: {
    ...textStyles.body14Regular,
    color: colors.textMuted,
  },
  difference: {
    ...textStyles.caption12Bold,
    marginLeft: fineSpacing[6],
    color: colors.countAccent,
  },
  divider: {
    height: 1,
    marginTop: fineSpacing[14],
    backgroundColor: colors.divider,
  },
  facilities: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[8],
    marginTop: spacing[12],
  },
  // 두 칸씩 두 줄(Figma 295 안에서 143 두 칸)
  facility: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[5],
    width: '47%',
  },
  facilityLabel: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  facilityDistance: {
    ...textStyles.body14Regular,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  facilityDistanceCloser: {
    ...textStyles.body14Bold,
  },
  facilityDistanceMissing: {
    color: colors.textMuted,
  },
});
