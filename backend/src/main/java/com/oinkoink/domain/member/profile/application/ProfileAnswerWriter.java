package com.oinkoink.domain.member.profile.application;

import java.time.Clock;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.profile.domain.Profile;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.question.QuestionDefinition;
import com.oinkoink.domain.member.profile.infrastructure.ProfileRepository;

/**
 * 다른 모듈이 추가 질문의 공통 답(saveScope PROFILE)을 프로필에 저장하는 공개 쓰기(-309, 명세 A23).
 * 칸·대상·값 검사는 부르는 쪽이 끝냈다고 본다({@link QuestionAnswerConverter}).
 *
 * <p>프로필을 읽고 → 대상(본인, 자녀·세대원 한 명)마다 {@link Profile#answerQuestion}이 계산하고 →
 * {@link ProfileSaveService}가 바뀐 것만 저장한다. 판정은 돌리지 않는다.
 */
@Service
public class ProfileAnswerWriter {

    private final ProfileRepository profileRepository;

    private final ProfileSaveService profileSaveService;

    private final Clock clock;

    public ProfileAnswerWriter(ProfileRepository profileRepository, ProfileSaveService profileSaveService,
        Clock clock) {
        this.profileRepository = profileRepository;
        this.profileSaveService = profileSaveService;
        this.clock = clock;
    }

    /**
     * 질문 하나의 답을 저장한다. 같은 답을 다시 보내면 값·입력 버전이 그대로다.
     *
     * @param together 같은 등본 묶음 대상으로 답했는지. 칼럼 없는 선행의 뒤 칸을 묶음 칼럼으로 고를 때 쓴다
     * @param writes 칸별 답. 칼럼 없는 선행이면 칸 이름이 질문 코드인 답 하나다
     * @return 값이나 상태가 바뀐 칸이 있으면 true
     * @throws IllegalArgumentException 회원의 자녀·세대원이 아닌 대상
     */
    @Transactional
    @SuppressWarnings("UnusedReturnValue")
    public boolean saveQuestionAnswers(long memberId, QuestionDefinition question, boolean together,
        List<AnswerWrite> writes) {
        LocalDate today = LocalDate.now(clock);
        Map<@Nullable Long, Map<String, ProfileAnswer>> writesByPerson = new LinkedHashMap<>();
        writes.forEach(write -> writesByPerson.computeIfAbsent(write.personId(), ignored -> new LinkedHashMap<>())
            .put(write.key(), write.answer()));

        Profile before = profileRepository.findByMemberId(memberId);
        Profile after = before;
        for (Map.Entry<@Nullable Long, Map<String, ProfileAnswer>> personWrites : writesByPerson.entrySet()) {
            after = after.answerQuestion(question, together, personWrites.getKey(), personWrites.getValue(), today);
        }
        return profileSaveService.save(memberId, before, after, today);
    }

    /**
     * 칸 하나의 답.
     *
     * @param personId 자녀·따로 사는 가족 행 id. 본인·배우자·묶음 칸이면 null
     * @param key 카탈로그 식별자({@code children[].is_adopted} 꼴 포함). 칼럼 없는 선행이면 질문 코드
     */
    public record AnswerWrite(@Nullable Long personId, String key, ProfileAnswer answer) {
    }
}
