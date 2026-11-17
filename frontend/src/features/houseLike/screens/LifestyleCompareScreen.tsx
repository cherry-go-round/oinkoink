import { router } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { Tossface } from '@/components/Tossface';
import { getPlaceTossface } from '@/features/noticeDetail/complexMap';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { useHouseLikes } from '../hooks/useHouseLikes';
import type { HouseLike } from '../types';
import { getHouseName } from '../worldCup';
import { listLifestyleGroups } from '../worldCupCompare';

interface LifestyleCompareScreenProps {
  noticeId: string;
  trackId: string | null;
  /** 대결 카드 차례와 같다(위 카드가 왼쪽). `recruitUnitId:houseType` */
  leftKey: string;
  rightKey: string;
}

/** 주소에 싣는 주택 키. 한 공고 안에서 모집단위 × 주택형이면 하나로 정해진다 */
export function getHouseKey(house: HouseLike): string {
  return `${house.recruitUnitId}:${house.houseType}`;
}

function findHouse(houses: readonly HouseLike[], key: string): HouseLike | null {
  return houses.find((house) => getHouseKey(house) === key) ?? null;
}

/**
 * 생활환경 비교 페이지(Figma 05-2 확정 `2447:2`, 11/14). 시트였다가 페이지가 됐다 — 시트는 화면을 거의 다
 * 덮고도 안에서 또 스크롤돼 꼴이 맞지 않았다. 11가지를 묶음별로 두고 두 주택의 가장 가까운 시설 거리를
 * 나란히 보인다. 가까운 쪽은 굵게, 반경 밖은 「1km 밖」이다. 뒤로 가면 대결 화면이 스택에 그대로 남아 있다.
 */
export function LifestyleCompareScreen({
  noticeId,
  trackId,
  leftKey,
  rightKey,
}: LifestyleCompareScreenProps) {
  const likesRequest = useHouseLikes(noticeId, trackId);
  const likes = likesRequest.data?.likes ?? [];
  const left = findHouse(likes, leftKey);
  const right = findHouse(likes, rightKey);
  const isMissing = likesRequest.data !== null && (!left || !right);

  // 주소로 바로 들어와 비교할 두 주택이 없으면 공고 상세로 돌려보낸다(11/14 결정)
  useEffect(() => {
    if (isMissing) {
      router.replace({ pathname: '/announcements/[id]', params: { id: noticeId } });
    }
  }, [isMissing, noticeId]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="뒤로"
          hitSlop={spacing[8]}
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Icon name="chevron-left" size={24} color={colors.textPrimary} />
        </Pressable>
      </View>
      {left && right ? (
        <LifestyleCompareBody left={left} right={right} />
      ) : likesRequest.error ? (
        <ErrorState error={likesRequest.error} onRetryPress={likesRequest.reload} />
      ) : (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.textAccent} />
        </View>
      )}
    </SafeAreaView>
  );
}

function LifestyleCompareBody({ left, right }: { left: HouseLike; right: HouseLike }) {
  const groups = listLifestyleGroups(left, right);

  return (
    <View style={styles.body}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>생활환경 비교</Text>
          <Text style={styles.description}>각 단지에서 가장 가까운 시설까지의 직선거리예요.</Text>
        </View>
      </View>
      <View style={styles.columns}>
        <View style={styles.placeColumn} />
        <Text style={styles.columnName} numberOfLines={1}>
          {getHouseName(left)}
        </Text>
        <Text style={styles.columnName} numberOfLines={1}>
          {getHouseName(right)}
        </Text>
      </View>
      <ScrollView contentContainerStyle={styles.list}>
        {groups.map((group) => (
          <View key={group.title} style={styles.group}>
            <View style={styles.groupTitleChip}>
              <Text style={styles.groupTitle}>{group.title}</Text>
            </View>
            {group.rows.map((row) => {
              const tossface = getPlaceTossface(row.code);
              return (
                <View key={row.code} style={styles.row}>
                  <View style={styles.placeColumn}>
                    {tossface ? <Tossface name={tossface} size={16} /> : null}
                    <Text style={styles.placeLabel} numberOfLines={1}>
                      {row.label}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.distance,
                      row.left.isCloser && styles.distanceCloser,
                      row.left.isMissing && styles.distanceMissing,
                    ]}
                  >
                    {row.left.distanceText}
                  </Text>
                  <Text
                    style={[
                      styles.distance,
                      row.right.isCloser && styles.distanceCloser,
                      row.right.isMissing && styles.distanceMissing,
                    ]}
                  >
                    {row.right.distanceText}
                  </Text>
                </View>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  // 상단 바는 ‹ 뒤로만 둔다. 제목은 본문 맨 위에 크게 있다(Figma `2447:2`)
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: sizes.topAppBarHeight,
    paddingHorizontal: spacing[12],
  },
  backButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.likeTouch,
    height: sizes.likeTouch,
  },
  body: {
    flex: 1,
    paddingHorizontal: spacing[20],
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[12],
  },
  headerCopy: {
    flex: 1,
    gap: spacing[4],
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  columns: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing[8],
    paddingTop: spacing[20],
    paddingBottom: spacing[12],
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  columnName: {
    ...textStyles.caption12Bold,
    flex: 1,
    color: colors.textPrimary,
    textAlign: 'right',
  },
  list: {
    paddingBottom: spacing[32],
  },
  // 묶음 제목은 바로 아래 줄에 붙인다(시안 C: 띠 아래 0, 줄 높이 36으로 사이를 둔다)
  group: {
    paddingTop: spacing[32],
  },
  // 묶음 제목은 연회색 띠로 둔다(11/13 시안 C 채택, 11/14). 줄 이름과 크기가 비슷해 바탕이 없으면 묻힌다
  groupTitleChip: {
    alignSelf: 'flex-start',
    paddingVertical: spacing[4],
    paddingHorizontal: fineSpacing[10],
    borderRadius: radius[6],
    backgroundColor: colors.bgSubtle,
  },
  groupTitle: {
    ...textStyles.caption12Bold,
    color: colors.textPrimary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: sizes.lifestyleRow,
    gap: spacing[8],
  },
  placeColumn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[6],
    flex: 1,
  },
  placeLabel: {
    ...textStyles.body14Regular,
    color: colors.textPrimary,
  },
  distance: {
    ...textStyles.body14Regular,
    flex: 1,
    color: colors.textSecondary,
    textAlign: 'right',
  },
  distanceCloser: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  distanceMissing: {
    color: colors.textMuted,
  },
});
