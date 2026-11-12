package com.oinkoink.domain.member.profile.application;

import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.profile.application.ProfileQueryRepository.StoredChild;
import com.oinkoink.domain.member.profile.application.dto.request.HouseholdMemberServiceRequest;
import com.oinkoink.domain.member.profile.application.dto.response.ChildrenResponse;
import com.oinkoink.domain.member.profile.application.dto.response.HouseholdMembersResponse;
import com.oinkoink.domain.member.profile.application.dto.response.HouseholdMembersResponse.FieldValue;
import com.oinkoink.domain.member.profile.application.dto.response.HouseholdMembersResponse.MemberCard;
import com.oinkoink.domain.member.profile.domain.ChildProfile;
import com.oinkoink.domain.member.profile.domain.HouseholdMember;
import com.oinkoink.domain.member.profile.domain.HouseholdMemberNotDeletableException;
import com.oinkoink.domain.member.profile.domain.HouseholdMemberNotFoundException;
import com.oinkoink.domain.member.profile.domain.InvalidHouseholdMemberException;
import com.oinkoink.domain.member.profile.domain.Profile;
import com.oinkoink.domain.member.profile.infrastructure.ProfileRepository;

/**
 * 세대원 카드 조회·추가·수정·삭제(명세 A24~A26)와 자녀 한 명 추가(A27)(-455, ADR 0012). 쓰기는 프로필을 읽고 →
 * {@link Profile}이 규칙을 계산하고 → {@link ProfileSaveService}가 바뀐 것만 저장한다. 입력 버전 +1은 저장이
 * 맡고(ADR 0028) 판정은 돌리지 않는다. 온보딩 인원에 세대원 행을 맞추는 일은 {@link Profile#applyOnboardingStep}이 한다.
 */
@Service
public class HouseholdMemberService {

    private final ProfileRepository profileRepository;

    private final ProfileSaveService profileSaveService;

    private final ProfileQueryRepository profileQueryRepository;

    private final Clock clock;

    public HouseholdMemberService(ProfileRepository profileRepository, ProfileSaveService profileSaveService,
        ProfileQueryRepository profileQueryRepository, Clock clock) {
        this.profileRepository = profileRepository;
        this.profileSaveService = profileSaveService;
        this.profileQueryRepository = profileQueryRepository;
        this.clock = clock;
    }

    /** 세대원 카드 전체. 추가 질문 A22의 세대원 목록(-309)도 이 값을 쓴다 */
    @Transactional(readOnly = true)
    public HouseholdMembersResponse findHouseholdMembers(long memberId) {
        List<MemberCard> cards = HouseholdMember.number(profileQueryRepository.findHouseholdMembers(memberId)).stream()
            .map(HouseholdMemberService::toCard)
            .toList();
        return new HouseholdMembersResponse(cards);
    }

    /**
     * 따로 사는 가족 추가(A24). 출처는 MANUAL이다.
     *
     * @throws InvalidHouseholdMemberException 받을 수 없는 관계·칸
     */
    @Transactional
    public HouseholdMembersResponse createHouseholdMember(long memberId, HouseholdMemberServiceRequest request) {
        Profile before = profileRepository.findByMemberId(memberId);
        Profile after = before.addHouseholdMember(request.relation(), toFields(request));
        profileSaveService.save(memberId, before, after, LocalDate.now(clock));
        return findHouseholdMembers(memberId);
    }

    /**
     * 세대원 카드 수정(A25). 온보딩 카드는 관계를 바꿀 수 없고 같은 등본은 늘 예다. 같은 값을 다시 보내면 아무것도
     * 바꾸지 않는다.
     *
     * @param householdMemberId 카드의 {@code memberId}
     * @throws HouseholdMemberNotFoundException 없거나 남의 세대원
     * @throws InvalidHouseholdMemberException 받을 수 없는 관계·칸, 온보딩 카드의 관계·같은 등본 변경
     */
    @Transactional
    public HouseholdMembersResponse updateHouseholdMember(long memberId, String householdMemberId,
        HouseholdMemberServiceRequest request) {
        long personId = toPersonId(householdMemberId);
        Profile before = profileRepository.findByMemberId(memberId);
        // 없는 세대원이면 칸 검사보다 먼저 알린다
        before.getHouseholdMember(personId);
        Profile after = before.updateHouseholdMember(personId, request.relation(), toFields(request));
        profileSaveService.save(memberId, before, after, LocalDate.now(clock));
        return findHouseholdMembers(memberId);
    }

    /**
     * 세대원 카드 삭제(A26). 행 칸에 저장한 답(생년월일 등)은 행과 함께 사라진다. 사람별 공고 전용 답은 아직 저장
     * 모양이 없어 지울 것이 없다(-309가 정할 때 여기서 함께 지운다, -455 D6).
     *
     * @throws HouseholdMemberNotFoundException 없거나 남의 세대원
     * @throws HouseholdMemberNotDeletableException 온보딩 카드
     */
    @Transactional
    public HouseholdMembersResponse deleteHouseholdMember(long memberId, String householdMemberId) {
        long personId = toPersonId(householdMemberId);
        Profile before = profileRepository.findByMemberId(memberId);
        Profile after = before.removeHouseholdMember(personId);
        profileSaveService.save(memberId, before, after, LocalDate.now(clock));
        return findHouseholdMembers(memberId);
    }

    /**
     * 자녀 한 명 추가(A27). 4-1 「자녀가 있나요?」가 「예」가 아니면 「예」로 바꾼다({@link Profile#addChild}).
     *
     * @throws InvalidHouseholdMemberException 출생한 자녀인데 같은 세대 여부가 없을 때
     */
    @Transactional
    public ChildrenResponse addChild(long memberId, LocalDate birthDate, @Nullable Boolean isResidentTogether) {
        LocalDate today = LocalDate.now(clock);
        Profile before = profileRepository.findByMemberId(memberId);
        Profile after = before.addChild(birthDate, isResidentTogether, today);
        profileSaveService.save(memberId, before, after, today);
        return findChildren(memberId);
    }

    private ChildrenResponse findChildren(long memberId) {
        List<ChildrenResponse.ChildSubject> children = new ArrayList<>();
        for (StoredChild stored : profileQueryRepository.findChildren(memberId)) {
            ChildProfile child = stored.child();
            children.add(new ChildrenResponse.ChildSubject(String.valueOf(stored.personId()), "CHILD",
                "자녀 " + (children.size() + 1),
                new ChildrenResponse.Child(child.birthDate(), child.residentTogether())));
        }
        return new ChildrenResponse(children);
    }

    // 카드 id는 행 id 문자열이다. 숫자가 아니면 없는 세대원으로 본다
    private static long toPersonId(String householdMemberId) {
        try {
            return Long.parseLong(householdMemberId);
        } catch (NumberFormatException exception) {
            throw new HouseholdMemberNotFoundException();
        }
    }

    private static HouseholdMember.Fields toFields(HouseholdMemberServiceRequest request) {
        HouseholdMemberServiceRequest.DateAnswer birthDate = request.birthDate();
        HouseholdMemberServiceRequest.BooleanAnswer resident = request.isResidentTogether();
        return HouseholdMember.Fields.of(
            birthDate == null ? null : birthDate.answerState(), birthDate == null ? null : birthDate.value(),
            resident == null ? null : resident.answerState(), resident == null ? null : resident.value());
    }

    private static MemberCard toCard(HouseholdMember.Numbered numbered) {
        HouseholdMember member = numbered.member();
        return new MemberCard(
            String.valueOf(member.personId()),
            member.relation(),
            numbered.ordinal(),
            numbered.label(),
            member.origin().name(),
            member.isRelationLocked(),
            member.isDeletable(),
            member.isComplete(),
            new FieldValue(member.birthDate().state(), member.birthDate().value()),
            new FieldValue(member.residentTogether().state(), member.residentTogether().value()));
    }
}
