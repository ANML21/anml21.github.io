# anml21.github.io

## 운영 및 복구

- 공개 페이지는 GitHub Pages에서 배포하며 관리자 인증은 Cloudflare Worker를 사용합니다. Worker의 실제 운영 버전과 저장소의 `auth-worker.js`를 일치시키세요.
- 관리자 저장·복원은 파일 SHA 및 최신 HEAD 검사를 거칩니다. 충돌 시 자동 덮어쓰지 말고 작성 백업을 먼저 확보하세요.
- 이미지 참조 검사는 일상 관리·운영 상태 확인에 필요하지 않습니다. 시스템 유지보수의 필요시 유지보수에서 미사용 이미지 삭제 또는 일괄 WebP 변환을 할 때만 실행합니다. 이미지 삭제는 관리자 생성 파일 중 참조가 확인되지 않은 후보만 허용합니다. 외부 직접 링크는 저장소 검사로 확인할 수 없으므로 삭제 전에 별도로 확인하세요.
- 홈페이지 편집 권한은 GitHub 저장소 권한을 따릅니다. Write·Maintain은 일반 편집자, Admin은 총괄 관리자입니다. Read·Triage는 편집이 차단됩니다. 후임에게 저장소 권한을 부여하고, 전임 권한을 회수한 뒤 기존 세션으로도 편집이 차단되는지 확인하세요.
- 데이터 및 코드 검사는 GitHub Actions의 Validate website data에서 실행됩니다.

### 검증된 GitHub Pages 배포

저장소 설정의 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 선택하고, Actions의 **Publish verified GitHub Pages**를 `main`에서 한 번 실행합니다. `github-pages` 환경은 `main`의 배포를 허용하도록 설정합니다.

이 워크플로는 `Validate website data`의 검사와 Jekyll 빌드를 재사용합니다. 검사 성공 후 해당 SHA의 빌드 결과를 업로드하고, 배포 직전에 최신 `main` SHA를 다시 확인합니다. 검증 실패 시 현재 공개본을 유지합니다. DOI·OpenAlex·링크 자동 갱신은 데이터 커밋 후 이 워크플로를 호출합니다. 관리자 페이지에서는 GitHub 저장과 Pages 반영을 각각 확인합니다.

Worker 승격은 기존 승인 워크플로에서 확인합니다. Pages 배포의 성공 여부는 **Publish verified GitHub Pages**의 배포 작업에서 확인합니다. 중간에 새 커밋이 반영되거나 실행이 실패한 경우 최신 `main`의 검사 결과를 확인하고 필요하면 워크플로를 다시 실행합니다.

### Google Drive 백업

**주 백업:** GitHub Actions의 Backup website to Google Drive가 매주 일요일 03:15(KST) 공용 계정의 내 드라이브 `ANML21-Backups-GitHub`에 ZIP, main Git bundle, manifest, SHA256SUMS 및 검증 완료 마커를 보관합니다. 2026-12-10 최초 원격 검증 성공 및 실제 Drive 파일을 확인했습니다. 동일 커밋은 다시 내려받아 검증합니다. 신규 또는 기존 백업의 검증 성공 후에만 전용 폴더의 검증 완료 마커·manifest·파일 구성을 확인하여 최근 12개 복구 지점을 남깁니다. 방금 검증한 지점은 반드시 보존하며 불완전·미인식·중복 이름 데이터는 삭제하지 않습니다. 이전 백업은 Drive 휴지통으로 이동하고 전체 휴지통은 비우지 않습니다. 삭제 중 실패는 성공 처리하지 않습니다.

**보조 백업:** Apps Script는 매월 1일 06~07시 KST·최근 3개(변경된 ZIP 기준)로 운영합니다. 주 백업의 최초 검증 성공과 Drive 파일 확인 후 전환했습니다. 기존 `ANML21-Backups` 폴더는 GitHub Actions가 건드리지 않습니다. 기존 백업이 충분히 확인되기 전에는 수동 정리하지 않습니다.

**초기 설정:** [백업 전환 및 최초 인증 안내](docs/primary-drive-backup.md). 연구실 공용 계정의 내 드라이브에 `anml`이라는 Google Drive rclone remote를 만들고 `drive.file` 범위(앱이 만든 파일만)를 사용합니다. 인증 정보는 GitHub repository secret `RCLONE_CONFIG`에만 등록합니다. Drive의 기존 폴더와 다른 Google 문서에 접근하는 전체 Drive 권한은 필요하지 않습니다. 최초 실행은 main에서 수동으로 실행하고 완료 로그 및 실제 파일을 확인합니다. 기존 Apps Script 코드는 저장소에 없으므로 보조 트리거/보존 정책 변경은 별도 작업입니다.

`RCLONE_CONFIG` 및 인증 비밀은 저장소에 넣지 마세요. GitHub Actions의 자동 보존 정리는 전용 주 백업 폴더의 검증된 복구 지점에만 적용하며 기존 Apps Script 폴더는 건드리지 않습니다.

### Google Apps Script ZIP 검증 및 복구 연습

1. 공용 Google Drive에서 최신 ZIP을 내려받고 파일명에 기록된 커밋 식별자를 확인합니다. 기존 백업의 개수와 Apps Script 월간 실행 완료 기록도 확인합니다.
2. 이 저장소의 로컬 사본에서 `python scripts/verify-backup.py "백업파일.zip"`을 실행하면 압축 CRC, 필수 홈페이지 파일, JSON 구조를 검사합니다. Linux/macOS에서는 `python3`를 사용할 수 있습니다.
3. Git 이력이 있는 로컬 저장소에서 `python scripts/verify-backup.py "백업파일.zip" --commit 커밋SHA`를 실행하면 모든 파일의 Git blob SHA와 목록이 해당 커밋과 일치하는지 추가 검사합니다. 커밋은 먼저 로컬 저장소에 가져와야 합니다. 이 검사는 파일을 추출하거나 덮어쓰지 않습니다.
4. 별도 폴더에 ZIP을 풀어 공개 페이지를 확인합니다. 실제 복구가 필요한 경우 현재 main을 먼저 백업하고 정상 커밋/ZIP에서 필요한 파일만 복원 브랜치에 적용하세요.
5. Apps Script ZIP에는 전체 Git 이력, GitHub/Cloudflare/Drive 인증 비밀 및 배포 설정이 포함되지 않습니다. 별도로 보존하세요.

### Git bundle 백업 복원 연습 (운영 main에는 바로 적용하지 않음)

1. Drive의 완료 마커가 있는 백업 폴더에서 website.zip, main-history.bundle, manifest.txt, SHA256SUMS를 함께 내려받습니다.
2. 백업 폴더에서 `sha256sum -c SHA256SUMS`, `unzip -t website.zip`, `git bundle list-heads main-history.bundle`을 실행해 무결성과 manifest 커밋을 확인합니다.
3. 별도 폴더에서 `git clone main-history.bundle ANML21-recovery`를 실행합니다. `git -C ANML21-recovery bundle verify ../main-history.bundle` 및 `git -C ANML21-recovery rev-parse HEAD`를 확인합니다.
4. 복구본에서 `node scripts/validate-data.cjs`, `node scripts/sync-doi.cjs --test`, `node scripts/check-site.cjs`를 실행합니다.
5. 실제 복구 시 현재 main의 백업을 먼저 확보하고, 필요한 파일을 검토용 브랜치에 복원한 뒤 차이를 검토해 적용합니다. 강제 push로 main 이력을 덮어쓰지 마세요.
6. Cloudflare 바인딩, 비밀키, GitHub App 및 Google Drive 인증 정보는 이 공개 저장소 백업에 포함되지 않습니다. 인수인계 문서와 별도 안전한 저장소에서 관리하세요.

### 논문 링크 검증

`scripts/audit-links.mjs`는 기본적으로 보고서만 생성합니다. `--apply`는 검증된 주소에만 적용하되 변경 내용을 검토한 후 커밋하세요. 출판사 차단(403), 요청 제한(429), 일시 오류는 삭제 또는 추정 링크 변경의 근거로 삼지 않습니다. [2026-12-05 검증 기록](docs/link-audit-2026-12-05.md)은 이번 수동 확인으로 교체한 DOI와 출처를 기록합니다.

### 승인된 실행 코드 버전 (Worker v22 이상)

관리자 Worker와 Preview Worker의 `CODE_RELEASE_SHA`를 동일한 검증 완료 커밋의 전체 SHA로 설정하면 실행 코드 배포가 일반 콘텐츠 저장과 분리됩니다. 논문·뉴스·사진 등 콘텐츠 변경은 기존대로 저장하며, 실행 코드 변경 시에만 승인된 SHA를 갱신합니다. 상세 설정, 검증, 롤백 및 GitHub 권한의 한계는 [2단계 보안 운영 문서](docs/security-code-release-phase2.md)를 참고하세요.

### 관리자 소스 구조 (5단계)

- `admin.html`: 화면 마크업과 승인된 CSS/JavaScript 연결만 관리합니다.
- `admin-src/js/`: 기능별 JavaScript 원본 17개. 번호 순서대로 하나의 비공개 실행 스코프에 조립합니다.
- `admin-src/css/`: CSS 원본 4개. 번호 순서대로 결합해 기존 cascade를 보존합니다.
- `admin-code/bootstrap.js`: 독립 초기화/연결 오류 대응 스크립트.
- `admin-code/admin-app.js`, `admin-code/admin.css`: 자동 생성 배포 파일. 직접 수정하지 않습니다.

소스 수정 후 `node scripts/build-admin.cjs --write`로 배포 파일을 갱신하고 `node scripts/build-admin.cjs`, `node scripts/check-site.cjs`, `node scripts/validate-data.cjs`를 실행합니다. 원본과 배포 파일은 함께 커밋해야 합니다. GitHub 자동 검사는 불일치 시 실패합니다. 이 단계 이후 관리자 실행 코드에는 승인된 `CODE_RELEASE_SHA` 설정이 필수입니다.

상세 파일별 역할 및 배포/복구 절차: [관리자 소스 분리 가이드](docs/admin-source-architecture.md).

### 관리자 콘텐츠 보안 정책 (Worker v23 이상)

관리자 HTML은 승인된 커밋에서 읽습니다. v26부터 미설정 또는 잘못된 승인 SHA는 오류로 처리하며 최신 main으로 자동 전환하지 않습니다. 인라인 스크립트의 SHA-256 해시를 각각 허용하며 개수는 제한하지 않습니다. 승인된 커밋을 지정한 경우에만 `admin-code/` 아래 JavaScript 모듈 및 CSS를 허용합니다. Worker가 동일 커밋을 포함한 전용 URL로 변환하고 실제 HTTP CSP를 생성합니다. 임의 외부 스크립트, 일반 same-origin 스크립트, 인라인 이벤트 핸들러 및 eval은 허용하지 않습니다. 원본 HTML의 기존 meta 정책은 정적 원본에만 남겨두며 Worker 응답에서는 제거합니다.

관리자 소스 분리 시 경로 규격 및 검증 방법은 [3단계 CSP 운영 문서](docs/security-admin-csp-phase3.md)를 참고하세요. 로그인·편집·저장·미리보기·작성 백업의 브라우저 검증은 Worker 배포 후 수행하세요.

### 구형 운영 경로 종료 (Worker v26, 7단계)

- 관리자 화면은 v25 이상의 데이터 조회·저장 프로토콜과 이미 전환된 JSON 저장소를 요구합니다. 구형 content.js 데이터 전환 및 브라우저 직접 Git 커밋 경로는 제거했습니다. content.js의 작은 전환 완료 표식과 기존 파일 SHA 구성은 이전 작성 백업과의 호환을 위해 유지합니다.
- v26 Worker에서는 CODE_RELEASE_SHA가 필수이고 관리자/미리보기 origin 분리는 항상 적용됩니다. 기존 PREVIEW_ISOLATION=1 설정은 유지해도 되지만 v26에서는 분리를 끌 수 없습니다. 일반 콘텐츠 저장, 충돌 검사, 이력 복원 및 참조 검사 증명은 그대로 유지됩니다.
- Worker 원본 변경 시 두 Worker에 검증된 최신 호환 코드를 적용하고 동일한 검증 완료 커밋 SHA를 지정합니다. 롤백 시 이전 정상 승인 SHA와 필요한 경우 이전 Worker 코드를 복원합니다. SHA를 비워서 롤백하지 마세요. 과거 단계별 문서의 미설정/격리 해제 방식은 v26 이후 적용하지 않습니다.
- 구형 논문·프로필 데이터, 기존 이미지 변환, 이전 공개 URL 및 작성 백업과의 호환 처리는 유지합니다. 데이터 파일 크기, 업로드, 권한 및 참조 검증 한도는 안전장치이므로 제거하지 않았습니다.

### 자동 검사 및 공급망 보안 (8단계)

- main의 모든 push와 pull request에 Validate website data를 실행합니다. 경로 필터로 새 파일의 검사가 누락되지 않게 합니다.
- 기존 7개 워크플로 모두 외부 Actions를 전체 커밋 SHA로 고정하며 checkout 자격 증명을 보존하지 않습니다. 검증·백업·성능·링크 보고서 4개는 contents: read만 사용합니다. DOI·OpenAlex·링크 자동 갱신 3개는 main/스케줄/수동 실행에 한해 필요한 contents: write 및 pages: write를 유지하고, 쓰기 단계에서 명시적 인증을 사용합니다. scripts/check-ci-policy.cjs는 기본 정책을 검사하지만 조직 강제 정책이나 실제 원격 쓰기 성공을 보장하지 않습니다.
- 브라우저 테스트는 scripts/package.json 및 scripts/package-lock.json으로 Playwright 1.56.1과 하위 의존성을 고정합니다. 로컬에서는 npm ci --prefix scripts --ignore-scripts --no-audit --no-fund, node scripts/node_modules/playwright/cli.js install chromium, node scripts/check-browser.cjs 순서로 실행하세요. 테스트 전에 정적 경로 페이지를 빌드해야 합니다.
- Action 또는 의존성 업데이트는 별도의 검토 브랜치에서 공식 배포 정보와 변경 내용을 확인하고 전체 자동 검사를 통과한 후 적용합니다. 전체 SHA 고정은 자동 보안 패치 적용을 의미하지 않습니다.
- GitHub Pages의 관리형 빌드, Actions가 내부적으로 사용하는 이미지·도구, 러너 OS 패키지(rclone 포함), Chromium 다운로드와 Cloudflare 자체 런타임은 이 작업에서 완전히 고정하지 않았습니다. 저장소 보호 규칙과 Actions 허용 정책, 비밀키 및 백업 실제 성공은 운영자가 별도 확인해야 합니다.

### v26 이후 운영 승인 체크리스트

- 배포 전 최신 main의 전체 검증과 Pages 배포 성공을 확인하고, 두 Worker의 이전 정상 버전 및 승인 SHA를 기록합니다. Worker 코드가 바뀐 경우에만 호환되는 Worker 소스를 배포합니다.
- 두 Worker에 같은 검증된 전체 CODE_RELEASE_SHA를 지정합니다. /version에서 pinned 및 동일 SHA를 확인합니다. 인증 정보는 관리자 Worker에만 존재해야 합니다.
- 관리자 로그인, 미저장 작성 복구, 저장·충돌 처리, 모바일/PC 미리보기, 영역 편집 연결, 갤러리 정렬 및 사진 확대를 실제 브라우저에서 검증합니다. 테스트용 변경은 별도 승인 및 복원 절차를 사용합니다.
- 자동 갱신의 다음 성공 기록(실제 변경이 있는 경우 push 및 Pages 반영 포함), Drive의 실제 백업 및 복원 검증, GitHub 권한 정책을 확인합니다. 정적 검사와 모의 브라우저 통과만으로 운영 승인을 대신하지 않습니다.
- 장애 시 동일한 이전 정상 승인 SHA 및 호환 Worker 버전으로 되돌립니다. CODE_RELEASE_SHA를 비우거나 origin 분리를 해제하는 과거 단계별 절차는 사용하지 않습니다. 콘텐츠를 자동으로 롤백하지 않습니다.

### 승인형 Worker SHA 갱신

- Cloudflare의 두 Worker에만 제한된 Individual Workers Editor API 토큰을 GitHub `worker-production` 환경의 `CLOUDFLARE_API_TOKEN` 및 `CLOUDFLARE_ACCOUNT_ID` Secret으로 등록합니다. main 브랜치만 허용하며 Required reviewers를 설정합니다. 토큰을 채팅, 로그, 파일에 노출하지 않습니다.
- Actions → Promote approved Worker release → Run workflow (main) → inspect를 선택하고 환경 배포 승인합니다. 동일 SHA의 main 검증이 성공해야 합니다. inspect는 API 권한, 현재 배포, 승인 SHA, Worker 소스 및 바인딩을 읽기만 합니다.
- inspect 성공 후 같은 워크플로에서 promote를 선택하고 승인합니다. 두 새 버전을 준비하고 검증한 후 미리보기, 관리자 순으로 적용하며 /version과 활성 배포를 재확인합니다. 실패 시 확인 가능한 기존 버전으로 복구합니다. 복구 실패, 강제 중단 또는 외부 동시 배포 시 수동 확인이 필요합니다. 두 Worker의 적용은 원자적이지 않습니다.
- 기존 Worker 소스 변경, 비정상 바인딩이나 배포 불일치는 자동 처리하지 않고 중단합니다. 인증 비밀은 기존 활성 버전에서 상속하며 값 자체를 출력하거나 복사하지 않습니다. 수동 inspect/promote는 유지합니다.

- main의 Validate website data 성공 후 승인 요청을 자동 생성합니다. 배포된 SHA와 검증된 main SHA를 비교해 실제 고정 실행 파일 변경이 있을 때만 release 승인 단계에 진입합니다. 일반 콘텐츠 JSON·사진, 문서와 테스트 스크립트만 변경한 경우 요청하지 않습니다. v28부터 scholar-metrics.json은 공개 읽기 전용 데이터로 분류하므로 지표 갱신만으로는 별도 승인을 요청하지 않습니다. 미리보기는 검증·배포된 공개 지표를 읽으며 관리자 저장·삭제 경로는 기존과 같습니다.
- 승인 대기 중 main이 변경되면 기존 요청은 배포하지 않고 새 검증 결과를 사용합니다. 자동 승인 자체는 수행하지 않습니다. 실행 중인 배포는 취소하지 않으며 GitHub concurrency의 대기열 특성상 중간 요청은 최신 요청으로 대체될 수 있습니다. Worker 소스 변경은 기존과 같이 수동 호환 배포를 요구합니다.

### 비전문가·AI 지원 운영

[비전문가용 운영·인수인계 빠른 안내](docs/operations-handover.md)를 먼저 확인하세요.

- 총괄 관리자 페이지 → 시스템 유지보수 → 시스템 운영 현황에서 **운영 상태 확인**을 누릅니다. 조회는 읽기 전용이며 저장·배포를 실행하지 않습니다.
- GitHub 공개 API의 최신 main 실행 결과와 현재 관리자 세션·Auth 승인 SHA를 표시합니다. 성공 실행은 실제 서비스 정상이나 최신 데이터 반영을 보장하지 않습니다. 미확인·직접 확인은 장애가 확정되었다는 뜻이 아닙니다. 승인 대기는 실행 상세에서 확인합니다.
- Preview와 공개 홈페이지는 링크로 직접 확인합니다. 주 백업의 실행 상태는 GitHub Actions에서 조회하고, 공용 Drive 실제 파일 및 보조 Apps Script 기록은 가끔 별도 확인합니다. 첫 검증 성공 전에는 기존 Apps Script를 유지합니다.
- 문제 발생 시 **AI 상담용 진단 정보 복사**를 사용합니다. 복사되는 것은 고정 항목명, 공개 링크, 상태, SHA 및 시각뿐이며 인증 토큰·세션·원본 로그·사용자 데이터는 포함하지 않습니다. 관리자 자체에 접속할 수 없으면 [Actions](https://github.com/ANML21/anml21.github.io/actions), [Auth 버전](https://anml21-auth.mseanml21.workers.dev/version), [Preview 버전](https://anml21-preview.mseanml21.workers.dev/version)을 직접 확인합니다.
- AI에게는 오류 화면과 실패 실행 링크, 위 진단 정보만 제공합니다. 비밀키·토큰·쿠키·복구 코드는 공유하지 않습니다. 검토용 브랜치에서 수정하고 자동 검사를 통과한 후 병합하며, 보호 규칙 해제·강제 push·백업 덮어쓰기는 피합니다. 복구 시 이전 정상 Worker와 승인 SHA를 함께 확인합니다.

## 인용 지표 (OpenAlex)

- OpenAlex 공식 API에서 황성주 교수의 ORCID `0000-0003-0233-1826`으로 매일 09:17 KST에 조회합니다. 총 피인용수와 h-index를 표시하며 i10-index도 저장합니다. 기존 PI Google Scholar 프로필 링크는 별도로 유지합니다.
- 기존 워크플로 파일명과 `scholar-metrics.json` 경로는 호환성을 위해 유지합니다. 파일의 `source`가 실제 지표 출처입니다. 이전 Scholar 값을 OpenAlex로 표기하지 않습니다.
- 최초 전환 값은 운영자가 확인한 2026-12-11 수치이며 `method: manual`로 표시합니다. 첫 정상 API 응답 후 실제 OpenAlex author ID와 `method: api`를 저장합니다. 조회 실패·잘못된 ORCID·이름·지표는 기존 수치를 덮어쓰지 않고 작업을 실패 처리합니다.
- 기본 조회는 키 없이 시도합니다. 공유 실행 환경의 한도나 정책으로 실패하면 OpenAlex 무료 계정에서 API 키를 발급받아 GitHub Actions repository secret `OPENALEX_API_KEY`로만 등록하세요. 코드·문서·로그에 키를 기록하지 않습니다. 기존 `SERPAPI_KEY`는 전환 검증 후 삭제해도 됩니다.
- Actions의 Update OpenAlex metrics를 수동 실행하여 결과 및 공개 홈페이지의 OpenAlex 출처를 확인하세요. 지표 데이터의 Worker 고정 자산 정책 및 승인 절차는 그대로 유지합니다.

### 인용 지표 비상 수동 관리

- 관리자 → PI → 연구 실적 (자동 집계) → 인용 지표 관리: 자동/수동 전환, 출처·총 피인용수·h-index·선택 i10-index·확인일 입력 후 기존 PI 저장. 수동값은 `data/professor.json`의 `citationMetrics`에 저장하며 기존 이력·복원·백업 대상입니다. 자동값은 별도 파일로 보존합니다. 수동 모드에서는 다음 OpenAlex 실행부터 API 조회를 생략합니다. 자동 복귀 후 마지막 자동값을 표시하고 다음 실행 또는 수동 Actions 실행으로 갱신합니다.
- 이번 Worker v27은 수동값에 대한 서버 검증을 추가합니다. 검증된 동일 SHA와 Worker 원본을 두 Worker에 수동 호환 배포하고 /version 및 실제 저장·미리보기를 확인해야 합니다.

- 인용 지표 관리는 메인 페이지 → 연구 실적 지표에서도 사용할 수 있습니다. PI와 동일한 교수 데이터의 설정을 편집하며 홈페이지 설정 안에 별도 지표를 저장하지 않습니다. 두 메뉴에서 동일 지표를 다르게 작성하면 통합 저장 시 충돌을 표시합니다.

- 자동 승인 판단과 실제 SHA 승격은 모두 체크아웃된 `auth-worker.js`의 `BUILD` 선언을 `scripts/worker-version.cjs`로 읽어 엄격히 비교합니다. 버전 상수를 별도로 수정할 필요가 없으며, 두 Worker의 버전·pinned 상태·origin·승인 SHA·원본 코드 검증은 유지됩니다. 버전 불일치나 원본 변경 시 자동 배포를 차단합니다.

- 운영 진단에서는 독립 Validate website data의 최근 성공이 이전 커밋에 해당하더라도 최신 main의 Publish verified GitHub Pages가 성공했다면 동일한 내부 전체 검사 성공을 인정합니다. 최신 독립 검사의 실패나 진행 중 상태는 숨기지 않습니다. Worker 승인 게이트의 검증 요건은 변경하지 않습니다.
