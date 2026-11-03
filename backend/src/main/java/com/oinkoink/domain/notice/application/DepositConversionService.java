package com.oinkoink.domain.notice.application;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.TreeMap;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.notice.application.DepositConversionResponse.Direction;
import com.oinkoink.domain.notice.application.NoticeQuery.NoticeVersion;
import com.oinkoink.domain.notice.application.NoticeQuery.RentCondition;
import com.oinkoink.domain.notice.domain.DepositConversionCalculator;
import com.oinkoink.domain.notice.domain.DepositConversionCalculator.Base;
import com.oinkoink.domain.notice.domain.DepositConversionCalculator.Step;
import com.oinkoink.domain.notice.domain.DepositConversionRule;

/** 최신 공고의 임대조건과 대상별 규칙을 조합한다. 개인 판정과 저장은 하지 않는다. */
@Service
public class DepositConversionService {

    private final NoticeQuery query;

    public DepositConversionService(NoticeQuery query) {
        this.query = query;
    }

    public DepositConversionResponse getConversion(String noticeId, String rentConditionId) {
        NoticeVersion version = query.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeDetailNotFoundException(noticeId));
        Integer revision = version.ruleRevision();
        if (revision == null) {
            throw new RentConditionNotFoundException(rentConditionId);
        }
        long versionId = version.noticeVersionId();
        RentCondition row = query.findRentConditions(versionId, revision).stream()
            .filter(rent -> rent.rentConditionId().equals(rentConditionId)).findFirst()
            .orElseThrow(() -> new RentConditionNotFoundException(rentConditionId));
        Long deposit = row.amounts().deposit();
        Long monthlyRent = row.amounts().monthlyRent();
        Base base = deposit == null || monthlyRent == null ? null : new Base(deposit, monthlyRent);
        if (!"PRESENT".equals(row.amounts().valueStatus()) || base == null) {
            return response(version, row, "NO_BASE_AMOUNT", null, List.of(), List.of());
        }
        List<DepositConversionRule> rules = query.findConversionRules(versionId, revision).stream()
            .filter(rule -> matchesTarget(rule, version, row)).toList();
        if (rules.isEmpty()) {
            return response(version, row, "NO_RULE", base, List.of(), List.of());
        }
        List<Direction> directions = new ArrayList<>();
        TreeMap<Long, Step> steps = new TreeMap<>();
        steps.put(base.deposit(), new Step(base.deposit(), base.monthlyRent()));
        try {
            for (String direction : rules.stream().map(DepositConversionRule::direction).distinct().sorted().toList()) {
                List<DepositConversionRule> candidates = rules.stream()
                    .filter(rule -> direction.equals(rule.direction()))
                    .filter(rule -> "ALL".equals(rule.appliesIfKey())
                        || row.appliesIfKey().equals(rule.appliesIfKey()))
                    .sorted(Comparator.comparingInt((DepositConversionRule rule) -> priority(rule, row)).reversed())
                    .toList();
                if (candidates.isEmpty() || candidates.size() > 1
                    && priority(candidates.get(0), row) == priority(candidates.get(1), row)) {
                    throw new IllegalArgumentException("대상 규칙을 하나로 확정할 수 없음");
                }
                DepositConversionRule rule = candidates.getFirst();
                for (Step step : DepositConversionCalculator.calculateSteps(base, rule,
                    row.amounts().maxConversionDeposit())) {
                    steps.put(step.deposit(), step);
                }
                directions.add(toDirection(row, rule));
            }
        } catch (IllegalArgumentException exception) {
            return response(version, row, "RULE_INCOMPLETE", base, List.of(), List.of());
        }
        return response(version, row, "AVAILABLE", base, directions, List.copyOf(steps.values()));
    }

    /** 계산기가 필수값과 절사 기준을 검증한 뒤 응답을 조립한다. */
    private static Direction toDirection(RentCondition row, DepositConversionRule rule) {
        DepositConversionRule.Limit limit = Objects.requireNonNull(rule.limit());
        Long endpoint = row.amounts().maxConversionDeposit();
        Number limitValue = "TABLE".equals(limit.kind()) && endpoint != null ? endpoint
            : new BigDecimal(limit.value());
        return new Direction(rule.conversionRuleId(), rule.direction(), Objects.requireNonNull(rule.annualRate()),
            Objects.requireNonNull(rule.stepAmount()), new DepositConversionResponse.Limit(limit.kind(), limitValue),
            rule.rentFloor(), rule.restricted(), rule.formulaText(), rule.rounding(),
            (int)rule.evidenceClauseIds().stream().distinct().count());
    }

    private static boolean matchesTarget(DepositConversionRule rule, NoticeVersion version, RentCondition row) {
        return switch (rule.targetKind()) {
            case "NOTICE" -> rule.targetRef().equals(version.sourceNoticeVersionId());
            case "RECRUIT_UNIT" -> rule.targetRef().equals(row.attachment().recruitUnitId());
            case "HOUSE_TYPE" -> rule.targetRef().equals(row.attachment().houseType());
            default -> false;
        };
    }

    /** 행의 대상 조건 일치를 먼저, 이어 주택형·모집단위·공고 순으로 선택한다. 동순위는 계산하지 않는다. */
    private static int priority(DepositConversionRule rule, RentCondition row) {
        int condition = !"ALL".equals(rule.appliesIfKey()) && row.appliesIfKey().equals(rule.appliesIfKey()) ? 10 : 0;
        return condition + switch (rule.targetKind()) {
            case "HOUSE_TYPE" -> 3;
            case "RECRUIT_UNIT" -> 2;
            default -> 1;
        };
    }

    private static DepositConversionResponse response(NoticeVersion version, RentCondition row, String state,
        @Nullable Base base, List<Direction> directions, List<Step> steps) {
        return new DepositConversionResponse(row.rentConditionId(), row.attachment().houseType(),
            version.noticeDate(), state, base, directions, steps);
    }
}
