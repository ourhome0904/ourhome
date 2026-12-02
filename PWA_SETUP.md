# 우리집 PWA + GitHub Pages + Google Sheets

GitHub Pages가 설치형 앱 화면을 제공하고 Apps Script가 비공개 Google Sheets를 읽고 쓰는 구조입니다. `main`에 푸시하면 GitHub Actions가 사이트를 배포합니다. 거래 데이터, OAuth 토큰, 허용 이메일은 공개 저장소에 넣지 않습니다.

## 남은 설정

`config.js`에는 공개 설정값만 둡니다.

- `googleClientId`: Google OAuth 웹 클라이언트 ID
- `appsScriptUrl`: Apps Script 웹앱의 `/exec` 주소 (현재 값이 입력되어 있음)

OAuth Client ID와 Apps Script URL은 공개 설정값입니다. Client Secret, 스프레드시트 데이터, 로그인 토큰은 절대 여기에 넣지 마세요.

## 설정 순서

1. GitHub 저장소 `ourhome0904/ourhome`의 **Settings → Pages**에서 배포 소스를 **GitHub Actions**로 설정합니다. GitHub Free Pages는 공개 저장소를 사용합니다.
2. Google Cloud Console의 Google Auth Platform에서 OAuth 동의 화면을 **External**로 설정하고 테스트 사용자에 `apps-script/private-users.local`의 네 계정을 추가합니다.
3. OAuth 클라이언트를 **Web application** 유형으로 만들고 승인된 JavaScript 원본에 `https://ourhome0904.github.io`를 추가합니다. 저장소 경로(`/ourhome`)는 원본에 넣지 않습니다. 이 앱은 `openid email`만 요청하며 Google Sheets API 권한은 각 앱 사용자에게 요구하지 않습니다.
4. 생성된 Client ID를 `config.js`의 `googleClientId`에 넣습니다.
5. Apps Script 프로젝트에서 이 폴더의 `Code.gs`로 교체하고 HTML 파일 `Bridge`를 추가해 `Bridge.html` 내용을 넣습니다. `setup()`은 기존 시트 ID가 있으면 재사용하고, 없으면 새 시트를 초기화합니다.
6. Apps Script **프로젝트 설정 → 스크립트 속성**에 다음 값을 설정합니다.
   - `OURHOME_APP_ORIGIN`: `https://ourhome0904.github.io`
   - `OURHOME_ALLOWED_EMAILS`: `apps-script/private-users.local`의 쉼표 구분 이메일 목록
7. 기존 Apps Script 배포에서 **배포 관리 → 수정 → 새 버전**을 선택합니다. **실행 사용자: 나(소유자)**, **액세스 권한: 모든 사용자(익명 포함)**로 설정합니다. 공개 브리지는 Google UserInfo로 계정을 확인한 뒤 허용 목록의 이메일만 처리합니다.
8. GitHub Actions 배포가 완료되면 `https://ourhome0904.github.io/ourhome/`을 Chrome에서 열고 **앱 설치**를 선택합니다.

GitHub Pages 소스는 공개됩니다. `.gitignore`가 `apps-script/private-users.local`을 제외하므로 그 파일을 강제로 추가하지 마세요. 배포 코드는 이 파일을 사이트 artifact에 포함하지 않습니다.

## 인증 및 데이터

로그인 토큰은 앱 메모리에서만 보관하고 Google UserInfo 확인에만 씁니다. 거래 데이터는 브라우저 캐시나 로컬 저장소에 넣지 않습니다. Google 계정 사용자 목록은 Apps Script의 Script Properties에만 둡니다. 누구나 브리지 URL을 열 수 있지만, 허용된 Google 계정 외에는 Sheets 작업을 수행할 수 없습니다.

## 휴대폰 설치

- Android Chrome: 배포 주소를 열고 **앱 설치** 버튼 또는 Chrome 메뉴의 **앱 설치**를 선택합니다.
- iPhone Safari: 공유 메뉴에서 **홈 화면에 추가**를 선택합니다.
