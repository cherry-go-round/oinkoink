package com.oinkoink.domain.judgment.assessment.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.judgment.assessment.infrastructure.ReuseKeyCalculator.ReuseKeySource;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.NoticeAnswers;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Person;

/**
 * 재사용 키가 비교 항목마다 달라지고, 매번 바뀌는 칸(request_id·judge_date)과 칸 순서에는 영향을 받지 않는지 본다(-236).
 */
class ReuseKeyCalculatorTest {

    private final ReuseKeyCalculator calculator = new ReuseKeyCalculator();

    @Test
    void keyIsLowercaseSha256() {
        assertThat(calculator.calculate(source(request("r-1", LocalDate.of(2026, 10, 26), facts(2800000)))))
            .matches("^[0-9a-f]{64}$");
    }

    @Test
    void requestIdAndJudgeDateDoNotChangeKey() {
        String first = calculator.calculate(source(request("r-1", LocalDate.of(2026, 10, 26), facts(2800000))));
        String second = calculator.calculate(source(request("r-2", LocalDate.of(2026, 10, 27), facts(2800000))));

        assertThat(second).isEqualTo(first);
    }

    @Test
    void factOrderDoesNotChangeKey() {
        Map<String, Object> reversed = new LinkedHashMap<>();
        reversed.put("is_married", false);
        reversed.put("monthly_income", 2800000);

        String first = calculator.calculate(source(request("r-1", LocalDate.of(2026, 10, 26), facts(2800000))));
        String second = calculator.calculate(source(request("r-1", LocalDate.of(2026, 10, 26), reversed)));

        assertThat(second).isEqualTo(first);
    }

    @Test
    void eachComparedValueChangesKey() {
        JudgmentDetailRequest request = request("r-1", LocalDate.of(2026, 10, 26), facts(2800000));
        String base = calculator.calculate(source(request));

        assertThat(List.of(
            calculator.calculate(new ReuseKeySource(2, 7, "NV-M08-1", 0, "1.5", "0.1.0", request)),
            calculator.calculate(new ReuseKeySource(1, 8, "NV-M08-1", 0, "1.5", "0.1.0", request)),
            calculator.calculate(new ReuseKeySource(1, 7, "NV-M08-2", 0, "1.5", "0.1.0", request)),
            calculator.calculate(new ReuseKeySource(1, 7, "NV-M08-1", 1, "1.5", "0.1.0", request)),
            calculator.calculate(new ReuseKeySource(1, 7, "NV-M08-1", 0, "1.6", "0.1.0", request)),
            calculator.calculate(new ReuseKeySource(1, 7, "NV-M08-1", 0, "1.5", "0.2.0", request)),
            calculator.calculate(source(request("r-1", LocalDate.of(2026, 10, 26), facts(3000000))))))
            .doesNotContain(base)
            .doesNotHaveDuplicates();
    }

    private static ReuseKeySource source(JudgmentDetailRequest request) {
        return new ReuseKeySource(1, 7, "NV-M08-1", 0, "1.5", "0.1.0", request);
    }

    private static Map<String, Object> facts(int monthlyIncome) {
        Map<String, Object> facts = new LinkedHashMap<>();
        facts.put("monthly_income", monthlyIncome);
        facts.put("is_married", false);
        return facts;
    }

    private static JudgmentDetailRequest request(String requestId, LocalDate judgeDate, Map<String, Object> facts) {
        return new JudgmentDetailRequest(requestId, judgeDate, "NV-M08-1", "AT-M08-youth-general", null, List.of(),
            List.of(), Map.of(), NoticeAnswers.empty(), new Person(7, facts, List.of(), List.of(), List.of(), null,
                null),
            null);
    }

}
