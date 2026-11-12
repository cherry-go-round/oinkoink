import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChoiceRow } from '@/components/ChoiceRow';
import { SheetModal } from '@/components/SheetModal';
import { LinkLabel } from '@/components/LinkLabel';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { DOCUMENT_STATE_LABELS, getDocumentSubText, summarizeDocument } from '../checklist';
import type { ApplicationDocument, DocumentCheckState } from '../types';

interface DocumentStateSheetProps {
  document: ApplicationDocument;
  /** 고른 사람들의 상태를 저장한다. 시트는 고르는 즉시 닫힌다(사람별 고르기는 열어 둔다) */
  onSelect: (targetKeys: string[], state: DocumentCheckState) => void;
  onClose: () => void;
}

/**
 * 준비 상태 고르기 시트(Figma 07 `10 서류 체크 · 준비 상태 고르기`, 여러 사람 `11/09`).
 * 여러 사람이 내는 서류는 고르면 모든 사람에게 한 번에 저장하고, 「사람별로 고르기」로 따로 고를 수 있다.
 * 마이데이터로 대체는 공고 서류표에 MyMy 가능인 서류에만 보인다.
 */
export function DocumentStateSheet({ document, onSelect, onClose }: DocumentStateSheetProps) {
  const insets = useSafeAreaInsets();
  const [isPerTarget, setIsPerTarget] = useState(false);
  const isMultiple = document.targets.length > 1;
  const { commonState } = summarizeDocument(document);
  const states: DocumentCheckState[] = document.myMyAvailable
    ? ['UNPREPARED', 'PREPARED', 'REPLACED_BY_MYMY']
    : ['UNPREPARED', 'PREPARED'];
  const title = isMultiple ? `${document.name} · ${getDocumentSubText(document)}` : document.name;
  const myMyNote = document.myMyAvailable
    ? isMultiple
      ? ' 마이데이터로 대체해도 사람마다 정보 제공 동의가 필요해요.'
      : '마이데이터로 대체하면 기관이 행정 정보를 직접 확인해서 따로 떼지 않아도 돼요.'
    : '';
  const description = isMultiple
    ? `고르면 ${getDocumentSubText(document)} 모두 같은 상태로 저장돼요.${myMyNote}`
    : myMyNote;

  return (
    <SheetModal
      backdropLabel="준비 상태 고르기 닫기"
      onClose={onClose}
      sheetStyle={[styles.sheet, { paddingBottom: insets.bottom + spacing[24] }]}
    >
      {(close) => (
        <>
          <View style={styles.handleRow}>
            <View style={styles.handle} />
          </View>
          <Text style={styles.title}>{title}</Text>
          {description !== '' && !isPerTarget && (
            <Text style={styles.description}>{description}</Text>
          )}
          {isPerTarget ? (
            <View style={styles.people}>
              {document.targets.map((target) => (
                <View key={target.targetKey} style={styles.person}>
                  <Text style={styles.personName}>{target.label}</Text>
                  <View style={styles.personChoices}>
                    {states.map((state) => {
                      const isSelected = target.state === state;
                      return (
                        <Pressable
                          key={state}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: isSelected }}
                          accessibilityLabel={`${target.label} ${DOCUMENT_STATE_LABELS[state]}`}
                          onPress={() => onSelect([target.targetKey], state)}
                          style={[styles.personChip, isSelected && styles.personChipSelected]}
                        >
                          <Text
                            style={[
                              styles.personChipLabel,
                              isSelected && styles.personChipLabelSelected,
                            ]}
                          >
                            {state === 'REPLACED_BY_MYMY'
                              ? '마이데이터'
                              : DOCUMENT_STATE_LABELS[state]}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.choices}>
              {states.map((state) => (
                <ChoiceRow
                  key={state}
                  label={DOCUMENT_STATE_LABELS[state]}
                  isSelected={commonState === state}
                  onPress={() => {
                    onSelect(
                      document.targets.map((target) => target.targetKey),
                      state,
                    );
                    close();
                  }}
                />
              ))}
            </View>
          )}
          {isMultiple && (
            <Pressable
              accessibilityRole="button"
              hitSlop={spacing[8]}
              onPress={() => (isPerTarget ? close() : setIsPerTarget(true))}
              style={styles.link}
            >
              <LinkLabel
                label={isPerTarget ? '다 골랐어요' : '사람별로 고르기'}
                style={styles.linkLabel}
                hasArrow={!isPerTarget}
              />
            </Pressable>
          )}
        </>
      )}
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: fineSpacing[10],
    paddingTop: fineSpacing[10],
    paddingHorizontal: spacing[20],
    borderTopLeftRadius: radius[24],
    borderTopRightRadius: radius[24],
    backgroundColor: colors.surface,
  },
  handleRow: {
    alignItems: 'center',
    paddingBottom: spacing[4],
  },
  handle: {
    width: sizes.sheetHandleWidth,
    height: sizes.sheetHandleHeight,
    borderRadius: radius.full,
    backgroundColor: colors.border,
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  choices: {
    gap: spacing[8],
    paddingTop: spacing[4],
  },
  people: {
    gap: spacing[12],
    paddingTop: spacing[4],
  },
  person: {
    gap: spacing[8],
  },
  personName: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  personChoices: {
    flexDirection: 'row',
    gap: spacing[8],
  },
  personChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: fineSpacing[10],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  personChipSelected: {
    backgroundColor: colors.textAccent,
  },
  personChipLabel: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  personChipLabelSelected: {
    color: colors.textInverse,
  },
  link: {
    alignItems: 'center',
    paddingVertical: spacing[8],
  },
  linkLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});
