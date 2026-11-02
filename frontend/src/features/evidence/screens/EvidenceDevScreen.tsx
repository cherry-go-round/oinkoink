// 개발용 임시 화면. 공고 상세(S15P31A303-197)가 생기면 이 파일과 src/app/dev/evidence.tsx,
// 홈의 "근거 화면 확인" 링크를 함께 지운다. 공고 상세의 조건 카드 "근거 확인하기"가 이 화면의 역할을 맡는다.

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from '@/components/Badge';
import { TopBar } from '@/components/TopBar';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { EvidenceSheet } from '../components/EvidenceSheet';
import { getEvidenceDisplayMode, getResultBadge, type EvidenceDisplayMode } from '../location';
import { mockEvidenceSubjects, mockNoticeDocument } from '../mocks';
import type { EvidenceItem, EvidenceSubject } from '../types';

const DISPLAY_MODE_LABELS: Record<EvidenceDisplayMode, string> = {
  highlight: '좌표 · 형광펜',
  table: '표 · 상자 + N행',
  page: '쪽만 · 쪽 + 원문 카드',
  unknown: '위치 미확인',
  sheetRow: '엑셀 행 · 행 카드',
};

/** 근거 시트·원문 뷰어를 예시 데이터로 열어 보는 개발용 화면. */
export function EvidenceDevScreen() {
  const [openSubject, setOpenSubject] = useState<EvidenceSubject | null>(null);
  // 원문 뷰어로 갔다가 돌아오면 보던 시트를 다시 연다. RN Modal은 다음 화면 위에 남으므로 이동 전에 숨긴다.
  const [isSheetHidden, setIsSheetHidden] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setIsSheetHidden(false);
    }, []),
  );

  function handleOpenDocument(subject: EvidenceSubject, item: EvidenceItem) {
    setIsSheetHidden(true);
    router.push({
      pathname: '/documents/[documentId]',
      params: {
        documentId: item.document.fileId,
        subjectType: subject.subjectType,
        subjectId: subject.subjectId,
        assessmentId: subject.assessmentId ?? '',
        evidenceId: item.evidenceId,
      },
    });
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <TopBar title="근거 화면 확인 · 개발용" onBackPress={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.description}>
          공고 상세가 생기기 전까지 쓰는 임시 진입점이에요. 제주 청년 매입임대 공고(2026.10.02)
          예시예요.
        </Text>
        {mockEvidenceSubjects.map((subject) => {
          const firstItem = subject.evidence.items[0];
          return (
            <View key={subject.subjectId} style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>{subject.title}</Text>
                {subject.result && <Badge {...getResultBadge(subject.result)} />}
              </View>
              <Text style={styles.cardMeta}>
                근거 {subject.evidence.items.length}개 ·{' '}
                {firstItem ? DISPLAY_MODE_LABELS[getEvidenceDisplayMode(firstItem)] : '근거 없음'}
                {subject.evidence.isPreviousNotice ? ' · 이전 공고' : ''}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setOpenSubject(subject)}
                hitSlop={spacing[8]}
              >
                <Text style={styles.link}>근거 확인하기 ›</Text>
              </Pressable>
            </View>
          );
        })}
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push({
              pathname: '/documents/[documentId]',
              params: { documentId: mockNoticeDocument.fileId },
            })
          }
          style={styles.card}
        >
          <Text style={styles.cardTitle}>공고 원문 열기 (첨부 열기)</Text>
          <Text style={styles.cardMeta}>근거 없이 1쪽부터 열려요.</Text>
        </Pressable>
      </ScrollView>

      {openSubject && !isSheetHidden && (
        <EvidenceSheet
          key={openSubject.subjectId}
          subject={openSubject}
          onOpenDocument={(item) => handleOpenDocument(openSubject, item)}
          onClose={() => setOpenSubject(null)}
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
  content: {
    gap: spacing[12],
    padding: spacing[20],
  },
  description: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  card: {
    gap: spacing[8],
    padding: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[12],
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  cardTitle: {
    ...textStyles.body16Bold,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  cardMeta: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  link: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});
