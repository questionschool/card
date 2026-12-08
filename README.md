# 모두의 질문 카드

GitHub Pages에서 동작하는 정적 카드 모음입니다. CNAME: card.questionschool.net.

- [일생동사 카드](https://card.questionschool.net/verb/) (`verb/`)의 주제는 ‘日生動詞 : 빛나는 삶을 위한 움직임’입니다. 64개의 동사와 128개의 질문을 탐색합니다. 카드의 연필로 개인 질문을 고칠 수 있고, 페이지 하단에서 관리자로 로그인하면 전체 방문자의 기본 질문을 바꿀 수 있습니다.
- `oneword.html`: 올해의 한 단어. 이름·별칭 입장, 2026·2027 단어 기록, 공개 목록과 하트 지지.
- `oneword/`: 올해의 한 단어 정적 자산과 공유 썸네일.
- `backend/oneword/`: 구글 시트 DB용 Apps Script 코드와 운영 안내.
- `value.html`: 기존 오늘의 가치카드. 기존 파일과 이미지를 유지합니다.
- `work/index.html`: 일터 경험 나눔 15개 질문.
- `school/index.html`: 학교생활 나눔 15개 질문.
- `experience/`: 두 모드의 공용 JavaScript, CSS, 삽화, 모드별 공유 썸네일과 QR 이미지.

모든 앱은 ChatGPT 로그인·구독 없이 HTML/CSS/JavaScript로 실행됩니다. 올해의 한 단어 기록은 Google Apps Script API를 사용합니다. 일생동사 카드는 공통 질문과 관리자 인증에 Sites Worker 및 D1을 사용합니다. 개인 질문과 답변은 해당 브라우저에 보관합니다.
처음 보이는 카드를 1장으로 계산하며, 각 모드의 15번 질문은 첫 세 장에서 제외하고 네 번째부터 뽑을 수 있습니다.

로컬 확인: `python3 -m http.server 4173`.
검증: `node --check experience/app.js`, `node --test tests/draw-order.test.cjs`.
QR 이미지는 `/work/`, `/school/`의 독립 도메인 주소로 연결됩니다.


### 일생동사 카드의 공통 질문

서버 소스는 `backend/verb/worker.mjs`, 데이터베이스 스키마는 `backend/verb/schema.sql`에 있습니다. 서버 배포에는 D1 바인딩 `DB`와 비밀 환경 변수 `VERB_ADMIN_PASSWORD`가 필요합니다. 관리자가 저장하면 각 질문의 버전이 올라가며, 동시에 편집한 같은 질문에는 충돌 메시지가 표시됩니다. 개인 편집 창의 ‘기본 질문으로 되돌리기’는 관리자가 마지막으로 저장한 문장을 복원합니다.
