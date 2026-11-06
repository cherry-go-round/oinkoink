# S15P31A303-483 — 원문 뷰어 근거 시트에서 이전 근거로 돌아가기

## 티켓·완료 기준

- 티켓: [S15P31A303-483](https://ssafy.atlassian.net/browse/S15P31A303-483)
- 브랜치: `fix/S15P31A303-483-evidence-prev-navigation`
- 완료 기준:
  - [ ] 두 번째 근거부터 「‹ 이전 근거」가 보이고, 누르면 앞 근거의 쪽과 형광펜으로 이동한다
  - [ ] 첫 근거에서는 이전 버튼이 없다
  - [ ] 마지막 근거에서는 이전 근거와 닫기를 모두 쓸 수 있다
  - [ ] 근거가 하나면 지금처럼 닫기만 보인다
  - [ ] 근거가 다른 파일에 있어도 이전 이동이 동작한다
  - [ ] 빌드·테스트, 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

- 근거 시트 아래 링크가 「다음 근거 ›」 하나뿐이라 지나간 근거로 돌아갈 수 없다. 마지막 근거에서는 「닫기」로 바뀌어 처음부터 다시 열어야 한다.
- `EvidencePanel`에 `onNextPress`만 있고, `DocumentViewerScreen`도 `itemIndex + 1`로만 옮긴다.

## 할 일 — 파일 단위

- `frontend/src/features/evidence/components/EvidencePanel.tsx`
  - `onPreviousPress` prop을 더하고 `hasPrevious = itemIndex > 0`을 계산한다.
  - 링크 줄 왼쪽에 「‹ 이전 근거」를 둔다(`hasPrevious`일 때만). 오른쪽 「다음 근거 ›」/「닫기」는 지금 그대로다.
  - 이전 링크에 `marginRight: 'auto'`를 줘 왼쪽 끝으로 민다. 이전 링크가 없을 때는 지금처럼 오른쪽 하나만 남는다. 글자 모양은 기존 `link` 스타일(caption12Bold·textAccent)을 같이 쓴다.
- `frontend/src/features/evidence/screens/DocumentViewerScreen.tsx`
  - `onPreviousPress={() => setSelectedEvidenceId(viewableItems[itemIndex - 1]?.evidenceId)}`를 넘긴다.
  - 쪽·형광펜·파일 전환은 다음 이동과 같은 경로(`item` → `getViewerTarget`, `fileId` → `PdfViewer key`)를 타므로 따로 바꾸지 않는다.
- `docs/result/frontend/S15P31A303-483-evidence-prev-navigation.md` — 결과

근거 카드 머리(`A · 3쪽`), 절 묶음, 처음 3개와 더 보기, 글자 번호 A~Z(S15P31A303-464)는 `EvidenceQuoteCard` 쪽이라 건드리지 않는다.

## 검증 — 단계 → 확인 방법

- 로컬 검사 → `frontend/`에서 `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`
- 웹 미리보기(mock, `expo start` 웹)로 공고 상세 → 「공고문에서 보기」 → 원문 뷰어
  - 근거 여러 개(`CONDITION:R-rank1-residence`, 3쪽·4쪽): 1번째에 이전 없음, 2번째에서 「‹ 이전 근거」와 「닫기」가 함께 보이고, 이전을 누르면 3쪽 형광펜으로 돌아가는지
  - 같은 쪽 근거 여러 개(`CONDITION:R-homeless`): 이전으로 형광펜 위치만 바뀌는지
  - 근거 하나(기본 근거): 「닫기」만 보이는지
  - 다른 파일: mock에 서로 다른 파일의 근거가 함께 있는 대상이 없다. 검증할 때만 `R-rank1-residence` 뒤에 `UNCOLLECTED_DOCUMENT` 근거를 하나 덧붙여 다음(파일 접근 오류 화면) → 이전(공고문 PDF 4쪽 형광펜)으로 돌아오는지 보고, 덧붙인 것은 되돌려 커밋하지 않는다
- 접힌 시트에서는 지금처럼 링크 줄이 없는지 → 미리보기에서 확인

## 하지 않을 것

- 좌우 밀기(스와이프)로 근거 넘기기, 근거 번호 직접 고르기
- 근거 카드(`EvidenceQuoteCard`)·근거 시트(`EvidenceSheet`) 모양 변경
- mock 데이터 영구 변경, 새 컴포넌트 렌더 테스트 도입(저장소에 컴포넌트 렌더 테스트가 없고, 바뀌는 로직은 `itemIndex > 0` 비교 하나다)

## 열린 질문

- Figma 파일 접근 권한이 없어 이전 버튼 디자인을 확인하지 못했다. 추천안: 기존 「다음 근거 ›」와 같은 글자 링크로 왼쪽 끝에 「‹ 이전 근거」를 둔다. 디자인이 따로 있으면 알려 주면 맞춘다.
