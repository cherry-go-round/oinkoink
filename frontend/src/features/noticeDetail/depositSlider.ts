// 보증금 전환 막대(DepositSlider) 계산. 화면은 이 값으로 손잡이를 옮기고 진동을 준다(-744·-789).

/** 금액이 가장 가까운 단계 번호 */
export function findNearestIndex(deposits: readonly number[], amount: number): number {
  let nearest = 0;
  deposits.forEach((deposit, index) => {
    if (Math.abs(deposit - amount) < Math.abs(deposits[nearest] - amount)) {
      nearest = index;
    }
  });
  return nearest;
}

/**
 * 끄는 동안의 상태(끄는 중인지, 마지막으로 알린 단계). 제스처 콜백에서 바꾸고 읽는 값이라 React 상태가 아닌 객체에 둔다.
 * 부모가 다시 그리기 전에도 같은 단계를 두 번 알리지 않고, 진동을 「직전 단계 → 새 단계」로 판단할 수 있게 한다.
 */
export class SliderDragState {
  private dragging = false;
  private index: number;

  constructor(index: number) {
    this.index = index;
  }

  isDragging(): boolean {
    return this.dragging;
  }

  currentIndex(): number {
    return this.index;
  }

  setIndex(index: number): void {
    this.index = index;
  }

  start(): void {
    this.dragging = true;
  }

  /** 끄기를 끝낸다. 끄는 중이었으면 true */
  finish(): boolean {
    const wasDragging = this.dragging;
    this.dragging = false;
    return wasDragging;
  }
}

/** 막대 안 x(px)를 0~막대 폭 사이로 자른다. 끄는 중 손가락이 막대 밖으로 나가도 끝에 붙어 따라간다 */
export function clampTrackX(x: number, trackWidth: number): number {
  return Math.min(Math.max(x, 0), Math.max(trackWidth, 0));
}

/**
 * 단계가 바뀔 때 진동할지. 「기본」 지점을 지나거나(그 위에 서는 것 포함) 양 끝에 닿을 때만 진동한다.
 * 단계마다 진동하면 단계가 촘촘한 공고에서 끄는 동안 진동이 몰려 지저분하다(11/13 폰 확인, -789).
 */
export function shouldPlayStepHaptic(
  previousIndex: number,
  nextIndex: number,
  baseIndex: number,
  lastIndex: number,
): boolean {
  if (previousIndex === nextIndex) {
    return false;
  }
  if (nextIndex === 0 || nextIndex === lastIndex) {
    return true;
  }
  const low = Math.min(previousIndex, nextIndex);
  const high = Math.max(previousIndex, nextIndex);
  // 기본에서 떠날 때는 진동하지 않고, 기본에 닿거나 기본을 건너뛸 때만 진동한다.
  return previousIndex !== baseIndex && baseIndex >= low && baseIndex <= high;
}
