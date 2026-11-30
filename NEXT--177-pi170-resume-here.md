# NEXT — #177 Pi 1.7.0 호환 + resume을 지금 터미널에서 열기 + OpenClaw 네이티브 재검토

브랜치 레인. main `NEXT.md`의 #156/#170 레일과 섞지 않는다. 머지 전에 이 파일을 지운다.

# RAIL — 현재 좌표

- [x] **0. 브랜치 생성.** `177-pi170-resume-here` @ `1029cbaf`(main, 0.70.0 직후).
- [x] **1. 범위 합의.** GLG 2026-11-30: (a) 방식 — 호출자 터미널 자체가 그 세션이 된다. OpenClaw 연동 재검토(O)도 이 이슈에 묶는다.
- [ ] **2. R — resume 표면 분리 (Pi 1.6.1).** ← CURRENT: 사람 CLI `entwurf resume`은 "이 터미널에서 바로"(a), 도구 `entwurf_resume_call`은 기존 레일 launch 유지. exp1(lock 수명)·exp2(실제 Pi 1.6.1 foreground child) 완료 → foreground child가 Pi에서 성립. exp3(실행 전 handoff) LAB n=1 통과 — 제품 계약·경쟁 보증 아님. 다음: exp4 결정적 경쟁 셀 2구간 + 짧은 설계 표 → GLG 결정. 닫지 못하면 R 보류.
- [ ] **3. #177 A — Pi 1.7.0 호환 + D1.** 격리 후보에서 SDK·호스트 런타임 정렬, tmux·Herdr·hc의 fresh / same-id resume / 수신 회귀. R의 결과를 1.7.0에서 재검증하는 별도 체크포인트.
- [ ] **3b. O — OpenClaw 네이티브 2026.11.12 재연결·재검수.** ← PAUSED: 결정·승인 대기. 같은 이슈에서 발견·조율만 하고 R/A의 커밋·수용·merge 전제에 묶지 않는다.
- [ ] **4. #177 B — OSC 7577 탐구.** ← PAUSED: #177 본문대로 "별도, 나중". R과 같은 "어디에 다시 여나" 질문이라 책임 경계 표에만 R 결과를 넣는다.

현재 좌표: 0·1 완료 → 2 격리 실험 → 3 → (3b 승인 대기, 4 보류)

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
- **exp4 (제안, GLG 승인 대기):** interleaving을 고정한 결정적 셀 — (a) `read N → reclaim N2 → 늦은 release`에서 N2 보존 여부 (b) handoff rename과 reclaim 경합 (c) 잘못된 pid/native ready, ready↔exit 경합 (d) H3 한 사건 확인. + 설계 표(누가 언제 release/reclaim, 예외, OS 한계).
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

# O — OpenClaw 네이티브 재검토 (sol 17d7ea 요청, 2026-11-30)

- **측정:** 운영 선언 `~/.pi/agent/openclaw-citizens.json`은 scope `oracle` → url `ws://127.0.0.1:18789` + shim `~/.local/libexec/entwurf/openclaw-oracle-gateway`(`docker exec … openclaw-gateway`) — 정지된 Docker. 18789 리스너 없음, 네이티브 Gateway는 18790(pid 1837071), `openclaw --version` = 2026.11.12. 네이티브 `plugins.entries`에 entwurf 없음. 마지막 home 영수증은 2026.11.10(Docker, `~/.local/share/entwurf-lab/160/receipt-0.70.0-b94d712f/`).
- **상태:** 결정·승인 대기. 측정은 이 세션(2a4beb) 단독 실측, 68bd94 재측정 없음. 0.70.0 Docker 영수증을 native 증거로 승계하지 않는다. 아래는 live 설정·install·birth를 승인하지 않는다.
- **제안(미결정):** scope는 Gateway 상태 루트 하나의 라벨(`pi-extensions/lib/openclaw-citizens.ts:15`) → 네이티브는 새 scope(예 `oracle-native`) + 새 birth(새 garden id); 기존 `20261115T215046-12438c`는 닫힌 책상으로 보존. send는 같은 OS 계정이라 SSH 래퍼 없이 `entwurfBin=~/.local/bin/entwurf`.
- **계획:** sol에 보낸 회신(entwurf_v2 → 20261130T185213-17d7ea, 2026-11-30 20:1x KST) 4–5절. 과거 절차 nixos-config `de0ae50:docs/openclaw-entwurf-desk.md`.
- **열린 질문:** scope 라벨, 네이티브 main workspace 경로(birth `--cwd`), `configPath` 필요 여부(미측정), mini 순서.

# 열린 관찰

- #177 댓글로 R·O를 묶는 기록을 남길지는 GLG 결정(외부 게시).
