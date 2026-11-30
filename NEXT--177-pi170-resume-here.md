# NEXT — #177 Pi 1.7.0 호환 + resume을 지금 터미널에서 열기 + OpenClaw 네이티브 재검토

브랜치 레인. main `NEXT.md`의 #156/#170 레일과 섞지 않는다. 머지 전에 이 파일을 지운다.

# RAIL — 현재 좌표

- [x] **0. 브랜치 생성.** `177-pi170-resume-here` @ `1029cbaf`(main, 0.70.0 직후).
- [x] **1. 범위 합의.** GLG 2026-11-30: (a) 방식 — 호출자 터미널 자체가 그 세션이 된다. OpenClaw 연동 재검토(O)도 이 이슈에 묶는다.
- [ ] **2. R — resume 표면 분리 (Pi 1.6.1).** ← CURRENT: 사람 CLI `entwurf resume`은 "이 터미널에서 바로"(a), 도구 `entwurf_resume_call`은 기존 레일 launch 유지. 방향 확정(GLG 2026-11-30). 첫 걸음은 target-lock 수명·readiness race 격리 실험(아래 Next / 2).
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
