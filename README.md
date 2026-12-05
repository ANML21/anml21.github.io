# anml21.github.io

## 운영 및 복구

- 공개 페이지는 GitHub Pages에서 배포하며 관리자 인증은 Cloudflare Worker를 사용합니다. Worker의 실제 운영 버전과 저장소의 `auth-worker.js`를 일치시키세요.
- 관리자 저장·복원은 파일 SHA 및 최신 HEAD 검사를 거칩니다. 충돌 시 자동 덮어쓰지 말고 작성 백업을 먼저 확보하세요.
- 이미지 삭제는 관리자 생성 파일 중 참조가 확인되지 않은 후보만 허용합니다. 외부 직접 링크는 저장소 검사로 확인할 수 없으므로 삭제 전에 별도로 확인하세요.
- 데이터 및 코드 검사는 GitHub Actions의 Validate website data에서 실행됩니다.

### Google Drive 백업

Backup website to Google Drive 워크플로는 일요일 03:15(KST)에 실행되며 변경된 main에 대해 ZIP, Git bundle, manifest, SHA256SUMS를 저장합니다. 완료 마커가 있는 기존 백업도 원격 파일을 다시 내려받아 검증합니다. 구성 누락 및 검증 실패는 실패 상태로 표시됩니다.

`RCLONE_CONFIG` 및 인증 비밀은 저장소에 넣지 마세요. 보존 기간 및 삭제 정책은 외부 Google Drive 백업 정책과 충돌하지 않도록 이 워크플로에서 자동 삭제하지 않습니다. 기존 12주 보존 정책의 실제 실행은 별도로 확인하세요.

### 복원 연습 (운영 main에는 바로 적용하지 않음)

1. Drive의 완료 마커가 있는 백업 폴더에서 website.zip, main-history.bundle, manifest.txt, SHA256SUMS를 함께 내려받습니다.
2. 백업 폴더에서 `sha256sum -c SHA256SUMS`, `unzip -t website.zip`, `git bundle list-heads main-history.bundle`을 실행해 무결성과 manifest 커밋을 확인합니다.
3. 별도 폴더에서 `git clone main-history.bundle ANML21-recovery`를 실행합니다. `git -C ANML21-recovery bundle verify ../main-history.bundle` 및 `git -C ANML21-recovery rev-parse HEAD`를 확인합니다.
4. 복구본에서 `node scripts/validate-data.cjs`, `node scripts/sync-doi.cjs --test`, `node scripts/check-site.cjs`를 실행합니다.
5. 실제 복구 시 현재 main의 백업을 먼저 확보하고, 필요한 파일을 검토용 브랜치에 복원한 뒤 차이를 검토해 적용합니다. 강제 push로 main 이력을 덮어쓰지 마세요.
6. Cloudflare 바인딩, 비밀키, GitHub App 및 Google Drive 인증 정보는 이 공개 저장소 백업에 포함되지 않습니다. 인수인계 문서와 별도 안전한 저장소에서 관리하세요.

### 관리자 콘텐츠 보안 정책 (Worker v16)

관리자 HTML은 최신 main의 정확한 커밋에서 읽으며, 두 기존 인라인 스크립트의 SHA-256 해시만 HTTP CSP에서 허용합니다. 스타일은 기존 동적 UI를 위해 인라인을 허용합니다. 스크립트 수 또는 구조를 바꾸는 경우 Worker 정책 및 `scripts/check-site.cjs`를 함께 검토해야 합니다. 로그인·편집·저장·미리보기·작성 백업의 브라우저 검증은 Worker 배포 후 수행하세요. 공개 페이지 프록시는 기존 편집 연동을 유지합니다.
