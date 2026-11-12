import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LinkLabel } from '@/components/LinkLabel';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  findBaseConversionStepIndex,
  formatWon,
  getConversionStateText,
  getRentAmountText,
  getRentRowTitle,
  listRentRowNotes,
} from '../../labels';
import type { DepositConversionResponse, RentConditionRow } from '../../types';
import { DepositSlider } from './DepositSlider';

/** 보증금 전환을 그릴 수 없을 때 막대 아래 한 줄 */
const NO_CONVERSION_TEXT = '전환 기준을 확인하지 못했어요. 공고문에서 확인해 주세요.';

interface RentAmountBoxProps {
  row: RentConditionRow;
  /** 이 주택형의 보증금 전환(A18). 불러오는 중이거나 전환할 수 없으면 null */
  conversion: DepositConversionResponse | null;
  /** 보증금 전환을 불러오는 중 */
  isConversionLoading: boolean;
  /** 호수 앞에 붙이는 신청 유형 이름. 예: '청년' */
  applicantTypeLabel: string | null;
  /** 이 행의 공고문 근거(A8 RENT_CONDITION)를 연다. 근거가 없으면 링크를 숨긴다 */
  onEvidencePress: () => void;
}

/**
 * 주택형별 금액 상자(Figma 주택 상세 확정 `2167:5231`). 호수(내 유형 굵게 · 전체) → 보증금 | 월 임대료 →
 * 보증금 전환 막대 → 공고문에서 보기. 막대를 끄는 동안 위 금액이 그 단계 값으로 바로 바뀐다(숫자 애니메이션 없음).
 * 다른 주택형을 고르면 화면이 이 상자를 새로 그려 「기본」으로 돌아간다. 전환 기준이 없으면 회색 빈 막대와 안내 한 줄.
 * 금액이 공고에 없는 주택형(NOT_STATED)은 호수 · 금액(「공고 미기재」) · 안내 줄만 두고, 보증금 전환 칸과 「공고문에서 보기」를
 * 뺀다(-750). 기본 금액이 없으면 전환할 것도 없고, 「공고문에 금액이 없어요」 아래 공고문 링크는 앞뒤가 맞지 않아서다.
 */
export function RentAmountBox({
  row,
  conversion,
  isConversionLoading,
  applicantTypeLabel,
  onEvidencePress,
}: RentAmountBoxProps) {
  const isConvertible =
    conversion !== null && conversion.state === 'AVAILABLE' && conversion.steps.length > 1;
  const baseIndex = conversion && isConvertible ? findBaseConversionStepIndex(conversion) : 0;
  // 고르기 전(null)에는 「기본」. 보증금 전환을 늦게 받아도 기본 자리에서 시작한다.
  const [chosenIndex, setChosenIndex] = useState<number | null>(null);
  const stepIndex = chosenIndex ?? baseIndex;
  const step = isConvertible ? (conversion.steps[stepIndex] ?? null) : null;
  const depositText = step ? formatWon(step.deposit) : getRentAmountText(row, 'deposit');
  const monthlyRentText = step
    ? formatWon(step.monthlyRent)
    : getRentAmountText(row, 'monthlyRent');
  const notes = listRentRowNotes(row);
  const isNotStated = row.valueStatus === 'NOT_STATED';

  const { units } = row;
  const myUnitsText =
    units && units.track !== null ? `${applicantTypeLabel ?? '내 유형'} ${units.track}호` : null;
  const totalUnitsText = units && units.total !== null ? `전체 ${units.total}호` : null;

  let conversionNote: string | null = null;
  if (!isConvertible && !isConversionLoading) {
    conversionNote =
      (conversion && getConversionStateText(conversion.state, getRentRowTitle(row))) ??
      NO_CONVERSION_TEXT;
  }

  return (
    <View style={styles.box}>
      {myUnitsText || totalUnitsText ? (
        <Text style={styles.units}>
          {myUnitsText ? <Text style={styles.myUnits}>{myUnitsText}</Text> : null}
          {myUnitsText && totalUnitsText ? ' · ' : null}
          {totalUnitsText}
        </Text>
      ) : null}

      <View style={styles.amounts}>
        <View style={styles.amount}>
          <Text style={styles.amountLabel}>보증금</Text>
          <Text style={styles.amountValue} numberOfLines={1} adjustsFontSizeToFit>
            {depositText}
          </Text>
        </View>
        <View style={styles.amountDivider} />
        <View style={styles.amount}>
          <Text style={styles.amountLabel}>월 임대료</Text>
          <Text style={styles.amountValue} numberOfLines={1} adjustsFontSizeToFit>
            {monthlyRentText}
          </Text>
        </View>
      </View>
      {notes.map((note) => (
        <Text key={note} style={styles.note}>
          {note}
        </Text>
      ))}

      {isNotStated ? null : (
        <>
          <View style={styles.divider} />
          <View style={styles.conversion}>
            <Text style={styles.conversionTitle}>보증금 전환</Text>
            <DepositSlider
              deposits={isConvertible ? conversion.steps.map((item) => item.deposit) : []}
              index={stepIndex}
              baseIndex={baseIndex}
              onIndexChange={setChosenIndex}
            />
            {conversionNote ? <Text style={styles.note}>{conversionNote}</Text> : null}
          </View>
        </>
      )}

      {!isNotStated && row.evidenceCount > 0 ? (
        <Pressable
          accessibilityRole="link"
          onPress={onEvidencePress}
          hitSlop={spacing[8]}
          style={styles.link}
        >
          <LinkLabel label="공고문에서 보기" style={styles.linkLabel} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: fineSpacing[14],
    padding: spacing[16],
    borderRadius: radius[20],
    backgroundColor: colors.bgSubtle,
  },
  units: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
  myUnits: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
  amounts: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[16],
  },
  amount: {
    flex: 1,
    gap: fineSpacing[2],
  },
  amountLabel: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  amountValue: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  amountDivider: {
    width: 1,
    height: sizes.rentAmountDividerHeight,
    backgroundColor: colors.border,
  },
  note: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  conversion: {
    gap: spacing[8],
  },
  conversionTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  link: {
    alignSelf: 'flex-start',
  },
  linkLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});
