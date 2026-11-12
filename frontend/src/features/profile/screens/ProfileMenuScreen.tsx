import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DeleteConfirmDialog } from '@/components/DeleteConfirmDialog';
import { InterestRegionSheet } from '@/components/InterestRegionSheet';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { TERMS } from '@/features/auth/terms';
import { useBottomNavigationInset } from '@/hooks/useBottomNavigationInset';
import { useInterestRegions } from '@/hooks/useInterestRegions';
import { getRegionSummary } from '@/utils/region/region';
import { regionOptions } from '@/utils/region/regionData';
import type { InterestRegion } from '@/utils/region/types';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

/**
 * 내 정보 탭 메뉴(Figma 09 `USR-02·COM-03 내 정보 · 확정 (11/12 새 버전)` `2149:372`, D안).
 * 회색 바탕에 흰 판은 이 메뉴 화면만 쓰고, 메뉴에서 열리는 화면은 흰 바탕이다.
 * 계정 삭제·파일로 받기·저장된 정보 관리는 만들지 않는다(11/09 -219 결정, 탈퇴는 팀에 요청).
 */
export function ProfileMenuScreen() {
  const { logout } = useAuth();
  // 홈·공고·일정 탭과 같은 기기 저장 관심 지역
  const {
    regions: interestRegions,
    saveError: regionSaveError,
    saveRegions,
    clearSaveError,
  } = useInterestRegions();
  const [isRegionSheetOpen, setIsRegionSheetOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [logoutError, setLogoutError] = useState<string | undefined>();
  const isLoggingOut = useRef(false);
  const bottomNavigationInset = useBottomNavigationInset();

  function handleRegionPress() {
    clearSaveError();
    setIsRegionSheetOpen(true);
  }

  async function handleRegionApply(regions: InterestRegion[]) {
    if (await saveRegions(regions)) {
      setIsRegionSheetOpen(false);
    }
  }

  async function handleLogout() {
    if (isLoggingOut.current) return;
    isLoggingOut.current = true;
    setLogoutError(undefined);
    try {
      await logout();
      setIsLogoutConfirmOpen(false);
    } catch {
      setLogoutError('로그아웃하지 못했어요. 연결을 확인하고 다시 시도해 주세요.');
    } finally {
      isLoggingOut.current = false;
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* 홈·공고 탭처럼 맨 위 왼쪽에 탭 이름을 둔다. */}
      <View style={styles.titleBar}>
        <Text accessibilityRole="header" style={styles.title}>
          내 정보
        </Text>
      </View>
      {/* 탭바가 내용 위에 겹쳐 있어 그만큼 아래를 띄운다(-704). */}
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: spacing[16] + bottomNavigationInset },
        ]}
      >
        <MenuCard title="MY">
          {/* 탭 이름(내 정보)과 겹치지 않게 「내 조건」이라 부른다. */}
          <MenuRow label="내 조건" onPress={() => router.push('/my-info' as Href)} />
          <MenuRow
            label="관심 지역"
            description={interestRegions ? getRegionSummary(interestRegions) : undefined}
            onPress={handleRegionPress}
          />
          <MenuRow
            label="알림 설정"
            onPress={() => router.push('/my-info/notifications' as Href)}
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
          <MenuRow
            label="오픈소스·그림 출처"
            onPress={() => router.push('/my-info/credits' as Href)}
          />
        </MenuCard>
        <MenuCard title="회원">
          <MenuRow
            label="로그아웃"
            onPress={() => {
              setLogoutError(undefined);
              setIsLogoutConfirmOpen(true);
            }}
          />
        </MenuCard>
      </ScrollView>
      {isRegionSheetOpen && (
        <InterestRegionSheet
          regionOptions={regionOptions}
          initialRegions={interestRegions ?? []}
          onApply={handleRegionApply}
          onClose={() => setIsRegionSheetOpen(false)}
          error={regionSaveError}
        />
      )}
      {isLogoutConfirmOpen && (
        <DeleteConfirmDialog
          title="로그아웃할까요?"
          description="다시 로그인하면 저장한 정보를 그대로 볼 수 있어요."
          note={logoutError}
          confirmLabel="로그아웃"
          onConfirm={() => {
            void handleLogout();
          }}
          onCancel={() => setIsLogoutConfirmOpen(false)}
        />
      )}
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
  // 공고 탭 제목 줄과 같은 높이·왼쪽 여백
  titleBar: {
    justifyContent: 'center',
    height: sizes.topAppBarHeight,
    paddingHorizontal: spacing[20],
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textAccent,
  },
  content: {
    gap: spacing[12],
    paddingTop: spacing[8],
    paddingHorizontal: spacing[20],
  },
  card: {
    paddingTop: spacing[16],
    paddingBottom: fineSpacing[6],
    paddingHorizontal: spacing[16],
    borderRadius: radius[20],
    backgroundColor: colors.surface,
  },
  cardTitle: {
    ...textStyles.body16Bold,
    marginBottom: fineSpacing[2],
    color: colors.textPrimary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: fineSpacing[11],
  },
  rowText: {
    flex: 1,
  },
  rowLabel: {
    ...textStyles.body16Medium,
    color: colors.textPrimary,
  },
  rowDescription: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  rowIcon: {
    width: sizes.menuRowIcon,
    height: sizes.menuRowIcon,
  },
});
