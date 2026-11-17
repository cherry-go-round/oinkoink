import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { DateField } from '@/components/form/DateField';
import { OptionRow } from '@/components/form/OptionRow';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { shiftDate } from '@/utils/date';
import { isFutureDate, parseDateInput } from '@/utils/dateInput';

import type { ChildEntry } from '../types';

// 출산 예정일로 받을 수 있는 가장 먼 날(오늘부터 약 10개월)
const MAX_DUE_DAYS = 300;

interface ChildAddSheetProps {
  today: string;
  onAdd: (child: Omit<ChildEntry, 'id'>) => void;
  onClose: () => void;
}

/**
 * 자녀 추가 시트(Figma `ON 4-1-1a`). 생년월일 또는 출산 예정일 하나만 받는다.
 * 오늘 이후 날짜면 태아로 보고 '같은 세대' 질문을 숨긴다. 쌍둥이는 한 명씩 추가한다.
 */
export function ChildAddSheet({ today, onAdd, onClose }: ChildAddSheetProps) {
  const [dateText, setDateText] = useState('');
  const [isSameHousehold, setIsSameHousehold] = useState<boolean | null>(null);

  const date = parseDateInput(dateText);
  const isFetus = date !== null && isFutureDate(date, today);
  const isTooFar = date !== null && date > shiftDate(today, MAX_DUE_DAYS);
  const canAdd = date !== null && !isTooFar && (isFetus || isSameHousehold !== null);

  function getDateMessage(): string | null {
    if (dateText.length === 10 && date === null) {
      return '날짜를 다시 확인해 주세요.';
    }
    return isTooFar ? '출산 예정일은 10개월 안의 날짜로 입력해 주세요.' : null;
  }

  function handleAddPress() {
    if (date === null) {
      return;
    }
    onAdd({ date, isSameHousehold: isFetus ? null : isSameHousehold });
  }

  return (
    <BottomSheet title="자녀 추가" onClose={onClose} avoidsKeyboard>
      <DateField
        label="생년월일 또는 출산 예정일"
        text={dateText}
        onChangeText={setDateText}
        message={getDateMessage()}
      />
      <Text style={styles.hint}>아직 태어나지 않았다면 출산 예정일을 입력해 주세요.</Text>
      {!isFetus && (
        <>
          <Text style={styles.hint}>주민등록상 같은 세대인가요?</Text>
          <View style={styles.segment}>
            <View style={styles.segmentItem}>
              <OptionRow
                type="radio"
                label="네"
                isSelected={isSameHousehold === true}
                onPress={() => setIsSameHousehold(true)}
              />
            </View>
            <View style={styles.segmentItem}>
              <OptionRow
                type="radio"
                label="아니요"
                isSelected={isSameHousehold === false}
                onPress={() => setIsSameHousehold(false)}
              />
            </View>
          </View>
        </>
      )}
      <Button label="추가하기" isDisabled={!canAdd} onPress={handleAddPress} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  hint: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  segment: {
    flexDirection: 'row',
    gap: spacing[8],
  },
  segmentItem: {
    flex: 1,
  },
});
