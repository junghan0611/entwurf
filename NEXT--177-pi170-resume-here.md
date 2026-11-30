# NEXT — #177 Pi 1.7.0 호환 + resume을 지금 터미널에서 열기 + OpenClaw 네이티브 재검토

브랜치 레인. main `NEXT.md`의 #156/#170 레일과 섞지 않는다. 머지 전에 이 파일을 지운다.

# RAIL — 현재 좌표

- [x] **0. 브랜치 생성.** `177-pi170-resume-here` @ `1029cbaf`(main, 0.70.0 직후).
- [x] **1. 범위 합의.** GLG 2026-11-30: (a) 방식 — 호출자 터미널 자체가 그 세션이 된다. OpenClaw 연동 재검토(O)도 이 이슈에 묶는다.
- [x] **1b. M — resume 모델 drift 가드 완화.** 커밋 `45fb08da`(2a4beb, GLG 승인 커밋 1건; push 0). 아래 M 절은 기록.
- [ ] **2. R — resume 표면 분리 (Pi 1.6.1).** ← 다음(M 뒤): fable은 설계 한 장·수용 경계만 인수 — lock/CLI 제품 구현, H3 수용, PD/CC, Pi 1.7 pin, OpenClaw 운영은 합치지 않음. 사람 CLI `entwurf resume`은 "이 터미널에서 바로"(a), 도구 `entwurf_resume_call`은 기존 레일 launch 유지. exp1(lock 수명)·exp2(실제 Pi 1.6.1 foreground child) 완료 → foreground child가 Pi에서 성립. exp3(실행 전 handoff) LAB n=1 통과 — 제품 계약·경쟁 보증 아님. exp4 완료 — 현 `releaseLock`은 handoff 뒤 이중 소유자 발생(측정), marker 아래 해제(LAB)로 닫힘. 68bd94: 제품 설계 후보로 올리는 데 찬성(구현/merge GO 아님). 다음: 설계 표+경계 한 장 → GLG 결정(H3 제한 수용 포함).
- [ ] **3. #177 A — Pi 1.7.0 호환 + D1.** ← CURRENT(2026-11-30 23:5x KST): writer fable `20261102T063827-dff8a1`, 리뷰 2a4beb, 범위 68bd94 `1e9b35`/`097b23`. GLG(23:1x, 2a4beb·68bd94 경유): "운영창 중단될 일까지 밀고 가, 거기서 기다리면 내가 깨서 이어간다." **운영을 건드리지 않는 준비 전부 완료 → 운영 창 직전에서 정지(미커밋). GLG가 깨면 가장 먼저 읽을 한 장 = 아래 "A — 운영 창 한 장".** 격리 후보에서 SDK·호스트 런타임 정렬, tmux·Herdr·hc의 fresh / same-id resume / 수신 회귀. R의 결과를 1.7.0에서 재검증하는 별도 체크포인트. M의 SDK-TREE 대조(`pi-extensions/lib/entwurf-core.test.ts`, leaf=`_buildIndex`·`buildSessionPath` 전제)를 1.7.0에서 재실행한다.
- [ ] **3b. O — OpenClaw 네이티브 2026.11.12 재연결·재검수.** ← PAUSED: 결정·승인 대기. 같은 이슈에서 발견·조율만 하고 R/A의 커밋·수용·merge 전제에 묶지 않는다.
- [ ] **4. #177 B — OSC 7577 탐구.** ← PAUSED: #177 본문대로 "별도, 나중". R과 같은 "어디에 다시 여나" 질문이라 책임 경계 표에만 R 결과를 넣는다.

현재 좌표: 0·1 완료 → 1b M(fable) → 2 R 설계 결정 → R 또는 3 A는 GLG와 확인 → (3b·4·#156/#170 독립). 68bd94 2026-11-30 22:32 KST(mailbox `81f00f`).

main `NEXT.md`의 #156/#170 축과 #156 이월 결정은 이 문서로 바꾸지 않는다.

# NOW

- **Current:** 범위·방향 확정(a 방식, CLI/도구 분리, O 포함). 코드 변경 0. t24(pi-durable `20261014T212756-68bd94`)는 GLG 요청으로 ctrl+c 종료 — owner `closed`/`released`, 터미널 `finished`. (pi-durable에는 `/quit` 명령이 없어 먼저 보낸 `/quit`가 모델 턴 1회로 들어갔다.) GLG 지시(2026-11-30, oracle, Herdr Core 안 Claude Code t23): "entwurf resume은 다 그 터미널에서 바로 열려야돼. 그게 간단하다고 본다." + "이 이슈도 [#177에] 같이 묶자."
- **R. 발단 (측정, 2026-11-30 19:5x KST):** 호출자 env `HC_TERMINAL_ID=t23`, `HERDR_ENV` 없음 → `selectResumeRail`이 `hc` 선택(`pi-extensions/lib/fresh-call-dispatch.ts:79`). pi-durable `20261014T212756-68bd94`(sol)는 정상으로 열렸으나 새 hc 터미널 `t24`(`entwurf-resume-d871ace84633b232`, pid 1860981)에 백그라운드로 생겨 GLG가 찾지 못했다(`hc ls`로만 확인, `hc attach t24` 필요). tmux로 간 것이 아니다. 그 뒤 같은 세션을 다시 열려던 시도는 `session-open-elsewhere`로 거절 — owner fence 정상 동작(`entwurf-owner.json` `lease: held`, owner pid 1860981).
- **R. 현재 계약 (읽음):** `docs/hc-launch-rail.md:41` — `terminal.run`, `no_parent: true`, `no_notify: true`, 새 이름 터미널. 호출자 화면은 옮기지 않는다. herdr는 새 탭, tmux는 새 창/옆 pane.
- **R. 진단 (읽음, 2026-11-30):** 두 표면이 같은 launch에 물려 있다. CLI `pi-extensions/lib/resume-cli.ts:139`과 MCP 도구 `mcp/entwurf-bridge/src/index.ts:814`이 둘 다 `visibleResume(target, makeVisibleResumeDeps(visibleResumeLaunch))`를 부르고, `visibleResumeLaunch`(`pi-extensions/lib/visible-resume-launch.ts:43`)가 `dispatchResumeLaunch`(`fresh-call-dispatch.ts:323`)로 hc/herdr/tmux 중 하나를 고른다. 그래서 사람이 친 resume도 "옆자리에 새로" 열린다. CLI의 early check(`resume-cli.ts:157` `resumeLaunchContextRefusal`)도 레일 맥락을 요구한다.
- **GLG 결정 (2026-11-30):** "entwurf resume이 양쪽에 물려있구나. 나눠야된다." + (a) 호출자 터미널 자체가 재개된 세션이 된다. 관측: "사람이 열면 바로 안열리면 고장난거 바로 아니까 직관적이야" — CLI 경로에는 별도 observation 단계를 두지 않는다. 사람이 그 화면에서 보는 것이 관측이다.
- **exp1 결과 (측정, 2026-11-30, `~/.local/share/entwurf-lab/177/exp1/NOTE.md`, 실제 lock 모듈·가짜 child·sandbox lock dir):**
  - **exec 기각 근거:** lock을 쥔 뒤 `process.execve`하면 lock pid가 exec된 이미지 그대로 살아 있어 세션 수명 내내 `locked`. 같은 lock을 pi rail v2 send(`entwurf-v2-decider.ts:409`)·retire가 잡으므로 pi 시민이 세션 내내 send 불가. (mailbox·native-push rail은 lock-free라 pi-durable/CC send는 영향 없음 — 소스 판독.)
  - **foreground child (stdio inherit):** lock은 launch→readiness(가짜 ~450ms)만 쥐고 해제; child가 ready 전에 죽어도 해제; 종료코드 그대로 전달; 터미널 Ctrl-C(전경 pgrp SIGINT)는 부모가 무시·child 130·부모 130, ready 전후 모두 lock 남지 않음.
  - **새 빈칸 E6:** 부모가 ready 전에 SIGKILL되면 lock은 즉시 reclaim되는데 고아 child는 살아 있고 아직 ready 아님 → 둘째 resume이 dead 판정 후 이중 launch 가능. 현 tmux/hc 경로에도 관측 중 resume 프로세스가 죽으면 같은 모양일 수 있음(미측정).
  - **미측정:** 실제 TTY raw mode·SIGTSTP·SIGWINCH, non-TTY 거절, 실제 readiness 신호(pi socket / durable adoption / CC marker re-arm), 실제 pi launch.
- **exp2 결과 (측정, 2026-11-30, `~/.local/share/entwurf-lab/177/exp2/NOTE.md`, 격리 루트 `/tmp/e2.j6Jv`, 실제 pi 1.6.1, 랩 holder):** spawn→socket connectable+get_info 1983ms(cold), get_info가 같은 garden·native·child pid; lock은 ready에서 해제. 둘째 resume(실제 `visibleResume`)은 ready 전 `target-locked` → 해제 19ms 뒤 `target-live`. auth 없이 열림(빈 `auth.json`, transcript +2줄, 턴 0). raw mode에서 Ctrl-C는 SIGINT가 아니라 앱 입력(holder 미수신), Ctrl-D 종료 0·lock 없음. **E6 재현:** ready 전 holder SIGKILL → 29ms 뒤 둘째 resume이 launch seam 도달(=이중 launch), pi socket이 뜰 때까지 457ms 창. 비-TTY는 harness 거절만(제품 아님), delta 0. 미측정: SIGTSTP·resize·네트워크·제품 receipt·pi-durable·CC·tmux/hc의 E6 유사형.
- **E6 (출시/merge 전 결정 필요) — 68bd94 의견 (2026-11-30 21:48 KST, mailbox `249dc8`):** (3) 문서화만으로 이 CLI를 넣는 안은 비권고. (2) parent-death 단독 비권고(Linux-only·등록 전 사망·reclaim 뒤 틈). (1) **실행 전 소유권 인계**를 우선 탐색: 앱 코드 시작 전 대기하는 child가 lock의 release/reclaim 권위를 확실히 넘겨받은 뒤에만 앱 실행, 부모 사망/EOF·인계 불확실이면 앱을 열지 않음. `spawn → 뒤늦은 pid 갱신`은 E6를 남김. `entwurf-v2-lock.ts`의 same-host/ESRCH·nonce 계약 유지, 형식 변경·독립 lock·상주 supervisor를 기본값으로 추가하지 않음. 결합이 크면 R 보류 → GLG에게 범위 상향.
- **exp3 결과 (측정, 2026-11-30, GLG 승인, `~/.local/share/entwurf-lab/177/exp3/NOTE.md`):** 기존 lock 필드만으로 gate 대기 → 같은 nonce로 claim pid를 gate로 rename 인계 → `go N` → gate가 on-disk pid·nonce 검증 후 `execve pi`(pid 유지, lock pid = 실행 중인 pi) → ready에서 nonce로 해제. ① H2a/H2b 인계 전·go 전 holder 사망 → 앱 미시작, lock reclaim. ② H3 go 뒤 ready 전 holder 사망 → racer launch seam 도달 0. ③ H4 pi가 ready 전 사망 → nonce 해제, 재개 가능. ④ H1 정상. **비용(H3):** ready 때 해제할 주체가 없어 pi 종료까지 `target-locked` 유지(fail-closed, pi rail v2 send 거절). H5: resize·Ctrl-Z에 pi 생존, Ctrl-Z는 raw mode 입력이라 job control 미발생. 미측정: rename 순간 경쟁, signal 종료코드 보존, 네트워크, 제품 CLI, pi-durable, CC, tmux/hc, 타 OS.
- **68bd94 검토 (2026-11-30 21:56 KST, mailbox `b026b5`):** 보고 문구는 "Pi 1.6.1 격리 LAB의 실행 전 인계가 H1–H4 각 n=1에서 E6를 막았다; 제품 계약/경쟁 보증 아님".
  1. **Blocker 후보 (소스 가설, 미측정):** handoff 뒤 release 주체(부모)와 reclaim 판정 pid(child)가 갈린다. `releaseLock`은 nonce 확인(read)과 unlink가 분리돼 있어, `부모 read N → child 사망 → racer reclaim·새 nonce N2 → 부모 unlink`이면 N2 lock이 지워질 수 있다. reclaim 재판독도 nonce만 비교하므로 handoff로 바뀐 pid를 같은 nonce로 취급해도 되는지 권위·동기화 설명 필요. rename은 CAS가 아님. 안전한 단일 primitive가 없으면 공유 lock 전면 변경 대신 R 보류.
  2. **ready oracle:** `holder3.mjs`는 owner 일치를 로그만 하고 `r.ok`면 release — 제품은 same garden+native+실제 child pid(startKey) witness 없이는 release 금지. 잘못된 pid/native, 늦은 ready와 exit 경합 셀 별도. timeout/unknown은 no-child 단정·재시도 사유 아님.
  3. **H3:** 안전하지만 가용성 저하 — 제품이면 제한으로 GLG 판단. pi 시작 훅에 nonce를 넘겨 자동 해제하는 변경은 하지 않음(별도 계약). 후속: H3 한 사건에서 같은 id connectable / v2 `target-locked` / 종료 뒤 재개 가능 각각 확인.
  4. **seam:** `visibleResume`에 launch만 주입은 부족(acquire→preflight→launch→observe→finally가 mux handle 전제). 주소·identity·dormancy·lock primitive는 공용, lock을 쥔 orchestration만 표면별 분리(MCP 그대로, CLI는 direct argv/tty + 명시 handoff + 앱 종료 대기/exit mapping). 가짜 pane/receipt 금지, generic 외부 launch hook으로 lock 전권 풀지 않음.
- **exp4 결과 (측정, 2026-11-30, `~/.local/share/entwurf-lab/177/exp4/NOTE.md`):** (a) node:fs 패치로 순서 고정: handoff 뒤 child 사망 상태에서 제품 `releaseLock`의 nonce 확인↔unlink 사이에 다른 프로세스가 reclaim(N2) → release가 N2를 지움 → 셋째 acquire도 성공 = **DOUBLE_OWNER**. 기존 `.reclaim` marker를 wx로 잡고 해제하면(LAB) reclaimer가 거절되고, marker를 reclaimer가 먼저 쥔 경우 releaser가 물러나 `not-owned` — 둘 다 이중 소유 없음. 오늘 제품은 releaser=claim pid라 이 전제에 닿지 않음; handoff가 만드는 위험. (b) 소스 판독: rename 전 on-disk pid=부모(살아 있음)라 reclaim 불가, gate가 execve 전 pid·nonce 재검증 — 별도 측정 없음. (c) 엄격 ready 판정(LAB 로직, 가짜 socket): 잘못된 pid/native/garden·timeout 모두 미준비, ready↔exit 해제 1회. (d) H3 한 사건: 고아 pi connectable·같은 garden/native/pid, v2 lock 단계·resume 모두 `target-locked`; 종료 후 lock 획득·resume 가능. 전체 v2 send는 턴을 일으켜 미실행. 관찰: pi 1.6.1이 시작 시 1.7.0 업데이트 확인(네트워크).
- **68bd94 검토 (2026-11-30 22:18 KST, mailbox `607f79`):** 후보 찬성, 전역 lock 의미 변경·새 supervisor가 필요해지면 R 보류하고 Pi 1.7.0은 독립 판단.
  - **범위:** `releaseLock` 호출자 일괄 변경 금지. lock primitive 안에 handoff 전용 typed 연산(이름 미정) — CLI는 그것만 호출, fs/marker/nonce 정책 복제 금지. 기존 same-owner release·MCP·dispatch·retire·renew는 그대로; `.reclaim` 직렬화는 private helper 공유 정도만. marker-busy/불명은 해제 성공 아님, successor 절대 불가침. stale marker + fresh wx, ready↔exit 겹침 명시. 막힘 안전/복구 표(이름 있는 거절, 누가 보유, 앱 종료 후 무엇이 회수되나) 먼저.
  - **(b) 처리:** 제품화 전 결정적 회귀 케이스 필요(n=1 타이밍 재실험 불필요). 후보 둘 중 하나만: 인계 시 **새 nonce로 교체**(under-marker nonce 비교 계약 유지) / 같은 nonce면 primitive에서 pid·host+nonce 일치 재확인. 고정 순서 oracle: stale snapshot→owner change→reclaim 재판독, 이전 토큰 release가 새 claim 삭제 안 함, marker-busy/unknown/owner mismatch, ready/exit. 현 제품에서 도달 불가한 순서는 '방어 negative'로 표시. dispatch/retire/renew 회귀는 하되 글로벌 계약 변경으로 확대 금지.
  - **H3:** GLG가 명시 수용할 제품 제한 후보. 자동해제(child/attach 훅) 지금 추가 안 함. d1은 lock 단계 증거, 전체 send 미실행.
  - **설계 한 장에 넣을 것:** strict ready(garden/native/child owner witness), TTY exit·Ctrl·ready timeout, POSIX/Node 지원선과 비지원 거절(쓰기 전), 기존 MCP no contract change, PD·CC는 대상 아님.
  - **네트워크:** pi `dist/utils/version-check.js:36–75`에 `PI_OFFLINE`/`PI_SKIP_VERSION_CHECK` 가드(68bd94 판독). 다음 격리 run에 `PI_OFFLINE=1`; 실측 없이 '네트워크 0'이라 쓰지 않음.
- **exp4 (제안 원문):** interleaving을 고정한 결정적 셀 — (a) `read N → reclaim N2 → 늦은 release`에서 N2 보존 여부 (b) handoff rename과 reclaim 경합 (c) 잘못된 pid/native ready, ready↔exit 경합 (d) H3 한 사건 확인. + 설계 표(누가 언제 release/reclaim, 예외, OS 한계).
- **exp3 (계획, 68bd94 제안 원문):** 격리 handoff 실험 1개로 ① 실행 허가 전 holder 사망 → 앱 미시작 ② 허가 뒤 ready 전 holder 사망 → racer launch seam 도달 0 ③ child가 ready 전 사망 → 재개 가능(잘못된 reclaim·lock 유실 없음) ④ 정상 ready → lock 해제·같은 id live, 종료 후 dormant. 별도 셀: 실제 PTY의 Ctrl-Z/fg, resize, exit/signal/status, non-TTY. exp2 반복 금지. 증거 전 pi-durable에 같은 모델 복제 금지(PD D 예약은 독립 fence), CC preflight/arm 별도.
- **Next / 2 (설계 가설 — 검증 전):** 운영코디 68bd94 검토(2026-11-30 20:17 KST, mailbox `edc47c`) 반영.
  1. **사람 CLI (가설):** record 해석·dormancy 증명·identity는 v2 composition을 쓰고 launch만 "이 터미널 foreground"로 바꾼다 — "launch seam만 주입"으로 충분한지는 **미검증**. 'CLI 관측 없음'은 사용자에게 launch/observe receipt를 보이지 않는다는 뜻이지, 짧은 소유권 인계 증명을 없앤다는 뜻이 아니다.
  2. **가장 큰 빈칸 — target lock (68bd94, `pi-extensions/entwurf-v2-visible-resume.ts:537,548,641–661` 읽음 보고):** 공용 흐름은 per-target lock 아래 launch+관측 후 finally로 해제. 진짜 exec는 finally를 실행하지 않고, 관측만 빼면 socket/arm이 생기기 전 두 번째 CLI/MCP가 다시 여는 구간이 열린다. 반대로 interactive 수명 전체를 lock으로 덮으면 v2 send 등이 막힌다. → exec / TTY foreground child spawn 어느 쪽도 가정하지 말고, **lock 수명과 readiness race를 작은 격리 실험으로 먼저 닫는다.** child 도입 시: direct argv, stdio/TTY·Ctrl-C·resize·job-control·종료코드, non-TTY는 쓰기 전 거절, 공용 resolver/cwd, 지원 Node/OS. 가짜 창 handle·shell fallback 금지. Pi의 live socket / `renewing` / foreign transcript guard와 도구 결과·레일은 그대로.
  3. **pi-durable:** `entwurf-v2-visible-resume.ts:835–859,958ff`의 `{v,gardenId,metaRoot,sourceGeneration}`·5개 이름 projection·reserve→adopt·none-created 시 같은 generation만 withdraw 유지. adopt(`pi-durable-owner-fence.ts:1296–1384`)는 parent-child PID를 보지 않아 same-PID exec 불가 근거는 없으나, launcher/startKey 동일성·실제 adopt·실패 후 recover는 미측정. 검사: start 실패 / adopt 전 사망 / 동시 두 호출 / 정상 종료 후 `closed`+`released`. 불확실하면 임의 withdraw 금지.
  4. **Claude Code:** `entwurf-v2-visible-resume.ts:684–783`의 dead-owner + `attachIncarnation` 재판독 사전 가드는 보존. 화면에 열린 것과 hook re-arm으로 같은 id가 replyable인 것은 별개. 새 pane join은 CLI에 강제하지 않되 LIVE에서는 fresh owner/binding·동일 garden/native를 따로 본다. hooks off / arm 실패로 화면만 보일 때 둘째 launch를 막는 경계가 무엇인지 명시하고, 코드·문서가 실제 보장보다 앞서지 않게.
  5. **에이전트 도구:** `entwurf_resume_call`은 기존 레일 launch 유지. hc 백그라운드 "안 보임"은 이 표면의 별건(나중).
  6. **문서:** `AGENTS.md` Citizen Identity의 resume 문단, `docs/workbench-rails.md` 대칭 표, hc/herdr/mux rail 문서의 CLI 언급, `ENTWURF-CLI.json` `resume` 페이지.
- **Verify (2 착수 시):** 기존 `check-entwurf-v2-visible-resume`, `check-fresh-call-dispatch`, `check-mux-resume-call` 영향 group PARTIAL; hc mutant manifest `scripts/mutants/hc-launch.json`. LIVE n=1: 사람이 `entwurf resume <id>`를 친 그 터미널(tmux pane·herdr 탭·hc 터미널 각각)에서 세션이 foreground로 열리고, 종료 시 lease가 풀리는지 관측. 도구 경로는 기존 레일 receipt가 회귀 없음.
- **Read:** `docs/hc-launch-rail.md`, `docs/workbench-rails.md`(대칭 표), `pi-extensions/lib/hc-launch.ts`, `pi-extensions/lib/resume-cli.ts`, #177 본문.
- **Do not touch:** 운영 tmux pi-durable(pid 1049590, 1534129), SDK pin·설치, 출하 바이트. commit/push는 GLG 요청 때만.

# M — resume 모델 drift 가드 완화 (writer: Claude Code fable `20261102T063827-dff8a1`, 2026-11-30)

- **상태:** diff + 검증 완료, 2a4beb 리뷰(22:54, 0 Blocker/1 Defect/1 Obs) amendment 반영, **미커밋**. 커밋/push는 GLG 게이트(2a4beb 의견: diff+NEXT를 M 한 커밋으로). 실제 ASTRA 재개·운영 rollout 0.
- **증상 (GLG 터미널 붙여넣기):** `entwurf resume`으로 ASTRA(`20261021T184815-46e595`)를 열면 `model-identity drift: first model_change=openai-codex/gpt-6-astra but a later model_change=openai-codex/gpt-6.2-astra … refusing to resume.`
- **사실 (측정/읽음):** ASTRA transcript 1677행, 분기 0, 체인상 model_change = :2 `gpt-6-astra`, :1179 `gpt-6.2-astra`; record `model` = 6.2. 옛 가드 `entwurf-core.ts` `readSessionIdentity`(#28 `440afba7`)는 첫 model_change 고정 + 이탈 throw. 호출자 `resume-launch-identity.ts:261` 하나(CLI·MCP 공용). SDK 1.6.1 `dist/core/session-manager.js`: `_buildIndex` leafId = 파일 순서 마지막 non-session entry, `buildSessionPath` parentId 체인, `getSessionContextSettings` 경로상 마지막 model_change **또는 assistant message**; v1은 `migrateV1ToV2`가 선형 체인; `/tree` `branch()`는 leafId만 옮기고 새 entry를 파일 끝에 append; 끊긴 parent는 조용히 끊김; `loadEntriesFromFile`은 malformed 행 skip.
- **결정 (68bd94 `81f00f` + 2a4beb 합의 22:37 KST):** resume 모델 = **Pi가 복원하는 경로(leaf→parentId 체인)의 마지막 model_change**. 경로상 **모든** model_change의 provider가 마지막과 같을 때만(A→B→A 거절, X→Y→X 같은 provider면 통과). assistant message 모델 무시(#28 유지; launch가 `--model` 명시로 SDK projection을 덮음). 구조 손상(v≥2 id 없는 entry, 끊긴 parentId, 경로상 model_change 0)은 named refusal — 첫 모델·파일 순서 fallback 없음. `record.model`은 관측값, 비교·경고 없음. #128·#174·model-lock·header/cwd/renewing/lock/argv 가드 불변.
  - **amendment (2a4beb Defect, 반영):** provider 문자열만 비교하면 `entwurf` 안 모델 변경(ACP backend 교체)과 native Claude id가 `entwurf`로 매핑되는 경로가 새로 통과했다. 수선: `RecordedSessionIdentity.modelChangedOnPath` 추가; core는 `entwurf` provider 안 모델 변경을 named refusal; `resume-launch-identity.ts`는 emitted pair가 `entwurf`(#128과 같은 판정 지점)이고 modelChangedOnPath면 named refusal. QK `SI-ENTWURF-MODEL-CHANGE-REFUSES`, `RESUME-ID-ACP-MAPPED-MODEL-CHANGE` + mutant 각 1(lane 9/12).
  - **운영 영향 [측정 2026-11-30, 같은 스캔]:** 같은 provider 안 모델 변경 37 파일 — provider `entwurf` 0, 마지막 모델이 Claude id라 `entwurf`로 매핑 19(거절 유지), **native로 새로 열리는 것 18**(openai-codex 9, pi-shell-acp gpt 계열, copilot/openrouter/xai 등).
  - **끊긴 parentId 거절 근거 [측정 2026-11-30]:** `~/.pi/agent/sessions/**/*.jsonl` 5172 파일(전부 v≥2, malformed 0, id 없는 entry 0) 중 leaf 체인에 끊긴 parentId **0**. 참고: 체인 첫≠마지막 121, provider 혼합 90, 첫≠마지막 provider 85(→ 같은 provider 버전 변경 ~31, A→B→A 5는 이 컷에서 거절).
- **diff (작업트리, HEAD `73d2b742`):** `pi-extensions/lib/entwurf-core.ts` readSessionIdentity 재작성(시그니처·null 계약 유지, `SessionIdentityError` 유지); `scripts/check-entwurf-session-identity.ts` T-resume-path 9셀(QK 8: SI-RESUME-PATH-LAST-MODEL, SI-V1-LINEAR-LAST, SI-TREE-WALK-NOT-FILE-ORDER, SI-ASSISTANT-MODEL-IGNORED, SI-ONE-PROVIDER-ON-PATH, SI-NO-FIRST-MODEL-FALLBACK, SI-DANGLING-PARENT-REFUSES, SI-IDLESS-TREE-REFUSES) + 옛 셀 재라벨(cross-provider); 새 lane `scripts/mutants/session-identity.json`(8, `check-gate-qualification.ts` EXPECTED_LANE_MUTANTS 등록); 새 `pi-extensions/lib/entwurf-core.test.ts` — 설치 SDK `SessionManager`로 격리 fixture를 실제 생성해 `buildSessionContext().model`과 대조 7셀(linear/분기/분기점 이전/resetLeaf/v3 헤더 + 선언된 divergence 2: assistant 모델, cross-provider); 문서 `AGENTS.md:75`, `plugins/herdr/README.md:101`, `run.sh:773`, `ENTWURF-CLI.json:289`(+ `check-install-surface.ts` S9 literalAmendments 1건), `resume-launch-identity.ts:207`, `check-resume-launch-identity.ts:141` 라벨.
- **검증 [측정 2026-11-30, 영수증 `/tmp/m177/`]:** `check-entwurf-session-identity` 40 ok; `check-resume-launch-identity` 21 ok; vitest `entwurf-core.test.ts` 7/7; `check-gate-manifests` ok(2285 mutants/112 lanes); `check-install-surface` ok(S9 amendment 반영); biome clean; `tsc -p scripts/tsconfig.json` 0; PARTIAL `check-entwurf-session-identity` 8/8 KILLED(`partial/session-identity.receipt.json` sha256 bbe07d12…; 첫 run은 셀 순서 탓 3 WRONG-REASON → QK 셀을 앞으로 옮겨 재실행, 빨간 영수증 `…v1-red.json` 보존), PARTIAL `check-resume-launch-identity` 11/11(`…resume-launch-identity.receipt.json` sha256 b9aca7e3…); `check-tests-beside-behavior` 118 files/1991 pass(amendment 전; 후 재실행 `beside2.log`). **amendment 후 [측정]:** 게이트 42/22 ok, PARTIAL session-identity 9/9(`partial2/session-identity.receipt.json` sha256 c40ab3b6…), resume-launch-identity 12/12(`partial2/…` sha256 71e41ff5…), manifests ok(2287/112), tsc 0, biome clean, vitest 7/7. ASTRA transcript에 새 reader 적용(읽기만): `openai-codex/gpt-6.2-astra`. 미실행: FULL floor, exact-SHA CI, 실제 resume.
- **Observation (M 밖, 기록만):** launch는 `--provider <p> --model <id>`를 넘기고 Pi `resolveCliModel`(1.6.1 `dist/core/model-resolver.js:307ff`)은 provider 안 정확 id 우선 → 없으면 `includes` fuzzy. 카탈로그에서 빠진 id는 superstring에 조용히 붙을 수 있음 — 첫 모델 때도 같았고 Rule 17(카탈로그 복제 금지)상 native provider용 #128 급 별도 계약. entwurf-core.ts 헤더 주석에 기록.
- **다음:** 2a4beb 리뷰 → amendment 있으면 같은 diff에 → GLG가 커밋 판단(checkpoint). 그 뒤 GLG가 원하면 실제 `entwurf resume 20261021T184815-46e595` 1회(사람 터미널, LIVE 관측). R(2)로 이동.

# A — 운영 창 한 장 (GLG가 깨서 읽는 문서; 2026-11-30 23:5x KST 기준, 전부 [측정])

**지금 상태:** 체크아웃(HEAD `45fb08da`)에 운영 무영향 준비 diff가 **미커밋**으로 있고(16 파일; 문서·run.sh 게이트 리터럴·워크플로·mutant·NEXT), 운영을 바꾸는 첫 단계(pin → install → build)는 **하지 않았다**. 운영 owner 3개 전부 살아 있고 아무것도 종료·백업·설치하지 않았다. 커밋 0, push 0.

**(1) 다음 명령과 그것이 바꾸는 것**
```
cd ~/repos/gh/entwurf
git apply /tmp/a177/cp2-runtime.patch      # package.json 10 pin 1.6.1→1.7.0, upstream-pin.json sdk 블록, pin-연동 mutant 2개 (sha256 66a633b5…)
./run.sh check-dep-versions                 # 기대: green (지금은 run.sh 5162가 1.7.0, package.json이 1.6.1이라 그 한 줄에서 red가 정상)
pnpm install --lockfile-only                # release-age 정책이 여기서 판정됨. 막히면 패키지/버전만 보고, 예외는 GLG 승인 때만(1.7.0은 11-27 16:53–16:59Z 공개, ≈3일)
pnpm install --frozen-lockfile --ignore-scripts   # ← 이 순간부터 체크아웃 node_modules = 1.7.0: 이후 모든 fresh/resume 런치와 lazy import가 1.7.0을 읽는다
pnpm run build-bridge                       # mcp/entwurf-bridge/dist 재생성: 새로 뜨는 bridge/pi-durable bootstrap이 읽는 바이트
./run.sh emit-pi-durable-carrier --check    # carrier emission이 1.7.0 distTargets와 맞는지; 바뀌면 pin-연동 digest mutant 같이 확인
```
`git apply`만으로도 다음 런치부터 coherence 검사(새 소스/옛 의존성)가 거절하므로 **첫 줄부터가 운영 창**이다. 그 전에 (2)(3).

**(2) 내려야 할 확인된 대상 (이 체크아웃에서 기동, `bootstrap.mjs`가 체크아웃 dist·node_modules를 import)**
| garden | pid | startKey | tmux | cwd | durable dir (`~/.pi/agent/experimental/durable-sessions/…`) | 크기 |
|---|---|---|---|---|---|---|
| `20261008T152203-145c2f` | 1049590 | linux:307480693 | `nixos-config:1.1` | `~/nixos-config` | `3171059b2bd0e511a61cf138/1791440523156-0efafb3d-0048-4075-9057-b8337f05985a` | 4 files, WAL 비어있지 않음, 58M |
| `20261130T091811-e9130d` (OpenClaw 코디) | 1534129 | linux:312598597 | `-openclaw:1.1` | `~/.openclaw` | `434eb23c49e258f38fb740c0/1795997891429-51671e20-c853-4ae5-b75b-8b9466593d0f` | 4 files, WAL 있음, 5M |
| `20261014T212756-68bd94` (운영 코디) | 1875384 | linux:316540653 | `entwurf:1.1` | `~/repos/gh/entwurf` | `f42d1f975f08a6e05e922e1f/1791980876273-b1e63ce5-55d8-4107-a4b3-71efe5d5dd7f` | 4 files, WAL 있음, 269M |
각 owner의 자식 bridge(1049680/1534159/1875432)는 owner와 함께 내려간다. 체크아웃 dist에서 뜬 다른 bridge: 1050913(pi `20261129T190723-8ac888`), 1867599(pi `20261130T185213-17d7ea` sol), 1128433·1519151(codex app-server), 1953206·1954036(Claude Code `e619f5b1…`=2a4beb, `b649aca8…`=fable 본인) — 이들은 메모리에 로드된 옛 dist로 계속 돌고, 재시작 시 새 dist를 읽는다; 이번 창의 종료 대상은 **pi-durable owner 3개뿐**(GLG가 직접 하거나 지정). 자율 종료·retire 0.
호스트 전역 `pi` 1.6.1(pnpm global, nixos-config `external-packages.sh` PNPM_PACKAGES → `pi update --self`가 이동; #176 때 pi 업데이터가 `--config.minimumReleaseAge=0`로 설치) — 창에서 `pi update --self` 또는 `pnpm add -g @earendil-works/pi-coding-agent@1.7.0`, 뒤에 `pi --version`.

**(3) 순서: 정상 종료 확인 → WAL/SHM 포함 백업 확인 → 설치·코히어런스 확인 → 같은 ID 재개**
1. **정상 종료(GLG):** 각 tmux 창에서 pi-durable을 정상 종료(Ctrl+C; `/quit`은 pi-durable에 없음 — NOW 절 측정). 확인: `ps -p 1049590,1534129,1875384` 빈 결과; 각 durable dir의 `entwurf-owner.json` `lease`가 `released`; `fuser -v <dir>/*` 빈 결과.
2. **백업(실행은 종료 확인 뒤):**
```
B=~/.local/state/entwurf-preparations/177/backup-$(TZ=Asia/Seoul date +%Y%m%dT%H%M%S); mkdir -p "$B"
for D in ~/.pi/agent/experimental/durable-sessions/3171059b2bd0e511a61cf138/1791440523156-0efafb3d-0048-4075-9057-b8337f05985a \
         ~/.pi/agent/experimental/durable-sessions/434eb23c49e258f38fb740c0/1795997891429-51671e20-c853-4ae5-b75b-8b9466593d0f \
         ~/.pi/agent/experimental/durable-sessions/f42d1f975f08a6e05e922e1f/1791980876273-b1e63ce5-55d8-4107-a4b3-71efe5d5dd7f; do
  n=$(basename "$D"); (cd "$D" && find . -type f -print0 | sort -z | xargs -0 sha256sum) > "$B/$n.before.sha256"
  cp -a "$D" "$B/$n"; (cd "$B/$n" && find . -type f -print0 | sort -z | xargs -0 sha256sum) > "$B/$n.backup.sha256"
  (cd "$D" && find . -type f -print0 | sort -z | xargs -0 sha256sum) > "$B/$n.after.sha256"
  cmp "$B/$n.before.sha256" "$B/$n.backup.sha256" && cmp "$B/$n.before.sha256" "$B/$n.after.sha256" && echo "$n consistent" || echo "$n MISMATCH — stop"
done
```
   (디렉터리 전체 복사 = `session.sqlite` + `-wal` + `-shm` + owner 파일; before/backup/after 세 manifest 일치가 조건. 불일치면 멈추고 보고.)
3. **설치·코히어런스:** (1)의 명령 순서대로. 뒤이어 `./run.sh check-dep-versions`, `./run.sh check-gate-manifests`, `pnpm exec vitest run pi-extensions/lib/pi-durable-*.test.ts pi-extensions/lib/entwurf-core.test.ts`, `pnpm run typecheck`, `./run.sh doctor-pi-package`(호스트 pi 이동 뒤). 리뷰(2a4beb) → 영향 PARTIAL(`pi-floor`, `pack-install`, `control-send-receipt`, `session-identity` 그룹) → 동결 FULL → 동일 TGZ Linux 수용은 재개 뒤 별도.
4. **같은 ID 재개(원래 explicit CLI, 기존 인증 재사용, 새 login 0):** 각 창에서
```
cd ~/nixos-config      && entwurf pi-durable --session 1791440523156-0efafb3d-0048-4075-9057-b8337f05985a --native-module /home/junghan/repos/gh/agent-config/pi-durable/index.mjs
cd ~/.openclaw         && entwurf pi-durable --session 1795997891429-51671e20-c853-4ae5-b75b-8b9466593d0f --native-module /home/junghan/repos/gh/agent-config/pi-durable/index.mjs
cd ~/repos/gh/entwurf  && entwurf pi-durable --session 1791980876273-b1e63ce5-55d8-4107-a4b3-71efe5d5dd7f --native-module /home/junghan/repos/gh/agent-config/pi-durable/index.mjs
```
   (`--session <native id>`는 #157 G3 B-L1의 정확 재개 플래그; e9130d는 원래 `--provider openai-codex --model gpt-6.2-sol:medium --width task-wide`로 fresh 기동했으나 재개엔 fresh-only 플래그를 넣지 않는다. 첫 1.7.0 쓰기 전 백업 완료가 전제.) 재개 뒤: 각 시민 `entwurf_self`/v2 round trip 1회로 같은 garden id·recall 확인 = 운영 n=1 영수증(#176 방식).

**창 진행 기록 [측정, 2026-11-30 23:35–23:4x KST, GLG 직접 GO("응 내가 했어 … 진행하면된다")]:**
- 종료 확인: 옛 owner pid 0, open handle 0. owner 파일은 23:33–23:34에 한 번 더 열렸다 닫힌 흔적(새 pid 2077931/2077626/2077764, 모두 종료). 68bd94 dir `released`+sqlite만(정상); 145c2f·e9130d dir `held`(죽은 pid)+wal/shm 잔존 — GLG가 직접 끈 것으로 확인, 진행 승인.
- 백업: `~/.local/state/entwurf-preparations/177/backup-20261130T233849/` 3 dir(58M/4.7M/265M, 총 327M), before/backup/after sha256 manifest 3/3 일치, 백업본 `PRAGMA integrity_check` ok ×3.
- `git apply cp2-runtime.patch` ok → `pnpm install --lockfile-only` rc0(**release-age 정책에 막히지 않음**, 66 lock 줄 교체) → `minimumReleaseAgeExclude` 10행에 `|| 1.7.0` 추가(check-dep-versions의 closure 표면이 요구; 정책상 기능적 예외는 아니었음 — GLG 거부 시 되돌릴 것) → `pnpm install --frozen-lockfile --ignore-scripts` rc0, node_modules 10 멤버 전부 1.7.0 → `pnpm run build-bridge` rc0(dist gitignored, mtime 23:40) → herdr README 잔존 0.63.0 영역을 prose로 → **check-dep-versions green**(15 range+2 exact+3 prose) → vitest carrier/migration×3/entwurf-core 5파일 137 pass → `pnpm run typecheck` rc0.
- pi-floor mutant(workspace 행) find 갱신 → check-gate-manifests green(2287/112). 게이트 5(pi-runtime-version·pi-preflight·pack-pin-matcher·durable-native-module·node-floor-coherence) rc0.
- 호스트: `pi update --self` rc0(2a4beb에 사전 알림 108017) → `pi --version` **1.7.0**, pnpm global 1.7.0. 전체 창 diff `/tmp/a177/window.patch` sha256 `1820e810…`(20 파일 +257/−179, 미커밋).
- `check-tests-beside-behavior` on 1.7.0: 118 files / 1991 pass, 1 skip (`/tmp/a177/beside.window.log`).
- **재개 [측정 23:45 KST, GLG 실행]:** 145c2f pid 2101164(cwd nixos-config), e9130d 2101441(.openclaw), 68bd94 2100678(entwurf) — 세 owner 모두 체크아웃(1.7.0 node_modules)에서 기동, lease `held`, location record ownerPid 갱신. 68bd94에 v2 1회 송신(d8619d) → **회신 006300(23:46:47 KST) = 운영 n=1 영수증**: 같은 garden `20261014T212756-68bd94`/pi-durable/self-fetch/replyable, `pi --version`·checkout pi-coding-agent·pi-durable manifest 모두 1.7.0, 도구 부모 시작 23:45:05 KST, 창 전 대화 recall("운영 중단이 필요한 데까지만", 백업·재개 3건, 1.6.1 확인 후 재개 보류 안내). 실행 프로세스 module graph 감사 없음; 다른 두 시민·FULL/TGZ는 별개. (주의: 23:44 제 `./run.sh setup --dry-run` 호출이 리포에 `--dry-run/.pi/settings.json`을 만들어 pre-commit biome이 막음 → 삭제, 커밋 재시도. user-scope 등록은 doctor-pi-package owned 그대로.)
- **2a4beb window 리뷰(23:46): 0 Blocker / 0 Defect.** `minimumReleaseAgeExclude` 항목은 GLG에게 올라감(승인 권고).
- **커밋: GLG 승인("커밋도 진행해") → 창 diff 전체를 1 커밋(push 0).** 다음: 68bd94 회신 기록 → PARTIAL(pi-floor·pack-install·control-send-receipt·session-identity·resume-launch-identity) → 동결 FULL → 동일 TGZ Linux 수용 → GLG push 결정.


# A — 준비 기록 (writer fable; 체크포인트 0·1·pre-window)

- **운영 혼합 [측정 23:0x]:** 이 체크아웃이 운영 런타임 루트(`~/.local/bin/entwurf`→`run.sh`; owner 3·bridge 5가 체크아웃 dist/node_modules). GLG: 격리 대신 밀고 가고 깨지면 다시 부른다(23:1x).
- **1.7.0 set [측정 14:06Z]:** 10 멤버 latest 1.7.0, publish 11-27 16:53:04Z–16:59:43Z; edge 전부 exact; 외부 dep range 불변; tarball `/tmp/a177/upstream/`(coding-agent sha256 `cb031ff3…`, durable `1ca07905…`); pi-coding-agent@1.7.0 SRI `sha512-opRelA1oqV/o+cByICMYU87oiHuICeCkghHMqsZsDwDz9F6qo8HFhoH4J/wZkr6tBeFor7ryOSwEmpZsusYrbA==`(워크플로에 반영). 공개 0.70.0 TGZ sha256 `cc856ef7…`, manifest `d970d044…`, deps 1.6.1×10 → `PUBLISHED_ARTIFACT` 0.70.0/1.6.1.
- **upstream [읽음]:** pi-coding-agent 1.7.0 — OSC 7577(토큰 있을 때만; `takeProgramResumeToken`이 env에서 삭제; 이 셸·tmux·owner environ에 토큰 0 [2a4beb·fable 측정] → A에선 영향 0, B로), `--agent-dir`, 텔레메트리 제거(리포 참조 0). pi-durable 1.7.0 — storage 바이트 동일, usage.js imageOutput만.
- **체크포인트 1 [측정, `~/.local/share/entwurf-lab/177/a/NOTE.md`]:** lab prefix 소비자 설치 SRI 10/10; SDK-TREE 대조 8/8; LAB resolver로 durable 11파일/223 pass(해석 로그 lab 100%); GLG 지시로 격리 추가 측정은 중단, 읽기 참고로만.
- **pre-window diff(미커밋, 운영 무영향) [측정]:** 70 치환/15 파일 + docs 2절: `docs/setup-clean-host.md`(1.7.0 범위·published 영역 0.70.0/1.6.1), `docs/durable-native-support.md`(Current supply, 새 "SDK 1.7.0 boundary (#177)"), `plugins/herdr/README.md`(0.70.0 lock은 그대로, 영역 0.70.0/1.6.1; 설치 단계 1 명령은 게시본 범위 `>=1.6.1 <1.7`로 유지하고 published 영역으로 감쌈 — 2a4beb Defect 반영, Herdr 재고정 커밋에서 바뀜), VERIFY/ROADMAP(+bump 항목)/mux/acp/demo, `run.sh`(check-pack-install 10 pin·matcher·`PUBLISHED_ARTIFACT`), 워크플로 2(PI_VERSION/PI_INTEGRITY), mutants(pi-floor 영역/범위 리터럴, pack-install grep). `bash -n run.sh` ok, `check-gate-manifests` ok(2287/112), `check-herdr-plugin`·`check-herdr-supply` ok. 2a4beb 리뷰(23:27) Defect(herdr 설치 줄)·Nit(run.sh:4218 메시지) 반영 후 pre-window patch `/tmp/a177/prewindow.patch` sha256 `f867fdb2…`(15 파일 +149/−76). herdr 설치 줄의 published-영역 판정은 check-dep-versions가 pin 줄에서 먼저 멈춰 아직 못 봤다 — 창의 `git apply` 뒤 green으로 확인. `check-dep-versions`는 **의도된 red 1줄**(run.sh 5162 1.7.0 vs package.json 1.6.1) — 창의 `git apply` 뒤 green 기대. 운영 창 patch `/tmp/a177/cp2-runtime.patch`(sha256 `66a633b5…`, `git apply --check` 통과): package.json 10 pin, upstream-pin sdk 블록, pi-floor:90·control-send-receipt:212 find. pnpm-workspace `minimumReleaseAgeExclude`는 건드리지 않음(GLG 승인 전 예외 0).
- **금지(유지):** 운영 owner 종료·resume·retire 0(GLG 소유), 새 login/인증 복사 0, push/npm/tag 0, 커밋은 GLG 요청 때만, OpenClaw 코디(e9130d) 연락 0(O 검수 단계).

# O — OpenClaw 네이티브 재검토 (sol 17d7ea 요청, 2026-11-30)

- **측정:** 운영 선언 `~/.pi/agent/openclaw-citizens.json`은 scope `oracle` → url `ws://127.0.0.1:18789` + shim `~/.local/libexec/entwurf/openclaw-oracle-gateway`(`docker exec … openclaw-gateway`) — 정지된 Docker. 18789 리스너 없음, 네이티브 Gateway는 18790(pid 1837071), `openclaw --version` = 2026.11.12. 네이티브 `plugins.entries`에 entwurf 없음. 마지막 home 영수증은 2026.11.10(Docker, `~/.local/share/entwurf-lab/160/receipt-0.70.0-b94d712f/`).
- **OpenClaw 코디 [GLG 지정, 2026-11-30 23:0x KST, 2a4beb 터미널 상태줄 붙여넣기]:** `20261130T091811-e9130d`(pi, `openai-codex/gpt-6.2-sol`, cwd `/home/junghan/.openclaw`). 지금은 연락 0; A 뒤 O 검수 단계에서 조율.
- **상태:** 결정·승인 대기. 측정은 이 세션(2a4beb) 단독 실측, 68bd94 재측정 없음. 0.70.0 Docker 영수증을 native 증거로 승계하지 않는다. 아래는 live 설정·install·birth를 승인하지 않는다.
- **제안(미결정):** scope는 Gateway 상태 루트 하나의 라벨(`pi-extensions/lib/openclaw-citizens.ts:15`) → 네이티브는 새 scope(예 `oracle-native`) + 새 birth(새 garden id); 기존 `20261115T215046-12438c`는 닫힌 책상으로 보존. send는 같은 OS 계정이라 SSH 래퍼 없이 `entwurfBin=~/.local/bin/entwurf`.
- **계획:** sol에 보낸 회신(entwurf_v2 → 20261130T185213-17d7ea, 2026-11-30 20:1x KST) 4–5절. 과거 절차 nixos-config `de0ae50:docs/openclaw-entwurf-desk.md`.
- **열린 질문:** scope 라벨, 네이티브 main workspace 경로(birth `--cwd`), `configPath` 필요 여부(미측정), mini 순서.

# 열린 관찰

- #177 댓글로 R·O를 묶는 기록을 남길지는 GLG 결정(외부 게시).
