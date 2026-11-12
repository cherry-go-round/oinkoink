package com.oinkoink.domain.judgment.assessment.infrastructure.client;

import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentBatchRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.NoticeAnswers;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.NoticeContext;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Person;

/**
 * 판정 요청 스냅샷을 만든다(-270 D27). 저장소를 읽지 않고 받은 값만 합친다.
 *
 * <ul>
 *     <li>사람 스냅샷은 프로필 그대로다. 값·모름·해당 없음을 섞지 않고, 값이 null인 칸은 미입력으로 본다</li>
 *     <li>이 공고에서 답한 공고 전용 칸은 공고별 칸 noticeAnswers로 보낸다. 사람 스냅샷 위에 덮어 읽는 것은
 *     엔진이다(-392 D3). 상세·묶음이 같은 길이다</li>
 *     <li>judge_date는 생성자로 받은 시계(서울 시간) 기준 오늘이다</li>
 *     <li>fact_history는 설정으로 켰을 때만 보낸다(-578). 엔진이 이 칸을 받기 전에 보내면 422로 실패한다</li>
 * </ul>
 */
public class JudgmentRequestFactory {

    private final Clock clock;
    private final boolean sendFactHistory;

    /**
     * fact_history를 보내지 않는 조립기. 설정의 기본값과 같다.
     */
    public JudgmentRequestFactory(Clock clock) {
        this(clock, false);
    }

    /**
     * @param sendFactHistory 판정 요청에 person.fact_history를 실을지({@code oinkoink.judgment.send-fact-history})
     */
    public JudgmentRequestFactory(Clock clock, boolean sendFactHistory) {
        this.clock = clock;
        this.sendFactHistory = sendFactHistory;
    }

    /**
     * 공고 하나의 선택값(-402 D4). 공고 전용 답이 없는 공고다.
     *
     * @param myApplyTrackId 내가 지정한 신청 구분. 지정하지 않았으면 null
     */
    public NoticeContext createNoticeContext(String noticeVersionId, @Nullable String myApplyTrackId) {
        return createNoticeContext(noticeVersionId, myApplyTrackId, NoticeAnswers.empty());
    }

    /**
     * 공고 하나의 선택값. 저장된 값은 내 신청 구분(A6)과 이 공고 버전의 공고 전용 답(-309)이다.
     * 신청 상태·제출 단계(-186·-310), 신청 대상·배점 항목은 저장 API가 생기면 연결한다. 자가 확인 답은 없어졌다(-392).
     *
     * @param myApplyTrackId 내가 지정한 신청 구분. 지정하지 않았으면 null
     * @param noticeAnswers 이 공고 버전에서 답한 공고 전용 칸
     */
    public NoticeContext createNoticeContext(String noticeVersionId, @Nullable String myApplyTrackId,
        NoticeAnswers noticeAnswers) {
        return new NoticeContext(noticeVersionId, myApplyTrackId, null, List.of(), List.of(), Map.of(),
            noticeAnswers);
    }

    public JudgmentDetailRequest createDetailRequest(String requestId, ProfileSnapshot profile, NoticeContext notice) {
        return new JudgmentDetailRequest(
            requestId,
            LocalDate.now(clock),
            notice.noticeVersionId(),
            notice.myApplyTrackId(),
            notice.applicationStatus(),
            notice.submittedDocStages(),
            notice.pointsSelected(),
            notice.selected(),
            notice.noticeAnswers(),
            createPerson(profile),
            null);
    }

    /**
     * 묶음은 사람 스냅샷이 하나다. 공고별 선택값과 공고 전용 답은 items에 담는다.
     */
    public JudgmentBatchRequest createBatchRequest(String requestId, ProfileSnapshot profile,
        List<NoticeContext> notices) {
        return new JudgmentBatchRequest(
            requestId,
            LocalDate.now(clock),
            createPerson(profile),
            List.copyOf(notices));
    }

    Person createPerson(ProfileSnapshot profile) {
        Map<String, Object> facts = new LinkedHashMap<>();
        profile.facts().forEach((key, value) -> {
            boolean otherState = profile.unknownFields().contains(key) || profile.notApplicableFields().contains(key);
            if (value != null && !otherState) {
                facts.put(key, value);
            }
        });
        return new Person(
            profile.profileVersion(),
            facts,
            new ArrayList<>(profile.unknownFields()),
            new ArrayList<>(profile.notApplicableFields()),
            List.copyOf(profile.members()),
            profile.history(),
            // 꺼져 있거나 바뀐 칸이 없으면 칸을 보내지 않는다(엔진 계약에 fact_history가 없던 때와 같은 요청)
            !sendFactHistory || profile.factHistory().isEmpty() ? null : Map.copyOf(profile.factHistory()));
    }

}
