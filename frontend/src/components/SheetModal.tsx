import { useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardAvoidingView, useKeyboardState } from 'react-native-keyboard-controller';

import { colors } from '@/theme/colors';
import { radius, sizes } from '@/theme/spacing';

/** 열 때·닫을 때 걸리는 시간(ms). */
const OPEN_DURATION = 250;
const CLOSE_DURATION = 200;
/** 끌어서 닫기: 시트 높이의 이 비율보다 많이 내리거나, 이 속도(px/s)보다 빠르게 튕기면 닫는다(-708). */
const DRAG_CLOSE_RATIO = 0.3;
const DRAG_CLOSE_VELOCITY = 1000;

interface SheetModalProps {
  /** 닫힘 애니메이션이 끝난 뒤 부른다. 화면은 여기서 시트를 없앤다. */
  onClose: () => void;
  /** 뒤 어두운 막을 눌렀을 때 읽어 줄 이름. 예: '근거 시트 닫기' */
  backdropLabel: string;
  /** 바닥에 붙는 시트의 모양(위치·모서리·여백 등). */
  sheetStyle: StyleProp<ViewStyle>;
  /**
   * 켜면 시트 맨 위에 드래그 핸들 띠를 그리고, 띠를 끌어 내려 닫을 수 있다(-708). 뒤 막은 Figma 11/12 값(#0F1729 45%).
   * 끈 시트는 지금처럼 핸들을 시트가 직접 그리고 뒤 막은 검정 32%다.
   */
  isDraggable?: boolean;
  /**
   * 켜면 키보드가 뜰 때 시트를 키보드 위로 올리고, 시트 최대 높이를 키보드 위 공간 안으로 줄인다(-735).
   * 입력칸이 있는 시트만 켠다. 키보드 위치는 `_layout`의 `KeyboardProvider`(react-native-keyboard-controller)가 알려 준다.
   */
  avoidsKeyboard?: boolean;
  /**
   * 안드로이드 뒤로 가기. 주면 시트를 닫는 대신 이것을 부른다(시트 안 두 번째 화면에서 첫 화면으로, -841).
   * 첫 화면에서는 넘기지 않아 기존처럼 닫힌다.
   */
  onBackPress?: () => void;
  /** 시트 안 닫기 버튼은 넘겨받은 close를 불러야 닫힘 애니메이션이 보인다. */
  children: ReactNode | ((close: () => void) => ReactNode);
}

/**
 * 바텀시트 틀. 뒤 막은 서서히 어두워지고(fade) 시트만 아래에서 올라온다(slide).
 * `Modal animationType="slide"`는 막까지 같이 올라와서 쓰지 않는다.
 * 막을 누르거나 뒤로 가기·닫기 버튼을 누르면 반대로 움직인 뒤 onClose를 부른다.
 */
export function SheetModal({
  onClose,
  backdropLabel,
  sheetStyle,
  isDraggable = false,
  avoidsKeyboard = false,
  onBackPress,
  children,
}: SheetModalProps) {
  const { height: windowHeight } = useWindowDimensions();
  const keyboardHeight = useKeyboardState((state) => (state.isVisible ? state.height : 0));
  const keyboardMaxHeight = avoidsKeyboard
    ? getKeyboardMaxHeight(sheetStyle, windowHeight - keyboardHeight)
    : null;
  // 0 = 닫힘(막 투명·시트 화면 아래), 1 = 열림. 한 번 만든 값을 계속 쓴다.
  const [progress] = useState(() => new Animated.Value(0));
  // 끌어 내린 거리(px). 0이면 제자리.
  const [dragY] = useState(() => new Animated.Value(0));
  // 시트 높이(onLayout). 닫힐지 정하는 기준과 뒤 막이 옅어지는 정도에 쓴다.
  const [sheetHeight, setSheetHeight] = useState(0);
  // 닫히는 중에 또 누르면 한 번만 닫는다.
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: OPEN_DURATION,
      useNativeDriver: true,
    }).start();
  }, [progress]);

  function close() {
    if (isClosing) {
      return;
    }
    setIsClosing(true);
    Animated.timing(progress, {
      toValue: 0,
      duration: CLOSE_DURATION,
      useNativeDriver: true,
    }).start(() => onClose());
  }

  // 아래로만 따라 내려온다. 손을 떼면 많이 내렸거나 빠르게 튕겼으면 닫고, 아니면 제자리로 돌아간다.
  const dragGesture = Gesture.Pan()
    .runOnJS(true)
    .onUpdate((event) => {
      dragY.setValue(Math.max(0, event.translationY));
    })
    .onEnd((event) => {
      const distance = Math.max(0, event.translationY);
      const shouldClose =
        distance > sheetHeight * DRAG_CLOSE_RATIO || event.velocityY > DRAG_CLOSE_VELOCITY;
      if (shouldClose) {
        close();
      } else {
        Animated.spring(dragY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
      }
    });

  const translateY = Animated.add(
    progress.interpolate({ inputRange: [0, 1], outputRange: [windowHeight, 0] }),
    dragY,
  );
  // 뒤 막 투명도 = 열림 정도 × (1 − 내린 거리 / 시트 높이).
  const dragFade = dragY.interpolate({
    inputRange: [0, Math.max(1, sheetHeight || windowHeight)],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const backdropOpacity = isDraggable ? Animated.multiply(progress, dragFade) : progress;

  return (
    <Modal
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onBackPress ?? close}
    >
      {/* Android Modal은 앱 루트 밖이라 제스처를 받으려면 따로 감싼다. */}
      <GestureHandlerRootView style={styles.fill}>
        {/* 어두운 막은 키보드 뒤까지 화면 전체를 덮는다. 누르기는 아래 영역 안의 Pressable이 받는다. */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.backdrop,
            isDraggable && styles.dragBackdrop,
            { opacity: backdropOpacity },
          ]}
        />
        {/*
          시트가 붙는 영역. 키보드가 뜨면 안쪽 영역의 bottom이 키보드 높이만큼 올라가 시트의 bottom·maxHeight(%)가
          키보드 위 공간을 기준으로 잡힌다. behavior="height"는 키보드가 닫혀도 줄인 높이가 남아서(-854)
          닫힐 때마다 bottom을 0으로 다시 주는 "position"을 쓴다. 안쪽 영역이 화면을 덮으므로 막 누르기도 이 안에 둔다.
        */}
        <KeyboardAvoidingView
          behavior="position"
          enabled={avoidsKeyboard}
          style={styles.keyboardArea}
          contentContainerStyle={styles.keyboardArea}
        >
          <Pressable accessibilityLabel={backdropLabel} style={styles.fill} onPress={close} />
          <Animated.View
            onLayout={(event) => {
              setSheetHeight(event.nativeEvent.layout.height);
            }}
            style={[sheetStyle, keyboardMaxHeight, { transform: [{ translateY }] }]}
          >
            {isDraggable ? (
              <GestureDetector gesture={dragGesture}>
                <View accessibilityLabel="끌어 내려 닫기" style={styles.dragZone}>
                  <View style={styles.dragHandle} />
                </View>
              </GestureDetector>
            ) : null}
            {typeof children === 'function' ? children(close) : children}
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

/**
 * 시트의 퍼센트 최대 높이(예: '85%')를 키보드 위 공간 기준 숫자로 바꾼다(-855).
 * 퍼센트로 두면 키보드가 닫혀 영역이 다시 커져도 시트가 다시 그려지기 전까지 키보드가 떠 있을 때 값에 묶인다(Android).
 * 숫자로 넣으면 키보드 높이가 바뀔 때마다 값이 바뀌어 시트가 다시 계산된다. 퍼센트가 아니면 null.
 */
function getKeyboardMaxHeight(
  sheetStyle: StyleProp<ViewStyle>,
  spaceHeight: number,
): { maxHeight: number } | null {
  const { maxHeight } = StyleSheet.flatten(sheetStyle) ?? {};
  if (typeof maxHeight !== 'string' || !maxHeight.endsWith('%')) {
    return null;
  }
  const ratio = Number.parseFloat(maxHeight) / 100;
  return Number.isFinite(ratio) ? { maxHeight: spaceHeight * ratio } : null;
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
  },
  keyboardArea: {
    ...StyleSheet.absoluteFill,
  },
  dragBackdrop: {
    backgroundColor: colors.sheetDim,
  },
  fill: {
    flex: 1,
  },
  // 시트 맨 위 끄는 띠(높이 28). 가운데 핸들은 위에서 8(Figma 11/12 `2059:775`).
  dragZone: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1,
    alignItems: 'center',
    height: sizes.sheetDragZoneHeight,
    paddingTop: sizes.sheetDragHandleTop,
  },
  dragHandle: {
    width: sizes.sheetHandleWidth,
    height: sizes.sheetHandleHeight,
    borderRadius: radius[2],
    backgroundColor: colors.sheetHandle,
  },
});
