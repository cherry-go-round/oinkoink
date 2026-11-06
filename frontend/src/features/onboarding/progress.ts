// 온보딩 진행 막대 칸 상태(S15P31A303-477).

/** done: 남색(지나온 단계), editing: 연파랑(최종 확인에서 고치는 중인 단계), empty: 회색(아직 안 한 단계) */
export type ProgressSegmentState = 'done' | 'editing' | 'empty';

/**
 * 막대 칸마다의 상태. 처음 답할 때는 지금 단계까지 채운다.
 * 최종 확인에서 '수정'으로 들어왔으면(`editingStep`) 모든 단계를 지나온 것이라 전부 채우고 고치는 단계만 연파랑으로 둔다.
 */
export function listProgressSegmentStates(
  step: number,
  stepCount: number,
  editingStep: number | null,
): ProgressSegmentState[] {
  return Array.from({ length: stepCount }, (_, index) => {
    const segmentStep = index + 1;
    if (editingStep !== null) {
      return segmentStep === editingStep ? 'editing' : 'done';
    }
    return segmentStep <= step ? 'done' : 'empty';
  });
}
