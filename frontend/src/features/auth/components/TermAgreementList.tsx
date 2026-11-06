import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { TERMS } from '../terms';
import type { TermId } from '../types';

const CHECKBOX_SIZE = 24;
const ROW_HEIGHT = 52;

interface TermAgreementListProps {
  agreedTermIds: TermId[];
  onAgreedTermIdsChange: (termIds: TermId[]) => void;
}

/**
 * 약관 동의 목록(Figma 초안 H2 `94:681`~`94:695`). 전체 동의는 모든 항목과 서로 맞물린다.
 * '보기'는 약관 본문 화면(TermScreen)으로 간다.
 */
export function TermAgreementList({
  agreedTermIds,
  onAgreedTermIdsChange,
}: TermAgreementListProps) {
  const isAllAgreed = TERMS.every((term) => agreedTermIds.includes(term.id));

  function handleAllPress() {
    onAgreedTermIdsChange(isAllAgreed ? [] : TERMS.map((term) => term.id));
  }

  function handleTermPress(termId: TermId) {
    onAgreedTermIdsChange(
      agreedTermIds.includes(termId)
        ? agreedTermIds.filter((id) => id !== termId)
        : [...agreedTermIds, termId],
    );
  }

  return (
    <View>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: isAllAgreed }}
        onPress={handleAllPress}
        style={styles.allRow}
      >
        <Checkbox isChecked={isAllAgreed} />
        <Text style={styles.allLabel}>전체 동의</Text>
      </Pressable>
      {TERMS.map((term) => {
        const isAgreed = agreedTermIds.includes(term.id);
        return (
          <View key={term.id} style={styles.row}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isAgreed }}
              onPress={() => handleTermPress(term.id)}
              style={styles.termPressable}
            >
              <Checkbox isChecked={isAgreed} />
              <Text style={styles.termLabel}>
                {`${term.title} (${term.isRequired ? '필수' : '선택'})`}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${term.title} 보기`}
              hitSlop={spacing[12]}
              onPress={() =>
                router.push({ pathname: '/terms/[termId]', params: { termId: term.id } })
              }
            >
              <Text style={styles.viewLabel}>보기</Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

/** Figma Selection Control(`4:32`) 체크박스. */
function Checkbox({ isChecked }: { isChecked: boolean }) {
  return (
    <View style={[styles.checkbox, isChecked && styles.checkedCheckbox]}>
      {isChecked ? <Text style={styles.checkMark}>✓</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[12],
    height: ROW_HEIGHT,
  },
  allRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[10],
    height: ROW_HEIGHT,
  },
  termPressable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[10],
    alignSelf: 'stretch',
  },
  checkbox: {
    alignItems: 'center',
    justifyContent: 'center',
    width: CHECKBOX_SIZE,
    height: CHECKBOX_SIZE,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius[6],
    backgroundColor: colors.surface,
  },
  checkedCheckbox: {
    borderColor: colors.textAccent,
    backgroundColor: colors.textAccent,
  },
  checkMark: {
    ...textStyles.body14Bold,
    color: colors.textInverse,
  },
  allLabel: {
    ...textStyles.body16Regular,
    color: colors.textPrimary,
  },
  termLabel: {
    ...textStyles.body14Regular,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  viewLabel: {
    ...textStyles.caption12Medium,
    color: colors.textAccent,
  },
});
