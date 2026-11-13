import type { ReactNode } from 'react';
import { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { cardPressedShadow, cardShadow, colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { formatWon, formatWonRange, getRentStatusText } from '../../labels';
import type { RecruitUnit, SupplyFrame } from '../../types';

/** 누름(Figma 주택 탭 확정 주석 ③): 공고 카드와 같은 0.98배, 100ms */
const PRESSED_SCALE = 0.98;
const PRESS_DURATION = 100;

interface RecruitUnitCardProps {
  unit: RecruitUnit;
  /** 보일 이름(`getUnitDisplayName`, -767). 코드뿐인 이름에는 기관 단지명이 붙는다 */
  displayName: string;
  supplyFrame: SupplyFrame | null;
  onPress: () => void;
  /** 카드 오른쪽 위 찜 하트(-593). 카드 이동과 따로 눌린다. 내 유형 모집이 없는 주택은 null */
  likeButton: ReactNode;
  /** 이 공고에 저장한 주택이면 굵은 테두리와 「저장됨 · 이 공고에 신청할 주택」 띠(06, -594) */
  isSaved: boolean;
  /** 내 유형 모집이 있는 주택인지. false면 이름·금액을 차분한 색으로 그린다(-766) */
  isOffered?: boolean;
  /** 카드 아래 ⓘ 안내(지도에서 고른 모집 없는 주택, -766). 없으면 그리지 않는다 */
  note?: string | null;
}

/**
 * 주택 탭 카드(Figma 주택 탭 확정 `2271:19668`, A15 모집단위 하나): 이름 · 보증금·월 임대료 범위 · 면적·호수.
 * 공고 목록 카드와 같은 틀(흰 바탕, 모서리 20, 그림자)이고, 사진·지역 줄은 -766에서 뺐다(위치는 지도 화면).
 * 호별형·물색형은 같은 틀에서 그 공급 틀의 안내 줄만 바꾼다. 오른쪽 위에는 찜 하트를 둔다.
 * 누르는 동안 0.98배로 줄고 그림자가 약해진다. 「동작 줄이기」면 크기는 그대로 두고 그림자만 바뀐다.
 */
export function RecruitUnitCard({
  unit,
  displayName,
  supplyFrame,
  onPress,
  likeButton,
  isSaved,
  isOffered = true,
  note = null,
}: RecruitUnitCardProps) {
  const isReduceMotion = useReduceMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const metaItems = [
    unit.areaRange
      ? unit.areaRange.min === unit.areaRange.max
        ? `전용 ${unit.areaRange.min}㎡`
        : `전용 ${unit.areaRange.min}~${unit.areaRange.max}㎡`
      : null,
    unit.houseCount !== null ? `${unit.houseCount.toLocaleString()}호` : null,
  ].filter((item): item is string => item !== null);
  const priceRows = [
    unit.depositRange ? { label: '보증금', value: formatWonRange(unit.depositRange) } : null,
    unit.monthlyRentRange
      ? { label: '월 임대료', value: formatWonRange(unit.monthlyRentRange) }
      : null,
  ].filter((row): row is { label: string; value: string } => row !== null);

  function animateScale(toValue: number) {
    if (isReduceMotion) {
      return;
    }
    Animated.timing(scale, { toValue, duration: PRESS_DURATION, useNativeDriver: true }).start();
  }

  // 하트는 카드 버튼 밖 형제로 둔다(웹에서 버튼 안에 버튼을 넣을 수 없다).
  return (
    <View style={isSaved && styles.savedFrame}>
      {isSaved ? (
        <View style={styles.savedBand}>
          <Text style={styles.savedBandText}>저장됨 · 이 공고에 신청할 주택</Text>
        </View>
      ) : null}
      <View>
        <Pressable
          accessibilityRole="button"
          onPress={onPress}
          onPressIn={() => animateScale(PRESSED_SCALE)}
          onPressOut={() => animateScale(1)}
        >
          {({ pressed }) => (
            <Animated.View
              style={[
                styles.card,
                pressed && styles.cardPressed,
                isSaved && styles.savedCard,
                { transform: [{ scale }] },
              ]}
            >
              <Text style={[styles.name, !isOffered && styles.mutedName]}>{displayName}</Text>
              {priceRows.length > 0 ? (
                <View style={styles.prices}>
                  {priceRows.map((row) => (
                    <View key={row.label} style={styles.priceRow}>
                      <Text style={styles.priceLabel}>{row.label}</Text>
                      <Text style={[styles.price, !isOffered && styles.mutedPrice]}>
                        {row.value}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : (
                getNoPriceLines(unit, supplyFrame).map((line) => (
                  <Text key={line} style={styles.notice}>
                    {line}
                  </Text>
                ))
              )}
              {unit.rentConditional ? (
                <Text style={styles.notice}>신청 조건에 따라 금액이 달라요</Text>
              ) : null}
              {metaItems.length > 0 ? (
                <Text style={[styles.meta, !isOffered && styles.mutedMeta]}>
                  {metaItems.join(' · ')}
                </Text>
              ) : null}
              {note ? (
                <View style={styles.note}>
                  <Icon name="info" size={14} color={colors.iconInactive} />
                  <Text style={styles.noteText}>{note}</Text>
                </View>
              ) : null}
            </Animated.View>
          )}
        </Pressable>
        {likeButton ? <View style={styles.like}>{likeButton}</View> : null}
      </View>
    </View>
  );
}

/** 금액 범위가 없을 때 안내 줄. 물색형은 지원 한도, 호별형은 주택 목록 공개 여부, 그 밖은 값 상태 문구 */
function getNoPriceLines(unit: RecruitUnit, supplyFrame: SupplyFrame | null): string[] {
  if (supplyFrame === 'SEARCH') {
    return unit.supportLimitMax !== null
      ? [`지원 한도 최대 ${formatWon(unit.supportLimitMax)}`]
      : ['지원 한도는 주택 상세에서 확인'];
  }
  if (supplyFrame === 'UNIT' && unit.houseListPublic === false) {
    return ['주택 목록은 계약 시 안내돼요'];
  }
  const statusText = unit.rentStatus ? getRentStatusText(unit.rentStatus) : null;
  return [statusText ? `임대 조건 ${statusText}` : '임대 조건은 주택 상세에서 확인'];
}

const styles = StyleSheet.create({
  // 공고 카드(`NoticeCard`)와 같은 틀. 오른쪽은 하트 자리라 8만 둔다(Figma 16·8·16·16)
  card: {
    gap: fineSpacing[6],
    paddingTop: spacing[16],
    paddingRight: spacing[8],
    paddingBottom: spacing[16],
    paddingLeft: spacing[16],
    borderRadius: radius[20],
    backgroundColor: colors.surface,
    boxShadow: cardShadow,
  },
  cardPressed: {
    boxShadow: cardPressedShadow,
  },
  name: {
    ...textStyles.body16Bold,
    // 오른쪽 위 하트와 이름이 겹치지 않게 비운다.
    paddingRight: spacing[32],
    color: colors.textAccent,
  },
  mutedName: {
    color: colors.textPrimary,
  },
  prices: {
    gap: fineSpacing[2],
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  priceLabel: {
    ...textStyles.caption12Medium,
    width: sizes.housingPriceLabel,
    color: colors.textSecondary,
  },
  price: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
  mutedPrice: {
    color: colors.textSecondary,
  },
  notice: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  meta: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  mutedMeta: {
    color: colors.textMuted,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[6],
    marginTop: fineSpacing[6],
    marginRight: spacing[8],
    paddingVertical: spacing[8],
    paddingHorizontal: fineSpacing[10],
    borderRadius: radius[10],
    backgroundColor: colors.bgSubtle,
  },
  noteText: {
    ...textStyles.caption12Medium,
    flex: 1,
    color: colors.textSecondary,
  },
  savedFrame: {
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.textAccent,
    borderRadius: radius[20],
  },
  savedBand: {
    paddingHorizontal: spacing[12],
    paddingVertical: fineSpacing[6],
    backgroundColor: colors.textAccent,
  },
  savedBandText: {
    ...textStyles.caption12Bold,
    color: colors.textInverse,
  },
  savedCard: {
    borderRadius: 0,
    boxShadow: [],
  },
  // 44pt 누르는 영역을 카드 오른쪽 위 모서리에 붙인다.
  like: {
    position: 'absolute',
    top: fineSpacing[2],
    right: fineSpacing[2],
  },
});
