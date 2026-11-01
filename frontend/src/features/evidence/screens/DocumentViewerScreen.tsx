import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PdfViewer } from '@/components/PdfViewer';
import { TopBar } from '@/components/TopBar';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { formatMonthDotDay } from '@/utils/date';

import { EvidencePanel } from '../components/EvidencePanel';
import { HighlightColorMenu } from '../components/HighlightColorMenu';
import { getHighlightColorValue, useHighlightColor } from '../hooks/useHighlightColor';
import { canOpenInViewer, getViewerTarget } from '../location';
import { findMockEvidenceSubject, mockDocumentSources } from '../mocks';

interface DocumentViewerScreenProps {
  documentId: string;
  /** 근거로 열 때만 온다. 없으면 첨부를 그냥 연 것이라 1쪽부터 보여 주고 근거 시트가 없다. */
  subjectId?: string;
  evidenceId?: string;
}

/**
 * 공고 원문 뷰어(`525:572`·`525:640`·`525:674`·`700:703`~). 쪽을 이어 스크롤하고 근거를 형광펜으로 칠한다.
 * TODO: A7·A8·A9를 연결하면 목 데이터 대신 evaluationId·subjectType·subjectId로 근거를, fileId로 서명 URL을 받는다.
 */
export function DocumentViewerScreen({
  documentId,
  subjectId,
  evidenceId,
}: DocumentViewerScreenProps) {
  const subject = subjectId ? findMockEvidenceSubject(subjectId) : undefined;
  const viewableItems = useMemo(
    () => subject?.evidence.items.filter(canOpenInViewer) ?? [],
    [subject],
  );
  const [itemIndex, setItemIndex] = useState(() =>
    Math.max(
      0,
      viewableItems.findIndex((item) => item.evidenceId === evidenceId),
    ),
  );
  const item = viewableItems[itemIndex];
  const target = useMemo(
    () => (item ? getViewerTarget(item, subject?.focusTexts[item.evidenceId] ?? null) : null),
    [item, subject],
  );

  const { highlightColorKey, setHighlightColorKey } = useHighlightColor();
  const [isColorMenuOpen, setIsColorMenuOpen] = useState(false);
  const [isPanelCollapsed, setIsPanelCollapsed] = useState(false);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [currentPageIndex, setCurrentPageIndex] = useState(target?.pageIndex ?? 0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const source = mockDocumentSources[documentId];
  const handleError = useCallback((message: string) => setErrorMessage(message), []);

  function handleBackPress() {
    // 주소로 바로 들어온 경우(웹 새로고침 등)에는 돌아갈 화면이 없어 홈으로 보낸다.
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  // 근거 시트가 있으면 시트가 아래 시스템 바 높이를 띄운다. 첨부를 그냥 열면 원문이 시스템 바에 가리지 않게 화면이 띄운다.
  const hasEvidencePanel = subject !== undefined && item !== undefined;

  return (
    <SafeAreaView style={styles.container} edges={hasEvidencePanel ? ['top'] : ['top', 'bottom']}>
      <TopBar title="공고 원문" onBackPress={handleBackPress}>
        {pageCount !== null && (
          <Text style={styles.pageLabel}>
            {currentPageIndex + 1} / {pageCount}
          </Text>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="형광펜 색 고르기"
          onPress={() => setIsColorMenuOpen(true)}
          style={styles.highlighterButton}
        >
          <Image
            source={require('@/assets/icons/highlighter.svg')}
            style={styles.highlighterIcon}
          />
          <View
            style={[
              styles.colorBar,
              { backgroundColor: getHighlightColorValue(highlightColorKey) },
            ]}
          />
        </Pressable>
      </TopBar>

      {subject?.evidence.isPreviousNotice && (
        <View style={styles.previousBanner}>
          <View style={styles.previousChip}>
            <Text style={styles.previousChipLabel}>
              이전 공고 기준({formatMonthDotDay(subject.evidence.noticeDate)})
            </Text>
          </View>
          <Text style={styles.previousText}>정정 전 공고문을 보고 있어요</Text>
        </View>
      )}

      <View style={styles.document}>
        {source === undefined || errorMessage !== null ? (
          <View style={styles.error}>
            <Text style={styles.errorTitle}>원문을 불러오지 못했어요</Text>
            {errorMessage !== null && <Text style={styles.errorText}>{errorMessage}</Text>}
          </View>
        ) : (
          <PdfViewer
            source={source}
            pageIndex={target?.pageIndex ?? 0}
            highlight={target?.highlight ?? null}
            highlightColor={getHighlightColorValue(highlightColorKey)}
            onLoad={setPageCount}
            onPageChange={setCurrentPageIndex}
            onError={handleError}
          />
        )}
      </View>

      {subject && item && (
        <EvidencePanel
          title={subject.title}
          result={subject.result}
          item={item}
          itemIndex={itemIndex}
          itemCount={viewableItems.length}
          isCollapsed={isPanelCollapsed}
          onCollapsedChange={setIsPanelCollapsed}
          onNextPress={() => setItemIndex((previous) => previous + 1)}
          onClosePress={handleBackPress}
        />
      )}

      {isColorMenuOpen && (
        <HighlightColorMenu
          selectedColorKey={highlightColorKey}
          onSelect={(colorKey) => {
            setHighlightColorKey(colorKey);
            setIsColorMenuOpen(false);
          }}
          onClose={() => setIsColorMenuOpen(false)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  pageLabel: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  highlighterButton: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: fineSpacing[2],
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
  },
  highlighterIcon: {
    width: sizes.highlighterIcon,
    height: sizes.highlighterIcon,
  },
  colorBar: {
    width: sizes.highlightColorBarWidth,
    height: sizes.highlightColorBarHeight,
    borderRadius: radius.full,
  },
  previousBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
    paddingVertical: spacing[8],
    paddingHorizontal: spacing[16],
    borderBottomWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  previousChip: {
    paddingVertical: spacing[4],
    paddingHorizontal: fineSpacing[10],
    borderRadius: radius.full,
    backgroundColor: colors.bgSubtle,
  },
  previousChipLabel: {
    ...textStyles.caption12Bold,
    color: colors.textSecondary,
  },
  previousText: {
    ...textStyles.caption12Medium,
    flexShrink: 1,
    color: colors.textSecondary,
  },
  document: {
    flex: 1,
    backgroundColor: colors.bgSubtle,
  },
  error: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[8],
    padding: spacing[24],
  },
  errorTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  errorText: {
    ...textStyles.caption12Medium,
    textAlign: 'center',
    color: colors.textSecondary,
  },
});
