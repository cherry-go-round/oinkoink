package com.oinkoink.domain.member.profile.application.dto.response;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.profile.domain.AnswerState;

/**
 * 내 프로필(명세 U3, 11 내 정보·온보딩 이어하기). 온보딩 저장·완료(U1·U2)도 저장 후 이 모양을 돌려준다.
 *
 * @param onboardingCompleted 온보딩 「확인했어요」를 마쳤는지
 * @param resumeStep 이어서 물을 첫 온보딩 단계(1~8). 모두 답했으면 null
 * @param profileUpdatedAt 프로필 마지막 수정 시각({@code member.profile_updated_at})
 * @param categories 온보딩 단계별 항목(1 기본 정보 ~ 8 청약)
 * @param children 자녀 목록(태아 포함), 등록 순서
 * @param noticeAnswers 공고 화면의 추가 질문으로 답한 항목(「공고에서 답한 정보」)
 * @param additionalAnswers 본인 추가 질문 칸 중 미입력이 아닌 항목 전부(공고·내 정보에서 답한 것). 내 정보가
 *     추가 질문 칸을 보이고 고칠 때 쓴다. 어디서 답했는지는 {@code source}로 구분한다
 */
public record ProfileResponse(
    boolean onboardingCompleted,
    @Nullable Integer resumeStep,
    @Nullable OffsetDateTime profileUpdatedAt,
    List<Category> categories,
    List<Child> children,
    List<Item> noticeAnswers,
    List<Item> additionalAnswers) {

    /**
     * 온보딩 단계 하나의 항목.
     *
     * @param step 1~8
     * @param category {@code BASIC}·{@code STUDY_JOB}·{@code MARRIAGE}·{@code CHILDREN}·{@code HOUSING}·
     *     {@code INCOME_ASSETS}·{@code WELFARE}·{@code SUBSCRIPTION}
     * @param items 화면 순서의 항목
     */
    public record Category(int step, String category, List<Item> items) {
    }

    /**
     * 항목 하나.
     *
     * @param key 카탈로그 컬럼명
     * @param state 응답 상태
     * @param value 값. ANSWERED가 아니면 null(목록의 「해당 없음」은 빈 배열)
     * @param asOf 금액을 입력한 날. 금액 항목에 값이 있을 때만 있다
     * @param source {@code ONBOARDING}(온보딩·내 정보) 또는 {@code NOTICE}(공고에서 답함)
     */
    public record Item(String key, AnswerState state, @Nullable Object value, @Nullable LocalDate asOf,
        String source) {
    }

    /**
     * 자녀 한 명.
     *
     * @param personId 자녀 행 id
     * @param birthDate 생년월일 또는 출산 예정일
     * @param fetus 오늘 기준 태아인지
     * @param residentTogether 같은 세대인지. 태아면 null
     * @param residentTogetherState 같은 세대 여부의 응답 상태(태아는 NOT_APPLICABLE)
     */
    public record Child(long personId, LocalDate birthDate, boolean fetus, @Nullable Boolean residentTogether,
        AnswerState residentTogetherState) {
    }
}
