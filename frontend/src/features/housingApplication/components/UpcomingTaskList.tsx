import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LinkLabel } from '@/components/LinkLabel';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getUpcomingTaskDueText } from '../nextTaskScreen';
import type { NextTask } from '../types';

interface UpcomingTaskListProps {
  /** 「이후 할 일」. 상태 모름 기록은 「공고에 나온 할 일」이다 */
  title: string;
  tasks: readonly NextTask[];
  /** 검증하지 못한 행동의 「공고문에서 확인하기 ›」. 열 공고문이 없으면 null이라 글자만 둔다 */
  onOpenNoticeDocument: (() => void) | null;
}

/**
 * 할 일 화면의 이후 할 일 타임라인(Figma 08 `2648:4368`).
 * 왼쪽 점과 세로선으로 순서를 보이고, 줄마다 제목과 기한을 둔다.
 * 기한을 검증하지 못한 공고 행동은 기한 대신 「공고 원문에서 확인 · 공고 원문 보기 ›」다.
 */
export function UpcomingTaskList({ title, tasks, onOpenNoticeDocument }: UpcomingTaskListProps) {
  if (tasks.length === 0) {
    return null;
  }
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      <View>
        {tasks.map((task, index) => (
          <View key={task.taskKey} style={styles.row}>
            <View style={styles.rail}>
              <View style={styles.dot} />
              {index < tasks.length - 1 && <View style={styles.line} />}
            </View>
            <View style={styles.body}>
              <Text style={styles.taskTitle}>{task.title}</Text>
              <TaskDueLine task={task} onOpenNoticeDocument={onOpenNoticeDocument} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function TaskDueLine({
  task,
  onOpenNoticeDocument,
}: {
  task: NextTask;
  onOpenNoticeDocument: (() => void) | null;
}) {
  const dueText = getUpcomingTaskDueText(task);
  if (dueText !== null) {
    return <Text style={styles.dueText}>{dueText}</Text>;
  }
  // 열 공고문이 없으면 누를 곳도 없다. 누르면 공고 상세로만 가는 링크를 두느니 글자로 둔다(11/16).
  if (onOpenNoticeDocument === null) {
    return <Text style={styles.dueText}>공고문에서 확인</Text>;
  }
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${task.title}, 공고문에서 확인하기`}
      hitSlop={spacing[8]}
      onPress={onOpenNoticeDocument}
    >
      <LinkLabel label="공고문에서 확인하기" style={styles.unverifiedLink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[16],
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  row: {
    flexDirection: 'row',
    gap: spacing[12],
  },
  rail: {
    alignItems: 'center',
    width: spacing[12],
  },
  dot: {
    width: spacing[8],
    height: spacing[8],
    marginTop: fineSpacing[6],
    borderRadius: radius[4],
    backgroundColor: colors.gaugePending,
  },
  line: {
    flex: 1,
    width: 1,
    marginVertical: fineSpacing[3],
    backgroundColor: colors.divider,
  },
  body: {
    flex: 1,
    gap: fineSpacing[2],
    paddingBottom: spacing[20],
  },
  taskTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  dueText: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  unverifiedLink: {
    ...textStyles.caption12Regular,
  },
});
