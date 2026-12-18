# 남진 교수 제11대 서울시립대학교 총장선거 홍보 홈페이지 — 개편 레이아웃

빌드·설치 없이 작동하는 순수 HTML/CSS/JavaScript 기반의 선거 홍보 웹사이트입니다.

## 파일 구조
- `index.html`, `thank-you.css`: 첫 진입 감사 인사 페이지와 스타일. 문구와 버튼 주소는 `index.html`에서 수정
- `campaign.html`: 기존 선거운동 홈페이지 (홈, 왜 남진인가, 걸어온 길, 7대 목표·22대 전략, 캠퍼스 환경개선 영상, 파일 받기, 공약집 살펴보기, 아카이브)
- `statement.html`: 별도 '소견서' 페이지 (준비 중 안내 및 메인 복귀 링크, 동일 디자인/메뉴 체계 공유)
- `styles.css`: 디자인 시스템 (색상 변수, 반응형 레이아웃, 카드, 공약 아코디언, 아카이브 호버 버튼 등)
- `data.js`: 메뉴, 왜 남진인가 카드, 걸어온 길 경력 목록, 7대 목표·22대 전략, 영상 설정, 파일 목록, 아카이브 데이터
- `app.js`: 데이터 기반 동적 렌더링, 영상 처리, 토글 인터랙션, 스크롤스파이, 모바일 드로어 메뉴 포커스 관리
- `pledge-viewer.js`, `vendor/pdfjs/`: 공약집 뷰어와 로컬 PDF.js 5.4.624 (동일 버전 worker 및 리소스)
- `president_assets/`: 걸어온 길 사진(`교수님니트_가장긴거.jpg`), 기존 사진(`jin_nam.jpg`), 언론 아카이브 원본(`interview_column_etc_1117.xlsx`), 현장 사진 등

## 메인 페이지 섹션 순서
1. **홈 (`#home`)**: 슬로건과 소개, 유튜브 대표 영상 (PC 좌우 배치, 모바일 세로 배치), 대상별 영상 카드
2. **왜 남진인가? (`#why`)**: 설명과 사진이 있는 2개 카드와 세 가지 총장상을 담은 배너
3. **걸어온 길 (`#journey`)**: 학력 3줄, 분야별 경력 탭과 선택 목록, 오른쪽 교수 사진 영역 (모바일은 학력·사진·경력 순서)
4. **7대 목표, 22대 전략 (`#pledges`)**: 7개 아코디언과 독립적으로 접고 펼치는 후보 공약 영상 (`president_assets/pledge_video.mp4`)
5. **다음 100년을 꿈꾸는 미래 캠퍼스 (`#campus`)**: YouTube 캠퍼스 영상, 메뉴 이름은 ‘미래 캠퍼스 미리보기’
6. **파일 받기 (`#downloads`)**: 공약집과 소견서 PDF 다운로드
7. **공약집 살펴보기 (`#cardnews`)**: 다운로드 공약집을 페이지별로 표시하는 PDF 뷰어
8. **아카이브 (`#archive`)**: 58건 과거 언론 인터뷰·칼럼·기고문 (최신 3개 기본 노출, '모두 보기 (총 58건) ↓' 토글, '원문 보기 →' 아웃라인 버튼 호버 효과)

## 향후 콘텐츠 입력 가이드 (`data.js`)
- **SNS 링크**: `socialLinks`의 Instagram과 YouTube `url`에 전체 채널 주소를 입력. 비어 있는 링크는 표시되지 않음
- **대표·대상별 영상**: `data.js`의 `heroVideo.src`와 `audienceVideos` 각 항목의 `url`에 유튜브 주소 입력. 대표 영상은 소리를 켠 자동 재생을 시도하지만 브라우저 정책이나 사용자 설정에 따라 차단될 수 있으며, 이 경우 재생 버튼을 이용함. 대상별 주소가 비어 있으면 준비 중으로 표시되며, 주소 입력 시 새 탭에서 열림. 오른쪽 두 슬라이드쇼는 `audiencePhotos`의 각 `photos` 배열에 파일명 순서대로 `src`, `alt`, `position`을 명시해 관리하며 사진을 클릭하거나 키보드로 정지·재개함. 로컬에서는 파일을 직접 여는 대신 프로젝트 폴더에서 `python -m http.server 8000`을 실행하고 `http://localhost:8000`으로 확인
- **왜 남진인가? 카드**: `data.js`의 `why` 배열에서 설명과 고정 `photo`의 `src`, `alt`, 선택적 `position`(예: `'50% 40%'`)을 수정.
- **세 가지 총장상**: `data.js`의 `presidentVision`에서 배너의 `subtitle`(보조 제목), `message`(핵심 메시지), `description`(설명)과 `cards`의 `number`, `title`, `description`을 수정. 설명은 비워 두면 표시되지 않으며 문자열 안의 `\n`으로 줄바꿈
- **걸어온 길**: `data.js`의 `education` 배열에서 학력, `journey` 배열의 분야별 `items`에서 경력 (`period`, `title`), `journeyPhoto`에서 사진 경로와 대체텍스트 수정. 대표 경력은 해당 항목에 `featured: true`를 추가하여 지정하며, 생략하면 일반 경력으로 표시됨
- **7대 목표, 22대 전략**: `data.js`의 `pledges7`에서 목표별 선택적 `intro`와 `details` 배열을 관리. 각 전략의 `description`은 실행항목별 문자열 배열로 입력하며 기존 문자열도 그대로 표시. 선택적인 `items`는 `{ title, description }` 배열이며, 미입력 항목은 준비 중으로 표시
- **미래 캠퍼스 영상**: YouTube 업로드 후 `data.js`의 `campusVideo.url`에 영상 링크를 입력. 비어 있으면 준비 중 플레이스홀더가 표시되며, 링크가 입력되면 YouTube 플레이어가 표시됨.
- **공약집 뷰어**: `downloads`에서 `id: 'pledge-book'`인 항목의 URL을 다운로드와 공유. 현재 PDF는 낱장과 펼침면이 섞여 있어 `singlePage: true`로 한 페이지씩 표시. 낱장만 있는 PDF로 교체할 때 이 설정을 제거하면 넓은 화면에서 표지 다음부터 두 페이지씩 표시. 기존 `cardNews` 데이터는 보존되지만 뷰어에 표시되지 않음
- **소견서 본문**: `statement.html`의 `#statement-content` 영역 활성화 및 내용/PDF 등록
- **다운로드 파일**: `president_assets` 폴더에 PDF를 넣고 `downloads` 항목의 `url`에 './president_assets/파일명.pdf' 입력. 공약집을 변경할 때는 `index.html`의 공약집 다운로드 링크도 같은 경로로 수정. GitHub Pages에서 제공하려면 PDF와 `vendor/pdfjs/`를 포함한 뷰어 파일도 저장소에 포함해야 함. PDF.js는 모바일과 PC에서 동일한 조작을 제공하기 위해 사용하며, 5.4.624는 프로젝트의 Node 버전 조건과 호환되는 배포판임

## 홈페이지 운영

운영 대상은 GitHub 저장소 `dockzone22/vote_namjin`의 `main` 브랜치 `/(root)`에서 게시하는 GitHub Pages와 공식 주소 `https://namjin.uos.ac.kr`입니다. Cloudflare는 `namjin.kr`과 `www.namjin.kr`의 DNS 및 공식 주소로 이동하는 Redirect Rule 용도로 유지합니다. 실제 설정과 주소 이동은 대시보드에서 별도로 확인해야 합니다.

1. 사이트 파일을 수정합니다.
2. 프로젝트 폴더에서 `python -m http.server 8000`을 실행하고 `http://localhost:8000`에서 화면·다운로드·영상을 확인합니다.
3. 변경할 파일을 검토한 뒤 commit·push합니다. PDF와 이미지도 Git에 포함되어야 GitHub Pages에서 제공됩니다.
4. GitHub Pages 배포가 완료됐는지 확인한 뒤 공식 주소에서 실제 화면과 링크를 확인합니다.

공식 주소의 루트 `CNAME`은 `namjin.uos.ac.kr`이어야 합니다. GitHub Pages 사용자 지정 도메인 설정과 일치하는지 확인하세요.

HTML 페이지에는 `noindex, nofollow` 메타 태그가 있습니다. GitHub Pages는 Worker의 검색 설정과 비밀번호 인증을 적용하지 않으므로 검색 노출을 원한다면 해당 태그를 별도로 검토해야 합니다. GitHub Pages에 게시된 파일은 공개됩니다.

### 일시적으로 사이트 내리기

GitHub Pages의 **Unpublish site**는 현재 배포를 내리며 저장소와 설정은 유지합니다. Unpublish 중에는 공개 준비가 되기 전까지 게시 브랜치에 push하지 마세요. 새 배포로 다시 공개될 수 있습니다.

다시 공개할 때는 기존 도메인과 DNS 설정을 유지하고 게시 브랜치에 커밋을 push하여 새 배포를 진행합니다. 도메인을 삭제·재등록하거나 DNS를 변경할 필요는 없습니다. 단, 현재 `CNAME`과 실제 Pages 도메인 설정이 서로 일치하는지 먼저 확인하세요. 자세한 내용은 [GitHub의 Unpublish 안내](https://docs.github.com/en/pages/getting-started-with-github-pages/unpublishing-a-github-pages-site)를 참고하세요.

### 보관용 Cloudflare Worker

기존 Worker 코드와 설정은 보관용이며 공식 GitHub Pages 운영에 필요하지 않습니다. Worker의 Git 자동 배포 연결은 Cloudflare 대시보드의 해당 Worker **Settings → Builds**에서 사용자가 직접 해제합니다. 연결 상태와 Redirect Rule은 이 문서에서 검증하지 않았습니다.

`npm run build:review`, `npm run dev:review`, `npm run deploy:review`는 과거 Worker용 명령입니다. 특히 `deploy:review`는 Worker에 실제 배포하므로 일반적인 GitHub Pages 업데이트에 사용하지 마세요. Worker용 준비 스크립트의 개별 파일 제한 25 MiB는 GitHub Pages 게시 제한과 별개이며, Worker 배포 시에는 계속 적용됩니다. GitHub Pages의 제한은 [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)를 확인하세요.
재게시
