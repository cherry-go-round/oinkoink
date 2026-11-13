import { splitByKeyword } from './keywordHighlight';

describe('제목의 검색어 나누기', () => {
  test('검색어가 없으면 통째로 돌려준다', () => {
    expect(splitByKeyword('정선사북 행복주택', undefined)).toEqual([
      { text: '정선사북 행복주택', isMatch: false },
    ]);
    expect(splitByKeyword('정선사북 행복주택', '  ')).toEqual([
      { text: '정선사북 행복주택', isMatch: false },
    ]);
  });

  test('일치하는 곳을 모두 나눈다', () => {
    expect(splitByKeyword('행복주택과 행복주택 추가', ' 행복주택 ')).toEqual([
      { text: '행복주택', isMatch: true },
      { text: '과 ', isMatch: false },
      { text: '행복주택', isMatch: true },
      { text: ' 추가', isMatch: false },
    ]);
  });

  test('일치하는 곳이 없으면 통째로 돌려준다', () => {
    expect(splitByKeyword('하남 감일 국민임대', '행복')).toEqual([
      { text: '하남 감일 국민임대', isMatch: false },
    ]);
  });
});
