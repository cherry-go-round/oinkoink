import { Fragment, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Tossface } from '@/components/Tossface';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  canShowSegmentLabel,
  formatDuration,
  getFareText,
  getLegColor,
  getLegWeight,
  getModeLabel,
  getModeTossface,
  getRouteBadge,
  getRouteSummary,
  getRouteTitle,
} from '../commuteDisplay';
import { useCommuteRoute } from '../hooks/useCommuteRoute';
import type { CommuteLeg, CommuteOrigin, MemberPlace } from '../types';

interface CommuteRouteCardProps {
  place: MemberPlace;
  origin: CommuteOrigin;
  /** 「수정」을 누르면(장소 이름·위치 고치기 시트) */
  onEditPress: () => void;
}

/** 구간 막대 한 칸. 폭은 시간에 비례하고, 3분 이상이면서 글자가 다 들어갈 때만 시간을 적는다(-788) */
function LegSegment({ leg }: { leg: CommuteLeg }) {
  const [width, setWidth] = useState(0);
  const label = formatDuration(leg.minutes);
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[styles.segment, { flex: getLegWeight(leg), backgroundColor: getLegColor(leg) }]}
    >
      {leg.minutes >= 3 && canShowSegmentLabel(label, width) ? (
        <Text style={styles.segmentLabel} numberOfLines={1}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

/** 구간 점 사이 세로 점선(점 가운데 아래). RN 점선 테두리는 안드로이드에서 고르지 않아 작은 점 셋으로 그린다 */
function LegConnector() {
  return (
    <View style={styles.connector}>
      <View style={styles.connectorDot} />
      <View style={styles.connectorDot} />
      <View style={styles.connectorDot} />
    </View>
  );
}

/**
 * 고른 장소까지의 대중교통 경로 카드(A29, -627, Figma 제안 E -746). 위에서부터 장소 이름 + 「수정」,
 * 「직장까지 27분 걸려요」, 환승·도보·요금, 구간 막대, 구간 목록. 경로가 없거나 불러오지 못하면 그 문구만 보인다.
 * 구간 목록은 색 점 + 점선 + 수단 그림(토스페이스) 타임라인이다.
 */
export function CommuteRouteCard({ place, origin, onEditPress }: CommuteRouteCardProps) {
  const { data: route, error, isLoading, reload } = useCommuteRoute(place.placeId, origin);
  const placeRow = (
    <View style={styles.placeRow}>
      <Text style={styles.placeName} numberOfLines={1}>
        {place.name}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${place.label} 장소 수정`}
        onPress={onEditPress}
        hitSlop={spacing[12]}
      >
        <Text style={styles.editLabel}>수정</Text>
      </Pressable>
    </View>
  );

  if (isLoading) {
    return (
      <View style={styles.card}>
        {placeRow}
        <Text style={styles.meta}>경로를 찾고 있어요…</Text>
      </View>
    );
  }
  if (error || !route || route.status === 'UNAVAILABLE') {
    return (
      <View style={styles.card}>
        {placeRow}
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
        {placeRow}
        <Text style={styles.message}>대중교통 경로를 찾지 못했어요</Text>
        <Text style={styles.meta}>너무 가깝거나 주변에 정류장이 없을 수 있어요.</Text>
      </View>
    );
  }

  const summary = [getRouteSummary(route.transferCount, route.walkMinutes), getFareText(route.fare)]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={styles.card}>
      {placeRow}
      <Text style={styles.title}>{getRouteTitle(place.label, route.totalMinutes)}</Text>
      {summary ? <Text style={styles.meta}>{summary}</Text> : null}
      <View style={styles.bar} accessibilityLabel="구간별 시간">
        {route.legs.map((leg, index) => (
          <LegSegment key={`${leg.mode}-${index}`} leg={leg} />
        ))}
      </View>
      <View style={styles.legs}>
        {route.legs.map((leg, index) => {
          const badge = getRouteBadge(leg.routeName);
          const tossface = getModeTossface(leg.mode);
          return (
            <Fragment key={`${leg.mode}-${index}`}>
              {index > 0 ? <LegConnector /> : null}
              <View style={styles.legRow}>
                <View style={[styles.dot, { backgroundColor: getLegColor(leg) }]} />
                {tossface ? (
                  <Tossface name={tossface} size={24} />
                ) : (
                  <View style={styles.legIconSpace} />
                )}
                <View style={styles.legText}>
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
              </View>
            </Fragment>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // 연회색 상자(Figma 제안 E `2174:641`)
  card: {
    gap: spacing[8],
    padding: spacing[16],
    borderRadius: radius[20],
    backgroundColor: colors.bgSubtle,
  },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
  },
  placeName: {
    ...textStyles.body14Medium,
    flex: 1,
    color: colors.textPrimary,
  },
  editLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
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
    marginTop: fineSpacing[6],
  },
  legRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[10],
    height: sizes.commuteLegRowHeight,
  },
  dot: {
    width: sizes.commuteLegDot,
    height: sizes.commuteLegDot,
    borderRadius: radius.full,
  },
  legIconSpace: {
    width: sizes.commuteLegIcon,
  },
  // 점(8) 가운데 아래로 작은 점 셋
  connector: {
    justifyContent: 'center',
    gap: fineSpacing[2],
    width: sizes.commuteLegDot,
    height: sizes.commuteLegConnectorHeight,
    alignItems: 'center',
  },
  connectorDot: {
    width: 2,
    height: 2,
    borderRadius: radius.full,
    backgroundColor: colors.textDisabled,
  },
  legText: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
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
