# 게으른즈 온라인 작업실

3D 작업실(가벼운 2D 맵도 선택 가능) + 온라인 산사 감성. 아바타로 걸어 다니다 책상에 앉아, 매일 10:30부터 2시간 같이 몰입하는 웹앱.
캠·음성은 **Google Meet**, 이 앱은 착석·타이머·백색소음·출석/지각비·완주 인증·정산을 맡아요.

## 기능

| 영역 | 내용 |
| --- | --- |
| 3D 작업실 (`/`) | three.js(react-three-fiber) 로우폴리 방. 카메라가 내 아바타 뒤 위에서 따라와요. 기본 도형으로 만든 쥐 아바타·가구, 펜던트 조명, 창밖 풍경(낮/밤). 모바일은 그림자 끄고 해상도 제한 |
| 2D 맵 (가벼움) | 맵 위 `맵 보기` 버튼으로 전환(브라우저에 저장). Canvas 픽셀 아트. 3D와 같은 배치·같은 이동 로직 |
| 자리 배치 | 실제 오프라인 작업실처럼 **긴 공용 테이블 하나에 양쪽 12명씩 마주 앉는 24석**, 테이블 가운데 두 자리마다 사각 스탠드, 흰 바퀴 의자. 그 밖에 휴식 라운지(소파·티테이블·안락의자), 호스트 단상, 규칙/랭킹 보드, 티 바 |
| 이동 | 방향키/WASD, 맵 클릭·탭으로 길찾기 이동, 빈 책상 클릭 → 걸어가서 착석, 근처에서 `E`/버튼으로 앉기·일어나기 |
| 머리 위 표시 | 닉네임 · 상태 뱃지(🔥 집중중 / ☕ 휴식중 / ✅ 완주) · 오늘 할 일 말풍선. 3D에선 HTML 라벨이라 글씨가 선명하고 내 라벨엔 `나` 표시. 앉아 있는 이웃은 축약, 마우스 올리면 전체 |
| 테마 | 🌿 숲속 산사 / 📚 심야 독서실 (스탠드 불빛) |
| 상단 바 | Meet 입장 버튼(60분 제한 → 11:25 휴식 시간 재입장 안내), KST 교시 타이머, 🌧️ 빗소리 · 🔥 장작 · 🎧 로파이 (Web Audio 합성, 외부 음원 없음) + 볼륨 |
| 출석 | 닉네임 + 오늘 할 일 1줄 → 출석 체크. ~10:30:59 출석 / 10:31~40 3천 / 10:41~11:00 4천 / 11:01~30 5천 / 11:31~·미출석 1만 |
| 사이드바 | 남은 보증금 · 누적 지각비 · 이번 기수 월~금 기록 · 오늘의 출석부 |
| 완주 인증 | 12:25 이후 완주 체크 → `📸 완주 인증샷 저장` 1080×1920 PNG |
| 호스트 (`/admin/`) | PIN 로그인, 기수 생성/수정·Meet 링크, 주간 정산(환급 = 10,000 − 지각비, 깎인 금액 개근자 N빵), 날짜별 출석표, CSV |

## 바로 실행 (데모 모드)

```bash
npm install
npm run dev
```

http://localhost:3000 — Supabase 키가 없으면 데모 모드예요.

- 기록은 브라우저 localStorage에 저장, 같은 브라우저의 **다른 탭끼리 실시간 동기화** (탭 두 개 열어 보세요)
- 가상 이웃(NPC) 6명이 앉아 있거나 라운지를 걸어 다녀요
- 상단 `🧪 데모 교시 전환` 버튼으로 시간대를 바꿔 지각 판정·완주 버튼을 테스트 (`/?t=10:42` 도 가능)
- 호스트 PIN: `0000`, 호스트 페이지의 `데모 기록 채우기`로 정산 표 확인

## Supabase 연결

1. Supabase 프로젝트 → **SQL Editor** 에 `supabase/schema.sql` 붙여 넣고 실행
   - 실행 전 맨 아래 `crypt('1234', …)` 의 **1234를 호스트 PIN으로 바꾸세요**
2. `.env.example` → `.env.local` 로 복사, `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` 입력
3. `/admin/` 에서 PIN으로 로그인 → Meet 링크와 기수 시작일 저장

보안 메모
- 출석 판정은 DB 트리거가 **서버 시간(KST)** 으로 결정. 참가자(anon 키)는 판정·지각비를 못 바꾸고, 완주 체크는 12:25 이후에만 허용
- 호스트 기능은 PIN을 **서버에서 확인하는 RPC**(`lazy_admin_save_room`)로만 동작
- 로그인이 없어서 같은 닉네임이면 다른 사람 대신 출석할 수 있어요. 소규모 지인 모임 기준 설계입니다.
- 출석 기록(닉네임·할 일)은 anon 키로 누구나 읽을 수 있어요.

실시간: 채널 `lazy-room-online` — Presence(닉네임·자리·뱃지·할 일) + Broadcast `move`(위치, 초당 ~10회).

## 배포

정적 사이트(`output: "export"`)라 서버가 필요 없어요.

```bash
npm run build   # → out/
```

- **Vercel**: 저장소 연결 후 환경변수만 넣으면 끝
- **GitHub Pages (자동)**: `main`에 푸시하면 `.github/workflows/pages.yml`이 빌드해서 `https://아이디.github.io/저장소이름/`에 올려요. 저장소 Settings → Pages → Source를 **GitHub Actions**로 두세요. Supabase를 쓰려면 Settings → Secrets and variables → Actions에 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`(Secrets), `NEXT_PUBLIC_MEET_URL`(Variables)을 넣고 다시 실행하면 돼요. 키가 없으면 데모 모드로 떠요.
- **GitHub Pages (수동)**: `NEXT_PUBLIC_BASE_PATH=/저장소이름 npm run build` 후 `out/` 업로드

## 구조

```
app/page.tsx            작업실 (상단 바 + 맵 + 사이드바 + 보드/단상 모달)
app/admin/page.tsx      호스트 페이지
components/World3D      3D 작업실 (react-three-fiber 장면 · 아바타 · 라벨 오버레이 · 확대/축소)
components/WorldCanvas  2D Canvas 렌더 (가벼운 맵)
components/WorldHud     맵 위 안내 · 앉기/일어나기 버튼 (2D·3D 공용)
lib/useWorldController  이동·충돌·길찾기·착석·키보드·원격 아바타 보간 (2D·3D 공용)
lib/scene3d.ts          3D 좌표 변환 · 3D 테마 색 · 캔버스로 그린 텍스처(외부 에셋 없음)
components/ControlBar   Meet · 타이머 · 사운드 · 테마 · 데모 교시 전환
lib/world.ts            맵 레이아웃(긴 공용 테이블 24석) · 충돌 그리드 · BFS 길찾기
lib/draw.ts             픽셀 아트 렌더러 · 테마 팔레트
lib/presence.ts         Supabase Presence/Broadcast (데모: BroadcastChannel + NPC)
lib/sound.ts            빗소리 · 장작 · 로파이 합성
lib/time.ts             KST · 교시 · 지각 판정 · 정산 · CSV
lib/data.ts             Supabase / localStorage 데이터 계층
lib/share-card.ts       9:16 인증 카드
supabase/schema.sql     테이블 · 트리거 · RLS · 호스트 RPC
```
