# src/storage

기기에 값을 저장하는 공통 모듈을 둔다. `deviceStorage.ts`는 앱(SecureStore), `deviceStorage.web.ts`는 웹(localStorage)이다.

- 둘 것: 키를 받아 문자열을 읽고·쓰고·지우는 함수(`getStoredValue`·`setStoredValue`·`deleteStoredValue`). `expo-secure-store`·`window.localStorage`는 이 폴더에서만 부른다.
- 두지 말 것: 키 상수와 값 해석(JSON, `'true'` 등). 값을 쓰는 모듈·훅이 가진다(예: `api/authToken.ts`, `hooks/useInterestRegions.ts`). 훅, `features` import.
- 키는 영문·숫자·`.`·`-`·`_`만 쓴다(SecureStore 제약). 이미 쓰는 키를 바꾸면 저장된 값을 읽지 못한다.
- 실패하면 앱·웹 모두 오류를 던진다. 무시할지는 부르는 쪽이 정한다(예: 웹의 Refresh 토큰은 `api/authToken.ts`에서 무시).
