package com.oinkoink.domain.member.profile.application;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.profile.domain.ChildProfile;
import com.oinkoink.domain.member.profile.domain.HouseholdMember;
import com.oinkoink.domain.member.profile.domain.HouseholdPerson;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.field.ProfileSection;
import com.oinkoink.domain.member.profile.domain.history.FactRecord;

/**
 * 저장된 프로필을 화면·판정 요청에 맞는 모양으로 읽는다(ADR 0015). 프로필을 바꾸려고 읽을 때는 이 계약이 아니라
 * 프로필 저장소로 애그리거트를 읽는다(ADR 0028).
 */
public interface ProfileQueryRepository {

    /** 본인 표 하나의 저장된 값. 행이 없으면(아직 묻지 않음) 빈 결과다 */
    Optional<StoredSection> findSection(long memberId, ProfileSection section);

    /** 자녀 목록(CHILD 행), 등록 순서 */
    List<StoredChild> findChildren(long memberId);

    /** 회원의 세대원 전부(자녀 제외), 등록 순서 */
    List<HouseholdMember> findHouseholdMembers(long memberId);

    /** 자녀·세대원 행 전부(CHILD·MEMBER), 등록 순서. 사람마다 받는 칸의 값·상태를 담는다 */
    List<HouseholdPerson> findHouseholdPersons(long memberId);

    /** 온보딩 완료 시각·프로필 마지막 수정 시각. 회원이 없으면 빈 결과다 */
    Optional<ProfileStatus> findStatus(long memberId);

    /** 판정 요청에 쓰는 회원 행 칼럼. 회원이 없으면 빈 결과다 */
    Optional<ProfileHeader> findProfileHeader(long memberId);

    /** 시점별 값이 2개 이상인 칸의 행, 적용 시작일 순. 행이 하나뿐인 칸은 지금 값과 같아 넣지 않는다 */
    Map<String, List<FactRecord>> findChangedHistory(long memberId);

    /**
     * 본인 표 하나의 저장 값.
     *
     * @param answers 카탈로그 키별 값·상태
     * @param noticeAnsweredKeys 공고 화면에서 답한 키(출처)
     */
    record StoredSection(Map<String, ProfileAnswer> answers, List<String> noticeAnsweredKeys) {
    }

    /** 저장된 자녀 한 명과 행 id */
    record StoredChild(long personId, ChildProfile child) {
    }

    /**
     * 회원 행의 프로필 상태 칼럼.
     *
     * @param completedAt 온보딩 완료 시각. 미완료면 null
     * @param updatedAt 프로필 마지막 수정 시각
     */
    record ProfileStatus(@Nullable OffsetDateTime completedAt, @Nullable OffsetDateTime updatedAt) {
    }

    /**
     * 판정 요청에 쓰는 회원 행 칼럼.
     *
     * @param completedAt 온보딩 완료 시각. 미완료면 null
     * @param inputVersion 회원 입력 버전. 판정 요청의 프로필 버전이다
     * @param historyAwareness 과거 당첨·계약 이력 인지(NOT_SET·NONE·UNKNOWN·HAS_HISTORY)
     */
    record ProfileHeader(@Nullable OffsetDateTime completedAt, long inputVersion, String historyAwareness) {
    }
}
