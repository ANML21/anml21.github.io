# ANML21 홈페이지 운영·인수인계 빠른 안내

이 문서는 프로그래밍을 모르는 총괄 관리자를 위한 안내입니다. 실제 복구 시에는 [현재 운영 규정](../README.md)을 우선하며, 과거 단계별 문서를 현재 절차로 사용하지 않습니다.

## 평소 관리

- [관리자 페이지](https://anml21-auth.mseanml21.workers.dev/admin.html)에 GitHub 계정으로 로그인하여 논문, 뉴스, 구성원, 사진 등을 수정합니다.
- 저장 완료와 공개 홈페이지 반영은 별개입니다. 저장 후 [공개 홈페이지](https://anml21.github.io/)에서 결과를 확인합니다. 확인되지 않은 저장을 반복하지 않습니다.
- 총괄 관리자(Admin)만 시스템 유지보수 및 복원 기능을 사용합니다. Write/Maintain은 일반 편집자입니다. Read/Triage는 편집이 차단됩니다.

## 인수인계할 때

| 대상 | 확인 사항 |
|---|---|
| GitHub 조직 ANML21 | 연구실이 통제하는 계정·관리자 권한·2단계 인증·계정 복구 수단 |
| GitHub App | 설치 대상 저장소, 기존 앱 소유권·인증 정보의 안전한 관리 |
| Cloudflare | 계정 접근 및 복구 수단, Auth/Preview Worker, 활성 버전, 승인 SHA, 기존 바인딩·Secrets 유지 |
| Google Drive / GitHub Actions / Apps Script | 공용 계정 복구 권한, ANML21-Backups-GitHub(주)·ANML21-Backups(보조), RCLONE_CONFIG 비밀 관리, 주간·월간 트리거 및 실제 실행 기록 |
| 대학 도메인 | DNS 담당자·도메인 변경 절차와 현재 설정 기록 |

계정별 접근·복구 가능 여부를 후임자와 확인합니다. 비밀번호, 복구 코드, 개인키, API 토큰은 이 공개 저장소나 AI 채팅에 넣지 않습니다. 담당자 변경 시 새 권한 부여 후 실제 로그인 확인, 이후 기존 담당자의 불필요한 권한 회수와 기존 세션 차단 확인을 수행합니다. 계정 접근을 잃은 상태에서 AI가 복구를 대신할 수는 없습니다.

## 오류가 발생했을 때

1. 관리자 페이지 → 시스템 유지보수 → 시스템 운영 현황 → 운영 상태 확인.
2. 맨 위의 ‘먼저 확인할 일’을 확인합니다. 자동 조회가 안 된 항목, 최근 응답·실행 확인, 가끔 확인하면 좋은 항목 및 선택 사항은 필요할 때 펼칩니다. 공개 홈페이지·미리보기·공용 Drive 실제 파일은 수시 점검용이며 조치 건수에서 제외합니다. 주 백업 GitHub Actions 실패는 조치 대상입니다. 자동 확인 불가는 장애 확정이 아닙니다. 세부 버전과 오류 안내는 각 항목의 기술 정보를 펼치면 표시됩니다.
3. AI 상담용 진단 정보 복사를 눌러 오류 상황과 함께 AI에 전달합니다. 진단에는 구성·복구 문서 링크, 최근 20건 기준 성공 기록, 실패 단계(안전한 이름만), 예정 시각과 지연 확인 및 비전문가용 상담 요청이 포함됩니다. 실제 오류 로그는 인증 정보가 없도록 확인한 뒤 필요한 부분만 전달합니다. 관리자 접속이 불가능하면 아래 독립 경로를 사용합니다.
4. AI가 제안한 코드는 검토용 브랜치와 PR에서 검증하고, 검증 통과 전에는 운영 환경을 변경하지 않습니다. 기존 안전장치를 우회하지 않습니다.

독립 확인 경로: [GitHub Actions](https://github.com/ANML21/anml21.github.io/actions), [Auth 버전](https://anml21-auth.mseanml21.workers.dev/version), [Preview 버전](https://anml21-preview.mseanml21.workers.dev/version), [Cloudflare](https://dash.cloudflare.com/), [Drive](https://drive.google.com/), [Apps Script](https://script.google.com/).

AI 요청 예시:

> ANML21/anml21.github.io 운영 문제를 조사해 주세요. 첨부한 운영 진단과 실제 실행 로그, 현재 main 및 배포 구성을 대조해 직접 원인을 확인하세요. 확인된 사실과 추정을 구분하고 프로그래밍을 모르는 사람이 따라 할 수 있는 안전한 수정 순서를 제안하세요. main 직접 수정, 강제 push, 보안 검사 제거, 인증 비밀 공개, 운영 데이터 덮어쓰기는 하지 마세요.

## 배포와 백업

- 일반 콘텐츠 변경은 별도 Worker 승인 없이 운영됩니다. 승인 대상 코드가 바뀌면 자동 검사 후 GitHub Actions에서 배포 승인 요청을 확인합니다.
- Worker 소스 변경은 의도적으로 자동 승격을 막습니다. 이런 경우 현재 README의 호환 배포 절차를 사용하고 두 Worker의 동일한 승인 SHA 및 활성 소스를 확인합니다.
- 주 백업은 GitHub Actions(일요일 03:15 KST, 검증 완료 지점 최근 12개), 보조는 Apps Script(매월 1일 06~07시 KST, 변경 ZIP 최근 3개)입니다. 2026-12-10 최초 주 백업 성공 및 실제 파일 확인 후 전환했습니다. 자동 실행 일정 확인은 DOI·Scholar의 경우 6시간, 주 백업은 12시간 유예를 적용합니다. 지연 또는 최근 20건에서 정기 실행 기록을 확인하지 못한 경우 장애 확정이 아닌 확인 대상으로 표시합니다. 실제 Drive의 백업 파일과 완료 마커를 확인하고, 인증 및 복구는 [백업 안내](primary-drive-backup.md)와 README를 참고합니다. 운영 데이터를 연습 목적으로 덮어쓰지 않습니다.
- 공개 페이지의 정보가 정상인지, 관리자 로그인·저장·미리보기가 정상인지 실제 브라우저에서 확인합니다. 자동 검사 성공만으로 모든 기능이 정상이라고 결론내리지 않습니다.

## 유지보수 원칙

새 기능을 추가하기 전에 실제 운영상 필요한지 확인합니다. 작은 변경, 검토 가능한 PR, 기존 테스트 유지가 기본입니다. 코드 구조 변경이나 새 서비스 도입은 명확한 문제를 해결할 때만 검토합니다.

- 공개 도메인을 변경할 때는 [도메인 이전 체크리스트](public-domain-migration.md)를 따릅니다. 주소 변경은 일상적인 콘텐츠 편집과 별도의 작업입니다.

- 인용 지표 장애: 메인 페이지 → 연구 실적 지표 또는 PI → 연구 실적 (자동 집계) → 인용 지표 관리에서 수동 입력을 선택하고 출처와 확인일을 함께 저장합니다. 정상화 시 자동 갱신으로 돌아가고 다음 OpenAlex 실행을 확인합니다.

## 미리보기 점검

[관리자 버전](https://anml21-auth.mseanml21.workers.dev/version)과 [미리보기 버전](https://anml21-preview.mseanml21.workers.dev/version)을 비교합니다. 두 링크에서 version(버전)과 codeRelease(승인 SHA)가 서로 같고 codeMode가 모두 pinned이면 배포 상태가 정상입니다.

**불일치 시 해결 방법:**

1. GitHub Actions → Promote approved Worker release에서 진행 중인 배포나 승인 대기 요청을 먼저 확인하세요. 완료 후 두 버전을 다시 비교합니다.
2. 계속 불일치하면 최신 main의 자동 검사 및 Pages 배포 성공을 확인하세요. 두 Worker의 SHA가 다르면 자동 배포가 차단되므로 수동 복구가 필요합니다. Cloudflare에서 이전 정상 버전·SHA를 기록하고, 동일한 호환 Worker 소스인지 확인한 뒤 Settings → Variables and Secrets → CODE_RELEASE_SHA를 동일한 검증 완료 SHA로 설정합니다.
3. version 자체가 다르면 해당 검증 SHA의 auth-worker.js 원본을 두 Worker에 먼저 호환 배포합니다. 기존 Secrets는 유지하고 CODE_RELEASE_SHA를 비우지 마세요. 두 버전 링크를 다시 확인합니다.

[관리자 코드 승인·배포](https://github.com/ANML21/anml21.github.io/actions/workflows/promote-worker.yml) · [Cloudflare](https://dash.cloudflare.com/) · [운영 승인 체크리스트](../README.md#v26-이후-운영-승인-체크리스트)

- 공개 홈페이지 배포는 내부에서 동일한 전체 자동 검사를 실행합니다. 최신 main 배포가 성공한 경우 이전 커밋의 독립 검사 성공 기록만으로 추가 조치를 요구하지 않습니다. v28부터 OpenAlex 지표 갱신만으로 별도 Worker 승인 없이 미리보기에 최신 공개 수치가 반영됩니다.
