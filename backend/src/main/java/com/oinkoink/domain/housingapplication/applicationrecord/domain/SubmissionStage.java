package com.oinkoink.domain.housingapplication.applicationrecord.domain;

/** 서류 제출 단계(명세 B5·B6, {@code document_submission_fact.stage}). 5.2에서 FE는 REVIEW만 보낸다. */
public enum SubmissionStage {
    APPLY,
    REVIEW,
    CONTRACT,
    AFTER_HOUSING
}
