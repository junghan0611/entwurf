# entwurf ROADMAP — 현재 + 미래 방향

> 이 문서는 **현재이자 미래방향**이다. `NEXT.md`는 disposable한 다음-한-걸음 나침반,
> `CHANGELOG.md`는 게시되는 "닫힌 변경" 핵심 로그, 이 `ROADMAP.md`는 게시되지 않는
> 내부 방향/설계 SSOT. 닫힌 작업의 세션별 process 잡음은 git 커밋 history에 산다.
> (NEXT는 npm tarball에서 제외, ROADMAP도 제외 — 내부 detail 안전. CHANGELOG는 게시됨.)
>
> 날짜가 달린 "진행 중"·"현재" 섹션은 그 기록 시점의 상태다. 지금 좌표는 `NEXT.md`가 정본이다.

---

## 방향 (2026-11-28 기록) — #178: 작업대가 바뀌어도 같은 형제, 같은 주소

GLG 결정(2026-11-28): 첫 출하 목표는 0.70.0, 대상은 Pi·pi-durable·Claude Code. 도구들이 mux 레일을 품은
작업대(Herdr Core/App, Rex)로 옮겨가는 동안 Entwurf는 어느 한 레일을 따르지 않고 주소 하나를 지킨다.
방향과 대칭표의 정본은 [docs/workbench-rails.md](./docs/workbench-rails.md)다. 표는 여기에 복사하지 않는다.
못 채운 칸은 0.70.x에서 다시 시도하되, 패치 번호가 수용 기준을 면제하지는 않는다.

## 보류 방향 — #151 `/renew` 뒤 (2026-11-20)

Pi native `/renew` 코드는 main에 착지했다(`b4971826`; 설계·결정 원문·남은 경계는 [docs/renew-memory-outline.md](./docs/renew-memory-outline.md)). GLG 원칙대로 한두 달 써 본 뒤 코드와 스킬의 몫을 다시 나눈다. 그때까지 아래는 열지 않는다.

- **pi-durable `/renew`:** 범위 밖으로 남겼다(GLG 2026-11-16 "durable은 일단 다음에 할 일로"). Pi 설계를 그대로 옮긴다고 가정하지 않는다.
- **ACP 형제의 장 넘김:** Pi+ACP 경로는 측정하지 않았다. 측정 전에는 Pi native와 같은 증거로 세지 않는다. 모델·백엔드 허용 목록은 두지 않는다.
- **upstream 교체 호출 표지:** Pi SDK가 before 이벤트에 교체를 일으킨 호출의 표지를 싣고 중첩 교체를 거절하면 규약 대신 정확한 식별로 바꿀 수 있다. 제안은 올리지 않았고(GLG: upstream 변경 요구 불필요), 바뀌면 그때 다시 잰다.
- **P3/P4:** 시작 경로가 확장보다 먼저 원본을 여는 문제는 RED로 남는다. W3(upstream)는 추진하지 않는다.
- **meta-record 이력:** GLG가 이후 agent-config에 meta-record 폴더의 Git 관리를 요청할 계획이다. Entwurf에 저장·자동 커밋을 넣지 않는다.
- **패키지 소비자:** 스킬이 npm 패키지에 없어 패키지 설치의 `/renew`는 `skill-unavailable`로 거절한다(소스·`files` 판독, 설치 실측 없음). 지금은 의도된 checkout 한정이고(GLG: 리포 스킬, 당장 필요한 건 entwurf 자신), 배포 방식은 정하지 않았다.

## #177 레인 (2026-11-30 ~ 12-01) — Pi 1.7.0 · resume 분리 · OpenClaw 네이티브; handoff 이관

브랜치 handoff `NEXT--177-pi170-resume-here.md`(이 커밋에서 삭제)에서 옮긴 지속 사실. 전문은 `git show 60566d39:NEXT--177-pi170-resume-here.md`(blob `eea17a4a…`)로 읽는다. 거기 인용된 lab 노트(`~/.local/share/entwurf-lab/177/`, `/tmp/a177/`, `/tmp/m177/`)는 oracle 호스트 로컬이라 다른 기계에서 읽을 수 없다; 이 절은 무엇이 착지했고 무엇이 보류인지와 영수증이 어디 있는지만 적는다.

- **A — Pi SDK 1.7.0:** `951afc42`로 착지(checkpoint; push/릴리스는 GLG 게이트). 운영 창(owner 정지, 백업 manifest, 미커밋 window 트리에서 native session id로 재개, 왕복 1회)의 요약은 [docs/durable-native-support.md](./docs/durable-native-support.md) "SDK 1.7.0 boundary (#177)"; 단계 로그는 위 blob의 "A — 운영 창 한 장".
- **M — resume 모델 drift 가드:** `45fb08da`로 착지; 계약 문구는 AGENTS.md Citizen Identity.
- **R — resume 표면 분리(사람 CLI "이 터미널" vs 도구 레일): 미착지.** 설계 메모, lock handoff 실험(exp1–exp4), E6 이중 launch 빈칸, H3 가용성 제한, `releaseLock` nonce/unlink 순서 후보는 위 blob의 "NOW" 절. GLG가 R을 다시 열 때만 재개하며, lab n=1 셀은 제품 계약이 아니다. (여기까지 당시 상태) 현행: 후속 #180에서 사람 명령은 그 터미널에서 열고, 도구는 호출자의 작업대에서 따로 여는 것으로 나뉘어 착지했다. 연결된 Herdr App에는 도구만 옆 탭을 요청한다([사용법](./docs/setup-clean-host.md#reopen-a-sibling-from-your-terminal)).
- **B — OSC 7577:** #177 본문대로 보류. 유일한 판독은 A 창의 "owner 환경에 토큰 0".
- **O — OpenClaw `/entwurf` 조회:** #160 레인(`299080e5`, `60566d39`)에 착지 — 읽기 전용 주소 명령, 명시적 `openclaw-birth` 등록, send 전용 래퍼 미재사용. **`/entwurf link`(쓰기)와 "TUI 열기 = 자동 garden 바인딩"은 보류.** 독립 검수 메모는 위 blob의 "O" 절(mailbox id 포함). #177 GitHub 스레드에 대해서는 본문과 handoff가 인용한 댓글 1건 외 주장하지 않는다.
- **관찰(#177 밖, 2a4beb 2026-11-30):** `run.sh setup <dir>`가 플래그 모양 둘째 인자를 대상 디렉터리로 쓴다. 실제로 걸릴 때만 이슈로.

## 0.55.0 후보 (2026-11-15) — #160 OpenClaw 집 연결 + ACP steer/compaction; 출하 뒤 몫

브랜치 `160-openclaw`의 handoff(NEXT--160-openclaw.md, 이 커밋에서 삭제)에서 옮긴 지속 사실. 진행 기록은 git history와 [#160](https://github.com/junghan0611/entwurf/issues/160) 스레드에 있다.

- **출하 순서 (GLG 2026-11-15):** R1 S8 PARTIAL → R2 마무리 묶음 → R2.5 ACP LIVE 4셀 → R3 frozen FULL(6847cb65 green) → R4 oracle 실사용(책상 `agent:main:entwurf`, garden `20261115T215046-12438c`, 양방향 왕복 PASS) → R5 이 커밋 → 이 커밋 위에서 landlord-home receipt 11행 측정 → `entwurf-release prepare 0.55.0`(P5 `release-gate --cut`이 `check-openclaw-home-receipt`로 이 HEAD를 판정) → make → publish. receipt는 candidate.head == 판정 HEAD, measuredAt > 그 커밋 시각이어야 서므로 R4의 a449c2c5 측정은 그대로 쓰지 않는다. close 행(선언에서 key를 잠시 뺌)은 측정 때 GLG 별도 승인.
- **"branch candidate" 문구:** DELIVERY.md OpenClaw 행과 `docs/adding-a-harness.md`는 0.55.0 prepare에서 고쳤다. `pi-extensions/lib/meta-session.ts:252` 주석("A BRANCH candidate: no LIVE receipt yet, so D0")은 `.ts`라 prepare 범위 밖이고, 그 전 커밋은 1255adbb receipt를 무효로 만들므로 출하 뒤 첫 커밋으로 미룬다(리뷰 bc72e5 D5).
- **릴리스 노트 경고 (실측 n=1, 2026-11-15):** 메시지 본문 `/compact`를 idle ACP Claude 형제에게 보내면 같은 child에서 compaction이 일어나고 `entwurf-acp-compaction` 기록이 남는다(기능). 본문 `/clear`는 같은 길로 실행되어 그 형제의 모델 대화(첫 메시지에만 실리는 entwurf 안내 포함)를 비운다; Pi transcript·record·socket은 그대로라 Pi는 모른다(adapter 0.107.0, `/tmp/ff08d4-next/acp-clear-probe.md` 09a42a19 oracle 로컬). busy 수신자, pi native·Claude Code 대상은 미측정.
- **출하 뒤 (이연):** S6.4 thinkpad lab(OpenClaw에는 지금 fresh 경로가 없다 — 28fc31da가 지웠고 `LANDLORD_HOME`에 있다. 나중에 fresh를 들이려면 (a) garden-id 표시면, (b) `--width agent-policy`, TUI Gateway 바인딩 증명을 갖춘 새 계약이어야 하며 거절된 preflight를 되살리는 일이 아니다); #160 정책 댓글 규칙 5·6·7·15 개정 반영; agent-config peek enum; #165 B(개발/소비 판 단일화) 논의; Fable O-b1(ACP compaction window 닫힘 줄의 error/abort 종료 셀); OpenClaw 플러그인 배포(출하된 npm 0.70.0에는 `plugins/openclaw` 없음. #177 O 별도 후보에서 정본 네 파일의 새 설치·로드를 격리 OpenClaw 11.12로 n=1 관측; 관리 복사본 업그레이드와 정식 출하 수용은 미측정); 다음 집 mini(sonnet, claude-cli 런타임 대조군)는 선언 allow 한 줄 + 새 garden, A창 6·10–13단계만 반복.
- **OpenClaw Observation (기록만):** QK 0 이연 4개 — BIRTH-SAME-ID(`OPENCLAW-RESET-KEEPS-GARDEN`이 덮음), BIRTH-STORE-CERTIFIED(공통 `upsertMetaSession` 쪽 Rule 7 proof), DECL-NO-GARDENID, SEND-RECORD-ENVELOPE. S5.4: O3 shim timeout kill은 argv0에만 감(컨테이너 안 `chat.send` 지속 여부 미측정, 거짓 실패 방향·재시도 없음), O4 spawn ENOENT/EACCES가 "exited 127: (empty)"로만 보임(공용 runner), O5 끝 슬래시 `bin` 수용, O6 birth가 선언을 두 번 읽음(판정은 probe 쪽).
- **운영 이력 (oracle Docker, 2026-11-15):** 당시 checkout `plugins/openclaw/dist/index.js`에 로컬 출처를 연결했고, hot reload가 memory-core drain timeout으로 실패해 Gateway를 재시작했다. 그 Docker는 현재 중지 상태이며 checkout 연결을 남긴다. 2026-12-01 #177 O 확인에서 가동 중인 네이티브 Gateway는 별도 관리 복사본을 사용했다. 위 격리 신규 설치는 어느 운영 복사본의 교체도 검증하지 않는다.

## 보류 방향 — pi-durable × ACP Claude (GLG 결정 2026-11-13)

일반 Pi ACP Claude는 #142로 main에 착지했고 #163(드라이버 0.107.0, 정확한 manual `/compact`, 가시성)과 함께 npm 0.53.1로 출하됐다(effort 실설정·readback, ESC 경계). GLG 결정: pi-durable을 ACP Claude로 잇는 것은 **일반 Pi ACP Claude가 실사용으로 안정화된 뒤**에 별도로 판단하며, 그 전에 [#160](https://github.com/junghan0611/entwurf/issues/160)이 먼저다. 안정화 검증 주제는 [#161](https://github.com/junghan0611/entwurf/issues/161)이 소유한다. 이 방향은 구현 issue가 아니다.

- **신뢰 기준(#142 본문의 GLG 원문):** "pi acp 클로드 작업에는 내가 ESC를 누를 자신이 없다 … 결국 entwurf claude모델이 pi-durable에서 견고하게 갈 수 있는가? 이 정도 되면 나는 두려움이 없을 거야." 일반 Pi에서의 ESC 경계는 #142가 닫았고, durable에서의 견고함이 남은 기준이다.
- **그때 열 질문(지금 범위 아님):** (1) 재시작 뒤 같은 private 정본을 잇는 것과 취소 뒤 정본 계보를 어떻게 측정할지. (2) 0.106의 load/resume, 그리고 같은 ACP id 아래 conversation이 바뀌는 경로(#142 최초 조사 원문)에서 무엇이 남았는지. (3) prompt 창 안 update에 turn id가 없다는 상류 의존(rail §Upstream 표)을 durable의 결과 확정과 어떻게 맞출지. (4) durable이 turn-scoped 경로를 쓸지.
- 원천: [#142](https://github.com/junghan0611/entwurf/issues/142) 본문의 최초 조사 원문(durable 수용 조건은 역사로 보존)과 종결 판정.

## 방향 (2026-10-09 기록) — #132: B는 0.34.0~0.37.0 Herdr snapshot으로 착지, C 보류

> **역사 기록.** 아래 "현재"·"진행 중"은 2026-10-09 시점이다. Herdr 위 pi-durable fresh/resume의 현행 계약은 #157(`docs/herdr-launch-rail.md` §16·§17, README)이 소유하고, 그 n=1 관측은 BASELINE의 날짜 행이다(전체 rail 인증 아님).

현재: 0.34.0이 npm에 실제 publish되어(`latest=0.34.0`, registry SRI = 수락 아티팩트) [#132](https://github.com/junghan0611/entwurf/issues/132)가 다시 열렸고, GLG의 Herdr 컷 요청으로 B를 검증 중이다. C는 B와 분리되어 보류 상태다.

- **B — plugin 정렬, 진행 중(#132 재개, 2026-10-09):** 0.34.0이 npm에 실제 publish된 뒤(registry SRI = 수락 아티팩트) `runtime-lock.json`을 npm `@junghanacs/entwurf@0.34.0` + 실측 sha512로, `herdr-plugin.toml` version을 0.34.0으로 re-pin한다. 0.31–0.33은 plugin에 한 번도 pin되지 않았다. source별 proof(public-ref raw-install, 실제 npm swap/torn-swap)는 #132 thread에 기록하며, plugin 컷 태그 `v2026.10.9-herdr.0.34.0`이 붙기 전까지 B는 완료가 아니다.
- **C — herdr 위 pi-durable 판정, 보류(미측정):** fresh-call pilot set은 `["pi", "claude-code"]`(`scripts/herdr-rails.mjs:44`)라 `pi-durable`은 생성 전에 거절되고, herdr `--kind`는 bare executable 토큰이라 `entwurf pi-durable …`을 담지 못한다. 측정 축은 #132 본문 C 그대로: pane 수동 실행(record birth·self-fetch 수신) → herdr agent 감지 → (GLG 결정) pilot 확대.
- **재개 조건 — 충족:** 0.34.0이 npm에 실제 publish되었고 #132가 OPEN이며 Herdr 컷이 직접 요청되어, 지금 B를 검증 중이다. C 축 1→2→3은 B와 따로이며 아직 측정되지 않았다. 원천은 #132 본문 B/C와 thread이며, 당시 측정은 그 HEAD의 증거이지 현재 main 증거가 아니다.

이전 보류 결정(역사): [GLG 결정, 2026-10-09 #134 코디네이터 세션에서 승인] #132의 A(pi 1.1.0 정렬)와 entwurf 0.33.0 출하는 `fea9b3d`(tag `v0.33.0`)에서 끝났다(당시 측정 `[측정 2026-10-09]` `npm view` latest `0.33.0`). 남은 B·C는 **끝나지 않았다**. 이 문서로 이관하고 #132를 not-planned로 닫아 #133에 구현 슬롯을 돌린다. 완료·연구 결론·범위 철회를 뜻하지 않으며, herdr plugin 0.33.0 릴리즈는 일어나지 않았다.

## #106 retirement 기록 기본값 / #147 착륙

**2026-10-08 당시 보류:** GLG가 #106을 이 문서로 이관하고 deferred/not-planned로 닫아 #134 pi-durable 공급에 슬롯을 돌렸다. **후속 #147은 main에 착륙해 닫혔다**([최종 thread](https://github.com/junghan0611/entwurf/issues/147#issuecomment-6330093797), `5db7423`): 일반 Pi·native Claude Code 대상의 공개 target-only retire, production binding, 짝지은 요청·결과 기록, 같은-ID 복귀. 2026-10-22에 test-owned Pi·Claude Code 각 1회 retire→same-id resume Native 왕복(n=1, [BASELINE](./docs/baseline-receipts.md#147-native-round-trip-2026-10-22-n1))을 측정했다. G4 on-disk reader 호환 반영은 닫았고 Copilot Native 검증은 GLG가 현재 무료 auto 계정의 실검증 불가 상태로 명시 보류했다. **남은 것은 0.41.0 release acceptance와 resident runtime 재적재 미측정**이며, n=1 관측이 그것을 대신하지 않는다. #106 B의 기계용 기록 위치를 폐기하는 결정은 없었다.

- **방향:** 운영자가 대상/작업을 명시해 요청했을 때만, 살아 있는 형제를 작별 프롬프트나 추가 모델 턴 없이 퇴근시키는 별도 lifecycle verb. 개발/코디 역할/도구 노출/actor identity는 임의 종료 권한이 아니며 자율 정리는 하지 않는다. 검증된 소유 프로세스만 종료하고, target이 소유하는 append-only retirement event(gardenId로 참조하는 sidecar, 본문에 `actorGardenId`/`targetGardenId` 명시 필드)를 남긴다. 추측한 PID·tmux pane·garden-id 문자열 단독·검증 안 된 marker로는 절대 종료하지 않고, 소유 증명이 불가하면 거절한다. tmux는 address/liveness/delivery authority가 아니다(Hard Rule 16). target-only 공개 schema와 기록 형식은 #147에서 착륙한 소스 계약이다. Native는 위 n=1 측정까지이며 출하 수용은 0.41.0 release floor가 맡는다.
- **보존된 groundwork:** [#106 본문](https://github.com/junghan0611/entwurf/issues/106)과 thread가 원천이다. (1) transcript 수용조건은 byte-identical이 아니라 **prefix 불변 + append-only**다: Claude Code 2.1.263이 종료 경로에서 `last-prompt` 한 줄을 append하므로, 신호 전 길이 N에 대해 `head -c N` 해시 동일이 성립한 불변식이다([측정 2/2, 2026-09-07]). (2) 죽은 owner의 receiver marker는 `readMetaReceiverMarker(verifyOwner)`가 `null`로 읽으므로 marker 제거는 위생이지 정합성이 아니며, **dead marker는 cleanup 권한이 아니다**. (3) owner-pid 축이 backend마다 다르다: `pi`는 pid를 기록하지 않고 `antigravity`는 receiver marker가 없다. 첫 지원 backend가 미정이었던 것은 당시 상태이며, #147은 Pi·Claude Code부터 진행한다. 2026-09-14/15의 9-key reader 거절은 그 HEAD의 증거다. 현재 알려진 V3 key 확장은 stale reader의 roll-forward 대상으로, 그 거절만으로 generation cut을 지시하지 않는다([operator policy](./docs/fresh-cut-policy.md#upgrade-order)). `attachIncarnation` arm witness도 기계용 retirement event가 아니다.
- **남은 기록 수용 조건:** garden-id 참조 append-only sidecar와 `actorGardenId`/`targetGardenId`는 보존된 기본값이다. #147(0.41.0)의 filesystem append leaf와 core/factory 요청·결과 기록은 구현됐고 격리 Node fixture에서 두 줄을, 2026-10-22 n=1 Native 왕복에서 target마다 짝지은 요청·결과 기록을 관측했다. 출하 수용은 0.41.0 release floor가 맡는다. #147 dispatcher의 메모리상 반환 receipt 자체가 durable 기록을 대신하지 않는다. 기록이 없으면 unknown이며 의도적 퇴근이 없었다는 증명은 아니다. 과거 수치는 당시 HEAD의 증거이고, 이 방향 갱신으로 branch·record·transcript·프로세스를 폐기하지 않는다.

## 보류 방향 — #114 독립 garden frontend (2026-10-05)

[GLG 결정, 2026-10-05 현재 세션] 당장 진행하지 않는다. #114를 이 문서로 이관하고 deferred/not-planned로 닫아 #129 native durable 구현에 슬롯을 돌린다. 완료·main 착륙·출하를 뜻하지 않는다.

- **방향:** Herdr 비의존 설치·설정면과 read-only tmux/citizen viewer. Pane은 placement observation, garden id는 record authority다. Screen/keystroke·cwd 일치로 identity/delivery/join을 추정하지 않고, attention 미관측은 그대로 남긴다. Core를 viewer에 맞춰 넓히지 않는다.
- **보존된 구현:** [#114 최신 인계](https://github.com/junghan0611/entwurf/issues/114#issuecomment-5657853881)에서 읽은 branch `feat/114-garden-frontend`, 구현 `351c23f`, proof amendment `ec49ada`, handoff `f15297a`와 [branch NEXT](https://github.com/junghan0611/entwurf/blob/feat/114-garden-frontend/NEXT--feat_114-garden-frontend.md). 이 결정으로 branch/코드/영수증을 삭제하거나 병합하지 않는다. 과거 gate 수치는 해당 thread의 당시 후보 증거이지 현재 main 증거가 아니다.
- **재개 조건:** GLG가 실제 사용에서 다시 필요하다고 결정한 뒤 기존 handoff와 source를 읽고 현재 계약에 맞춰 측정한다. 상속된 topology 경고: #115 cherry-pick `1f456df`가 branch에 있으나 main은 standalone `d49e6cb`를 받았으므로 #114-only lane을 normalize/replay한다; wholesale merge 금지. 새 구현 이슈는 당시 queue 슬롯과 증거로 다시 판단한다.

## 0.32.0 shipped (2026-10-08) — #130 Pi 1.0.4 SDK + pi-durable carrier; 아래 범위 문단은 cut 당시 기록

#130 구현(`feat/130-install-surface`에서 개발, current handoff `NEXT.md`): pi SDK 9종(`@earendil-works/*`, `pi-durable` 포함)이 exact `1.0.4` production dependency로 승격되고 durable app/TUI가 pinned upstream `v1.0.4` carrier로 패키지에 실린다. host 범위는 당시 1.0.4 floor의 next-minor 상한(single-source floor 규칙 그대로 pin을 따라 움직임; 현재 floor는 아래 버전 정책). bootstrap은 명시적 `--native-module <절대경로>` 하나를 받는다(P2: 일반 ES module 초기화가 TUI·runtime import보다 먼저, default export native `Extension`을 contact 뒤에 참조 그대로). 0.31.0 출하물이 아니다: 0.31.0 registry는 peer floor 1.0.2와 source-runtime 경로다. 측정·미측정 축은 Dep bump 원장 2026-10-07 항목과 #130 thread. `[수용 영수증 2026-10-08]` frozen `b220b20`는 FULL716s/body898 IDs 모두1회 KILLED/controls178green/explicit packed install/MUST25·FAIL0·SKIP0/BEHAVIOR1 후보바닥을 닫았다([#130 원천](https://github.com/junghan0611/entwurf/issues/130#issuecomment-6043744944)). Required exact-SHA CI/container·prepared versioned artifact·registry proof는 별도이며 출하 수용이 아니다. r3 원RED/복구불가 snapshot삭제/미확정 vendor원인은 그대로 보존한다.

## 0.30.1 shipped (2026-10-04) — #127 Claude ACP 0.85.1

0.30.1이 branch `fix/acp-0851-no-replay`의 Claude ACP closure(adapter 0.85.1 · wire SDK 1.6.0 · Agent SDK 0.3.286)와 #1212 no-replay leaf를 출하했다. `[측정 2026-10-05]` tag `v0.30.1` = `6932a01`; `npm view @junghanacs/entwurf@0.30.1`: publish 2026-10-04T16:04:15Z, dependencies `claude-agent-acp 0.85.1` · `@agentclientprotocol/sdk 1.6.0`. 출하 기록과 수용 범위는 CHANGELOG 0.30.1과 [release v0.30.1](https://github.com/junghan0611/entwurf/releases/tag/v0.30.1)이 소유한다. 출하가 branch 측정의 등급을 올리지는 않는다: 측정·증거 등급·UNRUN은 Dep bump 원장 2026-10-03 항목 그대로이고, 수용 판단의 live 원본은 [#127](https://github.com/junghan0611/entwurf/issues/127)이다.

## 0.30.0 shipped (2026-10-02) — Pi 1.0 · ACP 기본기; 아래 범위 문단은 cut 전 기록

`[측정 2026-10-04]` tag `v0.30.0` = `6f47efa`; npm `@junghanacs/entwurf` `latest` = `0.30.0`(pi peer는 아래 버전 정책의 범위 그대로), ACP deps `claude-agent-acp 0.79.0` · `@agentclientprotocol/sdk 1.4.0`(`npm view`). 출하 기록과 수용 예외는 CHANGELOG 0.30.0이 소유한다.

GLG 범위 결정(2026-10-02, cut 전): 0.30.0은 Pi 1.0 수용과 ACP 기본기까지 포괄하는 기본기 릴리즈다. 브랜치 `research/125-pi-admission` = `d2e7f05`(tree `0e4a2595`), 증거 진입점은 #125 thread의 브랜치 완료 코멘트(5946960829). 이것은 branch proof이고 release `--cut` 수용이 아니다 — 수용은 prepare/make가 만든다.

- **버전 정책(0.30.0 cut 당시):** Pi dev pin `1.0.0`, peer floor `1.0.0` · 상한 next-minor `1.1`. ACP/vendor·Herdr 동반 범프 없음. #124 P3 / composite release-policy는 HOLD.
- **이 컷 밖:** pi-durable, structuredContent/codemode, virtual model, autopilot, 새 orchestrator. MCP discovery와 하네스 복구를 Entwurf가 떠맡지 않는다.

후속(관측 — 지금 여는 작업이 아니다):

1. **Herdr 0.9.3 지원** — 출하된 0.30.0에 포함되지 않은 별도 follow-up(#126): 공급핀 0.9.3 측정(aarch64, 2026-10-03)과 플러그인 runtime npm 0.30.0 재핀, 플러그인 manifest 버전도 같은 0.30.0으로 정합(숫자만 같고 별개 필드). admission floor 0.9.0은 그대로다. 공개 consumer·x86_64 CI 수용은 별도 post-push 축이며 최신 영수증은 [#126 스레드](https://github.com/junghan0611/entwurf/issues/126)가 운반한다. release/tag 범위가 아니다.
2. **control socket 경로 길이** — pi citizen의 control socket 경로가 Linux 한도(107B, 종결자 제외)를 넘으면 `listen`이 `EINVAL`로 실패하고, 이미 born된 record와 Entwurf 동사가 없는 세션이 남는다(신호는 `session_start`의 `extension_error` 하나). `smoke-mux-lifecycle-live`에는 fixture socket 경로 길이 preflight가 없다. `[측정 2026-10-02, oracle, 0-token A/B]` 115B 경로에서 global·frozen Pi 1.0.0 둘 다 `listen EINVAL`, bridge 0; ~70B 경로에서 둘 다 `extension_error` 0, bridge 1. `[측정]` 원래 LIVE RED의 fixture 경로는 111B(통과한 L4는 98B, 기본 `/tmp`는 83B). `[추론]` 그 run의 EINVAL 줄 자체는 forensic 40줄 밖이라 캡처되지 않았고, 그 RED(300s callback timeout)를 이 메커니즘에 잇는 것은 같은 형상에 근거한 추론이다. 결정적 줄: #125 [issuecomment-5946114905](https://github.com/junghan0611/entwurf/issues/125#issuecomment-5946114905).
3. **Codex fixture의 TMPDIR 민감도** — `/home/junghan` 아래 `TMPDIR`에서 Codex fixture의 ancestor config 판정이 바뀌어 9건 red, 기본 `/tmp`에서 301/301(브랜치 NEXT 기록, 상속). tmp-root 리팩터는 이 컷 밖.
4. **foreground-only의 경계** — Claude ACP child의 `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1`은 vendor가 관리하는 background(Bash/Agent `run_in_background`, timeout/turn-abort 자동 전환)만 끈다. 명령이 스스로 떼어 낸 프로세스(`&`, `setsid`, daemon)는 보장 밖이고, `backgroundedToDeliverMessage` 등록 차단은 정적 판독 추론(UNKNOWN)이지 출하 증명이 아니다.

## 0.24.0 candidate (2026-09-20) — 후속 다섯, cut 전 기록

pi 0.86.0 floor + `entwurf_callback`(여덟째 verb, 인자 없음) + herdr 플러그인 0.4.0. 표준 LIVE 다섯을 각각 한 번씩 돌려(ambient identity 제거) 구멍 둘을 막았다: `smoke-herdr-fresh-call-live` 오라클이 verb 이동을 못 따라온 것(`149bef7`), 설치된 omp birth 유닛이 v1로 stale이었던 것(호스트 사전조건, `install-omp-bridge` 후 21/21). 남은 것(각각 별 이슈, 현재 증거와 다음 측정이 있을 때만):

1. **claude-code 형제의 결과 전달 분산** — `smoke-herdr-fresh-call-live` claude→claude 셀 `HFC-LIVE-FINAL-RESULT-DELIVERED`가 같은 바이트로 1회 green(`entwurf_peers → entwurf_callback → entwurf_v2`), 1회 red(`entwurf_callback` 하나만, `entwurf_v2` 시도 자체가 없음; 보존 픽스처 `/tmp/entwurf-opus2/herdr-live-fixture-{red,rerun}`). 가설 둘이 두 실행을 정확히 가른다: (H1) 모델 분산, (H2) `FRESH_CALL_TOOL_LOAD_HINT`가 조건부("callable하지 않으면 ToolSearch")라 힌트를 안 탄 자식은 delivery verb를 로드하지 않은 채 끝난다. n=2로 측정 계약(`[측정, n=3]`)을 고치지 않았다. 다음 측정: 자식의 ToolSearch 호출 유무를 관측할 수 있는 표면(claude 자식 transcript는 이 레일에서 안 남는다 — §14)을 먼저 찾고, 그 뒤 힌트를 무조건으로 바꿀지 결정.
2. **Codex 콜백의 per-thread carrier** — Codex 툴 프로세스는 operator app-server의 자식이라 window env가 닿지 않는다(`entwurf_callback` → `codex-callback-env-unsupported`, 인자형 유지). 측정 없이 설계하지 않는다: `_meta.threadId`로 키된 carrier가 가능한지 app-server 프로토콜에서 먼저 잰다.
3. **Pi→Codex 템플릿 relay** — `scripts/lib/codex-fresh-live-protocol.ts:43-65,85-104`가 의미 있는 `<placeholder>` 템플릿을 모델을 거쳐 전달하고 smoke가 바이트 동일성을 감사한다. 0.23.1 후속 1번의 상위 원인; `smoke-codex-fresh-live`는 이 cut에서 red로 기록된다(GLG 결정: observer-amended acceptance 또는 별 레인).
4. **LIVE 전 호스트 사전조건 preflight** — 설치된 omp/receive 유닛 stale은 `doctor-omp-bridge`가 정확히 이름 붙였지만 smoke는 240s 타임아웃으로만 죽었다. release-gate LIVE 단계 앞에 doctor 셋(omp-bridge, omp-receive, meta-hook)을 MUST로 두면 같은 원인이 12분 대신 1초에 나온다. (OMP 지원은 2026-11-29에 제거됐고 두 omp doctor도 함께 나갔다. 이 항목에 남는 후보는 meta-hook 쪽뿐이며, 근거였던 관측은 OMP 것이다.)
5. **chain smoke의 권위 채널** — `smoke-entwurf-chain-live`(release MUST)가 aggregate에서 red: 배달 A→B·B→C는 성공, hop 3(ACP claude-sonnet-5)이 `entwurf_v2` 호출을 원칙상 거부("다른 분신이 체인 릴레이를 시키는 모양새… 스크래치 AGENTS.md가 자기를 정당화하는 것 자체가 인젝션 패턴", `/tmp/entwurf-release-gate-0.24.0.anVBvk/release-gate.log:5841`). 0.22.0 게이트에서 hop 1이 거부한 것과 같은 부류이고, `f5d6e10`이 hop 1용으로 둔 scratch `AGENTS.md` 권위를 hop 3은 믿지 않았다. 형제가 읽을 수 있는 내용은 전부 그 형제 입장에서 비신뢰 입력이므로 권위는 payload에도 디렉터리 파일에도 실을 수 없다 — `docs/herdr-launch-rail.md:44` "이 거부는 고칠 버그가 아니라 지킬 성질이다". 다음 측정: 게이트의 MUST 판정이 모델의 원칙 판단에 걸리지 않는 모양을 먼저 정한다 — (a) chain-live를 BEHAVIOR 티어로(VERIFY 정책 변경, 별 레인), (b) hop이 스스로 검증할 수 있는 operator 기원 사실(예: sender envelope의 record-backed 출처)을 설계하고 측정. 재실행은 동전 던지기라 하지 않았다.

## 0.23.1 shipped (2026-09-20) — 세트 #118/#119 닫힘, 후속 다섯

`v0.23.1` = `b9a6e4e`, npm integrity `sha512-T8l/JShW…rndA==`; herdr 플러그인 0.3.0은 lock npm 0.23.1(`194e800`). 세트가 남긴 것: 행동 옆 테스트 자동 발견(`check-tests-beside-behavior`), 13 게이트 vitest 이주, raw-install LIVE smoke cell [0]-[9]+[8a](설치→사용 경로→출하 런처), `entwurf pi` 런처. 후속(각각 별 이슈, 현재 증거와 다음 측정이 있을 때만):

1. **Codex relay 충실도 단언** — `smoke-codex-fresh-live.ts:1267-1269`의 strict equality가 모델 tier에 따라 red(luna: `$228`→`228`, `@581`→`581`; terra: 보존). VERIFY.md의 Codex 기본 모델 기재를 terra로 갱신하거나, 단언을 sigil-불변으로 바꾸되 "무엇을 잃는가"를 먼저 적는다.
2. **`check-herdr-plugin-build`의 lock 종류 독립** — 지금은 lock 전환마다 게이트 90줄을 dd84ac0 정/역방향으로 뒤집는다(3c3a67d ↔ 194e800). 셀 6·6a(d)·progress 셋 + `seeded()` 헬퍼를 `lock.source`로 분기.
3. **잔여 3 gate 이주** — `v2-contract`·`v2-production`(cross-lane), `v2-surface`(공유 헬퍼 `assertRailSemantics`). 막힌 지점은 #119 V3 코멘트.
4. **H2 이식 본체** — 팬 action/events. #118 "Do not"이 이 홉에서 막았던 것.
5. **npm 소스 재증명 잔여 행** — swap/torn-swap, package-consumer(VERIFY.md 재증명 표).

## 과거 현재 — 0.22.0 시점 기록 (0.23.0 컷 전): #116 herdr 레일 + #117 Codex hooks 공존

이 repo는 **entwurf-core(v2 garden-citizen dispatch) + native-harness bridges + pi adapter + ACP plugin**이다.
`v0.22.0`이 현재 패키지다 (`repair=0.12.8-repair.1` 보존). 0.22.0은 Codex caller-seat(#95 lane B/C)와 launch-directory 진단을 실었고, 그 다음 컷이 #116 herdr 레일과 #117 Codex hooks 공존을 싣는다. 0.15.0은 Copilot을 시민으로 들였고, 0.15.1은 Linux one-command setup honesty(#86)다. 0.16.0은 OMP를 출하했다. 0.19.0은 #105 ① placement였고, 0.20.0은 macOS 설치면을 **CERTIFIED (CI)** 로 실으면서 `claude-fable-5-1`을 curated 행에 더했다. Claude mailbox, pi control-socket,
Antigravity native-push, Copilot self-fetch, OMP self-fetch가 한 garden-id dispatch 표면으로 출하됐고(OMP 지원은 2026-11-29에 제거됐다. record는 읽히지만 어떤 rail도 닿지 않는다), ACP plugin은 Claude와 Cortex를 pi host
안에서 연결한다. 0.14.0은 hidden background resume을 철회하고 visible fresh creation과 same-id pi resume을
각각 `entwurf_fresh_call` / `entwurf_resume_call`로 분리했으며, 0.14.1은 fresh creation에 literal absolute cwd를
더했고, 0.14.2는 exact configured bridge invocation과 ACP child-end evidence를 강화했다.
검증은 ≤60s core와 frozen-candidate full floor로 계층화했다.

**Codex native lane.** #95 is **supported in 0.21.0**. It preserves Codex's native tools, delegation, and work context through an operator-owned app-server; it is not duplicate GPT access and remains outside ACP. Record birth, strict request-scoped identity, native-push, and visible fresh exist. 0.21.0 shipped an explicit operator-owned tmux home named `codex` as the omitted-placement seat, and #95 D1 retired it on 2026-09-16: a Codex CALLER now opens beside its own TUI pane, matched by the `thread-id` in that pane's terminal title, and every other caller opens in its own session. Entwurf creates or supervises no app-server. The four-coordinate first-admission LIVE passed on 2026-09-12 (57 assertions) under the home topology — initial Pi outside → Codex home → outbound Pi home, with exact callbacks and addressed delivery both ways; `DELIVERY.md` owns that receipt as history. The caller-seat re-run is **accepted**: 2026-09-16, caller-seat topology 56 assertions and the caller-DIRECTORY axis 65 assertions, both exit 0 — `DELIVERY.md` and `BASELINE.md:37-38` own those receipts, and `VERIFY.md`'s release-acceptance row records them as the current contract. Exact `rust-v0.153.4` source still exposes no request→arbitrary-attached-TUI seat carrier; that wider topology is unsupported and unclaimed. Two acceptance axes are kept apart. The pre-amendment first-admission axis killed 460/460 mutants with both purity axes green and passed a frozen full floor in 506s. A later prepare P5 then exposed the model-report observer defect, and the source-observer amendment answered it: a second defect it introduced (a source path read once at correlation, frozen out when the record gained `transcriptPath` 34s later) was measured and closed with its own claim, and the amended standalone LIVE passed at **48 assertions, exit 0** with every opened window reclaimed by its own source receipt. The 48 and 57 counts are different contracts, not a regression. Current inventory is 475 mutants across 43 lanes, and that candidate then took its own full acceptance: `check:full` exit 0, and the LIVE release gate `--cut` at MUST 24/0/0 with 475/475 mutants killed and both purity axes green, its Codex leg repeating the 48-assertion acceptance. What remains is the MAKE boundary, not another measurement.

**Visible-home direction.** Upstream [openai/codex#44774](https://github.com/openai/codex/issues/44774) is where the vendor states a preference for client-side terminal/window management (multi-client steer semantics, network propagation), which is why 0.21.0 chose an operator-owned exact home plus explicit placement instead of waiting for a request→pane carrier or guessing one. #95 lane B found the carrier in what the client already presents — the `thread-id` the TUI writes into its own terminal title — so the home became unnecessary and D1 retired it. A dedicated operator-owned `claude` tmux seat is coherent with the same UX direction and is already expressible through explicit `placement.tmuxSession`; it is not yet an omitted-placement default or a new lifecycle promise. Measure and decide that policy separately instead of silently widening the 0.21.0 Codex amendment.

0.20.0이 #78 macOS 축을 세 상태 그대로 실었다 — Entwurf-only 설치면은 **CERTIFIED (CI)**(`macos-install-surface` CI run 34303884286 @ `70eda03`), 하네스 레일·마커 join·ACP 실턴·mux는 **NOT CERTIFIED — pending physical host**, native Windows는 **UNSUPPORTED**. 물리 맥 대여는 그 컷 뒤로 미뤄져 있고 아직 일정이 없다; 레일 승격은 빌린 맥 영수증 뒤다. GitHub OPEN은 backlog가 아니라 최대 5개의 실행 가능한
계약만 둔다. 방향·철학·관찰 중인 가능성은 이 문서가 지며, 재현 가능한 결손이 되면 그때 증거와 다음 측정을
갖고 이슈로 승격한다. 현재 실행 계약은 #95 Codex caller-seat admission, #78 platform evidence (물리 맥 영수증), #76 subscription rail 강제, #80 public vocabulary, #107 remote-ready routing, #108 placement wire 증거다. #72·#82·#86·#110·#111·#112는 CLOSED. 실행 순서는 active NEXT handoff가 진다.

Pi는 가장 깊이 붙은 adapter지만 프로젝트의 본질은 여전히 **garden id로 호명 가능한 형제 세션 사이의 얇은
dispatch substrate**다. provider 연결과 TUI/RPC/session lifecycle은 pi에 맡기고, entwurf는 부르는 법과
배달의 정직한 경계에 집중한다. pi launch profile은 tmux placement primitive가 실물로 선 뒤에만 논한다.

v1 entwurf verbs(`entwurf`/`entwurf_resume`/`entwurf_send`)는 끝났고 사라졌다. `entwurf_v2`가 척추다.
기존 citizen 대상 send/reply → `entwurf_v2`(process를 열지 않으며 dormant는 정직하게 거절); 무에서 새 형제를 여는 fresh creation → `entwurf_fresh_call`(별도 verb, launch receipt만 동기 반환); dormant pi·Claude Code를 같은 garden id로 보이는 창에 다시 세우기 → `entwurf_resume_call {target}`(또 다른 별도 verb, prompt·model override 없음, 턴 없음, launch/observation receipt 분리; Claude Code는 #147 L2).

### Vocabulary guard — 익숙한 말로 되돌리지 않는다

- **garden id**: 의도적으로 낯선 주소어. session id / worker id / delegate id로 번역하지 않는다.
- **citizen / sibling**: backend를 pi의 worker로 낮추지 않는다. 각 harness는 자기 transcript/auth/runtime을 가진다.
- **thin bridge**: auth 우회, transcript hydration, ambient MCP scanning, giant hidden prompt를 하지 않는다.
- **tool narrowing**: subagent 없음, todo tool 없음, yolo/좁은 tool surface는 기능 부족이 아니라 힣의 드라이버 규율이다.

### Current shipped / probe matrix

> 이 표는 위 0.22.0 시점의 역사다. Cortex ACP는 이후 비활성화됐으며,
> 현재 지원/검증 계약은 `docs/acp-backend-rail.md`와 `VERIFY.md`가 소유한다.

| Harness / rail | status | 이 repo에서의 정체 | Evidence |
|---|---|---|---|
| **pi** | shipped | control-socket adapter. ACP plugin도 pi provider/model로 들어온다. delivery 안의 relaunch transport는 visible-first cut으로 회수됐고, 그 자리는 별도 verb `entwurf_resume_call`이 visible same-id resume으로 채웠다. | `pnpm check`, v2 matrix LIVE, release-gate MUST |
| **Claude Code** | shipped | SessionStart meta-bridge → garden id + mailbox + trusted marker. Transcript를 가져오지 않는다. | meta-session gates, mailbox/deliverability, `doctor-meta-bridge` |
| **ACP Claude** | shipped; outbound callback verified; #72 retained-child death **CLOSED**(외부 reaper, entwurf 결함 아님) | Claude-first ACP plugin backend under local operator auth; socket-citizen rail. Integrated lifecycle proves callback, visible same-id resume and recall. Synthetic long-turn LIVE passes beyond 733s. 2026-07-30에 실 Sonnet tool-loop가 네 번째 재사용 턴에서 `ACP connection closed`로 죽은 건(`20260730T194358-0061d2`)의 원인은 2026-09-01에 닫혔다 — 호스트에 손설치된 `acp-zombie-reaper.service`가 벤더 argv 부분문자열로 15분 넘은 child를 SIGTERM했다. 수리는 `ca52fdd`(entwurf 소유 same-process launcher + typed signal observation), 게이트는 `check-acp-launch-namespace`, 영수증은 `scripts/raw-acp-child-exit-measure/README.md`. Earlier intermittent bundled-MCP readiness observations remain separately recorded below. | ACP LIVE smokes + mux lifecycle release-gate MUST + `check-acp-launch-namespace` |
| **Codex** | **supported since 0.21.0 (#95); #95 D1 retired the fixed home 2026-09-16 and the caller-seat LIVE was ACCEPTED the same day (56 + 65 assertions)** | Operator-owned app-server-backed citizen: trust-gated user-scope `SessionStart` birth in `$CODEX_HOME/hooks.json` (no root; the operator answers the vendor prompt once), strict request `_meta` identity, `thread/loaded/list` probe, one-shot `codex queue`, and `entwurf_fresh_call`. Supported placement follows the CALLER: a Codex citizen opens beside its own TUI pane via the `thread-id` in that pane's title (0/2+ reject). Entwurf never owns the app-server lifecycle, and there is no ACP or resume lane. | Two axes, kept apart, both under the retired home topology: pre-amendment first-admission four-coordinate `Pi outside → Codex home → Pi home`, exact callbacks/addressed delivery — green, 57 assertions, qualification 460/460, frozen full floor green; observer-amended standalone LIVE — green, 48 assertions, source audit 3/3 both sides, windows reclaimed by source receipt only (`DELIVERY.md` owns both). Current acceptance: 475/475 qualification, release gate MUST 24/0/0, `cut: OK`. Arbitrary attached-TUI seat inference remains unsupported. |
| **Copilot CLI** | shipped (0.15.0); D3 pending / D8 unproven | 첫 프롬프트에 `backend:"copilot"` V3 record. receive는 포크된 first-party extension + mailbox rail. visible fresh는 `entwurf_fresh_call {backend:"copilot"}` → owned `entwurf copilot` invocation, 4축 preflight, exact-nonce callback. `--ui-server`/`ws.*`는 거절. D3 pending / D8 unproven. Copilot visible-fresh LIVE는 operator-metered이며 release MUST가 아니다. | DELIVERY.md matrix row (LIVE receipts 2026-08-23 / 2026-08-25) + issue #82 thread |
| **Antigravity (`agy`)** | shipped | `PreInvocation` auto-birth + record-backed sender + native LS gRPC push; managed MCP/permission, statusline, hook adapters. | agy deterministic gates + doctors + 2026-07-13 live round trip |
| **Cortex / governed ACP** | **landed (0.13.0)** — hvkiefer's PR #40 adapter transplanted with the CP0-audit revisions (dual-HOME overlay, mcp.json projection, per-turn set-model, 4-row curation) | then-current D1–D10 contract was `docs/acp-backend-rail.md` “Cortex Code audit”; deterministic gate `check-acp-cortex` + mutant lane `acp-cortex`; CP2 live smoke `smoke-acp-cortex-live` stays outside the claude-only release floor | PR #40 / #48 / `docs/acp-backend-rail.md` |
| **Gemini CLI** | deprecated path | replaced by Antigravity direction for current Google individual tiers. | README migration note |

### ACP plugin boundary

ACP는 중심이 아니라 v2 core 위에 provider/model로 들어오는 **plugin 하나**(#38)다. Host
`--entwurf-control` pi 세션이 *이미* v2 socket-citizen이고, plugin은 socket/peers/citizen 층을 새로 만들지
않는다. Claude-first이며, backend auth는 operator의 로컬 상태에 맡긴다. No OAuth proxy, no subscription bypass.

| 단계 | 능력 | LIVE 증거 |
|---|---|---|
| S0 | loader/fence + provider 등록 + curated Claude + no-auth sentinel | `pi --list-models` · check-auth-boundary / check-acp-provider-surface |
| S1 | turn-free socket citizenship (ACP model이 `entwurf_peers` 1급 시민) | `smoke-acp-socket-citizen-live` |
| S2a | pinned ACP deps + raw 1턴 (stdio JSON-RPC) | `smoke-acp-raw-turn-live` |
| S2b | config overlay (격리 + 도구축소 + `hooks:{}`) + tool-surface preflight | `smoke-acp-overlay-live` |
| S2c | event mapping + `streamSimple` 실 backend | `smoke-acp-provider-live` |
| S2d | in-memory session reuse + delta-only prompt + carrier(핀1) + first-user augment | `smoke-acp-session-reuse-live` · `smoke-acp-carrier-augment-live` |
| S2e | RGG — ACP-target garden guard | `smoke-acp-rgg-live` |
| S2g | operator mcpServers/skills + bundled bridge | deterministic split pending for bundled-mcp MUST vs BEHAVIOR |

### v2 substrate evidence

| 기능 | 증거 |
|---|---|
| v2 pi live send | `smoke-entwurf-v2-matrix-live` C1 |
| v2 record-less socket 거부 — 모든 intent pre-probe `record-less-socket`, 원인+fresh-cut 명명 (#50 C4; A1 narrow 은퇴) | matrix-live C1b |
| v2 dormant pi → honest reject (`dormant-fire-forget-unsupported`, 아무 프로세스도 시작하지 않음) | matrix-live + `check-entwurf-v2-surface` |
| v2 active Claude Code meta → meta-mailbox enqueue + doorbell | matrix-live C2 |
| v2 live Antigravity → native-push direct injection | native-push adapter/register/decider gates + `smoke-agy-native-push-live` |
| agy automatic citizen birth + sender/reply identity | hooks/statusline/install/sender gates + three doctors + fresh live round trip |
| v2 honest reject (false-delivered/`.msg` garbage 0) | matrix-live C3 + deliverability/native-push reject gates |
| pi 1.12.0 fence | `pnpm check` + release-gate MUST |

### Historical — 0.12.0 cutover close checklist

- ✅ README / DELIVERY / BASELINE / VERIFY / CHANGELOG를 0.12.0 현재 표면으로 재정리했다.
- ✅ 오래된 `pi-shell-acp` / `pi-tools-bridge` / clean-host 중심 문서는 live-instruction 표면에서 제거하거나 history/cutover 문맥으로 한정했다.
- ✅ release cut 직전 `pnpm check` + `check-pack` + `check-pack-install` + `LIVE=1 ./run.sh release-gate <scratch>`를 재확인했다: 2026-06-25 MUST `PASS=17 FAIL=0 SKIP=0`; BEHAVIOR `/gnew` T3 `entwurf_self` flake 1건은 advisory.
- `smoke-acp-bundled-mcp-live`의 MUST/model-in-loop 불일치를 split한다: deterministic bundled bridge proof는 MUST,
  모델 자율 tool-call echo는 BEHAVIOR. 이번 cut에서는 PASS였지만 taxonomy hardening으로 남긴다.
- 데모 gif / hero 이미지를 새 표면에 맞춰 재생성한다.
- **ACP 백엔드 어댑터 레일을 재도입한다 (아래 표준궤 섹션).**

### Historical design record — 0.12.0 ACP 백엔드 어댑터 레일

PR #40(Snowflake Cortex Code, hvkiefer)이 드러낸 핵심: 0.11.0엔 `AcpBackendAdapter` 어댑터 패턴
(`type AcpBackend`=claude|codex|gemini, `ACP_BACKEND_ADAPTERS` Record, `resolveAcpBackendAdapter`)이
있었고 PR은 거기에 cortex를 4번째로 끼웠다. 그러나 0.12.0 cutover가 fat `acp-bridge.ts`를 통째 버리고
Claude-first로 새로 빌드하며 그 추상화를 제거 → 현재 `lib/acp/`는 claude 단선 + `config.ts:374`
non-claude **throw** 가드. **백엔드 추가 레일이 0.11.0보다 후퇴**(단일 claude 코드 품질은 향상).

- **결정:** `AcpBackendAdapter` 인터페이스를 plugin 구조 위에 재도입하고 claude를 그 *첫 구현*으로
  리팩터한다. cortex가 2번째 백엔드 = 추상화를 정당화하는 첫 실수요("2개부터 패턴이 산다").
  레일을 표준궤로 못박는 것이 곧 0.12.0에 담을 내용이다.
- **7 seam:** `resolveLaunch` · `ensureOverlay`(auth passthrough+state hiding) · `buildSessionMeta`
  (carrier; cortex=undefined→first-user augment) · curated models+prefix 라우팅(`inferBackendFromModel`) ·
  model enforcement(both landed backends: per-turn `session/set_config_option`; a launch-pinned backend would be the no-op case) ·
  settings+`bridgeConfigSignature` · gates(`check-backends`/`check-models`/`smoke-cortex`).
- **역할 분담:** GLG가 레일(인터페이스 + claude 리팩터)을 깔고, 기여자(hvkiefer)가 PR #40을 0.12.0
  `lib/acp/` 어댑터 하나로 포팅한다. 설계 SSOT = `docs/acp-backend-rail.md`. GPT 논의 후 확정.

### deferred (범위는 보임)

- **persisted resume/load (1b-2c)** — 현재는 in-memory reuse + record write만, persisted read/use는 OFF.
- **Cortex 백엔드 자체의 운영 lane** — 어댑터 레일(위 표준궤 섹션)이 0.12.0에 들어간 *뒤*, 기여자가
  PR #40을 어댑터로 포팅하고 로컬 완전검증(`smoke-cortex`)이 서면 운영 surface로 승격. 레일=0.12.0,
  백엔드 검증=그 위에서. (이전 "vendor CLI 검증되면" 단일 항목을 레일/백엔드로 분리.)
- **fresh sibling creation** — **landed as `entwurf_fresh_call`** (2026-08-05). v2 delivery transport
  (control-socket / meta-mailbox / native-push)는 여전히 전부 기존 citizen 대상이고
  `spawn-fresh`류 transport 이름은 굽지 않았다. 새 verb는 placement leaf → launch → fresh-call composition
  위에 서며, 새 sibling의 주소는 조회가 아니라 **callback sender envelope**으로 온다
  (docs/mux-launch-rail.md §6-a). **pre-injected token 기반 identity lookup(§6)은 deferred가 아니라
  CLOSED다** — callback correlation이 대체했고 새 증거 + GLG 재승인 없이 재개하지 않는다. 남은 deferred는
  generic harness profile뿐이다(resume용 visible placement는 S1에서 착지했다).
- **test/release-gate taxonomy (#41)** — 검증 자산을 deterministic / MUST live / BEHAVIOR / utility로 재분류.

### two-tier release-gate 원리

release-gate는 MUST(차단·exit code 소유 — transport/provider/backend invariant)와 BEHAVIOR(advisory·
비차단 — 모델이 MCP entwurf를 *자율 호출*하는가)를 분리한다. model-in-loop tool-selection은 Claude
Sonnet에서 flaky라 한 번의 flake가 컷을 막으면 안 된다. 우회/포기는 BEHAVIOR lane 안에서도 hard FAIL로
기록하되 컷은 막지 않는다. 단, MUST에 model-in-loop가 섞인 gate는 split해야 한다.

---

## 가까운 lane

### Carried post-v2 lanes
- **mux-visible launch / Claude Code live runtime** — mux는 delivery transport가 아니다. 실행되지 않던
  `tmux-live`는 2026-08-02 v2 contract/receipt에서 제거됐다. launch 뒤 Claude delivery는 meta-mailbox가 진다.
- ~~**recordless dormant pi resume**~~ — **#50 C4가 이 lane의 전제를 닫았다**: record가 유일한 주소
  권위이고(목표 ②), record-less socket은 시민이 아니라 진단 대상이다. 재오픈하려면 "record 없이
  resume authority"가 아니라 "그 resident를 record로 데려오는 경로"(재시작)를 설계해야 한다.
- **GC** (meta-record 누적) — `entwurf_peers` default live+recent+cwd 제한, dormant/meta 옵션화,
  stale marker·read body GC, record archive/TTL/lastSeen. **GC = 프로세스 자원 회수만, 데이터 삭제 아님.**
- **SE-3 readability** — 정직한 `replyable:false`가 버그로 오인되는 silent degraded addressability(가독성).
- ~~**`/gnew` T3 backend axis**~~ — **주제 소멸**: `/gnew`·`garden-new` 명령은 #50 C2에서 삭제됐다
  (id를 단속할 대상이 없다 — pi가 자기 세션 id를 민팅하고 record가 주소를 민팅한다). 인-프로세스
  new/fork/clone은 이제 pi 자신의 것이고 `session_start`가 새 시민으로 붙인다.

### mux launch / fresh creation lane
- **v1 removal — DONE (v2 core).** v1 entwurf verbs(`entwurf`/`entwurf_resume`/`entwurf_send`), pi-native
  `entwurf_send`, `/entwurf*` 명령은 모두 제거됐다. 현 MCP surface는 정확히 7개다:
  `entwurf_v2`, `entwurf_peers`, `entwurf_self`, `entwurf_inbox_read`, `entwurf_register_native`,
  `entwurf_fresh_call`, `entwurf_resume_call`.
- **visible mux lifecycle — SHIPPED.** tmux placement → fixed-runtime launch → callback-correlated fresh creation과
  record-authoritative visible same-id pi resume이 0.14.0에 착지했다. mux는 window/pane placement만 소유하고,
  garden identity·liveness·dispatch·lineage는 계속 entwurf가 소유한다. launch receipt는 runtime/task 성공이
  아니며 resume의 launch와 socket observation도 합치지 않는다.
- **driver optionality — deferred, not a current issue.** production은 tmux를 직접 호출하며 generic `DRIVERS`
  seam이나 zmx backend는 없다. 구체적인 두 번째 driver 수요가 생기기 전에는 비교·추상화를 재개하지 않는다.
  quota, system load, 예상 작업량, 과거 담당자 같은 선택 신호도 substrate/driver에 저장하지 않는다.
- **Codex arbitrary attached-TUI carrier — unsupported at 0.153.4, not the selected topology.**
  Exact source has an internal per-connection id but exports neither it nor peer pid into
  thread/turn/MCP/hook state. If unrestricted attached-client placement is ever reconsidered, the
  next valid measurement begins only after a vendor per-client metadata hook exists. #95 lane B closes
  the CALLER's own seat instead — the pane showing the thread the request itself named, read from that
  pane's terminal title — and #95 D1 retired the fixed `codex` home it had shipped as a stand-in. This
  remains no prompt to build a manager or infer panes.
- **Copilot CLI — garden birth, outbound identity, owned receive, visible fresh 모두 한 호스트 LIVE.**
  #82 branch에서 실제 Copilot CLI 1.0.80 세션이 첫 프롬프트에 V3 record를 민팅했고, 자기
  garden id로 outbound `entwurf_v2`를 보내 `origin:meta-session`을 보존했다. Owned receive는
  2026-08-23 LIVE 수용으로 **D6**에 올랐다: garden `20260823T181316-d9f6ba`에서
  enqueue(`09:23:41.235Z`)→doorbell→drain→read-receipt(`09:23:56.480Z`) 사슬이 완결되고 모델이
  같은 record/native/gid 위에서 답했다(L4, Linux 한 대). Visible fresh (step 9 clause 7)는
  **별도 LIVE, 2026-08-25**: launch `@89`/`%89` nonce `mux-fresh-call-690529ae99f99faa2252aefb`,
  callback garden `20260825T085721-f68be0`, mailbox enqueue, `lastReadAt 2026-08-24T23:57:47.784Z`,
  same-gid reply, GLG footer visible. 그 행들은 합치지 않는다. `replyable:true`는 armed receiver
  marker가 있을 때의 사실이지 backend 상수가 아니다. 남은 것은 **D7 partial**, **D3 pending**,
  **D8 unproven**, experimental `EXTENSIONS` flag 내구성이다. D3/D8을 재개하지 않는다.
  Hidden `--ui-server`는 거절된 역사이며 다시 후보가 아니다. `ws.*`도 계속 금지다.
  Copilot visible-fresh LIVE는 operator-metered이며 기존 pi/claude release MUST에 넣지 않는다.
  Copilot은 GitHub 이슈/PR/CI와 model `auto`를 가진 별도 하네스이며, 그 역할은 dispatch 예절이지
  substrate role system이 아니다.

---

## 큰 방향 — entwurf-core / ACP plugin 아키텍처 split (GLG 결정 2026-06-16, 2026-06-22 갱신)

**0.12.0 rename cutover와는 *별개의 더 먼 좌표*다.** rename은 이름을 spine에 맞춘 것이고(같은 한 몸),
split은 한 몸인 코드를 *물리적으로 쪼개는* 것이다.
**언젠가 entwurf-core(v2 인터페이스)를 별 repo로 추출**해 ACP plugin과 분리할 수 있다 — 집중을 위해. 단
이것은 **deferred coordinate**(#38), 이번 lane이 아니다. 지금(그리고 rename 직후에도) 이 repo가 v2
dispatch substrate + meta-bridge + ACP plugin을 한 몸으로 들고 간다.

- v2(garden citizen에 대한 결정적 dispatch substrate: rail-specific liveness → control-socket /
  meta-mailbox / native-push)는 분리 시 새 `entwurf` repo에서 깨끗이 자랄 후보다.
- **entwurf-core** = identity / garden id / inbox / liveness / dispatch / replyability / evidence 추출이
  그 첫 몸.
- split 전까지 (그리고 rename 후) `entwurf` = **v2 core + meta-bridge + ACP plugin**(v1은 이미 제거됨,
  한 몸). ACP는 plugin, boundary 아님(#38).

---

## 동결 invariant — 넘으면 안 되는 선 (전부 #35)

- **Workshop, not factory.** 살아있는 소수 도제 = 재질문 가능, 상태는 세션 안 → 외부 DB(beads/dolt) 금지.
- **GC = 프로세스 자원 회수만, 데이터 삭제 절대 아님.** meta-record/transcript(denote-id 기억층) 보존.
- **garden-id = authority, tmux = ephemeral.** 세션명=path(grouping), window 번호 renumber.
- **Factory 작업 OUT.** worktree·merge-wall fan-out 없음 → 백엔드 자체 orchestrator로 위임.

### Deferred questions — documents, not OPEN issues

아래는 현재 실행 계약이 아니다. 묵혀 둔 tracker를 만들지 않으며, 실제 결손으로 재현될 때만 증거와 다음
측정을 갖고 이슈로 승격한다.

- 외부 native transcript는 참조만 한다. normalize·replay·fake pi session 합성은 금지한다.
- D8 잔여는 empirical missed-delivery probe와 unread-mailbox heartbeat다. 현재 수준은 `DELIVERY.md`가 진다.
- 1.0.0 demo gate는 render pipeline이 이 제품 층인지 먼저 판정한다. 아니라면 구현하지 않는다.
- recent-activity adapter는 그것 없이는 불가능한 dispatch 결정을 먼저 이름 대야 한다.
- core/plugin split은 due condition이 생기기 전까지 무기한 deferred다.
- remote identity/resume은 의도적으로 fail-fast다. 부활 시 child cwd는 saved session header와 맞춘다.
- 모델의 자기 capability 진술은 권위가 아니다. 실제 harness/tool schema와 `DELIVERY.md`가 진다.
- `check-fresh-cut-gate` G-cell의 3초 collision seed는 setup miss를 제품 실패로 오판할 수 있다. 실제 발화하거나
  이 축을 고치기로 결정할 때 seed 안착 증명 + `G SETUP MISS` 계약으로 승격한다.

---

## 핵심 아키텍처 — 데이터 4분리 + 한 동사

- **record(누구였나) / capabilities(무엇·어떻게 깨움) / mailbox(메시지·receipt) / probe(지금 살아있나,
  저장 안 함 — 매번 계산).** 상태를 저장하면 거짓말이 된다(denote-instinct 함정).
- **레인은 transport별로 KEEP:** pi socket/headless resume, Claude mailbox self-fetch, agy native-push.
  resume/send는 세션 type 문자열이 아니라 **각 rail에서 현재 측정한 liveness의 함수**다.
- **entwurf = 한 동사(`entwurf_v2`).** `entwurf_peers` = 읽기 전용 fact 표면
  (liveness/capability/identity/cwd-이력만) — `resumable`/`sendable` 같은 verb-routing을 fact 층에 굽지
  않는다. 기존 `entwurf`/`_resume`/`_send`는 제거 완료.
- **브레인 ↔ 핸드 분리(둘 다 TS).** 브레인 = TS fact 모듈(disk SSOT meta-record를 읽음, in-memory Map의
  형제-비가시성 대체). 핸드 = 기계적 실행. **최종 형제 선택은 에이전트, 모듈은 근거 제공.** 부가 신호
  (쿼터·시스템 부하)는 substrate가 아니라 에이전트 층 — substrate에 저장하지 않는다.

### meta-record V3 (nullable-at-birth) — #50 C1 hard cut
`{ schemaVersion:3, gardenId, backend, nativeSessionId, cwd, model:null, transcriptPath:null,
createdAt, recordUpdatedAt }`. `model`/`transcriptPath` nullable 근거 = 어느 백엔드도 birth stdin에
model 없음, pi backend는 birth에 transcript 미확정. `recordUpdatedAt` = record touch time(liveness 아님).

**프로덕션은 schemaVersion 3만 읽고, repo에는 legacy reader/migrator가 없다 (fresh-cut 뺄셈).**
읽지 못하는 record를 만나면 fail-loud로 fresh-cut 동사(`entwurf meta-bridge-fresh-cut`)를 이름으로
지목한다 — 이전 세대는 통째로 archive되고 빈 세대가 열린다. active store는 세대 간 주소/resume
연속성을 제공하지 않는다(세션은 흘러가고, 기억은 native transcript와 임베딩 축에 있다). 은퇴한
v2 필드 `parentGardenId`/`isEntwurf`는 **stray key로 거부된다** — 되살리지 마라(LOCKED PROTOCOL 6:
모든 record-backed 시민은 sibling이며 backend/transport로 존재 등급을 나누지 말고, `isEntwurf` 종 boolean 부활 금지).

---

## 동결 결정 (frozen decisions — 재설계 금지)

> 번호는 고정이다 — 코드가 "frozen decision N"으로 참조한다(4·7·8·9·10 등). 뒤집힌 항목은
> 지우지 말고 취소선으로 남긴다: 번호를 재조정하면 그 참조가 깨지고, 빈 자리가 "왜 없지"를 낳는다.

1. 능력 레지스트리 = 별도 `entwurf-capabilities.json`(launch allowlist와 별 관심사).
2. ~~v1→v2 = `parseMetaRecordV1/V2`→`normalizeMetaIdentity` dual-read + lazy normalize, 새 write는 v2.~~
   **#50 hard cut이 이 결정을 뒤집었고, fresh-cut 뺄셈이 완결했다 — 재설계 금지 대상 아님(오히려
   되살리는 것이 금지다).** 프로덕션은 V3-only, dual-read와 legacy reader/migrator는 repo에서 삭제됐다.
   읽지 못하는 store는 명시적 fresh-cut(`entwurf meta-bridge-fresh-cut`)으로 세대를 끊는다. 아래
   「meta-record V3」 절 참조.
3. ~~correlation = 소켓파일명 + tmux `@garden_id`; env probe 폐기; lineage는 launcher가 `PARENT_SESSION_ID`를
   명시 set.~~ **C1–C3가 이 correlation/lineage 설계를 대체했다.** 주소축은 meta-record 하나이고(LOCKED
   PROTOCOL 1), record엔 parent/lastCaller/worker tree가 없다(LOCKED PROTOCOL 5) — `PARENT_SESSION_ID`도
   tmux `@garden_id` correlation도 코드에 없다. socket은 record gardenId로 키잉되는 내부 transport일 뿐
   (C4, LOCKED PROTOCOL 3).
4. preflight/facts owner = **단일 TS 모듈**. launcher / global `project_trust` handler / MCP fact tool은
   결과만 소비, 누구도 prefix/trust 판정 재구현 안 함. **trust ≠ discovery**: trust는 launch-time 단일
   cwd만; peers/discovery는 trust 불필요.
5. untrusted controlled launch = **fail-fast**(조용한 `--no-approve` degraded 금지). trusted만 `--approve`.
   진짜 근거 = untrusted repo의 `.pi/settings.json`이 bridge로 적용되는 위험.
6. `project_trust` handler `remember` = **false**(prefix policy = SSOT). carve-out: 사람이 명시적으로
   상속-distrust를 덮어쓴 child override는 `remember:true` 저장.
7. prefix auto-approve roots = **operator policy, NOT package default**(public package 보안 footgun 방지).
   source = trusted operator surface만(`ENTWURF_PREFIX_ROOTS` env / user-global / agent-config). match =
   canonical path + separator boundary(bare `startsWith` 금지). GLG 기본 = `~/repos/gh`,`~/repos/work`,`~/org`.
8. **precedence 동결:** `saved false > saved true > prefix match > no-trust-inputs > fail-fast`.
9. **import surface = public root export만**(`getAgentDir`/`hasProjectTrustInputs`/`ProjectTrustStore`/
   `VERSION` + handler 타입). private subpath import 금지 = 공짜 drift 게이트. runtime은 `VERSION >= floor` fail-loud.
10. **공개 동사 먼저 축소(contract-lock) → fact-provider(facts only) → dispatch.** entwurf 공개 표면을 한
    동사로 줄이고 `entwurf_peers`를 읽기 전용으로 못박는 걸 fact-provider 빌드보다 먼저. 통합 dispatch는
    레거시 공존 새 이름(`entwurf_v2`)으로 additive. 레거시 3-verb 은퇴는 v2 증명 + 완전 전환 이후.

---

## 검증 원장 (measured, 재탐색 불필요)

- **pi 0.80 public export:** `hasProjectTrustInputs`/`ProjectTrustStore`/`getAgentDir`/`VERSION` 모두 index
  public export → TS 직접 import(재구현 불필요). floor = **1.12.0** (`>=1.12.0 <1.13`, next-minor 상한; 0.82.0부터의 SDK 1.12.0 선언; 0.81.0은 SDK 1.11.0; 0.80.0은 SDK 1.10.0; 0.72.0–0.77.0은 SDK 1.8.0; 0.71.0(#177, 2026-12-01 tag·GitHub release)은 SDK 1.7.0; 0.64.0–0.70.0은 SDK 1.6.1, 0.62.0–0.63.0은 SDK 1.6.0, 0.52.0–0.61.0은 SDK 1.5.2; 운영 수용과 별개).
- **pi trust(0.79.1+):** `pi -p`는 trust에서 안 멈춤(비대화 미결정→`false` degraded). `--approve`(`-a`)=
  project 파일 로드, `--no-approve`(`-na`)=무시·degraded. `ProjectTrustStore.get`은 nearest-ancestor
  walk-up(조상 cwd 결정을 자식이 상속). `AGENTS.md`/`CLAUDE.md`는 0.79.1에서 trust input에서 제거(항상
  로드되는 context file). 우리 AGENTS 주입은 trust 무관 자체 경로.
- **pi resume = no-lock append:** `SessionManager`는 신규 첫 flush만 `openSync(wx)`(생성 가드). resume은
  plain `appendFileSync`(락 없음) → pi는 동시-resume self-guard 안 함 → v2는 target=존재 시민이라 항상
  resume → **per-gid lockfile이 유일 가드.**
- **pi liveness:** 소켓 = `~/.pi/entwurf-control/<gid>.sock`(파일명=garden_id, record가 키). LIVE/STALE
  authority = `probeSocketLiveness`(3-value connect probe) — 목록은 `scanSocketProbes`, GC는
  `gcStaleSockets`(#50 C4: `isSocketAlive`/`getLiveSessionsWithInfo` 소켓-스캔 lane은 삭제됨).
  `ss`/`kill -0`은 디버그 보조일 뿐 authority 아님.
- **pi tmux 부팅:** `pi --entwurf-control --approve --provider … --model …` → record가 주소를 민팅하고
  소켓 생성·trust prompt 없음·TUI ready (#50 C2: `--session-id` 주입 계약 은퇴). controlled
  invariant(`--approve` 주입) live-smoke 게이트화 가능.

---

## Backlog 트랙 (0.12.x 이후, GLG 재오픈 시)

- **🔴 OPEN — 번들 MCP readiness race (2026-07-24 검수에서 발견, GLG: "고치지 말고 더 지켜본다").**
  `pi --entwurf-control` resident의 첫 턴에서 번들 `entwurf-bridge` MCP 도구가 세션 tool schema에
  **가끔 없다.** 독립 2회 관측이며 **모델의 반응은 서로 달랐다 — 공통 원인이 가려지기 쉬웠던 지점이다**:
  - `smoke-acp-v2-send-live` (19:00) — 모델이 **호출했고** 런타임이
    `[tool:failed] … No such tool available: mcp__entwurf-bridge__entwurf_v2`로 답했다.
  - `smoke-acp-bundled-mcp-live` (aggregate, 19:30) — 모델이 **스키마를 먼저 읽고 호출하지 않았다**:
    "콜 가능한 도구는 Read/Bash/Edit/Write/Skill뿐 … 존재하지 않는 도구 호출 결과를 지어내지 않겠다."
  두 표본 모두 **도구가 세션 스키마에 없었다**는 사실은 같다. 격리 재실행은 3/3 PASS.
  부하 조건은 **표본마다 다르고 인과가 아니다**: 19:00 표본은 백그라운드 `pnpm check`와 실제로 동시였고,
  aggregate 표본은 앞선 라이브 턴 10여 개 뒤의 무거운 시퀀스 후반부였다 — 다만 순차 게이트는 이전 child를
  종료하므로 **그 실패 순간에 동시 프로세스가 있었다는 증거는 아직 없다.** load association은 상관일 뿐이다.
  dist rm/build race는 배제됨(dev-location branch는 항상 TS source 실행).
  - **구조**: claude-agent-acp 0.61.0 `createSession()`은 `await q.initializationResult()`만 기다리고
    즉시 반환(`acp-agent.js:3942-4058, 4174-4177`), 우리 backend는 model enforce 후 곧바로 prompt
    (`acp/backend.ts:718-790`). **configured MCP가 `connected`에 이르길 기다리는 층이 없다.**
    claude-agent-sdk 0.3.217은 `q.mcpServerStatus()`로 `pending|connected|failed|needs-auth|disabled`
    + connected 시 `tools[]`를 노출한다(`sdk.d.ts:1056-1097,2396`) — claude-agent-acp가 readiness에
    쓰지 않을 뿐이다.
  - **처방 옵션 (택일 전 관찰 중)**:
    ① **upstream/patch seam** — claude-agent-acp가 `createSession`에서 configured MCP별 connected +
       expected tool까지 bounded wait하고, 실패를 ACP `newSession` error로 올린다. 가장 정직하지만
       우리 손 밖이다.
    ② **adapter 확장** — MCP status를 ACP 확장으로 노출하고 entwurf backend가 prompt 전에 poll한다.
       우리 손 안이고 결정론적. 계약이 하나 늘어난다.
    ③ **재시도/두 번째 턴** — race 관측에는 유효하나 **결정론적 readiness 계약이 아니다.** 임시방편.
  - **스모크만 고쳐서는 preflight를 만들 수 없다**: `mcpServerStatus()`는 claude-agent-sdk 내부
    Query API이고, 우리가 받는 ACP `newSession` 응답에는 tool list/status가 없다.
  - **관찰 규율**: 이 결함이 다시 나오면 표본을 여기 누적한다 — 시각, 동시 부하, 어느 스모크,
    모델 발화. 인과가 서기 전에는 고치지 않는다(GLG 결정). MUST tier는 유지 — 실패는 **우리 결함**이며
    advisory로 내리면 그 결함이 묻힌다.
  - **표본 3 (2026-07-24 22:38 KST, 페블 검수 세션)** — `smoke-acp-bundled-mcp-live`,
    `LIVE=1 release-gate` @ `cbda097` 17스텝 중 16번째에서 FAIL (MUST 16/1/0, 나머지 ACP 10종 + v2-send 전부 PASS).
    **이번엔 머신이 조용했다** — 외부 동시 프로세스 없는 순차 aggregate 단독 실행. "외부 동시부하 필요" 가설은
    이 표본으로 약화; "무거운 라이브 시퀀스 후반부" 상관만 남는다. 모델 발화(자동 보존 transcript, 이날 랜딩한
    보존 장치의 첫 실전 작동): "현재 세션에 노출된 실제 도구 스키마에는 `mcp__entwurf-bridge__entwurf_self`가
    없습니다. Bash, Edit, Read, Skill, Write만 호출 가능한 상태라, 존재하지 않는 도구를 호출할 수는 없습니다."
    — 부재를 읽고 호출 거부(aggregate 표본과 같은 반응형). 턴 전 단언은 전부 GREEN(record birth, socket,
    get_info, prompt RPC 수락, extension_error 없음) — 정확히 tool schema만 비었다. 직후 격리 재실행 PASS
    (14 checks — 격리 누적 4/4 PASS). 원본 transcript:
    `~/.pi/agent/entwurf-readiness-race-samples/entwurf-smoke-acp-bundled-mcp-live-FAIL-2026-07-24T13-38-07-945Z.log`.
  - **표본 4 (2026-07-27 10:24–10:25 KST, pi 0.82.1 + claude-agent-acp 0.62.0 + claude 2.1.220)** — 핀 업 직후
    citizen 3종 순차 실행, **3/3 PASS**: `smoke-acp-socket-citizen-live` 10 checks,
    `smoke-acp-bundled-mcp-live` 14 checks(번들 bridge가 세션에 도달), `smoke-acp-v2-send-live` 15 assertions.
    조용한 머신(loadavg 1.24), 총 24초.
    **이 표본의 한계를 분명히 한다 — 상관 조건을 재현하지 않았다.** 실패 표본 3개는 전부 *무거운* 조건에서
    나왔다(19:00 백그라운드 `pnpm check` 동시, 19:30 라이브 턴 10여 개 뒤 aggregate 후반, 22:38 17스텝
    release-gate 후반). 24초짜리 3종 순차는 구조적으로 이미 4/4 PASS였던 **격리 재실행과 같은 조건**이다.
    따라서 이 표본은 격리 누적을 5/5로 올릴 뿐, "무거운 시퀀스 후반부" 상관에 대해서는 **아무 말도 하지 않는다.**
    green은 fix 증거가 아니다. 상관 조건을 실제로 치려면 `LIVE=1 ./run.sh release-gate <scratch> --cut` 전체(표본 3을 낳은 그것)를
    돌려야 한다. 아래 ordering probe는 표본을 늘리는 대신 **다른 질문**(이 서버가 지연된 MCP를 기다리는가)을 친다.
  - **현재 claude-agent-acp 노출면에 관측 경로가 없다는 실증 (2026-07-27).** claude-agent-acp 0.62.0 `dist`가 방출하는
    `sessionUpdate` 종류는 `agent_message_chunk` / `agent_thought_chunk` / `available_commands_update` /
    `config_option_update` / `current_mode_update` / `plan` / `session_info_update` / `tool_call` /
    `tool_call_update` / `usage_update` **전부이며 MCP 상태를 알리는 것은 하나도 없다.**
    즉 client가 prompt 전에 readiness를 *읽을* 방법은 현재 ACP 표면에 존재하지 않는다 —
    처방 ②는 "폴링을 추가한다"가 아니라 "없는 신호를 먼저 만든다"는 뜻이다.
  - **ordering probe 설계 (다음 한 걸음, 아직 미구현).** 간헐적 창을 관측하려 하지 말고 **입력 변수를 통제**한다.
    `scripts/fixtures/probe-mcp-server.ts`에 env 기동 지연(`PROBE_MCP_STARTUP_DELAY_MS`)을 넣는다.
    **probe 단위는 단발 delayed run이 아니라 paired control/intervention이다.** 단발로는 아무 판정도 서지 않는다:
    A처럼 보여도 `newSession`의 다른 작업이 우연히 더 걸린 것일 수 있고, B처럼 보여도 `delay=0`에서 이미
    실패했을 수 있으며, D는 probe가 스스로 만든 timeout일 수 있다 — 턴의 wall-clock 경계는 30초
    **셋뿐**이고 전부 bootstrap이다(`INITIALIZE_TIMEOUT_MS` · `NEW_SESSION_TIMEOUT_MS` ·
    `SET_MODEL_TIMEOUT_MS`, `pi-extensions/lib/acp/backend.ts`). **prompt에는 production 경계가 없다**
    (0.13.1: 진행 중인 턴을 elapsed time으로 죽이지 않는다). probe의 `PROBE_PROMPT_OBSERVATION_MS`는
    측정 harness의 observation horizon일 뿐 production 계약이 아니다.
    따라서 ⑴ 동일 pin/config/fixture의 `delay=0` **control**(기대 도구가 visible **그리고** callable),
    ⑵ newSession·set-model 두 30초 경계보다 충분히 작은 `D` **intervention**, ⑶ **A 판정에는 nonzero D가
    최소 2개(`D1`,`D2`) 필수** — "latency가 D를 따라 이동"이 판별자인데 점 하나로는 scaling을 못 본다.
    D 하나면 ordering 관측까지만이고 wait 판정은 **유보**한다(B·C·D는 첫 intervention에서 읽어도 된다),
    ⑷ 모든 이벤트에 `runId`를 실어 결합.
    **production sequence의 중간 단계를 계측에 넣어라:** 실제는 `newSession → enforceModel(setSessionConfigOption)
    → prompt`이고, 지연된 MCP가 `enforceModel` 동안 해소되거나 거기서 fail-loud할 수 있다. newSession/prompt만
    마킹하면 그 둘을 C나 D로 오독한다. 최소 ACP-side 마커 =
    `newSession start/end → setSessionConfigOption(model) start/end → prompt start/end`.
    **판정 공간 밖에 run-invalidating state가 둘 있고 어느 것도 D가 아니다.** **P0(INVALID BASELINE)**:
    `delay=0` control 자체가 실패(거기서의 `initialize` 실패 포함) → 중지, intervention 판정 안 함.
    **I0(INVALID RUN)**: control은 통과했는데 *intervention* run이 `initialize`에서 실패 → injected delay가
    그 phase에 닿을 수 없으므로 환경 drift다. intervention 판정 중지, artifact 보존, 같은 pair **1회 재실행**.
    재발하면 더 돌리지 말고 environment·initialize 원인 규명으로 전환한다. (P0는 원인명이 아니라 "control이
    판정 가능한 baseline이 아니다"라는 **상태명**이므로 artifact에 `reason=initialize|tool-unavailable|…`를 남긴다.)
    **먼저 id를 실측하라 — hardcode 금지.** provider-bound tool id는 source MCP 이름과 다르다 — 이 repo 실측이
    source `entwurf_v2` → runtime `mcp__entwurf-bridge__entwurf_v2`다. delayed run에서 모델이 bare `probe_nonce`를
    추측 호출해 `No such tool`을 받아도 실제 provider-bound id는 schema에 있었을 수 있으며, 그건 alias·model
    오류이지 absence가 아니다.
    **두 layer는 request-id namespace를 공유하지 않으므로 우리가 통제하는 argument로 correlate한다.** ACP
    `tool_call`의 `toolCallId`는 Claude tool-use id이고(`acp-agent.js`가 `toolUse.id`/`tool_use_id`/`message.uuid`로
    만든다), fixture가 보는 JSON-RPC id는 MCP client가 따로 민 것이다 — `acp-agent.js`에 `jsonrpc`는 **0회**
    등장하므로 둘이 같다는 보장 자체가 없다. "request id로 join"은 측정이 아니라 가정이다. 대신
    ⓐ probe fixture tool에 **필수 correlation field**(`probeRunId`)를 둔다 → ⓑ prompt가 이번 run의 unique
    `probeRunId`를 **정확한 argument로** 넣어 호출하게 한다 → ⓒ control의 ACP `tool_call`(provider-bound tool
    name + `rawInput.probeRunId`)과 fixture `tools/call.params.arguments.probeRunId`를 **`runId` + `probeRunId`**로
    join한다 → ⓓ 그 ACP 이벤트에서 관측한 provider-bound tool name을 **`expectedProviderToolId`**로 저장한다
    (실측, hardcode 금지). ACP `toolCallId`와 MCP JSON-RPC id는 artifact에 보존하되 **cross-layer equality·join
    key로 쓰지 않는다.** 아래 모든 absence 주장은 그 실측값과 비교한다.
    **P0 승격은 서사가 아니라 마커로 판정한다** — "과거 표본과 같아 보인다"는 판정 술어가 아니고, 그 추론이야말로
    이 probe가 대체하려는 것이다:
    ⑴ `tools_list_response_forwarded` 없음 → MCP handshake/fixture/config 후보, **승격 금지** /
    ⑵ 기대 도구의 `tools/call`이 fixture에 도달했으나 실패 → dispatch는 이미 성립했고 실행 실패이지
    schema absence 아님, **금지** / ⑶ `tools_list_response_forwarded` **그리고** 명시적 호출 프롬프트 전송
    **그리고** fixture `tools/call` 마커 **없음** **그리고** 런타임 `No such tool available: <id>`의
    `<id> === expectedProviderToolId` → **직접 schema-absence 증거**, pre-turn assertion·config 유효 시
    **승격 가능** / ⑷ 같은 조건인데 `<id>`가 bare 이름이나 다른 alias → model·alias mismatch, **금지** /
    ⑸ call marker 없음 + 직접 런타임 에러 없음 + 모델이 "도구가 없다"고 말만 함 → model-compliance·증거불충분,
    **모델 발화 단독 승격 금지** / ⑹ **같은 `runId`·같은 prompt request에 귀속된** provider-bound schema
    snapshot을 `tools_list_response_forwarded` **이후**에 떠서 `expectedProviderToolId` 부재 확인 →
    ⑶과 동급으로 허용. 순서 `forwarded < snapshot`을 닫아야 한다 — prompt 이후 임의 시점의 캡처는 dynamic
    update 때문에 같은 주장이 아니다. 가능하면 snapshot은 provider가 모델 요청에 실제로 넘긴 tool-definition
    set이어야 하며 재구성이 아니어야 한다.
    나열되지 않은 조합은 기본값 **P0/inconclusive**. ②/③의 경계는 에러 문구가 아니라 fixture `tools/call`
    마커의 유무로 갈린다.
    순서는 ⓐ `P0` 사실로 artifact 보존·기록 → ⓑ setup/pin/config/fixture/model-compliance 분류 →
    ⓒ 위에서 승격 가능한 행일 때만 이 원장의 새 표본으로 **승격**. control 실패를 B나 D에 섞는 것도 금지다.
    A: delayed run이 ordering을 유지하고 **동시에** `newSession` latency가 `D1`,`D2`를 따라 이동 → 이 서버·이
    경로의 wait 증거(일반 보증 아님) / B: control은 callable PASS인데 delayed run은 `newSession`/`enforceModel`/
    prompt가 wire-availability보다 앞서고 absence·`No such tool` → delay window가 failure mode에 **충분** /
    C: control PASS, delayed run이 앞서지만 이후 direct tool-call 마커 성공 → client fence 없이 late·dynamic
    readiness / D: 경계보다 충분히 작은 D인데 error·timeout → fail-loud 관측이며 **반드시 phase 이름을 붙이되,
    delay가 실제로 닿는 phase만 D다**(어느 wire request id/method가 timeout했는지로 이름 붙인다):
    `D-newSession` / `D-enforceModel` / `D-prompt`(도구 부재와 별도 분류. prompt phase에는 production
    경계가 없으므로 여기서의 horizon 만료는 production kill의 모사가 아니라 **inconclusive** 관측이다).
    `INITIALIZE_TIMEOUT_MS`도 기록은 하되 거기서의 실패는 위 P0·I0이지 **D가 아니다**.
    **B가 나와도 2026-07-24 3표본의 원인이 확정되지는 않는다** — controlled delay가 같은 증상을 만들 수 있다는
    causal sufficiency와 과거 incident attribution은 다른 주장이다. 도구 present 1회로는 A와 C를 구분하지
    못해 기제를 전면 반증하지도 못한다.
    **따라서 probe는 계측을 동반해야 한다:** fixture 프로세스 기동 → delay start/end → MCP transport
    connect/initialize/tool-list/tool-call, 그리고 client 쪽 **전체** ACP 시퀀스 — `newSession` start/end →
    `setSessionConfigOption(model)` start/end → prompt start/end. 여기서 set-model을 빠뜨리면 `enforceModel`
    정지가 C나 D로 오독된다.
    probe 자체의 호출 마커와 런타임 `No such tool`을 분리한다 — 모델 발화만으로 schema ordering을 추론하는 것이
    원래 3표본을 읽기 어렵게 만든 바로 그 실수다.
    **마커 정의가 A/C를 가른다 — 그리고 이걸 "ready"라고 부르지 않는다:** `server.connect()`도 initialize
    *수신*도 아니고, **fixture handler의 return도 아니다**(직렬화와 write에 걸리는 만큼 마커가 앞당겨진다).
    구현 가능한 한 점으로 고정한다 — **`tools_list_response_forwarded`** = MCP-side wire proxy가 기대 도구가
    담긴 `tools/list` 응답 프레임 **전체**를 downstream stdio에 `write()`하고 **write callback을 받은 시점**.
    이것은 **wire-availability proxy**이지 readiness가 아니다(바이트를 넘겼다는 뜻이지 client가 파싱·설치했다는
    뜻이 아니다) — 모든 기술에서 계속 wire-availability로 부른다. **실제 callability는 오직** 기대 도구에 대한
    `tools/call` 요청이 fixture에 도달한 별도 마커로만 확정한다. 그래서 ACP 쪽 proxy와 **별도로** fixture/MCP 쪽
    wire 계측이 필요하다. 최소 비교는
    한 타임라인 위의 `tools_list_response_forwarded ↔ newSession end ↔ prompt request start`다. 모든 참여 프로세스는
    하나의 append-only NDJSON event log(`runId` + 공유 wall-clock + pid + monotonic per-process counter)에 쓴다.
    **client seam을 명시하지 않으면 이 계측은 실행 불가능하다** — 제품 turn loop를 고치지 않기로 했으므로
    ⓐ **ACP stdio wire proxy**(자식 stdio에 개입해 JSON-RPC 프레임을 타임스탬프; 실 production 경로를 관측)
    또는 ⓑ **probe 전용 raw client**(`smoke-acp-raw-turn-live`가 이미 하는 방식; 단 production sequence와
    동일한 호출·인자·순서임을 게이트로 묶어야 한다 — 아니면 lookalike를 재는 것) 중 하나를 명시적으로 고른다.
    `session ready` progress notice를 읽고 타이밍을 추정하는 것은 금지 — probe가 대체하려는 바로 그 간접추론이다.
    **probe가 답하는 질문은 좁다:** "이 서버는 지연된 MCP를 기다리는가, prompt가 먼저 열리는가, fail-loud인가."
    모든 처방이 이 사실에 의존하므로 값어치가 있지만, 이것은 인과 질문의 **입력**이지 결론이 아니다.
    probe는 backend 무관(operator MCP 서버 + paired control/intervention run)이라 `cortex acp serve`에도 그대로 겨눠 rail readiness 축의 "미측정"
    질문을 대칭 가정 없이 잴 수 있다.
- **repair/v2-core-debt 승격분 (2026-07-24):**
  - **[해결 2026-10-09] `core.hooksPath` 이중화.** 이 checkout의 로컬 `.husky/_` override와 `prepare`의 husky 호출을 제거했다; 다른 기존 clone에 로컬 값이 남아 있으면 개별 제거가 필요하다(상태 미측정). 재발 부재는 이 checkout에서 실측했다(#135 R9: 실제 `npm pack`을 포함한 check-pack-install 전후 `.git/config`·`.husky/_` 불변).
  - **[아는 채로 두는 한계] `check-fresh-cut-gate`의 Claude sentinel 봉인.** PATH-local
    sentinel(나머지 PATH 유지)이 store 게이트 회귀 시 Claude 접촉을 기록·차단(D8)하지만, 그 개입
    자체가 이 게이트의 어떤 셀도 claude floor 너머를 검증하지 못하게 한다 — 회귀 시 게이트는
    어차피 A/D8로 RED이므로 수용. 더 깨끗한 봉인은 없다: claude만 PATH에서 빼면 node/python3까지
    잃고, 통과하는 fake claude를 주면 셀의 의미가 바뀐다.
  - `@earendil-works/pi-ai/providers/all` loader alias 이행 검토 — pi 0.81+가 추가한 4번째 alias.
    `/compat`이 살아있어 강제 아님(deprecated 주석만 그쪽을 가리킴). 별도 단독 cut.
  - identity 계약 cut: `check-entwurf-session-identity`의 256-id 유일성 단언은 생일충돌 ~0.2%/run의
    확률 주장(2026-07-24 pre-commit 실발화 1회). 게이트 계약 재정의 vs 프로덕션 mint same-second
    충돌 가드(file-exists 재시도) 중 택일 — 후자면 게이트가 그 가드를 검증.
  - **기계가 말하는 장치:** 게이트별 마지막 PASS 시각을 기록하고 커밋이 건드린 rail과 대조해
    "X를 건드렸는데 X를 덮는 MUST 게이트 마지막 PASS가 N일 전"을 자동으로 말하게 한다 —
    A3(라이브 3종이 한 달 죽어 있던 사건)의 근본 처방. MUST-tier 신선도는 사람 규율(A4/VERIFY)만으로는 재발한다.
  - `smoke-agy-native-push-live` 실행(살아있는 `AGY_CONVERSATION_ID` 필요) + H7 이후 agy 배선 확인
    (claudecode GREEN이므로 확인만 남음).
  - C4 tail(선택): `PI_SESSION_ID` seam(pi host env → 번들 브릿지 envelope)의 결정적 게이트화 —
    live 증거는 `smoke-acp-bundled-mcp-live`가 이미 보유.
- **Post-0.10 meta-bridge:** #34 잔여(empirical probe 4종 + unread-mailbox heartbeat), Phase 4 GC 자동화
  (`--apply`/TTL/liveness 코드화), step 7 `entwurf_peers(includeMeta)` 발견성.
- ~~**Carried 0.9**~~ — 세 항목 전부 **주제 소멸**: `/gnew` T3 확장과 `/gnew` empty-session GC는
  명령이 #50 C2에서 삭제되며 대상을 잃었고, `entwurf.ts` source guard refinement는 v1 본체가 0.12
  cutover에서 제거되며 같이 사라졌다.
- **Dep bump(별도 트랙):** claude-agent-acp / ACP SDK bump는 `check-acp-sdk-surface`와 raw LIVE로 잠근다.
  ~~준비선 0.61.0 / 1.3.0~~ → **랜딩 완료(2026-07-24 `5f5a18d`, pi 0.82.0은 `dfa3967`)** — 다음 bump부터 이 트랙 절차 재사용. model forcing은 `session/set_config_option(configId="model")`.
  - **2026-12-27 bump — claude-agent-acp 0.117.1 → 0.119.2 · ACP SDK 2.14.0 → 2.15.0 · claude-agent-sdk 0.3.341 → 0.3.355 (#186, 0.82.0부터).** Claude Code 2.1.355. floor·measured·attach range가 `[0.119.2, 0.119.3)`로 이동한다. Claude 행은 `claude-opus-5-6`(기본)·`claude-sonnet-5-6`·`claude-fable-5-2`이고 5.5 두 행은 뺐다(GLG 2026-12-27: 하위 호환은 지금 고려하지 않음). `resume.upgradesFrom`은 0.117.1 하나다. 측정한 것(`[측정 2026-12-27]` oracle, n=1, Claude만, 영수증은 host-local `~/.local/share/entwurf-lab/186/`): raw rail0 12/12, resume-unknown 5/5, experiments 36/36, z5 13/13, U26 0.117.1 → 0.119.2 recall(Fable 5.2), Pi 1.12.0 위 `pi-smoke`(Opus 5.6·Sonnet 5.6·Fable 5.2), `pi-upgrade`(공개 0.81.0이 만든 Fable 세션을 후보가 두 번 재개). 관찰: 벤더가 도구 목록에 서버 쪽 `advisor`를 붙인다. Claude Code 2.1.328·2.1.331·2.1.341의 이전 영수증에도 같은 모양이 있어 이번 bump의 변화가 아니고, 본 기록에서 호출은 0건이다(ff08d4 판독). 끌지는 별도 결정이다. 미측정: agy, 업그레이드를 넘는 미응답 prompt, 설치된 패키지에서의 ACP 턴.
  - **2026-11-26 bump — claude-agent-acp 0.109.0 → 0.112.0 · ACP SDK 2.8.0 → 2.12.0 · claude-agent-sdk 0.3.328 → 0.3.331 (#176 개발 중, 미출하).** Claude Code 2.1.331. 출하된 0.61.0–0.63.0은 0.109.0 / 2.8.0 그대로다. admission floor·measured·attach range가 `[0.112.0, 0.112.1)`로 함께 이동한다. 0.112.0 런타임이 `mcp__*` allow rule을 건너뛰고 그 경고를 답에 써서, 기본 rule을 `mcp__entwurf-bridge__*`로 바꾸고 건너뛰는 두 부류는 설정 로드에서 거절한다. 0.109.0이 쓴 세션은 `/new` 없이 같은 id로 재개한다(`resume.upgradesFrom`, 옛 rule 서명의 일방향 재해석; GLG 2026-11-26). 측정한 것(`[측정 2026-11-26]` oracle, n=1, 영수증은 host-local `~/.local/share/entwurf-lab/176/`): raw rail0 16/16, resume-unknown 10/10, experiments 36/36(agy 전용 41 미실행), z5 13/13, U26 0.109.0 → 0.112.0 recall, `pi-upgrade`(공개 0.63.0이 만든 세션을 checkout이 두 번 재개, 같은 vendor 세션·recall·writer 0.109.0 유지), product `pi-smoke`. 미측정: 업그레이드를 넘는 미응답 prompt, 0.112.0에서 재개된 Fable 세션이 답한 행(#174), 비-bridge MCP 도구 권한. 앞선 #171 0.109.0 bump의 원장 항목은 이 원장에 없다(0.61.0 CHANGELOG가 기록).
  - **2026-12-04 bump — pi 1.7.0 → 1.8.0 · pi-images 0.1.1 (개발 후보, 미출하).** generation 10종이 exact 1.8.0으로, host floor가 `>=1.8.0 <1.9`로 이동한다. pi-images는 pi-durable 1.8.0이 exact로 선언한 0.1.1이며, 이름으로 명시한 유일한 세대 밖 멤버다(check-dep-versions `OFF_GENERATION`과 설치된 선언자의 edge, pack 매처의 이름별 대조). pi-durable 1.8.0은 열기만 해도 SQLite schema를 3으로 옮긴다(색인 문자열 4열을 JSON 문자열 표기에서 평문으로; 1.7.0은 schema 3 파일을 열기에서 거절 — `fixtures/pi-durable-sdk170` manifest). 정의 버전(live 3, generation 3, tool 4, compaction 1)은 그대로다. 측정한 것(`[측정 2026-12-04]` oracle private sandbox, n=1): 빈 store 취득과 network 없는 frozen 재설치 일치, migration 시험 4파일 36건, paste·carrier, check:core gate 개별 실행. 미측정: 운영 창, 실제 clipboard·terminal, exact-SHA CI. Herdr 락은 SDK bump만으로 다시 고정하지 않는다.
  - **2026-11-30 bump — pi 1.6.1 → 1.7.0 (#177 A 개발 중, 미출하).** exact SDK 10종과 host floor(`>=1.7.0 <1.8`)가 1.7.0으로 이동한다. 공개 0.64.0–0.70.0은 SDK 1.6.1 그대로이며 Herdr 락은 0.70.0을 가리킨다(published 영역·`PUBLISHED_ARTIFACT`가 0.70.0 / 1.6.1로 이동). 1.7.0은 2026-11-27 16:53–16:59Z 공개(설치 직전 release-age 재측정; 예외는 GLG 승인 때만). 측정한 것(`[측정 2026-11-30]` lab prefix의 1.7.0 설치와 checkout 1.6.1 비교): SRI 10/10, 멤버 edge exact, 외부 dep range 불변, pi-durable storage 마이그레이션 바이트 동일(차이는 usage.js imageOutput), durable 테스트 11파일/223 pass, M의 SDK-TREE 대조 8/8. 운영 창(owner 정상 종료·WAL/SHM 백업·설치·같은 ID 재개)은 GLG 소유 — `docs/durable-native-support.md#sdk-170-boundary-177`.
  - **2026-11-26 bump — pi 1.6.0 → 1.6.1 (#176 개발 중, 미출하).** exact SDK 10종과 host floor(`>=1.6.1 <1.7`)가 1.6.1로 이동한다(Pi와 pi-durable은 한 세대, GLG 2026-11-26). 공개 0.62.0–0.63.0은 SDK 1.6.0 그대로이며 Herdr 락은 0.63.0을 가리킨다(published 영역, `PUBLISHED_ARTIFACT`가 0.63.0 / 1.6.0으로 이동). 1.6.1이 공개 하루 미만이라 GLG가 10종 정확 버전 release-age 예외를 승인했다. 측정한 것(`[측정 2026-11-26]` oracle, lab의 1.6.0 설치와 checkout 1.6.1 비교): 소스 수정 없이 typecheck green, member edge exact·proper-lockfile 4.1.2 그대로, pi-durable SQLite migrations 동일·task 버전(pi.tool 4, pi.generation 3) 동일, durable 테스트 12파일 283건·check-dep-versions·carrier emit check·acp stream-hooks·prompt-lifecycle green. 미측정: 1.6.0이 쓴 durable 세션의 1.6.1 재개, 운영 세션.
  - **2026-11-22 bump — pi 1.5.2 → 1.6.0 (#172 개발 중, 미출하).** 개발 checkout의 exact SDK 10종과 host floor(`>=1.6.0 <1.7`)가 1.6.0으로 이동한다. 출하된 0.52.0–0.61.0은 SDK 1.5.2 그대로이며 공개 설치 문서·Herdr 락은 0.61.0을 가리킨다(published 영역, `PUBLISHED_ARTIFACT`가 0.61.0 / 1.5.2로 이동). 측정한 것(`[측정 2026-11-22]` oracle, registry tarball 두 벌 비교와 checkout 설치): typecheck는 `pi/pi-durable/src/experimental/durable/tui.ts:661` 한 곳만 red(sleeping `until`이 optional) → 고침. pi-ai 1.6.0 재시도 분류기가 `connection.?closed`와 소켓 코드를 일시 오류로 읽어 `check-acp-prompt-lifecycle`의 `[QK:PROMPT-ERROR-NOT-TRANSIENT]`가 red → lifecycle 문구를 `transport closed`로, 게이트는 Pi가 읽는 `errorMessage`와 우리가 쓴 조각만 판정, one-shot의 prompt 단계 실패는 분류기가 재시도로 읽을 때 고정 문구(`[QK:ACP-ONE-SHOT-PROMPT-NO-REPLAY]`). carrier 테스트 5건 red는 테스트 장치 쪽이었다: pi-tui 1.6.0은 `requestRender()` 없이 그린 frame에서 이전 출력을 재사용하고, Codex 요청의 system prompt가 top-level `instructions`에서 `input`의 첫 항목으로 옮겨졌다(upstream #12273). pi-durable은 `pi.tool` 4·`pi.generation` 3으로 저장하며 SQLite schema는 그대로(tarball 판독) — 1.6.0이 쓴 세션의 non-terminal task를 SDK 1.5.2가 `task_too_old`로 막는다. 측정하지 않은 것: SDK 1.6.0 위의 모델 turn, host Pi 1.6.0, RPC 세션 교체(1.6.0은 `session_start`를 한 번만 낸다, upstream #10470)를 재는 LIVE, 1.5.2가 남긴 durable fixture를 1.6.0으로 여는 것, installed-consumer 증명.
  - **2026-11-17 bump — claude-agent-acp 0.107.0 → 0.107.3 · ACP SDK 2.6.0 → 2.7.0 · claude-agent-sdk 0.3.323 → 0.3.325 (#168 후보, 미출하).** `@anthropic-ai/sdk` 0.100.1, `@modelcontextprotocol/sdk` 1.29.0, `zod`, `diff`는 그대로다. 출하된 0.53.1은 0.107.0 / 2.6.0 / 0.3.323 그대로다. 측정한 것(`[측정 2026-11-17]` laptop, checkout 밖 격리 lab 설치 두 벌, raw JSON-RPC, 영수증은 host-local `~/.local/share/entwurf-lab/168/claude-baseline/`): wire SDK 2.7.0의 exports map·value export 22개·`./unstable`·method table과 `Usage`/`UsageUpdate`/`PromptResponse` 타입이 2.6.0과 같다. `acp-sdk-surface` 사본을 현 리터럴로 돌리면 0.107.3에서 L1·L2·L2b·L2c-wire 4 FAIL, 리터럴만 옮기면 6/6 PASS(L4 제외). 같은 절차 A/B(두 버전): opus/sonnet alias readback, effort high/low readback·minimal `-32602`, `_meta.steering.supported`, 턴 중 steer `injected`·idle `promptRequired`, `usage_update`/`PromptResponse.usage`/`_meta.quota` 모양, `compaction_update` 순서가 같다(sonnet 2턴·`/compact` 1회씩). 바뀐 것 하나: #1630 — picker에 없는 id를 Claude Code에 넘긴다. 없는 id는 여전히 `-32602`(사유 덧붙음)이고, Claude Code가 받는 id(`claude-fable-5-1`, `claude-opus-4-6`)는 자기 id로 readback 통과한다. 라우터가 curated id만 받으므로 Entwurf 턴은 이 경로에 닿지 않는다. Fable 5.2 행은 세션의 생성 모델에 달려 있다(fable-5-2로 생성하면 자기 행, 다른 모델로 생성 뒤 전환하면 alias `fable`로 거절; production은 항상 요청 id로 생성 — rail §0.107.0 → 0.107.3). `v1/steering.js`·`context-compaction.js`·`idle-compaction.js`·`result-end.js`는 바이트 동일, `incomplete_tool_call` 블록도 같다. pnpm install은 바뀐 패키지만 새 virtual-store 디렉터리로 더하고 나머지 270개 디렉터리를 inode까지 유지했다(lab 시뮬레이션 n=1). release-age 예외는 정확 버전만(adapter 0.107.3 · sdk 2.7.0 · agent-sdk/native 0.3.325). focused 게이트와 LIVE의 결정적 줄은 #168 thread가 소유한다. 측정하지 않은 것: 전체 floor, 설치 consumer, 실제 pi 경유 ACP 턴(GLG 지시로 턴 최소화), idle compaction 런타임, retracted tool call 표시. 이전 0.107.0 영수증을 승계하지 않는다.
  - **2026-11-14 bump — claude-agent-acp 0.106.0 → 0.107.0 · claude-agent-sdk 0.3.322 → 0.3.323 (#163, main 착지 `7a100e89` — 0.53.1로 npm 출하).** ACP SDK 2.6.0, `diff` 9.0.0, `zod` 4.6.7은 그대로이고, claude-agent-sdk의 peer 선언(`@anthropic-ai/sdk >=0.93.0`, `@modelcontextprotocol/sdk ^1.29.0`)도 두 버전이 같다(`npm view`). 측정한 것(`[측정 2026-11-14]` oracle, 두 tarball을 빈 /tmp에서 읽기만 함, 20261114T134109-02055a가 따로 재측정해 일치): `steer()` 본문은 같고 `v1/steering.js`로 모듈만 분리됐다. `context-compaction.js`·`idle-compaction.js`는 diff가 없다. 새 표면은 둘이다 — retracted tool call(`tool-calls/retracted.js`; Claude Code가 거둬들인 응답의 열린 tool call을 결과 없이 닫는다)과 rate_limit 실패 data의 `rateLimit.resetsAt`(`result-end.js turnErrorData`; #127 인식은 `incomplete_tool_call`만 보므로 영향 없음). `DEFAULT_CONTEXT_WINDOW`가 200k→1M로 바뀌지만 entwurf는 `usage_update.size`를 읽지 않는다. 0.107.0이 workspace 최소 release age보다 새로워 `minimumReleaseAgeExclude`에 정확 버전 행을 추가했다(#142 방식). 이 bump의 focused 게이트: `check-dep-versions`, `check-acp-sdk-surface`(오라클 버전 리터럴 이동 후), `check-acp-*` hermetic 7종(provider-surface·stop-reason·prompt-lifecycle·usage-accounting·launch-namespace·backend-preflight·session-reuse), `check-probe-ordering`, 결정적 `check-acp-*` 7종(set-model-readback·vendor-rejection·event-mapper·tool-surface·overlay·config·carrier-augment), typecheck 모두 rc=0. 측정하지 않은 것: retracted 상태가 mapper에서 어떻게 보이는지, 전체 floor, 설치 consumer, 실제 vendor LIVE. 이전 0.106 영수증을 승계하지 않는다.
  - **2026-11-13 bump — claude-agent-acp 0.90.0 → 0.106.0 · ACP SDK 1.8.0 → 2.6.0 · claude-agent-sdk 0.3.296 → 0.3.322 (#142, main 착지 — 0.53.0은 태그만 있고 npm 미게시, npm 첫 출하는 0.53.1).** 출하된 0.52.0은 0.90.0 / 1.8.0 그대로다. 앞 범프 논거를 상속하지 않는다. 측정한 것(`[측정 2026-11-13]` oracle, private candidate install, prompt 0회, 원 영수증은 host-local `.tmp-verify/acp106-readback-20261113/`): production launcher가 0.106을 부팅, 0.103 exports 축소 뒤에도 package.json 앵커로 해석, production `_meta`가 0.100 요청 검증 통과, `mode`=`bypassPermissions`, 인증 경로(production overlay 함수 + sandbox overlay)에서 opus/sonnet은 alias 행, fable-5-1·5-2는 각자 행으로 set-model readback, `effort` high→low→max readback·`minimal` `-32602` 거절. 같이 바뀐 계약: wire SDK 2.x에서 `Usage`가 `./unstable`로 이동(type-only import), curated에 `claude-fable-5-2` 추가(5-1 유지, 별칭 대체 거절 셀), inline `settings.idleCompaction:false`로 0.101 idle `/compact` 자율 턴 차단(in-prompt compaction 유지), pi thinking level → `effort` set+readback(rail §Claude effort). 도달 분류는 rail §Capability posture의 0.90.0 → 0.106.0 항목. release-age 예외는 정확 버전만(adapter 0.106.0 · sdk 2.6.0 · agent-sdk/native 0.3.322). LIVE `[측정 2026-11-13 oracle, GLG 승인 user turn 3+1, 실제 pi 1.5.2 RPC + --entwurf-control, sandbox, receipt host-local .tmp-verify/acp142-live/]`: opus high 새 세션(실 Read·실 MCP entwurf_self·effort readback 표시), 같은 세션 low reuse(도구 없는 회상·실 Bash, acp input 6/cacheRead 25048), 같은 세션 medium reuse(계획한 fable 전환은 기존 model-lock이 되돌림), 별도 프로세스 fable-5-2 medium 새 세션(prompt 전 pi 상태·ACP readback 대조). 그 뒤 branch 후보(`[측정 2026-11-13]`): 동결 FULL 두 번(`ac087af`·`6059fe6` 트리)과 각 SHA의 exact CI 4/4(artifact-consumer·install-surface job 포함 — 결정적 설치 패키지 consumer 증명), 실 vendor n=1로 ESC(재사용·첫 턴·텍스트 도중)와 실 Edit/Write(#142 댓글). 측정하지 않은 것: 설치된 패키지로 돌린 실 vendor LIVE(LIVE는 모두 checkout 확장), effort가 추론 깊이·속도에 주는 효과, fable-5-2 도구 사용, Cortex 실 rail(공유 wire SDK 2.6 위에서 결정적 gate만 — SDK major 이동의 Cortex 영향은 release 전 별도 위험 판단), 운영 host. agent-sdk 0.3.296 → 0.3.322 내부는 UNREAD.

  - **2026-11-11 bump — pi 1.5.0 → 1.5.2 (#158 개발 중).** 개발 checkout의 exact SDK 10종과 host floor(`>=1.5.2 <1.6`)가 1.5.2로 이동한다. 출하된 0.51.0은 SDK 1.5.0 그대로이며 공개 설치 문서·Herdr 락은 그 공개물을 가리킨다(좁은 published 영역). 새 버전 번호는 정하지 않았다. 측정한 것: registry tarball 10종 sha512·sha1 일치와 member edge 16개 exact 1.5.2(R0), 1.5.0 대비 비-member 의존성 변경 둘(`pi-coding-agent`의 `grok-mermaid` 0.2.3 → `lovely-mermaid` 0.3.3, `chord` optional peer `react` 19.3.0 추가), carrier `distTargets` 24개 존재(파일 존재만, export 시그니처 호환 아님), 격리 6-member scheduler 비교(upstream repro 1.5.0 stuck 10/10 → 1.5.2 settle 10/10, 공개 API만 쓴 variant는 양쪽 settle), native SQLite 1.5.0↔1.5.2 reopen·append·compaction fixture, SDK 소비 symbol 118개 존재 정적 확인. 측정하지 않은 것: 설치 패키지 consumer 증명, 전체 floor, 운영 규모·중단·동시 접근 세션, 실제 vendor 모델, 운영 host. release-age는 GLG가 2026-11-11 정확 버전 예외를 명시 결정했다(10종 member만, 광역·정책 비활성화 아님). 이전 1.5.0 영수증을 승계하지 않는다.
  - **2026-11-11 version decision — #158 → Entwurf 0.52.0.** GLG가 다음 core 버전을 0.52.0으로 지정했다. 앞 항목의 미지정 상태는 HOP3까지의 기록이다. pre-version checkpoint `b9fa0d2`의 소스 검수와 versioned preparation·운영 창·최종 artifact·게시의 수용은 별개다. SDK pin은 1.5.2이며 공개 npm 0.51.0/SDK 1.5.0 사실은 게시 전까지 그대로다.
  - **2026-11-03 bump — pi 1.4.0 → 1.5.0 (#155 개발 중).** 개발 checkout의 exact SDK는 pi-schema를 포함한 10종이며 host floor는 다음 minor 상한으로 이동한다. 기존 운영은 출하된 0.50.0 / SDK 1.4.0으로 분리했다. 구현·검수·이관 fixture·FULL·LIVE·출하는 아직 각각의 증거가 필요하며 이전 0.50 영수증을 승계하지 않는다.
  - **2026-07-27 bump — claude-agent-acp 0.61.0 → 0.62.0 (ACP SDK는 1.3.0 유지).** 이 트랙 절차대로 잠갔다:
    ⑴ `check-acp-sdk-surface`를 0.62.0 / claude-agent-sdk 0.3.219로 이동(핀·lock peer-resolution·runtime probe)
    후 PASS, ⑵ `LIVE=1 ./run.sh smoke-acp-raw-turn-live` **2026-07-27 10:49:15 KST 실행 → PASS**
    (launch source = `package:@agentclientprotocol/claude-agent-acp`, PATH fallback 아님; model `claude-sonnet-5`,
    `stopReason=end_turn`, NDJSON 32,593 bytes 캡처, EXIT=0). **성격: dependency refresh.** upstream `dist/`는 0.61.0과 바이트 동일이고
    변경은 선언 의존성뿐(claude-agent-sdk 0.3.217→0.3.219; devDep anthropic sdk는 우리에게 닿지 않음).
    `@anthropic-ai/sdk 0.100.1`은 유지 — 0.3.219의 peer floor를 실측했고 `>=0.93.0`으로 불변이라
    기계적 상향을 취하지 않는다(`@modelcontextprotocol/sdk ^1.29.0` → 1.29.0, `zod ^4.0.0` → 4.3.6 충족).
    **readiness race와 무관하다**: 0.62.0은 explicit readiness wait를 추가하지 않는다. 다만 transitive
    SDK가 움직였으므로 MCP startup timing이 동일하다고 주장하지 않는다 — 새 fence가 없다는 것만 확정이다.
  - **2026-07-30 bump — claude-agent-acp 0.62.0 → 0.63.0 + pi 0.82.1 → 0.83.0 (ACP SDK는 1.3.0 유지).**
    **성격이 직전 bump와 다르다: dependency refresh가 아니라 adapter-code 릴리즈다.** packed tarball
    137,294 → 142,084 bytes이고 `dist/acp-agent.js`·`dist/tools.js`·`dist/acp-agent.d.ts`가 모두 움직였다
    (upstream #923 denied-tool resolution, #916 tool_progress heartbeat keying, #917 Bash terminal meta keying;
    claude-agent-sdk 0.3.219→0.3.220). 그러므로 0.61→0.62의 byte-identical 논거를 재사용하면 안 된다.
    **우리 표면 도달은 좁고, 그것도 실측이다**: `backend.ts`가 `clientCapabilities: {}`를 보내고 어댑터는
    terminal meta를 `clientCapabilities._meta.terminal_output === true`로, subagent transcript를 대응 capability로
    게이팅하므로 둘 다 off. 다만 opt-in 아닌 metadata(`_meta.claudeCode.title`/`.subagent`)와 #916의 재키잉된
    heartbeat는 wire에 올 수 있고 현재 mapper가 무시할 뿐이다 — "전부 미도달"로 쓰지 않는다.
    `@anthropic-ai/sdk 0.100.1` 유지 — 0.3.220의 peer floor를 재실측했고 `>=0.93.0`으로 불변이다.
    pi 천장은 실측으로 올렸다: `packages/coding-agent/src/core/extensions/loader.ts`와 `packages/ai/src/compat.ts`가
    v0.82.1..v0.83.0 sha256 동일. **readiness race와 무관한 것은 이번에도 같다** — 세 fix 중 어느 것도
    readiness fence가 아니고 `mcpServerStatus()`는 여전히 호출되지 않는다.
    동반 계약 변경: pi 0.83의 `"pending"` stop reason과 `rawStopReason`을 채택해 ACP terminal set을 정직하게
    닫았다(§ACP stop reason 게이트 + `acp-stop-reason` mutant lane 6종).
  - **2026-07-31 bump — claude-agent-acp 0.63.0 → 0.64.0 (ACP SDK 1.3.0·claude-agent-sdk 0.3.220 유지).**
    **성격: 단일 기능 릴리즈.** upstream checkout(release `9cc5a09`)에서 직접 대조했고 기능 델타는
    `src/elicitation.ts` **+14줄 하나뿐**이다(commit `d7a65ce`) — AskUserQuestion form의 "Other" 자유입력
    필드에 공유 마커 `_meta._askUserQuestionCustomAnswer`를 붙여 Codex/Claude 브리지가 같은 표식을
    알아보게 한다. 배포 패키지 unpackedSize 529,638 → 530,740 B, fileCount 24 → 24. **런타임 의존성은 동일**
    (`@agentclientprotocol/sdk` 1.3.0, `@anthropic-ai/claude-agent-sdk` 0.3.220)이고, upstream lock의
    `@modelcontextprotocol/sdk` 1.29.0 → 1.30.0은 **그들의 dev 트리**다 — 우리 해석은 1.29.0 그대로다(실측).
    `@anthropic-ai/sdk 0.100.1` peer 해석도 재실측으로 불변.
    **도달성은 "기본 off"보다 강하다 — 소스 변경 없이는 닿을 수 없다.** `backend.ts`의
    `clientCapabilities: {}`는 config seam이 없는 하드코딩이라 upstream이 `elicitationSupport.form = false`를
    계산하고, `acp-agent.ts:5358`이 `AskUserQuestion`을 금지하며 `:5449`가 그 목록을 **concat**으로 합치므로
    오퍼레이터 `disallowedTools`로 제거할 수 없다. 방출 분기(`:4558`)도 같은 플래그에 걸린다. 유일한 레버인
    `clientCapabilities`를 entwurf가 설정으로 노출하지 않는다. **이 델타에 한정된 주장이고 다른 축으로
    일반화하지 않는다.** readiness race와도 무관하다 — elicitation 마커는 fence가 아니다.
  - **2026-08-07 bump — claude-agent-acp 0.64.0 → 0.65.0 + pi 0.83.0 → 0.84.0 (ACP SDK 1.3.0·claude-agent-sdk 0.3.220 유지).**
    **성격: adapter-code 릴리즈이되 선언 런타임 의존성은 움직이지 않았다.** 이건 앞선 두 성격 어느 쪽도
    아니다 — 0.61→0.62(dist 바이트 동일 + dep 이동)도, 0.62→0.63(dist 이동 + dep 이동)도 아니다.
    **앞의 논거를 재사용하지 않는다.** packed tarball 142,307 → 144,665 B, `dist/acp-agent.js`
    350,538 → 360,823 B·`dist/acp-agent.d.ts` 61,181 → 62,224 B만 움직였고 나머지 dist 파일
    (elicitation/index/lib/settings/tools/utils, .js+.d.ts)은 전부 바이트 동일, fileCount 24 → 24.
    선언 의존성은 동일(`@agentclientprotocol/sdk` 1.3.0, `@anthropic-ai/claude-agent-sdk` 0.3.220, `zod` 동일).
    - **순 기능 델타는 둘뿐이다**(upstream checkout `v0.64.0..v0.65.0`). `src/` 아래 **런타임/프로덕션
      소스**로 움직인 것은 `src/acp-agent.ts` 한 파일(+280줄)뿐이다 — repo 전체 diff는 이보다 크고
      그걸 비었다고 주장하지 않는다(`src/tests/acp-agent.test.ts`, 신규 706줄 `examples/simple-client.ts`,
      CI/release manifest, lockfile). 그 어느 것도 배포 tarball에 실리지 않는다(파일 수 24 불변):
      #930 `08a62ed`(0.64.1) 구조화된 permission 변경을 option-level `_meta.permission`으로 노출하고 버튼을
      Deny/Allow Once/Always Allow로 재라벨링, #958 `a84b810`(0.65.0) **steered turn을 interrupt의 result가
      아니라 SDK `idle`에서 settle**. #938 ExitPlanMode Markdown은 0.64.1에 들어왔다 0.64.2에서 되돌려졌으므로
      (`4302a4b`) 0.65.0 기준 순 델타 0 — 건너뛴 중간 버전에 숨은 변화는 없다.
    - **도달성은 기능별로 따로 실측했다.** #930은 **우리 wire에 실제로 온다** — entwurf는
      `session/request_permission`을 답한다. 그럼에도 무해한 이유는 실측된 것이다: 우리
      `resolvePermissionResponse`는 라벨이 아니라 **`kind`**(`allow_once`/`allow_always`)로 고르고, 0.65.0도
      그 kind와 optionId(`reject`/`allow`/`allow_always`)를 그대로 낸다(`acp-agent.ts:4885-4890`).
      즉 "기능이 off"가 아니라 **라벨 독립성** 주장이다. #958은 **구조적으로 미도달**이다 —
      새 분기는 전부 `isSteering(turn)` 가드이고 `steeredEchoes`는 steering 핸들러
      (`agent.steer`, `:1922`/`:7880`)에서만 채워지는데 entwurf ACP 클라이언트는
      initialize/newSession/prompt/setSessionConfigOption/cancel만 보낸다.
      **[후대 정정 2026-09-22, #120 P5]** 위에서 이 메서드를 `session/steer`라고 적은 것은 부정확하다.
      당시 측정의 결론(미도달, 우리 전달 경로 0)은 그대로 유효하고 정정 대상이 아니지만, 이름과 지위는
      다음이 사실이다: 표준 ACP에 steer 메서드는 **없다** — `[측정 2026-09-22]` 설치된
      `@agentclientprotocol/sdk`의 `AGENT_METHODS`/`CLIENT_METHODS` 전체를 런타임으로 열거했을 때
      `steer`를 포함하는 항목이 0개다. 실제로 존재하는 것은 벤더 확장 `_session/steering`이고
      (`claude-agent-acp` `src/acp-agent.ts:201` STEER_METHOD / handler `:7879` — 로컬 upstream
      v0.65.0에도 이미 같았고 현재 0.79.0도 같다), **방향은 client→agent**, 지원 여부는
      `InitializeResponse._meta.steering.supported`로 광고된다. 우리 client는 그 capability를
      읽지도 그 request를 보내지도 않는다(경로 0). 가드 아닌 유일한 수정
      (`owesTrailingIdle`)도 비-steering에서 `true`로 접혀 이전 조건과 동치다.
      (entwurf MCP의 `mode:"steer"`는 우리 control-socket 주입 방식이고 ACP steering과 무관하다.)
      공개 export `describeAlwaysAllow` 제거도 미도달 — 우리는 어댑터 심볼을 import하지 않고 bin만 spawn한다.
    - **pi 천장은 실측으로 올렸고, byte-identical 논거는 이번엔 성립하지 않는다.** `packages/ai/src/compat.ts`는
      v0.83.0..v0.84.0 sha256 동일(`c1212487…`)이지만 **`loader.ts`는 다르다**(`2498fc18…` → `288a8842…`).
      그 diff 내용으로 올렸다: alias 표 불변(4개 그대로, `pi-ai` → compat 엔트리), `readPiManifest`는
      `core/pi-manifest.ts`로 이동한 순수 리팩터(같은 `pi.extensions` 계약), `registerMarkdownTransformer`는 가산,
      새 jiti `virtualModules`/`tsconfigPaths` 분기는 **pi 자신이 .ts 소스로 돌 때만** 걸린다. 유일한 행위 변화인
      `ExtensionAPI.events`의 liveness assert + `invalidate` 해제는 entwurf에 닿지 않는다 — 우리는 event-bus
      핸들러를 하나도 등록하지 않는다(실측).
    - **pi 런타임 별자리가 커졌다.** `pi-coding-agent`의 `@earendil-works` caret 집합이 0.83.0의
      {agent-core, ai, tui}에서 0.84.0의 {agent-core, ai, **client**, **protocol**, tui}로 늘어,
      `check-pack-install`이 `pi-client`/`pi-protocol`을 처음으로 핀한다(미핀 시 float — 2026-07-21 사건과 같은 부류).
    - `@anthropic-ai/sdk 0.100.1` 유지 — 0.3.220의 peer floor를 **재실측**했고 `>=0.93.0`으로 불변이다
      (`@modelcontextprotocol/sdk ^1.29.0` → 1.29.0, `zod ^4.0.0` → 4.3.6 충족). 기계적 상향을 취하지 않는다.
    - **readiness race와 무관하다** — 두 기능 어느 것도 readiness fence가 아니고 `mcpServerStatus()`는 여전히
      호출되지 않는다. 다만 `dist/acp-agent.js`가 10KB 움직였으므로 런타임 타이밍이 동일하다고 주장하지 않는다.
    - **streamSimple hook 계약 (#63, 실측 종결).** pi 0.84가 `ProviderConfig.streamSimple` 구현 의무로 문서화한
      `onPayload`/`onResponse`(upstream #7372 → PR #7576, `f27aaf66c`)는 **JSDoc-only 변경**이고, 동기는 HTTP
      status/headers 기반 telemetry 확장(pi-otel)이 커스텀 provider에서 조용히 죽는 사고다 — 비-HTTP transport
      의미론은 upstream 어디에도 없다. entwurf의 채택: **onPayload는 진실한 매핑** — 실제 provider request인
      ACP `session/prompt` `{sessionId, prompt}`를 send 직전(new/reuse 양쪽)에 넘기고 replacement를 wire에 쓰되,
      non-null·non-array object + bootstrapped sessionId 불변 + 비어있지 않은 prompt array를 fail-closed로
      요구한다. **onResponse는 의도된 로컬 비-HTTP
      exemption** — `ProviderResponse`는 `{status, headers}` 하드타입이고 ACP terminal result는 body(알림) 소비
      **후**에 오므로 어떤 호출도 HTTP 증거 날조다; 절대 호출하지 않고 그 부재를 `check-acp-stream-hooks`가
      behavioral하게 결박한다(`acp-stream-hooks` mutant lane 10종). reuse 턴에서 payload-rewriting 확장이 backend
      세션 기억과 pi transcript를 어긋나게 할 수 있는 것은 built-in에도 동일하게 주어진 upstream 권한이며,
      새 fence를 세우지 않고 여기 기록만 남긴다.
  - **2026-08-07 bump — pi 0.84.0 → 0.84.1 (claude-agent-acp 0.65.0·ACP SDK 1.3.0 유지).**
    **성격: patch 릴리즈, 도달 계약 전부 불변/가산.** compare `v0.84.0...v0.84.1`(release `53fa77c`)은
    30 commits/137 files이지만 load-bearing 파일들이 compare set에 아예 없다 — `packages/ai/src/compat.ts`,
    coding-agent `core/extensions/loader.ts`·`core/agent-session.ts`·`core/session-manager.ts`, 그리고 #63
    hook 배선인 `core/sdk.ts`·`core/extensions/runner.ts` 전부 바이트 동일. `SimpleStreamOptions`/
    `ProviderResponse` 타입 불변(ai/types.ts 델타는 `qwen-token-plan-individual` KnownProvider 가산 하나).
    reachable 후보 판정: `ToolCallEventResult.terminate`(가산; 우리는 tool_call 핸들러 미등록),
    `Agent.reset()` active-run 거부(미호출), tool prompt contribution export 리팩터+PI-env 문구 완화
    (pi-native 표면), `pi auth check` preflight/auth-command 리팩터(CLI 전용; 우리 고정 argv는 help-text
    델타뿐), `ModelRuntime.refreshOnCreate`(opt-in 가산) — 전부 미도달. Qwen Individual/SQLite backend
    (별도 패키지, coding-agent 의존성 아님)/TUI/Harness factory/Bun 바이너리는 소스+패키지 별자리로
    out-of-surface 확인. npm 실측: 외부 의존성 버전 전부 동일(openai 6.26.0, @anthropic-ai/sdk 0.91.1,
    typebox 1.3.7 등), caret 멤버십 불변({ai, tui, client, protocol, agent-core}+telemetry), coding-agent
    fileCount 956→968(+86,748B), pi-ai 725→734(Qwen 모듈). **하드 미니멈 판정: floor를 당시 exact
    devDep 0.84.1 + next-minor ceiling 0.85로 기계적 이동**(run.sh가 devDep에서 peer 유도,
    `check-dep-versions`가 오라클, `check-pack-install` 6-row 핀 이동). 새 behavioral gate 불요 —
    entwurf가 진술하는 계약 변화 없음. (현재 certified floor는 이후 항목의 0.84.3.)
  - **2026-08-08 bump — claude-agent-acp 0.65.0 → 0.66.0 (pi 0.84.1·ACP SDK 1.3.0·claude-agent-sdk
    0.3.220 유지).** **성격: 선언 런타임 의존성 불변의 adapter-code 릴리즈 + 신규 optional extension
    모듈.** 릴리즈 델타 3건 — #960 dev-dep `globals` 17.8→17.9(그들의 dev 트리, 우리 해석 무관),
    #964 provider-neutral ACP goal extension 노출(신규 `dist/goal-extension.{js,d.ts,d.ts.map}` 3파일,
    initialize 응답 top-level `_meta.goal`로 `_session/goal` control method 광고), #967 goal
    publish/replace 신뢰성 fix(우리가 안 쓰는 goal 경로 내부). npm 실측: unpackedSize 542,197 →
    554,124 B, fileCount 24 → 27(+goal-extension 3종), 런타임 deps 동일(zod range 포함).
    **도달성은 축별로 갈린다 — "전부 미도달"이 아니다.** ⑴ 발신: entwurf는 `_session/goal`을 보내지
    않고 initialize `_meta` 확장 광고를 소비하지 않는다 — #958 steering과 같은 구조적 미도달.
    ⑵ **`/goal` prompt 경로 — 비치환·가산적(가로채기 아님)**: 어댑터는 `/goal`을 local-only 명령
    집합(`/context`·`/heapdump`·`/extra-usage`)에 넣지 않았고, 프롬프트는 `session.input.push`로
    **무조건 모델에 그대로 전달**된다. `publishGoalFromPrompt`는 그 push **뒤에** `session_info_update`
    알림 하나를 추가로 낼 뿐 input을 치환/억제하지 않는다(acp-agent.js L290/L993/L995 실측; Opus B1
    정정 2026-08-08 — 최초 기록과 커밋 `6929148` 메시지의 "모델에 전달되는 대신 가로챈다"는 문장은
    코드가 구현하지 않는 메커니즘이며 **이 원장이 SSOT로 대체한다**). 발신·prompt 두 축은
    미도달로 접히고, 남는 것은 ⑶의 수신 알림 하나뿐이다 — 그것도 wire에는 오를 수 있으나 mapper가
    무시해 무해(inert)하다. 행동 변화 없음. ⑶ 수신:
    Claude runtime `active_goal` → `sessionUpdate: "session_info_update"` + `_meta.goal`은 wire에 올 수
    있고 우리 event-mapper switch의 `default: break`가 무시한다(#916 heartbeat와 같은 부류, 실측).
    readiness와 무관 — goal extension은 fence가 아니고 `mcpServerStatus`는 0.66.0 소스에도 부재.
    peer 재실측: claude-agent-sdk 0.3.220 불변이므로 `@anthropic-ai/sdk 0.100.1` peer-pin 유지
    (vitest L2 lane이 lockfile bytes로 결박). pnpm minimumReleaseAge가 어제 릴리즈를 게이트해
    `pnpm-workspace.yaml` exclude 항목이 추가됐다(도구 생성, 커밋에 포함).
  - **2026-08-16 bump — claude-agent-acp 0.66.0 → 0.68.0 + pi 0.84.1 → 0.84.2 (ACP SDK 1.3.0 유지,
    claude-agent-sdk 0.3.220 → 0.3.232).** Issue #79 certification. **성격: 이중 런타임 핀 이동 +
    AIR typed-failure 서버 능력 가산(미광고) + Claude Agent SDK patch 점프.**
    ⑴ **pi 0.84.2** — patch monorepo cut. installed dist sha256 prefixes (16 hex):
    `loader.js` `0fd56e37765a0e43`, `sdk.js` `225053853f1a0bee`, `runner.js` `b39d59b8f86693b9`,
    `agent-session.js` `9f065b4a277857db`, `session-manager.js` `af809d47818a3bf6`,
    pi-ai `compat.js` `cde63dcc0cd41976`. `assertValidSessionId` + `--session-id` 잔존; session-manager의
    user-facing 문자열만 `APP_NAME` 치환 — identity mint/동기 반환 표면 불변(mux-launch-rail §6에
    0.84.2 한 줄 append). `sendMessage`는 `triggerTurn:true` 분기 유지(우리 delivery 경로); `false`
    수정은 미도달. `defaultTools`는 settings-manager 키로 존재하고 extension tool 보존 fix가 릴리즈
    노트에 명시 — pack consumer + extension 등록 gate로 잠금. caret 별자리 불변
    `{agent-core,ai,client,protocol,tui}@^0.84.2` (+telemetry 전이). floor 기계 이동: exact devDep
    `0.84.2` + peer 하한 0.84.2·상한 next-minor + `check-pack-install` 6-row + baseline docs.
    (당시 표기를 range 선언 패턴에서 뺐다 — `check-dep-versions`는 baseline doc의 range 선언 전부를
    현재 핀과 대조하므로, ledger 역사 줄은 그 패턴을 그대로 실으면 다음 bump에서 거짓 red가 된다.)
    ⑵ **claude-agent-acp 0.68.0** — 0.67.0 포함 11 commits. 선언 deps 실측:
    `@agentclientprotocol/sdk@1.3.0`, `@anthropic-ai/claude-agent-sdk@0.3.232`,
    `zod ^3.25||^4`. lock peer-resolve: `claude-agent-acp@0.68.0(@anthropic-ai/sdk@0.100.1…)` +
    `claude-agent-sdk@0.3.232(@anthropic-ai/sdk@0.100.1…)` (vitest L2). cas peers 재실측:
    `@anthropic-ai/sdk >=0.93.0` 불변 → pin `0.100.1` 유지; MCP `^1.29.0` → L2c 1.29.x; zod `^4`
    (tree already `4.3.6`). **AIR:** `supportsAirSessionFailures(capabilities)`는 JetBrains
    `_meta` extension version+capability 광고를 요구; entwurf `clientCapabilities: {}` → false →
    레거시 `RequestError.internalError` rawDetail 경로 유지. `session-failure-extension.js` 신규
    모듈은 서버 측 존재하나 미광고 클라이언트에는 미활성. `mcpServerStatus` 0.68.0 dist 부재.
    plan/Skill `_meta`/model-fallback은 mapper forward-compat. AIR enable은 별도 feature(non-goal).
    ⑶ **#72 비청구** — typed failure ≠ retained-child mid-tool-loop death. 이 bump로 #72를 닫거나
    약화하지 않는다.
    ⑷ pnpm `minimumReleaseAgeExclude`에 0.84.2 / 0.67.0 / 0.68.0 추가.
  - **2026-08-19 bump — claude-agent-acp 0.68.0 → 0.70.0 (pi 0.84.2·ACP SDK 1.3.0·claude-agent-sdk
    0.3.232 유지).** Issue #81 support-contract 인증. **성격: 비활성 minor 2개를 한 인증에 접음 —
    별자리 이동 없음.** 이전 bump의 논거를 재사용하지 않고 0.69.0/0.70.0 각각을 재측정했다.
    ⑴ **선언 deps 실측(0.68.0 = 0.69.0 = 0.70.0, 완전 동일)**: `@agentclientprotocol/sdk@1.3.0`,
    `@anthropic-ai/claude-agent-sdk@0.3.232`, `zod ^3.25||^4`, `engines.node (upstream major 22)`. lock peer-resolve
    재측정: `claude-agent-acp@0.70.0(@anthropic-ai/sdk@0.100.1(zod@4.3.6))(@modelcontextprotocol/sdk@1.29.0…)`
    + `claude-agent-sdk@0.3.232(@anthropic-ai/sdk@0.100.1…)`. anthropic peer pin `0.100.1` 유지,
    MCP 1.29.0 / zod 4.3.6 유지. **dependency constellation 불변 + Entwurf reachable default
    behavior 불변**이 이 bump의 주장이다 — upstream 자체는 0.69/0.70에서 기능을 추가했으므로
    "동작 변경이 없다"고 뭉뚱그리지 않는다. 아래 ⑵⑶이 각 기능의 비도달 근거를 따로 세운다.
    ⑵ **0.69.0 — AIR `agentFileChangeReport`(opt-in).** `file-change-audit.js:supportsAgentFileChangeReport(caps)`가
    `caps._meta`의 JetBrains AIR extension version + capability 광고를 요구한다. entwurf는
    `clientCapabilities: {}` (backend.ts:1228) → `air?.version === AIR_EXTENSION_VERSION`이 false →
    비활성. #79의 AIR typed-failure와 정확히 같은 gate 구조이므로 default path 비도달.
    ⑶ **0.70.0 — loaded session의 `providers/list`·`providers/set`·`providers/disable`.**
    adapter 소스 주석 실측: "Advertised unconditionally; there is no client capability prerequisite
    for the provider methods" (acp-agent.js:708-710). 즉 **capability gate가 없다** — AIR와 다르다.
    도달성은 호출 여부로 갈린다: entwurf 소스 전체에서 `providers/*` 및 `logout` 호출이 0건(유일한
    grep hit은 무관한 CLI argv 픽스처 `check-probe-cli-shim.ts:539`). 이 메서드들은 client가 부르는
    것이고 우리는 부르지 않으므로 process-wide provider 상태 전이가 일어나지 않는다. **"gate가
    없으니 안전하다"가 아니라 "호출하지 않으므로 비도달"이 이 칸의 논거다** — 앞으로 우리가
    provider 전환을 쓰기로 하면 이 판단은 즉시 무효가 된다.
    ⑷ **#72 비청구**: 이 bump는 retained-child mid-tool-loop death를 닫거나 약화하지 않는다. MCP
    readiness fence도 여전히 없고(11-7), AIR 채택도 non-goal 그대로다.
    ⑸ pnpm `minimumReleaseAgeExclude`에 0.69.0 / 0.70.0 추가. 버전 선언 이동: `package.json`
    dependency, `test/acp-sdk-surface.contract.test.ts` PINS + L2 lock regex, `smoke-acp-raw-turn-live.ts`
    헤더, `docs/acp-backend-rail.md` 지원 matrix + 11-7.
  - **2026-08-25 bump — pi 0.84.2 → 0.84.3 (claude-agent-acp 0.70.0·ACP SDK 1.3.0·claude-agent-sdk
    0.3.232 유지).** 0.15.0 전 GLG 지정 dependency checkpoint. **성격: patch monorepo cut —
    별자리만 이동, 새 제품/게이트 설계 없음.** upstream tags `v0.84.2=914cf147` → `v0.84.3=4e58f324`
    (checkout `/tmp/pi-v0843-impact-review-703071`; Terra 리뷰 `20260825T122349-bb39ac` 판정을 이
    세션이 해시로 재측정).
    ⑴ **`packages/ai/src/compat.ts` 양 tag sha256 `c1212487…` 바이트 동일.** `loader.ts`는
    `288a8842…`→`1cf00caa…`로 움직였고 디프를 직접 판독했다: Bun 한정이던 virtualModules를
    SEA/bundled-node 이진으로 일반화 + extension factory 등록의 transactional화(loading 중 등록을
    buffering 후 commit/discard, 실패 시 API 비활성 throw). alias map 불변, entwurf extension의
    도달 계약(등록→session_start 활성)은 보존으로 판정 — 성공 로드 경로에서 commit이 즉시 불린다.
    ⑵ `session-manager.ts` 델타는 branch_summary `fromId` 북키핑 한 건(분기 전 leaf 기록) —
    identity mint / `--session-id` / 동기 id 반환 표면 불변 (mux rail §6 재확인 문단에 .3 추가).
    ⑶ GoogleThinkingLevel rename: repo import 0건 (Terra 실측 상속; grep 재확인).
    ⑷ 기계 이동: devDep exact `0.84.3` + peer 하한 0.84.3·상한 next-minor, pnpm-lock 7-패키지 별자리
    (agent-core/ai/client/coding-agent/protocol/telemetry/tui) 0.84.3 정렬,
    `minimumReleaseAgeExclude` 7종에 0.84.3, `check-pack-install` 직접 핀·leak 단언·주석,
    게이트 소유 baseline 문서 5곳(`check-dep-versions` BASELINE_DOCS = AGENTS.md·README.md·
    ROADMAP.md·docs/setup-clean-host.md·demo/README.md). `docs/acp-backend-rail.md`도 갱신했으나
    이는 게이트 입력이 아닌 live 지원 프로스다. 게이트 신설 없음 — `check-dep-versions`/runtime
    range 게이트의 도출이 그대로 authority.
    ⑸ 독립 리뷰가 이 bump와 무관하게 잠복해 있던 false-green을 찾았다: `check-pack-install`의
    pin-leak matcher가 무경계 substring(`grep -v '@0\.84\.x'`)이라 `@0.84.30` lookalike를
    통과시켰다. 경계 있는 matcher(`@0\.84\.3(_|$)`, pnpm .pnpm 표기 실측)로 수리하고 합성
    lookalike 자기시험 셀 `[QK:PACK-INSTALL-PIN-MATCHER-BOUNDED]` + `pack-install` mutant lane
    1종(무경계 복원)으로 kill-proof를 세웠다.
  - **2026-09-02 bump — claude-agent-acp 0.70.0 → 0.73.0 + ACP SDK 1.3.0 → 1.4.0 + claude-agent-sdk
    0.3.232 → 0.3.257 (pi 0.84.4 유지).** Issue #93 accounting 수리의 **전제**다 — refresh가 아니다.
    **성격: adapter-code 릴리즈 3개 minor를 한 인증에 접음.** upstream tags `v0.70.0..v0.73.0`
    16 commits, `src` 46 files `+19,504/−7,290` (checkout `~/repos/3rd/claude-agent-acp`).
    이전 bump의 논거를 재사용하지 않고 0.71.0/0.72.0/0.73.0을 각각 재측정했다.
    ⑴ **선언 deps 실측(tag별로 다르다)**: 0.70.0 = `sdk 1.3.0`·`claude-agent-sdk 0.3.232`·
    `zod "^3.25.0 || ^4.0.0"` → 0.71.0 = `1.3.0`·`0.3.238`·`zod "^4.0.0"` → 0.72.0 = `1.4.0`·`0.3.252`·
    `^4.0.0` → 0.73.0 = `1.4.0`·`0.3.257`·`^4.0.0`. `engines.node (upstream major 22)` 전 구간 불변.
    **zod 하한이 0.71.0에서 좁혀졌다**(`7c66108`, v4 directory import 실패 회피) — 우리 lock은
    `zod@4.3.6`으로 이미 그 안에 있어 이동 없음. lock peer-resolve 재측정:
    `claude-agent-acp@0.73.0(@anthropic-ai/sdk@0.100.1(zod@4.3.6))(@modelcontextprotocol/sdk@1.29.0(zod@4.3.6))`
    (`pnpm-lock.yaml:1506`) + `claude-agent-sdk@0.3.257(@anthropic-ai/sdk@0.100.1…)` (`:1543`).
    anthropic peer pin `0.100.1` 유지 — `>=0.93.0` floor 불변이라 기계적 상향을 취하지 않는다.
    ⑵ **adapter 16 commits 중 도달하는 변경은 정확히 하나다(SDK 축은 ⑸에서 따로 판정):
    `fad4d10` "report per-model token usage on prompt responses"
    (#1037, 0.71.0).** 이것이 `_meta.quota.model_usage` = `turnQuotaMeta()`를 낳았다. 실측:
    `git grep -c turnQuotaMeta -- src`가 v0.70.0에서 **0 hits**, v0.71.0/v0.72.0/v0.73.0에서 2 hits.
    #93의 `readTurnAccounting()`이 소비하는 numerator가 곧 이것이므로, **핀 이동 없이는 그 수리의
    주 경로가 죽는다** — 커밋 순서가 핀 → accounting이어야 하는 이유.
    ⑶ **도달하지 않는 신규 표면(호출 0건, 광고만)**: native subagents + async tasks (#1017),
    message-specific session forks (#1046), AI 생성 session title (#984), permission mode kinds (#1025),
    Claude modes / clear-context planning (#1004), per-model effort settings (#1065).
    `providers/*` trio와 같은 등급 — call-site 규율로만 unreachable이다.
    ⑷ **readiness 재측정(§11-7 갱신).** `mcpServerStatus` 호출이 `src/acp-agent.ts`에서 v0.70.0 0건 →
    v0.73.0 2건으로 **새로 생겼다**(`0cbbaf3`, MCP OAuth/LLM-25012). 두 site를 직접 판독
    (`v0.73.0 src/acp-agent.ts:1618`, `:1711`): 둘 다 `supportsMcpOAuth(query)` 뒤에 있고, polling 쪽은
    이미 `needs-auth`를 보고한 서버 하나만 기다린다 — `newSession` 전에 선언된 전체 MCP를 막는
    fence가 아니다. **결론은 유지되지만 근거는 새로 측정한 것이고, entwurf 쪽 호출은 여전히 0건**
    (`pi-extensions/`·`mcp/`·`scripts/` 실측). #72는 여전히 닫히지 않는다.
    ⑸ **ACP SDK 1.3.0 → 1.4.0의 도달 판정(별도 축).** 1.4.0은 스키마 표면을 **둘** 싣는다:
    `dist/schema/types.gen.d.ts:3001`의 `StopReason`은 여전히 닫힌 5-리터럴이고,
    `dist/v2/schema/types.gen.d.ts:3607`은 `… | "cancelled" | string`으로 **열려 있다**.
    후자는 package `exports`의 `./experimental/v2`로만 닿고, entwurf는 bare specifier를 import해
    `./dist/acp.js`(v1)로 해석된다(실측). 따라서 `mapAcpStopReason`의 "터미널 집합은 닫혀 있다"는
    주장은 1.4.0에서도 유지되지만 **그 근거가 바뀌었다** — 이제 bare import가 유지되는 동안에만
    참이다. `backend.ts`와 `check-acp-stop-reason.ts` 주석에 그 조건을 명시했다.
    ⑹ **트랙이 지정한 잠금 2종 실행.** `check-acp-sdk-surface`(vitest 7/7 PASS: PINS·L2 lock
    peer-resolve·L2b/L2c runtime probe가 1.4.0/0.73.0/0.3.257로 이동) + **`LIVE=1 ./run.sh
    smoke-acp-raw-turn-live` 2026-09-02 17:01 KST 실행 → PASS**
    (launch source = `package:@agentclientprotocol/claude-agent-acp`, PATH fallback 아님;
    model `claude-sonnet-5`, `protocolVersion=1`, `stopReason=end_turn`, NDJSON 58,189 bytes 캡처,
    EXIT=0). `check-dep-versions`도 green(pi 0.84.4 coherent).
    ⑺ 기계 이동: `package.json` 두 dependency, `pnpm-workspace.yaml`
    `minimumReleaseAgeExclude`에 0.71.0/0.72.0/0.73.0 + claude-agent-sdk 0.3.257 9종(플랫폼 optional
    포함), `pnpm-lock.yaml`, `test/acp-sdk-surface.contract.test.ts` PINS + L2 lock regex + L2b/L2c
    runtime probe, `docs/acp-backend-rail.md` 지원 matrix + §11-7, `scripts/smoke-acp-raw-turn-live.ts`
    헤더. 게이트 신설 없음 — `check-acp-sdk-surface`/`check-dep-versions`의 도출이 그대로 authority.
  - **2026-09-06 bump — pi 0.84.4 → 0.85.1 (0.85.0 은 건너뛴다).** #104. `~/repos/3rd/pi/pi-mono`
    `v0.84.4..v0.85.1`. **0.85.0 은 랜딩 대상이 아니다:** `[측정]` `npm view` 로 읽은 0.85.0
    pi-coding-agent 의 `exports` 가 `./client` 와 `./experimental/plugin` 을
    `dist/*` 로 광고하는데 그 파일들이 publish 에 없다. 벤더 CHANGELOG 0.85.1 이 그것을 "SDK import
    failures caused by unintentionally publishing internal experimental code and dependencies in
    0.85.0" 로 이름 붙이고 두 서브패스를 `source` 전용으로 되돌린다. 우리 import 0건이라 도달하진
    않지만 좌표는 0.85.1 이다.
    ⑴ **하중 파일 sha256 (0.85.0→0.85.1, 앞 12; 0.84.4→0.85.0 논거 재사용 없음):** SAME
    `ai/src/compat.ts` `c1212487653e` · `coding-agent/src/core/extensions/loader.ts` `7e0e3a709946` ·
    `.../runner.ts` `6d5101ab0551` · `.../api.ts` `e3b0c44298fc` · `.../sdk.ts` `938f9f3d4845` ·
    `.../pi-manifest.ts` `cdeed96fef83` · `.../agent-session.ts` `23e4acac8446` ·
    `.../session-manager.ts` `57bc70a75156`. DIFF 하나 — `ai/src/types.ts` `7f2a2d650ff8` →
    `ae0427bfba13`, **전량 22줄 JSDoc 2 hunk**(GPT-5.6+ prompt-cache 문구), 타입 멤버 변경 0.
    0.85.0→0.85.1 규모 13 commits / 68 files / +751 −390.
    ⑵ **도달한 것 — upstream 미선언 breaking 1건(우리가 실측):** `pi-tui` `Container` 가
    0.85.x 에서 `private mouseLayout?` 를 얻었다(`dist/tui.d.ts:198`; 0.84.4 의 `Container` 는
    private 멤버가 아예 없었다). `Box` 는 자기 소유의 별개 `private mouseLayout` 을 선언하므로
    TypeScript 의 private-멤버 동일선언 규칙에 걸려 `Box → Container` 구조적 할당이 TS2322 로 깨졌다
    (`entwurf-control.ts:551` `buildSentMessageBox` 반환 타입 — **후대 주석 2026-09-22**: 그 심볼은
    당시 실재했고 이 측정도 그대로 유효하지만, #120 P3 에서 producer 0 인 dead surface 로 제거됐다.
    지금 그 줄을 따라가면 아무것도 없다). upstream Breaking 절은
    `createGatewayBindingFetch` 만 이름한다 — 이건 **미선언**이고, #99 정찰의 "계약 파손 후보 8개
    전부 미도달"이 `packages/tui` 를 안 읽어서 놓친 자리다. 수리는 벤더 계약이 실제로 요구하는
    인터페이스로 좁힌 것: `MessageRenderer` 는 `Component | undefined` 를 원한다
    (`pi-coding-agent dist/core/extensions/types.d.ts:889`). `Container` 는 애초에 필요하지 않았다.
    ⑶ **별자리가 `pi-` 밖으로 커졌다 — 게이트 구멍 하나 동봉 수리.** `@earendil-works/chord` 는
    0.85.0 신규이고 pi-coding-agent · pi-agent-core · pi-client · pi-protocol 의 runtime
    `dependencies` 다(`[측정]` `npm view <pkg>@0.85.1 dependencies`). `[측정]` 실제 0.85.1 설치
    트리의 `.pnpm` 목록에 `@earendil-works+chord@0.85.1` 이 있고, `run.sh` 의
    `pack_install_leaked_pi` 는 `^@earendil-works+pi-` 접두사라 그것을 **못 본다** —
    `run.sh:3394` 의 "covers ... any package a future pi bump adds to the closure" 주석이 거짓이
    되는 자리다. matcher 를 org 접두사로 넓히고 chord 를 8번째 명시 핀으로 넣었다. 부수 측정:
    peer-hash 접미사가 `_ws@8.21.3` 이라는 새 모양으로 나오는데 `(_|$)` 경계가 그대로 흡수한다 —
    두 모양 다 픽스처에 박았다. 새 claim `[QK:PACK-INSTALL-PIN-MATCHER-COVERS-CLOSURE]` +
    mutant 1종(접두사를 `pi-` 로 되돌림) 신설, 기존
    `[QK:PACK-INSTALL-PIN-MATCHER-BOUNDED]` 는 새 경계로 이동. 뮤턴트 368 → **369**, lane 40 불변.
    ⑷ **부수 하나 — esbuild.** chord 의 유일한 의존이 esbuild 라 `pnpm install` 이
    `ERR_PNPM_IGNORED_BUILDS` 로 결정을 요구했다. `allowBuilds: esbuild: false` (기존 두 항목과
    같은 거부). 우리는 esbuild 를 실행하지 않는다.
    ⑸ **기계 이동:** `package.json` devDep 3종 exact `0.85.1` + peer `>=0.85.1 <0.86` 3종,
    `pnpm-workspace.yaml` `minimumReleaseAgeExclude` 7종 + chord 행 신설, `run.sh`
    pack-install 핀 7→8행 · matcher · 자기시험 2셀 · `:3394` 주석 · `check-dep-versions` 주석,
    `scripts/mutants/pack-install.json`, `scripts/check-gate-qualification.ts` lane inventory,
    `pnpm-lock.yaml`, baseline 문서 5곳(AGENTS/README/ROADMAP/setup-clean-host/demo) +
    `docs/acp-backend-rail.md` 지원 matrix + `VERIFY.md`(그 자리는 어느 게이트도 읽지 않아
    0.84.3 세대에 멈춰 있었다 — BASELINE_DOCS 밖이라 두 번의 bump 를 그냥 지나쳤다).
  - **2026-09-23 bump — pi 0.87.0 → 0.87.1 (patch; breaking 0건).**
    `~/repos/3rd/pi/pi-mono` `v0.87.0..v0.87.1` (19 commits) 직독 + `npm view @…@0.87.1` 직독.
    npm `dist-tags.latest` 이 이미 0.87.1 이었고 후보는 0.87.0 을 선언하고 있었다 — 그 격차를
    읽는 게이트는 없다(upstream latest 를 보는 자리가 없음). 이번엔 사람이 발견했다.

    ⑴ **성격: breaking 절이 아예 없다.** 7개 패키지 CHANGELOG 를 태그에서 직독 —
    `agent`/`client`/`protocol`/`telemetry`/`tui` 는 버전 헤더만 있는 빈 엔트리, `ai`/`coding-agent`
    는 model catalog 추가 + fix 4건. 0.86.1 때와 같은 모양이지만 결론은 반대다: 그때는 floor 를
    올릴 이유가 없어 건너뛰었고, 이번엔 **이미 published latest** 이므로 후보가 그것을 선언해야 한다.

    ⑵ **하중 파일 sha256 (실제 경로, 앞 12) — 0.87.0 → 0.87.1: 6/6 SAME.**
    `packages/ai/src/compat.ts` `fe077a90f918` ·
    `packages/coding-agent/src/core/session-manager.ts` `ded5d65112f8` ·
    `packages/coding-agent/src/core/extensions/types.ts` `601261b3deee` ·
    `packages/coding-agent/src/core/extensions/runner.ts` `bf68eaf27a3e` ·
    `packages/agent/src/agent.ts` `fad42fdcea12` ·
    `packages/agent/src/agent-loop.ts` `c3d99a5b0f24`.
    여섯 값이 위 0.87.0 항목이 기록한 값과 그대로 일치한다 — 대장 자체가 교차 확인이 된다.

    ⑶ **실제 src 접촉면은 3파일뿐이고 우리 접촉은 0이다.** `packages/coding-agent/src` 전체
    diff = `cli/args.ts`(`de0b21efa0cc` → `94d1490f9c0f`) · `core/model-resolver.ts`
    (`afe357efe95c` → `b0119e2e18f2`) · `core/compaction/compaction.ts`. 판정:
    **`--mode` 엄격화** — 무효값을 조용히 무시하던 것이 error + nonzero 가 됐다. 우리가 pi 에
    넘기는 `--mode` 는 전수 `rpc` 또는 `json` 뿐이다(9개 LIVE smoke + `resident-rpc-drive.ts:176`;
    `check-omp-birth-hook.ts:636` 와 `raw-omp-measure/` 의 `--mode` 는 **OMP CLI** 로 같은 이름의
    다른 벤더다). 유효값만 넘기므로 접촉 0 — 그리고 이 변경은 우리에게 유리하다: 오타가 침묵하지
    않는다 · **xai default `grok-4.6` → `4.7`** — 우리는 어떤 경로에서도 xai default 에 의존하지
    않는다(`grok` 참조는 OMP fixture 와 저자 표기 2곳) · **compaction summary 문구** — 우리는
    어느 rail 에서도 compaction 을 소유하지 않는다(#94).

    ⑷ **`packages/agent`(= `pi-agent-core`) 는 CHANGELOG + package.json 만 변경.** src 0줄.
    따라서 P2 queue oracle 의 좌표가 움직일 수 없고, 추론이 아니라 **설치본으로 재측정했다**:
    `[측정 2026-09-23, pi-agent-core 0.87.1]` `dist/agent.js:96-97` = `steeringQueue`/`followUpQueue`,
    `dist/agent-loop.js:186` steering drain, `:191-197` follow-up drain — 0.87.0 과 좌표까지 동일.
    `test/pi-queue.oracle.test.ts` 는 리터럴 버전 핀이 없고 설치본 `Agent` 를 import 하므로 그대로
    새 floor 를 측정한다.

    ⑸ **타입 울타리 셋 다 green:** `tsc --noEmit` / `-p scripts` / `-p mcp` rc=0. ⑶ 의 "접촉 0"
    은 grep 이 아니라 이 셋이 확정한다.

    ⑹ **per-floor 재측정 영수증 (0.87.0 영수증을 재라벨하지 않고 덧붙였다):**
    `[측정 2026-09-23, pi 0.87.1]` sandbox HOME + `PI_CODING_AGENT_DIR` 에서
    `pi --entwurf-control` → `Error: Unknown option: --entwurf-control`, exit 1 (0.86.0/0.87.0 과
    바이트 동일). 설치본 `dist/core/extensions/types.d.ts` 의 `isIdle(): boolean` `:233` /
    `signal` `:237` — 좌표 동일, `isCompacting` 여전히 grep 0.

    ⑺ **별자리 — 변화 없음.** `[측정 2026-09-23]` `npm view @earendil-works/pi-coding-agent@0.87.1
    dependencies` 의 `@earendil-works/*` 직접 의존은 `chord, pi-agent-core, pi-ai, pi-tui` 4종으로
    0.87.0 과 동일. 8종 전부 0.87.1 로 published 확인(`npm view @…@0.87.1 version`).

    ⑻ **기계 이동 — floor 손잡이는 하나다.** `check-dep-versions` 가 peer range 를
    (`>=${devDep} <0.${minor+1}`) devDep exact 핀에서 파생하고 `check_pi_runtime_version` 의 FLOOR
    도 같은 핀에서 파생하므로, "devDep 만 올리고 floor 는 둔다" 는 구조적으로 불가능하다.
    옮긴 것: `package.json` devDep 4종 + peer 3종 `>=0.87.1 <0.88` · `pnpm-workspace.yaml`
    `minimumReleaseAgeExclude` 8행에 `|| 0.87.1`(빠지면 install 시점에만 터진다) · `run.sh`
    install constellation 8종 + pin-leak matcher 의 버전 경계 + 그 matcher self-test 합성
    lookalike(0.87.0 이 이제 **off-pin leak** 쪽 fixture 다) · baseline docs 7종의 range/exact/prose
    선언 + `docs/mux-launch-rail.md` 현 supported range · mutant find 문자열 4개
    (`pi-floor`, `control-send-receipt`, `pack-install` 의 PIN-MATCHER 2건 — 마지막 둘은
    `[QK:MUTANT-FIND-MATCHES-SUBJECT]` 가 0× 로 잡아줬다) · `pnpm-lock.yaml`.
    **ledger 는 건드리지 않았다**: 위 0.87.0 항목의 ⑺⑻ 은 그날 내려앉은 값이라 그대로 둔다.

  - **2026-09-22 bump — pi 0.86.0 → 0.87.0 (direct; 0.86.1 skipped, 아래 ⑹).**
    `~/repos/3rd/pi/pi-mono` `v0.86.0..v0.87.0` (30 commits) 직독 + `npm view @…@0.87.0` 직독.

    ⑴ **하중 파일 sha256 (실제 경로, 앞 12) — 0.86.0 → 0.87.0:**
    SAME `packages/ai/src/compat.ts` `fe077a90f918`.
    DIFF `packages/coding-agent/src/core/session-manager.ts` `860b01d43063` → `ded5d65112f8`;
    `packages/coding-agent/src/core/extensions/types.ts` `292cc98f1dfb` → `601261b3deee`;
    `packages/coding-agent/src/core/extensions/runner.ts` `e43a3dcc2821` → `bf68eaf27a3e`;
    `packages/agent/src/agent.ts` `a586b3b5488c` → `fad42fdcea12`;
    `packages/agent/src/agent-loop.ts` `2f4e22805572` → `c3d99a5b0f24`.
    **경로를 접두사 없이 적지 않는다** — 지난 ledger 가 그렇게 적어 존재하지 않는 파일의
    empty-file sha(`e3b0c44298fc`)를 기록한 자리가 있었다. 위 6개는 두 태그 모두에서 실재한다.

    ⑵ **declared breaking 5건 × 우리 접촉 판정 (grep receipt, 전부 production 0건):**
    `shouldStopAfterTurn`→`finishTurn` = 0 (**production 은 `Agent` 를 구성하지 않고**, 구성하는 것은
    P2 의 deterministic oracle `test/pi-queue.oracle.test.ts` 하나인데 그 옵션을 쓰지 않는다) · `ContextEditEntry`/`SessionEntry`
    union = 0 (exhaustive switch 없음, 세션 읽기는 파일명/JSONL 텍스트 레벨) · `SessionManager`
    canonical = 0 (`SessionManager` 11 hit 전부 OMP v18 또는 주석; `navigateTree` 는
    `entwurf-control.ts` 주석 한 줄, 호출 0) · `TurnEndEvent` 확장 + `ExtensionRunner.emit`
    = consumer 한 곳(`entwurf-control.ts` `pi.on("turn_end", (_event, ctx) …)`)이 payload 를
    버린다, `emitBoundary`/`ExtensionEvent` 참조 0 · `agent_settled` 지연 = 구독 0
    (간접으로 `model-lock.ts` 의 `agent_start` 호출 횟수만 영향 가능 → `check-model-lock` 재측정 green).

    ⑶ **타입 울타리가 유일한 판정자였고 셋 다 green:** `tsc --noEmit` / `-p scripts` / `-p mcp` rc=0.
    ⑵ 의 "접촉 0" 은 grep 이 아니라 이 셋이 확정한다.

    ⑷ **재측정 영수증 (0.86 영수증을 재라벨하지 않았다):**
    `[측정 2026-09-22, pi 0.87.0]` sandbox HOME + `PI_CODING_AGENT_DIR` 에서
    `pi --entwurf-control` → `Error: Unknown option: --entwurf-control`, exit 1 (0.86.0 과 바이트 동일).
    설치본 `dist/core/extensions/types.d.ts` 의 `isIdle(): boolean` `:233` / `signal` `:237` —
    **좌표까지 동일**, `isCompacting` 여전히 0.
    `pi-agent-core` 큐 좌표는 **이동**: `agent.js` 큐 필드 `:98-99` → `:96-97`,
    `agent-loop.js` steering drain `:159` → `:186`, follow-up drain `:162-166` → `:191-197`
    (`PendingMessageQueue` `:60`, 생성자 `:137-138` 은 동일). DELIVERY/leaf/SKILL 라벨을 그 값으로 갱신.
    `check-pi-queue-oracle` 4 QK 는 0.87 에서도 green — 기아·one-at-a-time·mid-flight 미병합·abort 유실 불변.

    ⑸ **세션 파일명 — 소스 + 실제 파일 둘 다.** `${fileTimestamp}_${sessionId}.jsonl` 세 줄이
    `session-manager.ts` 에서 **바이트 불변**(:991/:1527/:1703 → :1080/:1666/:1842, 파일 전체는 +148/−9).
    그리고 `[측정 2026-09-22, pi 0.87.0]` **실제 파일 영수증도 있다**: 설치본의 공개 export
    `SessionManager.create(cwd, tempDir)` 뒤 최소 assistant message 하나를 `appendMessage` 하면
    모델·API·네트워크·자식 프로세스 **0** 으로 `<stamp>_<id>.jsonl` 이 flush 되고, 그 헤더 `id` 가
    basename suffix 와 바이트 동일하다. 처음엔 provider 가 필요하다고 판단했으나 **그것은 내 오판이었고**
    (`pi -p` 경로만 봤다), 코디네이터가 공개 export 로 가능함을 실측해 정정했다. 그래서 이 축은
    `check-herdr-placement` 안에서 **매 실행 재측정**된다. 0.86.0 의 손측정 파일 영수증은 그 시점의
    사실로 여기 남는다.

    ⑹ **0.86.1 skip-with-reason.** `v0.86.1` coding-agent CHANGELOG 에 **Breaking Changes 절 자체가
    없고**(New Feature = Meta Muse provider 로그인, Changed = Node persistent compile cache,
    Fixed 4건), `packages/agent` 0.86.1 은 **빈 엔트리**다. 우리 접촉면(extension API·session
    format·agent loop)에 변경이 없어 별도 floor 로 채택하지 않고 0.86.0 → 0.87.0 **direct bump**
    으로 갔다. 0.86.1 의 provider/CLI 개선은 floor 를 올리지 않아도 0.87.0 에 포함된다.

    ⑺ **별자리 — 변화 없음.** `[측정]` `npm view @earendil-works/pi-coding-agent@0.87.0 dependencies`
    의 `@earendil-works/*` 직접 의존은 `chord, pi-agent-core, pi-ai, pi-tui` 4종으로 **0.86.0 과 동일**.
    0.85→0.86 에서 빠진 client/protocol/telemetry 는 여전히 직접 의존이 아니다(설치 closure 에는 남는다).

    ⑻ **기계 이동:** `package.json` devDep **4종** exact `0.87.0`(P2 가 추가한 `pi-agent-core` 포함)
    + peer 3종 `>=0.87.0 <0.88`, `pnpm-workspace.yaml` closure 8행에 `|| 0.87.0`,
    `run.sh` install constellation 8종, 현행 계약 문장(herdr README 설치줄 · mux-launch-rail
    현 supported range · acp-backend-rail support row 의 exact+range · setup-clean-host 설치 예시 ·
    README/VERIFY/demo/ROADMAP floor 선언). 그 전부를 하나의 floor 로 묶는
    `[QK:PI-FLOOR-SINGLE-SOURCE]` 를 **핀을 옮기기 전에** 심어 closure 한 행 stale 이 정적 red 임을
    먼저 확인했다 — 지금까지 closure 는 어떤 게이트도 읽지 않아 설치 시점에야 터지는 자리였다.

  - **2026-09-20 bump — pi 0.85.1 → 0.86.0.** `~/repos/3rd/pi/pi-mono` `v0.85.1..v0.86.0`
    (SHA `ecac0a9c`). **성격: 우리 provider 경로를 실제로 깬 벤더 계약 변경.** 규모 164 commits /
    566 files / +63405 −10737 — 이 대장에서 가장 큰 bump 다.
    ⑴ **하중 파일 sha256 (0.85.1→0.86.0, 앞 12):** DIFF `ai/src/compat.ts` `c1212487653e` →
    `fe077a90f918` · `ai/src/types.ts` `ae0427bfba13` → `419d28638be0` ·
    `coding-agent/src/core/extensions/loader.ts` `7e0e3a709946` → `ba9af64db7ff` ·
    `.../runner.ts` `6d5101ab0551` → `e43a3dcc2821` · `.../agent-session.ts` `23e4acac8446` →
    `3ea88a751cd8` · `.../session-manager.ts` `57bc70a75156` → `860b01d43063`. 이전 대장이 읽던
    `.../api.ts` · `.../sdk.ts` · `.../pi-manifest.ts` 세 줄은 **양쪽 태그 모두 빈 sha**
    (`e3b0c44298fc`) 다 — 파일이 없다는 뜻이고, 0.86.0 의 `extensions/` 는
    {index, jiti-loader, jiti-static-loader, loader, runner, types, virtual-modules, wrapper}
    뿐이다. 다음 bump 는 이 세 줄을 목록에서 빼고 읽어야 한다.
    ⑵ **도달한 것 — upstream 이 선언한 breaking 1건, 우리 쪽은 false-green 이었다.**
    벤더 CHANGELOG(ai · coding-agent 양쪽 Breaking 첫 줄): custom provider 의 `streamSimple`
    입력이 raw `Context` → 정규화된 `TranscriptContext` 로 바뀌고, systemPrompt 와 tool 선언이
    선행 `role:"system"` 메시지 안으로 접힌다(`getCurrentSystemPrompt()` / `getCurrentTools()`
    로 읽으라고 명시). 도달 지점: `pi-extensions/lib/acp/backend.ts` 의 exclude-tools 진실성
    preflight 가 `context.tools?.map(…) ?? [...PI_BUILTIN_BACKED_TOOLS]` 를 읽고 있었다.
    0.86 에서 `context.tools` 는 **항상 undefined** 이므로 fallback 이 매번 전체 builtin 을
    선언해 `assertExcludeToolsHonored` 가 영영 못 던진다 — 운영자에게 "tool 을 뺐다"고 말하면서
    backend 는 그대로 쓰는 false-green. **타입은 안 잡아준다**(`Context` → `TranscriptContext`
    파라미터는 assignable), 그리고 게이트도 안 잡았다: `check-acp-backend-preflight` 가
    0.85 모양 `Context`(`tools:` 필드 포함)를 `streamAcpTurn` 에 직접 먹여
    `normalizeContext` 를 우회했기 때문이다. 수리는 `getCurrentTools(context.messages)` 로
    replay 하고 fallback 을 **없앴다** — 빈 목록은 "운영자가 전부 뺐다"라는 정직한 사실이고
    preflight 가 거부해야 한다. 함께: provider 경로 context 는 전부 `TranscriptContext` 로
    retype(`backend.ts` `streamShellAcp`/`streamAcpTurn`, `acp/context.ts` 4함수,
    `acp/session-store.ts` `contextMessageSignatures`), `acp/context.ts` `renderMessage` 에
    명시적 `case "system": return undefined`(never-forward-systemPrompt 불변식을 상속이 아니라
    선언으로).
    ⑶ **나머지 선언 breaking 3건은 미도달(실측):** `ToolCall.arguments`/`ToolResultMessage.details`
    JSON 제한 + `ToolResultMessage` conditional type + `JsonValue` readonly → `pnpm typecheck`
    3-fence 전부 green, 우리는 그 타입을 구성하지 않는다. `user_bash` fail-closed → 리포 전체에
    핸들러 0건(`scripts/raw-omp-measure/README.md` 의 서술 1줄이 전부). `ProviderStreams`/
    `StreamFunction` 이름은 우리 소스에 등장하지 않는다.
    ⑷ **게이트가 0.86 모양을 받도록 이동 — 이게 이번 bump 의 본체다.** provider 경로 픽스처를
    전부 `normalizeContext()` 로 만들었다: `check-acp-backend-preflight`(+ 접힘 전제 guard 2줄),
    `check-acp-event-mapper` §6(systemPrompt 미유출 주장이 이제서야 **의미를 가진다** — 비밀이
    `messages` 안에 있다), `check-acp-prompt-builder`, `check-acp-session-store`,
    `check-acp-carrier-augment`, `check-acp-session-reuse`. 마지막 것은 실제로 **빨개졌다**:
    tool 을 하나도 선언하지 않던 픽스처가 이제 "전부 제외" 로 읽혀 preflight 에 막혀 spawn 이
    0건이 되었다 — pi 가 매 턴 선언하는 builtin 4종을 픽스처에 넣어 고쳤다. 새 claim
    `[QK:ACP-PREFLIGHT-REPLAYS-TRANSCRIPT-TOOLS]` + mutant 1종(`getCurrentTools` 를 옛 fallback 으로
    되돌림) 신설, lane `acp-backend-preflight` 신설. 뮤턴트 733 → **734**, lane 58 → **59**.
    `check-acp-session-store` 에는 셀 하나 추가 — 접힌 system message 가 reuse 서명에 들어가므로
    carrier drift 가 prefix 호환을 깬다.
    ⑸ **벤더 floor 재실측(상속 금지).** `herdr-placement.ts` 세션 파일명 layout:
    session-manager.ts 가 +269 −141 로 재작성됐지만 **이름을 만드는 줄은 byte 불변**
    (`${fileTimestamp}_${this.sessionId}.jsonl`, :991/1527/1703; `.jsonl` 줄의 유일한 diff 는
    reader 쪽 lambda 인자 rename). 소스 읽기로는 부족해서 **실제 0.86.0 세션 파일 1개**로 확인:
    sandbox HOME 에서 pi 0.86.0 이 쓴
    `2026-09-20T00-35-44-197Z_01a0bc3d-87c4-738e-b391-265c8ba5a1b0.jsonl` 의 헤더
    `{"type":"session"}` `id` 와 `piNativeSessionIdFromPath()` 결과가 같은 문자열. floor →
    **0.86.0 (측정 2026-09-20)**. `compaction-send-guard.ts`: 설치된
    `dist/core/extensions/types.d.ts` 에 `isCompacting` 멤버 **여전히 없음**(`isIdle()` :233,
    `signal` :237) → 0.86.0 으로 이동. `check-pi-launch.ts:18`: sandbox HOME 에서
    `pi --entwurf-control` → `Error: Unknown option: --entwurf-control`, exit 1 재현 → 0.86.0.
    `:29` 의 중복 플래그 byte-동일 영수증은 **재측정하지 않았다**(확장이 등록된 호스트가 필요해서
    운영자 pi 에 control 세션을 열어야 한다) — 0.85.1 영수증을 날짜째로 남기고 그 사실을 주석에
    적었다.
    ⑹ **`check-dep-versions` 의 구조적 구멍 하나 동봉 수리.** BASELINE_DOCS 스캔이 ROADMAP.md
    **전체**를 읽는데 이 bump 대장이 바로 그 안에 산다. 0.85.1 항목 ⑸ 가 적어 둔
    `>=0.85.1 <0.86` 은 **영수증**이지 선언이 아닌데, pin 이 움직이는 순간 게이트가 그걸
    staleness 로 읽는다. 지금까지 통과한 건 가장 최근 항목이 늘 현행 pin 을 적고 있었기 때문 —
    항목이 쓰인 뒤 **첫 bump** 가 이걸 드러낸다. `stripBumpLedger()` 를 넣어 날짜 bullet
    (`  - **YYYY-MM-DD bump — `)부터 열이 0 으로 돌아올 때까지를 스캔에서 제외하고, 제외 자체에
    guard 2개(대장을 못 찾으면 red, 문서를 통째로 삼켜도 red)를 달았다. 게이트 주석이 원래
    약속하던 "history keeps its old versions" 가 이제 구현으로도 참이다.
    ⑺ **typebox.** pi-ai 0.86 의 `dependencies.typebox` 가 `1.3.27` 로 올라온다(0.85.1 은
    1.3.7). `pnpm why typebox` → **단일 해석 1.3.27**, lock 에 `typebox@1.3.7` 항목 없음.
    우리 peer 는 `"*"` 라 움직일 것이 없다.
    ⑻ **별자리 재실측 — 처음으로 줄었다.** `[측정]` `npm view @earendil-works/pi-coding-agent@0.86.0
    dependencies` = {chord, pi-ai, pi-tui, pi-agent-core}. **pi-client 와 pi-protocol 이
    pi-coding-agent 의 직접 의존에서 빠졌다**(둘 다 0.86.0 으로 publish 는 되어 있고, pi-client 는
    {chord, pi-protocol}, pi-protocol 은 {chord} 를 그대로 가진다). 명시 핀 8행은 **유지**한다 —
    잠깐 잉여인 핀의 비용은 temp tree 두 줄이고, 은퇴시킨 핀이 다음 minor 에 caret 으로 되돌아오는
    비용은 2026-07-21 pi-agent-core 사건 그 자체다.
    ⑼ **기계 이동:** `package.json` devDep 3종 exact `0.86.0` + peer `>=0.86.0 <0.87` 3종,
    `pnpm-workspace.yaml` `minimumReleaseAgeExclude` 6행에 `|| 0.86.0`, `run.sh`
    pack-install 핀 8행 · `pack_install_leaked_pi` 정규식 · 자기시험 2셀(경계 픽스처를
    prefix-확장 prerelease `0.86.0-beta.1` 로 갈아끼움 — `0.85.10` 모양은 새 핀에서 같은 성질을
    시험하지 못한다) · 별자리 주석 · peer-range 주석 · `stripBumpLedger`,
    `scripts/mutants/acp-backend-preflight.json` 신설, `scripts/check-gate-qualification.ts`
    lane inventory, `pnpm-lock.yaml`, baseline 문서 5곳 + `docs/mux-launch-rail.md` §읽은 근거.
  - **2026-09-06 bump — claude-agent-acp 0.73.0 → 0.75.1 (ACP SDK 1.4.0 · claude-agent-sdk
    0.3.257 유지).** #104, pi 범프와 같은 랜딩이지만 **다른 원인**이다.
    ⑴ **선언 deps 를 태그별로 실측 — 네 태그 전부 불변:** v0.73.0 / v0.74.0 / v0.75.0 / v0.75.1 모두
    `@agentclientprotocol/sdk 1.4.0` · `@anthropic-ai/claude-agent-sdk 0.3.257` · `zod ^4.0.0` ·
    `engines.node (upstream major 22)`. **움직이는 핀은 `claude-agent-acp` 하나뿐**이다. claude-agent-sdk 가
    제자리이므로 그 `>=0.93.0` anthropic peer floor 도 불변 → `@anthropic-ai/sdk 0.100.1` 유지
    (기계적 상향 금지, 0.62.0 bump 규율 그대로). lock 재측정:
    `claude-agent-acp@0.75.1(@anthropic-ai/sdk@0.100.1(zod@4.3.6))(@modelcontextprotocol/sdk@1.29.0(zod@4.3.6))`
    (`pnpm-lock.yaml:1663`).
    ⑵ **8 commits / `src` 18 files +6354 −491 중 도달하는 변경은 정확히 하나:** `f74a517`
    (0.75.0, #991) 압축의 ACP tool lifecycle 화. `[측정 2026-09-06]` LIVE `/compact` 한 턴이
    `tool_call(kind:"think", "Compact conversation")` → `tool_call_update` 두 알림을 내고, 그
    알림을 프로덕션 `applyAcpSessionUpdate` 에 그대로 재생하면 `[tool:start]`/`[tool:…]` 공지 쌍이
    된다. 타입 파손 아님(`renderToolUpdate` 는 kind 무관), `_meta.contextCompaction` 은 매퍼가
    버리므로 회계 경로 무관. **바뀐 것은 운영자가 보는 것**이다. 영수증·한계(성공 분기 미관측):
    `scripts/raw-acp-compaction-measure/README.md`, 계약은 `docs/acp-backend-rail.md` §11-8.
    ⑶ **도달하지 않는 신규 표면:** `authStatus` 확장(0.75.0 #1080), usage markdown 렌더
    (0.75.0 #1085), session fork 복구(0.75.1 #1089). `--hide-claude-auth` 구독 거부
    (0.74.0 #1079)는 **우리가 그 플래그를 넘기지 않아서**(repo grep 0건) 두 겹으로 unreachable.
    ⑷ **#96 근거 재측정 — 0.75.1 에서도 동일.** 설치 아티팩트 직독: 4분할 구성 `:3853-3866`,
    다음 emit `:3867-3878` 은 여전히 스칼라 `used` + `size` 뿐 `_meta` 없음, 이 파일의 `_claude/*`
    `_meta` 키는 여전히 셋(`sdkMessage`/`origin`/`rateLimit`)이고 **`_claude/usage` 없음**.
    `sessionUsage()`(`:6444-6452`)·`turnQuotaMeta()`(`:6476-6485`) 는 0.73.0 과 텍스트 동일.
    ACP 표면 전수 대조도 동일(sessionUpdate 리터럴 11종, agent 메서드 7종, `stopReason` 집합).
    ⑸ **readiness 재측정(§11-7 갱신, 0.70→0.73 논거 재사용 없음).** `mcpServerStatus` 호출은
    `src/acp-agent.ts` 에서 v0.73.0 **2건** / v0.75.1 **2건**으로 불변이고, 두 site 를 새 좌표
    `v0.75.1:1736`·`:1829` 에서 다시 읽었다 — 하나는 `supportsMcpOAuth` 뒤 `needs-auth` 만 훑고,
    다른 하나는 이름 하나짜리 서버를 OAuth deadline 안에서 polling 한다. 선언된 전체 MCP 를
    `newSession` 전에 막는 fence 가 아니다. 결론 유지, 근거는 새로 측정.
    ⑹ **트랙이 지정한 잠금 실행.** `check-acp-sdk-surface`(vitest **7/7 PASS** — PINS·L2 lock
    peer-resolve·L2b/L2c runtime probe가 `1.4.0`/`0.75.1`/`0.3.257`로 이동) + **`LIVE=1 ./run.sh
    smoke-acp-raw-turn-live` 2026-09-06 19:19:41 KST 실행 → PASS**
    (launch source = `package:@agentclientprotocol/claude-agent-acp`, PATH fallback 아님;
    model `claude-sonnet-5`, `protocolVersion=1`, `stopReason=end_turn`, NDJSON 65,780 bytes
    캡처, EXIT=0). 0.18.1 release-gate `--cut` 안에서 돌았다(MUST 23/0/0).
    ⑺ **기계 이동:** `package.json` 한 dependency, `pnpm-workspace.yaml` exclude 에 0.74.0/0.75.0/
    0.75.1, `pnpm-lock.yaml`, `test/acp-sdk-surface.contract.test.ts` PINS + L2 lock regex,
    `docs/acp-backend-rail.md` 지원 matrix + §11-7 + 신설 §11-8, 그리고 0.73.0 dist 줄번호
    provenance 주석 **11곳**(`check-acp-usage-accounting.ts` 6 · `acp-client.ts` 2 ·
    `backend-adapter.ts` 2 · `backend.ts` 2 · `event-mapper.ts` 2 · `smoke-acp-raw-turn-live.ts` 1).
    `AGENTS.md:189` 도 정정했다 — `check-dep-versions` 는 **pi 전용**이고 ACP 핀을 한 줄도 읽지
    않는다(`run.sh:1820-1919` 전문 독파). ACP 핀의 오라클은 `check-acp-sdk-surface` 이고 그것은
    `scripts/` 게이트가 아니라 vitest 계약 `test/acp-sdk-surface.contract.test.ts` 다.
    게이트 신설 없음(pi 쪽 ⑶ 의 한 claim 은 pi 레인 몫).
  - **2026-09-10 bump — claude-agent-acp 0.75.1 → 0.76.0 (ACP SDK 1.4.0 · claude-agent-sdk
    0.3.257 · anthropic-ai/sdk 0.100.1 유지).** #110 레인과 같은 브랜치, **다른 원인**이라 커밋을
    나눴다. 앞 범프의 논거를 재사용하지 않는다 — 성격 자체가 다르다.
    ⑴ **성격: 리팩터 한 덩어리 + opt-in 확장 하나. 우리 표면 도달 델타 0.** 선언 런타임 deps
    불변(`npm view` 실측). tarball unpackedSize 987,689 → 998,011 B, fileCount **117 → 123**;
    신규는 `dist/session-model.*` + `dist/session-effort.*` 뿐이고, 움직인 dist 는
    `acp-agent.*`(480,217→463,381) · `air-extension.*` · `clear-context-coordinator.*`,
    나머지는 바이트 동일.
    ⑵ **기능 델타는 upstream #1111 `recommendedValue` AIR 확장 하나이고 opt-in 이다.** 켜지려면
    `initialize` 의 `clientCapabilities._meta.jetbrains.air.capabilities` 가 `recommendedValue`
    를 실어야 하는데 우리는 `clientCapabilities: {}` 를 보낸다 `[읽음 backend.ts:1758]` → 모든
    분기에서 `useRecommendedValue=false`. 그 위에 얹힌 라벨 정규화 · `default` 행 · effort
    셀렉터는 **두 번째 독립 이유로도** 도달 불가: `[측정 2026-09-10]`
    `git grep -c configOptions pi-extensions/lib/acp/` = **0**, 그리고 우리는 `EFFORT_CONFIG_ID`
    를 세팅한 적이 없다(SDK 쪽 `applyFlagSettings` 의 다른 게이트).
    ⑶ **우리 유일한 model forcing wire call 은 바이트 동일.** `setSessionConfigOption` 본체
    `v0.75.1 ↔ v0.76.0` diff 빈 출력. `resolveModelPreference` 는 `session-model.ts` 로
    **이동만**(diff 는 주석/포맷). `sessionUsage()` / `turnQuotaMeta()` 본문 md5 동일.
    ⑷ **도달 모양을 가졌지만 inert 한 변화 하나.** `configuredSettings` 가 **문자열 경로**일 때의
    `readFile`+`JSON.parse` 가 `resolvedProvider` 안쪽에서 `session/new` 무조건 경로로 올라왔다.
    우리는 `settings` 를 **객체**로 넘긴다 `[읽음 tool-surface.ts:153]` → 안 걸린다. 이제
    "settings 를 경로로 넘기지 않는다" 가 계약이고, 그 문장을 그 호출부 주석에 박았다.
    ⑸ **#96 근거 재측정 — 0.76.0 에서도 동일.** `mcpServerStatus` 호출 **2건 → 2건** 불변,
    주변 200줄 바이트 동일, 영역 **+26줄 이동**. 새 좌표를 upstream 태그에서 직접 읽었다:
    `[측정 2026-09-10, v0.76.0/src/acp-agent.ts 직독, grep -n]` `:1762`(`authenticateMcpServers`
    안, `supportsMcpOAuth` 뒤 `needs-auth` 만 훑음) · `:1855`(이름 하나짜리 서버를 OAuth
    deadline 안에서 polling). 선언된 전체 MCP 를 `newSession` 전에 막는 fence 아님 — 결론 유지,
    근거는 새로 측정.
    ⑹ **트랙이 지정한 잠금 실행.** `./run.sh check-acp-sdk-surface` **vitest 7/7 PASS**
    (PINS·L2 lock regex 가 `0.76.0` 으로 이동) + **`LIVE=1 ./run.sh smoke-acp-raw-turn-live`
    2026-09-10 12:05 KST → PASS**: launch source `package:@agentclientprotocol/claude-agent-acp`
    (PATH fallback 아님), model `claude-sonnet-5`, `protocolVersion=1`, `stopReason=end_turn`,
    NDJSON **67,090 bytes** 캡처, EXIT=0. scratch PWD 에서, `PI_SESSION_ID`/`PI_AGENT_ID`/
    `CLAUDE_CONFIG_DIR` strip 후 실행.
    ⑺ **기계 이동:** `package.json` 한 dependency, `pnpm-workspace.yaml` exclude 에 `0.76.0`
    (어제 발행이라 이게 없으면 `minimumReleaseAge` 가 설치를 막는다), `pnpm-lock.yaml`,
    `test/acp-sdk-surface.contract.test.ts` PINS + 헤더 + L2 lock regex,
    `docs/acp-backend-rail.md` 지원 matrix + capability posture 2항목 신설 + §11-7 재측정,
    `tool-surface.ts` settings-객체 계약 주석 신설, 그리고 dist 줄번호 provenance 주석
    **13곳**(`check-acp-usage-accounting.ts` 6 · `acp-client.ts` 2 · `backend-adapter.ts` 2 ·
    `backend.ts` 3 — 앞 범프 기록이 2로 적었지만 실제 3 · `event-mapper.ts` 2 ·
    `smoke-acp-raw-turn-live.ts` 1; 산술 추정 없이 0.76.0 dist 를 다시 읽어 재좌표화했고,
    0.75.1 tarball 을 받아 옛 좌표의 본문과 새 좌표의 본문이 같은 코드인지 대조했다).
    게이트 신설 없음.
  - **2026-09-18 bump — claude-agent-acp 0.76.0 → 0.79.0, 세 릴리스를 한 번에 건넜다
    (ACP SDK 1.4.0 유지 · claude-agent-sdk 0.3.257 → 0.3.274 · anthropic-ai/sdk 0.100.1 유지).**
    앞 두 범프의 논거를 재사용하지 않는다. 이번엔 **BREAKING 하나 · 새 `sessionUpdate` kind 둘 ·
    우리 permission 정책의 INPUT 을 실제로 바꾸는 변화 하나**가 들어 있어서, "도달 0" 을 세 번
    각각 따로 측정해야 했다. 결론은 **코드 변경 0**, 그러나 그 0 은 상속이 아니라 측정이다.
    ⑴ **성격: upstream 기능 추가 + BREAKING 제거 한 덩어리, 우리 표면 도달 델타 0.**
    선언 런타임 deps 는 `@agentclientprotocol/sdk 1.4.0` 불변, `@anthropic-ai/claude-agent-sdk`
    0.3.257 → **0.3.274**, `zod` 이 `^4.0.0` → **`4.6.5` 정확 핀**(실측 `package.json` 직독).
    tarball unpackedSize 998,011 → **1,016,671 B**, fileCount **123 → 126**; 신규는
    `dist/diff.*` 셋뿐이고 그건 `toolUpdateFromDiffToolResponse` 가 `tools.js` 에서 **이동**한
    것이다(양쪽 export 목록 diff = 그 이름 한 줄). 바뀐 dist 는 28개, 나머지는 바이트 동일.
    claude-agent-sdk 의 peer floor 는 `>=0.93.0` 그대로라 L2 의 논거 문장이 그대로 산다
    (`node_modules/.../claude-agent-sdk/package.json` 직독).
    ⑵ **0.77.0 BREAKING 은 두 겹으로 도달하지 않는다.** `claudeCode.options.agent` 는 이제
    adapter 가 옵션 객체를 shallow-copy 한 뒤 `delete` 한다
    `[측정 2026-09-18, 0.79.0 dist/acp-agent.js:5934-5941 직독]`. 우리 `buildClaudeSessionMeta`
    는 그 키를 세팅한 적이 없고(`tool-surface.ts:145-199` 전문 독파 — literal 은
    `model`/`tools`/`settingSources`/`settings` + 선택적 `plugins`/`disallowedTools`/`extraArgs`
    가 전부), 제거된 agent-picker export 넷(`DEFAULT_AGENT_ID` · `AGENT_CONFIG_ID` ·
    `BUILTIN_AGENT_NAMES` · `discoverCustomAgents`)은 `[측정 2026-09-18]` `git grep -c` 로
    `pi-extensions/` · `test/` · `scripts/` · `mcp/` 전 범위 **0 hits**. 애초에 우리는 adapter 를
    라이브러리로 import 하지 않고 **바이너리를 spawn** 한다 — 두 번째 독립 이유.
    ⑶ **0.77.0 permission 변화는 "새 레버가 생겼다" 이지 "우리 모드가 바뀌었다" 가 아니다.**
    0.76.0 은 `allowDangerouslySkipPermissions: ALLOW_BYPASS` 를 무조건 보냈고
    `initialPermissionMode = creationOpts.permissionMode ?? resolvePermissionMode(settings…)`
    였다. 0.79.0 은
    `allowBypass = ALLOW_BYPASS && sessionMeta?.claudeCode?.options?.allowDangerouslySkipPermissions !== false`
    를 먼저 정하고 `resolvePermissionMode(…, logger, allowBypass)` 로 전부 통과시킨다
    `[측정 2026-09-18, 0.79.0 dist/acp-agent.js:5932-5933 직독]`. 우리는 그 옵션을 어디서도
    세팅하지 않으므로 `undefined !== false` → `allowBypass === ALLOW_BYPASS`, 그리고
    `ALLOW_BYPASS = !IS_ROOT || !!process.env.IS_SANDBOX` 는 두 버전 **바이트 동일**
    (`dist/permissions/modes.js` 전문 대조). overlay 가 박은
    `permissions.defaultMode: "bypassPermissions"`(`overlay.ts:122`)는 양쪽에서 같은 값으로
    풀린다 → **분신의 실효 permission mode 불변**. 달라진 건 우리가 당기지 않기로 한 레버가
    생겼다는 사실뿐이고, 그걸 선언하는 건 별도 축이다(capability posture 에 기록).
    ⑷ **0.77.0 의 system-reminder strip 은 우리 first-user-message augment 를 건드리지 않는다.**
    `INJECTED_CONTEXT_MARKERS = ["system-reminder"]` 가 local-command marker 들과 함께
    `stripMarkerTags` 에 들어갔고, `stripLocalCommandMetadata` 호출부는 정확히 둘이다
    `[측정 2026-09-18, 0.79.0 dist/acp-agent.js grep -n]`: `:4129`(메시지 본문이
    `<local-command-stdout>` 를 포함할 때만) 과 `:5061`(`session/load` transcript replay).
    둘 다 transcript 에서 **돌아오는** 텍스트를 agent→client 로 다듬는 자리다. 우리 augment 는
    첫 `session/prompt` 에서 client→agent 로 한 번 가고 다시 방출되지 않는다 —
    entwurf 는 `session/load` 를 부르는 곳이 없다 `[측정 2026-09-18]`
    (`git grep loadSession pi-extensions/lib/acp/` 는 `session-store.ts` 의 capability **타입**
    두 줄뿐, wire call 0). augment 자체도 `<system-reminder>` 태그를 쓰지 않는다(`augment.ts` 독파).
    ⑸ **0.78.0 compaction 은 새 `sessionUpdate` kind 이고, 두 겹으로 inert 다 — 이번 범프에서
    코드가 필요할 가능성이 가장 높았던 항목.** `compaction_update` · `compaction_summary_chunk`
    가 신설됐다 `[측정 2026-09-18, 양쪽 dist 전체 `sessionUpdate: "…"` 리터럴 sweep:
    0.76.0 15종 → 0.79.0 17종, 늘어난 둘이 정확히 이것]`. 첫째 게이트:
    `presentation: clientSupportsCompactionUpdates(this.clientCapabilities) ? "compaction_update"
    : "tool_call"` (`dist/acp-agent.js:1875-1879`) 이고 그 술어는
    `capabilities?.session?.compaction` 을 읽는다 — 우리는 `clientCapabilities: {}`
    (`backend.ts:1758`) 이므로 §11-8 이 이미 측정한 0.75.0 `tool_call` 표현이 그대로 온다.
    replay 경로(`:5082`)도 같은 술어가 `:4915` 에서 막는다. 둘째 게이트(독립):
    우리 mapper 의 update switch 는 `default: break` — "unknown update kinds are ignored
    (forward-compatible)" (`event-mapper.ts:311-313`, `:377-378`). AGENTS.md 의
    "explicitly map every terminal reason / unknown is an error" 는 **stopReason 축**이지
    session update 축이 아니고, `stopReason` 리터럴은 두 dist 에서 `"cancelled"` 하나로 동일
    `[측정 2026-09-18 sweep]`. **코드 불필요.**
    ⑹ **0.78.0 checkpoint file-change 보고와 AIR diff counts 는 둘 다 AIR 게이트 뒤.**
    `supportsAgentFileChangeReport` 는
    `clientSupportsAirCapability(capabilities, "agentFileChangeReport")`
    (`dist/file-change-audit.js:27-29` 직독), `air-extension.js` 의 유일한 델타는 상수
    `AIR_DIFF_STATS_KEY` 한 줄(전체 파일 diff). 0.76.0 `recommendedValue` 때와 **같은**
    `clientCapabilities: {}` 논거지만 상속하지 않고 다시 쟀다.
    ⑺ **0.79.0 의 shell permission prompt 는 우리 정책의 INPUT 에 실제로 닿고, 결정은 바꾸지
    않는다 — 이번 범프에서 유일하게 "도달 모양"을 가진 변화.** CLI 가 `defaultToNo` 를
    힌트하면 option 배열이 이제 **reject-first** 로 정렬된다
    (`dist/permissions/options.js:5-10`). `defaultToNo` 자체가 0.79.0 신설이다
    `[측정 2026-09-18]` — 0.76.0 dist 전체 `grep -rn defaultToNo` **0 hits**. 우리
    approve-all 정책은 `options.find((o) => o.kind === "allow_once" || o.kind === "allow_always")`
    로 **kind 로** 고르고 `options[0]` 는 그 find 가 실패할 때만 쓴다
    (`backend.ts:824-831`) → 순서가 뒤집혀도 결정이 뒤집히지 않는다. fallback 자체도 도달
    불가다: `dist/permissions/options/` 의 모든 builder 가 `withOptionalUpdate` /
    `withGeneratedUpdate` 를 타고 둘 다 `allowOnce()` 로 시작하며, `tools.js` 의 손수 짠
    집합들도 각각 `allow_once` 나 `allow_always` 를 하나씩 갖는다(`shared.js` + `tools.js` 직독).
    제목 변화(Bash/PowerShell 은 `humanText` 압축을 우회)는 우리가 읽지 않는 필드다.
    ⑻ **#96 근거 재측정 — 0.79.0 에서도 동일.** `mcpServerStatus` 호출 **2건 → 2건** 불변.
    새 좌표를 upstream 태그에서 직접 읽었다 `[측정 2026-09-18, v0.79.0/src/acp-agent.ts 직독,
    grep -n]`: `:1773`(`authenticateMcpServers` 안, `supportsMcpOAuth` 뒤 `needs-auth` 만 훑음) ·
    `:1866`(이름 하나짜리 서버를 OAuth deadline 안에서 polling). 주변 200줄 창은 **바이트 동일**
    (`diff v0.76.0:1662-1862 v0.79.0:1673-1873` 빈 출력), 영역 **+11줄 이동**, 파일 자체는
    10,405 → 10,329 줄로 줄었다. 선언된 전체 MCP 를 `newSession` 전에 막는 fence 아님 — 결론
    유지, 근거는 새로 측정.
    ⑼ **model forcing / accounting wire call 넷 모두 바이트 동일.**
    `[측정 2026-09-18, 양쪽 dist 에서 brace-match 추출 후 md5]`: `setSessionConfigOption`
    (4,858 B 동일) · `sessionUsage`(373 B 동일) · `turnQuotaMeta` 와 `quotaTokenCount`(md5 동일).
    `resolveModelPreference` 는 `dist/session-model.js` 에 있고 그 **파일 전체가** 바이트 동일
    (`md5 cfd031d0…` 양쪽). `settings` 를 STRING PATH 로 넘길 때의 `readFile`+`JSON.parse` 도
    여전히 무조건 `session/new` 경로 위에 있다(`dist/acp-agent.js:6010-6012`) — 그 호출부
    계약 주석의 "0.76.0 에 올라왔고 0.79.0 에도 그대로" 를 그렇게 정정했다(옛 문장을 버전만
    바꿔 놓으면 "0.79.0 에 이동했다" 는 거짓말이 된다).
    ⑽ **게이트 + LIVE 영수증.** `./run.sh check-acp-sdk-surface` **vitest 7/7 PASS** ·
    `./run.sh check-acp-usage-accounting` EXIT 0 · `pnpm check` EXIT 0(51s) ·
    `pnpm run build-bridge` + `./run.sh check-bridge-delivery` **PASS(19 assertions)**.
    LIVE 셋 모두 scratch PWD 에서 `PI_SESSION_ID`/`PI_AGENT_ID`/`CLAUDE_CONFIG_DIR` strip 후
    `claude-sonnet-5` 로 돌렸다(2026-09-18 22:4x KST):
    **`LIVE=1 ./run.sh smoke-acp-raw-turn-live` → PASS** (launch source
    `package:@agentclientprotocol/claude-agent-acp`, PATH fallback 아님; `protocolVersion=1`,
    `stopReason=end_turn`, NDJSON **63,409 bytes**, EXIT=0);
    **`LIVE=1 ./run.sh smoke-acp-provider-live` → PASS** — compaction 이 새 update kind 라서
    **event mapper 를 실제로 통과하는** 턴이 필요했고, 이게 그 축이다(pi provider →
    `streamShellAcp` → S2c mapper; nonce 확인, 진행 notice 3개 가시, textSignature JSONL
    round-trip 유지, EXIT=0);
    **`LIVE=1 ./run.sh smoke-acp-overlay-live` → PASS** — 0.77.0 이 손댄 바로 그
    `newSession` `_meta.claudeCode.options` 경로를 오버레이 아래에서 구동한다.
    ⑾ **기계 이동:** `package.json` 한 dependency, `pnpm-workspace.yaml:21` exclude 에
    `0.77.0 || 0.78.0 || 0.79.0`(0.79.0 이 어제 발행이라 이게 없으면 `minimumReleaseAge` 가
    설치를 막는다) **와 그 아래 transitive `claude-agent-sdk` 9행의 `0.3.257` → `0.3.274`**
    (`[측정 2026-09-18]` 0.3.274 는 2026-09-16 발행이라 지금은 그 행 없이도 통과하지만, 트리에
    없는 버전을 가리키는 exclude 는 다음 범프에서 조용히 죽는다 — 같은 기계의 같은 이동으로
    같이 옮겼고, `pnpm install --lockfile-only` 재해석 결과 lockfile 무변화로 확인), `pnpm-lock.yaml`
    (`zod@4.6.5` 가 새로 들어와 `@agentclientprotocol/sdk@1.4.0(zod@4.6.5)` snapshot 이 하나
    늘었다), `test/acp-sdk-surface.contract.test.ts` PINS + 헤더 + **L2 lock regex 둘**(acp 핀과
    claude-agent-sdk 핀) + L2b/L2c 런타임 assertion 의 `0.3.257` → `0.3.274`,
    `docs/acp-backend-rail.md` 지원 matrix 2행 + capability posture **7항목 신설** + §11-7 재측정,
    `tool-surface.ts` settings-객체 계약 주석의 "언제 이동했나" 정정, 그리고 dist 줄번호
    provenance 좌표 **20개**(`check-acp-usage-accounting.ts` 7 · `backend.ts` 3 ·
    `event-mapper.ts` 3 · `acp-client.ts` 2 · `backend-adapter.ts` 2 · `tool-surface.ts` 2 —
    주석 한 덩어리가 좌표를 둘씩 들기도 한다; `smoke-acp-raw-turn-live.ts` 는 버전 문자열만
    들어서 좌표 0) 을 **산술 없이** 재좌표화했다: 9개 구역 전부 0.76.0 원문을 뽑아 0.79.0 후보 좌표의 본문과
    `diff` 로 대조해 빈 출력을 확인했고(`6566-6575`→`6579-6588` · `6549-6558`→`6562-6571` ·
    `3857-3882`→`3920-3945` · `3471-3486`→`3504-3519` · `6538-6558`→`6551-6571` ·
    `4286-4293`→`4349-4356` · `3871-3882`→`3934-3945` · `6541-6547`→`6554-6560` ·
    `3853-3866`→`3916-3929`), 부수 좌표 둘(rate-limit 경로 `:4273-4281`→`:4336-4344`,
    claude-agent-sdk `sdk.d.ts:4884`@0.3.257 → `:5342`@0.3.274)도 같은 방식으로 다시 읽었다.
    게이트 신설 없음.
  - **2026-10-03 bump — claude-agent-acp 0.79.0 → 0.85.1 · ACP SDK 1.4.0 → 1.6.0 ·
    claude-agent-sdk 0.3.274 → 0.3.286 (#127, 미출하 후보 — npm 0.30.0은 여전히 0.79.0 / 1.4.0).**
    branch `fix/acp-0851-no-replay`, 구현 commit `6eccd07`(branch push). 앞 범프 논거를 상속하지
    않는다. 줄 prefix `79:`/`85:` = 각 tag의 `src/acp-agent.ts`.
    ⑴ **성격: 이번에 Entwurf가 새로 쓴 failure-policy 변경은 #1212 typed leaf 하나다.** 그 밖의
    도달 가능한 upstream 변경(permission · synthetic · teardown 등)은 rail §Capability posture에서
    분류만 했고 새 Entwurf 계약이 아니다. 0.85.1은 이번 turn의 foreground tool이 미응답인 채
    `end_turn`하면 tool마다 failed update를 보낸 뒤 prompt를 `RequestError(-32603, "Internal error:
    Claude ended the turn without returning results for tool calls: <ids>",
    {errorKind: "incomplete_tool_call"})`로 거절한다 `[src 85:4286-4340, failActive 85:4408-4427]`.
    0.79.0에서 success로 봉인되던 turn이 pi가 transient로 읽는 error가 되고, 우리는 그 세션을
    drop하므로 pi retry는 tool이 이미 돈 뒤의 cold whole-prompt replay가 된다(정적 연역, 빈도
    UNKNOWN). 대응: Claude adapter 전용 `readPromptRejection` leaf, gate `check-acp-vendor-rejection`
    (`check:contracts` 편입), mutant manifest `acp-vendor-rejection.json` 4건. 계약과 증거 경계는
    rail §Typed Claude prompt rejection이 소유한다.
    ⑵ **provenance — 축을 섞지 않는다.** upstream tag `v0.85.1` =
    `686c0c99b3b89217b74d1f5de8272e7c9ef1aab4`(clone HEAD가 아니라 `git show <tag>:` 내용),
    `src/acp-agent.ts` blob sha256 `656da6ec…f68f8b`. npm tarball(adapter · wire SDK · agent-sdk ·
    linux-x64 native, 각 old/new)의 sha512 = registry `dist.integrity`; adapter 0.85.1
    `sha512-XpBAh6m9…MsMQ==`. native: agent-sdk 0.3.286 `optionalDependencies`는 8 platform
    (linux x64/arm64 각각 glibc · musl, darwin 2, win32 2; 측정 metadata)이다. linux-arm64 resolved
    binary sha256 `0292fa22…d0f8`만 `--version` `2.1.286`으로 실행했다(model turn 0). linux-x64는
    manifest `2.1.286` · checksum = binary sha256 `fe503f65…fc73f` 정적 일치뿐 runtime은 UNRUN이고,
    나머지 6은 실행하지 않았다 — native runtime 7개 UNKNOWN. CLI version은 model/SDK 동작 증거가
    아니다.
    ⑶ **설치 closure (linux-arm64, 2026-10-03T16:20:21Z resolver metadata):** adapter 0.85.1,
    direct/child wire 1.6.0(L2c 공유 wire 계약 유지), agent-sdk 0.3.286, adapter child context의
    zod 4.6.5, diff 9.0.0(새 runtime dep), Anthropic peer 0.100.1. zod 값은 그 child context의
    것이다 — direct/root SDK와 Agent SDK peer는 다른 loader context이고, lock의 root importer는
    `@agentclientprotocol/sdk 1.6.0(zod@4.3.6)`, adapter 쪽 snapshot은 `1.6.0(zod@4.6.5)`이다. closure
    전체를 zod 한 값으로 읽지 않는다. `pnpm-workspace.yaml` `minimumReleaseAgeExclude`에
    adapter 0.85.1 · `@agentclientprotocol/sdk@1.6.0` 추가, agent-sdk/native 9행 0.3.274 → 0.3.286.
    ⑷ **재측정, 상속 아님 (source-only):** MCP — `mcpServerStatus` 호출 2건 → 2건
    (`79:1773`/`:1866` → `85:2261`/`:2354`), `startMcpAuthentication`(`79:1737` / `85:2225`) 기점
    첫 144줄이 diff 상 동일. auth handshake이지 readiness fence가 아니며 #72를 닫지 않는다.
    Accounting — `sessionUsage` · `turnQuotaMeta` · `quotaTokenCount`는 함수 본문 추출 범위에서
    byte-identical이고 dist 좌표만 이동했다(turnQuotaMeta 6562→7343, quotaTokenCount 6579→7360,
    sessionUsage 6530→7311, usage_update 네 곳 2756/3509/3941/4340 → 3324/4107/4561/4924).
    Wire SDK — AGENT_METHODS 동일, `jsonrpc.js` byte-identical, CLIENT_METHODS는 우리가 쓰지 않는
    `mcp_connect`/`mcp_disconnect`만 제거, 새 동작은 수신 메시지당 32 MiB reader 상한(client→agent
    총 payload 대비는 UNKNOWN). entry 본문 동일성은 그 추출 범위 한정이다 — 바뀐 callee
    (`runConsumer`, `createSession`, `cancelTurns`, `teardownSession`, `canUseTool`, `initialize`,
    SettingsManager)의 동일성이나 settlement 불변을 뜻하지 않는다. 도달 분류(#1165 조건부
    permission, background `getContextUsage`, #1132, #1153, #1216, #1179, `notice`, v2 env)는 rail
    §Capability posture의 0.79.0 → 0.85.1 항목.
    ⑸ **출처 주석은 재좌표화하지 않았다.** `backend.ts` · `backend-adapter.ts` · `acp-client.ts` ·
    `event-mapper.ts` · `tool-surface.ts` · `check-acp-usage-accounting.ts` ·
    `check-acp-stop-reason.ts`의 "read at 0.79.0 / sdk 1.4.0 / 0.3.274" 좌표는 그 버전에서 읽은
    역사 좌표로 남는다(앞 범프들과 다른 선택). ⑷의 동일성은 거기 적힌 범위만 재측정했고,
    agent-sdk 0.3.274 → 0.3.286 내부는 UNREAD다.
    ⑹ **증거 등급 — 서로 대체하지 않는다.** design §F와 `check-acp-vendor-rejection` fake cell
    12개(adapter 3 + pipeline 9; pi의 real retry/overflow classifier가 oracle) → 관련 MUST LIVE
    12 gate / 요청 model turn 11(정상 `end_turn` · reuse 샘플이며 이 rejection을 유발하지 않는다)
    → local qualification BODY 841/841 killed(candidate `d16f…`, `qualification.log` sha256
    `cf3e36bf…`) → frozen `check:full` rc0/643s(candidate `ea83e…`; d16f 대비 SDK contract test의
    formatter 1건만 다르며, 첫 full의 formatter rc1 원 log는 보존. BODY를 ea83e exact-SHA로
    재표기하지 않는다) → commit `6eccd07` branch push. exact-SHA CI
    ([run 37147369716](https://github.com/junghan0611/entwurf/actions/runs/37147369716))는 별도
    증거이고 결과는 #127이 운반한다. 이 항목은 CI green도 release PASS도 주장하지 않는다.
    ⑺ **UNRUN / UNKNOWN:** 실제 `incomplete_tool_call` 빈도, vendor 내부 retry 횟수, rejection 뒤
    warm reuse(H1, agent-shell 비교의 source lead일 뿐), Cortex(공유 wire SDK 1.6 위에서 미실행 —
    이 호스트에선 `smoke-acp-cortex-live`가 SKIP만 가능하므로 cut 때 absent axis로 기록), AIR-on,
    EOF-vs-rejection race, 2.1.286의 `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS` 동작, background
    `getContextUsage` latency, 다른 platform runtime, 긴 payload. 결정적 원문 좌표는
    [#127 동결 source](https://github.com/junghan0611/entwurf/issues/127#issuecomment-5969949281)와
    [target focused + MUST](https://github.com/junghan0611/entwurf/issues/127#issuecomment-5971362554).
  - **2026-10-14 bump — claude-agent-acp 0.85.1 → 0.90.0 · ACP SDK 1.6.0 → 1.8.0 ·
    claude-agent-sdk 0.3.286 → 0.3.296 (#128 CP-B1, 미출하 후보 — npm 0.36.0은 여전히 0.85.1 / 1.6.0).**
    branch `feat/128-codex-socket-ownership`, CP-A1 checkpoint `fdf8c3d` 위의 커밋 전 작업 트리. 앞 범프
    논거를 상속하지 않는다.
    ⑴ **성격: Entwurf가 새로 쓴 계약 없음 — 호환성 bump.** upstream 0.86.0 · 0.87.0 · 0.88.0 · 0.89.0 ·
    0.89.1 · 0.90.0(compare 72 commits / 185 files, GitHub API) 중 우리 v1 표면(caps `{}`, 호출 5개, handler
    4개)에 닿는 것은 cancel/turn 종료 수정과 bundled agent-sdk/CLI 갱신이다. 새 feature는 우리가 광고하지
    않는 capability나 env 뒤에 있다. 도달 분류는 rail §Capability posture의 0.85.1 → 0.90.0 항목.
    ⑵ **wire SDK는 adapter와 함께 1.8.0.** adapter 0.90.0이 `@agentclientprotocol/sdk` 1.8.0을 exact로
    의존한다(registry metadata). client만 1.6.0에 두면 `test/acp-sdk-surface.contract.test.ts` L2c 공유 wire
    계약이 깨지므로 그 분리는 택하지 않았다.
    ⑶ **설치 closure (linux-arm64, NixOS pnpm 11.20.0, `pnpm install` 1회, 2026-10-14 13:28 KST):** lock
    변경은 resolver 출력뿐이다 — adapter 0.90.0, wire 1.8.0(root `(zod@4.3.6)` · adapter child
    `(zod@4.6.7)`), agent-sdk와 native 8행 0.3.296, adapter child zod 4.6.5 → 4.6.7. Anthropic peer 0.100.1과
    MCP peer 1.29.x는 그대로다(`check-acp-sdk-surface` 7/7). `minimumReleaseAgeExclude`: adapter
    `|| 0.90.0` 추가, sdk 1.6.0 → 1.8.0, agent-sdk/native 9행 0.3.286 → 0.3.296. zod 4.6.7은 install이
    age로 거절하지 않아 넣지 않았다(측정).
    ⑷ **set-model readback 재측정, 상속 아님.** `[측정 2026-10-14 13:42 KST, 설치된 0.90.0, production
    launch/overlay seam, no-prompt probe 1회, 결과 JSON sha256 c21d4b76…]`: wire 바이트로 outbound
    initialize 1 · session/new 4 · session/set_config_option 3, prompt 0, inbound message/thought/tool/plan/usage
    update 0, protocolVersion 1. production `enforceModel`이 curated 3 id를 모두 받았고 답은 0.85.1(2026-10-12)과
    같다 — `claude-sonnet-5-5` → `sonnet`/"Sonnet 5.5", `claude-opus-5-5` → `opus`/"Opus 5.5",
    `claude-fable-5-1` → 자기 행. 그래서 `CLAUDE_SET_MODEL_ALIAS_ROWS`와 fixture는 바꾸지 않았다. 제공 행
    12 → 13(Fable 5.1이 alias `fable`로 제공, `haiku` 이름 "Haiku 5.5", `claude-haiku-4-5-20251001` 추가)은
    Entwurf 지원 범위가 아니다 — 측정한 것은 curated 3 id뿐이다. 이 측정은 production launch/overlay seam만 따랐다:
    session meta에는 model만 있었고 production `settingSources: []`(`tool-surface.ts:152`)가 빠졌으므로 완전한
    production-shape 측정이 아니다. `[측정 2026-10-14 14:53 KST, no-prompt 1회, 결과 JSON sha256 a3886ced…]` 그래서
    모든 session을 production 경로(`resolveProviderConfig` 명시적 빈 operator 입력 → `loadCarrier` →
    `buildSessionMeta` → `enrichMcpServersWithEnvelope`)로 만들어 다시 쟀다: `settingSources: []`, 기본 tools,
    inline settings, 출하 carrier. wire는 initialize 1 · session/new 3 · set_config_option 3, 응답 7, prompt 0, turn
    update 0이고 curated 3 id의 답은 그대로였다. 이것은 출하 기본값의 production shape이며 운영자 자신의 설정은
    측정하지 않았다.
    vendor 내부 auth-status(`_auth/status_update` 2건)와 context 계산 호출은 model turn이 아니며 API 호출 0을
    뜻하지 않는다. 결제 rail은 미측정.
    ⑸ **운영 관찰 두 건, 둘 다 원인 미측정.** 같은 실행에서 overlay `projects/` 항목이 `ensureOverlay` 뒤
    spawn 전 524 → child group 회수 뒤 469였다. probe는 거기서 아무것도 지우지 않았고 scratch cwd 항목도
    남기지 않았다. 55개를 누가 지웠는지, transcript였는지는 측정하지 않았고 이전 driver 버전에도 같다고
    주장하지 않는다 — 정본 보존과 닿는 잠재 위험으로 GLG 판단에 둔다. GLG는 오래된 overlay 대화를 보존하기 위한
    retention 설정 변경을 하지 않기로 결정했다(2026-10-14). 이것은 삭제나 prune 실행의 승인이 아니며, records ·
    auth · config 일반 보존 원칙도 그대로다. 또 inbound wire tap에 stream error
    1건이 기록되지 않은 단계에서 있었다(모든 요청에 응답, parse 실패 0).
    ⑹ **permission option 빌더는 byte-identical**(`permissions/` 9 파일, 두 tag의 sha256 대조). ExitPlanMode
    첫 option `exit-plan-clear-*`(allow_always)는 0.85.1부터 있던 동작이며 이 bump에서 수정하지 않는다.
    ⑺ **출처 주석은 재좌표화하지 않았다**(2026-10-03 선례). agent-sdk 0.3.286 → 0.3.296 내부는 UNREAD.
    ⑻ **증거 등급 / UNRUN.** focused deterministic gate와 위 readback뿐이다. 그중
    `check-acp-{stop-reason,usage-accounting,prompt-lifecycle,stream-hooks,session-reuse}`의 green은 fake
    semantics만 증명하고 Rule 12 격리는 증명하지 않는다 — deps에 둔 `ensureOverlay` stub을 backend가 읽지 않아
    실제 adapter가 운영 overlay를 갱신했다. "운영 overlay를 건드리는 gate 없음" 주장은 철회했고, 같은 날 다섯 gate가
    backend import 전에 HOME/XDG/pi agent dir을 sandbox로 돌리고 overlay 상수가 그 안에 있는지 assert하도록
    수선했다(`scripts/lib/acp-gate-home.ts`, paired mutant `ACP-GATE-HOME-SANDBOXED`; 영향 PARTIAL 다섯 군 45/45
    killed). production-meta 실행에서 overlay `projects/`는 469 → 469였다 — vendor가 빈 `settingSources`에서
    retention sweep을 건너뛴다는 후보와 맞지만 그 원인을 확정하지 않는다. 그 실행의 inbound tap stream error 1건은
    teardown 단계였고, 첫 실행의 단계를 소급하지 않는다. `smoke-acp-raw-turn-live`는 overlay도 session meta도 없는
    bare-vendor 형태라 production session shape가 아니다. vendor prompt turn, LIVE MUST, FULL,
    qualification BODY, exact-SHA CI는 이 항목이 주장하지 않는다. 0.86–0.90 cancel 수정의 runtime 효과,
    ambient `CLAUDE_MODEL_CONFIG`의 새 settings 병합, `/mcp` prompt 가로채기(#1218), 다른 platform native는 UNRUN.
  - **2026-10-08 bump — pi 1.0.4 → 1.1.0 (#132 0.33 후보, branch `feat/132-pi-110-herdr`; package 0.32.0 유지).**
    ⑴ **identity.** `[측정 2026-10-08]` upstream tag `v1.1.0` = `abe508e`(`7c10bd4` 뒤 53 commits),
    `experimental/` diff 0, carrier 원본 6개 blob과 LICENSE blob이 pin과 같다. `emit-pi-durable-carrier --check`가
    `abe508e`에서 rc0 — carrier 바이트와 sha256은 그대로이고 바뀐 것은 pin의 tag/commit/sdk뿐이다.
    ⑵ **closure.** production SDK는 9종(package.json = pin `sdk.members`), install fixture/workspace
    constellation은 pi-client·pi-protocol을 더한 11종. 9종 registry manifest의 edge가 source와 같고
    (`.tmp-verify/033-prep/registry-sdk-manifests.json`), pi-client {chord, pi-protocol}, pi-protocol {chord}도
    1.1.0에 그대로다. 재생성된 lock은 9종만 움직였고 integrity 9/9가 registry 값과 같다 — third-party 신규 0.
    ⑶ **floor.** host 범위 `>=1.1.0 <1.2`. `minimumReleaseAgeExclude` 11행에 `|| 1.1.0`. previous-host
    대조군은 1.0.2 → 1.0.4(직전 지원 세대가 거부되는 host), L3/L4의 실제 1.0.3 mixed/depth-3 대조군은
    다른 축이라 유지. `[측정 2026-10-08 오전, bump 직후]` 운영자 PATH pi는 1.0.4 — 범위 밖이었다(host 갱신은 GLG 몫).
    `[측정 2026-10-08 12:24–12:25 KST]` GLG의 명시적 재설치(`pnpm add -g @earendil-works/pi-coding-agent@1.1.0`) 뒤
    coordinator·Grok이 각각 `~/.local/share/pnpm/bin/pi` `pi --version` = 1.1.0을 관측했다. CLI 버전일 뿐 native admission은 아니다.
  - **2026-10-07 bump — pi 1.0.2 → 1.0.4 (#130 0.32 후보, branch `feat/130-install-surface`; SDK가 production dependency로 승격).**
    ⑴ **identity.** `[측정 2026-10-07]` `npm view @earendil-works/<m>@1.0.4 gitHead` = `7c10bd4` (9종 모두) =
    upstream tag `v1.0.4`; `cd32f77`(v1.0.2) → `v1.0.4` 51 commits, `experimental/durable/` tree 동일, overlay patch base
    blob `fcd6e523` 일치. raw metadata는 `.tmp-verify/032-implementation/opus/s0/npm/`(host-local 증거, 결정 줄은 #130).
    ⑵ **closure.** 선언에서 도출: coding-agent→{chord, pi-agent-core, pi-ai, pi-codemode, pi-mcp, pi-tui}, pi-ai→pi-telemetry,
    pi-agent-core→pi-ai, pi-durable→{chord, pi-ai} — 9 member, 10 member edge, 전부 caret `^1.0.4`. pi-durable과
    proper-lockfile은 coding-agent dep이 아니라 Entwurf가 직접 선언한다. dev/peer 이중 선언은 제거(check-dep-versions가 금지).
    ⑶ **floor.** single-source floor 규칙 그대로 → host 범위 `>=1.0.4 <1.1`; `minimumReleaseAgeExclude`에 `|| 1.0.4`와
    pi-durable 행. `[측정 2026-10-07 오전, 역사]` 당시 운영자 PATH pi(oracle 1.0.2)는 범위 밖이었다(setup이 이름으로
    non-green을 말하는 경우). `[측정 2026-10-07 저녁]` GLG가 갱신한 뒤 oracle PATH pi는 `pi --version` 1.0.4다(Grok·coordinator
    독립 측정). CLI 버전일 뿐 현재 setup·cache·native admission PASS가 아니고 setup은 다시 돌리지 않았다. ⑸ 경고와는 별개다.
    ⑷ **측정 · 수선 · UNRUN.** `[측정 2026-10-07, P1 후보(커밋 전 작업 트리) 범위 — 6e16923이나 최종 후보 증거 아님]` checkout S+H gate가 carrier + 실제 1.0.4 SDK 위에서 contact 91/91 ·
    send 19/19 · receive 21/21(host-local log `.tmp-verify/032-implementation/opus/p1b-amend/verify.log`). 그 전 측정의
    유일한 red였던 `*-OPERATOR-UNTOUCHED`는 빈 operator root를 요구한 guard 결함이었고, 실행 전후 불변(pi-durable
    record·receiver·sender marker의 이름+sha256, durable session 항목 이름)으로 수선했다. installed verifier와 독립
    oracle은 도달 가능한 SDK closure 전체를 realpath당 한 번, package name identity까지 확인한다(depth-3 대조군 L4).
    **그 P1 측정 당시 UNRUN:** native/LIVE(`smoke-pi-durable-fresh-live`, Pi ↔ pi-durable on the carrier), qualification body,
    frozen full, pnpm/Bun/SEA consumer layout. 이후 frozen b220의 별도 FULL/body/설치본/required LIVE 수용은 위 #130 receipt가 소유한다; P1 측정의 등급을 올리지 않는다. pnpm/Bun/SEA consumer layout은 여전히 미측정.
    ⑸ **알려진 host 경고(GLG D-A 수용).** Pi 0.99.1부터 있는 정적 manifest 검사가 root `dependencies`의 host-provided
    4종을 경고한다(1.0.2·1.0.4 동일 로직, 비차단). 원인은 P1의 production 승격이며 0.31 잔재가 아니다. exact SDK 사본은
    별도 native process용으로 의도된 것이고, 경고는 알려진 manifest 제약으로 문서화한다 — 모든 경로가 무해하다는 인증도,
    다른 버전 수용도 아니다. 실제 문제가 관찰되면 그 근거로 upstream에 요청한다. 분석 영수증:
    `.tmp-verify/032-implementation/opus/host-warning/`(host-local).
    ⑹ **P2 명시 native module.** `--native-module` 하나, 초기화는 TUI·runtime import 전, default export를 contact 뒤에
    참조 그대로, ingress 검사는 이름·예약 4종·contact tool 충돌뿐, identity carrier·cwd는 import 전후 비교(실수 방지,
    sandbox 아님), fresh_call 입력 불변. 증명: beside 8 QK + exact mutant 8(lane 39→47, 같은 build 선언), send gate
    `native-module` cell(S+H), pack-install 설치본 cell — `[측정 2026-10-07, P2 후보 범위]` 그 측정은 P2 커밋 전 작업 트리와
    `945f22b`(step2)의 것이며, bridge 바이트가 바뀐 `6e16923` 이후 후보의 증거가 아니다. 이후 SDK4-r2 checkout S+H는9c 범위, r4 installed-module은b220 범위로 각각 별도 측정됐고, native production 대상9c..b220 불변으로 checkout 셀을 다시 돌리지 않았다(옛 green 승격 아님). 실제
    env-loader는 릴리스 후 agent-config 소유.
  - **2026-10-05 bump — pi 1.0.0 → 1.0.2 (미출하 후보, branch `chore/pi-1.0.2-upstream`; 1.0.1은 건너뜀).**
    upstream `v1.0.0..v1.0.2`(`a13d35a..cd32f77`, 35 commits) 직독 + `npm view @…@1.0.2` 직독.
    ⑴ **우리 접촉면의 src 변화.** `pi-agent-core` src 0줄. `pi-ai` `utils/retry.ts`가 재시도 패턴에
    `model is at capacity`를 더했다 — `[측정 2026-10-05]` 같은 문구가 `isRetryableAssistantError` 1.0.0
    `false` → 1.0.2 `true`, Entwurf가 쓴 prompt-phase 실패 문구는 두 판 모두 `false`. 이 함수가
    `[QK:PROMPT-ERROR-NOT-TRANSIENT]`·`[QK:ACP-INCOMPLETE-TOOL-NO-REPLAY-*]`의 독립 oracle이고 둘 다
    1.0.2에서 green. typed rejection이 아닌 vendor 실패(`backend.ts`가 원문 + stderr tail을 그대로
    errorMessage에 싣는 경로)는 이제 capacity 문구도 pi 재시도 대상이다 — `overloaded`와 같은 부류이고
    새 Entwurf 계약은 아니다(관측). `pi-coding-agent`: `registerToolRenderer`/`ToolRenderers` 추가뿐.
    내장 MCP의 project `.pi/mcp.json` override(`command`/`url`/`type` 없는 항목)는 user-level server만
    대상이라 extension 등록인 `entwurf-bridge`에는 override 경로가 없다. 같은 이름의 완전한 항목이 등록을
    대체하는 우선순위와 도구 이름 sanitizer(`mcp__entwurf_bridge__*`)는 그대로다. `pi-tui` export 추가,
    `pi-mcp` OAuth(우리는 stdio), `pi-codemode` 출력 상한(bridge는 `direct`)은 접촉 0.
    ⑵ **패키징.** 1.0.1이 pi-coding-agent의 `npm-shrinkwrap.json`을 뺐다. 별자리는 불변(run.sh 주석의
    `npm view` 영수증). lock 변화는 `@earendil-works/*` 10종 1.0.0 → 1.0.2와 pi-ai 전용
    `@anthropic-ai/sdk` 0.124.0 → 0.129.0뿐이다(우리 `0.100.1`·claude-agent-acp 0.85.1 불변). 1.0.2는
    publish 24h 미만이라 `minimumReleaseAgeExclude` 10행에 `|| 1.0.2`를 더했다.
    ⑶ **floor.** single-source floor 규칙 그대로 → peer `>=1.0.2 <1.1`. `[측정 2026-10-05]` oracle
    호스트의 운영 pi는 `1.0.0`이라 이 후보 기준 below-floor다(setup/install-user-scope의 pi 행 FAIL,
    운영 pi를 쓰는 LIVE gate 불가). 이 lane은 운영 pi를 건드리지 않는다. 0.30.0/0.30.1 registry의 peer
    floor는 1.0.0 그대로다(`npm view @junghanacs/entwurf@0.30.1 peerDependencies`).
    ⑷ **기계 이동.** `package.json` devDep 4 + peer 3 · `pnpm-workspace.yaml` 10행 · `pnpm-lock.yaml` ·
    `run.sh` install constellation 10 + pin-leak matcher + 그 self-test fixture · mutant find/replace
    4건(`pi-floor`, `control-send-receipt`, `pack-install` ×2 — claim/QK 불변) · baseline docs의
    range/exact/prose 선언. 이 문서 0.30.0 절의 cut 당시 정책 문장은 사실을 보존한 채 range 표기만 풀어
    썼다(그대로 두면 이 스캔이 현재 선언으로 읽는다).
    ⑸ **focused 영수증(inner loop; sandbox HOME/XDG/`PI_CODING_AGENT_DIR`, identity carrier 제거, model
    turn 0).** static 7 · pi-ai oracle 소비자 ACP 12 · pi runtime 소비자 14 · 설치 consumer 2
    (`check-pack`, `check-pack-install`: 1.0.2 10핀 tree, `loader runtime: pinned pi 1.0.2`) 전부 rc=0.
    **미실행:** qualification body(mutant literal이 움직였으므로 영향 있음), full/frozen floor, LIVE 전부.
- **Standing focus — Mitsein over MCP:** plain external(non-replyable) vs garden-native meta-session
  (replyable by garden id) 구분이 agent 발화에 정직히 반영되는가. native Claude meta-session이
  external-mcp로 퇴행하거나 `wants_reply=true`를 비대칭 거절하면 버그.
- **Session continuity hygiene:** `incompatible_config`가 너무 넓음 → 축별 diff 출력 + reason taxonomy
  (`auth-profile`/`auth-epoch`/`system-prompt`/`mcp`/`transcript-missing`/`emacs-socket`/`tool-surface`).
  `emacsAgentSocket` 누락이 대표 footgun.
- **#25 bridge hygiene(OpenClaw audit lessons):** transcript pre-flight(backend jsonl verifier), session
  cache hygiene(idle timeout/LRU/max-N), single-turn lock per session.

---

## Deprecated — closed, do not reopen

- **OpenClaw track(2026-06-10 종료):** `plugins/openclaw` deprecated & unmaintained. Claude/Gemini가 ACP
  네이티브 지원 → wrapper 존재 이유 소멸. npm `@junghan0611/openclaw-pi-shell-acp@0.0.1` deprecate 마킹,
  소스 reference 동결.
  이 닫힌 트랙은 #160과 다른 것이다: #160은 래퍼가 아니라 OpenClaw Gateway 세션을 V3 record-backed
  native-push 시민으로 세우는 레일이다. 새 `plugins/openclaw`는 send 도구 하나와 읽기 전용 `/entwurf`
  주소 조회 명령(#177 O)을 갖는다. 조회는 V3 레코드를 쓰지 않고, 시민 등록은 운영자의 명시적
  `entwurf openclaw-birth`(exact allow 선언 + pinned)만이 한다.
- **Gemini CLI(2026-06-18 deprecated):** Google AI Pro/Ultra·무료 tier 대상 종료 → Antigravity CLI 이관.
  repo는 Gemini 어댑터 코드를 **호환성용 잔존**, README는 더 이상 추천 setup 경로로 제시 안 함.
- **Long-term/separate coordinates:** #11 remote SSH resume cwd(원격 entwurf identity는 의도적 fail-fast),
  #10 broader ontology RFC, #8 ACP `entwurf_v2` message visibility UX, #2 pi-first context meter, L5 long soak. 이 좌표들은
  OPEN backlog가 아니다. 현재 실행 가능한 결손으로 재현될 때만 새 이슈가 된다.

---

## Reference paths

- 본체: `~/repos/gh/entwurf/` · Consumer: `~/repos/gh/agent-config/` · NixOS: `~/repos/gh/nixos-config/`
- 미래 split 대상(#38, rename과 별개): entwurf-core(v2 interface)를 ACP plugin에서 떼어낸 별 repo
