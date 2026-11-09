package com.oinkoink.domain.member.application;

import java.time.OffsetDateTime;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.domain.profile.FactRecord;
import com.oinkoink.domain.member.domain.profile.HouseholdPerson;
import com.oinkoink.domain.member.domain.profile.ProfileAnswer;
import com.oinkoink.domain.member.domain.profile.ProfileSection;
import com.oinkoink.domain.member.infrastructure.persistence.MemberFactHistoryRepository;
import com.oinkoink.domain.member.infrastructure.persistence.MemberProfileRepository;
import com.oinkoink.domain.member.infrastructure.persistence.MemberProfileRepository.ProfileHeader;
import com.oinkoink.domain.member.infrastructure.persistence.MemberProfileRepository.ProfileStatus;
import com.oinkoink.domain.member.infrastructure.persistence.MemberProfileRepository.StoredSection;

/**
 * 다른 모듈이 회원의 저장 프로필을 읽는 공개 조회(-402). 판정 요청 모양으로 바꾸는 일은 부르는 쪽(judgment)이 한다.
 *
 * <p>프로필 표 3개(ADR 0009)의 칸과 자녀·세대원 행을 저장한 그대로(값·응답 상태) 돌려준다. 계산 항목은 저장하지 않아 없다.
 * 값이 바뀐 적 있는 이력 대상 칸은 시점별 값(ADR 0020)도 돌려준다.
 */
@Service
public class MemberProfileQueryService {

    private final MemberProfileRepository profileRepository;

    private final MemberFactHistoryRepository factHistoryRepository;

    public MemberProfileQueryService(MemberProfileRepository profileRepository,
        MemberFactHistoryRepository factHistoryRepository) {
        this.profileRepository = profileRepository;
        this.factHistoryRepository = factHistoryRepository;
    }

    /**
     * 온보딩을 마친 회원의 저장 프로필. 회원이 없거나 온보딩을 마치지 않았으면 빈 결과다.
     */
    @Transactional(readOnly = true)
    public Optional<CompletedProfile> findCompletedProfile(long memberId) {
        Optional<ProfileHeader> header = profileRepository.findProfileHeader(memberId)
            .filter(found -> found.completedAt() != null);
        if (header.isEmpty()) {
            return Optional.empty();
        }
        Map<String, ProfileAnswer> answers = new LinkedHashMap<>();
        for (ProfileSection section : ProfileSection.values()) {
            profileRepository.findSection(memberId, section)
                .map(StoredSection::answers)
                .ifPresent(answers::putAll);
        }
        return Optional.of(new CompletedProfile(
            header.get().inputVersion(),
            header.get().historyAwareness(),
            Collections.unmodifiableMap(answers),
            profileRepository.findHouseholdPersons(memberId),
            factHistoryRepository.findChangedHistory(memberId)));
    }

    /**
     * 회원 입력 버전. 판정 기록 재사용 키에 들어간다. 회원이 없으면 빈 결과다.
     */
    @Transactional(readOnly = true)
    public Optional<Long> findInputVersion(long memberId) {
        return profileRepository.findProfileHeader(memberId).map(ProfileHeader::inputVersion);
    }

    /**
     * 회원 프로필을 마지막으로 고친 시각(-251 A3 {@code basis.profileUpdatedAt}). 회원이 없으면 빈 결과다.
     */
    @Transactional(readOnly = true)
    public Optional<OffsetDateTime> findProfileUpdatedAt(long memberId) {
        return profileRepository.findStatus(memberId).map(ProfileStatus::updatedAt);
    }

    /**
     * 온보딩을 마친 회원의 저장 프로필.
     *
     * @param inputVersion 회원 입력 버전. 프로필·추가 질문 답·신청 기록이 바뀔 때마다 오른다
     * @param historyAwareness 과거 당첨·계약 이력 인지(NOT_SET·NONE·UNKNOWN·HAS_HISTORY)
     * @param answers 본인 항목의 카탈로그 키 → 값·상태. 행이 없는 표(아직 묻지 않음)의 항목은 키가 없고, NOT_ANSWERED로 본다
     * @param persons 자녀·세대원 행, 등록 순서
     * @param factHistory 이력 대상 칸 → 적용 시작일 순 시점별 값. 값이 바뀐 적 있는(행 2개 이상) 칸만 있다
     */
    public record CompletedProfile(
        long inputVersion,
        String historyAwareness,
        Map<String, ProfileAnswer> answers,
        List<HouseholdPerson> persons,
        Map<String, List<FactRecord>> factHistory) {
    }
}
