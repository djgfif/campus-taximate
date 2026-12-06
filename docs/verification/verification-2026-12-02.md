# 2026-12-02 검증 기록 (상용 화면 정리 · 정산 표기 통일 · E2E 안정화 뒤 재검증)

`main` 브랜치에서 학생용 시연 UI 제거(`44da6c1`), 혼자 요금 비율 문구·1원 단위 `shareCap` 반올림 통일(`27b6536`), Playwright E2E 상태 동기화 보강 뒤 실제로 실행한 검증을 기록한다.

| 대상 | 결과 |
|---|---|
| 매칭 엔진·서버 (`mvnw -B verify`, CI MySQL 8.4.3 포함) | 엔진 77개, 서버 595개 통과. 실패·오류·건너뜀 0 (`27b6536` CI 기준 및 동일 코드) |
| 프런트 (`npm run lint`, `npx vitest run`, `npm run build`) | lint 통과, 24개 파일 **206개** 통과(학생용 시연 UI 제거로 기존 207개에서 1건 감소), 빌드 성공 |
| E2E (`CI=1 TAXIMATE_E2E_PORT=8091 TAXIMATE_E2E_CHROME=1 npx playwright test`) | 연속 2회 실행 모두 **8개 통과, 2개 건너뜀**. 건너뜀은 SPA 경로·10개 해상도 검사를 PC 프로젝트에서만 돌리도록 한 설계(`ui-quality.spec.js`)이며 PC에서 통과 |
| 실험 도구 (`experiments`) | 118개 실행, 통과(건너뜀 2) — [11/28 검증 기록](verification-2026-11-28.md)과 코드 변경 없음 |

- **총계:** 1,004건 통과 (`77 + 595 + 206 + 8 + 118`, 핵심 자동 테스트 `77 + 595 + 206 = 878건`).
- **로컬 실행 환경:** Windows 11, JDK 21(`ms-21.0.9`), Chrome Playwright, E2E는 시연 프로필(`demo`) 서버 JAR로 실행.
- **최종 CI 확인:** 수정 커밋 푸시 뒤 GitHub Actions 4개 작업(`matching-engine`, `server`, `frontend`, `e2e`) 통과 여부로 최종 확정한다.
