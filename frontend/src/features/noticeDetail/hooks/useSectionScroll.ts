import { useRef, useState } from 'react';
import type {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
} from 'react-native';

import { sizes, spacing } from '@/theme/spacing';

import type { DetailTabKey } from '../components/DetailTabs';
import { findVisibleSection, getSectionTops, type SectionHeights } from '../sectionScroll';

/** 탭으로 영역에 갔을 때 영역 시작과 위에 붙은 탭 사이 간격. */
const SECTION_SCROLL_GAP = spacing[16];
/** 고정 유형 바(위아래 8px + 변경 버튼 한 줄)를 아직 재지 못했을 때 쓰는 높이. */
const STICKY_BAR_ESTIMATED_HEIGHT = 52;
/** 탭으로 이동할 때 목표 위치에 '도착했다'고 보는 오차(px). */
const ARRIVAL_TOLERANCE = 2;
/** 영역들을 감싼 칸(tabBody) 위 여백. 첫 영역(내 분석)의 시작 위치다. */
export const TAB_BODY_PADDING_TOP = spacing[24];
/** 영역 사이 회색 띠 높이와 위아래 여백. */
export const SECTION_DIVIDER_HEIGHT = spacing[8];
export const SECTION_DIVIDER_MARGIN = spacing[32];
/** 한 영역 끝에서 다음 영역 시작까지 거리. */
const SECTION_GAP = SECTION_DIVIDER_HEIGHT + SECTION_DIVIDER_MARGIN * 2;

/** 누른 탭과 그 영역으로 가는 스크롤 목표. arrivedY는 도착한 위치(도착 전 null). */
interface PressedTab {
  tab: DetailTabKey;
  targetY: number;
  arrivedY: number | null;
}

/**
 * 공고 상세의 탭·구역 이동. 네 영역을 한 스크롤에 이어 붙이고, 탭은 그 영역으로 가는 바로가기다(S15P31A303-463).
 * 스크롤이 제자리 탭을 지나면 고정 탭을, 신청 유형 카드를 지나면 고정 유형 바를 띄운다.
 *
 * @param hasStickyBar 고정 유형 바를 띄울 수 있는지(판정 완료 + 보는 신청 유형 있음)
 */
export function useSectionScroll(hasStickyBar: boolean) {
  const scrollRef = useRef<ScrollView>(null);
  // 마지막 스크롤 위치. 탭을 누를 때 미끄러지던 스크롤을 그 자리에서 멈추는 데 쓴다.
  const lastScrollYRef = useRef(0);
  // 스크롤 위치로 고른 영역. 탭을 누르면 그 영역에 도착한 뒤 다시 움직일 때까지 누른 탭을 선택 상태로 둔다
  // (마지막 영역이 짧아 맨 위까지 못 올라와도 누른 탭이 보이게).
  const [visibleSection, setVisibleSection] = useState<DetailTabKey>('analysis');
  const [pressedTab, setPressedTab] = useState<PressedTab | null>(null);
  const activeTab = pressedTab?.tab ?? visibleSection;
  const [sectionHeights, setSectionHeights] = useState<SectionHeights>({});
  const sectionTops = getSectionTops(sectionHeights, TAB_BODY_PADDING_TOP, SECTION_GAP);
  // 고정 바: 「내 분석」 영역의 위치와 그 안 신청 유형 카드 아래 끝을 재서, 카드가 탭 뒤로 지나가면 띄운다.
  const [tabBodyTop, setTabBodyTop] = useState(0);
  const [trackCardBottom, setTrackCardBottom] = useState(0);
  const [isStickyBarVisible, setIsStickyBarVisible] = useState(false);
  // 제자리 탭의 위치. 스크롤이 이 위치를 지나면 화면 위에 고정 탭을 띄운다.
  const [tabsTop, setTabsTop] = useState(0);
  const [isTabsStuck, setIsTabsStuck] = useState(false);
  // 고정 유형 바 높이. 한 번 뜬 뒤 잰 값을 쓰고, 그 전에는 어림값을 쓴다.
  const [stickyBarHeight, setStickyBarHeight] = useState(STICKY_BAR_ESTIMATED_HEIGHT);

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const scrollY = contentOffset.y;
    lastScrollYRef.current = scrollY;
    const isPastTabs = tabsTop > 0 && scrollY >= tabsTop;
    if (isPastTabs !== isTabsStuck) {
      setIsTabsStuck(isPastTabs);
    }
    const isPastCard =
      trackCardBottom > 0 && scrollY + sizes.detailTabHeight > tabBodyTop + trackCardBottom;
    if (isPastCard !== isStickyBarVisible) {
      setIsStickyBarVisible(isPastCard);
    }
    // 위에 붙은 탭 바로 아래를 기준선으로, 그 선을 지난 영역을 지금 보이는 영역으로 본다.
    // 영역 위치는 tabBody 기준이라 기준선도 tabBody 기준으로 바꾼다.
    const isAtBottom = scrollY + layoutMeasurement.height >= contentSize.height - 1;
    const nextSection = findVisibleSection(
      sectionTops,
      scrollY +
        sizes.detailTabHeight +
        (isPastCard && hasStickyBar ? stickyBarHeight : 0) +
        SECTION_SCROLL_GAP +
        spacing[8] -
        tabBodyTop,
      isAtBottom,
    );
    if (nextSection !== visibleSection) {
      setVisibleSection(nextSection);
    }
    updatePressedTab(scrollY, isAtBottom);
  }

  // 누른 탭 유지: 목표 위치(또는 맨 아래)에 도착하면 그 위치를 적어 두고, 거기서 움직이면 풀어 준다.
  // 손으로 끌기(onScrollBeginDrag)가 없는 웹 휠 스크롤에서도 풀리게 하려는 것이다.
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

  // 영역 높이를 재 두고 시작 위치는 높이로 계산한다(tabBody 기준).
  // 웹 onLayout은 크기가 바뀔 때만 불려 y를 저장하면 앞 영역이 바뀐 뒤 옛 위치가 남는다(S15P31A303-616).
  function handleSectionLayout(section: DetailTabKey, event: LayoutChangeEvent) {
    const height = event.nativeEvent.layout.height;
    setSectionHeights((previous) =>
      previous[section] === height ? previous : { ...previous, [section]: height },
    );
  }

  // 탭 = 영역 바로가기. 영역 시작이 위에 붙은 탭 바로 아래에 오도록 스크롤한다.
  // 영역을 아직 재지 못해 옮기지 못하면 false(처음 열 탭을 다시 시도하는 데 쓴다, -795).
  function handleTabPress(tab: DetailTabKey): boolean {
    const top = sectionTops[tab];
    if (top === undefined || tabBodyTop === 0) {
      return false;
    }
    // 영역 제목이 탭에 붙지 않도록 탭 아래로 조금(16px) 띄운다.
    // 내 분석 아래 영역에 도착하면 고정 유형 바도 떠 있으므로 그 높이만큼 더 띄운다.
    const headerHeight =
      sizes.detailTabHeight + (tab !== 'analysis' && hasStickyBar ? stickyBarHeight : 0);
    const targetY = Math.max(0, tabBodyTop + top - headerHeight - SECTION_SCROLL_GAP);
    setPressedTab({ tab, targetY, arrivedY: null });
    // 스크롤이 아직 미끄러지는 중이면(안드로이드 관성) 이동 명령이 남은 관성에 덮여 제자리에 남는다.
    // 지금 위치로 한 번 멈춘 뒤 다음 프레임에 목표로 움직인다.
    scrollRef.current?.scrollTo({ y: lastScrollYRef.current, animated: false });
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: targetY, animated: true });
    });
    return true;
  }

  // 손으로 다시 끌기 시작하면 스크롤 위치로 탭을 고른다.
  function handleScrollBeginDrag() {
    setPressedTab(null);
  }

  return {
    scrollRef,
    activeTab,
    isTabsStuck,
    isStickyBarVisible,
    handleScroll,
    handleScrollBeginDrag,
    handleTabPress,
    handleSectionLayout,
    handleTabsLayout: (event: LayoutChangeEvent) => setTabsTop(event.nativeEvent.layout.y),
    handleTabBodyLayout: (event: LayoutChangeEvent) => setTabBodyTop(event.nativeEvent.layout.y),
    handleTrackCardLayout: (event: LayoutChangeEvent) =>
      setTrackCardBottom(event.nativeEvent.layout.height),
    handleStickyBarLayout: (event: LayoutChangeEvent) =>
      setStickyBarHeight(event.nativeEvent.layout.height),
  };
}
