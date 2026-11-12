import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PlaceholderScreen } from '@/components/PlaceholderScreen';
import { TopBar } from '@/components/TopBar';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  formatTermEffectiveDate,
  TERM_CONTENTS,
  TERM_EFFECTIVE_DATES,
  type TermBlock,
} from '../termContents';
import { findTermById } from '../terms';

interface TermScreenProps {
  /** 주소로 받은 약관 id. 모르는 id면 자리 화면을 둔다. */
  termId: string;
}

/**
 * 약관 본문(-469). 가입 화면(H2)의 「보기」와 내 정보 메뉴에서 온다. 맨 위 「한눈에 보기」 요약, 본문, 시행일 순이다.
 * 뒤로 가면 H2로 돌아가며, 그 화면에서 체크한 동의는 그대로 남는다.
 * 모양은 Figma 09 내 정보 확정(`2149:372`, -733): 흰 바탕에 「한눈에 보기」만 연회색 상자, 본문은 바로 놓는다.
 */
export function TermScreen({ termId }: TermScreenProps) {
  const term = findTermById(termId);
  if (!term) {
    return <PlaceholderScreen title="약관" />;
  }
  const content = TERM_CONTENTS[term.id];

  function handleBackPress() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/signup');
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <TopBar variant="page" title={term.title} onBackPress={handleBackPress} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.summary}>
          <Text style={styles.summaryTitle}>한눈에 보기</Text>
          {/* 점 뒤로 줄을 내어 쓴다(Figma 요약 줄: 점 + 6 + 글). */}
          {content.summary.map((line) => (
            <View key={line} style={styles.summaryItem}>
              <Text style={styles.summaryMarker}>·</Text>
              <Text style={styles.summaryLine}>{line}</Text>
            </View>
          ))}
        </View>
        {content.blocks.map((block, index) => (
          <TermBlockView key={index} block={block} />
        ))}
        <Text style={styles.effectiveDate}>
          {`시행일 ${formatTermEffectiveDate(TERM_EFFECTIVE_DATES[term.id])}`}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

/** 본문 한 덩어리. 표는 좁은 화면에서 읽기 쉽게 줄마다 연회색 상자로 그린다(첫 칸이 제목). */
function TermBlockView({ block }: { block: TermBlock }) {
  switch (block.type) {
    case 'heading':
      return (
        <Text accessibilityRole="header" style={styles.heading}>
          {block.text}
        </Text>
      );
    case 'paragraph':
      return <Text style={styles.paragraph}>{block.text}</Text>;
    case 'list':
      return (
        <View style={styles.list}>
          {block.items.map((item, index) => (
            <View key={item} style={styles.listItem}>
              <Text style={styles.listMarker}>{block.isOrdered ? `${index + 1}.` : '·'}</Text>
              <Text style={styles.listText}>{item}</Text>
            </View>
          ))}
        </View>
      );
    case 'table': {
      const [, ...detailColumns] = block.columns;
      return (
        <View style={styles.table}>
          {block.rows.map(([title, ...details]) => (
            <View key={title} style={styles.tableRow}>
              <Text style={styles.tableTitle}>{title}</Text>
              {details.map((detail, index) =>
                // 두 번째 칸은 내용 그대로, 그 뒤 칸은 「열 이름: 값」으로 붙인다.
                index === 0 ? (
                  <Text key={detailColumns[index]} style={styles.paragraph}>
                    {detail}
                  </Text>
                ) : (
                  <Text key={detailColumns[index]} style={styles.tableMeta}>
                    {`${detailColumns[index]}: ${detail}`}
                  </Text>
                ),
              )}
            </View>
          ))}
        </View>
      );
    }
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    gap: spacing[12],
    paddingTop: spacing[8],
    paddingHorizontal: spacing[20],
    paddingBottom: spacing[40],
  },
  summary: {
    gap: fineSpacing[6],
    padding: spacing[16],
    borderRadius: radius[20],
    backgroundColor: colors.bgSubtle,
  },
  summaryTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  summaryItem: {
    flexDirection: 'row',
    gap: fineSpacing[6],
  },
  summaryMarker: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  summaryLine: {
    ...textStyles.body14Regular,
    flex: 1,
    color: colors.textPrimary,
  },
  heading: {
    ...textStyles.body16Bold,
    paddingTop: spacing[8],
    color: colors.textPrimary,
  },
  paragraph: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  list: {
    gap: spacing[4],
  },
  listItem: {
    flexDirection: 'row',
    gap: spacing[8],
  },
  listMarker: {
    ...textStyles.body14Regular,
    minWidth: spacing[12],
    color: colors.textSecondary,
  },
  listText: {
    ...textStyles.body14Regular,
    flex: 1,
    color: colors.textSecondary,
  },
  table: {
    gap: spacing[8],
  },
  tableRow: {
    gap: spacing[4],
    paddingVertical: fineSpacing[10],
    paddingHorizontal: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  tableTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  tableMeta: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  effectiveDate: {
    ...textStyles.caption12Regular,
    paddingTop: spacing[4],
    color: colors.textSecondary,
  },
});
