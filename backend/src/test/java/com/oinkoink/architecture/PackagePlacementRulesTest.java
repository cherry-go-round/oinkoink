package com.oinkoink.architecture;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import org.springframework.web.bind.annotation.ResponseStatus;

import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchCondition;
import com.tngtech.archunit.lang.ArchRule;
import com.tngtech.archunit.lang.ConditionEvents;
import com.tngtech.archunit.lang.SimpleConditionEvent;

/**
 * 계층 안의 하위 패키지와 타입 이름 규칙. 규칙의 원본은 backend/AGENTS.md "패키지 배치"다.
 *
 * <p>제품 코드의 모든 업무 모듈을 검사한다. 패키지는 모듈·영역 와일드카드({@code domain.*.*.application})로 지정하므로
 * 새 모듈과 새 영역도 목록 없이 걸린다. 타입 이름의 접미사로 대상을 고르므로 접미사가 없는 타입은 검사하지 못한다. 대상이 하나도 없는
 * 규칙은 실패한다. 기존 위반은 동결하지 않고 코드를 옮겨서 없앤다.
 */
@AnalyzeClasses(packages = "com.oinkoink", importOptions = ImportOption.DoNotIncludeTests.class)
@SuppressWarnings("unused") // ArchUnit이 @ArchTest 선언을 리플렉션으로 실행한다.
class PackagePlacementRulesTest {

    private static final String BUSINESS_MODULES = "com.oinkoink.domain";
    private static final String APPLICATION = BUSINESS_MODULES + ".*.*.application";
    private static final String PRESENTATION = BUSINESS_MODULES + ".*.*.presentation";
    private static final String OPEN_API_ANNOTATIONS = "io.swagger..";
    private static final String QUERY_CONTRACT_SUFFIX = "QueryRepository";

    /** 모듈 바로 아래에는 영역만 둔다. 모듈 루트나 영역 루트에 놓인 타입, 네 계층이 아닌 패키지가 여기에 걸린다. */
    @ArchTest
    static final ArchRule BUSINESS_CLASSES_RESIDE_IN_A_LAYER_OF_AN_AREA = classes()
        .that().resideInAPackage(BUSINESS_MODULES + "..")
        .should().resideInAnyPackage(
            PRESENTATION + "..",
            APPLICATION + "..",
            BUSINESS_MODULES + ".*.*.domain..",
            BUSINESS_MODULES + ".*.*.infrastructure..");

    /** 응답 필드의 문서 애너테이션도 여기에 걸린다. 응답 타입은 application에 있기 때문이다. */
    @ArchTest
    static final ArchRule OPEN_API_ANNOTATIONS_ARE_USED_ONLY_IN_PRESENTATION = noClasses()
        .that().resideInAPackage(BUSINESS_MODULES + "..")
        .and().resideOutsideOfPackage(PRESENTATION + "..")
        .should().dependOnClassesThat().resideInAPackage(OPEN_API_ANNOTATIONS);

    /** 응답 본문은 서비스가 돌려준 application의 결과 DTO다. presentation에 응답 타입을 따로 두지 않는다. */
    @ArchTest
    static final ArchRule PRESENTATION_HAS_NO_RESPONSE_TYPES = noClasses()
        .that().resideInAPackage(PRESENTATION + "..")
        .should().haveSimpleNameEndingWith("Response");

    @ArchTest
    static final ArchRule APPLICATION_RESPONSES_RESIDE_IN_DTO_RESPONSE = classes()
        .that().resideInAPackage(APPLICATION + "..")
        .and().haveSimpleNameEndingWith("Response")
        .should().resideInAnyPackage(APPLICATION + ".dto.response", APPLICATION + ".*.dto.response");

    @ArchTest
    static final ArchRule APPLICATION_EXCEPTIONS_RESIDE_IN_EXCEPTION = classes()
        .that().resideInAPackage(APPLICATION + "..")
        .and().haveSimpleNameEndingWith("Exception")
        .should().resideInAnyPackage(APPLICATION + ".exception", APPLICATION + ".*.exception");

    /** HTTP 요청 DTO와 이름으로 구분하도록 서비스 입력은 모두 ServiceRequest로 끝난다. */
    @ArchTest
    static final ArchRule APPLICATION_REQUESTS_ARE_SERVICE_REQUESTS_IN_DTO_REQUEST = classes()
        .that().resideInAPackage(APPLICATION + "..")
        .and().haveSimpleNameEndingWith("Request")
        .should().haveSimpleNameEndingWith("ServiceRequest")
        .andShould().resideInAnyPackage(APPLICATION + ".dto.request", APPLICATION + ".*.dto.request");

    @ArchTest
    static final ArchRule QUERY_CONTRACTS_RESIDE_IN_APPLICATION_OR_USE_CASE = classes()
        .that().resideInAPackage(BUSINESS_MODULES + "..")
        .and().areInterfaces()
        .and().haveSimpleNameEndingWith(QUERY_CONTRACT_SUFFIX)
        .should().resideInAnyPackage(APPLICATION, APPLICATION + ".*");

    @ArchTest
    static final ArchRule QUERY_REPOSITORIES_IMPLEMENT_A_QUERY_CONTRACT_IN_INFRASTRUCTURE = classes()
        .that().resideInAPackage(BUSINESS_MODULES + "..")
        .and().areNotInterfaces()
        .and().haveSimpleNameEndingWith(QUERY_CONTRACT_SUFFIX)
        .should().resideInAPackage(BUSINESS_MODULES + ".*.*.infrastructure..")
        .andShould(implementAQueryContract());

    /** Controller 안에 선언한 요청 record도 presentation 루트에 속하므로 여기에 걸린다. */
    @ArchTest
    static final ArchRule PRESENTATION_REQUESTS_RESIDE_IN_DTO = classes()
        .that().resideInAPackage(PRESENTATION + "..")
        .and().haveSimpleNameEndingWith("Request")
        .should().resideInAnyPackage(PRESENTATION + ".dto", PRESENTATION + ".*.dto");

    @ArchTest
    static final ArchRule HTTP_CONTRACTS_AND_EXAMPLES_RESIDE_IN_API = classes()
        .that().resideInAPackage(PRESENTATION + "..")
        .and().haveNameMatching(".*(Api|Examples)")
        .should().resideInAnyPackage(PRESENTATION + ".api", PRESENTATION + ".*.api");

    /** 업무 묶음 안에서도 문서 애너테이션은 api와 dto에만 둔다. */
    @ArchTest
    static final ArchRule PRESENTATION_IMPLEMENTATIONS_DO_NOT_USE_OPEN_API_ANNOTATIONS = noClasses()
        .that().resideInAPackage(PRESENTATION + "..")
        .and().resideOutsideOfPackages(
            PRESENTATION + ".api", PRESENTATION + ".dto",
            PRESENTATION + ".*.api", PRESENTATION + ".*.dto")
        .should().dependOnClassesThat().resideInAPackage(OPEN_API_ANNOTATIONS);

    /** 클래스와 메서드 어디에 붙여도 걸린다. 200이 아닌 응답은 ResponseEntity로 지정한다. */
    @ArchTest
    static final ArchRule RESPONSE_STATUS_ANNOTATION_IS_NOT_USED = noClasses()
        .that().resideInAPackage(BUSINESS_MODULES + "..")
        .should().dependOnClassesThat().belongToAnyOf(ResponseStatus.class);

    /** 구현하는 조회 계약은 다른 모듈의 것이어도 된다. 앞 순서 모듈이 정의한 계약을 뒤 모듈이 구현할 수 있다. */
    private static ArchCondition<JavaClass> implementAQueryContract() {
        return new ArchCondition<>("implement a *" + QUERY_CONTRACT_SUFFIX + " interface of an application package") {
            @Override
            public void check(JavaClass repository, ConditionEvents events) {
                boolean implementsContract = repository.getAllRawInterfaces().stream()
                    .anyMatch(PackagePlacementRulesTest::isQueryContract);
                if (!implementsContract) {
                    events.add(SimpleConditionEvent.violated(repository,
                        repository.getName() + " does not implement a *" + QUERY_CONTRACT_SUFFIX
                            + " interface of an application package"));
                }
            }
        };
    }

    private static boolean isQueryContract(JavaClass type) {
        return type.getSimpleName().endsWith(QUERY_CONTRACT_SUFFIX)
            && type.getPackageName().matches("com\\.oinkoink\\.domain\\.[^.]+\\.[^.]+\\.application(\\.[^.]+)?");
    }
}
