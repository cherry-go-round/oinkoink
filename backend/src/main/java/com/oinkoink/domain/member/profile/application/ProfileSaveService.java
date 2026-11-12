package com.oinkoink.domain.member.profile.application;

import java.time.LocalDate;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.member.application.MemberInputVersionService;
import com.oinkoink.domain.member.profile.domain.Profile;
import com.oinkoink.domain.member.profile.infrastructure.ProfileRepository;

/**
 * 프로필을 바꾸는 서비스가 저장할 때 거치는 한 곳(ADR 0028). 프로필을 저장하고, 값이 바뀌었으면 회원 입력 버전을 한 번 올린다.
 * 입력 버전은 회원 애그리거트의 값이라 프로필 저장소가 아니라 여기서 올린다. 프로필을 바꾸는 서비스는
 * {@link ProfileRepository#save}를 직접 부르지 않는다.
 */
@Service
public class ProfileSaveService {

    private final ProfileRepository profileRepository;

    private final MemberInputVersionService inputVersionService;

    public ProfileSaveService(ProfileRepository profileRepository, MemberInputVersionService inputVersionService) {
        this.profileRepository = profileRepository;
        this.inputVersionService = inputVersionService;
    }

    /**
     * 저장 전 프로필과 견주어 바뀐 것만 저장한다. 내용이 같으면 아무것도 쓰지 않고 입력 버전도 그대로다.
     * 출처 키만 바뀐 저장은 입력 버전을 올리지 않는다. 판정은 돌리지 않는다.
     *
     * @param before 저장소에서 읽은 그대로의 프로필
     * @param after {@code before}에서 계산한 새 프로필
     * @param today 한국 날짜. 시점별 값의 적용 시작일이다
     * @return 값이 바뀌어 입력 버전을 올렸으면 true
     */
    @Transactional
    public boolean save(long memberId, Profile before, Profile after, LocalDate today) {
        boolean changed = profileRepository.save(memberId, before, after, today);
        if (changed) {
            inputVersionService.increaseInputVersion(memberId);
        }
        return changed;
    }
}
