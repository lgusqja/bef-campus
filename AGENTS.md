# AI 코딩 도구를 위한 규칙

이 저장소는 네 명이 역할을 나눠 동시에 작업한다. 이 파일을 읽는 AI 도구는 아래 규칙을 지킨다. 사람용 설명은 [TEAM.md](TEAM.md)에 있다.

## 0. 가장 먼저 할 일

작업을 시작하기 전에 사용자에게 **"어느 역할로 작업하시나요? (A 커뮤니티 / B 지도 / C 관리자와 서버 / D 화면과 음성 비서)"** 라고 묻는다. 사용자가 이미 역할을 말했다면 묻지 않는다. 그 역할의 범위 밖 파일은 고치지 않는다.

## 1. 역할별로 고쳐도 되는 곳

| 역할 | 고쳐도 되는 파일 | `public/js/app.js`에서 고쳐도 되는 구역 |
|---|---|---|
| A 커뮤니티 | `public/js/matchcore.js`, `public/js/cert.js` | `홈`, `함께: 학교 행사에 같이 가기`, `매칭`, `프로필` |
| B 지도 | `public/js/map.js`, `public/js/indoor.js`, `public/js/access.js`, `public/3d/**`, `public/data/**`, `api/campus.js`, `api/facilities.js` | `지도`, `실시간 위치 따라가기`(음성 입력 포함), `카메라 눈`, `배리어 제보`, `3D`, `SOS` |
| C 관리자와 서버 | `public/admin.html`, `public/js/admin.js`, `api/ai.js`, `api/auth.js`, `api/db.js`, `api/_store.js`, `api/_util.js`, `server.mjs`, `vercel.json`, `package.json`, `.env.example`, `tests/**` | `로그인` |
| D 화면과 음성 비서 | `public/css/bef.css`, `public/index.html`, `public/js/rag.js`, `public/js/kb.js`, `public/privacy.html`, `public/404.html`, `README.md` | `공통: …` 두 구역, `통합 음성 비서 "베프"`, `지원: RAG 챗봇 · 빠른 신청`, `설정, 단축키, 실시간 반영` |

`app.js`의 구역은 `/* ================= 제목 ================= */` 또는 `/* ---------- 제목 ---------- */` 주석에서 다음 같은 주석 전까지다.

## 2. 하지 말 것

- 자기 역할 밖의 파일이나 `app.js` 구역을 고치지 않는다. 꼭 필요하면 고치지 말고, 무엇을 왜 바꿔야 하는지 사용자에게 알려 그 역할 담당에게 전달하게 한다.
- `public/js/core.js`는 함께 쓰는 파일이다. `DB`는 C, 음성·AI 호출은 D만 고친다. 다른 역할은 읽고 호출만 한다.
- `public/index.html`의 `id` 속성을 지우거나 이름을 바꾸지 않는다. 자바스크립트가 `id`로 요소를 찾는다.
- `public/css/bef.css`의 기존 규칙을 고치지 않는다(D 제외). 새 스타일이 필요하면 파일 맨 아래에 `/* 역할 B: … */` 같은 주석을 달고 추가한다.
- `public/js/seed.js`의 `SEED_VERSION`을 올리지 않는다. 모든 사용자의 데이터가 초기화된다.
- 저장 데이터(`matches`, `meetups`, `supports`, `reports`, `closures`, `sos`, `helpers`)의 기존 필드 이름을 바꾸거나 지우지 않는다. 필드 추가만 한다. 도움 진행 단계 `open → matched → schedule → progress → ended → done` 의 순서와 이름을 바꾸지 않는다.
- API 키, 토큰, 비밀번호, `.env` 내용을 코드, 커밋, 문서, 로그에 넣지 않는다. 키가 필요하면 환경변수(`process.env`)로 읽는다.
- 지어낸 정보를 넣지 않는다. 건물 접근성, 엘리베이터, 공사, 행사 일정, 학교 제도, 사람 이름과 연락처는 사용자가 준 확인된 내용만 넣고 출처를 주석으로 남긴다. 예시 데이터나 가짜 학생을 만들어 넣지 않는다.
- 화면에 긴 설명 문단을 넣지 않는다. 제목, 아이콘, 칩, 숫자, 버튼 이름으로 읽히게 한다.
- 새 라이브러리나 빌드 도구를 추가하지 않는다. 이 프로젝트는 의존성 없이 돈다.
- `main`에 직접 커밋하거나 푸시하지 않는다. `main`은 곧 배포다.

## 3. 작업 순서

1. `git pull origin main`으로 최신을 받는다.
2. `역할/주제` 이름으로 브랜치를 만든다. 예: `b/indoor-links`.
3. 자기 범위 안에서 고친다.
4. `node --check`로 고친 `.js` 파일의 문법을 확인하고 `npm test`를 돌린다.
5. `npm start` 후 http://localhost:3000 에서 고친 화면을 직접 열어 본다.
6. 커밋하고 브랜치를 푸시한 뒤 Pull Request를 만든다. 다른 역할의 파일을 건드렸다면 PR 설명 맨 위에 적는다.

## 4. 코드 모양

- 프레임워크 없는 순수 HTML, CSS, ES 모듈 자바스크립트다. 화면 글은 한국어 해요체다.
- 색은 `bef.css`의 CSS 변수(`--brand`, `--ink`, `--mute`, `--surface`, `--card` 등)만 쓴다. 색 값을 직접 적지 않는다.
- 사용자가 입력한 글을 화면에 넣을 때는 반드시 `esc()`를 거친다.
- 데이터를 바꾸면 `DB.save('키', 값)`으로 저장한다. 저장하면 다른 기기와 관리자 화면에 자동으로 전해진다.
- 버튼은 44px 이상, 키보드로 누를 수 있게, 아이콘만 있는 버튼에는 `aria-label`을 단다.
