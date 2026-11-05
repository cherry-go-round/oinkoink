import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { splitSheetRowText } from '../location';
import type { EvidenceItem } from '../types';

interface SheetRowCardProps {
  item: EvidenceItem;
  /** '파일 내려받기'. 원본 파일을 A9 주소로 내려받는다 */
  onDownloadPress: () => void;
}

/** 엑셀 행 근거 카드(Figma `525:752` 5단계). 앱에서 엑셀을 열지 않고 그 행을 "머리글: 값" 줄로 보여 준다. */
export function SheetRowCard({ item, onDownloadPress }: SheetRowCardProps) {
  if (item.location?.precision !== 'SHEET_ROW') {
    return null;
  }
  const { sheet } = item.location;
  // 시트 이름·행 번호는 BE가 모르면 null로 준다. 아는 것만 보여 준다.
  const positionText = [
    sheet.sheetName ? `시트 '${sheet.sheetName}'` : null,
    sheet.rowIndex !== null ? `${sheet.rowIndex}행` : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' ');

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.fileName} numberOfLines={1}>
          {item.document.fileName}
        </Text>
        {positionText ? <Text style={styles.position}>{positionText}</Text> : null}
      </View>
      <View style={styles.table}>
        {splitSheetRowText(sheet.rowText).map((cell, index) => (
          <View
            key={`${cell.header}-${index}`}
            style={[styles.row, index > 0 && styles.rowDivider]}
          >
            <Text style={styles.cellHeader}>{cell.header}</Text>
            <Text style={styles.value}>{cell.value}</Text>
          </View>
        ))}
      </View>
      <Button label="파일 내려받기" variant="light" size="medium" onPress={onDownloadPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
  },
  fileName: {
    ...textStyles.body14Bold,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  position: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  table: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[8],
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing[12],
    paddingVertical: spacing[8],
    paddingHorizontal: spacing[12],
  },
  rowDivider: {
    borderTopWidth: 1,
    borderColor: colors.divider,
  },
  cellHeader: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  value: {
    ...textStyles.caption12Bold,
    flexShrink: 1,
    textAlign: 'right',
    color: colors.textPrimary,
  },
});
