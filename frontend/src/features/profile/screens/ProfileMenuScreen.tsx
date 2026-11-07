import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { TERMS } from '@/features/auth/terms';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { ProfileTopBar } from '../components/ProfileTopBar';

/** 내 정보 탭 메뉴. 회원탈퇴는 계정 삭제(-219·-248) 전까지 두지 않는다. */
export function ProfileMenuScreen() {
  const { logout } = useAuth();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ProfileTopBar title="내 정보" />
      <ScrollView contentContainerStyle={styles.content}>
        <MenuCard title="MY">
          <MenuRow
            label="내 정보"
            description="판정에 쓰는 조건을 보고 고쳐요"
            onPress={() => router.push('/my-info' as Href)}
          />
        </MenuCard>
        <MenuCard title="약관">
          {TERMS.map((term) => (
            <MenuRow
              key={term.id}
              label={term.title}
              onPress={() => router.push(`/my-info/terms/${term.id}` as Href)}
            />
          ))}
        </MenuCard>
        <MenuCard title="회원">
          <MenuRow label="로그아웃" onPress={logout} />
        </MenuCard>
      </ScrollView>
    </SafeAreaView>
  );
}

function MenuCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      {children}
    </View>
  );
}

interface MenuRowProps {
  label: string;
  description?: string;
  onPress: () => void;
}

function MenuRow({ label, description, onPress }: MenuRowProps) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        {description ? <Text style={styles.rowDescription}>{description}</Text> : null}
      </View>
      <Image source={require('@/assets/icons/arrow-right.svg')} style={styles.rowIcon} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgSubtle,
  },
  content: {
    gap: spacing[12],
    paddingTop: spacing[8],
    paddingBottom: spacing[16],
    paddingHorizontal: spacing[16],
  },
  card: {
    gap: fineSpacing[6],
    paddingTop: fineSpacing[14] + spacing[4],
    paddingBottom: spacing[8],
    paddingHorizontal: spacing[20],
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  cardTitle: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: fineSpacing[14],
  },
  rowText: {
    flex: 1,
    gap: fineSpacing[2],
  },
  rowLabel: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  rowDescription: {
    ...textStyles.body13Regular,
    color: colors.textSecondary,
  },
  rowIcon: {
    width: sizes.iconMedium,
    height: sizes.iconMedium,
  },
});
