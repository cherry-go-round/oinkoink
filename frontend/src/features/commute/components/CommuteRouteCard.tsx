import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  getFareText,
  getLegColor,
  getLegWeight,
  getModeLabel,
  getRouteBadge,
  getRouteSummary,
  getRouteTitle,
} from '../commuteDisplay';
import { useCommuteRoute } from '../hooks/useCommuteRoute';
import type { CommuteOrigin, MemberPlace } from '../types';

interface CommuteRouteCardProps {
  place: MemberPlace;
  origin: CommuteOrigin;
}

/**
 * 고른 장소까지의 대중교통 경로 카드(A29, -627). 위에서부터 요금, 「직장까지 27분 걸려요」, 구간 막대, 구간 목록.
 * 경로가 없거나 불러오지 못하면 그 문구만 보인다.
 */
export function CommuteRouteCard({ place, origin }: CommuteRouteCardProps) {
  const { data: route, error, isLoading, reload } = useCommuteRoute(place.placeId, origin);

  if (isLoading) {
    return (
      <View style={styles.card}>
        <Text style={styles.meta}>경로를 찾고 있어요…</Text>
      </View>
    );
  }
  if (error || !route || route.status === 'UNAVAILABLE') {
    return (
      <View style={styles.card}>
        <Text style={styles.message}>지금은 경로를 불러올 수 없어요</Text>
        <Pressable accessibilityRole="button" onPress={reload} hitSlop={spacing[8]}>
          <Text style={styles.link}>다시 시도</Text>
        </Pressable>
      </View>
    );
  }
  if (route.status === 'NO_ROUTE' || route.totalMinutes == null) {
    return (
      <View style={styles.card}>
        <Text style={styles.message}>대중교통 경로를 찾지 못했어요</Text>
        <Text style={styles.meta}>너무 가깝거나 주변에 정류장이 없을 수 있어요.</Text>
      </View>
    );
  }

  const fareText = getFareText(route.fare);
  return (
    <View style={styles.card}>
      <Text style={styles.meta}>
        <Text style={styles.accent}>최소 시간</Text>
        {fareText ? ` | ${fareText}` : ''}
      </Text>
      <Text style={styles.title}>{getRouteTitle(place.label, route.totalMinutes)}</Text>
      <Text style={styles.meta}>{getRouteSummary(route.transferCount, route.walkMinutes)}</Text>
      <View style={styles.bar} accessibilityLabel="구간별 시간">
        {route.legs.map((leg, index) => (
          <View
            key={`${leg.mode}-${index}`}
            style={[styles.segment, { flex: getLegWeight(leg), backgroundColor: getLegColor(leg) }]}
          >
            {leg.minutes >= 3 ? (
              <Text style={styles.segmentLabel} numberOfLines={1}>
                {`${leg.minutes}분`}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
      <View style={styles.legs}>
        {route.legs.map((leg, index) => {
          const badge = getRouteBadge(leg.routeName);
          return (
            <View key={`${leg.mode}-${index}`} style={styles.legRow}>
              <View style={[styles.dot, { backgroundColor: getLegColor(leg) }]} />
              <Text style={styles.legMode}>{getModeLabel(leg.mode)}</Text>
              {badge ? (
                <View style={[styles.badge, { backgroundColor: getLegColor(leg) }]}>
                  <Text style={styles.badgeLabel} numberOfLines={1}>
                    {badge}
                  </Text>
                </View>
              ) : null}
              <Text style={styles.legPlace} numberOfLines={1}>
                {leg.startName ?? ''}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing[8],
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.surface,
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  message: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  meta: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  accent: {
    ...textStyles.caption12Bold,
    color: colors.calendarSaturday,
  },
  link: {
    ...textStyles.body14Medium,
    color: colors.textAccent,
  },
  bar: {
    flexDirection: 'row',
    height: 24,
    gap: fineSpacing[2],
    marginTop: fineSpacing[6],
    overflow: 'hidden',
    borderRadius: radius.full,
  },
  segment: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentLabel: {
    ...textStyles.caption11Medium,
    color: colors.textInverse,
  },
  legs: {
    gap: spacing[8],
    marginTop: fineSpacing[6],
  },
  legRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radius.full,
  },
  legMode: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
  badge: {
    paddingHorizontal: fineSpacing[6],
    paddingVertical: fineSpacing[2],
    borderRadius: radius.full,
  },
  badgeLabel: {
    ...textStyles.caption12Bold,
    color: colors.textInverse,
  },
  legPlace: {
    ...textStyles.body14Regular,
    flex: 1,
    color: colors.textSecondary,
  },
});
