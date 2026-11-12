package com.oinkoink.domain.notice.document.application.dto.response;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 근거 목록(A7 내 판정 근거·A8 공고 근거 공통, -301, 명세 A7 / A8 공통 Response).
 *
 * @param noticeDate 근거가 속한 공고 버전의 공고일. 모르면 null
 * @param isPreviousNotice 근거가 현재가 아닌(정정 전) 공고 버전의 것이면 true. A8은 늘 false
 * @param items 근거 조항. 판정·추출이 준 순서대로, 같은 조항은 한 번
 */
public record EvidencesResponse(@Nullable LocalDate noticeDate, boolean isPreviousNotice, List<Item> items) {

    /**
     * @param evidenceId 조항 id
     * @param role 조항이 있는 곳 BODY(본문)·ANNEX(별표). FOOTNOTE는 구별할 데이터가 없어 쓰지 않는다
     * @param pageLabel 인쇄 쪽 번호, 없으면 쪽 순번(pageIndex + 1). 쪽이 없는 근거(엑셀 행 등)는 null
     * @param sectionLabel 원문 섹션(가장 안쪽). 없으면 null
     * @param quote 원문 그대로
     * @param openAction 그 문서를 여는 방식(A10과 같은 규칙)
     */
    public record Item(
        String evidenceId,
        String role,
        Document document,
        @Nullable String pageLabel,
        @Nullable String sectionLabel,
        String quote,
        Location location,
        String openAction) {
    }

    /**
     * @param categoryLabel 기관 분류 라벨 원문. 없으면 null
     */
    public record Document(
        String fileId,
        @Nullable String categoryLabel,
        String fileName,
        String kind,
        String format) {
    }

    /**
     * 뷰어 위치. {@code precision}에 따라 채우는 칸이 다르고 나머지는 null이다.
     *
     * @param precision COORDS(좌표)·TABLE_ROW(표 행)·PAGE(쪽만)·SHEET_ROW(엑셀 행)
     * @param pageIndex 0부터. SHEET_ROW는 null
     * @param highlights COORDS만. 쪽 왼쪽 위 기준 비율 상자 목록(지금은 조항당 하나)
     * @param table TABLE_ROW만
     * @param sheet SHEET_ROW만
     */
    public record Location(
        String precision,
        @Nullable Integer pageIndex,
        @Nullable List<List<Double>> highlights,
        @Nullable Table table,
        @Nullable Sheet sheet) {
    }

    /**
     * @param tableIndex 1부터
     * @param rowIndex 1부터
     * @param box 행 상자. 행 좌표를 못 맞췄으면 표 상자. 없으면 null
     * @param boxSource WORDS(행 상자)·TABLE(표 상자)
     */
    public record Table(
        @Nullable Integer tableIndex,
        @Nullable Integer rowIndex,
        @Nullable List<Double> box,
        @Nullable String boxSource) {
    }

    /**
     * @param rowIndex 1부터
     * @param rowText 「머리글: 값」을 이은 한 줄(조항 원문)
     */
    public record Sheet(@Nullable String sheetName, @Nullable Integer rowIndex, String rowText) {
    }
}
