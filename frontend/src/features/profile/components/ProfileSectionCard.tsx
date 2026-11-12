import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { LinkLabel } from '@/components/LinkLabel';
import { colors } from '@/theme/colors';
import { fineSpacing, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { ProfileRow, ProfileSection } from '../types';

// 줄 최소 높이(Figma 09 확정 `2149:372` 내 조건 줄 40px)
const ROW_MIN_HEIGHT = 40;

interface ProfileSectionCardProps {
  section: ProfileSection;
  /** 없으면 수정 버튼을 그리지 않는다 */
  onEditPress?: () => void;
  /** 「입력하기」를 누르면 그 칸 id를 알린다. 없으면 글자만 보인다 */
  onRowPress?: (rowId: string) => void;
}

/**
 * 내 조건 영역 하나. 흰 바탕에 판 제목 + 「수정」, 그 아래 줄을 바로 놓는다(Figma 09 확정 `2149:372`, -733).
 * 영역 사이 선은 화면(ProfileInfoScreen)이 그린다.
 * 추가 질문 묶음은 같은 영역 안에서 구분선으로만 띄운다. 질문 이름이 이미 묶음을 말해 주고,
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
            hitSlop={spacing[12]}
            onPress={onEditPress}
            style={styles.editButton}
          >
            <Text style={styles.editLabel}>수정</Text>
          </Pressable>
        ) : null}
      </View>
      <View>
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
    gap: fineSpacing[2],
    paddingTop: spacing[16],
    paddingBottom: fineSpacing[10],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
    paddingBottom: fineSpacing[2],
  },
  title: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  // 테두리·그림자 없이 글자만 둔다. 오른쪽 끝을 줄 값(「있어요」·「입력하기 ›」)과 맞추고, 누르는 영역은 hitSlop으로 넓힌다.
  editButton: {
    justifyContent: 'center',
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
