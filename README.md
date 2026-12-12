# Gonyak004 포트폴리오

변화에는 유연하게 적응하고 압박 속에서는 중심을 지킨다는 자기소개를 비뉴턴 유체로 표현한 반응형 포트폴리오입니다. 첫 화면의 물결과 결정은 누르는 시간에 따라 달라지는 시각적 비유입니다.

## 인트로와 홈의 유체

- 첫 화면에서 회전하는 고리를 1.32초 동안 계속 누르면 고체로 굳어 홈으로 이동합니다. 중간에 손을 떼면 입장 진행률이 초기화됩니다. 마우스와 터치, 키보드의 Space 또는 Enter로 조작할 수 있습니다.
- 고체가 된 고리는 홈의 자기소개 옆으로 이동한 뒤 다시 풀립니다. `#projects`처럼 특정 섹션으로 연결된 주소를 열면 해당 섹션으로 바로 이동합니다.
- 홈에 들어오면 제목이 한 글자씩 한 번 나타납니다. 쉼표에서 잠시 쉬고 다음 줄을 이어 씁니다. 화면 읽기 프로그램에는 전체 제목을 제공하며, 움직임 줄이기 설정이 켜져 있으면 이동 애니메이션을 생략하고 완성된 문장을 바로 표시합니다.
- 고리나 조작부를 짧게 누르면 표면에 파동이 일면서 잠시 굳었다가 풀립니다.
- 홈에서는 길게 누르면 회전이 점차 멈추고 각진 고체가 됩니다. 손을 떼면 최대 1.2초에 걸쳐 유체로 돌아옵니다.
- 일시 정지 버튼으로 자동 회전을 제어할 수 있습니다. 시스템의 움직임 줄이기 설정이 켜져 있으면 회전을 정지한 상태로 시작합니다.
- `js/fluid.js`는 고리 모양의 3D 표면에 여러 주기의 파동을 더합니다. 꼭짓점의 위치와 표면 방향을 계산한 뒤 브라우저 내장 WebGL 2로 그립니다. 가장자리는 여러 지점을 샘플링해 매끄럽게 만들고, 반사광은 크기에 맞는 해상도의 텍스처를 골라 깜빡임을 줄입니다. WebGL 2를 시작할 수 없을 때는 Canvas 2D로 그립니다. 화면 밖에 있는 동안에는 렌더링을 쉽니다.

- 저장소 · [Gonyak004/KDJ-1-1](https://github.com/Gonyak004/KDJ-1-1)
- GitHub Pages 예정 주소 · [gonyak004.github.io/KDJ-1-1](https://gonyak004.github.io/KDJ-1-1/) (공개 배포 대기)
- 사용 기술 · HTML5, CSS3, JavaScript ES6+, GitHub REST API

## 로컬 실행

VS Code에서 이 폴더를 열고 추천 확장인 Live Server를 설치한 뒤, `index.html`에서 **Open with Live Server**를 선택합니다. 별도 의존성 설치나 빌드 명령은 필요 없습니다.

## 화면

| 인트로 · 회전 | 인트로 · 길게 누르는 중 |
| --- | --- |
| ![화면 중앙에서 회전하는 고리와 입장 안내](images/intro.png) | ![입장 직전 각진 고리와 채워진 압력 표시](images/intro-solid.png) |

| 홈 · 유체 | 홈 · 고체 |
| --- | --- |
| ![물결을 이루며 회전하는 고리](images/desktop.png) | ![길게 눌러 각진 결정으로 굳은 고리](images/solid.png) |

[모바일 인트로](images/intro-mobile.png) · [모바일 홈](images/mobile.png) · [다크 모드 화면](images/dark.png)

## 구현 기준

- HTML의 `header`, `nav`, `main`, `section`, `article`, `footer`로 페이지 영역과 독립 콘텐츠를 구분했습니다.
- 네비게이션처럼 한 방향으로 정렬하는 곳에는 Flexbox를, 행과 열을 함께 정렬하는 프로젝트 카드에는 CSS Grid의 `auto-fit`, `minmax()`를 사용했습니다. 모바일을 기본으로 스타일을 작성하고 768px과 1024px에서 레이아웃을 조정합니다.
- 스크롤 60px부터 헤더 배경을 바꾸고, 300px부터 맨 위로 이동 버튼을 표시합니다. 처음 화면 아래에 있는 섹션은 Intersection Observer 임계값 0.2를 기준으로 등장합니다. 움직임 줄이기 설정이 켜지면 스크롤 전환과 등장 애니메이션을 줄입니다.
- GitHub API는 최근 업데이트 순으로 공개 저장소를 최대 100개 가져옵니다. 403·429 응답, 네트워크 오류, 응답 지연은 재시도할 수 있습니다.
- 문의 폼은 브라우저 안에서 필수값과 이메일 형식을 점검합니다. 입력 내용은 서버로 전송하지 않습니다.

## 이벤트 → 상태 → 화면

| 이벤트 | 상태 변경 | 화면 업데이트 |
| --- | --- | --- |
| 인트로에서 길게 누르기 | 연속으로 누른 시간이 1.32초에 도달하면 입장 시작 | 같은 Canvas를 홈으로 옮기고 Web Animations API로 위치와 크기를 부드럽게 전환 |
| 홈 진입 | `typeHeroTitle()`이 현재 줄과 글자 위치를 갱신 | 글자를 하나씩 붙이고 마지막 글자 뒤에서 커서를 지움 |
| 유체 누르기와 떼기 | 누른 시간에 따라 굳는 정도를 계산 | 물결의 크기, 회전 속도, 모서리, 상태 표시를 함께 갱신 |
| 테마 버튼 클릭 | `theme` 및 `localStorage` 갱신 | `renderTheme()`이 `data-theme`을 바꾸고 CSS 변수가 적용됨 |
| 페이지 로드 또는 다시 시도 | `loadProjects()`에서 로딩 상태로 변경하고 `fetch` 결과에 따라 성공·빈 목록·오류 중 하나로 갱신 | `renderProjects()`가 상태 문구, 카드, 재시도 버튼을 갱신 |
| 언어 필터 선택 | `projectState.language` 갱신 | `filter()`로 선택한 언어를 고른 뒤 `map()`으로 카드 생성 |
| 문의 폼 제출 또는 검증한 필드 수정 | `validationState`에 필드별 결과 기록 | 필드 주변의 오류, `aria-invalid`, 제출 성공 문구를 갱신 |

## GitHub Pages

저장소에 파일을 올린 뒤 **Settings → Pages → Build and deployment**에서 **Deploy from a branch**를 선택하고 `main`의 `/ (root)`를 지정합니다. 게시가 완료되면 위 주소에서 프로젝트 카드, 모바일 메뉴, 테마 유지, 문의 폼을 확인할 수 있습니다. [GitHub Pages 공식 문서](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## 디자인

첫 문장에는 획이 부드럽게 이어지는 Noto Serif KR을, 두 번째 문장에는 굵은 Asta Sans를 사용했습니다. 고리가 굳어 가는 변화를 글자의 형태로도 표현했습니다. 고리의 주홍빛 반사는 로고의 물방울과 압력 표시, 현재 메뉴의 강조색으로 이어집니다.

자기소개와 프로젝트의 배치는 [Brittany Chiang](https://brittanychiang.com/)과 [Emil Kowalski](https://emilkowal.ski/)의 포트폴리오를, 글자와 움직임을 조합하는 방식은 [Webflow의 디자인 사례](https://webflow.com/blog/web-design-trends-2026)를 참고했습니다.
