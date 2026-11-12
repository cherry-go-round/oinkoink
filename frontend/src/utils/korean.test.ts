import { appendAndParticle } from './korean';

describe('appendAndParticle', () => {
  it.each([
    ['배우자', '배우자와'],
    ['부모 2명', '부모 2명과'],
    ['서울 청년매입', '서울 청년매입과'],
    ['김제 국민임대', '김제 국민임대와'],
  ])('마지막 글자의 받침으로 고른다: %s', (word, expected) => {
    expect(appendAndParticle(word)).toBe(expected);
  });

  it('끝이 괄호·숫자면 앞의 한글 글자를 본다', () => {
    expect(appendAndParticle('청년 매입임대 모집 공고(2026.11.05.)')).toBe(
      '청년 매입임대 모집 공고(2026.11.05.)와',
    );
    expect(appendAndParticle('행복주택 1단지')).toBe('행복주택 1단지와');
    expect(appendAndParticle('수원 행복주택 (정정)')).toBe('수원 행복주택 (정정)과');
  });

  it('한글이 없으면 와', () => {
    expect(appendAndParticle('LH')).toBe('LH와');
    expect(appendAndParticle('')).toBe('와');
  });
});
