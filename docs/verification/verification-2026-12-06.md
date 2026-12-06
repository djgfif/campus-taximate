# 2026-12-06 검증 기록 (제출 직전 재검증)

제출용 문서 정리 브랜치(`docs/submission-cleanup`)에서 실제로 실행한 검증을 기록한다. 코드는 `main`의 `9a3cc5e`와 같고, 이 브랜치는 문서만 바꾼다.

| 대상 | 결과 |
|---|---|
| 매칭 엔진 (`mvn -B clean verify`) | **77개** 통과. 실패·오류·건너뜀 0 |
| 서버 (`mvn -B clean verify`) | **595개** 실행, 실패·오류 0. MySQL 전용 테스트 133개는 이 PC에 검증용 MySQL을 연결하지 않아 건너뜀 → MySQL 8.4 검사는 이 브랜치 PR의 CI에서 확인 |
| 프런트 (`npm ci`, `npm run lint`, `npm test`, `npm run build`) | lint 통과, 24개 파일 **206개** 통과, 빌드 성공 |
| E2E (`CI=1 TAXIMATE_E2E_PORT=8091 TAXIMATE_E2E_CHROME=1 npx playwright test`) | 연속 2회 모두 **8개 통과, 2개 건너뜀**(PC 전용 검사, 설계상 제외). 52.8초·55.0초 |
| 실험 도구 (`python -m unittest discover -s experiments/tests`) | 101개 실행, 84개 통과, 14개 건너뜀, **3개 오류(환경 문제)**. 아래 참고 |

- **실험 도구 오류 3개는 이 PC의 실행 환경 문제다.** `test_quote_bias`는 `duckdb`가, `test_to_campus`의 1개는 `pyproj`가 설치되지 않아 불러오지 못했고, `test_sex_split`의 1개는 비공개 원본 캐시(`experiments/.cache/c13/enrollment.raw`)가 없어 실패했다. 건너뜀 14개도 로컬 캐시·선택 패키지가 없는 경우다. `experiments/` 코드는 [12/02 검증](verification-2026-12-02.md)(118개 실행, 통과·건너뜀 2) 뒤로 바뀌지 않았으므로 실험 도구 기준선은 12/02 값을 유지한다.
- **테스트 기준선:** 12/02의 **1,004건**(`77 + 595 + 206 + 8 + 118`)을 그대로 쓴다. 오늘 재실행에서 엔진·서버·프런트·E2E 수는 12/02와 같다.
- **실행 환경:** Windows 11, JDK 21(Temurin 21.0.8), Maven 3.9.6, Node(`.nvmrc`), Python 3.13, 설치된 Chrome으로 Playwright 실행. E2E는 시연 프로필(`demo`) 서버 JAR로 돈다.
