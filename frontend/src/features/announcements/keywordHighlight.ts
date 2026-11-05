// 검색 결과 카드 제목의 검색어 강조(-327 검색 화면).

export interface KeywordPart {
  text: string;
  isMatch: boolean;
}

/** 제목을 검색어와 일치하는 조각과 나머지로 나눈다. 검색어가 없으면 통째로 돌려준다. */
export function splitByKeyword(text: string, keyword: string | undefined): KeywordPart[] {
  const target = keyword?.trim() ?? '';
  if (target === '') {
    return [{ text, isMatch: false }];
  }
  const parts: KeywordPart[] = [];
  let start = 0;
  let index = text.indexOf(target);
  while (index !== -1) {
    if (index > start) {
      parts.push({ text: text.slice(start, index), isMatch: false });
    }
    parts.push({ text: target, isMatch: true });
    start = index + target.length;
    index = text.indexOf(target, start);
  }
  if (start < text.length) {
    parts.push({ text: text.slice(start), isMatch: false });
  }
  return parts;
}
