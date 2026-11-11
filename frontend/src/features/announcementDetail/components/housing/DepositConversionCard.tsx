import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { LinkLabel } from '@/components/LinkLabel';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  findBaseConversionStepIndex,
  formatManUnit,
  formatWon,
  getConversionChangeText,
  getConversionRestrictionText,
  getConversionRuleText,
  getConversionStateText,
} from '../../labels';
import type {
  DepositConversionDirection,
  DepositConversionOption,
  DepositConversionState,
} from '../../types';
import { DepositSlider } from './DepositSlider';

interface DepositConversionCardProps {
  /** 주택형별 A18 결과. 주택형 칩 순서 */
  options: DepositConversionOption[];
  /** 전환 기준의 공고문 근거(A8 `CONVERSION_RULE`)를 연다 */
  onEvidencePress: (houseType: string, direction: DepositConversionDirection) => void;
}

/** 계산할 수 없을 때 금액 자리에 쓰는 말 */
const UNAVAILABLE_AMOUNT_LABELS: Record<Exclude<DepositConversionState, 'AVAILABLE'>, string> = {
  NO_RULE: '전환 조건 없음',
  RULE_INCOMPLETE: '확인 중',
  NO_BASE_AMOUNT: '공고 미기재',
};

/** '2026-10-16' → '2026.10.16' */
function formatNoticeDate(date: string): string {
  return date.replaceAll('-', '.');
}

/**
 * 보증금 전환 계산기(Figma `432:513`). 주택형을 고르고 보증금을 바꾸면 예상 월 임대료를 보여 준다.
 * 계산은 BE(A18)가 하고, 슬라이더는 서버가 준 단계(`steps`) 위를 움직인다.
 * 계산할 수 없는 주택형(전환 조건 없음·기준 미확인·기본 금액 없음)은 계산 없이 안내만 보인다.
 */
export function DepositConversionCard({ options, onEvidencePress }: DepositConversionCardProps) {
  const [selectedType, setSelectedType] = useState(
    () =>
      options.find((option) => option.conversion.state === 'AVAILABLE')?.houseType ??
      options[0]?.houseType ??
      null,
  );
  // 주택형별로 옮긴 단계를 기억해, 다른 주택형을 보고 와도 그대로 둔다.
  const [stepIndexByType, setStepIndexByType] = useState<Record<string, number>>({});
  const option = options.find((item) => item.houseType === selectedType) ?? null;
  const conversion = option?.conversion ?? null;
  const isAvailable = conversion?.state === 'AVAILABLE' && conversion.steps.length > 0;
  const baseIndex = conversion && isAvailable ? findBaseConversionStepIndex(conversion) : 0;
  const stepIndex = option ? (stepIndexByType[option.houseType] ?? baseIndex) : 0;
  const step = isAvailable ? conversion.steps[stepIndex] : null;
  const isLimitEnd =
    isAvailable &&
    conversion.steps.length > 1 &&
    (stepIndex === 0 || stepIndex === conversion.steps.length - 1);
  const unavailableLabel =
    conversion && conversion.state !== 'AVAILABLE'
      ? UNAVAILABLE_AMOUNT_LABELS[conversion.state]
      : null;
  const evidenceDirection =
    conversion?.directions.find(
      (direction) => direction.conversionRuleId && direction.evidenceCount > 0,
    ) ?? null;

  function handleStepIndexChange(index: number) {
    if (option) {
      setStepIndexByType((current) => ({ ...current, [option.houseType]: index }));
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>보증금 전환</Text>
        <Text style={styles.subtitle}>보증금을 바꾸면 월 임대료가 함께 바뀌어요.</Text>
      </View>

      <View style={styles.chips}>
        {options.map(({ houseType }) => {
          const isSelected = houseType === selectedType;
          return (
            <Pressable
              key={houseType}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              onPress={() => setSelectedType(houseType)}
              style={[styles.chip, isSelected && styles.chipSelected]}
            >
              <Text style={[styles.chipLabel, isSelected && styles.chipLabelSelected]}>
                {houseType}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.depositBlock}>
        <Text style={styles.label}>보증금</Text>
        <Text style={styles.amount}>{step ? formatWon(step.deposit) : unavailableLabel}</Text>
        {isAvailable ? (
          <>
            <DepositSlider
              deposits={conversion.steps.map((item) => item.deposit)}
              index={stepIndex}
              baseIndex={baseIndex}
              onIndexChange={handleStepIndexChange}
            />
            <View style={styles.rangeLabels}>
              <Text style={styles.rangeLabel}>
                {`최소 ${formatManUnit(conversion.steps[0].deposit)}`}
              </Text>
              <Text style={styles.rangeLabelBase}>
                {`기본 ${formatManUnit(conversion.steps[baseIndex].deposit)}`}
              </Text>
              <Text style={styles.rangeLabel}>
                {`최대 ${formatManUnit(conversion.steps[conversion.steps.length - 1].deposit)}`}
              </Text>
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
            {step ? formatWon(step.monthlyRent) : unavailableLabel}
          </Text>
        </View>
        <Text style={styles.resultNote}>
          {conversion && option
            ? isAvailable
              ? getConversionChangeText(conversion, stepIndex)
              : getConversionStateText(conversion.state, option.houseType)
            : null}
        </Text>
        {isLimitEnd ? <Text style={styles.resultNote}>공고 한도 끝이에요</Text> : null}
      </View>

      {conversion && isAvailable ? (
        <View style={styles.footer}>
          <Text style={styles.footnote}>{getConversionRuleText(conversion.directions)}</Text>
          {conversion.directions
            .filter((direction) => direction.formulaText)
            .map((direction) => (
              <Text key={`formula-${direction.direction}`} style={styles.footnote}>
                {direction.formulaText}
              </Text>
            ))}
          {conversion.directions
            .filter((direction) => direction.restricted)
            .map((direction) => (
              <Text key={`restricted-${direction.direction}`} style={styles.footnote}>
                {getConversionRestrictionText(direction)}
              </Text>
            ))}
          <Text style={styles.footnote}>
            {`${conversion.noticeDate ? `공고일 ${formatNoticeDate(conversion.noticeDate)} 기준 · ` : ''}예상 금액이라 실제 금액과 몇십 원 차이 날 수 있어요`}
          </Text>
          {option && evidenceDirection ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => onEvidencePress(option.houseType, evidenceDirection)}
              hitSlop={spacing[8]}
            >
              <LinkLabel label="공고문에서 보기" style={styles.link} />
            </Pressable>
          ) : null}
        </View>
      ) : null}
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
  link: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});
