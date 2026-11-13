package com.oinkoink.domain.judgment.additionalquestion.application;

import java.util.List;
import java.util.Optional;

import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentCondition;
import com.oinkoink.domain.judgment.assessment.application.dto.response.LinkAction;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Track;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;

/**
 * 화면 줄의 {@code linkAction.questionIds}와 A3 {@code checkGuide}를 채운다(-309 「linkAction.questionIds 채우기」).
 * 질문 ID는 A22 {@code questionId}와 같다.
 */
public sealed interface QuestionLinks {

    /** 질문을 만들 수 없을 때(온보딩 전 등). 늘 빈 질문 목록이다 */
    QuestionLinks NONE = new None();

    /** 빠진 칸·모름 칸 → 입력 연결. 질문이 없는 칸은 빠진다 */
    LinkAction createInput(List<String> fields);

    /** 경로 식별 칸(목적 TRACK_ID) → 입력 연결(A1 NEED_USER_INFO) */
    LinkAction createTrackInput(Track track);

    /** 첫 질문의 「어디서 확인하나요?」 */
    Optional<AssessmentCondition.CheckGuide> findCheckGuide(List<String> questionIds);

    /** 질문 계산기가 없을 때 */
    record None() implements QuestionLinks {

        @Override
        public LinkAction createInput(List<String> fields) {
            return LinkAction.input();
        }

        @Override
        public LinkAction createTrackInput(Track track) {
            return LinkAction.input();
        }

        @Override
        public Optional<AssessmentCondition.CheckGuide> findCheckGuide(List<String> questionIds) {
            return Optional.empty();
        }
    }

    /** 판정 기록과 회원 프로필로 계산한 연결 */
    record Resolved(QuestionResolver resolver, QuestionCatalog catalog) implements QuestionLinks {

        @Override
        public LinkAction createInput(List<String> fields) {
            return LinkAction.input(resolver.findQuestionIds(fields));
        }

        @Override
        public LinkAction createTrackInput(Track track) {
            return LinkAction.input(resolver.findTrackIdentificationQuestionIds(track));
        }

        @Override
        public Optional<AssessmentCondition.CheckGuide> findCheckGuide(List<String> questionIds) {
            return questionIds.stream()
                .findFirst()
                .map(id -> id.contains(":") ? id.substring(0, id.indexOf(':')) : id)
                .flatMap(catalog::findQuestion)
                .flatMap(question -> Optional.ofNullable(question.checkGuide()))
                .map(text -> new AssessmentCondition.CheckGuide(text, null));
        }
    }
}
