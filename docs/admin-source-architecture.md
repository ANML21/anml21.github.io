# 관리자 소스 구조 — 5단계

> **Historical design record:** this document describes its original phase, not the current deployment procedure. For v26 and later, follow the [current README release checklist](../README.md#v26-이후-운영-승인-체크리스트). A pinned CODE_RELEASE_SHA and isolated preview origin are mandatory; do not unset the SHA or disable isolation as a rollback. Roll back only to a compatible known-good Worker and approved release.

## 설계 원칙

기능, 이벤트 등록 순서, 공유 상태, 인증 및 저장 규약을 변경하지 않고 소스 파일의 책임을 분리한다. 기존 약 405,000자 JavaScript 본문은 번호 순서대로 결합하면 이전 실행 스크립트와 동일하다. 기존 23개 style 블록은 원래 cascade 순서대로 CSS 원본 네 개에 분리한다. admin.html은 약 516,000자에서 약 36,000자로 감소한다.

이번 분리는 소스 수준의 모듈화다. 각 JS 원본은 독립적으로 구문 분석 가능하지만, 런타임에서는 이전과 같은 하나의 비공개 스코프에 조립된다. 기능 간 공유 상태와 의존성의 제거, ES 모듈 import/export 및 지연 로딩까지 완료된 것으로 간주하지 않는다. 이 방식은 기존 기능의 회귀 위험과 초기화 순서 변경을 최소화한다.

## 파일별 역할

| 소스 파일 (admin-src/js/) | 책임 |
|---|---|
| 01-core.js | 공통 상태, UI 유틸리티, 입력·알림·인증 연결 기초 |
| 02-data-and-storage.js | 공통 데이터 검증, 조회 및 저장 관련 함수 |
| 03-publications.js | 논문 목록·편집·저장 |
| 04-professor.js | PI 프로필 및 경력 |
| 05-archive.js | 특허·학회 등 연구실적 |
| 06-news-members.js | 뉴스와 구성원 |
| 07-seminars.js | 세미나 및 공통 게시판 상태 |
| 08-lectures.js | 강의 정보 |
| 09-site-pages.js | 연구 분야·기타 공개 페이지 설정 |
| 10-maintenance.js | 유지보수, 검사·변경 이력 및 복원 |
| 11-gallery.js | 갤러리 |
| 12-homepage.js | 메인 페이지와 대표 성과 |
| 13-labels-auth-navigation.js | 메뉴·제목·인증과 편집 네비게이션 |
| 14-editor-ux.js | 편집기 UI 및 작업 안내 |
| 15-draft-storage.js | 탭·계정 단위 미저장 작성 내용 |
| 16-batch-save-recovery.js | 참조 검증, 일괄 저장 및 오류 복구 |
| 17-visual-preview.js | 미리보기·공개 페이지 영역 편집 연결 및 초기화 |

CSS 원본은 admin-src/css/01-base.css, 02-components.css, 03-hierarchy-responsive.css, 04-workflow-responsive.css이다. 번호를 바꾸면 CSS cascade 또는 JavaScript 실행 순서가 달라질 수 있다.

admin-code/bootstrap.js는 독립 실행하는 초기화 오류 대응 스크립트이며 직접 편집할 수 있다. admin-code/admin-app.js 및 admin-code/admin.css는 생성 산출물로 직접 편집하지 않는다. build-admin.cjs는 원본 파일 목록과 순서를 명시하며 외부 패키지 없이 조립한다.

## 수정 및 검증

1. 해당 원본 파일과 필요한 HTML 마크업을 수정한다.
2. node scripts/build-admin.cjs --write 를 실행한다.
3. node scripts/build-admin.cjs, node scripts/check-site.cjs, node scripts/validate-data.cjs 를 실행한다.
4. 생성 파일을 포함해 검토용 브랜치에 커밋한다. 전체 자동 검사(브라우저 및 Worker 검증 포함)를 통과한 후 병합한다.
5. 대표 연구 성과의 공통 포맷터를 수정할 때는 index.html을 기준으로 node scripts/check-site.cjs --sync-featured-metadata 를 실행한다.
6. 공통 검증 계약을 수정할 때는 admin-src/js/02-data-and-storage.js 및 16-batch-save-recovery.js의 해당 계약을 갱신하고 Worker와 공개 페이지의 사본도 동기화한 후 조립한다.

## 배포

4단계가 적용되지 않은 경우 두 Worker에 v24 auth-worker.js를 먼저 배포한다. 인증·미리보기 Worker의 CODE_RELEASE_SHA를 검증 완료된 동일 커밋으로 지정한다. 기존 PREVIEW_ISOLATION 및 인증 비밀 설정은 유지한다. 미리보기 Worker에는 인증 비밀을 넣지 않는다. 외부 관리자 코드 경로는 승인된 SHA로 재작성되고 CSP에 의해 승인된 경로만 실행된다. 변경된 소스나 배포 산출물은 승인 SHA를 변경하기 전에는 운영 관리자 코드에 반영되지 않는다.

5단계의 모듈화된 관리자 페이지는 CODE_RELEASE_SHA 미설정 상태에서는 의도적으로 실행되지 않는다. 공개 GitHub Pages의 admin.html에서는 인증 Worker로 연결하는 부트스트랩만 허용한다. 운영 확인 시 기존 탭의 작성 내용을 먼저 저장하거나 백업하고 새로고침한다. 로그인, 저장, 복원, 미저장 작성 내용, 영역 편집 및 모바일 미리보기를 확인한다.

문제가 있으면 두 Worker의 CODE_RELEASE_SHA를 이전 정상 커밋으로 복원한다. Worker와 코드의 호환성을 확인하고 필요할 때만 이전 Worker 코드로 되돌린다. 콘텐츠 데이터는 이 롤백으로 덮어쓰지 않는다.
