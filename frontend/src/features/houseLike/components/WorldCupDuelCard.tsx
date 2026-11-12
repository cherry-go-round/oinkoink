import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { FloorPlanItem } from '@/features/announcementDetail/types';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { HouseLike } from '../types';
import { getHouseDistrict, getHouseRentText, getHouseTitle } from '../worldCup';
import { HousePhoto } from './HousePhoto';

interface WorldCupDuelCardProps {
  house: HouseLike;
  /** 사진 묶음에 함께 넣을 이 주택형 평면도(-739). 없으면 undefined */
  floorPlan?: FloorPlanItem;
  /** 어필 한 마디. 없으면 말풍선을 띄우지 않는다 */
  appealText: string | null;
  /** 「직장까지 대중교통 35분」. 장소·경로가 없으면 null(줄 숨김) */
  commuteText: string | null;
  onPress: () => void;
}

/**
 * 04-1 대결 카드(Figma 09 `1776:796`). 사진 · 「이름 · 전용 n㎡」와 오른쪽 자치구 · 보증금·월세 크게 · 출퇴근 시간
 * (11/10 결정). 어필 한 마디는 사진 위 말풍선이다. 카드 전체를 누르면 이 주택이 올라간다.
 */
export function WorldCupDuelCard({
  house,
  floorPlan,
  appealText,
  commuteText,
  onPress,
}: WorldCupDuelCardProps) {
  const rent = getHouseRentText(house);
  const district = getHouseDistrict(house);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${getHouseTitle(house)} 고르기`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      {appealText ? (
        <View style={styles.bubble}>
          <Text style={styles.bubbleText}>{appealText}</Text>
        </View>
      ) : null}
      <HousePhoto house={house} floorPlan={floorPlan} style={styles.photo} />
      <View style={styles.titleRow}>
        <Text style={styles.title} numberOfLines={2}>
          {getHouseTitle(house)}
        </Text>
        {district ? <Text style={styles.district}>{district}</Text> : null}
      </View>
      <View style={styles.amounts}>
        <View style={styles.amount}>
          <Text style={styles.amountLabel}>보증금</Text>
          <Text style={styles.amountValue}>{rent.deposit}</Text>
        </View>
        <View style={styles.amount}>
          <Text style={styles.amountLabel}>월 임대료</Text>
          <Text style={styles.amountValue}>{rent.monthlyRent}</Text>
        </View>
      </View>
      {rent.isConditional ? <Text style={styles.meta}>조건에 따라 달라요</Text> : null}
      {commuteText ? <Text style={styles.commute}>{commuteText}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing[8],
    padding: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  cardPressed: {
    borderColor: colors.textAccent,
    backgroundColor: colors.surfaceSelected,
  },
  bubble: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing[12],
    paddingVertical: fineSpacing[6],
    borderRadius: radius.full,
    backgroundColor: colors.bgInfo,
  },
  bubbleText: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  photo: {
    height: sizes.worldCupPhotoHeight,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[8],
  },
  title: {
    ...textStyles.body16Bold,
    flex: 1,
    color: colors.textPrimary,
  },
  district: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  amounts: {
    flexDirection: 'row',
    gap: spacing[24],
  },
  amount: {
    // 금액이 범위(F1 `rentRange`)면 두 칸이 카드보다 길어져, 칸을 줄이고 글자를 줄바꿈한다.
    flexShrink: 1,
    gap: fineSpacing[2],
  },
  amountLabel: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  amountValue: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  meta: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  commute: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});
