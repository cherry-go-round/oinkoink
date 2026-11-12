import { type Href, router } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { TopBar } from '@/components/TopBar';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { getTodayDateKey } from '@/utils/date';

import { ProfileSectionCard } from '../components/ProfileSectionCard';
import { ProfileSectionTabs } from '../components/ProfileSectionTabs';
import { useMyProfile } from '../hooks/useMyProfile';
import { listProfileSections } from '../profileRows';
import { findVisibleStep, type SectionTops } from '../sectionScroll';

const SCREEN_TITLE = '내 조건';
const FIRST_STEP = 1;
// 영역 제목이 탭에 붙지 않게 띄우는 간격
const SECTION_SCROLL_GAP = spacing[16];
const ARRIVAL_TOLERANCE = 2;

interface PressedTab {
  step: number;
  targetY: number;
  /** 목표에 도착한 위치. 아직 가는 중이면 null */
  arrivedY: number | null;
}

/**
 * 내 조건 조회(USR-02, Figma 09 확정 `2149:372`). 메뉴의 「내 조건」 줄에서 연다(탭 이름과 겹치지 않게 「내 정보」에서 바꿈, -733).
 * 8개 영역을 한 스크롤에 잇고, 탭은 그 영역으로 가는 바로가기다.
 * 스크롤하면 탭 밑줄이 따라간다. 동작은 공고 상세(-463)와 같다.
 */
export function ProfileInfoScreen() {
  const profileRequest = useMyProfile();
  const insets = useSafeAreaInsets();
  const [today] = useState(() => getTodayDateKey());
  const scrollRef = useRef<ScrollView>(null);
  // 탭을 누를 때 미끄러지던 스크롤을 그 자리에서 멈추는 데 쓴다.
  const lastScrollYRef = useRef(0);
  const [sectionTops, setSectionTops] = useState<SectionTops>({});
  const [visibleStep, setVisibleStep] = useState(FIRST_STEP);
  // 누른 탭은 그 영역에 도착한 뒤 다시 움직일 때까지 선택 상태로 둔다(짧은 영역이 맨 위까지 못 올라와도 보이게).
  const [pressedTab, setPressedTab] = useState<PressedTab | null>(null);
  const activeStep = pressedTab?.step ?? visibleStep;

  function handleBackPress() {
    // 주소로 바로 들어온 경우(웹 새로고침 등)에는 돌아갈 화면이 없어 내 정보 탭으로 보낸다.
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/profile');
    }
  }

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const scrollY = contentOffset.y;
    lastScrollYRef.current = scrollY;
    const isAtBottom = scrollY + layoutMeasurement.height >= contentSize.height - 1;
    setVisibleStep(
      findVisibleStep(
        sectionTops,
        scrollY + SECTION_SCROLL_GAP + spacing[8],
        isAtBottom,
        FIRST_STEP,
      ),
    );
    updatePressedTab(scrollY, isAtBottom);
  }

  // 목표 위치(또는 맨 아래)에 도착하면 그 위치를 적어 두고, 거기서 움직이면 풀어 준다.
  function updatePressedTab(scrollY: number, isAtBottom: boolean) {
    if (pressedTab === null) {
      return;
    }
    if (pressedTab.arrivedY === null) {
      if (Math.abs(scrollY - pressedTab.targetY) <= ARRIVAL_TOLERANCE || isAtBottom) {
        setPressedTab({ ...pressedTab, arrivedY: scrollY });
      }
    } else if (Math.abs(scrollY - pressedTab.arrivedY) > ARRIVAL_TOLERANCE) {
      setPressedTab(null);
    }
  }

  function handleSectionLayout(step: number, event: LayoutChangeEvent) {
    const top = event.nativeEvent.layout.y;
    setSectionTops((previous) =>
      previous[step] === top ? previous : { ...previous, [step]: top },
    );
  }

  function handleTabPress(step: number) {
    const top = sectionTops[step];
    if (top === undefined) {
      return;
    }
    const targetY = Math.max(0, top - SECTION_SCROLL_GAP);
    setPressedTab({ step, targetY, arrivedY: null });
    // 스크롤이 미끄러지는 중이면(안드로이드 관성) 이동 명령이 덮이므로 한 번 멈춘 뒤 움직인다.
    scrollRef.current?.scrollTo({ y: lastScrollYRef.current, animated: false });
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: targetY, animated: true });
    });
  }

  if (profileRequest.error) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <TopBar variant="page" title={SCREEN_TITLE} onBackPress={handleBackPress} />
        <ErrorState error={profileRequest.error} onRetryPress={profileRequest.refetch} />
      </SafeAreaView>
    );
  }

  if (!profileRequest.data) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <TopBar variant="page" title={SCREEN_TITLE} onBackPress={handleBackPress} />
        <View style={styles.loading}>
          <ActivityIndicator color={colors.textAccent} />
        </View>
      </SafeAreaView>
    );
  }

  const sections = listProfileSections(profileRequest.data, today);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <TopBar variant="page" title={SCREEN_TITLE} onBackPress={handleBackPress}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="내 조건 검색"
          onPress={() => router.push('/my-info/search' as Href)}
          style={styles.searchButton}
        >
          {/* 공고 탭 검색 버튼과 같은 아이콘 */}
          <Icon name="search" size={sizes.iconLarge} color={colors.textPrimary} />
        </Pressable>
      </TopBar>
      <ProfileSectionTabs tabs={sections} activeStep={activeStep} onTabPress={handleTabPress} />
      <ScrollView
        ref={scrollRef}
        // 아래 안전 영역을 띄우지 않으므로, 마지막 카드가 안드로이드 하단 바에 가리지 않게 그만큼 더 띄운다.
        contentContainerStyle={[styles.content, { paddingBottom: spacing[32] + insets.bottom }]}
        scrollEventThrottle={16}
        onScroll={handleScroll}
        onScrollBeginDrag={() => setPressedTab(null)}
      >
        {sections.map((section, index) => (
          <View key={section.step} onLayout={(event) => handleSectionLayout(section.step, event)}>
            {/* 흰 바탕이라 영역 사이를 회색 선으로 나눈다. */}
            {index > 0 && <View style={styles.sectionDivider} />}
            <ProfileSectionCard
              section={section}
              onEditPress={() => router.push(`/my-info/edit/${section.step}` as Href)}
              onRowPress={(rowId) =>
                router.push(
                  `/my-info/edit/${section.step}?focus=${encodeURIComponent(rowId)}` as Href,
                )
              }
            />
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingTop: spacing[8],
    paddingHorizontal: spacing[20],
  },
  sectionDivider: {
    height: 1,
    marginVertical: spacing[12],
    backgroundColor: colors.border,
  },
  searchButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
  },
});
