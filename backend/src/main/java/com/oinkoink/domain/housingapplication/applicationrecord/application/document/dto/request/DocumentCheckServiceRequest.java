package com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.request;

import java.time.LocalDate;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentCheckState;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentTargetKey;

/**
 * 서류 체크 한 항목의 저장 입력.
 *
 * @param requirementId 서류 요건의 공고 쪽 id({@code source_doc_requirement_id}). 재추출에도 유지된다
 * @param issuedOn 실제 발급일. 모르면 null
 */
public record DocumentCheckServiceRequest(
    String requirementId,
    DocumentStage stage,
    DocumentTargetKey targetKey,
    DocumentCheckState state,
    @Nullable LocalDate issuedOn) {
}
