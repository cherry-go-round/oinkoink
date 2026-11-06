import {
  getLoginIdError,
  getPasswordConfirmError,
  getPasswordError,
  isCredentialValid,
} from './credentialRules';

describe('아이디 규칙', () => {
  test.each(['test', 'qx15', 'a123', 'abcdefghij0123456789'])('%s는 맞는 아이디다', (loginId) => {
    expect(getLoginIdError(loginId)).toBeNull();
  });

  test('빈 값은 아직 입력 전이라 오류가 없다', () => {
    expect(getLoginIdError('')).toBeNull();
  });

  test.each([
    ['1abc', '영문 소문자로 시작해 주세요.'],
    ['Abcd', '영문 소문자로 시작해 주세요.'],
    ['abC1', '영문 소문자와 숫자만 쓸 수 있어요.'],
    ['ab_1', '영문 소문자와 숫자만 쓸 수 있어요.'],
    ['ab c', '영문 소문자와 숫자만 쓸 수 있어요.'],
    ['abc', '4~20자로 입력해 주세요.'],
    ['abcdefghij01234567890', '4~20자로 입력해 주세요.'],
  ])('%s는 「%s」', (loginId, message) => {
    expect(getLoginIdError(loginId)).toBe(message);
  });
});

describe('비밀번호 규칙', () => {
  test.each(['abcd1234', 'Abcd!234', 'a1'.repeat(32)])('%s는 맞는 비밀번호다', (password) => {
    expect(getPasswordError(password, 'tester1')).toBeNull();
  });

  test.each([
    ['abcd 1234', '공백 없이 입력해 주세요.'],
    ['abc1234', '8~64자로 입력해 주세요.'],
    ['a1'.repeat(32) + 'a', '8~64자로 입력해 주세요.'],
    ['abcdefgh', '영문과 숫자를 모두 넣어 주세요.'],
    ['12345678', '영문과 숫자를 모두 넣어 주세요.'],
  ])('%s는 「%s」', (password, message) => {
    expect(getPasswordError(password, 'tester1')).toBe(message);
  });

  test('아이디와 같으면 쓸 수 없다', () => {
    expect(getPasswordError('tester123', 'tester123')).toBe('아이디와 다른 비밀번호를 써 주세요.');
  });
});

describe('비밀번호 확인과 전체 검사', () => {
  test('비밀번호 확인이 다르면 문구를 보인다', () => {
    expect(getPasswordConfirmError('abcd1234', 'abcd1235')).toBe('비밀번호가 서로 달라요.');
    expect(getPasswordConfirmError('abcd1234', '')).toBeNull();
  });

  test('모두 규칙에 맞고 확인이 같아야 가입할 수 있다', () => {
    expect(isCredentialValid('tester1', 'abcd1234', 'abcd1234')).toBe(true);
    expect(isCredentialValid('tester1', 'abcd1234', 'abcd123')).toBe(false);
    expect(isCredentialValid('1tester', 'abcd1234', 'abcd1234')).toBe(false);
    expect(isCredentialValid('', '', '')).toBe(false);
  });
});
