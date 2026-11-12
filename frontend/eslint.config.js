// https://docs.expo.dev/guides/using-eslint/
const fs = require('node:fs');
const path = require('node:path');

const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier');

// 기능 폴더 이름. 기능이 늘어도 아래 경계 규칙을 고치지 않도록 폴더에서 읽는다.
const featureNames = fs
  .readdirSync(path.join(__dirname, 'src/features'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

module.exports = defineConfig([
  expoConfig,
  prettierConfig,
  {
    ignores: ['dist/*', '.expo/*', 'android/*', 'ios/*'],
  },
  {
    // 케이스 규칙만 린트로 강제한다. 동사·대상 어휘는 docs/conventions/frontend/function-naming.md를 따른다.
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/naming-convention': [
        'error',
        { selector: 'default', format: ['camelCase'], leadingUnderscore: 'allow' },
        { selector: 'variable', format: ['camelCase', 'PascalCase', 'UPPER_CASE'] },
        { selector: 'function', format: ['camelCase', 'PascalCase'] },
        { selector: 'parameter', format: ['camelCase', 'PascalCase'], leadingUnderscore: 'allow' },
        { selector: 'typeLike', format: ['PascalCase'] },
        { selector: 'enumMember', format: ['PascalCase', 'UPPER_CASE'] },
        { selector: 'import', format: ['camelCase', 'PascalCase'] },
        // API 응답 필드·외부 라이브러리 옵션은 원래 표기를 유지한다.
        { selector: ['objectLiteralProperty', 'typeProperty'], format: null },
      ],
    },
  },
  {
    // 폴더별 README의 의존 규칙을 강제한다(S15P31A303-721).
    // import 경로를 실제 파일로 풀어서 보므로 `@/` 별칭과 상대 경로, `import type`을 모두 잡는다.
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    rules: {
      'import/no-restricted-paths': [
        'error',
        {
          basePath: __dirname,
          zones: [
            {
              target: [
                './src/components',
                './src/hooks',
                './src/utils',
                './src/theme',
                './src/storage',
              ],
              from: './src/features',
              message:
                '공통 폴더(components·hooks·utils·theme·storage)는 features를 import하지 않는다.',
            },
            {
              // 예외는 mock 응답 표 api/mocks/index.ts 한 곳이다(파일 맨 위에서 이 규칙을 끈다).
              // client.ts는 그 파일을 mock 모드 빌드에서만 불러온다(S15P31A303-728).
              target: './src/api',
              from: './src/features',
              message:
                'api는 features를 import하지 않는다. mock 응답 표(api/mocks/index.ts)만 예외다.',
            },
            {
              target: './src/features',
              from: './src/app',
              message: 'features는 app(라우트)을 import하지 않는다.',
            },
            // 같은 기능 안의 screens/와 src/app 라우트가 가져오는 것은 허용한다.
            ...featureNames.map((name) => ({
              target: featureNames
                .filter((other) => other !== name)
                .map((other) => `./src/features/${other}`),
              from: `./src/features/${name}/screens`,
              message:
                '다른 기능의 screens/는 import하지 않는다. 화면 이동은 src/app 라우트로 한다.',
            })),
          ],
        },
      ],
      // 런타임 순환 import를 막는다. `import type`은 런타임에 사라지므로 세지 않는다.
      // 여러 파일을 같이 보는 규칙이라 `expo lint`의 캐시에 옛 결과가 남을 수 있다(`npm run lint -- --no-cache`).
      'import/no-cycle': 'error',
    },
  },
]);
