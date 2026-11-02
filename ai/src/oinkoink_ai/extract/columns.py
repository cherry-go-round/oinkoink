"""조건식에 쓸 사용자·세대원 컬럼 후보(임시). U1 컬럼 목록이 정해지면 이 파일만 바꾼다.

222 샘플 README의 임시 컬럼과 PoC 154 목록(USR-01 온보딩 항목 기준)을 합쳤다.
모두 사실값이다. 청년·신혼 같은 신청자 유형은 컬럼으로 두지 않고 생년월일·혼인일 등으로 쓴다
(통합 요구사항 명세서 3.1, 결정 36).
"""

# 이름 → 뜻. 값 목록이 있는 컬럼은 뜻에 대문자 코드로 적는다
USER_COLUMNS: dict[str, str] = {
    "birth_date": "생년월일(날짜)",
    "residence_sido": "거주 시·도",
    "residence_sigungu": "거주 시·군·구(예: '경기도 의정부시')",
    "residence_start_date": "현 거주 시·군·구 전입일(날짜)",
    "income_base_sido": "소득 기준 지역 시·도",
    "income_base_sigungu": "소득 기준 지역 시·군·구",
    "family_type": "가족 형태(COUPLE·ENGAGED·SINGLE_PARENT·SINGLE)",
    "is_married": "혼인 중 여부",
    "marriage_date": "혼인신고일(예비부부는 예정일, 날짜)",
    "dual_income": "맞벌이 여부",
    "study_work_status": "학업·취업 상태(UNIVERSITY·GRADUATE·JOB_SEEKER·EMPLOYED·NONE)",
    "school_sido": "재학 학교 소재 시·도",
    "school_sigungu": "재학 학교 소재 시·군·구",
    "graduation_or_dropout_date": "최종 졸업·중퇴일(날짜)",
    "has_children": "자녀 유무",
    "is_householder": "세대주 여부",
    "owns_house_self": "본인 명의 주택 소유",
    "monthly_income": "본인 월평균소득(세전, 원)",
    "total_asset": "본인 총자산(원)",
    "car_value": "본인 자동차가액(원)",
    "is_basic_livelihood": "생계·의료·주거급여 수급자 여부",
    "is_housing_benefit": "주거급여 수급자 여부",
    "is_education_benefit": "교육급여 수급자 여부",
    "is_near_poverty": "차상위계층 여부",
    "single_parent_certified": "본인 이름의 한부모가족 증명 발급 가능",
    "is_disabled": "본인 등록 장애인 여부",
    "subscription_payment_count": "청약통장 납입 인정 회차",
}

MEMBER_COLUMNS: dict[str, str] = {
    "relation": "본인과의 관계(SELF·SPOUSE·PARENT·STEP_PARENT·CHILD·HOUSEHOLD_MEMBER·OTHER)",
    "birth_date": "생년월일(날짜)",
    "alive": "생존 여부",
    "same_registry": "본인과 같은 주민등록표에 등재",
    "parents_divorced": "부모가 이혼했는지(부모 구성원에만)",
    "lived_with_before_split": "세대 분리 직전 본인과 함께 살았는지",
    "monthly_income": "월평균소득(원)",
    "total_asset": "총자산(원)",
    "car_value": "자동차가액(원)",
    "owns_house": "주택 소유",
    "is_householder": "세대주 여부",
    "is_basic_livelihood": "생계·의료·주거급여 수급자 여부",
    "is_housing_benefit": "주거급여 수급자 여부",
    "is_education_benefit": "교육급여 수급자 여부",
    "is_near_poverty": "차상위계층 여부",
    "single_parent_certified": "한부모가족 증명 발급 가능",
    "is_disabled": "등록 장애인 여부",
}

# 파생값 {"derived": …, "scope": 세대범위}
DERIVED_VALUES: dict[str, str] = {
    "household_size": "세대범위에 든 사람 수(본인 포함)",
}
