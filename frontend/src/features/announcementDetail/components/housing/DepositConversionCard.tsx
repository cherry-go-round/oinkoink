import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  calculateConvertedRent,
  formatManUnit,
  formatWon,
  getRentChangePerStep,
} from '../../labels';
import type { DepositConversionRule, HouseTypeCondition } from '../../types';
import { DepositSlider } from './DepositSlider';

interface DepositConversionCardProps {
  houseTypes: HouseTypeCondition[];
  rules: DepositConversionRule[];
  /** 공고문의 전환 조건 요약. 예: '전환율 연 6.0% · 100만 원 단위 · 계약할 때 신청해요' */
  sourceText: string | null;
}

/**
 * 보증금 전환 계산기(Figma `432:513`). 주택형을 고르고 보증금을 바꾸면 예상 월 임대료를 보여 준다.
 * 전환 조건이 없는 주택형도 고를 수 있고, 그때는 계산 없이 '공고 미기재'와 확인 안내만 보여 준다.
 */
export function DepositConversionCard({
  houseTypes,
  rules,
  sourceText,
}: DepositConversionCardProps) {
  const [selectedCode, setSelectedCode] = useState(
    () => rules[0]?.houseTypeCode ?? houseTypes[0]?.code ?? null,
  );
  // 주택형별로 옮긴 보증금을 기억해, 다른 주택형을 보고 와도 그대로 둔다.
  const [depositsByCode, setDepositsByCode] = useState<Record<string, number>>({});
  const rule = rules.find((item) => item.houseTypeCode === selectedCode) ?? null;
  const deposit = rule ? (depositsByCode[rule.houseTypeCode] ?? rule.baseDeposit) : null;
  const missingCodes = houseTypes
    .map((houseType) => houseType.code)
    .filter((code) => !rules.some((item) => item.houseTypeCode === code));

  function handleDepositChange(value: number) {
    if (rule) {
      setDepositsByCode((current) => ({ ...current, [rule.houseTypeCode]: value }));
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>보증금 전환</Text>
        <Text style={styles.subtitle}>보증금을 바꾸면 월 임대료가 함께 바뀌어요.</Text>
      </View>

      <View style={styles.chips}>
        {houseTypes.map((houseType) => {
          const isSelected = houseType.code === selectedCode;
          return (
            <Pressable
              key={houseType.code}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              onPress={() => setSelectedCode(houseType.code)}
              style={[styles.chip, isSelected && styles.chipSelected]}
            >
              <Text style={[styles.chipLabel, isSelected && styles.chipLabelSelected]}>
                {houseType.code}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.depositBlock}>
        <Text style={styles.label}>보증금</Text>
        <Text style={styles.amount}>
          {rule && deposit !== null ? formatWon(deposit) : '공고 미기재'}
        </Text>
        {rule && deposit !== null ? (
          <>
            <DepositSlider
              value={deposit}
              min={rule.minDeposit}
              max={rule.maxDeposit}
              base={rule.baseDeposit}
              step={rule.stepAmount}
              onValueChange={handleDepositChange}
            />
            <View style={styles.rangeLabels}>
              <Text style={styles.rangeLabel}>{`최소 ${formatManUnit(rule.minDeposit)}`}</Text>
              <Text style={styles.rangeLabelBase}>{`기본 ${formatManUnit(rule.baseDeposit)}`}</Text>
              <Text style={styles.rangeLabel}>{`최대 ${formatManUnit(rule.maxDeposit)}`}</Text>
            </View>
          </>
        ) : (
          <View style={styles.emptyTrack} />
        )}
      </View>

      <View style={styles.result}>
        <View style={styles.resultMain}>
          <Text style={styles.resultLabel}>월 임대료</Text>
          <Text style={styles.resultAmount}>
            {rule && deposit !== null
              ? formatWon(calculateConvertedRent(rule, deposit))
              : '공고 미기재'}
          </Text>
        </View>
        <Text style={styles.resultNote}>
          {rule
            ? `${formatManUnit(rule.stepAmount)} 원 올리면 월 ${formatWon(getRentChangePerStep(rule))} 줄어요`
            : '공급기관에 확인해 주세요'}
        </Text>
      </View>

      <View style={styles.footer}>
        {sourceText ? <Text style={styles.footnote}>{sourceText}</Text> : null}
        {missingCodes.length > 0 ? (
          <Text style={styles.footnote}>
            {`${missingCodes.join('·')}는 공고문에 전환 조건이 없어요.`}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing[16],
    padding: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  header: {
    gap: fineSpacing[2],
  },
  title: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  subtitle: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[8],
  },
  chip: {
    justifyContent: 'center',
    height: sizes.sheetChipHeight,
    paddingHorizontal: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  chipSelected: {
    borderColor: colors.textAccent,
    backgroundColor: colors.textAccent,
  },
  chipLabel: {
    ...textStyles.caption12Bold,
    color: colors.textSecondary,
  },
  chipLabelSelected: {
    color: colors.textInverse,
  },
  depositBlock: {
    gap: spacing[4],
  },
  label: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  amount: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  rangeLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  rangeLabel: {
    ...textStyles.caption11Medium,
    color: colors.textSecondary,
  },
  rangeLabelBase: {
    ...textStyles.caption11Bold,
    color: colors.textPrimary,
  },
  emptyTrack: {
    height: sizes.sliderTrack,
    marginVertical: (sizes.sliderTouchHeight - sizes.sliderTrack) / 2,
    borderRadius: radius.full,
    backgroundColor: colors.divider,
  },
  result: {
    gap: spacing[4],
    padding: spacing[12],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  resultMain: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  resultLabel: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  resultAmount: {
    ...textStyles.title18Bold,
    color: colors.textAccent,
  },
  resultNote: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  footer: {
    gap: fineSpacing[2],
  },
  footnote: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});
