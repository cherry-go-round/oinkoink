package com.oinkoink.domain.notice.detail.application.dto.response;

import java.time.LocalDate;
import java.time.OffsetDateTime;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse.Receipt;

/**
 * 공고 요약(A14, -299, 명세 A14). 부른 시각({@code asOf}) 기준 공고의 현재 상황(접수 상태·취소·정정)을 현재 공고 버전으로
 * 내린다. 시각과 무관한 기본 정보만 필요하면 {@link NoticeBasicsResponse}를 쓴다. 접수 정보·제목·유형·호수는 A11 목록과 같은 계산이다.
 *
 * @param asOf 접수 상태를 계산한 시각(KST)
 * @param noticeDate 현재 버전의 공고일. 원문에서 못 찾으면 null(수집일로 채우지 않음)
 * @param supplyFrame 공급 틀 COMPLEX·UNIT·SEARCH. 미매핑이면 null
 * @param totalUnits 공급 호수 합. 셀 수 없으면 null
 * @param applyUrl 기관 게시글 주소
 * @param noticeFileId 「공고 원문 보기」로 열 공고문 PDF의 문서 id. 없으면 null(FE는 applyUrl로 연다)
 */
public record NoticeStatusResponse(
    OffsetDateTime asOf,
    String noticeId,
    @Nullable LocalDate noticeDate,
    String title,
    String agency,
    @Nullable String displayType,
    @Nullable String supplyTypeName,
    @Nullable String supplyFrame,
    @Nullable Long totalUnits,
    Receipt receipt,
    boolean canceled,
    boolean corrected,
    boolean bookmarked,
    String applyUrl,
    @Nullable String noticeFileId) {
}
