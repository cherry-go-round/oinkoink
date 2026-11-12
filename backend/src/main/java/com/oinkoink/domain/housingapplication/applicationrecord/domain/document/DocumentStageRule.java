package com.oinkoink.domain.housingapplication.applicationrecord.domain.document;

import java.util.Arrays;
import java.util.Set;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationFlow;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;

/**
 * 신청 상태로 지금 준비할 서류 단계를 정한다(-187). 판정 엔진은 제출한 단계만 보므로 단계는 BE가 정한다.
 *
 * <p>당첨 먼저 공고({@link ApplicationFlow#STANDARD_NO_DOC_TARGET})는 「서류제출 대상」이 없고 당첨 뒤에 심사 서류를 낸다.
 * 절차를 모르면(직접 입력·공급 틀 미확인) 서류 먼저 공고와 같이 본다.
 */
public final class DocumentStageRule {

    private DocumentStageRule() {
    }

    /**
     * @param flow 공고 절차. 모르면 null
     */
    public static DocumentStage findCurrentStage(ApplicationStatus status, @Nullable ApplicationFlow flow) {
        return switch (status) {
            case UNKNOWN, SUBMITTED -> DocumentStage.APPLY;
            case DOCUMENT_TARGET -> DocumentStage.REVIEW;
            case SELECTED, RESERVE -> flow == ApplicationFlow.STANDARD_NO_DOC_TARGET
                ? DocumentStage.REVIEW : DocumentStage.CONTRACT;
            case HOUSING_SELECTED -> DocumentStage.CONTRACT;
            case CONTRACTED -> DocumentStage.AFTER_HOUSING;
        };
    }

    /**
     * 미리 보기(10-3)로 보여 줄 단계: 지금 단계 뒤로 서류가 있는 첫 단계.
     *
     * @param stagesWithDocuments 공고에 서류가 하나라도 있는 단계
     * @return 없으면 null
     */
    public static @Nullable DocumentStage findNextStage(DocumentStage current, Set<DocumentStage> stagesWithDocuments) {
        return Arrays.stream(DocumentStage.values())
            .filter(stage -> stage.ordinal() > current.ordinal())
            .filter(stagesWithDocuments::contains)
            .findFirst()
            .orElse(null);
    }
}
