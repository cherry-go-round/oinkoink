package com.oinkoink.domain.judgment.infrastructure.client;

import java.util.List;
import java.util.Map;
import java.util.Set;

import com.oinkoink.domain.judgment.infrastructure.client.dto.History;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Member;

/**
 * 판정 요청을 만들 때 쓰는 프로필 값. 신청자 유형(청년·신혼 등)은 받지 않는다(-270 D27).
 *
 * @param profileVersion 판정에 쓴 프로필 버전
 * @param facts 값이 있는 사실값. 미입력 칸은 키를 넣지 않는다
 * @param unknownFields 사용자가 "모름"으로 답한 칸
 * @param members 세대원별 사실값
 * @param history 과거 당첨·계약 이력
 */
public record ProfileSnapshot(
    int profileVersion,
    Map<String, Object> facts,
    Set<String> unknownFields,
    List<Member> members,
    History history) {
}
