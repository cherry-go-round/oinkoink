<div align="center">

# S15P31A303

**SSAFY 15기 자율 프로젝트 · A303**

</div>

## 👥 팀 구성

| 파트 | 이름 |
| :---: | :---: |
| 🎨 **Frontend** | 김예원 · 조은진 |
| ⚙️ **Backend** | 이가은 · 임지영 · 홍석호 |
| 🤖 **AI** | 심재현 |

## 📁 프로젝트 구조

```text
S15P31A303
├── AGENTS.md               # 저장소 공통 AI 작업 지침
├── CLAUDE.md               # @AGENTS.md 가져오기
├── frontend/               # 프런트엔드 · 파트별 AGENTS.md/CLAUDE.md
├── backend/                # 백엔드 · 파트별 AGENTS.md/CLAUDE.md
├── ai/                     # AI · 파트별 AGENTS.md/CLAUDE.md
├── infra/                  # 인프라·배포
├── docs/
│   ├── README.md           # 문서 색인
│   ├── agents-guide.md     # 지침 구성·도구별 로딩·출처
│   ├── conventions/        # Git·Jira·파트별 함수 네이밍
│   ├── workflows/          # 티켓 작업 절차
│   ├── templates/          # 계획서·결과 문서 골격
│   ├── plan/               # 티켓별 계획
│   └── result/             # 티켓별 결과
└── .gitlab/merge_request_templates/Default.md
```

## 🤝 협업과 AI 작업

협업 규칙의 원본은 [Git 컨벤션](docs/conventions/git-convention.md)과 [Jira 컨벤션](docs/conventions/jira-convention.md)이다. 브랜치·커밋·MR 형식이나 상태 규칙을 이 README에 중복해서 관리하지 않는다.

AI 작업은 [공통 AGENTS.md](AGENTS.md)에서 시작한다. 백엔드·프런트엔드·AI 변경 시 해당 폴더의 지침도 함께 적용하며, 계획서·커밋·push/MR의 사용자 확인 지점은 [티켓 작업 절차](docs/workflows/ticket-workflow.md)를 따른다.

## 📚 문서

컨벤션·파트별 지침·템플릿의 전체 목록은 [문서 색인](docs/README.md)을 참고한다.
