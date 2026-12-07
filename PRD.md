# 개발요청서(PRD) — 급여 대장 예외 큐 웹앱

- 문서 버전: v1.3 (Supabase 공유 저장 반영, Step 0~7 완료 + 관리자 로그인·사내 포털 디자인·화면 개선·최근 변동 이슈 반영, 단위 테스트 214개 통과)
- 작성일: 2026-12-07
- 저장 위치: 앱 저장소 루트 `PRD.md` (`C:\Users\ETNERS\Desktop\저장폴더\payroll-exception-queue\PRD.md`)

---

## 0. 결정 사항 기록

| 항목 | 결정 | 근거 |
|---|---|---|
| 아키텍처 | **브라우저 전용 SPA** (Vite + React + TypeScript). 백엔드 없음 | 요청 본문 원칙 "모든 데이터 처리는 브라우저 안에서만", "서버·DB 하지 말 것" |
| Flask / SQLite | **사용하지 않음** | 요청 서두의 "Flask 기반 / SQLite"와 본문 원칙이 충돌 → 2026-12-07 사용자 확인 결과 "브라우저 전용"으로 확정 |
| 저장소 | 브라우저 IndexedDB (자체 경량 래퍼, 추가 라이브러리 없음) | 원칙 2-3 |
| 앱 소스 위치 | `C:\Users\ETNERS\Desktop\저장폴더\payroll-exception-queue\` (git 저장소, 이 문서 포함) | Step 0 승인 시 확정 |
| "주민세" 열 이름 | **차단하지 않음** (`주민세`, `지방소득세(주민세)`는 식별번호 열로 보지 않음) | 세금 항목 이름일 뿐 식별번호가 아님 → 2026-12-07 사용자 확인 |
| 관리자 로그인 | **추가** (아이디 `admin`, 비밀번호는 해시로만 보관). 로그인 상태는 탭(sessionStorage)에만 유지 | 2026-12-07 사용자 요청으로 11장 "하지 말 것"의 "로그인"을 변경. 서버가 없어 화면 잠금일 뿐 보안 장치는 아님(코드·저장소는 개발자 도구로 볼 수 있음) |
| 화면 디자인 | **사내 포털 톤**으로 변경: 흰 배경, 진한 회색 글자, 주황 포인트(#f26522), 왼쪽 세로 메뉴 | 2026-12-07 사용자 요청. 흰 글자를 얹는 주황 버튼은 대비 4.5:1을 위해 #c94a12 사용 |
| 최근 변동 이슈 화면 | **추가**: ① 확인된 요율·기준값 변동 목록(출처·시행일, 설정과 비교 후 초안에 반영) ② 실시간 공식 소식 | 2026-12-07 사용자 요청 |
| 실시간 공식 소식 | app.py가 정부 공식 RSS(고용노동부 알려드립니다·정책자료·입법·행정예고, 보건복지부 보도자료)를 10분마다 대신 읽어 `/api/news`로 내려준다. 브라우저는 같은 주소에만 요청 | 2026-12-07 사용자 요청으로 1장 원칙 "외부 API 호출 금지"의 예외. 고정 주소로 GET만 보내고 급여·사용자 정보는 보내지 않음. `--no-news`로 끄면 외부 연결 0건. Google 뉴스 RSS는 개인·비상업 용도 한정 약관이라 쓰지 않음. 요율은 자동으로 바꾸지 않음 |
| 웹사이트 배포 | **Vercel**에 정적 사이트로 배포. `/api/news`는 Vercel 서버리스 함수(`api/news.js`)가 app.py와 같은 공식 RSS를 읽어 10분 캐시. 보안 헤더(CSP 등)는 `vercel.json` | 2026-12-07 사용자 요청. 급여 데이터는 여전히 각 사용자의 브라우저(IndexedDB)에만 저장. 관리자 로그인은 화면 잠금일 뿐이며 공개 주소에서는 누구나 코드를 볼 수 있음 |
| 공유 저장소 (Supabase) | 프로젝트 **`261207_ETNS_DB`**(서울, ref `iandfpflpwpopkukmmty`). **설정과 처리 기록(승인·보류·원인·메모·처리 시간·이력)만** Supabase(서울 리전)에 저장해 여러 PC가 공유. 처리 기록은 급여 대장 쌍의 SHA-256 지문(`session_fp`)별로 나뉘어, 같은 파일을 올린 PC끼리 기록을 맞춘다(더 최근에 바뀐 쪽 우선, 30초마다·탭 복귀 시 동기화). 급여 원본·점검 결과는 계속 브라우저(IndexedDB)에만 둔다 | 2026-12-07 사용자 결정("설정·처리기록만"). 1장 원칙과 11장 '서버·DB 하지 말 것'의 예외. 로그인은 Supabase Auth로 교체(아이디 admin → 내부 이메일), 가입 차단, 관리자 비밀번호는 사용자 요청(2026-12-07)으로 `1234`(Supabase 6자 제한 때문에 앱이 고정 접미사를 붙여 보냄 — 보안 강도는 4자리 그대로라 추측 공격에 약함), 표는 RLS로 로그인 사용자만 접근. Supabase가 설정되지 않은 빌드는 예전처럼 브라우저 전용·로컬 로그인으로 동작. 처리 기록에는 사번(항목 키)과 메모가 들어가므로 메모에 개인정보를 쓰지 않도록 안내 필요 |
| 법정 계산 규칙 추가 (R7·R8) | **R7 지급·공제 계산 정합성**(지방소득세 = 소득세 × 10% 10원 미만 절사, 차이 10원 초과 시 확인 / 총지급액 = 기본급+연장·야간·휴일수당+기타수당+비과세, 네 열 모두 있을 때만, 허용오차 초과 시 확인 / 실수령액 > 총지급액 − 매핑된 공제 합계 + 허용오차면 높음(과지급 의심), 덜 받는 쪽은 명세 외 공제일 수 있어 보지 않음). **R8 비과세 한도 초과**(비과세 > 월 한도, 기본 200,000원 = 식대, 설정에서 변경) → 확인 | 2026-12-07 벤치마크 후 사용자 요청("추천 기능"). 근로소득 간이세액표 자체 계산은 표 갱신 부담이 커 제외하고 소득세↔지방소득세 관계만 점검 |
| 월 마감·감사 기록 | 대기·검토중이 0건이면 예외 큐에서 **이번 달 점검 마감**. 마감하면 그 급여 대장 쌍의 처리 기록이 잠김(화면 + 서버 RLS로 쓰기 거절). **마감 해제**는 사유 필수. 상태·원인·메모 변경, 일괄 보류, 마감·해제를 **감사 기록**(`audit_log`)에 남기며 서버가 시각·사용자를 채우고 고치기·지우기는 불가(추가 전용). 엑셀 내보내기에 '감사 기록' 시트와 요약의 '점검 마감' 행 추가 | 2026-12-07 사용자 요청("추천 기능"). 마이그레이션 `20261207010000_period_close_audit.sql`. 패널 열기·처리 시간 누적은 감사 기록에 넣지 않음 |

---

## 1. 목적

급여 담당자가 월 급여 대장 엑셀 2개(전월, 당월)를 올리면, 확인이 필요한 직원과 항목을 자동으로 찾아 **예외 큐**로 보여주고, 담당자가 원인을 고르고 메모한 뒤 **승인/보류**하는 웹 앱.

핵심 가치
1. 규칙이 찾고 사람이 판단·승인하는 흐름을 한 화면에서 처리한다.
2. 건당 처리 시간을 자동으로 기록한다.

## 2. 반드시 지킬 원칙

1. 모든 데이터 처리는 브라우저 안에서만 한다. 서버 전송, 외부 API 호출(단, 0장의 '실시간 공식 소식'은 예외), 분석(analytics) 스크립트, 외부 CDN 폰트 로딩을 넣지 않는다. (Pretendard 폰트도 npm 패키지로 번들에 포함)
2. 주민등록번호 등 식별번호 열이 감지되면 업로드를 막고 안내 문구를 보여준다.
   - 열 이름에 `주민`, `resident`, `RRN`(대소문자 무시)이 포함되거나
   - 값이 `^\d{6}-?\d{7}$` 패턴(6자리-7자리 숫자)인 셀이 있는 열
   - 차단 시 파일 내용은 메모리에서 즉시 폐기, IndexedDB에 저장하지 않음
3. 작업 상태는 IndexedDB에 저장한다. 화면 상단(헤더)에 "모든 데이터는 이 브라우저에만 저장됩니다" 문구와 "데이터 전체 삭제" 버튼을 둔다.
4. 규칙 로직은 화면과 분리된 순수 함수로 만들고 단위 테스트를 작성한다.
5. 요율·최저임금·임계값은 코드에 하드코딩하지 않고 **연도별 설정 객체**로 분리한다.

## 3. 기술 스택

| 영역 | 선택 |
|---|---|
| 빌드 | Vite |
| UI | React 18 + TypeScript (strict) |
| 스타일 | Tailwind CSS + shadcn/ui |
| 차트 | Recharts |
| 엑셀 | SheetJS (xlsx) — 읽기·쓰기 모두 브라우저 내 |
| 상태 | zustand |
| 저장 | IndexedDB (자체 래퍼 `src/lib/db.ts`) |
| 테스트 | Vitest |
| 폰트 | Pretendard (npm `pretendard`, 로컬 번들) |
| 샘플 생성기 | Node 스크립트(TypeScript, `tsx`로 실행) + SheetJS |

백엔드 없음. 실행은 `npm run dev`(개발) / `npm run build && npm run preview`(로컬 확인).

## 4. 입력 데이터 형식

- 엑셀(.xlsx/.xls) 1시트, 첫 행이 헤더. 시트가 여러 개면 첫 번째 시트를 사용하고 안내한다.
- 필수 열: 사번, 이름, 기본급, 총지급액
- 선택 열: 부서, 직급, 연장·야간·휴일수당, 기타수당, 비과세, 국민연금, 건강보험, 장기요양, 고용보험, 소득세, 지방소득세, 실수령액, 월소정근로시간
- **열 매핑**: 업로드 후 헤더 이름을 표준 필드에 자동 추정(동의어 사전 + 공백·기호 제거 후 부분 일치 + 편집거리) → 사용자가 드롭다운으로 수정.
- 필수 열이 매핑되지 않으면 "점검 실행" 버튼 비활성.
- 선택 열이 없으면 해당 규칙은 건너뛰고 "열이 없어 점검하지 않음"으로 표시.
- 금액 셀: 숫자, 쉼표 포함 문자열, "원" 접미사 모두 숫자로 정규화. 빈칸은 `null`.

## 5. 점검 규칙

| ID | 내용 | 필요 열 | 기본값 | 심각도 |
|---|---|---|---|---|
| R1 | 전월 대비 총지급액 변동률 `|당월−전월| ÷ 전월` > 임계값 | 총지급액(양월) | 임계 20%, 높음 기준 50% | 20%초과~50%: 확인 / 50% 초과: 높음 |
| R2 | 최저임금 미달 `기본급 ÷ 월소정근로시간 < 최저시급` | 기본급 (+월소정근로시간, 없으면 209h) | 2026년 10,320원 | 높음 |
| R3 | 국민연금 공제 불일치 `|(총지급액−비과세)×근로자요율 − 실제공제| > 허용오차` | 총지급액, 국민연금 (+비과세, 없으면 0) | 4.75%, 허용오차 1,000원, 기준소득월액 상·하한 비움(미적용) | 확인 |
| R4 | 건강보험·장기요양·고용보험 공제 불일치 (R3 방식). 장기요양 = 계산된 건강보험료 × 장기요양 비율 | 총지급액 + 각 공제 열 | 건강 3.595%, 장기요양 13.14%, 고용 0.9% | 확인 |
| R5 | 인원 변동: 전월에만 있음(퇴사 처리 확인) / 당월에만 있음(입사 반영 확인) | 사번 | — | 참고 |
| R6 | 데이터 품질: 사번 중복, 필수 값 빈칸, 음수 금액 | 필수 열 | — | 높음 |
| R7 | 지급·공제 계산 정합성: 지방소득세 = 소득세 × 10%, 총지급액 = 지급 항목 합계, 실수령액 ≤ 총지급액 − 공제 | 소득세·지방소득세 / 지급 항목 / 실수령액·공제 (있는 것만) | 지방세 10원, 그 외 공제 허용오차 | 확인 (실수령 과다는 높음) |
| R8 | 비과세 한도 초과: 비과세 > 월 한도 | 비과세 | 200,000원 | 확인 |

세부 규칙
- R1: 전월 총지급액이 0 또는 빈칸이면 R1 대상에서 제외(R6가 잡음). 신규·퇴사자는 R1 대상 아님(R5).
- R3 기준소득월액 상·하한: 설정에 입력란을 두되 기본은 비움. 비어 있으면 "상·하한은 점검에서 제외합니다" 안내. 입력 시 `기준액 = clamp(총지급액−비과세, 하한, 상한)`.
- R4 장기요양: 공제 열이 있으면 `계산 건강보험료 × 비율`과 비교. 건강보험 열이 없으면 장기요양 점검도 건너뜀.
- R4는 하위 항목(건강/장기요양/고용)별로 개별 판정·설명하되 배지는 `R4` 하나로 표시하고 상세 패널에서 하위 항목을 나열.
- R6 사번 중복: 같은 파일 안에서 같은 사번이 2행 이상이면 해당 행 전부를 R6로 표시. 중복 사번 행은 전월 매칭(R1/R5)에서 제외.
- 계산값 반올림: 원 단위 10원 미만 절사(설정으로 변경 가능: 절사/반올림/없음). 허용오차가 흡수.
- **직원당 1행 병합**: 같은 직원(사번 기준, 중복 시 `사번#당월12행`, 사번 빈칸 시 `(사번없음)#당월12행`)에게 여러 규칙이 걸리면 예외 큐에 1행으로 합치고, 걸린 규칙을 배지로 나열. 행 심각도 = 걸린 규칙 중 최고 심각도(높음 > 확인 > 참고).

2026년 요율 기본값(설정에서 수정 가능)
- 국민연금 9.5%(근로자 4.75%), 건강보험 7.19%(근로자 3.595%), 장기요양 = 건강보험료의 13.14%, 고용보험 근로자 0.9%, 최저시급 10,320원
- 설정 페이지에 "공단 공시 기준으로 확인하세요" 안내 표시.

## 6. 화면 구성

1. **업로드** — 3단계 스테퍼(업로드 → 열 매핑 → 점검 실행)
   - 당월·전월 각각 드래그앤드롭 영역, 파일 검증 결과(시트 수, 행 수, 헤더 인식, 식별번호 차단 여부)
   - 열 매핑: 표준 필드 ↔ 원본 헤더 드롭다운, 자동 추정 신뢰도 표시, 샘플 값 미리보기 3행
   - 점검 대상 연도 선택(기본: 현재 연도) → 해당 연도 설정 적용
2. **요약 대시보드**
   - 규칙별 건수 카드(심각도 색 + 아이콘 + 텍스트), 미점검 규칙은 "열이 없어 점검하지 않음"
   - 처리 현황 도넛(대기/검토중/승인/보류)
   - 변동률 상위 10명 가로 막대(부호 포함)
   - "오늘 처리한 건수 · 평균 처리 시간" 카드
3. **예외 큐**
   - 표 열: 선택, 직원(사번·이름), 부서, 규칙 배지, 심각도, 상태, 메모 유무
   - 검색(이름·사번·부서), 규칙/심각도/상태 필터, 열 정렬
   - 행 다중 선택 → 일괄 "보류"
   - 행 클릭/Enter → 오른쪽 상세 패널
4. **상세 패널**
   - 전월·당월 값 비교 표(변동 셀 강조 + 변동액·변동률)
   - 규칙별 "왜 걸렸는지" 한 줄 설명 + 계산식(실제 숫자 대입)
   - 원인 드롭다운: 수당 변경, 입·퇴사, 소급 정산, 입력 오류, 정상 확인, 기타
   - 메모, [승인] [보류] 버튼, 변경 이력 타임라인
   - 처리 시간: 패널을 연 시각부터 승인/보류까지, 탭 비활성(`document.visibilityState === 'hidden'`) 시간 제외
5. **설정**: 규칙별 켜기/끄기, 임계값·허용오차, 연도별 요율·최저임금 표 편집(연도 추가 가능), 기본값 복원
6. **내보내기**: 엑셀(예외 목록 + 상태 + 원인 + 메모 + 처리 시간 + 걸린 규칙·설명), 인쇄용 요약 페이지(`@media print`)

상태 정의
- 대기: 점검 직후 기본값
- 검토중: 상세 패널을 처음 열었을 때 자동 전환
- 승인 / 보류: 버튼 처리. 승인·보류 후에도 다시 열어 변경 가능(이력에 남음)

## 7. 디자인 가이드

- 톤: 차분한 B2B 업무 도구. 흰 배경, 제목 네이비 `#1F3864`, 포인트 블루 `#2F5496`, 회색 계열 보조색
- 심각도: 높음(빨강 + ⛔/경고 아이콘 + "높음"), 확인(주황 + ⚠ 아이콘 + "확인"), 참고(회색-파랑 + ℹ 아이콘 + "참고") — 색만으로 구분하지 않음
- 금액: 우측 정렬, `tabular-nums`, 천 단위 쉼표, "원" 표기 / 변동률: 부호와 % (`+25.0%`, `−30.0%`)
- 8px 간격 체계, 카드 모서리 8px, 약한 그림자. 데스크톱 1280px 우선, 태블릿(768px)까지 깨지지 않게
- 빈 상태·로딩·오류 화면 모두 제공
- 키보드: 표 행 ↑/↓ 이동, Enter로 패널 열기, Esc로 닫기, 포커스 표시 명확
- 본문 대비 4.5:1 이상
- 한국어 문구는 짧고 구체적으로. 전문용어(기준소득월액, 비과세, 월소정근로시간 등)는 첫 등장 시 툴팁

## 8. 샘플 데이터 생성기 (Step 1에서 먼저 제작)

- 실행: `npm run gen:sample` → `sample/전월_급여대장.xlsx`, `sample/당월_급여대장.xlsx`, `sample/expected.json`(심은 오류 정답지)
- 가상 직원 40명(전월 기준), 이름은 가상, 식별번호 열 없음, 시드 고정(매번 같은 결과)
- 정상 직원: 전월 대비 총지급액 변동 ±5% 이내, 공제액은 설정 요율로 정확히 계산, 시급 ≥ 10,320원
- 심는 오류

| 규칙 | 인원 | 내용 |
|---|---|---|
| R1 | 4 | 총지급액 변동 +25%, +60%, −30%, −55% (공제는 변경 후 금액 기준으로 정확히 재계산 → R3/R4 미검출) |
| R2 | 2 | 시급 환산 9,800원, 10,100원 (기본급 = 시급 × 209) |
| R3 | 2 | 국민연금 공제액을 계산값보다 +5,000원 / −5,000원 |
| R4 | 2 | 건강보험 1명, 고용보험 1명 불일치(±5,000원) |
| R5 | 3 | 퇴사 1명(당월에서 사라짐), 신규 2명(당월에만 있음) |
| R6 | 2 | 사번 중복 1건(당월에서 한 직원이 다른 직원 사번으로 입력), 총지급액 빈칸 1건 |

- 합계 15명·15건 이상. 각 오류는 서로 다른 직원에게 심어 겹치지 않게 한다(정답 비교 단순화).
- 단위 테스트는 `expected.json`과 엔진 결과를 비교해 **누락 0건**, **정상 직원 오탐 0건**을 확인.

## 9. 구현 순서 (각 단계 종료 시 실행 방법·확인 체크리스트 제시 후 승인받고 다음 단계)

- Step 0: 폴더 구조·상태 모델 설계안 승인 ← **현재**
- Step 1: 프로젝트 세팅 + 샘플 데이터 생성기
- Step 2: 규칙 엔진(R1~R6) + 단위 테스트(화면 없이)
- Step 3: 업로드 + 열 매핑 + 식별번호 차단
- Step 4: 요약 대시보드
- Step 5: 예외 큐 + 상세 패널 + 처리 시간 기록
- Step 6: 설정 페이지 + 연도별 요율 관리
- Step 7: 엑셀 내보내기 + 인쇄 요약 + 전체 데이터 삭제 + 마감(빈 상태, 접근성)

## 10. 완료 기준

- 샘플 파일을 올리면 심은 오류 15건 이상이 모두 예외 큐에 나타나고, 정상 직원은 나타나지 않는다.
- 예외를 승인/보류한 뒤 새로고침해도 상태가 유지된다.
- 내보낸 엑셀에 원인, 메모, 처리 시간이 들어 있다.
- 열 이름이 다른 엑셀도 열 매핑으로 처리된다.
- 네트워크 탭에 외부 요청이 하나도 없다(개발 서버 HMR 제외, `preview` 빌드 기준). 공식 소식도 같은 주소(`/api/news`)로만 요청한다.
- 단위 테스트가 모두 통과한다.

## 11. 하지 말 것

회원가입·로그인(단, 관리자 로그인 화면 1개는 0장 결정 사항에 따라 예외), 서버·DB(Flask·SQLite 포함), 급여 계산 기능 자체, 4대보험·홈택스 연동, 실제 개인정보 사용, 요청하지 않은 기능 임의 추가.

---

# 부록 A. Step 0 설계안 (승인 대상)

## A-1. 폴더 구조

```
payroll-exception-queue/
├─ index.html
├─ package.json
├─ vite.config.ts            # Vitest 설정 포함
├─ tailwind.config.ts / postcss.config.js
├─ components.json           # shadcn/ui
├─ scripts/
│  └─ generate-sample.ts     # 샘플 엑셀 + expected.json 생성 (Node)
├─ sample/                   # 생성 결과물 (git 제외 가능)
├─ src/
│  ├─ main.tsx / App.tsx     # 라우팅(탭형): 업로드·대시보드·예외 큐·설정·내보내기
│  ├─ domain/                # ★ 순수 로직 (React·DOM 의존 금지)
│  │  ├─ types.ts            # 표준 필드, 행, 예외, 상태 타입
│  │  ├─ config/
│  │  │  ├─ defaults.ts      # 연도별 기본 설정(2026)
│  │  │  └─ resolve.ts       # 연도 → 적용 설정 계산
│  │  ├─ mapping/
│  │  │  ├─ synonyms.ts      # 표준 필드 동의어 사전
│  │  │  └─ guessMapping.ts  # 헤더 → 필드 자동 추정
│  │  ├─ parse/
│  │  │  ├─ normalize.ts     # 금액·빈칸 정규화, 매핑 적용
│  │  │  └─ detectPii.ts     # 식별번호 열 감지
│  │  ├─ rules/
│  │  │  ├─ r1-change.ts … r6-quality.ts
│  │  │  ├─ engine.ts        # runRules(): 규칙 실행 + 직원별 병합
│  │  │  └─ format.ts        # 설명 문구·계산식 문자열
│  │  └─ timing.ts           # 처리 시간 누적 계산(순수)
│  ├─ lib/
│  │  ├─ db.ts               # IndexedDB 래퍼 (get/put/clear)
│  │  ├─ xlsx.ts             # SheetJS 읽기/쓰기 어댑터
│  │  └─ format.ts           # 원·%·날짜 표시 포맷터
│  ├─ store/                 # zustand
│  │  ├─ sessionStore.ts     # 업로드·매핑·점검 결과
│  │  ├─ queueStore.ts       # 예외 상태·원인·메모·이력·처리시간
│  │  ├─ settingsStore.ts    # 연도별 설정
│  │  └─ persist.ts          # store ↔ IndexedDB 동기화
│  ├─ features/
│  │  ├─ upload/  dashboard/  queue/  detail/  settings/  export/
│  ├─ components/
│  │  ├─ ui/                 # shadcn 생성 컴포넌트
│  │  └─ common/             # SeverityBadge, Money, Percent, EmptyState, ErrorState, PrivacyBanner
│  └─ styles/index.css       # Tailwind + Pretendard + print 스타일
└─ tests/
   ├─ rules/*.test.ts        # 규칙별 단위 테스트
   ├─ engine.sample.test.ts  # 샘플 정답지 대조 테스트
   ├─ mapping.test.ts  detectPii.test.ts  timing.test.ts
```

원칙: `src/domain/**`은 React, DOM, IndexedDB를 import하지 않는다(ESLint `no-restricted-imports`로 강제). 테스트는 domain만 대상으로 Node 환경에서 실행.

## A-2. 핵심 타입 / 상태 모델

```ts
// 표준 필드
export type FieldKey =
  | 'empNo' | 'name' | 'basePay' | 'grossPay'                      // 필수
  | 'dept' | 'grade' | 'overtimePay' | 'otherAllowance' | 'nonTaxable'
  | 'pension' | 'health' | 'longTermCare' | 'employment'
  | 'incomeTax' | 'localIncomeTax' | 'netPay' | 'monthlyHours';  // 선택

export type ColumnMapping = Partial<Record<FieldKey, string /* 원본 헤더 */>>;

export interface PayrollRow {
  rowIndex: number;                 // 원본 엑셀 행 번호(2부터)
  empNo: string | null;
  name: string | null;
  values: Partial<Record<FieldKey, number | null>>; // 금액·시간
  dept?: string | null;
  grade?: string | null;
}

export interface PayrollSheet {
  fileName: string;
  period: 'prev' | 'curr';
  headers: string[];
  mapping: ColumnMapping;
  rows: PayrollRow[];
}

export type RuleId = 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6' | 'R7' | 'R8';
export type Severity = 'high' | 'check' | 'info';     // 높음/확인/참고
export type ExceptionStatus = 'pending' | 'reviewing' | 'approved' | 'onHold';
export type Cause = 'allowanceChange' | 'joinLeave' | 'retroactive'
                  | 'inputError' | 'confirmedNormal' | 'other';

export interface RuleHit {
  ruleId: RuleId;
  subId?: string;           // R4: 'health' | 'ltc' | 'employment', R5: 'left' | 'joined', R6: 'dupEmpNo' | 'blank' | 'negative'
  severity: Severity;
  summary: string;          // "총지급액이 전월보다 60.0% 증가"
  formula: string;          // "(4,800,000 − 3,000,000) ÷ 3,000,000 = +60.0% > 50%"
  fields: FieldKey[];       // 강조할 필드
}

export interface ExceptionItem {
  key: string;              // 사번. 중복 시 `${empNo}#당월${rowIndex}행`, 사번 빈칸 시 `(사번없음)#당월${rowIndex}행`
  empNo: string | null;
  name: string | null;
  dept: string | null;
  prev?: PayrollRow;
  curr?: PayrollRow;
  hits: RuleHit[];
  severity: Severity;       // hits 중 최고
  changeRate?: number;      // 대시보드 상위 10명용
}

export interface ReviewState {               // 사용자 작업 상태 (key별)
  key: string;
  status: ExceptionStatus;
  cause?: Cause;
  memo: string;
  activeMs: number;          // 누적 처리 시간(탭 비활성 제외)
  decidedAt?: string;        // ISO, 승인/보류 시각
  history: HistoryEntry[];
}

export interface HistoryEntry {
  at: string;                // ISO
  action: 'opened' | 'statusChanged' | 'causeChanged' | 'memoEdited' | 'bulkHold';
  from?: string; to?: string;
}

export interface RuleRunInfo {
  ruleId: RuleId;
  status: 'ran' | 'skipped' | 'disabled';
  skipReason?: string;       // "열이 없어 점검하지 않음: 국민연금"
  notes?: string[];          // 예: "월소정근로시간 열이 없어 209시간을 적용함"
  hitCount: number;
}
```

처리 시간 기록 방식
- 패널 열림 시 `segmentStart = performance.now()`
- `visibilitychange`로 hidden이 되면 `activeMs += now − segmentStart`, visible이 되면 `segmentStart` 재설정
- 승인/보류 시 마지막 구간을 더해 저장. 승인/보류 없이 닫으면 누적분만 저장하고 다음에 열면 이어서 누적
- 누적 계산은 `domain/timing.ts` 순수 함수(이벤트 목록 → ms)로 테스트

## A-3. IndexedDB 저장 구조

DB 이름 `payroll-exception-queue`, 버전 1

| Object store | key | 값 | 비고 |
|---|---|---|---|
| `session` | `'current'` | `{ prev: PayrollSheet, curr: PayrollSheet, year, ranAt, ruleRuns: RuleRunInfo[], exceptions: ExceptionItem[] }` | 점검 1회분(최신 1개만 보관) |
| `reviews` | `key` | `ReviewState` | 승인/보류·메모·이력·처리시간 |
| `settings` | `'app'` | `AppSettings` (A-4) | 사용자 수정본. 없으면 기본값 |
| `meta` | `'schema'` | `{ version: 1 }` | 마이그레이션 대비 |

- 원본 파일 바이너리는 저장하지 않고 정규화된 행만 저장
- 새 점검 실행 시 `session` 교체, `reviews`는 비움(확인 대화상자)
- "데이터 전체 삭제": `indexedDB.deleteDatabase()` + zustand 초기화 + 확인 대화상자
- 저장 시점: 상태 변경 시 300ms 디바운스로 기록

## A-4. 설정 객체 구조

```ts
export interface YearConfig {
  year: number;
  minHourlyWage: number;                 // 10_320
  defaultMonthlyHours: number;           // 209
  rates: {
    pensionEmployee: number;             // 0.0475  (총 0.095 는 표시용)
    healthEmployee: number;              // 0.03595
    longTermCareOfHealth: number;        // 0.1314
    employmentEmployee: number;          // 0.009
  };
  pensionBase: { min: number | null; max: number | null }; // 기본 null = 미적용
}

export interface RuleSettings {
  enabled: Record<RuleId, boolean>;
  r1: { threshold: number; highThreshold: number };          // 0.2, 0.5
  deductionTolerance: number;                                 // 1_000 (R3·R4 공통)
  rounding: 'floor10' | 'round' | 'none';                     // 기본 floor10
}

export interface AppSettings {
  years: Record<number, YearConfig>;    // { 2026: {...} }
  rules: RuleSettings;
}
```

- `domain/config/defaults.ts`에 2026년 기본값만 둔다. 화면에서 연도를 추가하면 직전 연도 값을 복사해 시작.
- 점검 대상 연도 설정이 없으면 점검 실행 전 "해당 연도 설정이 없습니다" 오류 표시.

## A-5. 규칙 엔진 인터페이스

```ts
export interface RuleContext {
  prev: PayrollSheet;
  curr: PayrollSheet;
  year: YearConfig;
  rules: RuleSettings;
  index: { prevByEmp: Map<string, PayrollRow>; currByEmp: Map<string, PayrollRow>; dupEmpNos: Set<string> };
}

export interface RuleOutput {
  run: RuleRunInfo;
  hits: Array<{ key: string; hit: RuleHit }>;
}

export interface Rule {
  id: RuleId;
  requiredFields: FieldKey[];             // 없으면 skipped
  evaluate(ctx: RuleContext): RuleOutput; // 순수 함수
}

export function runRules(input: {
  prev: PayrollSheet; curr: PayrollSheet; settings: AppSettings; year: number;
}): { ruleRuns: RuleRunInfo[]; exceptions: ExceptionItem[]; changeRates: { key; name; dept; rate }[] };  // changeRates: 대시보드 변동률 상위 10명용
```

- `runRules`는 인덱스 생성 → 규칙별 `evaluate` → key별 병합 → 심각도 내림차순·사번 오름차순 정렬
- 모든 규칙은 입력을 변경하지 않는다(테스트에서 `structuredClone` 비교로 확인)

## A-6. 테스트 계획(Step 2)

- 규칙별 경계값: R1 정확히 20%/50%, R2 정확히 최저시급, R3 허용오차 1,000원 경계, 열 없음 → skipped
- 샘플 대조: `expected.json`의 모든 (사번, 규칙)이 결과에 존재, 정상 직원 key는 결과에 없음
- 매핑 추정: 다른 헤더 이름 세트(예: "사원번호", "성명", "지급총액")로 필수 필드 매핑 성공
- 식별번호 감지: 열 이름 / 값 패턴 각각 차단
