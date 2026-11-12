package com.oinkoink.domain.member.profile.application;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import com.oinkoink.domain.member.profile.application.dto.request.ProfileEditServiceRequest.AdditionalAnswerInput;
import com.oinkoink.domain.member.profile.application.exception.InvalidQuestionAnswerException;
import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.InvalidProfileAnswerException;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.field.ProfileCatalog;
import com.oinkoink.domain.member.profile.domain.question.FollowUpStates;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.member.profile.domain.question.QuestionColumn;
import com.oinkoink.domain.member.profile.domain.question.QuestionDefinition;
import com.oinkoink.domain.member.profile.domain.question.SaveScope;

/**
 * 내 정보에서 고친 추가 질문 칸을 저장할 답으로 바꾼다(11 내 정보, CHG).
 *
 * <ul>
 *     <li>받는 칸: 본인 프로필에 저장하는 추가 질문 칸(온보딩 칸·공고 전용 칸·자녀·세대원 행 칸은 받지 않는다)</li>
 *     <li>값·모름 검사는 추가 질문 답 저장(A23)과 같다({@link QuestionAnswerConverter})</li>
 *     <li>NOT_APPLICABLE은 앞 질문이 있는 칸(앞 질문을 아니요로 바꿔 비울 때)이나 「해당 없음」 선택지가 있는 칸만 받는다</li>
 * </ul>
 * 오류는 내 정보 수정의 오류 코드(PROFILE_ANSWER_INVALID·PROFILE_ANSWER_NOT_SKIPPABLE)로 바꾼다. 답 값은 메시지에 넣지 않는다.
 */
final class ProfileAdditionalAnswerInputs {

    private ProfileAdditionalAnswerInputs() {
    }

    /** 칸별 답. 같은 칸을 두 번 보내면 거부한다 */
    static Map<String, ProfileAnswer> toAnswers(ProfileCatalog profileCatalog, QuestionCatalog questionCatalog,
        QuestionAnswerConverter converter, List<AdditionalAnswerInput> inputs, LocalDate today) {
        Map<String, ProfileAnswer> answers = new LinkedHashMap<>();
        for (int index = 0; index < inputs.size(); index++) {
            AdditionalAnswerInput input = inputs.get(index);
            ProfileAnswer answer = toAnswer(profileCatalog, questionCatalog, converter, index, input, today);
            if (answers.put(input.key(), answer) != null) {
                throw InvalidProfileAnswerException.invalid("같은 칸을 두 번 보냈습니다: " + input.key());
            }
        }
        return answers;
    }

    private static ProfileAnswer toAnswer(ProfileCatalog profileCatalog, QuestionCatalog questionCatalog,
        QuestionAnswerConverter converter, int index, AdditionalAnswerInput input, LocalDate today) {
        String key = input.key();
        QuestionColumn column = findSelfProfileColumn(profileCatalog, questionCatalog, key);
        QuestionDefinition question = findQuestion(questionCatalog, key)
            .filter(found -> found.saveScope() == SaveScope.PROFILE)
            .orElseThrow(() -> notEditable(key));
        if (input.state() == AnswerState.NOT_APPLICABLE) {
            if (!canClear(questionCatalog, question, column)) {
                throw InvalidProfileAnswerException.invalid("해당 없음을 받지 않는 칸입니다: " + key);
            }
            return FollowUpStates.notApplicable(column);
        }
        try {
            return converter.convert(question, index, key, input.state().name(), input.value(), today);
        } catch (InvalidQuestionAnswerException exception) {
            if (input.state() == AnswerState.UNKNOWN) {
                throw InvalidProfileAnswerException.notSkippable(key);
            }
            throw InvalidProfileAnswerException.invalid("추가 질문 답이 올바르지 않습니다: " + key);
        }
    }

    private static QuestionColumn findSelfProfileColumn(ProfileCatalog profileCatalog,
        QuestionCatalog questionCatalog, String key) {
        boolean selfAdditional = profileCatalog.findField(key).filter(field -> !field.isOnboarding()).isPresent();
        return questionCatalog.findColumn(key)
            .filter(column -> selfAdditional && !column.isNoticeSpecific() && !column.isPersonColumn())
            .orElseThrow(() -> notEditable(key));
    }

    // 같은 등본 묶음 칸(Q22 묶음)은 묶음 칼럼으로 질문을 찾는다
    private static Optional<QuestionDefinition> findQuestion(QuestionCatalog questionCatalog, String key) {
        return questionCatalog.findQuestionByFieldKey(key).or(() -> questionCatalog.findQuestionByTogetherKey(key));
    }

    private static boolean canClear(QuestionCatalog questionCatalog, QuestionDefinition question,
        QuestionColumn column) {
        return question.gateOf() != null || questionCatalog.findFollowUpRule(column.key()).isPresent()
            || column.allowsNotApplicable();
    }

    private static InvalidProfileAnswerException notEditable(String key) {
        return InvalidProfileAnswerException.invalid("내 정보에서 고칠 수 없는 칸입니다: " + key);
    }
}
