import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { LinkLabel } from '@/components/LinkLabel';
import { colors, inputButtonShadow } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { ProfileRow, ProfileSection } from '../types';

// 줄 최소 높이(Figma `147/KV Row` 44px)와 작은 버튼 높이(Figma `783:1156` 30px)
const ROW_MIN_HEIGHT = 44;
const EDIT_BUTTON_HEIGHT = 30;

interface ProfileSectionCardProps {
  section: ProfileSection;
  /** 없으면 수정 버튼을 그리지 않는다 */
  onEditPress?: () => void;
  /** 「입력하기」를 누르면 그 칸 id를 알린다. 없으면 글자만 보인다 */
  onRowPress?: (rowId: string) => void;
}

/**
 * 내 정보 영역 하나. 「수정」이 영역 전체를 고친다는 게 보이도록 카드 하나에 담고,
 * 추가 질문 묶음은 같은 카드 안에서 구분선으로만 띄운다. 질문 이름이 이미 묶음을 말해 주고,
 * 묶음 이름을 달면 질문 이름처럼 읽혀서 뺐다(사용자 결정 11/07).
 */
export function ProfileSectionCard({ section, onEditPress, onRowPress }: ProfileSectionCardProps) {
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{section.title}</Text>
        {onEditPress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${section.title} 수정`}
            onPress={onEditPress}
            style={styles.editButton}
          >
            <Text style={styles.editLabel}>수정</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.card}>
        <RowList rows={section.rows} onRowPress={onRowPress} />
        {section.groups.map((group, index) => (
          <View
            key={group.code}
            style={(section.rows.length > 0 || index > 0) && styles.dividedGroup}
          >
            <RowList rows={group.rows} onRowPress={onRowPress} />
          </View>
        ))}
      </View>
    </View>
  );
}

interface RowListProps {
  rows: ProfileRow[];
  onRowPress?: (rowId: string) => void;
}

function RowList({ rows, onRowPress }: RowListProps) {
  return rows.map((row) => (
    <View key={row.id} style={styles.row}>
      <Text style={styles.rowLabel}>{row.label}</Text>
      <RowValue row={row} onRowPress={onRowPress} />
    </View>
  ));
}

function RowValue({ row, onRowPress }: { row: ProfileRow; onRowPress?: (rowId: string) => void }) {
  switch (row.status) {
    case 'empty':
      return onRowPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${row.label} 입력하기`}
          hitSlop={spacing[8]}
          onPress={() => onRowPress(row.id)}
        >
          <LinkLabel label="입력하기" style={styles.inputLabel} />
        </Pressable>
      ) : (
        <Text style={styles.inputLabel}>입력하기</Text>
      );
    case 'unknown':
      return (
        <View>
          <Badge label="모름" tone="neutral" />
        </View>
      );
    case 'notAnswered':
      return (
        <View>
          <Badge label="미입력" tone="info" />
        </View>
      );
    default:
      return <Text style={styles.rowValue}>{row.value}</Text>;
  }
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  editButton: {
    alignItems: 'center',
    justifyContent: 'center',
    height: EDIT_BUTTON_HEIGHT,
    paddingHorizontal: spacing[12],
    borderRadius: radius[8],
    backgroundColor: colors.surface,
    boxShadow: inputButtonShadow,
  },
  editLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  dividedGroup: {
    marginTop: fineSpacing[6],
    paddingTop: fineSpacing[6],
    borderTopWidth: 1,
    borderColor: colors.divider,
  },
  card: {
    paddingVertical: fineSpacing[6],
    paddingHorizontal: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
    minHeight: ROW_MIN_HEIGHT,
  },
  rowLabel: {
    ...textStyles.body14Regular,
    flex: 1,
    color: colors.textSecondary,
  },
  inputLabel: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
  rowValue: {
    ...textStyles.body14Medium,
    flexShrink: 1,
    color: colors.textPrimary,
    textAlign: 'right',
  },
});
