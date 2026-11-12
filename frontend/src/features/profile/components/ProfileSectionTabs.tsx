import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, sizes } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getTabScrollX } from '../sectionScroll';

interface ProfileSectionTabsProps {
  tabs: { step: number; title: string }[];
  activeStep: number;
  onTabPress: (step: number) => void;
}

/**
 * 내 정보 영역 탭(Figma `Section Tabs`). 공고 상세 탭과 모양이 같고, 8개라 가로로 민다.
 * 선택한 탭이 바뀌면 탭 줄도 밀려서 그 탭이 화면 안에 보인다.
 */
export function ProfileSectionTabs({ tabs, activeStep, onTabPress }: ProfileSectionTabsProps) {
  const scrollRef = useRef<ScrollView>(null);
  const [tabFrames, setTabFrames] = useState<Record<number, { x: number; width: number }>>({});
  const [viewportWidth, setViewportWidth] = useState(0);
  const activeFrame = tabFrames[activeStep];

  useEffect(() => {
    if (activeFrame !== undefined && viewportWidth > 0) {
      scrollRef.current?.scrollTo({
        x: getTabScrollX(activeFrame.x, activeFrame.width, viewportWidth),
        animated: true,
      });
    }
  }, [activeFrame, viewportWidth]);

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      accessibilityRole="tablist"
      showsHorizontalScrollIndicator={false}
      onLayout={(event) => setViewportWidth(event.nativeEvent.layout.width)}
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      {tabs.map((tab) => {
        const isActive = tab.step === activeStep;
        return (
          <Pressable
            key={tab.step}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            onLayout={(event) => {
              const { x, width } = event.nativeEvent.layout;
              setTabFrames((previous) => ({ ...previous, [tab.step]: { x, width } }));
            }}
            onPress={() => onTabPress(tab.step)}
            style={[styles.tab, isActive && styles.activeTab]}
          >
            <Text style={isActive ? styles.activeLabel : styles.label}>{tab.title}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 0,
    flexShrink: 0,
    backgroundColor: colors.surface,
  },
  // 회색 선은 스크롤 안쪽에 둔다. 바깥(ScrollView)에 두면 안드로이드가 선 위로 내린 남색 밑줄을 잘라 안 보인다.
  content: {
    flexGrow: 1,
    borderBottomWidth: sizes.statusTabIndicator,
    borderColor: colors.tabTrack,
  },
  tab: {
    alignItems: 'center',
    justifyContent: 'center',
    height: sizes.detailTabHeight,
    paddingHorizontal: fineSpacing[14],
    marginBottom: -sizes.statusTabIndicator,
    borderBottomWidth: sizes.statusTabIndicator,
    borderColor: 'transparent',
  },
  activeTab: {
    borderColor: colors.textAccent,
  },
  label: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
  activeLabel: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
});
