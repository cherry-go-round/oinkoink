package com.oinkoink.domain.judgment.assessment.infrastructure.client;

import java.util.List;
import java.util.Map;
import java.util.Set;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.FactHistoryEntry;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.History;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Member;

/**
 * 판정 요청을 만들 때 쓰는 프로필 값. 신청자 유형(청년·신혼 등)은 받지 않는다(-270 D27).
 * 키는 컬럼 카탈로그 식별자이고, 칸 하나는 facts·unknownFields·notApplicableFields 중 한 곳에만 있다.
 *
 * @param profileVersion 판정에 쓴 프로필 버전(회원 입력 버전)
 * @param facts 답한 사실값. 미입력 칸은 키를 넣지 않는다
 * @param unknownFields 사용자가 "모름"(넘어가기)으로 답한 칸
 * @param notApplicableFields 앞 답 때문에 묻지 않은 칸(해당 없음, -414)
 * @param members 자녀·세대원별 사실값
 * @param history 과거 당첨·계약 이력
 * @param factHistory 값이 바뀐 적 있는 이력 대상 칸의 시점별 값(-578). 없으면 빈 맵
 */
public record ProfileSnapshot(
    int profileVersion,
    Map<String, Object> facts,
    Set<String> unknownFields,
    Set<String> notApplicableFields,
    List<Member> members,
    History history,
    Map<String, List<FactHistoryEntry>> factHistory) {
}
