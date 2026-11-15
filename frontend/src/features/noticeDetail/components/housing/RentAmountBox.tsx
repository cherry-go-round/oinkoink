import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LinkLabel } from '@/components/LinkLabel';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  findBaseConversionStepIndex,
  formatWon,
  getIncompleteDirectionText,
  getRentAmountText,
  listRentRowNotes,
} from '../../labels';
import type { DepositConversionResponse, RentConditionRow } from '../../types';
import { DepositSlider } from './DepositSlider';

interface RentAmountBoxProps {
  row: RentConditionRow;
  /** 이 주택형의 보증금 전환(A18). 불러오는 중이거나 전환할 수 없으면 null */
  conversion: DepositConversionResponse | null;
  /** 호수 앞에 붙이는 신청 유형 이름. 예: '청년' */
  applicantTypeLabel: string | null;
  /** 이 행의 공고문 근거(A8 RENT_CONDITION)를 연다. 근거가 없으면 링크를 숨긴다 */
  onEvidencePress: () => void;
  /** 보증금 전환 막대에 손가락이 닿아 있는지. 화면이 그동안 세로 스크롤을 끈다(-789) */
  onSliderTouchChange?: (isActive: boolean) => void;
}

/**
 * 주택형별 금액 상자(Figma 주택 상세 확정 `2167:5231`). 호수(내 유형 굵게 · 전체) → 보증금 | 월 임대료 →
 * 보증금 전환 막대 → 공고문에서 확인하기. 막대를 끄는 동안 위 금액이 그 단계 값으로 바로 바뀐다(숫자 애니메이션 없음).
 * 다른 주택형을 고르면 화면이 이 상자를 새로 그려 「기본」으로 돌아간다.
 * 보증금 전환 칸은 계산할 수 있는 주택형(A18 AVAILABLE)에만 둔다. 규정 없음·기준 미확인·기본 금액 없음·불러오는 중·실패는
 * 빈 막대나 안내 문장 없이 칸째 뺀다(-780). 한 방향만 확정되면 막대 아래에 그 방향 안내 한 줄(-755).
 * 공고 미기재(NOT_STATED)는 「공고문에서 확인하기」도 뺀다(-750). 「공고 미기재」 아래 공고문 링크는 앞뒤가 맞지 않아서다.
 * 금액 아래 안내 줄은 시세 비율 단서뿐이다. 값 상태는 금액 칸의 상태어(공고 미기재·추후 개별 안내·확인 중)로만 말한다(-780).
 */
export function RentAmountBox({
  row,
  conversion,
  applicantTypeLabel,
  onEvidencePress,
  onSliderTouchChange,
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

  // 막대 아래 한 줄은 한 방향만 확정됐을 때 그 방향 안내뿐이다(-755)
  const conversionNote = isConvertible ? getIncompleteDirectionText(conversion) : null;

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

      {isConvertible ? (
        <>
          <View style={styles.divider} />
          <View style={styles.conversion}>
            <Text style={styles.conversionTitle}>보증금 전환</Text>
            <DepositSlider
              deposits={conversion.steps.map((item) => item.deposit)}
              index={stepIndex}
              baseIndex={baseIndex}
              onIndexChange={setChosenIndex}
              onTouchActiveChange={onSliderTouchChange}
            />
            {conversionNote ? <Text style={styles.note}>{conversionNote}</Text> : null}
          </View>
        </>
      ) : null}

      {!isNotStated && row.evidenceCount > 0 ? (
        <Pressable
          accessibilityRole="link"
          onPress={onEvidencePress}
          hitSlop={spacing[8]}
          style={styles.link}
        >
          <LinkLabel label="공고문에서 확인하기" style={styles.linkLabel} />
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
