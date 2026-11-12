package com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response;

import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.detail.application.dto.response.NoticeBasicsResponse;

/**
 * 신청 기록 입력 정보(명세 B9, -241). 07-3 ②의 칸·선택지·추천값과 ③에 쓸 신청 상태 구성이다. 화면 문장은 FE가 만든다.
 *
 * @param notice ②·④에 보여 줄 공고 기본 정보
 * @param statusFlow 신청 상태 구성 STANDARD·STANDARD_NO_DOC_TARGET·HOUSING_SEARCH. 정하지 못하면 null
 * @param tracks 공고 현재 버전의 신청 구분. A1 {@code tracks[]}와 같은 순서·코드. 분석 전이면 빈 목록
 * @param fields 칸 셋의 표시 방식과 추천값
 * @param priorityCategoryOptions 선정순위 선택지. 신청 구분 순서 → 순위 오름차순 → 공고 기재 순서
 */
public record HousingApplicationFormResponse(
    NoticeBasicsResponse notice,
    @Nullable String statusFlow,
    List<Track> tracks,
    Fields fields,
    List<PriorityCategoryOption> priorityCategoryOptions) {

    public record Track(String trackId, String applicantType, String supplyClass) {
    }

    public record Fields(Field applicantType, Field supplyClass, Field priorityCategory) {
    }

    /**
     * @param inputMode 공고 전체에서 선택지가 0~1개면 HIDDEN, 여럿이고 추천이 있으면 PREFILLED, 없으면 SELECT
     * @param suggested 추천값. HIDDEN이거나 추천이 없으면 null
     * @param suggestedBasis 추천 근거. 추천이 없으면 null
     */
    public record Field(InputMode inputMode, @Nullable String suggested, @Nullable SuggestedBasis suggestedBasis) {

        public static Field hidden() {
            return new Field(InputMode.HIDDEN, null, null);
        }
    }

    /**
     * @param optionId B10·B12에 그대로 보내는 값 {@code "{trackId}:{conditionId}"}. FE는 해석하지 않는다
     * @param conditionId 순위를 주는 규칙 id. A3 {@code conditionId}와 같다
     * @param itemCode 대상 항목 코드(예: {@code WELFARE_BASIC}). 같은 순위의 선택지를 FE가 나눠 부를 때 쓴다
     * @param sourceLabel 규칙 원문 표기
     * @param regionLabel 규칙 거주지 조건의 지역 요약(예: 「대전광역시 유성구 거주」). 같은 순위의 원문 표기가 같을 때 FE가 나눠 부른다.
     *     거주지 조건이 없으면 null(-672)
     * @param subjectLabel 규칙 대상 이름을 다듬은 값(예: 「국가유공자 등 또는 그 유족」). 원문 표기가 번호뿐인 공고에서 같은 순위를
     *     나눠 부른다. 없으면 null(-672)
     */
    public record PriorityCategoryOption(
        String optionId,
        String trackId,
        int rank,
        String conditionId,
        String itemCode,
        String sourceLabel,
        @Nullable String regionLabel,
        @Nullable String subjectLabel) {
    }

    public enum InputMode {
        HIDDEN,
        PREFILLED,
        SELECT
    }

    public enum SuggestedBasis {
        MY_TRACK,
        ASSESSMENT
    }
}
