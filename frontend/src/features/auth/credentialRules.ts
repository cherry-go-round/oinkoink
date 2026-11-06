// 아이디 가입 규칙(-467). BE가 같은 규칙으로 다시 검사한다(11/05 BE 회신).
// - 아이디: 영문 소문자로 시작, 영문 소문자·숫자 4~20자
// - 비밀번호: 8~64자, 영문과 숫자 포함, 특수문자 허용, 공백 불가, 아이디와 같으면 안 됨

const LOGIN_ID_PATTERN = /^[a-z][a-z0-9]{3,19}$/;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 64;

export const LOGIN_ID_RULE_TEXT = '영문 소문자로 시작하는 영문 소문자·숫자 4~20자';
export const PASSWORD_RULE_TEXT = '영문·숫자 포함 8~64자, 공백 없이';

/** 아이디가 규칙에 맞지 않으면 그 이유 문구, 맞으면 null. 빈 값은 아직 입력 전이라 null이다. */
export function getLoginIdError(loginId: string): string | null {
  if (loginId === '') {
    return null;
  }
  if (!/^[a-z]/.test(loginId)) {
    return '영문 소문자로 시작해 주세요.';
  }
  if (!/^[a-z0-9]+$/.test(loginId)) {
    return '영문 소문자와 숫자만 쓸 수 있어요.';
  }
  if (!LOGIN_ID_PATTERN.test(loginId)) {
    return '4~20자로 입력해 주세요.';
  }
  return null;
}

/** 비밀번호가 규칙에 맞지 않으면 그 이유 문구, 맞으면 null. 빈 값은 아직 입력 전이라 null이다. */
export function getPasswordError(password: string, loginId: string): string | null {
  if (password === '') {
    return null;
  }
  if (/\s/.test(password)) {
    return '공백 없이 입력해 주세요.';
  }
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    return '8~64자로 입력해 주세요.';
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return '영문과 숫자를 모두 넣어 주세요.';
  }
  if (password === loginId) {
    return '아이디와 다른 비밀번호를 써 주세요.';
  }
  return null;
}

/** 비밀번호 확인이 다르면 문구, 같거나 아직 입력 전이면 null. */
export function getPasswordConfirmError(password: string, passwordConfirm: string): string | null {
  if (passwordConfirm === '' || passwordConfirm === password) {
    return null;
  }
  return '비밀번호가 서로 달라요.';
}

/** 아이디·비밀번호·비밀번호 확인이 모두 입력됐고 규칙에 맞는지. */
export function isCredentialValid(loginId: string, password: string, passwordConfirm: string) {
  return (
    loginId !== '' &&
    password !== '' &&
    passwordConfirm === password &&
    getLoginIdError(loginId) === null &&
    getPasswordError(password, loginId) === null
  );
}
