package com.oinkoink.domain.judgment.infrastructure.client;

import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentBatchRequest;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeContext;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Person;

/**
 * 판정 요청 스냅샷을 만든다(-270 D27). 저장소를 읽지 않고 받은 값만 합친다.
 *
 * <ul>
 *     <li>facts = 프로필 값 + 이 공고에서 답한 값. 같은 키면 이 공고 값이 앞선다</li>
 *     <li>이 공고에서 답하면 프로필의 "모름"·"해당 없음"에서 빼고, 이 공고에서 "모름"이면 프로필 값·해당 없음을 뺀다</li>
 *     <li>미입력은 키를 넣지 않는다. 값이 null인 칸도 미입력으로 본다</li>
 *     <li>judge_date는 생성자로 받은 시계(서울 시간) 기준 오늘이다</li>
 * </ul>
 */
public class JudgmentRequestFactory {

    private final Clock clock;

    public JudgmentRequestFactory(Clock clock) {
        this.clock = clock;
    }

    /**
     * 공고 하나의 선택값(-402 D4). 지금 저장된 값은 내 신청 구분(A6)뿐이라 나머지는 빈 값이다.
     * 신청 상태·제출 단계(-186·-310), 신청 대상·배점 항목(-309), 공고 전용 답(-309·-392)은 저장 API가 생기면 연결한다.
     * 자가 확인 답은 없어졌다(-392).
     *
     * @param myApplyTrackId 내가 지정한 신청 구분. 지정하지 않았으면 null
     */
    public NoticeContext createNoticeContext(String noticeVersionId, @Nullable String myApplyTrackId) {
        return new NoticeContext(noticeVersionId, myApplyTrackId, null, List.of(), List.of(), Map.of(), Map.of());
    }

    public JudgmentDetailRequest createDetailRequest(String requestId, ProfileSnapshot profile, NoticeContext notice,
        NoticeAnswers answers) {
        return new JudgmentDetailRequest(
            requestId,
            LocalDate.now(clock),
            notice.noticeVersionId(),
            notice.myApplyTrackId(),
            notice.applicationStatus(),
            notice.submittedDocStages(),
            notice.pointsSelected(),
            notice.selected(),
            notice.selfCheckAnswers(),
            createPerson(profile, answers),
            null);
    }

    /**
     * 묶음은 사람 스냅샷이 하나라 공고마다 답한 사실값을 넣지 않는다. 공고별 선택값은 items에 담는다.
     */
    public JudgmentBatchRequest createBatchRequest(String requestId, ProfileSnapshot profile,
        List<NoticeContext> notices) {
        return new JudgmentBatchRequest(
            requestId,
            LocalDate.now(clock),
            createPerson(profile, NoticeAnswers.empty()),
            List.copyOf(notices));
    }

    Person createPerson(ProfileSnapshot profile, NoticeAnswers answers) {
        Map<String, Object> facts = new LinkedHashMap<>();
        Set<String> unknownFields = new LinkedHashSet<>(profile.unknownFields());
        Set<String> notApplicableFields = new LinkedHashSet<>(profile.notApplicableFields());
        profile.facts().forEach((key, value) -> {
            if (value != null && !unknownFields.contains(key) && !notApplicableFields.contains(key)) {
                facts.put(key, value);
            }
        });
        answers.facts().forEach((key, value) -> {
            if (value != null) {
                facts.put(key, value);
                unknownFields.remove(key);
                notApplicableFields.remove(key);
            }
        });
        answers.unknownFields().forEach(key -> {
            facts.remove(key);
            notApplicableFields.remove(key);
            unknownFields.add(key);
        });
        return new Person(
            profile.profileVersion(),
            facts,
            new ArrayList<>(unknownFields),
            new ArrayList<>(notApplicableFields),
            List.copyOf(profile.members()),
            profile.history());
    }

}
