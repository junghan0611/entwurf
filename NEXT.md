# NEXT — 0.85.0 출하 완료 → #170 복귀·전달

# RAIL — 현재 좌표

- [x] **1. #182 착지.** `55108544`(main, exact-SHA CI [48219726869](https://github.com/junghan0611/entwurf/actions/runs/48219726869) 4/4). opt-in `ENTWURF_HC_APP_SOCKET`: hc 터미널의 fresh call이 그 터미널을 보여주는 로컬 Herdr App에 새 탭을 caller 바로 뒤에 두라고 요청한다(`pi-extensions/lib/hc-app-placement.ts`, [rail §3b](docs/hc-launch-rail.md#3b-opt-in-herdr-app-placement-of-a-fresh-call-pi-extensionslibhc-app-placementts-182)).
- [x] **2. #182 실제 App 셀.** 2026-12-09 checkout@`55108544`(0.76.0 bump 미커밋, compiled bridge), 시험 전용 App 0.1.21·core 0.1.23. GLG가 탭 A의 Pi caller에 입력: Claude Code(`sonnet`) `placed: adjacent`, 선택 탭 유지, App `[A,N,B,C]`, callback nonce 일치, 첫 답 TEAL-182가 같은 garden id에서 도착(n=1, rail `182R/`). 첫 호출은 cwd 공백으로 `cwd-missing` 거절, 생성 없음.
- [x] **3. 0.76.0 prepare·make.** `v0.76.0` = `2f6914a0`, [GitHub Release](https://github.com/junghan0611/entwurf/releases/tag/v0.76.0). P5 1회차는 Codex birth 런처의 node 경로 소실로 BLOCKED, `install-codex-birth` 재설치 뒤 2회차 MUST 23/0/0.
- [x] **4. 0.76.0 npm 게시·확인.** GLG 게시. U2: `latest=0.76.0`, `repair=0.12.8-repair.1` 보존. registry TGZ SHA-256이 수용 후보와 같다(`1ec4d9b8…`). U3: sandbox `pi install`이 registry 패키지로 resolve되고 `--list-models entwurf` 6 모델, 오류 없음. 기존 peerDependencies 경고는 남는다.
- [x] **5. 0.77.0 출하(#183).** `v0.77.0` = `b6a75efa`. core마다 한 번 App을 연결하는 `entwurf hc-app connect|off|check`. 증거: CHANGELOG 0.77.0, `~/.local/share/entwurf-lab/077/`.
- [x] **6. 0.80.0 출하(#184).** Pi SDK 1.10.0·claude-agent-acp 0.117.1. 착지 `5ca729c0`·`05b9757e`(pi-images 0.1.0 L3 control), prepare `54536801` = `v0.80.0`, [GitHub Release](https://github.com/junghan0611/entwurf/releases/tag/v0.80.0). npm `latest=0.80.0`, `repair=0.12.8-repair.1`.
- [x] **7. [#185](https://github.com/junghan0611/entwurf/issues/185) 완료.** Pi 1.11.0 운영 전환 및 0.81.0 출하, 출하 후 README와 doctor 교정 착지.
- [x] **8. [#186](https://github.com/junghan0611/entwurf/issues/186) 운영 전환·0.82.0 출하 완료.** Pi 1.12.0 · Claude ACP 0.119.2와 Opus/Sonnet 5.6. [종결 기록](https://github.com/junghan0611/entwurf/issues/186#issuecomment-8117270121), CLOSED/COMPLETED.
- [x] **9. 0.85.0 출하 완료.** `v0.85.0`=`f53a8c1f`, npm `latest=0.85.0` 및 설치 검증 완료. Code Mode·내장 회상·Ctrl+G·App 옆 탭 재개·Pi 모델 표시 갱신. [#188](https://github.com/junghan0611/entwurf/issues/188)·[#189](https://github.com/junghan0611/entwurf/issues/189)·[#190](https://github.com/junghan0611/entwurf/issues/190) 완료로 닫힘.
- [ ] **10. [#170](https://github.com/junghan0611/entwurf/issues/170) 복귀·전달.** ← CURRENT: 첫 왕복 실측으로 돌아가 결과를 닫을지, 복귀 뒤 두 번째 왕복을 따로 잴지 정한다.
- [ ] **11. [#156](https://github.com/junghan0611/entwurf/issues/156) 입력 UX.** 휴대폰 여러 줄 붙여넣기 실측부터. #170과 인수·완료 조건을 묶지 않는다.

# NOW

- **Current:** npm `latest=0.85.0`, `repair=0.12.8-repair.1` 유지. Pi SDK 1.12.0·Claude ACP 0.119.2는 그대로. 실행 중인 운영 코디의 Code Mode 도구 목록에서는 `entwurf_recall` 1개, `durable_recall` 0개를 관측했다(원문 호출은 하지 않음). 다른 호스트 설치는 별도 확인.
- **후속 경계:** agent-config의 옛 회상 구현 정리는 해당 코디 몫이고, 업그레이드되지 않은 호스트는 기존 동작을 먼저 잃지 않게 한다. 런처에 새 플래그는 없다. [#191](https://github.com/junghan0611/entwurf/issues/191) ACP 0.120.1은 보류. Ctrl+G는 출하됐고 #156의 휴대폰 여러 줄 붙여넣기·제출 원문 복사는 별개다.
- **재현 대기 — Pi provider 전환 뒤 재개:** [#190 후속 보고](https://github.com/junghan0611/entwurf/issues/190#issuecomment-8247414397)는 Terra에서 Claude provider로 바꾼 Pi의 `entwurf resume` 실패를 말한다. 이번 모델 표시 수정과 별개이며, 거절 문구와 재현 없음. 다시 나오면 그때 런타임·원문 거절을 붙여 새 이슈로 판단한다.
- **pi-durable native module 경계:** garden ID로 다시 여는 `entwurf resume` 명령과 `entwurf_resume_call` 도구는 bridge-only라 `--native-module`을 복원하지 않는다(`pi-extensions/lib/resume-in-place.ts:48-49`, README pi-durable 절). 운영 pi-durable을 기존 agent-config 모듈과 함께 다시 열 때는, 필요할 때만, old owner 종료를 확인한 뒤 `entwurf pi-durable --session <native id> --native-module <absolute path>`로 연다. 어떤 운영 방식을 쓸지, 모듈 자동 복원을 둘지는 후속 고민이다. 모듈 자체는 agent-config 소유다. 다음 레인 순서 #170 → #156은 그대로다.
- **Next:** [#170 첫 실측](https://github.com/junghan0611/entwurf/issues/170#issuecomment-8240857957)(`a91dc8ee`, 모의 모델이지만 실제 호스트·브리지, CLI 1회와 호스트 API 20회 구분)에서 무재시작 대조와 idle 복귀 후 첫 왕복을 이미 확인했다. 그 결과로 #170을 닫을지, 첫·두 번째 왕복을 분리하는 한 비교를 더 볼지 GLG와 정한다. 다음 #156은 휴대폰 여러 줄 텍스트부터. #179 Orca는 자동 복원 중복 소유 한 셀을 잴 때, #150 Cloudflare는 승인된 기존 endpoint와 접수/회신 계약이 올 때 재개. agy ACP 비활성화와 Herdr npm re-pin은 별도.
- **#181 남은 것:** 나머지 6쌍 U, hc 안 retire는 GLG가 대상을 지명할 때만, pi-durable retire는 backend gap(Table 1a).
- **#182 사용 기록(1–2주, upstream 이월):** 이슈는 닫고, opt-in App 배치를 평소 일에 1–2주 써 본 뒤 upstream(Herdr 쪽) 제안 여부를 정한다. 기록할 것: 배치 결과(`placed:` 값), 탭을 건드려 어긋난 경우, 닫기·전환에서 놀란 일. 실제 셀은 Pi → Claude Code 한 쌍 n=1. 다른 caller×target, 설치본 bridge, pane·space 닫기, detach, 원격 core, App 창 둘은 미측정([workbench](docs/workbench-rails.md) #182 단락). 셀 뒤 시험 탭들은 core 기록상 `killed`(N은 exit 129, 나머지 SIGHUP)로 끝났고 App도 종료됐다. 누가 어떤 동작으로 닫았는지는 기록 밖이다. 시험 core `t182R`(herdr-core serve)은 남아 있고 정리는 GLG 몫이다.
- **다른 레일:** [#179 후속 댓글](https://github.com/junghan0611/entwurf/issues/179#issuecomment-7253795398)은 첫 Core/App 지원에서 미검증인 칸의 인계다. [작업대 대칭 표](docs/workbench-rails.md)를 따른다. 현재 Herdr lock은 `herdr-checkout` 검증용이며 마지막 npm pin은 0.70.0(아래 RECENT).
- **별도 레일 / [#156](https://github.com/junghan0611/entwurf/issues/156)·[#170](https://github.com/junghan0611/entwurf/issues/170):** SDK 기준선만 공유한다. #156의 입력별 검증은 Entwurf SHA/패키지·SDK 버전 세트·carrier·OS를 고정하고 `SDK 제공 → 셸 연결 → 실제 키 조작 성공`을 구분한다. #170의 복귀 벤치마크와 순서·인수·완료 조건을 묶지 않는다.
- **#156 휴대폰 텍스트:** GLG 보고: 휴대폰에서 여러 줄을 Oracle 세션에 붙이면 Claude Code는 한 덩어리로 받지만 일반 Pi는 줄별로 제출한다. agent-config의 `pi-extensions/raw-paste.ts`가 일반 Pi에서 명시적으로 켜는 우회이고 durable에는 없다. 그 구현에는 마커 없는 여러 줄의 버퍼링과 tmux 개행 재인코딩 처리가 있다(소스, 현 증상 재현 아님). 같은 경로에서 합성 본문으로 `Claude Code / 일반 Pi 기본·rawpaste / durable`을 비교한다. 성공은 여러 줄이 초안 하나, 명시 Enter 전 제출 0, Enter 후 정확히 한 번. 표준 paste나 확인된 셸 결함은 Entwurf; 마커 없는 기기별 입력 추정·개인 토글은 agent-config 우선. 추정기를 기본으로 켜거나 기존 prototype patch를 복제하지 않는다. 현재 seam으로 durable에 이식할 수 있는지는 별도 확인.
- **#156 원문 회수:** 저장된 제출 원문을 사용자가 읽고 복사하는 동작도 별도로 검토. 초안 유지, 읽기만, 재제출·모델 턴 없음. SDK 소유의 정식 조회를 우선하고 외부 라이브 SQLite·새 transcript 권위는 금지. 저장 본문의 여러 줄·코드펜스 정확성, active/이전 페이지 범위, 출처 불명 항목을 구분한다. 이슈의 완료점은 세 동작 대조와 첫 leaf·완료 기준·검증/설치 게이트에 대한 GLG 합의다. `/inputs`는 후보일 뿐 확정 아님. [이월된 U4/U16](https://github.com/junghan0611/entwurf/issues/156#issuecomment-7069232824)은 일반 Pi의 ACP 별도 실측이며 durable ACP 통합은 PAUSED.
- **#170 첫 관측:** [실측 기록](https://github.com/junghan0611/entwurf/issues/170#issuecomment-8240857957): 짧은/긴 이력, 무재시작 대조와 idle 수신자 정상 재개 후 첫 nonce 왕복. 준비, 수신자 모델 입력, 원 발신자에게 답 도착을 분리했다. CLI 1회와 호스트 API 20회는 합산하지 않는다. 강제종료·멀티호스트·복구 중 전달은 미측정, 압축 전 원문을 찾아 판단을 고치는지는 별도 질문이다.
- **실무코디 인수 / #156 텍스트 worker:** 1.6.1 durable의 Alt+Enter에서 확인했던 `getText()`는 현 소스에서 `getExpandedText().trim()`으로 바뀌었다(`pi/pi-durable/src/experimental/durable/tui.ts`, `app.message.followUp`). 휴대폰의 마커 없는 paste는 별개다. 클라이언트·붙여넣기 방식(키/메뉴)·mux 유무를 받아 합성 텍스트가 어디서 끊기는지 확인한다. 운영 stdin·클립보드·대화 DB 수집 없음.
- **#156 로컬 이미지:** 1.8.0 후보에 로컬 이미지 붙여넣기 연결이 들어갔다(`0762d69f`); 합성 PNG는 loopback에서 `image_url`로 확인했다(`pi-durable-image-paste.test.ts`). 노트북의 실제 클립보드·키 조작은 별도 확인이며 휴대폰 이미지→Oracle은 범위 밖이다. 경로 삽입만으로 모델에 이미지가 전달됐다고 세지 않는다. 개인별 Emacs/Org 내보내기·키 편의는 agent-config. SQLite나 모델 도구로 우회하지 않는다.
- **Do not touch:** 운영 세션·profile, SDK pin·설치, 출하 바이트, commit/push는 이 계획 정리로 승인된 것이 아니다.

# RECENT

- **2027-01-01 · 0.85.0 출하:** `v0.85.0`=`f53a8c1f`, [준비 SHA CI 4/4](https://github.com/junghan0611/entwurf/actions/runs/53019595876), P5 MUST 23/0/0·BEHAVIOR 1/0/0, Windows·Linux 수용 TGZ `7225c60751cf…`. GLG 게시, registry 바이트 일치와 격리 설치·모델 목록은 Opus 검증(`~/.local/share/entwurf-lab/085/HANDOFF-0.85.0.md`), dist-tag는 코디 재확인. [릴리즈 노트](https://github.com/junghan0611/entwurf/releases/tag/v0.85.0).
- **2026-12-27 · 네이티브 Claude Code 설정:** `7570bac2`가 Entwurf가 추가한 `Monitor`·`TaskOutput`·`TaskStop` 거부만 다음 setup에서 걷는다. 기존 사용자 거부, `Agent`, Claude ACP 도구 4종은 그대로. npm 0.82.0 이후 변경(`CHANGELOG` 0.85.0 Changed). 기본 턴/Gmail 커넥터는 유지하기로 했다는 Opus 보고가 있어 작업 레일에서 뺐다. P5에서 관측한 비용 차이는 `082/HANDOFF-0.82.0.md` 참조. 대화형은 미측정.
- **2026-12-27 · 0.82.0 출하(#186):** 착지 `c36ec343` CI 4/4 → `v0.82.0`=`ba8a34b7` CI 4/4. P5 1차 BLOCKED(Claude 비용·Codex 용량), 승인된 2차 MUST 23/0/0·BEHAVIOR 1/0/0; Windows/Linux 수용 TGZ `270e1c4c…`. GLG npm 게시, Opus registry·격리 설치 검증(`~/.local/share/entwurf-lab/082/u3.log`). ACP 5.5와 0.64.0~0.77.0 Fable의 `/new` 경계는 [릴리즈 노트](https://github.com/junghan0611/entwurf/releases/tag/v0.82.0). 네이티브 Claude Code는 별개.
- **2026-12-27 · 서사 인계:** `4e226ca5`를 `main`에 올려 [대화 색인](docs/dialogues/README.md)에 ChatGPT 읽기본 두 편을 연결했다. 운영코디·ff0·Sol의 기억이 후편 앞에 있으며, 전체 원본은 추가하지 않았다. 새 계정의 형제에게 넘기는 것은 GLG 몫이다.
- **2026-12-23 · 0.81.0 출하(#185):** `v0.81.0`=`c6077551`, 준비 SHA CI 4/4, P5 MUST 23/0/0·BEHAVIOR 1/0/0. Windows·Linux 수용 TGZ `c07462c0…`와 registry 바이트 일치, 격리 Pi 1.11.0 설치 및 모델 6개 확인(기존 peer 경고 남음). 증거 `~/.local/share/entwurf-lab/081/HANDOFF-0.81.0.md`.
- **2026-12-23 · 출하 후:** README 정리 `44fff141`, doctor `97ec4fbc`([CI 4/4](https://github.com/junghan0611/entwurf/actions/runs/51257461040), PARTIAL 4/4, 로컬 FULL 미실행). 미신뢰 폴더의 미검사는 WARN으로, 실제 연결·도구 조회 실패는 FAIL로 분리. 수정은 현재 소스에만 있고 npm 0.81.0에는 없다.
- **2026-12-13 · 0.80.0 출하(#184):** prepare `54536801`, tag·GitHub Release·npm `latest`. 각 단계 결과:
  - 착지 exact CI: `5ca729c0` 위 L3 control(pi-codemode 1.3.0)이 `ERR_PACKAGE_PATH_NOT_EXPORTED`로 RED(49072721824) → `05b9757e`가 pi-images 0.1.0을 control로 심어 green(49074817130).
  - P4 `check:full` 1108s exit 0(격리 fixture). nm seal 이동은 vitest가 만든 빈 `.vite-temp` 하나로 진단했다(제외 재계산이 전 값과 일치).
  - P5 1회차는 static `check-bridge-delivery` RED(checkout 전환으로 source mtime이 dist보다 새로움; managed build 생략이 원인) → 한 번 중단, managed `build-bridge`(manifest 불변) → 2회차 `--cut` MUST 23/0/0, BEHAVIOR 1/0/0, `cut: OK`.
  - S6 새 측정 @`05b9757e`(receipt `85693d7d…`, OpenClaw 2026.12.10, home `oracle-native/gpt/agent:gpt:main`, 10 pass, compact-reset 미측정).
  - M0 `check:full` 1111s exit 0, M2 CI 49083966270 4/4, M3w run 49085293744 3잡 green, `check-install-container` PASS(TGZ `ad7c60a3…`).
  - U2: `latest=0.80.0`, `repair=0.12.8-repair.1`, registry TGZ SHA-256이 수용 후보와 같다. U3(Terra 측정): sandbox Pi 1.10.0 registry 설치 PASS, `entwurf` 6 모델, unknown provider 없음, compiled bridge 파일 존재(실행 안 함). host-provided peer 경고(4개 패키지) 재현, npm allowScripts 경고는 별개.
  - ACP 증거 범위: adapter 0.117.1은 raw harness(Claude만, 2026-12-12)와 checkout release gate LIVE로 측정. 설치본 ACP 턴은 미측정. agy 1.5.30은 raw 1턴 Hydrogen만, Flash 행은 유지·미재측정.
  - 증거: CHANGELOG 0.80.0, `~/.local/share/entwurf-lab/080/HANDOFF-0.80.0.md`. 후보·U0·U2·U3 영수증은 `~/.local/state/entwurf-releases/0.80.0-54536801d863/candidate.W6I7tx/`.
- **2026-12-10 · 0.77.0 출하(#183):** prepare `b6a75efa`. P4 `build-bridge` 뒤 `check:full` 1158s exit 0, S6 새 측정 @`c357d318`(receipt `f8f89a24…`, OpenClaw 2026.12.6, compact-reset 미측정), P5 `--cut` MUST 23/0/0, BEHAVIOR 1/0/0(log `ada58775…`). 증거: CHANGELOG 0.77.0, `~/.local/share/entwurf-lab/077/`.
- **2026-12-09 · 0.76.0 출하:** prepare `2f6914a0`, tag·GitHub Release·npm `latest`. 각 단계 결과:
  - P4 `check:full` 1142s exit 0(seal `bc924ea5112e56dc`, P5 판정까지 불변)
  - S6 새 측정 @`55108544`(receipt `f63f3873…`, OpenClaw 2026.12.5, compact-reset 미측정)
  - P5 1회차 `cut: BLOCKED (MUST FAIL)`: `smoke-codex-fresh-live` callback 300s timeout. Codex birth 런처가 박아 둔 node(`/nix/store/r865…-user-environment/bin/node`)가 12-08 NixOS 세대 전환 뒤 사라져 birth가 exit 1, Codex record 없음, bridge가 sender identity로 거절. GLG 승인으로 `install-codex-birth` 재설치(hooks.json 불변, trust 유지). 2회차 MUST 23/0/0, BEHAVIOR 1/0/0. 1회차는 합산하지 않았다.
  - M0 `check:full` 1146s
  - M2 CI 48263224569 4/4
  - M3w run 48265545881 3잡 green
  - `check-install-container` PASS. 같은 TGZ를 GLG가 게시했다.
  - 증거: CHANGELOG 0.76.0, `~/.local/share/entwurf-lab/076/`. 후보와 U0 영수증은 `~/.local/state/entwurf-releases/0.76.0-2f6914a05103/`.
- **2026-12-09 · #182 착지와 실제 App 셀:** 단계마다 따로 기록했다. 결정적 테스트(15 HCA, HCF-APP, HCL-ADMISSION-BEFORE-WRITE), 시험 App·core에서 stub 런타임으로 한 journey(`182L/`), 착지 전 PARTIAL(visible-resume 278/278, fresh-call-provider 39/39 @`ce8be1b3` 후보), sandbox FULL, 착지 `55108544`, 실제 셀(`182R/`). 문서: [rail §3b](docs/hc-launch-rail.md#3b-opt-in-herdr-app-placement-of-a-fresh-call-pi-extensionslibhc-app-placementts-182), [workbench](docs/workbench-rails.md), `plugins/herdr-core/README.md`.
- **2026-12-07 · 0.75.0 출하:** prepare `922d4fd4`, tag·GitHub Release·npm `latest`. 각 단계 결과:
  - P4 `check:full` 1246s exit 0
  - P5 `--cut` MUST 23/0/0, BEHAVIOR 1/0/0
  - M0 `check:full` 1223s
  - M2 CI 47742021374 4/4
  - M3w run 47743954212 3잡 green
  - `check-install-container` PASS. 같은 TGZ를 GLG가 게시했다.
  - 정정: Pi 1.8.0 SDK set은 0.72.0부터 출하됐다. 문서의 'unreleased' 문구는 Release 본문에서 정정했고, 출하 후 이 커밋에서 문서도 고쳤다.
  - 증거: CHANGELOG 0.75.0, `~/.local/share/entwurf-lab/075/`. 후보와 U0 영수증은 `~/.local/state/entwurf-releases/0.75.0-922d4fd4fc20/`.
- **2026-12-07 · #181 착지와 운영 3셀:** HC 터미널 안의 `entwurf_fresh_call`이 같은 core에 새 터미널 하나를 연다(pi·pi-durable·claude-code, `hcRunOnCallerCore` 공유). 체크포인트 PARTIAL @`24791c3f`: fresh-call-provider 20/20, agent-guidance-beside 14/14(revision 28로 못 따라온 mutant 한 줄을 착지 전에 고침). 로컬 FULL 대신 branch exact-SHA CI의 `check:full`(runner FULL, 코디 승인). 운영 창: `dist` 재빌드, 별도 test core, GLG 직접 입력, 3셀 12/12, test core 정상 정지, record 4개 보존, retire 없음. 브랜치 NEXT는 `~/.local/share/entwurf-lab/181/handoff/`에 보존.
- **2026-12-06 · `entwurf resume` 제자리 열기 확장:** 운영자 CLI가 dormant pi·Claude Code 대상도 부른 터미널에서 연다(`73ca74c5`, `pi-extensions/lib/resume-in-place.ts`). 돌아온 것이 관측되지 않은 pi/Claude 자식이 살아 있으면 per-gid 락을 그 자식 종료까지 쥔다. 후보 tree `1e894917`: PARTIAL `check-mux-resume-call` 18/18, `check-entwurf-v2-visible-resume` 277/277, frozen `check:full` 1214s exit 0(사설 디렉터리를 `/tmp`로 bind). 첫 FULL은 사설 `TMPDIR` 아래 소켓 경로 111바이트로 `check-codex-native-push` listen EINVAL이었고, 그 gate의 뿌리를 리터럴 `/tmp`로 고정했다(긴 `TMPDIR`에서 그 gate만 재실행 green). PTY 74개는 stub 증거이며 실제 pi/claude LIVE, 실제 `claude` 훅의 직접 자식 arm, 락 유지 중 부모 사망은 미측정.
- **2026-12-05 · OpenClaw one-Home 정책 정리:** 봇마다 `agent:<agentId>:main` 하나만 Entwurf에 연결한다. 옛 GPT 주소(`agent:gpt:entwurf`)는 drain 증명 없이 정책으로 폐기했고(`c7f41799`, [절차](docs/setup-clean-host.md#register-the-bots-existing-main-session)) 운영 코디가 `oracle-native` 7 Home을 맞췄다. 다음 release의 `check-openclaw-home-receipt`는 `ENTWURF_OPENCLAW_HOME_TARGET`에 main Home을 넣는다: 0.71.0까지의 receipt 대상이던 옛 GPT 책상은 더 이상 주소가 아니다.
- **2026-12-05 · Home permit fence 걷음:** 정책으로 폐기하므로 birth·발신·수신을 감싸던 staged Home permit(`b358fdee`·`2edddcc8`·`189bee31`)을 되돌렸다. provision된 Home도 provision 명령도 없었다. `207e0ef2`의 handoff 분류는 남는다. frozen 후보 `check:full` 1216s exit 0; qualification kill-power는 다시 재지 않았다. 같은 날 `check-meta-doctor-oracle`의 `grep -q` 프로브 일곱 곳을 끝까지 읽게 고쳤고(`f50a1ace`), 0.72.0 prepare를 가리던 `/tmp`의 떠돌이 npm root(0.64.1 사본)를 지웠다.
- **2026-12-03 · #180 착지:** 운영자 CLI `entwurf resume`가 pi-durable 대상을 부른 터미널에서 foreground child로 연다(`pi-extensions/lib/resume-in-place.ts`); pi/Claude Code는 `resume-same-terminal-unsupported-backend`로 명명 거절, `entwurf_resume_call`은 배치 leaf 그대로. 증거: beside 11+13 QK, `check-resume-in-place-pty` 11셀·51 단언 통과(stub child, 사설 PTY), PARTIAL visible-resume 271/271·peer-presentation 30/30·install-surface 44/44(후보 diff `9679d3a4…`, 영수증 `/tmp/entwurf-180.aFqM2Q/partial2/`). Herdr `herdr-latest-acquire`의 두 체크포인트를 같은 통합에 포함(미구현 latest writer는 추가하지 않음). 브랜치 NEXT는 `~/.local/state/entwurf-handoffs/`에 보존 후 삭제.

- **2026-11-29 · 0.70.0:** [릴리즈](https://github.com/junghan0611/entwurf/releases/tag/v0.70.0), FULL 통과·필수 LIVE 23/23·[exact-SHA CI 4/4](https://github.com/junghan0611/entwurf/actions/runs/46245895468). GLG가 게시, `latest`=0.70.0·`repair`=0.12.8-repair.1. 레지스트리 tarball은 수용 후보와 해시가 같고, Pi 1.6.1 격리 설치 U3 통과(`~/.local/share/entwurf-lab/070/publish/u3.log`). Oracle Claude `meta-bridge`는 착지 후 갱신했고 진단 PASS(`070/writers/`); 운영 Codex 데몬은 되살리지 않았다.
- **2026-11-29 · Herdr re-pin 0.70.0:** `plugins/herdr/runtime-lock.json`이 npm `@junghanacs/entwurf@0.70.0`(registry sha512 = `dist.integrity`)을 가리킨다. 이전 pin은 0.64.2. 증거는 CHANGELOG `v2026.11.29-herdr.0.70.0` 항목.

# 이전 레일 — 출하 기록

- [x] **1–8. 0.61.0·0.62.0 cut과 Herdr re-pin.** 증거는 CHANGELOG 0.61.0·0.62.0 Release evidence와 Herdr snapshot 항목에 있다.
- [x] **9. 0.62.0 뒷정리.** 수정은 CHANGELOG `## Unreleased`에 있다. 남아 있던 PARTIAL은 뒤 후보에서 측정했다: set-model-readback 212/212 @`4e6045e5`(acp-step8 mutant 포함), visible-resume 137/137 @`d379a6f0`(herdr·mux resume 테스트 포함), mux-resume-call @`52c95685`.
- [x] **10. #173 resume CLI.** main `e2cb4709`. C1–C4, P1(owner pid가 없으면 ps 생략, peer-facts 약 9s→0.72s), P2(peers·선택기에서 북마크·live·activity 우선, test room과 넘친 행은 수만), mutant 정정 `d379a6f0`, smoke-pi-attach 격리 `e2cb4709`. PARTIAL 8 group green(`~/.local/share/entwurf-lab/173/receipts/`). 동결 FULL `e2cb4709` 1177s exit 0. A7 LIVE는 #173 댓글 7147835601에 있다.
- [x] **11. #174 resumed Fable alias.** main `4e6045e5`. Sol GO(Blocker 0, Defect 0). PARTIAL set-model-readback 212/212, probe-ordering 1/1 @`4e6045e5`(receipts `~/.local/share/entwurf-lab/174/receipts/`). 나머지 13 group은 바뀐 subject에서 find 불일치 0건이라 돌리지 않았다. 동결 FULL `4e6045e5` 1173s exit 0(dist는 같은 SHA에서 빌드). 제품 LIVE pi-smoke Fable: after-compaction과 reopen 모두 `resuming → session ready model=claude-fable-5-2 → sending prompt`, acpSessionId 하나, 14/15(`174/green/`). 수정 전 RED는 #174 댓글 7147841663. 대조군 agy Gemini 4 pi-smoke: compaction→resume에서 readback 거부가 없었다(n=1, `174/control-agy/`). value 비교 삭제 mutant는 정적으로는 잡히지만 측정하지 않았다(Sol).
- [x] **12. 형제 재시작 확인.** 6f4ebe를 GLG가 다시 열었고, 첫 턴이 `session ready model=claude-fable-5-2`로 통과했다(11:30 KST). 다른 형제는 재시작이 필요 없었다. 11:57 tmux 서버 SIGSEGV(원인 미확인) 뒤 GLG가 `entwurf` 세션을 새로 만들었다.
- [x] **12a. #175.** main `df7075d1`. B1 `dcd126f1`(quit이 lease 해제를 끝까지 기다린다), A1 `039699c5`(Pi compaction 뒤 같은 vendor 세션에 `/compact` 한 번), C `887a821d`(length anchor를 Pi가 뺀 답은 새 검증 입력을 기다린다). 영향 PARTIAL 11 group 447/447 killed, control ok, 모두 head `2d0b70d1` surface `a59ba979`(`~/.local/share/entwurf-lab/175/accept/receipts/`). set-model-readback 1차는 끝 구간 부하로 60s bound HANG 8개, group-RED 246/254였다(`accept/run1/NOTE.md`). bound를 올리지 않고 같은 후보에서 다시 재서 254/254였다. 동결 FULL `2d0b70d1` 1212s exit 0. 제품 LIVE(sandbox, n=1)는 `accept/live/RESULT.md`에 있다. genuine ACP `max_tokens`는 두 rail 모두 관측하지 못했고, C는 합성 증거뿐이다.
- [x] **13. prepare 0.63.0.** `1f0d95e1`. 앞선 커밋 `ecb55abc`(setup 문서 한 문장), `6fb7e128`(Herdr checkout carrier, check-dep-versions PARTIAL 12/12). seal `46eeb628e93f28c5`: P4 check:full 1197s exit 0. P5 2차 MUST 23/0/2, BEHAVIOR 1/0, `cut: BLOCKED (MUST SKIP)`. SKIP 2개(`smoke-codex-fresh-live`, `check-openclaw-home-receipt`)는 GLG가 이번 cut에서 뺐다(openclaw·codex 경로 변경 0개, 호스트 자원). P5 1차는 운영 OMP receiver가 낡아 `smoke-omp-receive-live` FAIL이었고, `install-omp-receive`로 올렸다. 증거와 PARTIAL 28줄은 CHANGELOG 0.63.0 Release evidence에 있다. 로그는 `~/.local/share/entwurf-lab/063/`.
- [x] **14. make 0.63.0.** M0 check:full 1188s exit 0. exact-SHA CI run 45637943500 4/4. Windows preview run 45640893928(build-addon·pack·preview success). 후보 `~/.local/state/entwurf-releases/0.63.0-1f0d95e15f9a/candidate.79ztOn/junghanacs-entwurf-0.63.0.tgz` sha256 `eb0af196e2a769a4add68f00333c853d6491488ce693597b2bd9997297f37e96`. container 수용 node:24-bookworm image `sha256:50761d4a62ac…` repoDigest `node@sha256:9d266751ca3d…`. tag `v0.63.0` = `1f0d95e1`. U0 receipt `publish-u0.cFOufj`(그 후보 옆, latest 0.62.0, repair 0.12.8-repair.1, 2026-11-25T15:09:38Z).
- [x] **15. GLG publish.** U2: `latest`=0.63.0, `repair`=0.12.8-repair.1 유지(U0 receipt `publish-u0.cFOufj` 대조). registry tarball sha256 = 후보 `eb0af196…`, sha512·sha1 = `dist.integrity`·`dist.shasum`. U3: sandbox registry 설치(host Pi 1.6.0)에서 entwurf 6행, provider 오류 없음(`~/.local/share/entwurf-lab/063/publish/u3.log`). GLG의 새 노트북에는 0.63.0 registry(소비자) 버전만 설치한다. 그것이 installed-consumer LIVE(Pi 1.6.0)의 첫 측정이다. 형제 재시작: 새 버전이 필요한 것은 ACP 세션을 이어 가는 형제뿐이다. 0.62.x writer는 `vendorCompaction` 칸을 다시 쓸 때 지우므로, 그 세션을 이어 가기 전에 ACP writer를 먼저 올린다.
- [x] **16. Herdr re-pin.** `581d0b53`: `runtime-lock.json` npm 0.63.0(registry sha512 = integrity), `VERSION-MENTIONS-HERDR-LOCK` npm 버전 형태 복귀(PARTIAL check-dep-versions 12/12, receipt `c7564d955968`). exact-SHA CI run 45662577079 4/4. snapshot tag + GitHub release `v2026.11.26-herdr.0.63.0`(Latest는 v0.63.0 유지). P9: 이번 P5의 `/tmp/entwurf-s2b-overlay-*` 2개(48K)만 회수했다. 이전 lane의 `/tmp/entwurf-qualify-*` 4개(11/16–11/22)는 범위 밖이라 두었다. reparented `/tmp` holder 1개는 운영 agent emacs daemon이다.
- [x] **17. #176.** 브랜치 `feat/176-picker-pi161-acp0112` 17커밋. frozen floor @`0d512d35`: PARTIAL check-dep-versions 12/12, check-pack-pin-matcher 2/2, check-peer-presentation 30/30, check-acp-vendor-rejection 9/9, check-acp-set-model-readback 263/263, check-entwurf-v2-visible-resume 151/151(receipts `~/.local/share/entwurf-lab/176/final/`), FULL exit 0 1185s. 리뷰 Codex `20261126T090855-59b82c`, 885314. 운영 컷오버 영수증 `~/.local/share/entwurf-lab/176/cutover/receipt.md`.
- [x] **18. land.** `e98584dc` fast-forward push, exact-SHA CI run 45803408131 4/4.
- [x] **19. prepare 0.64.0.** `5d265634`. 앞선 커밋 `c37f3c77`(Herdr checkout carrier; 빠뜨려서 첫 P4가 `HPB-DEFAULT-LOCK-READ`로 잡았다). seal `2e47e332497ec0b7`: P4 check:full 1182s exit 0. P5 2차 MUST 25/0/0, BEHAVIOR 1/0, `cut: OK`. 1차는 managed Codex daemon의 seat가 죽은 tmux 좌표라 `smoke-codex-fresh-live` FAIL이었고, GLG가 daemon을 내린 뒤 전용 tmux의 `entwurf codex-app-server`(gpt-6.1-terra)로 다시 쟀다. OpenClaw home receipt `receipt-0.64.0-c37f3c77`. 증거는 CHANGELOG 0.64.0 Release evidence, 로그는 `~/.local/share/entwurf-lab/176/prepare/`.
- [x] **20. make 0.64.0.** M0 check:full 1180s exit 0. exact-SHA CI run 45824698457 4/4. Windows preview run 45827121941. 후보 `~/.local/state/entwurf-releases/0.64.0-5d265634d7a6/candidate.OHNqPz/junghanacs-entwurf-0.64.0.tgz` sha256 `99d6932c…`, container 수용(node:24-bookworm). tag `v0.64.0`, GitHub release. U0 receipt `publish-u0.w0n7Nk`.
- [x] **21. GLG publish와 Herdr re-pin.** U2 `latest`=0.64.0, `repair` 유지. registry tarball sha256 = 후보, sha512·sha1 = integrity·shasum. U3 sandbox registry 설치(host Pi 1.6.1) entwurf 6행, provider 오류 없음. Herdr re-pin은 CHANGELOG `v2026.11.26-herdr.0.64.0` 항목. `docs/durable-native-support.md` SDK 문단(B 🌀 발견)도 같이 고쳤다. Codex managed daemon은 되살리지 않는다(GLG 2026-11-26).
- [x] **22. 0.64.1 cut.** release 스킬 보강 `4b1e6099`(exact-SHA CI run 45925165905 4/4). P3의 새 lock 확인이 `runtime-lock-incoherent`로 설계대로 멈췄고 carrier `fcaac7b9`(check-dep-versions PARTIAL 12/12, receipt `15dfb0eeaaeb`)를 따로 커밋했다. prepare `bc16e414`: P4 1187s exit 0, P5 MUST 25/0/0, BEHAVIOR 1/0, `cut: OK`(OpenClaw receipt `receipt-0.64.1-fcaac7b9`). make: M0 1176s exit 0, exact-SHA CI run 45933185199 4/4, Windows preview run 45934342102, 후보 `~/.local/state/entwurf-releases/0.64.1-bc16e4149e25/candidate.Wrc9kg/junghanacs-entwurf-0.64.1.tgz` sha256 `e891572f…`, tag `v0.64.1`, GitHub release. GLG publish 뒤 U2 `latest`=0.64.1, `repair` 유지; U3 sandbox registry 설치 entwurf 6행. Herdr re-pin은 CHANGELOG `v2026.11.27-herdr.0.64.1` 항목.
- [x] **23. 0.64.2 cut.** R25 guidance `854da09a`(exact-SHA CI run 46004078564 4/4). P3 lock 확인이 `runtime-lock-incoherent`로 멈췄고 carrier `86471960`(check-dep-versions PARTIAL 12/12, receipt `99ac2fcb22f3`)를 따로 커밋했다. prepare `700543fa`: P4 1166s exit 0, P5 MUST 25/0/0, BEHAVIOR 1/0, `cut: OK`(OpenClaw receipt `receipt-0.64.2-86471960`; Codex는 GLG 승인으로 managed daemon을 내리고 전용 tmux의 `entwurf codex-app-server` pid 34720, Codex 0.172.0). make: M0 1168s exit 0, exact-SHA CI run 46076983977 4/4, Windows preview run 46078232761, 후보 `~/.local/state/entwurf-releases/0.64.2-700543fa6dbe/candidate.VLHWza/junghanacs-entwurf-0.64.2.tgz` sha256 `27a967c6…`, tag `v0.64.2`, GitHub release. GLG publish 뒤 U2 `latest`=0.64.2, `repair` 유지; U3 sandbox registry 설치 entwurf 6행. Herdr re-pin은 CHANGELOG `v2026.11.28-herdr.0.64.2` 항목.
# 열린 관찰 (일을 열지 않음)

- **Codex birth 런처의 node 경로 (2026-12-09, 0.76.0 P5).** `install-codex-birth`는 `command -v node`를 `cd -P`로 풀어 user-environment store 경로를 런처에 박는다. NixOS 세대가 바뀌고 옛 경로가 GC되면 런처가 exit 1하고 Codex record가 태어나지 않는다. `doctor-codex-birth`는 PATH의 node만 검사하고 박힌 `nodeBin`은 INFO로만 출력해 이 상태에서도 green이다. 이번엔 재설치로 복구했다(현재 `/nix/store/00qfsbv1…-user-environment/bin/node`). 다음 세대 전환 뒤 재발할 수 있다. 롤백 사본: `~/.local/share/entwurf-lab/076/codex-birth-rollback/`.
- **낡은 운영 writer 2개 (2026-11-25, 0.63.0 cut).** `26f14eda`(#173)가 `meta-session.ts`를 바꾼 뒤 `doctor-omp-bridge`, `doctor-copilot-receive`가 STALE writer를 보고한다. 운영 extension이라 cut에서 건드리지 않았고, GLG가 2026-11-26에 Claude Code만 올리라고 정했으므로 그대로 둔다(해결은 `install-omp-bridge`, `install-copilot-receive`). `install-omp-receive`는 P5 때문에, `install-meta-bridge`는 GLG 결정으로 올렸다(01bbe9c3 checkout, `.assembled`에서 `lib/meta-session.ts` 하나만 바뀜, `~/.claude/settings.json` 바이트 동일, `doctor-meta-bridge` FAIL→PASS; `~/.local/share/entwurf-lab/063/writers/`). **2026-11-29 갱신:** OMP 지원 제거로 `doctor-omp-bridge`·`install-omp-*`는 더 없다. 이 관찰의 omp 절반은 닫혔다: GLG 요청으로 885314가 2026-11-29 12:35 KST에 oracle에서 `entwurf uninstall-omp-*` 넷을 실행했다(885314 보고; 영수증 `~/.local/share/entwurf-lab/178/omp-removal/host-uninstall/`. 12:36 판독: `~/.local/share/entwurf/omp-*` 없음, `~/.omp/agent/extensions`에 entwurf 유닛 없음, `mcp.json` 없음). Copilot 절반은 그대로다. Claude Code writer의 이번 STALE은 착지 뒤 GLG 승인 하에 갱신해 진단 PASS로 닫았다(RECENT 참조).
- **PARTIAL 러너 (2026-11-25, #175 인수).** 러너 self-test는 동시에 돌리면 안전하지 않다. `cloneDirs()`가 전역 tmpdir을 세므로, 두 group을 동시에 시작하면 `QK:ORACLE-RUNS-TARGET-BYTES`가 mutant 실행 전에 실패한다. bound 60s mutant의 여유는 약 1.7배다(대조 실행 36.7s, 중간 kill 34s). 부하가 쌓인 끝 구간에서는 대조 실행이 50.7s가 되고, 8개가 bound를 넘었다(`accept/run1/NOTE.md`).
- **Pi summary 비용은 한계로만 둔다.** GLG는 pi에 PR을 하지 않는다. CHANGELOG #175 항목의 "Pi summary generation still has a cost"가 그 기록이다.
- **#174 실패 경로 정리.** resume 뒤 enforce가 던지는 경로에서는 quit 뒤에도 lease와 claude child(ppid 1)가 남았다. 측정 run이 끝날 때는 sweep clean이었다(#174 댓글 7147841663).
- **#174 후속 미측정.** Fable 5.1과 agy Gemini 4의 resume readback. 더 새 Fable이 나오면 드라이버는 5.2를 full id로 두고, 그 답은 canonical 경로가 받는다(코드 읽음).
- **resume 거부 문구.** 거부 문구가 agent 호출자를 전제로 쓰여 있다(`entwurf_resume_call rejected`, `send to it with entwurf_v2`). C4에서는 한 hint만 사람용으로 고쳤다.
- **team.json 이름.** GLG는 운영 `team.json`을 "entwurf.json"이라 부른다. 기술적 필요는 없고, hard cut이면 옛 이름을 읽는 경로가 사라진다(Hard Rule 1). ff08d4는 지금 이름을 유지하자고 권했다. GLG 답을 기다린다.
- **0.62.0 뒷정리에서 넘어온 관찰.** GLG 대화 관측(2026-11-23, agy 1.5.14, n=1): pi를 다시 연 뒤 둘째 turn이 기록된 agy 세션을 resume했다. LIVE에서 잰 agy 버전은 1.5.13이다. `pi-durable-owner-fence.test.ts`는 floor를 두 번 돌리는 동안 `pdf-*` 하나를 남겼다(원인 미확인).
- **시험 형제.** `20261125T084440-d8233a`(#173 A7 LIVE)는 dormant로 남겨 두었다. retire는 GLG가 요청할 때만 한다.

**0.80.0 cut 관찰(지우지 않음, 기존 P9 기록 기준):** 시험 잔여 — P5 1회차 `/tmp/mux-lifecycle-live-1hepf4`(중단으로 남은 private tmux server 3개, init으로 reparent, 시험 소유라 kill 안 함)·`/tmp/entwurf-release-gate-0.80.0.kqfNng`·`/tmp/openclaw-archive-selection-o1Vwiw`; 2회차 `/tmp/entwurf-release-gate-0.80.0.fsnhYY`·`/tmp/entwurf-s2b-overlay-uFK2Gx`(12K)·`/tmp/smoke-pi-durable-fresh-live-2026-12-13T07-27-40-621Z`(312K, 0.64.1과 같은 이름 문제)·`/tmp/jiti`(25M 캐시); 격리 fixture `/var/tmp/hc184/{qual7,p4-080,m0-080,l3probe,l3fix,prep080}`, `/tmp/q6`·`/tmp/q8`·`/tmp/q9`. 운영 — Codex app-server pid 3158659(tmux `release080-codex`, 운영 listener)와 `release080-p5b`, 무관한 emacs. 정리는 GLG 요청 때 경로별로 한다.
**0.76.0 cut 관찰:** P5가 `/tmp/smoke-pi-durable-fresh-live-2026-12-09T07-45-12-264Z`·`…T08-18-10-976Z`(각 320K)를 남겼다. 아래 0.64.1 관찰과 같은 이름 문제로 P9 목록에 잡히지 않는다. Codex app-server(전용 tmux `release076-codex`)는 코디가 띄웠고 내리는 것도 띄운 쪽이 한다.

**0.64.1 cut 관찰:** 새 P3 lock 확인은 첫 실전에서 설계대로 멈췄고, carrier 커밋과 re-pin이 스킬 문구대로 이어졌다. P5가 `/tmp/smoke-pi-durable-fresh-live-2026-11-27T02-52-28-276Z`(320K) 하나를 남겼다. 아래 0.64.0 관찰의 이름 문제와 같아 P9 목록에 잡히지 않았고, 회수하지 않았다.

**0.64.0 cut 관찰:** prepare가 Herdr lock 전환을 또 빠뜨렸다(0.60.0 관찰과 같은 자리). (2026-11-27 닫음) release 스킬이 P3 끝, P4 동결 전에 production lock 판정으로 확인하고, re-pin은 U3 뒤 별도 요청으로 둔다(`.claude/skills/entwurf-release/SKILL.md`, 검수 Sol d85cad GO). `/tmp/smoke-pi-durable-fresh-live-<ISO 시각>`은 이름에 mkdtemp 접미사가 없어 P9 OWNED 목록에 걸리지 않고, P5마다 하나씩 쌓였다(10-26부터 27개; 이번 정리에서 회수).

**0.62.0 cut 관찰:** U3 registry 설치에서 npm 11.16.0이 `allow-scripts` 정책으로 entwurf `postinstall`(chmod)을 돌리지 않았다. tarball이 이미 실행 비트를 갖고 있어 영향은 없었다.

**0.61.0 cut 관찰:** 턴 중에 창을 닫은 LIVE 실행 두 번이 operator HOME에 fixture holder lease를 남겼다(`~/.pi/agent/entwurf-acp-holders/claude/` `e505…`·`f531…`, 지우지 않음; `e505…`는 pidNs 없는 옛 형식이라 재부팅 전까지 인계되지 않는다). 두 P5가 각각 `/tmp/entwurf-s2b-overlay-*` 한 개를 남겼다(P9에서 회수). (2026-11-25 정정) PARTIAL은 mutant를 공유 checkout이 아니라 임시 snapshot에 심는다(`mutation-qualify.ts:14-17`, `:875`). 다만 시작과 끝에 원본 HEAD와 작업 표면 해시가 같은지 단언하므로, 도는 동안 트리를 바꾸지 않는다. 같은 host의 부하는 bound를 넘기게 할 수 있다(위 PARTIAL 러너 관찰).

**0.60.0 cut 관찰:** `pi-extensions/lib/acp/agy-adapter.test.ts:320`이 `/tmp/acp-agy-thinking-*` sandbox를 지우지 않는다(P9에서 112개). prepare 체크리스트에서 Herdr lock 전환과 `docs/setup-clean-host.md`·`docs/durable-native-support.md` 버전 문구가 빠지기 쉽다(이번에 둘 다 놓침; 후자는 `PI-FLOOR-PUBLISHED-SCOPE` mutant 앵커와 묶여 있다). Herdr lock 전환은 위 0.64.0 관찰에서 닫았다. 버전 문구는 열려 있다.

# #164 Orca 증거 (노트북 lane에서 승격, oracle은 Orca를 설치하지 않는다)

- 측정 요약: #164 댓글 6906503079 — orcad v1.4.259 + 페어링된 GUI 클라이언트에서 `entwurf claude`·GUI가 띄운 plain Claude Code·`entwurf pi` 왕복 각 n=1 성공. Claude Code는 메일을 자동으로 읽되 실행은 pane 사람 승인 뒤, Pi는 즉시 회신.
- 소비자 수용: #164 댓글 6907955407 — README만 받은 새 Sonnet이 sandbox HOME에 npm 0.55.0 설치 → setup green → Orca 터미널 시민 출생.
- 영수증 원본은 노트북 host-local(`~/.local/share/entwurf-lab/164/*/receipts`)이다. 시험 자원은 회수했다.
- GLG 결정: 코어는 npm pin 설치, Orca 플러그인은 npm 패키징하지 않고 안내 문서만 둔다(점검 스크립트 없음). 대상 하네스는 pi·claude-code, opencode는 범위 밖.
- 0.55.0 소비자 관측(노트북): pi 첫 record·상태줄 모델이 `claude-fable-5-1`이었다(턴 실패 여부 미측정). 시작 화면에 `Extension issues … peerDependencies` 경고가 뜨지만 동작에는 지장이 없다(아래 U3 경고와 같은 것).

# 운영 참고

- **운영 관찰:**
  - oracle의 pi는 이 checkout을 package로 로드한다(`pi.extensions`가 `.ts` 소스). 새로 뜨는 pi는 미커밋 작업트리를 그대로 쓰고, 편집 중간 상태에서 뜨면 entwurf provider 전체가 등록에 실패할 수 있다. MCP bridge는 dist라 `build-bridge` 전까지 src/dist가 어긋난다(#167 리뷰 895788 관찰, #165 맥락).
  - 새 backend를 store에 처음 쓰기 전에는 installed writer 전부(`doctor-codex-birth`는 helper bytes staleness를 보지 않으므로 `install-state.json`의 unit 버전도), copilot doctor를 확인한다(omp doctor는 2026-11-29 OMP 지원 제거로 없다; 다른 호스트에 설치된 OMP 유닛이 남아 있으면 그 낡은 writer는 여전히 store에 쓴다). 0.55.0 cut에서 Codex birth helper(0.41.1)·OMP·Copilot receive가 `openclaw` record를 보고 store 쓰기를 거절했다.
  - Codex vendor managed daemon은 seat pane이 죽어 있으면 `smoke-codex-fresh-live`가 A 좌표를 해석하지 못한다. cut은 `entwurf codex-app-server`를 전용 tmux에서 띄워 측정하고, 끝나면 내린다. GLG는 managed daemon을 되살리지 않기로 했다(2026-11-26); 그 pid-update-loop 375485는 남아 있다.
  - `check-acp-backend-preflight`가 thinking level 없이 backend를 부른다(b3 O1).
  - `*resume-call.test.ts`가 `/tmp`에 디렉터리를 남긴다(P9).
  - U3 registry 설치 경고: host-provided pi 패키지는 `"*"` peerDependencies여야 한다는 pi 경고. 기록만 했다.
  - OpenClaw 플러그인은 oracle checkout `plugins/openclaw/dist/index.js`에 link되어 있다. checkout 브랜치를 바꾸지 않는다.
- **범위 제외 (GLG 2026-11-14, 유지):** 정지 동사 노출. 정지 수단은 로컬 ESC다. (같은 결정의 steer 절반은 0.55.0 S7로 출하됐다.)
- **PAUSED:** durable ACP 통합.
- **Do not touch:** 출하된 tag/release/npm bytes, push(GLG 승인 시만), `--no-verify`, worktree, 운영 profile·overlay·hook, credential, 자동 compaction 기준 논의(S8은 기록만 하고 기준은 바꾸지 않는다), andenken 리포.

# 이월 (다음 레일과 결정 대기)

- **#163 Observation (0.53.1, 기록만):** 계약 문서 `docs/acp-backend-rail.md` §11-10·§11-11. O3 요약 오라클이 pi `sdk`/`modelRuntime` 구간을 덮지 않음, O5 `/new`·fork 뒤 `session_compact` 키 어긋남 no-op 미확인, M2b fence 꼴 유지, O-2 미리보기 Markdown 해석, O-3 fence 뒤 `'`, O-4 code point 경계 자르기, O-5 title 변경마다 running 줄; 제어문자 정리는 pi 범위에 DEL·C1 제거를 더한 것.
- **사용감 기록 (a30dda 제안, 결재 조건 아님):** 평소 일 한 건을 ACP로 끝낸 뒤 GLG에게 묻는다 — 기다리는 동안 무엇을 하는지 알았나, ESC 뒤 이어서 말할 수 있었나, compact 뒤 최신 결정·남은 일·끝난 일이 구분됐나. 불편은 "하려던 일 / 화면 / 관측 / 수습" 네 칸.
- **0.53.1 CHANGELOG kill-power 줄:** `none (all committed claims not re-proved, #144)`에 claim 개수 N이 빠졌다. 0.53.0은 1532였다. 2026-11-14 PARTIAL receipt(`563b9334` 위)에는 committed mutant가 1547개(5개 실행 + 1542개 미실행)로 나온다. 이미 태그된 섹션이라 고치지 않았다(ff08d4 2026-11-14).
- **D1(다음 레일):** AGENTS.md Rule 11의 "run_ts is the sole TS crossing"과 `mcp/entwurf-bridge/start.sh:47-68`이 어긋난다. start.sh는 소스 체크아웃에서 src를 strip-types로 실행한다. 문안은 GLG가 정한다. 같은 owner 체크아웃에서 ACP 쪽 bridge는 src를 쓰고 Pi 내장은 dist를 써서, dist가 낡으면 둘이 갈라질 수 있다(미측정).
- **O3(다음 레일):** R2R에서 summary에는 옛 사실만 있었고, 갱신된 사실은 kept tail이 운반했다. 다음 VERIFY 다이어트 후보는 §1A Layers 1–4다.
- **run.sh:7787 주석:** "VERIFY.md:61"은 낡았다. 다만 check-install-surface S9h가 검토된 dispatch case를 바이트로 비교하므로, 고칠 때는 S9h의 reviewed 바이트와 함께 고친다.
- **ROADMAP 원장 빈칸(#176에서 발견):** #171의 claude-agent-acp 0.109.0 bump 항목이 ROADMAP 원장에 없다. 0.61.0 CHANGELOG에는 있다.
- **GLG 결정 대기:**
  - #161 판단.
  - 형제 262958과 b3e007 처리.
  - O4: b3e007 summary에 gog·scope·calendar 단어가 있다. andenken이 summary를 그대로 임베딩하므로 그 세션 파일을 memory-sync에서 뺄지.

# 원자료

- #163 thread, #161, `docs/acp-backend-rail.md`, VERIFY.md Part I, BASELINE.md, `docs/baseline-receipts.md`.
- 출하 영수증은 `CHANGELOG.md`에 있다(0.53.1, Herdr snapshot 항목, 0.53.0). host-local 원본은 `~/.local/state/entwurf-releases/`에 있다.
