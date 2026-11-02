import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { getRegionLabel } from '@/features/home/region';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { clearDetailFilters, toggleValueInSelection } from '../filters';
import { useNoticeCount } from '../hooks/useNoticeCount';
import { useNoticeFilterOptions } from '../hooks/useNoticeFilterOptions';
import { AGENCY_LABELS, APPLICANT_TYPE_LABELS, SUPPLY_TYPE_LABELS } from '../labels';
import type { AnnouncementFilters, AnnouncementStatusTab } from '../types';

interface FilterSheetProps {
  /** 건수를 셀 목록 탭 */
  statusTab: AnnouncementStatusTab;
  initialFilters: AnnouncementFilters;
  onApply: (filters: AnnouncementFilters) => void;
  onRegionChangePress: () => void;
  onClose: () => void;
}

/**
 * 전체 필터 시트(Figma `358:111`·`358:279`). 열 때마다 새로 그려지므로 닫으면 고르던 내용은 버려진다.
 * '공고 n건 보기'를 눌러야 목록에 반영된다. 건수는 고를 때마다 A13으로, 선택지는 A12로 받는다.
 */
export function FilterSheet({
  statusTab,
  initialFilters,
  onApply,
  onRegionChangePress,
  onClose,
}: FilterSheetProps) {
  const insets = useSafeAreaInsets();
  const [draftFilters, setDraftFilters] = useState(initialFilters);
  const { data: count } = useNoticeCount(statusTab, draftFilters);
  // 선택지를 못 받았으면 전체 코드를 보여 준다.
  const options = useNoticeFilterOptions().data;

  const regionSummary = draftFilters.regions.map(getRegionLabel).join(' · ');

  return (
    <Modal animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View
        style={[
          styles.container,
          { paddingTop: spacing[16] + insets.top, paddingBottom: spacing[24] + insets.bottom },
        ]}
      >
        <View style={styles.header}>
          <Text style={styles.title}>전체 필터</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="닫기"
            hitSlop={spacing[8]}
            onPress={onClose}
            style={styles.closeButton}
          >
            <Text style={styles.closeLabel}>×</Text>
          </Pressable>
        </View>

        <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
          <FilterGroup title="지역" description="관심 지역 기준">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="관심 지역 변경"
              onPress={onRegionChangePress}
              style={styles.regionRow}
            >
              <Text style={styles.regionLabel}>{regionSummary}</Text>
              <Text style={styles.regionAction}>변경 ›</Text>
            </Pressable>
          </FilterGroup>

          <FilterGroup title="신청대상" description="여러 개 선택">
            <ChoiceChips
              labels={APPLICANT_TYPE_LABELS}
              options={options?.applicantTypes}
              selected={draftFilters.applicantTypes}
              onToggle={(value) =>
                setDraftFilters((previous) => ({
                  ...previous,
                  applicantTypes: toggleValueInSelection(previous.applicantTypes, value),
                }))
              }
            />
          </FilterGroup>

          <FilterGroup title="공급유형" description="여러 개 선택">
            <ChoiceChips
              labels={SUPPLY_TYPE_LABELS}
              options={options?.displayTypes}
              selected={draftFilters.supplyTypes}
              onToggle={(value) =>
                setDraftFilters((previous) => ({
                  ...previous,
                  supplyTypes: toggleValueInSelection(previous.supplyTypes, value),
                }))
              }
            />
          </FilterGroup>

          <FilterGroup title="공급주체" description="여러 개 선택">
            <ChoiceChips
              labels={AGENCY_LABELS}
              options={options?.agencies}
              selected={draftFilters.agencies}
              onToggle={(value) =>
                setDraftFilters((previous) => ({
                  ...previous,
                  agencies: toggleValueInSelection(previous.agencies, value),
                }))
              }
            />
          </FilterGroup>
        </ScrollView>

        <View style={styles.footer}>
          <View style={styles.resetButton}>
            <Button
              label="초기화"
              variant="light"
              onPress={() => setDraftFilters((previous) => clearDetailFilters(previous))}
            />
          </View>
          <View style={styles.applyButton}>
            <Button
              // 세는 중에는 숫자를 비워 둔다.
              label={count !== null ? `공고 ${count}건 보기` : '공고 보기'}
              onPress={() => onApply(draftFilters)}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

interface FilterGroupProps {
  title: string;
  description: string;
  children: ReactNode;
}

function FilterGroup({ title, description, children }: FilterGroupProps) {
  return (
    <View style={styles.group}>
      <View style={styles.groupHeader}>
        <Text style={styles.groupTitle}>{title}</Text>
        <Text style={styles.groupDescription}>{description}</Text>
      </View>
      {children}
    </View>
  );
}

interface ChoiceChipsProps<T extends string> {
  labels: Record<T, string>;
  /** 서버가 준 선택지(공고가 있는 값만). 없으면 labels의 전체 코드 */
  options?: readonly T[];
  selected: readonly T[];
  onToggle: (value: T) => void;
}

function ChoiceChips<T extends string>({
  labels,
  options,
  selected,
  onToggle,
}: ChoiceChipsProps<T>) {
  const allValues = Object.keys(labels) as T[];
  // 이미 고른 값은 선택지에서 빠져도 끌 수 있게 남긴다.
  const values = options
    ? allValues.filter((value) => options.includes(value) || selected.includes(value))
    : allValues;

  return (
    <View style={styles.chips}>
      {values.map((value) => {
        const isSelected = selected.includes(value);
        return (
          <Pressable
            key={value}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isSelected }}
            onPress={() => onToggle(value)}
            style={[styles.chip, isSelected && styles.selectedChip]}
          >
            <Text style={isSelected ? styles.selectedChipLabel : styles.chipLabel}>
              {labels[value]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: spacing[16],
    paddingHorizontal: spacing[20],
    backgroundColor: colors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  title: {
    ...textStyles.title18Bold,
    flex: 1,
    color: colors.textPrimary,
  },
  closeButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.closeButton,
    height: sizes.closeButton,
  },
  closeLabel: {
    ...textStyles.symbol22Regular,
    color: colors.textSecondary,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    gap: spacing[16],
  },
  group: {
    gap: spacing[8],
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[6],
  },
  groupTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  groupDescription: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  regionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
    paddingVertical: spacing[12],
    paddingLeft: spacing[16],
    paddingRight: fineSpacing[14],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  regionLabel: {
    ...textStyles.body14Medium,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  regionAction: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[8],
  },
  chip: {
    alignItems: 'center',
    justifyContent: 'center',
    height: sizes.sheetChipHeight,
    paddingHorizontal: fineSpacing[14],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  selectedChip: {
    borderColor: colors.textAccent,
    backgroundColor: colors.textAccent,
  },
  chipLabel: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
  selectedChipLabel: {
    ...textStyles.body14Medium,
    color: colors.textInverse,
  },
  footer: {
    flexDirection: 'row',
    gap: spacing[8],
  },
  resetButton: {
    width: sizes.sheetResetButtonWidth,
  },
  applyButton: {
    flex: 1,
  },
});
