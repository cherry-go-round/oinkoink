import { listProgressSegmentStates } from './progress';

describe('온보딩 진행 막대', () => {
  test('처음 답할 때는 지금 단계까지 채운다', () => {
    expect(listProgressSegmentStates(3, 8, null)).toEqual([
      'done',
      'done',
      'done',
      'empty',
      'empty',
      'empty',
      'empty',
      'empty',
    ]);
  });

  test('수정 중이면 전부 채우고 고치는 단계만 연파랑이다', () => {
    expect(listProgressSegmentStates(3, 8, 3)).toEqual([
      'done',
      'done',
      'editing',
      'done',
      'done',
      'done',
      'done',
      'done',
    ]);
  });

  test('수정으로 다른 단계 질문이 생기면 그 단계를 연파랑으로 둔다', () => {
    expect(listProgressSegmentStates(5, 8, 5).indexOf('editing')).toBe(4);
  });
});
