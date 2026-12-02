# 우리집 가계부

모바일 설치형 PWA와 Google Sheets 연동을 준비 중인 부부용 가계부입니다.

- 설정 및 배포 순서: [PWA_SETUP.md](PWA_SETUP.md)
- Apps Script 데이터 브리지: [apps-script/SETUP.md](apps-script/SETUP.md)
- 개인 이메일 허용 목록은 로컬의 `apps-script/private-users.local`에만 두며 `.gitignore`로 공개 저장소에서 제외합니다.

거래 데이터와 Google 로그인 토큰은 브라우저 저장소와 GitHub 저장소에 저장하지 않습니다.
