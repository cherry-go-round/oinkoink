<div align="center">

# S15P31A303

**SSAFY 15기 자율 프로젝트 · A303**

</div>

<br>

## 👥 팀 구성

<div align="center">

| 파트 | 이름 |
| :---: | :---: |
| 🎨 **Frontend** | 김예원 · 조은진 |
| ⚙️ **Backend** | 이가은 · 임지영 · 홍석호 |
| 🤖 **AI** | 심재현 |

</div>

<br>

## 📁 프로젝트 구조

```
S15P31A303
├── frontend/      # 프론트엔드
├── backend/       # 백엔드
├── ai/            # AI
├── infra/         # 인프라·배포
├── docs/
│   └── conventions/
│       ├── git-convention.md   # Git 컨벤션
│       └── mr-template.md      # MR 템플릿
└── .gitlab/
    └── merge_request_templates/
        └── Default.md          # MR 생성 시 자동 적용 템플릿
```

<br>

## 🤝 협업 규칙

> 자세한 내용은 [Git 컨벤션](docs/conventions/git-convention.md) 문서를 참고하세요.

### 🌿 브랜치 전략

```
master   ←── develop (시연·배포 시)
              ↑
develop  ←── feat/ · fix/ · refactor/ · docs/ · chore/ · ci/
```

| 브랜치 | 분기 → 머지 |
| --- | --- |
| `feat/` `fix/` `refactor/` `docs/` `chore/` `ci/` | `develop` → `develop` |
| `hotfix/` *(가급적 사용 X)* | `master` → `master` + `develop` |
| `develop` | 시연·배포 때 → `master` |

- 이름 규칙: `feat/KEY-23-oauth-login` (영문 소문자 + 하이픈)
- `master`, `develop`에는 **직접 push 금지**

### ✍️ 커밋 메시지

```
feat: [KEY-23] OAuth 로그인 구현
```

| type | 용도 |
| --- | --- |
| `feat` | 새 기능 |
| `fix` | 버그 수정 |
| `refactor` | 리팩터링 |
| `docs` | 문서 |
| `test` | 테스트 |
| `chore` | 설정·빌드 등 기타 |
| `ci` | CI 설정 |

- 한 커밋 = 한 목적. `수정`, `WIP` 같은 메시지 금지
- `.env`, 비밀값, 빌드 산출물 커밋 금지

### 🔄 작업 흐름

1. Jira 티켓 → `진행 중`
2. `develop` 최신화 후 브랜치 생성
   ```bash
   git switch develop && git pull && git switch -c feat/KEY-23-oauth-login
   ```
3. 커밋 & push (작업 중이면 `Draft:` MR)
4. MR 직전 최신 `develop` 반영 + 로컬 검사 1회
   ```bash
   git fetch origin && git rebase origin/develop && git push --force-with-lease
   ```
5. MR 제목 `[KEY-23] OAuth 로그인 구현`, [템플릿](docs/conventions/mr-template.md) 채우기
6. CI 통과 → 머지 (**Merge commit**, Squash 체크 해제)
7. 머지 확인 후 Jira 티켓 → `완료`

### ✅ 머지 규칙

| 대상 | 조건 |
| --- | --- |
| → `develop` | CI 통과 + 최신 `develop` 반영 → **셀프 머지** |
| → `master` | 위 조건 + 인프라 담당 승인 (부재 시 파트장) |

- **리뷰는 비차단**: 파트장을 리뷰어로 지정만 하고 CI 통과 시 바로 머지. 문제는 코멘트나 후속 티켓으로
- **예외**: DB(스키마·마이그레이션), 공용 코드, CI 설정 변경은 담당자 승인 후 머지
- 충돌은 **나중에 머지하는 사람**이 해결

<br>

## 📚 문서

| 문서 | 설명 |
| --- | --- |
| [Git 컨벤션](docs/conventions/git-convention.md) | 브랜치·커밋·작업 흐름·머지 규칙 |
| [MR 템플릿](docs/conventions/mr-template.md) | MR 본문 템플릿 |
