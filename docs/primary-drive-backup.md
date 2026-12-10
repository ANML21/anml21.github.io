# 주 백업 전환 및 최초 인증 안내

## 운영 구조

| 역할 | 실행 | 보관 위치 | 보존 |
|---|---|---|---|
| 주 백업 | GitHub Actions, 매주 일요일 03:15 한국 시간 | 공용 Google 계정 내 드라이브 / ANML21-Backups-GitHub | 검증된 복구 지점 최근 12개 |
| 보조 백업 | 기존 Apps Script, 매월 1일 06~07시 KST | ANML21-Backups (기존 위치 유지) | 변경된 ZIP 최근 3개 |

2026-12-10 최초 주 백업의 원격 검증 성공 및 Drive 실제 파일 확인 후, 기존 Apps Script를 월 1회·최근 3개로 전환했습니다. 재구축 시에도 주 백업 검증 전에는 보조 백업을 축소하지 않습니다. 두 백업은 같은 Google 계정이라면 계정 자체의 장애·접근 상실에는 동시에 영향을 받을 수 있습니다. 전체 GitHub 조직, PR/이슈, Cloudflare 설정 및 인증 비밀은 Git bundle에 포함되지 않습니다.

## 1. 최초 인증 (Windows PowerShell)

공용 연구실 Google 계정으로 인증합니다. 개인 Google 계정 대신 연구실에서 지속적으로 관리할 계정을 사용합니다.

1. PowerShell에서 `winget install Rclone.Rclone`을 실행합니다. 필요하면 새 PowerShell을 열어 `rclone version`을 확인합니다.
2. `rclone --config "$env:USERPROFILE\anml-backup.conf" config`를 실행합니다. 기존 rclone 설정과 분리된 새 파일입니다.
3. New remote (n)를 선택하고 이름을 `anml`로 지정합니다. 저장소 종류는 Google Drive (`drive`)를 선택합니다. 숫자는 버전에 따라 바뀔 수 있으므로 화면의 항목명을 확인합니다.
4. 현재 운영에서는 공용 연구실 계정으로 생성한 Google Auth Platform Personal mode 데스크톱 OAuth 클라이언트를 사용합니다. 재인증 시 새 앱을 만들지 말고 동일한 기존 클라이언트 ID·보안 비밀번호를 안전하게 확인하여 입력합니다. 새로 구축해야 할 경우 [개인 모드 설정](https://console.cloud.google.com/auth/overview/personal)에서 데스크톱 앱을 생성하고 해당 프로젝트의 Google Drive API를 활성화합니다. 공용 rclone 기본 클라이언트는 사용하지 않습니다(최초 인증에서 요청 한도 오류 확인). Scope는 반드시 `drive.file` (앱이 만든 파일만 접근 가능)을 선택합니다. 서비스 계정 파일 공란, 고급 설정 n, 브라우저 인증 y, Shared Drive 설정 n을 선택합니다.
5. 브라우저에서 연구실 공용 Google 계정으로 로그인하고 권한을 검토·승인합니다. 설정을 저장하고 q로 종료합니다.
6. `rclone --config "$env:USERPROFILE\anml-backup.conf" lsd anml:`로 접근을 확인합니다. 새 권한으로 만든 파일이 없으면 아무 항목도 표시되지 않을 수 있습니다. Google Drive 웹 화면에서 주 백업 폴더를 직접 만들지 않습니다. 워크플로가 생성합니다.

공식 문서: [설치](https://rclone.org/install/), [Google Drive](https://rclone.org/drive/#scopes). `drive.file`은 전체 Drive 접근 권한이 아닙니다. 기존 rclone 앱이 만든 파일이 있을 수 있으므로 이 워크플로는 별도 지정된 경로만 사용합니다. OAuth client를 교체하면 기존 앱이 만든 파일에 접근하지 못할 수 있습니다. 인증 앱 또는 계정을 바꾸기 전에 기존 백업 접근과 복구를 확인합니다.

## 2. GitHub에 인증 정보 등록

[Repository Actions Secrets](https://github.com/ANML21/anml21.github.io/settings/secrets/actions)에서 New repository secret을 선택합니다.

- Name: `RCLONE_CONFIG`
- Secret: PowerShell에서 `Get-Content -Raw "$env:USERPROFILE\anml-backup.conf" | Set-Clipboard` 실행 후 GitHub Secret 입력란에 붙여넣습니다.
- Add secret으로 등록하고 `Set-Clipboard -Value ""`로 클립보드를 비웁니다.

설정 파일에는 OAuth 접근·갱신 토큰이 있으므로 저장소, 이메일, AI 채팅, 화면 캡처에 노출하지 않습니다. GitHub에 등록한 뒤 PC에 불필요한 평문 인증 사본을 남기지 않습니다. 인증 재설정은 동일한 공용 계정 및 OAuth client를 사용하며, 새 인증으로 기존 백업을 읽을 수 있는지 확인한 후 Secret을 교체합니다. Google이 인증을 취소하거나 무효화하면 재인증이 필요할 수 있습니다.

## 3. 재구축 시 최초 실제 백업 및 전환

1. 관련 PR을 자동 검사 통과 후 병합합니다. [백업 워크플로](https://github.com/ANML21/anml21.github.io/actions/workflows/backup-drive.yml)에서 Run workflow → main으로 실행합니다. 이전 실패 기록을 재실행하지 않습니다.
2. 성공 로그의 Verified backup 또는 Existing backup reverified와 Retention checked를 확인합니다. 공용 Drive의 새 ANML21-Backups-GitHub 폴더에서 website.zip, main-history.bundle, manifest.txt, SHA256SUMS, complete-커밋SHA.txt가 모두 존재하는지 확인합니다.
3. 첫 원격 검증 성공 및 실제 파일 확인 후에만 기존 Apps Script의 트리거를 월 1회로 변경하고 기존 스크립트의 보존 개수를 3으로 변경합니다. 해당 스크립트는 이 저장소에 없으므로 실제 코드 확인 후 수정합니다. 주 백업이 실패하면 기존 주간 보조 백업을 유지하거나 복구합니다.
4. 이후 관리자 페이지에서 홈페이지·수정 이력 자동 백업 실행 상태를 확인합니다. Drive 파일 확인은 수시 점검 항목입니다.

## 보존 안전 규칙

GitHub Actions는 새 백업 또는 기존 동일 커밋 백업의 원격 재다운로드·SHA256·ZIP/파일 비교·Git bundle 복원 검증이 모두 완료된 후에만 보존 정리를 수행합니다. 방금 검증한 복구 지점과 최근 지점을 합쳐 12개를 남깁니다. 전용 폴더 내 지정된 이름, 완료 마커, manifest 및 정확한 파일 구성이 일치하는 항목만 오래된 지점으로 간주합니다. 정리 대상의 파일은 Drive 휴지통으로 보내며, 알 수 없는 파일·폴더·불완전한 백업과 Apps Script 폴더는 건드리지 않습니다. 정리 실패나 모호한 파일 구조는 로그에 남기고 자동으로 광범위한 삭제를 수행하지 않습니다. Drive 저장 공간(휴지통 포함) 및 Git bundle 크기는 가끔 확인합니다. 최근 12개는 반드시 12주치가 아닙니다.

## 복구

[README의 백업 및 복원 안내](../README.md)를 따릅니다. 운영 main을 직접 덮어쓰지 않습니다. 백업의 복원은 별도 폴더와 검토용 브랜치에서 진행합니다.
