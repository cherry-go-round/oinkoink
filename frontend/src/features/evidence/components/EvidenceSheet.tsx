import { Image } from 'expo-image';
import { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { getFileAccess } from '@/features/announcementDetail/api';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { isEvidenceSubjectMissing, isFileNotFound } from '../api';
import { useEvidences } from '../hooks/useEvidences';
import {
  canOpenInViewer,
  getEvidenceDisplayMode,
  getEvidenceSourceLabel,
  getResultBadge,
} from '../location';
import type { EvidenceItem, EvidenceSubject } from '../types';
import { EvidenceQuoteCard } from './EvidenceQuoteCard';
import { EvidenceQuoteText } from './EvidenceQuoteText';
import { SheetRowCard } from './SheetRowCard';

interface EvidenceSheetProps {
  subject: EvidenceSubject;
  onOpenDocument: (item: EvidenceItem) => void;
  /** 근거가 없을 때 공고문을 그냥 연다. 없으면 버튼을 숨긴다 */
  onNoticeOpen?: () => void;
  onClose: () => void;
}

const ITEM_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

/**
 * 공고 상세 위에 뜨는 근거 시트. 근거(A7·A8)를 불러 개수와 위치 단계에 따라 모양을 바꾼다.
 * 근거 여러 개(`533:602`·`533:811`), 위치 미확인(`533:1023`), 엑셀 행(`525:752` 5단계), 그 밖에는 근거 1개.
 * 근거가 없거나 조회에 실패하면 그 상태를 시트 안에 보여 준다.
 */
export function EvidenceSheet({
  subject,
  onOpenDocument,
  onNoticeOpen,
  onClose,
}: EvidenceSheetProps) {
  const insets = useSafeAreaInsets();
  const evidences = useEvidences(subject);
  // 근거 대상이 없거나 잘못됐다는 오류는 근거 없음과 같게 보여 준다. 그 밖의 오류는 다시 시도.
  const isSubjectMissing = isEvidenceSubjectMissing(evidences.error);
  const isFailed = evidences.error !== null && !isSubjectMissing;
  const isLoading = evidences.data === null && evidences.error === null;
  const items = evidences.data?.items ?? [];
  const isEmpty = !isLoading && !isFailed && items.length === 0;
  const [selectedId, setSelectedId] = useState<string>();
  const selectedItem = items.find((item) => item.evidenceId === selectedId) ?? items[0];
  const isMultiple = items.length > 1;
  const displayMode = selectedItem ? getEvidenceDisplayMode(selectedItem) : 'unknown';
  const summary = evidences.data?.summary;
  const [externalOpenError, setExternalOpenError] = useState<string | null>(null);

  // 뷰어로 열지 않는 파일(엑셀·내려받기·기관 링크)은 A9로 주소를 받아 밖에서 연다. 열 수 없으면 기관 원문을 연다.
  async function handleExternalOpen(item: EvidenceItem) {
    setExternalOpenError(null);
    try {
      const access = await getFileAccess(item.document.fileId);
      await Linking.openURL(access.available && access.url ? access.url : access.sourceUrl);
    } catch (error) {
      setExternalOpenError(
        isFileNotFound(error)
          ? '파일을 찾을 수 없어요.'
          : '파일을 열지 못했어요. 잠시 뒤 다시 시도해 주세요.',
      );
    }
  }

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
            {items.length > 0 && (
              <Text style={styles.caption}>
                {isMultiple ? `근거 ${items.length}개` : `근거 1 / 1`}
              </Text>
            )}
            <View style={styles.titleRow}>
              <Text style={styles.title}>{subject.title}</Text>
              {subject.result && <Badge {...getResultBadge(subject.result)} />}
            </View>
          </View>

          {isLoading && (
            <View style={styles.loading}>
              <ActivityIndicator color={colors.textAccent} />
            </View>
          )}

          {isFailed && (
            // TODO(S15P31A303-204·342): 공통 오류 컴포넌트가 생기면 바꾼다.
            <View style={styles.notice}>
              <Text style={styles.noticeText}>근거를 불러오지 못했어요.</Text>
              <Button label="다시 시도" variant="light" size="small" onPress={evidences.reload} />
            </View>
          )}

          {isEmpty && (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>공고문에서 이 기준의 근거를 찾지 못했어요.</Text>
            </View>
          )}

          {isMultiple && summary && (
            <View style={styles.notice}>
              <Text style={styles.noticeTitle}>{summary.title}</Text>
              <Text style={styles.noticeText}>{summary.description}</Text>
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
                  <EvidenceQuoteText quote={item.quote} style={styles.choiceQuote} />
                </Pressable>
              );
            })}

          {!isMultiple && selectedItem && displayMode === 'unknown' && (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>
                이 문장은 공고문 안 위치를 찾지 못했어요.{'\n'}형광펜 대신 원문을 그대로 보여
                드려요.
              </Text>
            </View>
          )}

          {!isMultiple && selectedItem && displayMode === 'sheetRow' && (
            <SheetRowCard
              item={selectedItem}
              onDownloadPress={() => handleExternalOpen(selectedItem)}
            />
          )}

          {!isMultiple && selectedItem && displayMode !== 'sheetRow' && (
            <EvidenceQuoteCard item={selectedItem} />
          )}

          {externalOpenError !== null && <Text style={styles.errorText}>{externalOpenError}</Text>}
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

        {selectedItem && !canOpenInViewer(selectedItem) && displayMode !== 'sheetRow' && (
          <View style={styles.buttons}>
            <Button
              label="원문 파일 열기"
              variant="light"
              onPress={() => handleExternalOpen(selectedItem)}
            />
          </View>
        )}

        {isEmpty && onNoticeOpen && (
          <View style={styles.buttons}>
            <Button label="공고 원문 보기" variant="light" onPress={onNoticeOpen} />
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
  loading: {
    alignItems: 'center',
    paddingVertical: spacing[24],
  },
  errorText: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
});
