# 바탕화면 부수기 (Desktop Destroyer) — 웹 버전

추억의 **바탕화면 부수기**를 설치 없이 브라우저에서 즐기는 웹 게임입니다.
폰(터치)·PC(마우스) 모두 지원하고, 서버 없이 정적 파일만으로 동작합니다.

**플레이: https://dgim41333-debug.github.io/desktop-destroyer/**

## 도구 9종

| 도구 | 동작 |
|---|---|
| 🔨 망치 | 누른 곳에 유리 금 + 파편 + 화면 흔들림 |
| 🪚 칼/톱 | 드래그한 궤적을 찢고 긁음 + 스파크 |
| 🔫 기관포 | 누르고 있으면 연사, 구멍·연기 |
| 🔥 불 | 불이 붙어 번지고 검게 그을림 (개미가 타 죽음) |
| 🎨 물감 | 물풍선이 터져 색이 묻음 (랜덤/8색) |
| 🔴 레이저 | 위에서 빔이 내려와 지짐 (빨강/파랑) |
| ⭐ 도장 | 별·하트·발바닥·해골·입술·스마일 |
| 🐜 개미 | 화면을 갉아먹음 — 불·망치·총·레이저·칼·도장·지우개로 퇴치 |
| 🧽 지우개 | 문지른 곳만 원래 그림으로 복구 |

상단: 🖼 **사진** (내 사진을 배경으로) · 🧹 **전체 초기화** · 🔊 **소리**

## 실행 방법

- **온라인**: 위 주소를 폰·PC 브라우저에서 연다. (모바일은 "홈 화면에 추가"하면 앱처럼 전체화면)
- **로컬**: 이 폴더에서 `python3 -m http.server` 후 `http://localhost:8000`
  (또는 `index.html`을 브라우저로 바로 열어도 동작합니다 — 단, 일부 브라우저는 `file://`에서 사진 선택을 막습니다.)

## 구조

```
index.html            # 화면 + 스타일, 게임 스크립트 로드
js/sound.js           # Web Audio 합성 효과음 (오디오 파일 없음)
js/engine.js          # Canvas 2D 4레이어, 배경/손상/파티클
js/ants.js            # 개미 AI
js/tools.js           # 9종 도구 + 포인터 입력
js/ui.js              # 툴바·옵션·사진 불러오기·초기화
icon-*.png            # 홈화면/파비콘 아이콘
manifest.json         # 홈 화면에 추가(PWA)용
.nojekyll             # GitHub Pages Jekyll 처리 생략
build_single.py       # 위 파일들을 단일 HTML로 합치는 스크립트
test_web.py           # HTTP 서버 + Playwright 자동 검증
```

## 배포 정보

- 저장소: https://github.com/dgim41333-debug/desktop-destroyer (public)
- GitHub Pages 게시 소스: **`gh-pages` 브랜치 / (root)** — `main`과 내용이 같습니다.
- 수정 사항 반영: `git push origin main` 후 `git push origin main:gh-pages`
  (`gh-pages` 브랜치에 push하면 Pages가 자동으로 다시 빌드됩니다. 빌드 1분 내외.)

## 웹 이식 메모 (Android WebView → 브라우저)

- Android 전용 브리지(`AndroidInterface` 등)를 쓰지 않습니다. `window.gamePause/gameResume` 같은 훅은 없어도 그대로 동작합니다.
- 사진 불러오기는 표준 `<input type="file" accept="image/*">` + `FileReader` 계열(`URL.createObjectURL`)만 사용 — 어떤 브라우저에서도 갤러리/파일 선택창이 뜹니다.
- 입력은 Pointer Events(`pointerdown/move/up/cancel`)로 처리해 마우스·터치·펜이 같은 코드로 동작하고, 툴바는 `touch-action`으로 가로 스크롤을 유지합니다.
- 소리는 Web Audio 합성이며 첫 터치에서 잠금 해제됩니다(모바일 자동재생 정책 대응).
- 상대 경로만 사용하므로 `https://<user>.github.io/<repo>/` 하위 경로 배포에서도 그대로 동작합니다.

## 검증 (Playwright Chromium)

- 모바일 412×915(터치) / PC 1366×768(마우스) 두 환경에서: 9종 도구 모두 손상 픽셀 발생, 지우개 복구, 사진 배경 적용(200,30,40 → 배경 확인 후 13,722px 손상), 전체 초기화 0px, 소리 토글, JS 오류 0건, 404 0건
- 로컬 서버 없이 단일 파일(`downloads/desktop-destroyer-web.html`)로도 동일 동작 확인
