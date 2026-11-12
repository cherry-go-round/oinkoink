// 한국어 문장을 이어 붙일 때 쓰는 조사 처리.

const HANGUL_SYLLABLE_START = 0xac00;
const HANGUL_SYLLABLE_COUNT = 11172;
const FINAL_CONSONANT_COUNT = 28;

/**
 * 말 뒤에 '와'·'과'를 붙인다. 마지막 한글 글자의 받침으로 고른다. 예: '배우자와', '부모 2명과'.
 * 공고 원문 제목(예: 「…모집 공고(2026.11.05.)」)처럼 끝이 괄호·숫자면 건너뛰고 앞의 한글을 본다. 한글이 없으면 '와'.
 */
export function appendAndParticle(word: string): string {
  for (let index = word.length - 1; index >= 0; index -= 1) {
    const code = word.charCodeAt(index) - HANGUL_SYLLABLE_START;
    if (code >= 0 && code < HANGUL_SYLLABLE_COUNT) {
      return `${word}${code % FINAL_CONSONANT_COUNT === 0 ? '와' : '과'}`;
    }
  }
  return `${word}와`;
}
