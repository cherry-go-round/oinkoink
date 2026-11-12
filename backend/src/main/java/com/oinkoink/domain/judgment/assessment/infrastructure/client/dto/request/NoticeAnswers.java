package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request;

import java.util.List;
import java.util.Map;

/**
 * 이 공고에서 답한 공고 전용 칸(-392 D3). 사람 스냅샷({@link Person})과 같은 꼴이고, 엔진이 이 공고를
 * 판정할 때만 사람 스냅샷 위에 덮어 읽는다. 값 타입은 칸 타입 그대로다(불·정수·문자·날짜·목록).
 * 저장 위치는 공고별 응답 행의 {@code answers_json}이다(-309 D2, {@code NoticeAnswerDao}).
 *
 * @param members 자녀·세대원별 답. member_id는 판정 요청의 세대원 id(행 id)다
 */
public record NoticeAnswers(
    Map<String, Object> facts,
    List<String> unknownFields,
    List<String> notApplicableFields,
    List<NoticeMemberAnswers> members) {

    public static NoticeAnswers empty() {
        return new NoticeAnswers(Map.of(), List.of(), List.of(), List.of());
    }

    /**
     * 자녀·세대원 한 사람의 공고 전용 칸.
     */
    public record NoticeMemberAnswers(
        String memberId,
        Map<String, Object> facts,
        List<String> unknownFields,
        List<String> notApplicableFields) {
    }
}
