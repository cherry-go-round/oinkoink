import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  canOpenInViewer,
  getEvidenceDisplayMode,
  getEvidenceSourceLabel,
  getResultBadge,
} from '../location';
import type { EvidenceItem, EvidenceSubject } from '../types';
import { EvidenceQuoteCard } from './EvidenceQuoteCard';
import { SheetRowCard } from './SheetRowCard';

interface EvidenceSheetProps {
  subject: EvidenceSubject;
  onOpenDocument: (item: EvidenceItem) => void;
  onClose: () => void;
}

const ITEM_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

/**
 * 공고 상세 위에 뜨는 근거 시트. 근거 개수와 위치 단계에 따라 모양이 바뀐다.
 * 근거 여러 개(`533:602`·`533:811`), 위치 미확인(`533:1023`), 엑셀 행(`525:752` 5단계), 그 밖에는 근거 1개.
 */
export function EvidenceSheet({ subject, onOpenDocument, onClose }: EvidenceSheetProps) {
  const insets = useSafeAreaInsets();
  const items = subject.evidence.items;
  const [selectedId, setSelectedId] = useState(items[0]?.evidenceId);
  const selectedItem = items.find((item) => item.evidenceId === selectedId) ?? items[0];
  const isMultiple = items.length > 1;
  const displayMode = selectedItem ? getEvidenceDisplayMode(selectedItem) : 'unknown';

  return (
    <Modal
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable accessibilityLabel="근거 시트 닫기" style={styles.overlay} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: spacing[24] + insets.bottom }]}>
        <View style={styles.handleRow}>
          <View style={styles.handle} />
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.head}>
            <Text style={styles.caption}>
              {isMultiple ? `근거 ${items.length}개` : `근거 1 / 1`}
            </Text>
            <View style={styles.titleRow}>
              <Text style={styles.title}>{subject.title}</Text>
              {subject.result && <Badge {...getResultBadge(subject.result)} />}
            </View>
          </View>

          {isMultiple && subject.summary && (
            <View style={styles.notice}>
              <Text style={styles.noticeTitle}>{subject.summary.title}</Text>
              <Text style={styles.noticeText}>{subject.summary.description}</Text>
            </View>
          )}

          {isMultiple &&
            items.map((item, index) => {
              const isSelected = item.evidenceId === selectedItem?.evidenceId;
              return (
                <Pressable
                  key={item.evidenceId}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setSelectedId(item.evidenceId)}
                  style={[styles.choice, isSelected && styles.selectedChoice]}
                >
                  <View style={styles.choiceHeader}>
                    <Text style={styles.choiceTitle}>
                      {ITEM_LETTERS[index] ?? index + 1} · {getEvidenceSourceLabel(item)}
                    </Text>
                    {isSelected && (
                      <Image
                        source={require('@/assets/icons/evidence-selected-check.svg')}
                        style={styles.checkIcon}
                      />
                    )}
                  </View>
                  <Text style={styles.choiceQuote}>{item.quote}</Text>
                </Pressable>
              );
            })}

          {!isMultiple && displayMode === 'unknown' && (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>
                이 문장은 공고문 안 위치를 찾지 못했어요.{'\n'}형광펜 대신 원문을 그대로 보여
                드려요.
              </Text>
            </View>
          )}

          {!isMultiple && selectedItem && displayMode === 'sheetRow' && (
            <SheetRowCard item={selectedItem} />
          )}

          {!isMultiple && selectedItem && displayMode !== 'sheetRow' && (
            <EvidenceQuoteCard item={selectedItem} />
          )}
        </ScrollView>

        {selectedItem && canOpenInViewer(selectedItem) && (
          <View style={styles.buttons}>
            <Button
              label={displayMode === 'unknown' ? '공고 원문 보기' : '공고문에서 보기'}
              variant={displayMode === 'unknown' ? 'light' : 'dark'}
              onPress={() => onOpenDocument(selectedItem)}
            />
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
  },
  sheet: {
    maxHeight: '85%',
    paddingTop: spacing[8],
    paddingHorizontal: spacing[20],
    borderTopLeftRadius: radius[20],
    borderTopRightRadius: radius[20],
    backgroundColor: colors.surface,
  },
  handleRow: {
    alignItems: 'center',
    paddingBottom: spacing[12],
  },
  handle: {
    width: sizes.sheetHandleWidth,
    height: sizes.sheetHandleHeight,
    borderRadius: radius[2],
    backgroundColor: colors.border,
  },
  content: {
    gap: spacing[12],
  },
  head: {
    gap: spacing[4],
  },
  caption: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  title: {
    ...textStyles.body16Bold,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  notice: {
    gap: fineSpacing[2],
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  noticeTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  noticeText: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  choice: {
    gap: fineSpacing[6],
    padding: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[12],
  },
  selectedChoice: {
    borderWidth: 1.5,
    borderColor: colors.textAccent,
  },
  choiceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
  },
  choiceTitle: {
    ...textStyles.caption12Bold,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  checkIcon: {
    width: sizes.iconMedium,
    height: sizes.iconMedium,
  },
  choiceQuote: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  buttons: {
    paddingTop: spacing[16],
  },
});
