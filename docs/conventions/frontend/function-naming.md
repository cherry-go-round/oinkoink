# 함수 네이밍 컨벤션 — TypeScript + React

## 1. 기본 형태

- 일반 함수·메서드는 `camelCase`로 작성하고, 기본적으로 **동사 + 대상**을 사용한다: `getProject`, `updateProject`.
- 단건 대상은 단수, 목록·여러 대상은 복수로 표현한다: `getProject` / `listProjects`.
- 같은 개념에는 같은 용어를 사용한다. 서로 다른 개념을 같은 이름으로 표현하지 않는다.
- 구체적인 이름을 사용한다. `getData`, `processInfo`처럼 대상·동작이 불분명한 이름을 피한다.
- 외부 라이브러리·자동 생성 코드·브라우저 API의 이름과 계약은 유지한다.

## 2. 작업별 동사

아래는 API 작업과 일반 함수에 사용할 어휘다. React 컴포넌트·Hook·이벤트 콜백은 5번의 형태를 우선한다. React 자체가 CRUD 동사나 조회 반환 계약을 정하는 것은 아니다.

| 동사 | 의미 | 예시 |
| --- | --- | --- |
| `create` | 새 대상 생성 | `createProject`, `createProjectDraft` |
| `update` | 기존 대상의 일부 변경 | `updateProject` |
| `replace` | 대상 값의 전체 교체 | `replaceProjectSettings` |
| `set` | 상태·설정의 값 지정 | `setSelectedProjectId` |
| `get` | 대상·값 조회 | `getProject`, `getProjectLabel` |
| `list` | 목록 조회 | `listProjects` |
| `find` | 조건에 맞는 항목 검색 | `findProjectById` |
| `filter` | 조건에 맞는 항목들 선택 | `filterVisibleProjects` |
| `add` | 컬렉션에 요소 추가 | `addProject`, `addMemberToProject` |
| `append` | 순서가 있는 컬렉션의 끝에 추가 | `appendLogEntry` |
| `remove` | 컬렉션의 요소·참조 제거 | `removeProjectFromSelection` |
| `delete` | 대상 자체 삭제 | `deleteProject` |

- `create`와 `add`는 새 대상 생성과 컬렉션 추가를 구분한다. 영속화 여부로 구분하지 않는다. React의 `createContext`, `createRoot`도 DB 저장과 무관하다.
- `set`은 React setter에 사용한다. 기능별 액션은 `addProject`, `removeProjectFromSelection`처럼 수행하는 동작을 표현할 수 있다.
- `remove`는 컬렉션·관계에서 제외하는 동작, `delete`는 대상 자체의 삭제를 표현한다. 화면에 보이는 목록에서 제외할 뿐이면 그 대상을 이름에 명시한다.
- API 함수의 생성·중복·삭제 계약은 서버의 실제 동작을 따른다. SDK 지침의 실패 처리를 일반 유틸리티나 React 상태 액션에 일괄 적용하지 않는다.
- 외부 데이터를 가져오는 함수에 `fetchProject` 같은 이름도 허용한다. 같은 역할에 `get`·`fetch`·`load`를 별다른 구분 없이 번갈아 쓰지 않는다.

## 3. 조회와 반환 계약

조회 함수의 반환 타입은 실제 계약으로 정한다. 모든 `get`에 `null` 반환이나 부재 예외를 강제하지 않는다.

```ts
// API: 서버·클라이언트의 계약에 맞게 부재·실패 처리를 명시한다.
declare function getProject(id: string): Promise<Project>;
declare function listProjects(options?: ListProjectsOptions): Promise<Project[]>;

// 로컬 검색: Array.find의 부재 계약을 유지한다.
function findProjectById(
  projects: readonly Project[],
  id: string,
): Project | undefined {
  return projects.find(project => project.id === id);
}
```

예시의 API 단건 조회는 부재 시 reject하는 계약이다. 정상 부재를 허용하는 API라면 `Promise<Project | null>` 등 실제 타입을 명시한다. 도메인 타입은 예시에서 생략했다.

- 로컬 `find`는 항목이 없으면 `undefined`, `filter`는 결과가 없으면 빈 배열이다.
- API의 목록·페이지 반환 형태와 부재 표현은 해당 API 계약을 따른다.
- 네트워크·권한 오류를 부재나 빈 결과로 바꾸지 않는다.
- 조회 Hook의 초기 데이터 값만으로 대상 부재를 판단하지 않는다. 해당 Hook의 로딩·오류·조회 완료 계약을 확인한다.
- `get`이라는 이름만으로 순수 계산인지 네트워크 조회인지 판단하지 않는다. 타입·모듈 문맥·필요한 주석으로 구분한다.

## 4. 도메인 동작과 유틸리티

일반 변경이면 `updateProject`, 별도 업무 의미가 있으면 `archiveProject`, `publishArticle`, `cancelOrder`처럼 구체적인 동사를 사용한다.

```ts
listProjects({ ownerId, status: "active" });
addMemberToProject(projectId, memberId);
formatPrice(amount);
parseDateInput(input);
calculateOrderTotal(items);
```

- 조건만 다른 동일 작업은 인자·옵션으로 표현한다. 조건별 함수 이름을 불필요하게 늘리지 않는다.
- 의미를 명확히 하는 `By`, `To`, `From` 등을 허용한다: `findProjectById`, `addMemberToProject`.
- boolean 판별은 자연스럽게 읽히는 이름을 사용한다: `isArchived`, `hasPermission`, `canEditProject`. 이름과 boolean 또는 `Promise<boolean>` 계약이 일치해야 한다.
- 일반 계산·포맷·검색 함수에 재사용된다는 이유만으로 `use`를 붙이지 않는다.

## 5. React 함수와 콜백

| 역할 | 이름 형태 | 예시 |
| --- | --- | --- |
| React 컴포넌트 | 대문자로 시작하는 `PascalCase` | `ProjectCard` |
| 커스텀 Hook | `use` 다음에 대문자로 시작하는 이름 | `useProject`, `useProjectForm` |
| 내부 이벤트 핸들러 | `handle + 이벤트/의도` | `handleSubmit`, `handleDeleteClick` |
| 이벤트 콜백 prop | `on + 이벤트/의도` | `onSubmit`, `onProjectDelete` |
| 상태 setter | `set + 상태 이름` | `setProjects`, `setIsOpen` |

컴포넌트·Hook 형태는 React 규칙이다. `handle`·`on`은 React 공식 문서에서 소개하는 관례를 채택한다.

### Hook

- Hook은 사용하는 상태·기능·대상을 드러낸다: `useProject`, `useProjectForm`, `useOnlineStatus`.
- `useCreateProject`는 생성 액션·상태를 제공하는 Hook으로 사용할 수 있다. 렌더 중 생성 요청을 실행하는 함수라는 뜻으로 사용하지 않는다.
- Hook이 반환하는 액션은 `createProject`, `resetForm`처럼 실제 작업을 표현한다. Hook 자체와 실행할 액션의 이름을 구분한다.
- 일반 API 함수나 순수 유틸리티는 보통의 함수로 두고, Hook을 사용하는 함수는 Hook 형태와 호출 규칙을 따른다.

### 이벤트와 콜백

- `handleDeleteClick`은 화면 이벤트 처리, `deleteProject`는 실제 작업을 표현한다.
- 이벤트 콜백 prop의 `on` 규칙을 모든 함수 prop에 강제하지 않는다. 렌더링 함수·변환 함수·판별 함수는 `renderItem`, `getItemLabel`, `isItemDisabled`처럼 역할을 표현할 수 있다.
- 작은 컴포넌트의 단일 핸들러는 `handleClick`도 충분하다. 여러 동작이 있으면 `handleDeleteClick`, `handleTitleChange`로 구분한다.
- 짧은 이벤트 처리는 인라인 콜백을 허용한다. JSX에는 처리할 함수를 전달한다.

```tsx
<button onClick={handleDeleteClick}>삭제</button>
<button onClick={() => setIsOpen(true)}>열기</button>
```

사용자 클릭으로 수행하는 저장·삭제는 해당 이벤트나 연결된 액션에서 처리한다. 이벤트 핸들러라는 이름을 붙인 작업을 단순히 상태 변화에 반응하는 Effect로 실행하지 않는다.

### 상태 액션

```tsx
// 컴포넌트 내부 예시. Project 타입과 useState import는 생략했다.
const [selectedProjects, setSelectedProjects] = useState<Project[]>([]);

function addProjectToSelection(project: Project): void {
  setSelectedProjects(previous => [...previous, project]);
}

function removeProjectFromSelection(projectId: string): void {
  setSelectedProjects(previous => previous.filter(project => project.id !== projectId));
}
```

위 예시는 선택된 프로젝트 목록을 state로 관리하는 경우다. `add`·`remove`라는 이름이 배열 직접 변경을 뜻하지는 않는다. React state의 배열·객체는 새 값을 만들어 setter로 반영한다. setter는 완료를 기다릴 수 있는 Promise를 반환하지 않는다.

## 6. 비동기 함수

비동기 I/O 함수는 `Promise<T>`로 표현하고, 일반 함수 이름에 `Async`를 기본으로 붙이지 않는다. 이는 팀의 적용 규칙이며 React의 강제 규칙은 아니다.

```ts
declare function createProject(input: CreateProjectInput): Promise<Project>;
```

비동기 여부를 이름으로 구분하는 외부 API는 원래 이름을 유지한다. Hook의 반환 객체, React setter, 이벤트 콜백의 반환 계약까지 모두 Promise로 통일하지 않는다. 작업 접수와 실제 완료가 다르면 타입과 주석에 완료 시점을 명시한다.

## 참고 및 적용 기준

**우선순위:** 컴포넌트·Hook·이벤트·state 관련 규칙은 React 공식 문서를 우선한다. 일반 JavaScript 함수의 계약과 사용하는 라이브러리·서버 API의 계약을 유지한다. Google·Azure 지침은 충돌하지 않는 어휘·작업 의미에 사용한다.

- [React 커스텀 Hook](https://react.dev/learn/reusing-logic-with-custom-hooks): 컴포넌트·Hook 형태, 일반 함수와 Hook 구분.
- [React 이벤트 처리](https://react.dev/learn/responding-to-events): `handle`·`on` 관례, 이벤트 콜백 prop과 함수 전달.
- [React useState](https://react.dev/reference/react/useState), [배열 state 갱신](https://react.dev/learn/updating-arrays-in-state): setter 이름·반환 계약과 불변 갱신.
- [React 이벤트와 Effect 구분](https://react.dev/learn/you-might-not-need-an-effect): 사용자 동작은 해당 이벤트에서 처리한다.
- [React createContext](https://react.dev/reference/react/createContext), [createRoot](https://react.dev/reference/react-dom/client/createRoot): 생성 동사를 영속화에 한정하지 않는다.
- [JavaScript Array.find](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/find): 로컬 검색의 `undefined` 부재 계약.
- [Google AIP-190](https://google.aip.dev/190): 명확한 이름, 일관된 용어, 동사 + 대상. API 정의의 `UpperCamelCase`는 일반 TS 함수에 적용하지 않는다.
- [Google AIP-136](https://google.aip.dev/136): 표준 작업 우선, 구체적인 도메인 동작. RPC의 전치사·비동기 이름 제한을 일반 React 함수의 의무로 적용하지 않는다.
- [Azure TypeScript API Design](https://azure.github.io/azure-sdk/typescript_design.html), [General API Design](https://azure.github.io/azure-sdk/general_design.html): 생성·변경·컬렉션 작업의 어휘를 참고한다. SDK의 단건 부재 표현·동사 목록을 React 전체에 일괄 적용하지 않는다.
