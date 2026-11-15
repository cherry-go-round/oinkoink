import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { PdfViewer } from '@/components/PdfViewer';
import { TopBar } from '@/components/TopBar';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { formatMonthDotDay } from '@/utils/date';

import { isEvidenceSubjectMissing, isFileNotFound } from '../api';
import { EvidencePanel } from '../components/EvidencePanel';
import { HighlightColorMenu } from '../components/HighlightColorMenu';
import { useEvidences } from '../hooks/useEvidences';
import { useFileAccess } from '../hooks/useFileAccess';
import { getHighlightColorValue, useHighlightColor } from '../hooks/useHighlightColor';
import { canOpenInViewer, getViewerTarget } from '../location';
import type { EvidenceSubject } from '../types';

interface DocumentViewerScreenProps {
  documentId: string;
  /** 근거로 열 때만 온다. 없으면 첨부를 그냥 연 것이라 1쪽부터 보여 주고 근거 시트가 없다. */
  subject: EvidenceSubject | null;
  evidenceId?: string;
}

/**
 * 공고 원문 뷰어(`525:572`·`525:640`·`525:674`·`700:703`~). 쪽을 이어 스크롤하고 근거를 형광펜으로 칠한다.
 * 근거로 열면 근거(A7·A8)를 다시 불러 그 쪽·위치로 가고, 파일은 열 때마다 A9로 서명 URL을 받는다.
 */
export function DocumentViewerScreen({
  documentId,
  subject,
  evidenceId,
}: DocumentViewerScreenProps) {
  const evidences = useEvidences(subject);
  const viewableItems = useMemo(
    () => evidences.data?.items.filter(canOpenInViewer) ?? [],
    [evidences.data],
  );
  const [selectedEvidenceId, setSelectedEvidenceId] = useState(evidenceId);
  const itemIndex = Math.max(
    0,
    viewableItems.findIndex((item) => item.evidenceId === selectedEvidenceId),
  );
  const item = viewableItems[itemIndex];
  const target = useMemo(() => (item ? getViewerTarget(item) : null), [item]);

  // 근거가 다른 파일에 있으면 그 파일을 연다. 근거를 받기 전에는 파일을 부르지 않는다(엉뚱한 파일을 먼저 열지 않게).
  const isEvidenceLoading = subject !== null && evidences.data === null && evidences.error === null;
  // 근거 대상이 없거나 잘못됐으면 근거 없이 파일만 연다(다시 불러도 같다).
  const isEvidenceFailed = evidences.error !== null && !isEvidenceSubjectMissing(evidences.error);
  const fileId = item?.document.fileId ?? documentId;
  const fileAccess = useFileAccess(isEvidenceLoading ? null : fileId);

  const { highlightColorKey, setHighlightColorKey } = useHighlightColor();
  const [isColorMenuOpen, setIsColorMenuOpen] = useState(false);
  const [isPanelCollapsed, setIsPanelCollapsed] = useState(false);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  // 파일을 받거나 그리다 난 오류. 다른 파일로 바뀌면 그 파일의 오류가 아니므로 fileId와 같이 둔다.
  const [viewerError, setViewerError] = useState<{ fileId: string; message: string } | null>(null);
  const viewerErrorMessage = viewerError?.fileId === fileId ? viewerError.message : null;

  const handleViewerError = useCallback(
    (message: string) => setViewerError({ fileId, message }),
    [fileId],
  );

  function handleFileRetryPress() {
    // 서명 URL이 만료됐을 수 있어 A9부터 다시 부른다.
    setViewerError(null);
    fileAccess.reload();
  }

  function handleSourceOpenPress(url: string) {
    Linking.openURL(url).catch(() => undefined);
  }

  function handleBackPress() {
    // 주소로 바로 들어온 경우(웹 새로고침 등)에는 돌아갈 화면이 없어 홈으로 보낸다.
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  // 근거 시트가 있으면 시트가 아래 시스템 바 높이를 띄운다. 첨부를 그냥 열면 원문이 시스템 바에 가리지 않게 화면이 띄운다.
  const hasEvidencePanel = subject !== null && item !== undefined;
  const access = fileAccess.data;
  const isFileLoading = isEvidenceLoading || (access === null && fileAccess.error === null);

  let documentContent: ReactNode;
  if (isFileLoading) {
    documentContent = (
      <View style={styles.error}>
        <ActivityIndicator color={colors.textAccent} />
      </View>
    );
  } else if (isEvidenceFailed && evidences.error) {
    documentContent = <ErrorState error={evidences.error} onRetryPress={evidences.reload} />;
  } else if (isFileNotFound(fileAccess.error)) {
    // 없는 파일(A9 404)은 다시 불러도 같고, 기관 원문 주소도 받지 못한다.
    documentContent = (
      <View style={styles.error}>
        <Text style={styles.errorTitle}>파일을 찾을 수 없어요</Text>
      </View>
    );
  } else if (fileAccess.error) {
    // A9 요청 실패. 서명 URL이 만료됐을 수 있어 다시 시도는 A9부터 다시 부른다.
    documentContent = <ErrorState error={fileAccess.error} onRetryPress={handleFileRetryPress} />;
  } else if (!access?.available || !access.url || viewerErrorMessage !== null) {
    // 열 수 없는 파일(서버가 못 받았거나 서명 불가)·파일 받기 실패. 기관 원문은 A9가 준 주소로 연다.
    documentContent = (
      <View style={styles.error}>
        <Text style={styles.errorTitle}>
          {access && !access.available
            ? '앱에서 열 수 없는 파일이에요'
            : '원문을 불러오지 못했어요'}
        </Text>
        {viewerErrorMessage !== null && <Text style={styles.errorText}>{viewerErrorMessage}</Text>}
        <View style={styles.errorButtons}>
          {access?.sourceUrl ? (
            <Button
              label="기관 원문 열기"
              variant="light"
              size="small"
              onPress={() => handleSourceOpenPress(access.sourceUrl)}
            />
          ) : null}
          {access?.available !== false ? (
            <Button label="다시 시도" variant="light" size="small" onPress={handleFileRetryPress} />
          ) : null}
        </View>
      </View>
    );
  } else {
    documentContent = (
      <PdfViewer
        // 파일이 바뀌면 뷰어를 새로 그린다(한 번 연 뷰어는 다른 PDF로 바꾸지 않는다).
        key={fileId}
        source={{ uri: access.url }}
        pageIndex={target?.pageIndex ?? 0}
        highlight={target?.highlight ?? null}
        highlightColor={getHighlightColorValue(highlightColorKey)}
        onLoad={setPageCount}
        onPageChange={setCurrentPageIndex}
        onError={handleViewerError}
      />
    );
  }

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

      {evidences.data?.isPreviousNotice && (
        <View style={styles.previousBanner}>
          <View style={styles.previousChip}>
            <Text style={styles.previousChipLabel}>
              {evidences.data.noticeDate
                ? `이전 공고 기준(${formatMonthDotDay(evidences.data.noticeDate)})`
                : '이전 공고 기준'}
            </Text>
          </View>
          <Text style={styles.previousText}>정정 전 공고문을 보고 있어요</Text>
        </View>
      )}

      <View style={styles.document}>{documentContent}</View>

      {subject && item && (
        <EvidencePanel
          title={subject.title}
          itemLabel={subject.subjectType === 'DUPLICATE_RESTRICTION' ? '공고문 내용' : '근거'}
          result={subject.result}
          item={item}
          itemIndex={itemIndex}
          itemCount={viewableItems.length}
          isCollapsed={isPanelCollapsed}
          onCollapsedChange={setIsPanelCollapsed}
          onPreviousPress={() => setSelectedEvidenceId(viewableItems[itemIndex - 1]?.evidenceId)}
          onNextPress={() => setSelectedEvidenceId(viewableItems[itemIndex + 1]?.evidenceId)}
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
  errorButtons: {
    flexDirection: 'row',
    gap: spacing[8],
  },
});
