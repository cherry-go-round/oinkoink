import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { SheetModal } from '@/components/SheetModal';
import { Tossface } from '@/components/Tossface';
import { getPlaceTossface } from '@/features/noticeDetail/complexMap';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { HouseLike } from '../types';
import { getHouseName } from '../worldCup';
import { listLifestyleGroups } from '../worldCupCompare';

interface LifestyleCompareSheetProps {
  /** 대결 카드 차례와 같다(위 카드가 왼쪽) */
  left: HouseLike;
  right: HouseLike;
  onClose: () => void;
}

/**
 * 생활환경 모두 비교하기 시트(Figma 05-2 확정 `2327:24342`, -790). 전체 높이 시트에 11가지를 묶음별로 두고
 * 두 주택의 가장 가까운 시설 거리를 나란히 보인다. 가까운 쪽은 굵게, 반경 밖은 「1km 밖」이다.
 */
export function LifestyleCompareSheet({ left, right, onClose }: LifestyleCompareSheetProps) {
  const insets = useSafeAreaInsets();
  const groups = listLifestyleGroups(left, right);

  return (
    <SheetModal
      onClose={onClose}
      backdropLabel="닫기"
      sheetStyle={[styles.sheet, { paddingBottom: insets.bottom }]}
    >
      {(close) => (
        <>
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={styles.title}>생활환경 비교</Text>
              <Text style={styles.description}>
                각 단지에서 가장 가까운 시설까지의 직선거리예요.
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="닫기"
              hitSlop={spacing[8]}
              onPress={close}
            >
              <Icon name="x" size={24} color={colors.textPrimary} />
            </Pressable>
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
        </>
      )}
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  // 전체 높이 시트(Figma `2327:24342`): 위에서 조금 내려와 멈춘다
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    top: spacing[40],
    paddingTop: spacing[24],
    paddingHorizontal: spacing[20],
    borderTopLeftRadius: radius[24],
    borderTopRightRadius: radius[24],
    backgroundColor: colors.surface,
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
