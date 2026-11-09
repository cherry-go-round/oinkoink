package com.oinkoink.domain.member.application;

import java.time.LocalDate;
import java.util.Map;

import org.springframework.stereotype.Service;

import com.oinkoink.domain.member.domain.profile.FactHistory;
import com.oinkoink.domain.member.domain.profile.FactRecord;
import com.oinkoink.domain.member.domain.profile.ProfileAnswer;
import com.oinkoink.domain.member.infrastructure.persistence.MemberFactHistoryRepository;

/**
 * 본인 프로필 칸을 저장할 때 이력 대상 칸의 시점별 값을 남긴다(-578, ADR 0020). 본인 표에 쓰는 곳(온보딩·내 정보 단계 저장,
 * 추가 질문 답)이 같은 트랜잭션에서 부른다. 규칙은 {@link FactHistory}다.
 */
@Service
public class ProfileFactHistoryWriter {

    private final MemberFactHistoryRepository factHistoryRepository;

    public ProfileFactHistoryWriter(MemberFactHistoryRepository factHistoryRepository) {
        this.factHistoryRepository = factHistoryRepository;
    }

    /**
     * @param before 저장 전 답. 없는 칸은 미입력으로 본다
     * @param after 저장할 답. 대상이 아닌 칸·안 바뀐 칸은 건너뛴다
     */
    public void record(long memberId, Map<String, ProfileAnswer> before, Map<String, ProfileAnswer> after,
        LocalDate today) {
        Map<String, ProfileAnswer> changes = FactHistory.findChanges(before, after);
        if (changes.isEmpty()) {
            return;
        }
        Map<String, FactRecord> writes = FactHistory.decide(changes, factHistoryRepository.findLatest(memberId), today);
        factHistoryRepository.saveAll(memberId, writes);
    }
}
