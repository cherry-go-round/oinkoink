package com.oinkoink.domain.member.profile.application;

import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.member.application.MemberInputVersionService;
import com.oinkoink.domain.member.profile.application.dto.request.HouseholdMemberServiceRequest;
import com.oinkoink.domain.member.profile.application.dto.response.ChildrenResponse;
import com.oinkoink.domain.member.profile.application.dto.response.HouseholdMembersResponse;
import com.oinkoink.domain.member.profile.application.dto.response.HouseholdMembersResponse.FieldValue;
import com.oinkoink.domain.member.profile.application.dto.response.HouseholdMembersResponse.MemberCard;
import com.oinkoink.domain.member.profile.application.exception.HouseholdMemberNotDeletableException;
import com.oinkoink.domain.member.profile.application.exception.HouseholdMemberNotFoundException;
import com.oinkoink.domain.member.profile.domain.ChildProfile;
import com.oinkoink.domain.member.profile.domain.HouseholdMember;
import com.oinkoink.domain.member.profile.domain.InvalidHouseholdMemberException;
import com.oinkoink.domain.member.profile.domain.OnboardingMemberSlots;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.ProfileSection;
import com.oinkoink.domain.member.profile.infrastructure.HouseholdMemberDao;
import com.oinkoink.domain.member.profile.infrastructure.MemberProfileDao;
import com.oinkoink.domain.member.profile.infrastructure.MemberProfileDao.StoredChild;
import com.oinkoink.domain.member.profile.infrastructure.MemberProfileDao.StoredSection;

/**
 * 세대원 행 관리(-455, ADR 0012): 온보딩 인원으로 행 맞추기, 세대원 카드 추가·수정·삭제(명세 A24~A26), 자녀 한 명
 * 추가(A27). 값이 실제로 바뀌면 입력 버전을 한 번 올리고 판정은 돌리지 않는다.
 */
@Service
public class HouseholdMemberService {

    private static final String HAS_CHILDREN = "has_children";

    private static final ProfileAnswer RESIDENT_TOGETHER = ProfileAnswer.answered(true);

    private final HouseholdMemberDao memberRepository;

    private final MemberProfileDao profileRepository;

    private final MemberInputVersionService inputVersionService;

    private final Clock clock;

    public HouseholdMemberService(HouseholdMemberDao memberRepository,
        MemberProfileDao profileRepository, MemberInputVersionService inputVersionService, Clock clock) {
        this.memberRepository = memberRepository;
        this.profileRepository = profileRepository;
        this.inputVersionService = inputVersionService;
        this.clock = clock;
    }

    /**
     * 온보딩 1-4-2 관계별 인원에 맞춰 온보딩 출처 세대원 행을 더하고 지운다({@link OnboardingMemberSlots}).
     * 온보딩 저장과 내 정보 수정(-244)이 인원을 저장한 같은 트랜잭션에서 부른다. 입력 버전은 부르는 쪽이 올린다.
     *
     * @param counts 저장한 {@code co_registered_counts} 답
     * @return 행이 바뀌었는지
     */
    @Transactional
    public boolean matchOnboardingMembers(long memberId, ProfileAnswer counts) {
        OnboardingMemberSlots.Change change =
            OnboardingMemberSlots.compare(counts, memberRepository.findOnboardingSlots(memberId));
        memberRepository.deleteHouseholdPersons(memberId, change.toDelete());
        memberRepository.saveOnboardingMembers(memberId, change.toAdd());
        return !change.isEmpty();
    }

    /** 세대원 카드 전체. 추가 질문 A22의 세대원 목록(-309)도 이 값을 쓴다 */
    @Transactional(readOnly = true)
    public HouseholdMembersResponse findHouseholdMembers(long memberId) {
        List<MemberCard> cards = HouseholdMember.number(memberRepository.findHouseholdMembers(memberId)).stream()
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
        String relation = requireAddableRelation(request.relation());
        memberRepository.saveManualMember(memberId, relation, toFields(request));
        inputVersionService.increaseInputVersion(memberId);
        return findHouseholdMembers(memberId);
    }

    /**
     * 세대원 카드 수정(A25). 온보딩 카드는 관계를 바꿀 수 없고 같은 등본은 늘 예다.
     *
     * @param householdMemberId 카드의 {@code memberId}
     * @throws HouseholdMemberNotFoundException 없거나 남의 세대원
     * @throws InvalidHouseholdMemberException 받을 수 없는 관계·칸, 온보딩 카드의 관계·같은 등본 변경
     */
    @Transactional
    public HouseholdMembersResponse updateHouseholdMember(long memberId, String householdMemberId,
        HouseholdMemberServiceRequest request) {
        HouseholdMember member = getHouseholdMember(memberId, householdMemberId);
        HouseholdMember.Fields fields = toFields(request);
        String relation = request.relation();
        if (member.isRelationLocked()) {
            if (!relation.equals(member.relation())) {
                throw new InvalidHouseholdMemberException("온보딩에서 입력한 세대원은 관계를 바꿀 수 없습니다");
            }
            fields = keepResidentTogether(fields);
        } else {
            requireAddableRelation(relation);
        }
        boolean changed = !relation.equals(member.relation())
            || !fields.birthDate().equals(member.birthDate())
            || !fields.residentTogether().equals(member.residentTogether());
        if (changed) {
            memberRepository.updateHouseholdMember(memberId, member.personId(), relation, fields);
            inputVersionService.increaseInputVersion(memberId);
        }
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
        HouseholdMember member = getHouseholdMember(memberId, householdMemberId);
        if (!member.isDeletable()) {
            throw new HouseholdMemberNotDeletableException();
        }
        memberRepository.deleteHouseholdPersons(memberId, List.of(member.personId()));
        inputVersionService.increaseInputVersion(memberId);
        return findHouseholdMembers(memberId);
    }

    /**
     * 자녀 한 명 추가(A27). 4-1 「자녀가 있나요?」가 「예」가 아니면 「예」로 바꾼다(-455 D5). 그대로 두면 다음 온보딩
     * 저장이 자녀 목록을 비운다.
     *
     * @throws InvalidHouseholdMemberException 출생한 자녀인데 같은 세대 여부가 없을 때
     */
    @Transactional
    public ChildrenResponse addChild(long memberId, LocalDate birthDate, @Nullable Boolean isResidentTogether) {
        LocalDate today = LocalDate.now(clock);
        if (!birthDate.isAfter(today) && isResidentTogether == null) {
            throw new InvalidHouseholdMemberException("출생한 자녀는 같은 세대 여부가 필요합니다");
        }
        ChildProfile child = ChildProfile.of(birthDate, isResidentTogether, today);
        ProfileAnswer hasChildren = profileRepository.findSection(memberId, ProfileSection.BASIC)
            .map(StoredSection::answers)
            .map(answers -> answers.getOrDefault(HAS_CHILDREN, ProfileAnswer.notAnswered()))
            .orElse(ProfileAnswer.notAnswered());
        if (!hasChildren.isYes()) {
            profileRepository.saveSection(memberId, ProfileSection.BASIC,
                Map.of(HAS_CHILDREN, ProfileAnswer.answered(true)));
        }
        profileRepository.saveChild(memberId, child);
        inputVersionService.increaseInputVersion(memberId);
        return findChildren(memberId);
    }

    private ChildrenResponse findChildren(long memberId) {
        List<ChildrenResponse.ChildSubject> children = new ArrayList<>();
        for (StoredChild stored : profileRepository.findChildren(memberId)) {
            ChildProfile child = stored.child();
            children.add(new ChildrenResponse.ChildSubject(String.valueOf(stored.personId()), "CHILD",
                "자녀 " + (children.size() + 1),
                new ChildrenResponse.Child(child.birthDate(), child.residentTogether())));
        }
        return new ChildrenResponse(children);
    }

    // 카드 id는 행 id 문자열이다. 숫자가 아니거나 남의 행·자녀 행이면 없는 세대원으로 본다
    private HouseholdMember getHouseholdMember(long memberId, String householdMemberId) {
        long personId;
        try {
            personId = Long.parseLong(householdMemberId);
        } catch (NumberFormatException exception) {
            throw new HouseholdMemberNotFoundException();
        }
        return memberRepository.findHouseholdMember(memberId, personId)
            .orElseThrow(HouseholdMemberNotFoundException::new);
    }

    private static String requireAddableRelation(String relation) {
        if (!HouseholdMember.ADDABLE_RELATIONS.contains(relation)) {
            throw new InvalidHouseholdMemberException("추가할 수 없는 관계입니다: " + relation);
        }
        return relation;
    }

    // 온보딩 카드의 같은 등본은 늘 예다(1-4가 「본인 등본에 함께 등록된 사람」). 비우면 예로 두고, 다른 값은 받지 않는다
    private static HouseholdMember.Fields keepResidentTogether(HouseholdMember.Fields fields) {
        ProfileAnswer resident = fields.residentTogether();
        if (resident.equals(ProfileAnswer.notAnswered()) || resident.equals(RESIDENT_TOGETHER)) {
            return new HouseholdMember.Fields(fields.birthDate(), RESIDENT_TOGETHER);
        }
        throw new InvalidHouseholdMemberException("온보딩에서 입력한 세대원은 같은 등본 여부를 바꿀 수 없습니다");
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
