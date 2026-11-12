package com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.request.DocumentCheckServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentCheckState;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.IssuedOnWarning;

/**
 * 저장한 서류 체크 한 항목.
 *
 * @param warnings 발급일 경고 코드. 없으면 빈 목록이고 저장에는 영향이 없다
 */
public record DocumentCheckResponse(
    String requirementId,
    DocumentStage stage,
    String targetKey,
    DocumentCheckState state,
    @Nullable LocalDate issuedOn,
    List<IssuedOnWarning> warnings) {

    public static DocumentCheckResponse of(DocumentCheckServiceRequest saved, List<IssuedOnWarning> warnings) {
        return new DocumentCheckResponse(saved.requirementId(), saved.stage(), saved.targetKey().value(),
            saved.state(), saved.issuedOn(), warnings);
    }
}
