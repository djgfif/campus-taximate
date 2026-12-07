# 택시메이트 프론트엔드 v4

기존 `frontend/`를 갈아엎는 재설계 버전입니다. 설계 기준은 [docs/03-design/frontend-redesign.md](../docs/03-design/frontend-redesign.md)입니다.
기존 화면과 빌드 출력을 공유하지 않으므로 `main`의 시연에는 영향이 없습니다.

## 실행

백엔드(시연 모드)를 먼저 띄웁니다.

```powershell
docker compose up -d --build
```

그다음 v4 개발 서버를 띄웁니다. `/api`는 `localhost:8080`으로 프록시됩니다.

```powershell
cd frontend-v4; npm install; npm run dev
```

http://localhost:5174 에서 시연 계정 버튼으로 로그인합니다. 시연 도구는 `Shift+D`로 엽니다.

| 명령 | 하는 일 |
|---|---|
| `npm run dev` | 개발 서버 (5174) |
| `npm run build` | 타입 검사 + 빌드 (`dist/`) |
| `npm run lint` | oxlint |
| `npm test` | vitest |
| `npm run gen:api` | `docs/openapi.json`에서 `src/api/schema.d.ts` 다시 생성 |

## 스택

React 19 · TypeScript · Vite · Tailwind CSS v4 · shadcn/ui(Base UI) · TanStack Query · React Router 7

## 구조

```
src/
├─ app/                 router.tsx(주소), RootLayout.tsx(탭바·라이브 바·배너), guards.tsx
├─ routes/              화면 (주소와 1:1)
├─ domain/trip.ts       서버 상태 → 사용자 단계(IDLE·MATCHING·BOARDING·RIDING·SETTLING·DONE)와 지금 할 일
├─ api/                 http.ts(요청·오류), endpoints.ts, types.ts, schema.d.ts(생성 파일)
├─ lib/                 query.ts(서버 상태), server-events.ts(SSE → 쿼리 갱신), format.ts
├─ components/overlay/  오버레이 체계: ConfirmDialog · BottomSheet · ModelessSheet · SidePanel · Toggletip · Banner · toast
├─ components/app/      PageHeader · EmptyState 등 앱 공통
├─ components/ui/       shadcn/ui 생성 부품
└─ demo/                시연 도구 (config.demo일 때만 불러옴)
```

## 규칙

- 글자 크기는 `text-xs`(12)·`sm`(14)·`base`(16)·`lg`(18)·`xl`(22)·`2xl`(28) 여섯 개만 씁니다.
- 겹침 순서는 `z-(--z-modal)`처럼 `index.css`의 `--z-*` 토큰만 씁니다.
- 창 종류는 "뒤 화면을 막아야 하나 / 되돌릴 수 있나"로 고릅니다. 돈이 움직이면 `ConfirmDialog`입니다.
- 오버레이는 `useOverlayParam`으로 주소와 맞춰 뒤로 가기로 닫히게 합니다.
- 화면마다 핵심 숫자 하나와 주 버튼 하나만 둡니다. 규칙 설명은 본문 대신 `Toggletip`에 둡니다.
