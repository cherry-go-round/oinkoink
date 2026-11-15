package com.oinkoink.domain.notice.document.application;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.jspecify.annotations.Nullable;

/**
 * 공고 문서·근거 조항 읽기 계약(A7~A10, -301). 읽기만 한다. id 칸은 모두 추출 계약의 문자열 id다.
 */
public interface NoticeEvidenceQueryRepository {

    /**
     * 공고 버전의 문서. 적재 순서(기관 첨부 순서)대로. 평면도 이미지(-623, {@code source_category_label} 「평면도」)는
     * 첨부가 아니라 뺀다(-628). 평면도 한 장은 {@link #findFile(String)}로 연다.
     */
    List<NoticeFile> findFiles(long noticeVersionId);

    /**
     * 공고 버전의 평면도 이미지(-623, A30). 단지 이름 → 주택형 → 문서 id 순서.
     */
    List<NoticeFloorPlan> findFloorPlans(long noticeVersionId);

    /**
     * 문서 id({@code DOC-…})의 문서. 같은 id는 같은 파일(내용 해시)이라 여러 버전에 있으면 가장 최근 행을 쓴다.
     */
    Optional<NoticeFile> findFile(String fileId);

    /**
     * 공고 버전의 조항. 받은 id 순서대로, 없는 id는 뺀다.
     */
    List<EvidenceClause> findClauses(long noticeVersionId, List<String> clauseIds);

    /**
     * 추출 객체에 연결된 근거 조항 id({@code evidence_link}). 연결한 순서대로.
     *
     * @param ownerKind 추출 계약 객체 이름(예: {@code apply_track}, {@code rent_condition})
     * @param ownerId 그 객체의 추출 id
     */
    List<String> findOwnerClauseIds(long noticeVersionId, int ruleRevision, String ownerKind, String ownerId);

    /**
     * 표 조항마다 그 공고 버전의 행 조항({@code 표 id-r번호}) 수(-694). 행이 없는 표는 넣지 않는다.
     */
    Map<String, Integer> countTableRows(long noticeVersionId, Collection<String> tableClauseIds);

    /**
     * @param fileId 추출 계약 문서 id
     * @param kind 문서 종류 NOTICE·APPENDIX·QNA·CHANGE_NOTE·HOUSE_LIST·FORM·OTHER
     * @param format 파일 형식 PDF·HWP·HWPX·XLS·XLSX·ZIP·OTHER
     * @param categoryLabel 기관이 첨부에 붙인 분류 라벨 원문. 없으면 null
     * @param fileName 원문 파일명
     * @param objectKey 원본 파일 저장소 키. 파일을 받지 않았으면 null
     * @param convertedKey HWP·HWPX를 바꾼 보기용 PDF 키({@code payload_json.converted_s3_key}, -523). 없으면 null
     * @param sourceUrl 기관 원문 주소
     */
    record NoticeFile(
        String fileId,
        String kind,
        String format,
        @Nullable String categoryLabel,
        String fileName,
        @Nullable String objectKey,
        @Nullable String convertedKey,
        String sourceUrl) {

        /**
         * 앱에서 여는 파일의 형식. 보기용 PDF가 있으면 PDF다.
         */
        public String viewerFormat() {
            return convertedKey == null ? format : "PDF";
        }

        /**
         * 앱에서 여는 파일의 저장소 키. 보기용 PDF가 있으면 그 키, 없으면 원본 키다.
         */
        public @Nullable String viewerKey() {
            return convertedKey == null ? objectKey : convertedKey;
        }
    }

    /**
     * 평면도 이미지 한 장(-623 {@code notice_document}, {@code source_category_label} 「평면도」).
     *
     * @param fileName 원문 파일명이나 탭 이름
     * @param objectKey 받은 이미지의 저장소 키. 받지 못했으면 null
     * @param sourceUrl 기관 원문 이미지 주소
     * @param houseType 주택형 기관 원값(예: 31A(청년)·49A·36L·29S). 한 장에 모든 형이 있으면 null
     * @param complexName 평면도가 속한 단지 이름 원값(-628). 모르면 null
     * @param complexIndex {@code complexName}과 글자까지 같은 기관 단지(A28)의 순번(-785). 같은 이름 단지가 없거나 둘 이상이면 null
     * @param houseTypeKey AI가 저장한 주택형 키({@code payload_json.house_type_key}, -799). 없으면 null
     */
    record NoticeFloorPlan(
        String fileId,
        String fileName,
        @Nullable String objectKey,
        String sourceUrl,
        @Nullable String houseType,
        @Nullable String complexName,
        @Nullable Integer complexIndex,
        @Nullable String houseTypeKey) {
    }

    /**
     * @param sectionPath 원문 섹션 경로(위에서 아래로)
     * @param quote 원문 그대로
     */
    record EvidenceClause(
        String clauseId,
        NoticeFile document,
        Locator locator,
        List<String> sectionPath,
        String quote) {
    }

    /**
     * 조항 위치(추출 {@code locator_json}). {@code page_index}·{@code bbox}는 0부터·0~1 비율, 표·시트 행은 1부터다.
     *
     * @param kind PDF_BLOCK·PDF_TABLE_ROW·SHEET_ROW
     * @param printedPage 인쇄 쪽 번호. 2-up PDF는 「22-23」처럼 문자열일 수 있다
     * @param bbox 쪽 왼쪽 위 기준 비율 상자 {@code [x0, y0, x1, y1]}. 없으면 null
     * @param rowCoordSource 표 행 상자의 출처 WORDS·TABLE
     */
    record Locator(
        String kind,
        @Nullable Integer pageIndex,
        @Nullable String printedPage,
        @Nullable List<Double> bbox,
        @Nullable Integer tableIndex,
        @Nullable Integer rowIndex,
        @Nullable String rowCoordSource,
        @Nullable String sheetName) {
    }
}
