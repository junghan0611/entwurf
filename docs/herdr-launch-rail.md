# herdr launch rail

> 이 문서는 **herdr 안에서 형제를 새로 여는 레일**과, #157 G1a부터 그 위에서 **잠든 pi 시민을 같은 garden id로 다시 여는 launch**(§15, `herdr-resume-call.ts`, 2026-11-01 native Pi test-owned LIVE n=1 관측), #157 B3부터 **잠든 pi-durable 시민의 같은 id resume launch**(§17, `layout.apply` 한 번)를 소유한다. #157 stage 4부터 **잠든 Claude Code 시민의 같은 id resume launch**(§15의 'agent start는 pi만' 항목: `layout.apply` 한 번 + 그 pane의 `pane.process_info` 직계 자식 join, 2026-11-02 n=1 두 건: 첫 런 recall 미측정, 둘째 런 blind recall 측정)도 소유한다. tmux leaf의 `herdr-resume-unsupported`는 그 leaf를 직접 부른 경우에만 남는다. 숨은 tmux fallback은 어느 쪽에도 없다. tmux 레일은 [`mux-launch-rail.md`](./mux-launch-rail.md)가 그대로 소유하고, 두 문서는 합쳐지지 않는다 — 좌표도 실패 모양도 다르기 때문이다. #157 A-L1부터 herdr agent kind가 없는 **pi-durable은 같은 fresh 레일 안의 별도 branch**(caller 자기 herdr socket 위 `layout.apply` 한 번)로 열리며, 그 branch는 §16이 소유한다.
> 대상: `pi-extensions/lib/herdr-fresh-call.ts` (#116 S2-c1). 측정 환경: herdr 0.9.0 / socket protocol 22, oracle — 2026-09-14, 배치 정책 교체분은 2026-09-15. herdr 소스 인용은 전부 `@ c77af189` 고정본이다.
> `[재측정 2026-09-17, oracle, herdr 0.9.1]` 공급 핀이 0.9.1로 올라갔다(`scripts/fixtures/herdr-supply.json`). 이 문서의 payload 리터럴은 **재기록하지 않았다** — 0.9.1에서 바뀐 관측은 셋뿐이고 전부 이 레일 밖이거나 무해하다: `herdr status client`의 `protocol: 22` 그대로, `check-herdr-sandbox` 11 assertions green(같은 argv·같은 응답 모양), `integration status`가 행 하나를 더한다(17→18, 추가분은 `letta (experimental)` 하나뿐이고 나머지 17행은 바이트 동일). 0.9.1 바이너리는 digest로 받아 temp에서 실행했고 오퍼레이터 설치본은 건드리지 않았다.
> `[재측정 2026-10-03, oracle aarch64, herdr 0.9.3, #126]` 공급 핀이 0.9.3으로 올라갔다. payload 리터럴은 이번에도 **재기록하지 않았다** — 이 레일이 소비하는 면에서 바뀐 관측은 없다: `status client`의 `protocol: 22` 그대로, `check-herdr-sandbox` 12 assertions green(같은 argv·같은 응답 모양), `integration status` 18행이 샌드박스 root 경로를 정규화한 뒤 0.9.1과 동일, 0.9.1이 설치한 pi(v9)·claude(v10) integration을 0.9.3이 `current`로 읽는다. 소스상 0.9.2의 변화는 응답의 **추가** 필드(`completion_seq`, `resume_argv`)와 새 pane env 스크럽(#4461 — 외부 `CLAUDECODE`/`CLAUDE_CODE_SESSION_ID` 등을 지우고 명시 `--env`는 허용)이며, 우리 파서는 필드 단위로 읽고 우리 `PI_*` 스크럽은 그대로 필요하다. 0.9.3은 키 입력 hotfix다. 바이너리는 snapshot의 provisional manifest로 `install-herdr-ci.sh`가 digest 검증해 temp에 받았고, 오퍼레이터 설치본(0.9.1)은 건드리지 않았다.
> `[재측정 2026-10-14, oracle aarch64, herdr 0.9.4]` 공급 핀이 0.9.4로 올라갔다. payload 리터럴은 이번에도 **재기록하지 않았다**. 이번 재측정은 **비공개 CLI 기준선**이고 게이트 통과가 아니다: release API digest(GitHub immutable-release attestation이 이름 붙인 asset)로 받은 바이너리를 실행 가능하게 만들기 전에 검증하고, `env -i` 샌드박스의 자기 private 서버에서만 쟀다 — `herdr --version` 0.9.4, `status client`의 `protocol: 22`(0.9.3 대조군과 같은 `endpoint_protocol_generation: 1`), `integration status` 18행이 0.9.3과 diff 0, 0.9.3이 심은 pi(v9)·claude(v10) integration을 0.9.4가 `current`로 읽고 0.9.4 재설치가 그 세 파일을 바이트 그대로 둔다, 공식 `server stop` 뒤 소켓·프로세스 잔여 0. **`check-herdr-sandbox`는 이 아키텍처·이 버전에서 돌리지 않았다** — 오퍼레이터의 pane을 읽는 셀이 있기 때문이고, 이 핀에서 전체 게이트의 첫 실행은 CI check job이다. 소스(`@ 7e26bad9`)상 이 레일에 닿는 변화는 셋이다: 서버가 SIGHUP으로 더는 종료되지 않는다(이 레일의 게이트는 전부 `server stop`으로 끈다), `agent.start`가 입력 제출을 먼저 검증한다(문서상 한도 검사는 macOS), 정지·백그라운드 agent의 세션을 유지한다. 뒤의 둘은 birth와 conditional close가 쓰는 면이라 판정은 CI 전체 게이트의 몫이고, 이 기준선은 그것을 인증하지 않는다. 오퍼레이터 설치본(0.9.3)은 건드리지 않았다.
> `[재측정 2026-10-15, oracle aarch64, herdr 0.9.5]` 공급 핀이 0.9.5로 올라갔다. 0.9.5는 0.9.4의 hotfix다(`@ 2ecf19a9`, 0.9.4 위의 선형 8 commits). payload 리터럴은 이번에도 **재기록하지 않았다**. 이번 재측정도 **비공개 CLI 기준선**이고 게이트 통과가 아니다: release API digest(GitHub immutable-release attestation이 이름 붙인 asset)로 받은 바이너리를 실행 가능하게 만들기 전에 검증하고, cwd까지 private root인 `env -i` 샌드박스의 자기 private 서버에서만 쟀다 — `herdr --version` 0.9.5, `status client`의 `protocol: 22`와 `endpoint_protocol_generation: 1`, fresh 샌드박스의 `integration status` 18행이 0.9.4와 diff 0, 공식 `server stop` 뒤 소켓·프로세스 잔여 0. **이 레일에 닿는 관측 변화는 하나다: claude integration이 v10 → v11로 올라갔다.** 0.9.4가 심은 integration 위에서 0.9.5는 pi를 `current (v9)`, claude를 `outdated (v10 < v11)`로 읽고, 이 플러그인의 profile leaf(`buildActivationProfile`)는 그 실제 출력을 `herdr-integration-outdated` FAIL로 분류한다. 이 샌드박스에서 0.9.5 재설치는 pi extension과 claude `settings.json`을 바이트 그대로 두고 claude hook의 `HERDR_INTEGRATION_VERSION` 한 줄만 바꾸며, 그 뒤 `current (v11)`로 읽힌다. 그러니 0.9.4 이하에서 claude integration을 설치한 호스트는 herdr를 0.9.5로 올린 뒤 `herdr integration install claude`를 다시 해야 한다. 그 전까지 build는 `herdr-build-selected-integration-unusable`로 거부하고 pane block [1]은 `herdr-integration-not-current`다(이 둘은 같은 profile 분류를 쓰는 소스 경로이며, 실제 0.9.5 출력으로 잰 것은 profile 분류까지다) — 설계된 named refusal이지 결함이 아니다. 소스상 나머지 변화는 이 레일이 고르는 atom(`pi`, `claude`)과 Linux 면 밖이거나 herdr 자신의 열이다: Codex turn hook 제거와 화면 감지 복귀, prefix 단축키 입력, Windows 전용 수정, 그리고 named Claude session의 질문을 `blocked`로 감지하는 것(pane은 herdr의 `agent_status`를 그대로 옮긴다). **`check-herdr-sandbox`는 이 아키텍처·이 버전에서 돌리지 않았다**; 이 핀에서 전체 게이트의 첫 실행은 x86_64 CI check job이었다(CI run 38667564413 at `d8cd8f3`, 12 assertions, private herdr 0.9.5). 오퍼레이터 설치본은 건드리지 않았다.

## 1. 이 레일이 무엇을 나누어 갖는가

| | herdr | entwurf |
|---|---|---|
| workspace·tab·pane 배치와 레이아웃 | **소유** | 어느 workspace에 tab 하나를 열어달라고만 말한다 |
| 에이전트 기동(`agent start`) | **소유** | 무엇을 띄워달라고 할지만 말한다 |
| 첫 턴 프레이밍·nonce | — | **소유** |
| garden id·주소·배달·거절 | — | **소유** |

예쁜 작업대와 공구함은 herdr 것이고, 드라이버가 우리 것이다. 이 레일은 그 경계를 코드로 옮긴 것이다.

## 2. 두 걸음이라는 사실, 그리고 그것이 깨는 불변

tmux 레일은 `new-window` 한 번이라 "위의 어떤 것도 창을 남기지 않는다"(`mux-fresh-call.ts:527-531`)가 성립한다. herdr는 **두 걸음**이다:

```text
tab create  →  (tab과 그 initial pane이 이미 존재)  →  agent start  →  실패할 수 있다
```

그래서 이 레일의 순서 논증은 다르게 쓰여 있다: **결정 가능한 모든 것을 `tab create` 앞으로 옮긴다.** context·backend·tmux seat 입력·caller id·task·model·cwd·인코딩된 argv의 제어문자까지 전부 pre-mutation 거절이고, 그 뒤로 살아남는 실패는 **herdr 자신의 실패뿐**이다.

그 사이에 **읽기가 하나** 있다(§5의 `pane get`). 읽기는 아무것도 만들지 않으므로 이 사실을 흐리지 않는다: 거절 목록 맨 뒤에 두어, 어차피 거절될 호출이 herdr CLI에 닿지 않게 한다.

## 3. 옵션 G — 여러 줄 프레이밍을 한 물리행으로

### 막은 것

`[file:line @ c77af189]` `src/app/agents.rs:157-162`은 인자에 **유니코드 제어문자가 하나라도** 있으면 pane을 조회하기도 전에 거절한다:

```rust
if params.args.iter().any(|arg| arg.chars().any(char::is_control)) { InvalidArgument }
```

`[측정 2026-09-14, 변이 0]` 존재하지 않는 pane으로 두 번 불러 순서까지 확인했다 — 여러 줄 인자는 `invalid_agent_argument`, 한 줄 인자는 `agent_pane_not_found`. 우리 프레이밍은 계약상 여러 줄이고 caller의 task도 흔히 여러 줄이다.

### 먼저 재보고 버린 통로 셋

- **메일함 배달**(빈 형제를 먼저 띄우고 프레이밍을 배달): `[측정]` claude 형제가 읽고 수신 확인까지 남긴 뒤 **거부**했다. 출생 주장·nonce·검증금지 문구를 전부 걷어낸 정중한 요청으로 다시 재도 **또 거부**했고, 이유는 문구가 아니라 **권한**이었다 — 방금 빈 채로 태어난 세션에는 검증할 맥락이 없다. 이 거부는 고칠 버그가 아니라 지킬 성질이다.
- **키 입력**(`agent prompt`): 터미널 입력이다. 이 제품은 형제를 키 입력으로 열지 않는다. `[측정 2026-09-18]` 그 verb가 실제로 무엇을 쓰는지는 §14가 벤더 소스로 잰다 — 2단계 기동 제안이 그 측정으로 닫혔다. **이 문장은 이제 게이트가 진다**: `check-typing-call-fence`가 `pi-extensions/`·`mcp/`의 프로덕션 소스를 코드만 남기고 훑어 타이핑 호출 이름을 찾는다 — 이 레일은 인자와 편지를 짓지 키 입력을 짓지 않으며, **타이핑 호출이 생긴 모듈은 이름으로 거절된다**. 산문은 면제다(규칙을 적은 문장이 곧 그 이름을 담으므로, 산문까지 읽는 스캐너는 자기 법을 지우게 만든다).
- **벤더 확장 디코더**: 선례는 omp(2026-11-29 지원 제거)에만 있었고 claude-code에는 없다. agent-start 파일럿은 `pi | claude-code`다(`pi-durable`은 agent start가 아니라 §16의 layout 레일로 연다).

### 채택한 모양

프레이밍은 **빈 줄을 공백으로 접은 평문**이다. `agent start`가 Unicode Cc를 거절하므로 **operator의
task만** JSON 리터럴로 인코드하고, 그 리터럴은 **줄바꿈을 싣기 위한 carrier**일 뿐 프레이밍이나
tool 지시를 디코드하거나 바꾸라는 요구가 **아니다**. 정본은 `composeFreshCallFraming()`과
`HERDR_TASK_LITERAL_INSTRUCTION`이다.

claude-code 대상의 예시다 — pi 대상이면 callback 도구 이름만 `mcp__entwurf_bridge__entwurf_callback`(Pi 0.99.2 철자)으로 바뀐다. 인자 없는 callback이 두 파일럿의 작업 전 행동이다(그 앞에는 읽기 전용 caller 확인만 올 수 있다); target·nonce를 싣는 `entwurf_v2` 모양은 codex 전용이다.

```text
You are a fresh visible citizen that entwurf opened in a new herdr tab. BEFORE THE TASK, and before reading files or running commands: call mcp__entwurf-bridge__entwurf_callback with no arguments. That call is how the caller learns the garden id you were born with. … After the tool receipt, carry out this task: "<operator task as a JSON string literal>"
```

**이전 모양이 왜 은퇴했는지 — 이 자리에 기록한다.** 한때 프레이밍 **전체**를 JSON 리터럴로 감싸고
"Decode the following JSON string literal and follow the decoded instructions"로 열었다.
`[GLG 직접, 날것 PC, 2026-09-17]` Claude Sonnet 5 형제가 첫 턴 전체를 **거절**했고, 든 이유 셋이
전부 우리 것이었다 — decode 래퍼, "Do not inspect environment variables, do not call entwurf_self"
금지문, 호출자를 검증할 길 없음. 셋 다 고쳤다(CHANGELOG 0.23.0 Fixed 절). 그리고 인코딩이 사던
안전은 애초에 없었다: `[source herdr 7505c08]` `src/platform/linux.rs:127-141`이 모든 인자를
single-quote하므로 shell 안전은 이미 서 있었고, `src/app/agents.rs:157-161`이 Cc를 지닌 인자를
거절하는 것이 남은 진짜 제약이다 — 그래서 **개행을 실어야 하는 것만** 리터럴이 된다.

- **`JSON.stringify`만으로는 부족하다.** 그것은 C0와 따옴표·역슬래시만 이스케이프하고 **DEL(U+007F)과 C1 블록(U+0080–U+009F)은 리터럴로 남긴다.** 그래서 그 뒤에 남은 `\p{Cc}`를 `\uXXXX`로 되돌릴 수 있게 한 번 더 이스케이프한다.
- **전송이 바이트를 정규화하지 않는다.** 인코더는 개행 접기도 유니코드 정규화도 하지 않고, 자기 출력이 원본으로 정확히 디코드되는지 확인한 뒤 아니면 **던진다** — 재현할 수 없는 프레이밍으로 형제를 태우지 않는다. `[정확히 말하면]` 그 "원본"은 **공개 입력 계약을 통과한 뒤의 문자열**이다: model과 task는 두 레일 공통으로 **trim된다**(공백뿐인 task는 `task-empty`). trim이 launch 전체에서 유일한 정규화이고, 그 뒤로는 전송이 바이트를 건드리지 않는다.
- **호출 전에 `\p{Cc}` 0개를 증명한다.** 프롬프트만이 아니라 `agent start`에 넘길 **모든 인자**를 검사한다(서버도 모든 인자를 본다). 실패는 `herdr-argv-control-character` — `tab create` 이전이라 **고아 tab이 남지 않는다**.
- **프레이밍의 마지막 두 줄은 결과가 어디로 가는지를 말한다** — 한 줄은 도구와 target, 한 줄은 왜 그것이
  필요한지(자기 창의 출력은 호출자에게 배달되지 않는다). `[GLG 직접, 2026-09-18]` 그 문장이 없던 동안 형제가
  과제를 끝내고 답을 자기 창에만 남겼다. 도구 이름은 콜백과 **같은 backend dialect 맵**을 쓴다. 감시·강제
  송신은 없다(Hard Rule 16).
- `[측정 oracle 2026-09-18, LIVE run sCzzE0]` 평문 프레이밍 아래에서 Sonnet 5 자식이 `entwurf_peers`를
  부르고 그다음 `entwurf_v2`를 불러 **콜백을 먼저** 보낸 뒤 과제에 답했다. 읽기 전용 corroboration이
  콜백 앞에 오는 것은 **프레이밍이 열어 둔 바로 그것**이고, "콜백이 작업보다 먼저"라는 계약을 삼키지 않았다.

## 4. identity — 무엇이 무엇을 증명하는가

세 영수증은 **서로 다른 것**을 증명하고, 어느 하나도 다른 하나의 fallback이 아니다.

| 영수증 | 누가 | 무엇을 증명하나 |
|---|---|---|
| herdr `agent_started`의 direct witness | 호출자 | 무엇이 어디에 기동됐는가 (**launch 증거**) |
| exact-one V3 레코드 | 레코드 저장소 | 그 native session의 **주소** |
| nonce 콜백의 sender envelope | 형제 | 형제가 **callback을 보냈다** — nonce 상관과 발신 identity이며, 첫 모델 행동의 증거는 아니다 |

`[측정 2026-09-14]` 표본 둘에서 direct witness는 `agent start` 응답이 돌아오기 **전에** 이미 레코드가
존재하는 시점에 왔다(claude 레코드 09:41:47 < 응답 09:41:48, pi 09:42:09 < 09:42:16).

**그것은 관측이었지 보장이 아니다 — 2026-09-18에 그 순서가 뒤집혔다.** `[측정 oracle 2026-09-18,
LIVE run XimC19]` `agent start`가 4.9초 만에 성공으로 돌아왔는데 응답에 `agent_session`이 없었고,
같은 실행의 훅 저널은 그 0.585초 **전에** 자식이 자기 레코드를 만든 것을 보여준다. 벤더가 기다리는
것은 detection이 아니라 **interactive readiness**이고(`[file:line @ c77af189]` `src/cli/agent.rs:592-615`),
claude의 `agent_session`은 **자식 자신의 one-shot 훅**이 되쏘는 값이다
(`src/integration/assets/claude/herdr-agent-state.sh:60-99`, 소켓 deadline 0.5s, 실패는 조용히 삼킴).
즉 자식이 **빨리 뜰수록** 이 경주에서 진다 — 같은 바이트가 5분 뒤 1분 27초짜리 기동에서는 통과했다
(run TCatjF). 그래서 witness 부재는 이제 실패가 아니라 **bounded 재조회 뒤의 진단**이고, 만료는
살아 있는 pane을 닫을 권한을 사지 않는다(`settleAgentWitness`, `HFC-WITNESS-*` claim 셋).

**그러나 이 모듈은 레코드를 읽지 않는다.** launch receipt에는 garden id도 native session id도 없다. 주소를 말하는 것은 레코드이고, 그 조회는 이 레일 밖(표면, c2)에서 일어난다. `[미검증 잔여]` "레코드가 아직 없는 순간"은 표본 2개 + 구조 논거일 뿐 herdr의 보장이 아니다. 이 레인은 direct witness를 공개 주소로 승격하지 않았다: `fresh-call-dispatch`는 레코드를 읽지 않고, 두 공개 표면의 주소 경로는 nonce 콜백으로 남는다. 따라서 이 미측정 칸은 dispatch fallback이나 재읽기 계약이 아니다.

## 5. 배치 정책 — 하나뿐이다

```text
pane get <HERDR_PANE_ID>                        # 읽기. 아무것도 만들지 않는다
tab create --workspace <그 응답의 workspace_id> --no-focus --cwd <선택된 cwd> --env PI_SESSION_ID= --env PI_AGENT_ID=
```

`[결정 GLG direct 2026-09-15]` 새 형제는 **caller와 같은 workspace의 새 tab**으로 연다. 이전 정책은 caller pane을 아래로 split하는 것이었고, `[GLG 직접 관측 2026-09-15]` 그것도 실제로 동작했지만 쓰기에는 새 tab이 편했다. 바뀐 것은 배치 한 줄이고, `--no-focus`도 경계도 그대로다.

- **workspace는 herdr가 말해준다.** caller pane(`HERDR_PANE_ID`)을 `pane get`으로 물어 그 응답의 `workspace_id`를 쓴다. `w<N>:p<M>`의 앞자리를 떼어 쓰지 않는다 — `[측정 2026-09-14]` pane id는 불투명 문자열이고(열 번째가 `w7:pA`), `[측정 2026-09-14]` 워크스페이스 이동에서 좌표 자체가 바뀐다. 읽기는 아무것도 만들지 않으므로 이 네 실패는 전부 **pre-mutation 거절**이다: `herdr-caller-pane-get-failed` · `herdr-caller-pane-unparsable` · `herdr-caller-pane-drift` · `herdr-caller-workspace-missing`. `HERDR_PANE_ID` 자체가 없으면 `herdr-caller-pane-missing`.
- **그 응답은 우리가 물은 pane에 결속된다.** `[교차검수 2026-09-15, Blocker]` 읽을 수 있는데 **다른 pane**을 답하면 그 pane의 workspace는 caller가 어디 있는지에 대한 증거가 아니다. 그것을 믿으면 caller가 지목하지 않은 workspace에 초록 영수증과 함께 형제가 열린다 — `--workspace` 생략과 정확히 같은 silent relocation이 argv가 아니라 **읽기를 통해** 들어오는 것이다. 그래서 `unparsable`로 뭉개지 않고 `herdr-caller-pane-drift`로 이름 붙여 거절한다.
- **`--workspace`는 생략 가능한 옵션이 아니다.** `[측정 2026-09-15, 격리 private 서버]` 생략해도 `tab create`는 **성공한다** — herdr가 그때 focus된 workspace에 tab을 만든다. caller가 요청하지 않은 자리에 초록 영수증과 함께 형제가 열리는 것이고, 이 레일이 `placement:{tmuxSession}`을 거절하는 이유와 정확히 같은 모양이다. 그래서 workspace를 못 읽으면 기본값으로 넘어가지 않고 **거절한다**.
- `[측정 2026-09-15]` 모르는 workspace는 아무것도 만들기 전에 거절된다(`{"error":{"code":"workspace_not_found"}}`, exit 1). 그래서 두 걸음은 여전히 **두 걸음**이지 세 걸음이 아니다.
- `[측정 2026-09-15]` `tab create` 응답은 새 tab과 **그 initial pane을 한 번에** 준다:
  `{"id":"cli:tab:create","result":{"root_pane":{…pane_id·terminal_id·tab_id·workspace_id…},"tab":{…tab_id·workspace_id·pane_count…},"type":"tab_created"}}`. `agent start`는 그 정확한 `root_pane`에 한다 — `pane list`를 diff해 "새로 생긴 것"을 고르지 않는다.
- **두 절반은 같은 tab과 같은 workspace를 말해야 하고, 둘 다 말해야 한다.** `[측정 2026-09-15]` 모든 `tab_created` 응답이 `tab_id`와 `workspace_id`를 tab에도 root_pane에도 실어 보냈다. 그래서 **없는 것은 선택이 아니라 불일치다** — 한 번만 이름을 대는 응답은 자기 자신과 대조할 수 없고, 그것을 받아들이면 receipt가 가리키는 tab과 에이전트가 실제로 뜬 tab이 갈린 채 초록이 난다. `[교차검수 2026-09-15, Blocker]` 이전 판은 `root_pane.tab_id`가 **있을 때만** 대조하고 `workspace_id`는 아예 대조하지 않았다. 지금은 둘 다 필수·정확 일치이고, 어긋나거나 없으면 **payload 전체를 거절한다**.
- `[측정 2026-09-15]` `--no-focus`는 지켜진다: 응답의 `root_pane.focused`와 `tab.focused`가 둘 다 `false`이고 기존 focus pane은 그대로였다. 오퍼레이터의 키보드를 뺏지 않는다.
- `[측정 2026-09-15]` `--cwd`는 그대로 실린다. 다만 **없는 디렉토리를 줘도 herdr는 실패하지 않고** 서버 자신의 cwd로 조용히 떨어진다 — 그래서 존재 검사 셋(`cwd-not-absolute`/`cwd-missing`/`cwd-not-directory`)은 이 verb에서 오히려 더 필요하다. tmux 레일의 `#` 거절은 여기서 이유가 거짓이므로 가져오지 않는다.
- `[측정 2026-09-15]` **신원 스크럽이 상속을 이긴다.** 서버 env에 `PI_SESSION_ID`를 일부러 오염시켜 둔 상태에서 `tab create --env PI_SESSION_ID= --env PI_AGENT_ID=`로 연 tab의 프로세스는 `/proc/<pid>/environ`에서 둘 다 **빈 값**이었다(마커 변수로 그 프로세스를 특정했다). 화면이 아니라 커널이 준 증거다. `--env KEY=`는 키를 지우는 게 아니라 빈 값을 주입하고, 반복이 문법이다.
- **레이아웃 매니저를 만들지 않는다.** `--label`도 `--ratio`도 `--direction`도 싣지 않는다. 새 공개 placement/layout 선택축은 없다. 다른 배치를 원하면 herdr에서 tab을 옮기면 된다. 레이아웃은 herdr 것이다.

## 6. 이름과 좌표

- **agent name**: `entwurf-<sha256(nonce) 앞 20자>`. `[file:line @ c77af189]` `src/app/agents.rs:15-20`이 `[a-z][a-z0-9_-]{0,31}`을 요구하는데 nonce 자체(39자)는 통과하지 못한다. 이름은 **역할도 제목도 주소도 아니다** — `herdr agent list`를 읽는 사람이 알게 되는 것은 "entwurf가 열었다"뿐이다.
- **pane id는 불투명 문자열이다.** `[측정 2026-09-14]` 열 번째 pane은 `w7:p10`이 아니라 **`w7:pA`**로 왔다. 10진수를 가정하는 파서는 이미 틀렸다.
- **pane id는 형제의 수명 동안 안정적이지도 않다.** `[측정]` 워크스페이스 이동에서 `w7:p3` → `w8:p2`로 바뀌었고 그 아래 세션은 그대로였다. 그래서 좌표는 **저장하지 않고** 필요할 때마다 다시 읽는다.

## 7. 고아 회수 — 세대 안에서만 증명된다, 그리고 tab이 아니라 pane으로

`[측정 2026-09-14, 격리 샌드박스 서버]` `herdr server stop` → 재기동에서 **같은 pane id 셋이 전부 다른 terminal_id에 다시 묶였다**(`w1:p1/p2/p3`, `term_65b6d90e…` → `term_65b6d916…`).

두 가지가 따라온다:

1. **bare pane id는 무엇을 닫을 권위도 아니다.** `[file:line @ c77af189]` `src/api/schema/common.rs:33-36` — `close_pane`은 `pane_id`만 받고 기대 terminal 토큰을 받지 않는다.
2. **`terminal_id`도 세대를 넘지 못한다.** 그러므로 계약 문장은 *"terminal_id가 소유를 증명한다"*가 아니라 **"한 서버 세대 안에서 증명한다"**이다. 재기동 뒤의 낡은 영수증은 **항상** 불일치로 떨어지고, 그것이 안전한 방향이다.

### tab을 만들었는데 왜 pane을 닫는가 `[측정 2026-09-15, 격리 private 서버]`

배치가 tab으로 바뀌었으니 회수도 `tab close`여야 할 것 같지만, 재보니 반대였다.

- **`tab close`는 우리가 가진 것보다 큰 권위다.** `tab_id` 하나만 받고 기대 토큰이 없다 — pane과 같은 문제인데 대상은 더 넓다. `[측정]` **에이전트가 돌고 있는 tab을 그대로 닫고** `{"result":{"type":"ok"}}`를 돌려줬다. 우리 tab에 누군가 pane을 하나 붙여 놨다면 그 사람 것까지 같이 닫는다.
- **우리가 만든 pane 하나를 닫는 것으로 충분하다.** `[측정]` tab의 **유일한** pane을 `pane close` 하면 tab도 같이 사라진다(`tab get` → `tab_not_found`, 빈 tab 잔여 0). `[측정]` pane이 둘인 tab에서 우리 것만 닫으면 **tab과 남의 pane은 살아남는다**(`pane_count` 2→1).

두 방향 모두 fail-closed이고, 증명은 이미 가지고 있던 그 증명(pane id + terminal_id + agent_session 없음)이다. 그래서 **회수 계약은 한 줄도 바꾸지 않았다.** 바뀐 것은 그 계약이 무엇을 회수하는지에 대한 측정된 설명뿐이다.

회수 절차: 새 `pane get` → **pane id 일치 AND terminal_id 일치 AND agent_session 없음**일 때만 `pane close` 한 번.

### 무엇이 존재하는가 — 회수보다 먼저 답해야 하는 질문 `[교차검수 2026-09-15, Defect]`

`herdr-tab-create-failed`는 "아무것도 안 생겼다"를 **단정할 수 없다.** `createHerdrRunner`는 자기 timeout/kill/spawn 실패도 herdr의 실패와 **같은 nonzero status**로 돌려주고, 그때 stderr는 herdr의 JSON 봉투가 아니라 우리 평문이다. 죽인 `tab create`가 이미 tab을 만들었을 수 있다.

그래서 stderr가 판별자다: **herdr 자신의 error 봉투가 있으면** herdr가 답한 것이고 만들기 전에 거절했다 → `none`. **봉투가 없으면** herdr에게 들은 바가 없다 → `unknown`. status 0인데 못 읽은 응답도 `unknown`이다.

이전 판은 둘 다 `orphan-unreclaimed:pane-get-failed`(빈 pane id)로 찍었다 — `pane get`을 시도한 적도 없는데 실패했다고 말하고, 헤더는 "tab이 만들어진 뒤 실패"라고 하면서 힌트는 "아무것도 안 만들어졌다"고 하는 **자기모순**이었다. 지금 recovery는 네 값이고, 헤더도 그 값을 넘겨 말하지 않는다.

| 결과 | 뜻 |
|---|---|
| `none` | herdr가 자기 error 봉투로 이름 붙여 거절했다. 가서 볼 것이 없다 |
| `unknown` | 답을 못 받았거나 못 읽었다. **tab이 있을 수 있다.** 아무것도 닫지 않았으니 herdr를 직접 보라 |
| `closed` | 세대 안 증명을 갖춘 회수 |
| `orphan-unreclaimed: pane-get-failed` | 회수 확인의 `pane get`이 실패 |
| `orphan-unreclaimed: pane-get-unparsable` | 그 응답을 읽을 수 없음 |
| `orphan-unreclaimed: pane-id-mismatch` | 다른 pane |
| `orphan-unreclaimed: terminal-id-mismatch` | 같은 좌표, 다른 터미널(세대가 바뀜) |
| `orphan-unreclaimed: agent-session-present` | 남의 에이전트가 들어와 있음 |
| `orphan-unreclaimed: close-failed` | close가 실패 |

**`get`과 `close` 사이의 TOCTOU는 남는다.** 공개 API에 조건부 close가 없어서 닫을 수 없는 창이고, 그래서 감추지 않고 여기에 적는다.

## 8. `--kind`는 runtime 증명이 아니다

`[file:line @ c77af189]` `src/app/agents.rs:197-199` — herdr는 enum을 **bare executable 이름**으로 바꿔 pane의 셸에 쓰고 detection을 기다린다. PATH를 사전 resolve하지 않는다.

그러므로 tmux 레일의 여섯 가지 runtime 거절(`runtime-unresolved` 등)은 이 레일에 **없다.** 이것은 herdr로 넘어간 것이 아니라 **사라진 것**이고, 그렇게 적는다. 바이너리 부재·alias·PATH·timeout은 전부 **post-mutation** 결과이며 herdr 자신의 오류 코드를 그대로 인용해 돌려준다(`{"error":{"code":…}}`, stderr + exit 1 — `[file:line @ c77af189]` `src/cli.rs:745-753`).

## 9. receipt가 담는 것과 담지 않는 것

| 담는다 | 왜 |
|---|---|
| `backend` · `requestedKind` · `model` · `cwd?` | 무엇을 띄워달라고 했는가 |
| `herdrWorkspaceId` · `herdrTabId` | **우리가 만든 tab**. 이제 필수다 — 만든 물건을 선택적으로 말하지 않는다 |
| `herdrAgentName` · `herdrPaneId` · `herdrTerminalId` | 그 tab의 initial pane과 herdr의 이름, **view라고 이름 붙여서** |
| `nonce` | 발행 사실. 주소가 아니다 |

tab 좌표는 **그것을 만든 응답**에서 온다(`agent start`의 echo가 아니라). 오퍼레이터가 읽는 좌표와 회수가 겨냥하는 좌표가 같아야 하기 때문이다.

| 담지 않는다 | 왜 |
|---|---|
| `gardenId` · `nativeSessionId` | 주소는 레코드가 준다. 이 모듈은 저장소를 읽지 않는다 |
| `agent_session` | 조인 키다. receipt에 넣는 순간 pane이 주소로 승격되기 시작한다 |
| 화면 텍스트 · `agent_status` · `interactive_ready` | herdr의 화면 판정이다. 배달 증거가 아니다 |

A pi or Claude Code agent-start launch receipt, and a `resume-unobserved` observation on this rail, close with the setup note naming `tab T pane P`: [mux-launch-rail.md §12-a](./mux-launch-rail.md#12-a-the-setup-note-178-2026-11-29) owns it.

## 10. 거절 어휘

**공유 입력 계약**(tmux 레일과 **같은 낱말**, 같은 순서, 같은 trim): `caller-identity-unavailable` · `model-empty` · `model-invalid` · `task-empty` · `task-too-long`. 이 다섯은 공개 verb의 caller-facing 계약이라 herdr 안이라고 다른 단어를 배우면 안 된다. `cwd`의 생략 규칙도 같이 온다 — **`undefined`와 정확히 빈 문자열만** "cwd 없음"이고, 나머지는 리터럴 경로다(untrimmed). "cwd 없음"은 caller의 디렉터리를 뜻하고 `--cwd`로 명시해 보낸다(#157 A-L1x, §16과 같은 선택): 일반 caller는 이 프로세스 cwd, 알려진 Codex caller는 record cwd이며, 그 record에 cwd가 없으면 아무것도 만들기 전에 `codex-caller-cwd-unavailable`로 거절한다.

**dispatch root**(두 레일 공통, 레일에 묻기 전 · 아무것도 생기지 않음): `model-openrouter-forbidden` · `pi-model-not-provider-qualified`(#76) · `acp-model-not-curated`(#128). 레일이 정하지 않으므로 herdr 안에서도 tmux와 같은 낱말이다. 문구는 공유 composition leaf에 한 번 있다.

**herdr 고유 pre-mutation**(아무것도 생기지 않음): `herdr-context-missing` · `herdr-caller-pane-missing` · `herdr-caller-pane-get-failed` · `herdr-caller-pane-unparsable` · `herdr-caller-pane-drift` · `herdr-caller-workspace-missing` · `herdr-backend-unsupported` · `herdr-placement-tmux-rejected` · `herdr-argv-control-character` · `cwd-not-absolute` · `cwd-missing` · `cwd-not-directory`

**post-create** (회수 결과를 함께 낸다): `herdr-tab-create-failed` · `herdr-tab-create-unparsable` · `herdr-tab-root-pane-occupied` · `herdr-agent-start-failed` · `herdr-agent-start-unparsable` · `herdr-agent-start-pane-drift` · `herdr-agent-start-vanished` · `herdr-agent-start-argv-drift`

뒤의 셋은 **읽을 수 있는데 어긋난** 응답이라 `unparsable`로 뭉개지 않는다 — 오퍼레이터가 할 일이 각각 다르다. `pane-drift`는 우리가 연 pane·terminal·**tab**이 아닌 곳에서 뭔가 떴다는 뜻이고(회수는 **tab create 영수증**에서 시작한다), `agent-start-vanished`는 herdr가 시작했다고 한 그 agent를 **읽을 수 있게** 다시 물었더니 우리 pane의 agent가 아니라고 답했다는 뜻이며, `argv-drift`는 우리가 구성하지 않은 프레이밍으로 형제가 떴다는 뜻이다. `[정정 2026-09-18, sol 재검]` 이 자리에 있던 `witness-missing`은 **퇴역했다** — 읽히지 않는 응답은 형제가 없다는 증거가 아니므로 더 이상 거절이 아니고, 만료는 성공 영수증의 두 낱말로 끝난다: 읽을 수 있는 응답이 우리 pane의 agent를 한 번이라도 다시 묶었으면 **`unavailable`**(세션 id만 못 들었다), 한 번도 못 묶었으면 **`unobserved`**(아무 말도 하지 않는다). 어느 쪽도 회수하지 않는다. `[file:line @ c77af189]` `src/app/agents.rs:197-199`가 echo되는 argv를 **canonical executable + 우리 args**로 정의하므로 이 대조는 추측이 아니다.

**pi-durable layout branch**(§16): pre-mutation `herdr-socket-path-missing` · `codex-caller-cwd-unavailable` · `pi-durable-launcher-missing`과 tmux와 같은 pi-durable preflight 낱말, caller-pane 읽기 실패는 위 `herdr-caller-pane-*` 그대로(단 CLI가 아니라 socket `pane.get`이고, 전송 원인이나 herdr의 well-formed error code/message를 bounded 진단으로 인용해 함께 낸다. `herdr-caller-pane-get-failed`의 수리 문구는 pi/claude-code의 `herdr pane get` CLI 읽기와 pi-durable의 `HERDR_SOCKET_PATH` 읽기를 구분해 말한다), 그리고 layout write 이후의 `herdr-layout-transport-failed` · `herdr-layout-apply-refused` · `herdr-layout-apply-failed` · `herdr-layout-reply-unparsable` · `herdr-layout-reply-drift`. `herdr-backend-unsupported`는 이제 합집합(`HERDR_FRESH_CALL_BACKENDS`) 밖의 backend만 뜻한다.

`placement`는 **정의되어 있기만 하면** 거절한다 — `{}`도 `{tmuxSession:""}`도. 멤버를 읽으면, seat를 요청했다가 오타를 낸 caller가 초록 영수증과 함께 기본 위치의 형제를 받는다.

`herdr-placement-tmux-rejected`가 따로 있는 이유: herdr 안에서 `placement:{tmuxSession}`은 **조용히 무시하면 안 된다.** 무시하면 caller가 요청하지 않은 곳에 형제가 열리는데 호출은 성공으로 보인다. tmux fallback은 없다 — 지원하지 않는 backend도 마찬가지로 이름 붙여 거절하고, 다른 레일로 몰래 보내지 않는다.

## 11. 경계 — 두 레일은 따로 지울 수 있어야 한다

- `herdr-fresh-call.ts`는 **`mux-*`도 `entwurf-*`도 import하지 않는다.** backend argv 방언·프레이밍·nonce는 중립 leaf `fresh-call-composition.ts`에서 공유하고, callback env, pi-durable preflight·runtime, setup 안내도 공통 leaf에서 가져온다.
- 배치 문장은 **레일이 공급한다**. leaf는 빈 문장을 받으면 기본값을 지어내지 않고 던진다 — 한쪽 레일에서 참인 기본값은 다른 쪽에서 거짓말이기 때문이다.
- `entwurf_v2` dispatch 모듈은 herdr를 모른다(S1의 `HP-PLACEMENT-NOT-DISPATCH`와 같은 규율).

## 12. 증거 등급

| 축 | 어디서 |
|---|---|
| argv 문법 · 인코딩 · 파싱 · 거절 · workspace 결속 · 회수 결정 · receipt 모양 | `scripts/check-herdr-fresh-call.ts` (결정론, herdr 바이너리 불필요) |
| 실바이너리 격리 서버 | `scripts/check-herdr-sandbox.ts` (C2a). 샌드박스 `HOME`/`XDG`/`PI_CODING_AGENT_DIR`의 private 서버 + 실제 `herdr integration install pi` + 프로덕션 argv로 만든 tab에 빈 pi 기동 + 그 tab의 pane-레벨 회수. **가짜 herdr 실행파일·가짜 서버는 만들지 않는다** |
| 콜백 왕복 | LIVE (모델 턴이 필요한 순간부터가 LIVE다) |

`[측정]` 기록에 남은 비변이 CLI probe 하나: 존재하지 않는 pane으로 `agent start`를 불러 제어문자 판정이 pane 조회보다 앞선다는 것을 확인했다. 아무것도 만들지 않는 probe는 이 등급에서 허용된다.

## 12.5 운영자의 `claude` 런처 — 이 레일이 픽스처로 가르면 안 되는 한 그루 `[측정 oracle 2026-09-18]`

LIVE 셀은 두 런타임 모두 **운영자의 real HOME**을 쓰고(§ 스모크 머리말, 측정된 결정), herdr 소켓 때문에
셀마다 `XDG_CONFIG_HOME`을 가른다. 그 김에 `XDG_DATA_HOME`까지 갈랐던 것이 사고였다.

벤더는 설치의 두 쪽을 **서로 다른 뿌리**에서 찾는다 `[file:line, claude-code 2.1.267]`:

```js
Wge = () => env.XDG_DATA_HOME ?? join(home, ".local", "share")
EZe = () => join(Wge(), "claude", "versions")   // 버전 저장소 ← XDG_DATA_HOME
TN  = () => join(home, ".local", "bin")          // 런처       ← HOME
```

픽스처 `XDG_DATA_HOME` + real HOME이면 자식은 **빈 저장소 옆의 진짜 런처**를 본다. 그래서 자기를 픽스처
안에 설치하고 `$HOME/.local/bin/claude`를 `<픽스처>/claude/versions/<v>`로 다시 묶는다. **가설이 아니라
일어난 일이다**: 이 스모크의 픽스처 루트 7개가 각각 `claude/versions/2.1.267` + `applications/claude-code-url-handler.desktop`을
담고 있었고, 운영자 런처는 그중 가장 최근 것을 가리키고 있었다(손으로 되돌렸다. `/tmp` 정리 한 번이면
운영자의 `claude`가 죽는 상태였다).

수리는 두 층이고 둘 다 필요하다:

- **원인** — 픽스처의 `xdg-data/claude`를 운영자의 진짜 벤더 데이터 디렉터리로 **심링크**한다. 저장소와
  런처가 다시 같은 설치 안에 놓인다. 나머지 픽스처는 그대로 갈라져 있고, 운영자에게 그 디렉터리가 없으면
  공유할 것도 없으므로 아래 울타리만 남는다. (#67 fence 모듈의 본래 수리는 네 XDG 루트 **parity**지만,
  이 레일은 herdr 소켓 때문에 `XDG_CONFIG_HOME`을 양보할 수 없어 **사고가 난 그 한 그루에만** parity를 준다.)
- **탐지** — `scripts/lib/claude-launcher-fence.ts`의 셋을 그대로 쓴다: 자식이 생기기 전 fail-closed
  preflight, teardown의 integrity oracle(리타깃은 **이 스모크의 실패**다), 그리고 cleanup verdict. 이
  스모크는 픽스처를 증거로 **남기므로** 마지막 것은 삭제를 막는 대신 "이 트리를 지우면 운영자 런처가
  끊긴다"를 이름으로 찍는다.

게이트 쪽 계약은 이름 열거가 아니라 **모집단**이다 — `check-mux-launcher-fence`의
`LAUNCHFENCE-EXPOSED-SMOKE-WIRED`: 픽스처 `XDG_DATA_HOME`을 주는 모든 LIVE 스모크는 이 울타리를 쓰거나,
자기 소스로 참임이 확인되는 면제 사유를 달아야 한다. #67 이후 태어난 레일이 이름 목록 밖에 있었다는 것이
이 claim이 생긴 이유다.

## 13. 게이트 admission — 없음은 SKIP, 깨짐은 FAIL

`check-herdr-sandbox`는 herdr를 **선택적 레일**로 다룬다. 세 갈래뿐이다:

| 상태 | 결과 |
|---|---|
| PATH에 herdr 없음 | `[entwurf:herdr-rail-skip]` 두 줄을 찍고 **exit 0**. 결정론 표면에는 제3의 결과가 없고, 조용한 통과는 초록을 거짓말로 만든다 |
| herdr 없음 + `ENTWURF_REQUIRE_HERDR=1` | **FAIL**. 미래의 CI가 이 파일을 고치지 않고 부재를 빨강으로 바꾸는 손잡이 |
| herdr 있는데 셀을 완주 못함(pi 부재 포함) | **FAIL.** 부재는 선택이지만 고장은 아니다 |

**버전 경계**는 잰 것만 말하며, 축이 둘이다. 플러그인 **admission**은 manifest의 `min_herdr_version = "0.9.0"`이다. 결정론·CI 게이트가 **인증**하는 것은 `scripts/fixtures/herdr-supply.json`이 pin한 정확한 한 버전뿐이다. 현재 pin 대상은 0.9.5이고, 이 핀의 전체 게이트는 그 핀을 들인 SHA의 CI에서 x86_64로 통과했다(CI run 38667564413 at `d8cd8f3`, 12 assertions) — aarch64에서 0.9.5에 있는 것은 비공개 CLI 기준선뿐이고, 0.9.4의 완료된 실행(CI run 38479767989)은 이력이다. `check-herdr-sandbox`의 `[QK:HS-VERSION-BOUNDARY]`는 `herdr <supply.version>`이 아니면 실패한다(`scripts/check-herdr-sandbox.ts:228`). admission 범위 안의 다른 버전은 인증되지 않았다. 그 버전으로 이 게이트를 통과하려면 재측정한 뒤 supply pin을 명시적으로 바꿔야 한다. 이 문서가 그 경계를 소유하며, **entwurf setup은 herdr를 설치하지 않는다**(Hard Rule 17).

**`--approve`는 픽스처 전용이다.** 게이트는 자기 샌드박스의 오퍼레이터이므로 그 한 번의 실행을 스스로 승인할 수 있다. 프로덕션 argv에는 절대 들어가지 않는다 — `project-trust-handler.ts`가 "에이전트는 스스로 신뢰를 승격할 수 없다"를 의도된 보안 비대칭으로 적어 두었고, 런처가 오퍼레이터 대신 승인하면 그 판단을 조용히 가져가는 것이 된다. `[측정]` `--approve`는 `trust.json`을 만들지 않는다.

**C2b는 착지했다.** CI job은 `scripts/fixtures/herdr-supply.json`이 소유하는 정확한 published asset을 `scripts/install-herdr-ci.sh`로 내려받아 sha256 검증한 뒤 `check:full` 전에 PATH에만 노출하고, `ENTWURF_REQUIRE_HERDR=1`으로 부재를 FAIL로 만든다. 로컬에서는 여전히 optional rail의 named SKIP이다. 구조적 제약 하나는 남는다: **스스로 SKIP하는 게이트는 뮤턴트를 실을 수 없다** — SKIP은 exit 0이고, herdr 없는 호스트에서는 모든 뮤턴트가 SURVIVED로 읽힌다. 뮤턴트 lane은 CI admission이 필요한 환경에서만 붙인다.

## 14. LIVE 관측 — 첫 턴, 그리고 왜 침묵했는가 `[측정 oracle 2026-09-18 01:48~02:14, 기전 확정 14:13~15:05]`

이 레일의 콜백 왕복은 LIVE이고(§12), LIVE 다섯 런이 **평균이 아니라 분류표**로 남았다. 같은 코드에서
결과가 갈릴 때 평균은 사실을 지우고, 분류는 다음 측정을 가리킨다.

| run | 자식 결과 | 자식 MCP연결 → 첫 프롬프트 | 진단 |
|---|---|---|---|
| 1 | — | — | `herdr-agent-start-failed [herdr: timeout]`. **모델 거절이 아니다** — 아래 결함 1 |
| 2 `sCzzE0` | **콜백 도착** | **195 ms** | 자식이 `entwurf_peers` → `entwurf_v2` 둘 다 성공. 수용 영수증 |
| 3 `e3aQHQ` | 침묵 | 171 ms | 도구 호출 0 |
| 4 `7yn2Xu` | 침묵 | 132 ms | 180초를 더 기다려도 같음 |
| 5 `5p7T9o` | 침묵 | 106 ms | `agent_status: idle`, `interactive_ready: true`, 터미널 제목 `✳ Entwurf callback with correlation tag` |

이 다섯 줄은 여전히 측정이지만, **지연 열은 결과를 가르지 않는다** — 아래 n=13이 그것을 죽인다.

**죽은 가설 둘**(측정으로 죽었다): "프롬프트가 도착하지 않았다" — 자식은 매 런 `SessionStart` 뒤 ~300 ms에
`UserPromptSubmit`을 entwurf 자신의 hook 저널에 찍는다. "아직 생각 중이었다" — `agent_status: idle`, 턴이 끝나 있다.

**그 선두 가설은 지연이었고, 지연은 틀렸다 `[측정 2026-09-18, n=13]`.** 위 표의 다섯 줄은 "195 ms만
통했다"로 읽혔지만, 같은 종류의 아티팩트를 **n=4가 아니라 n=13**으로 다시 조립하면 성공과 침묵의 지연 분포가
**완전히 겹친다**:

| 지연 | 결과 |
|---|---|
| 52 ms · 63 ms · 73 ms · 112 ms · 147 ms · 191 ms · 196 ms | 콜백 **도착** |
| 94 ms · 106 ms · 133 ms · 146 ms · 153 ms · 171 ms | **침묵** |

52 ms 자식이 콜백했고 94 ms 자식이 침묵했다. 정본은 `.agent-reports/measure-herdr-claude-silent-20260918.md`
(로컬, gitignore)이고, 그 표는 이 스모크가 남긴 픽스처 14개를 전수로 읽은 것이다.

**기전은 deferred tool이다 `[측정 2026-09-18, 격리 probe n=5, sonnet]`.** claude-code 2.1.267은 아직
연결 중인 MCP 서버를 **DEFERRED**로 노출한다 — 도구 **이름은 목록에 있고 스키마는 없다**. 스키마 없이는 호출이
되지 않는다. 다섯 번의 격리 probe에서 `mcp__entwurf-bridge__*`가 **곧바로 호출 가능했던 적은 0회**다(4회
DEFERRED, 1회 아직 connecting). 프레이밍은 "FIRST ACTION … call `entwurf_v2`"라고만 말하고 그것을 호출
가능하게 만드는 한 가지를 말하지 않았다. 부를 수 없는 자식은 텍스트로 답하고 `idle`로 끝난다 — 그게 침묵이다.

**수리는 문장 하나이고 3/3이었다 `[측정, n=3, 같은 모델]`.** claude-code 방언에만 사실 한 줄을 넣는다 —
아직 호출 불가면 서버가 연결 중이거나 도구가 deferred이니 `ToolSearch("select:<callback>,<peers>")`로 먼저
로드하라. 콜백 3/3이 도착했고, 그중 하나는 **782 ms** 자식이었다 — 침묵 런 전부보다 느린데 통했다. 지연 축의
세 번째 반증이다. 그 줄은 `FRESH_CALL_TOOL_LOAD_HINT`가 지고(다른 네 backend는 빈 배열), 계약은
`FRESHCOMP-TOOL-LOAD-HINT-CLAUDE-ONLY`가 진다.

**그 전에 제안됐던 `agent prompt` 2단계 기동은 아래에서 닫혔다** — 모델 턴이 아니라 벤더 소스로, 그리고
**채택 불가**로.

### `agent prompt` 2단계 기동 — 재보고, 다시 버렸다 `[측정 2026-09-18, herdr 소스 @ 7505c08 + 설치본 0.9.1 CLI]`

위 가설의 "값싼 다음 측정"은 **모델 턴 없이** 끝났다. 자식이 콜백하는가보다 앞에 있는 물음이 있었기
때문이다 — `agent prompt`는 무엇을 보내는가.

| 물음 | 측정 | 어디서 `[file:line @ 7505c08]` |
|---|---|---|
| 무엇을 보내나 | 자식 pane의 **PTY에 bracketed paste로 감싼 텍스트 바이트**를 쓰고, **300 ms** 뒤 **Enter 키 인코딩**을 쓴다 | `src/app/api_helpers.rs:25-32`(`\x1b[200~{text}\x1b[201~`)·`:48-58`, `src/app/api/agents.rs:13`·`:195`·`:208-212` |
| 제어문자 거절이 argv와 같은가 | **아니다.** `agent start`는 `args`에 `char::is_control`이 하나라도 있으면 pane 조회 전에 거절하는데(`src/app/agents.rs:159`), `agent.prompt`의 `text`에는 **빈 문자열 검사 하나뿐**이고 제어문자 검사가 아예 없다 | `src/app/api/agents.rs:123-128` |
| 그래서 개행은 통과하나 | 통과한다. 다만 **계약이 아니라 상태다** — bracketed paste가 켜져 있으면 붙여넣기로 들어가고, 꺼져 있으면 `text.as_bytes()` 그대로라 개행 하나하나가 그 자리에서 제출이 된다. 어느 쪽인지는 그 순간 자식 터미널의 모드가 정한다 | `src/app/api_helpers.rs:26-31` |
| 무엇이 ack되나 | 입력이 **쓰였다**는 것. 벤더 help가 스스로 그렇게 적는다 — "before any input is sent", "It does not track turns" | `herdr agent prompt --help` (설치본 0.9.1) |
| 비-PTY 프롬프트 통로가 따로 있나 | 없다. 텍스트를 나르는 API 동사는 `agent.prompt`·`agent.send_keys`·`pane.send_text`·`pane.input.set` 넷이고 **전부 PTY 입력**이다 | `src/api/schema.rs:116-190` |

`agent prompt`는 herdr API 동사이지만 그 아래는 **자식 PTY에 찍는 합성 키 입력**이다. 그러면 2단계 기동은
§3이 이미 이름 불러 버린 통로(「키 입력(`agent prompt`): 터미널 입력이다」, 45행 · `herdr-fresh-call.ts:28`)를
프로덕션 레일로 되살리는 일이고, Hard Rule 16의 「keystrokes are not delivery evidence」를 하필 **첫 턴**에
적용하는 일이다. **구현하지 않았다.** LIVE 3런도 돌리지 않았다 — 채택할 수 없는 경로의 성질을 재는 값이다.

**이 절 이전 판이 §3과 모순돼 있었다.** 같은 문서가 3에서 버린 통로를 14에서 다음 측정으로 제안했다.
규칙의 소유자는 §3이고, 이 절은 그 제안을 측정으로 닫는다. 첫 턴 경주의 남은 적법한 방향은 **프레이밍이
도구 목록보다 먼저 서 있게 만드는 축**이다 — pi-durable의 `--entwurf-bootstrap`과 같은 자리이지, 키 입력이 아니다.

### 이 레일에서만 드러난 결함 셋 `[전부 수리됨, f7f9d8c]`

1. **`agent start`에 `--timeout`을 넘기지 않았다.** herdr는 자기 기본 30초로 포기하고 우리 프로세스 바운드는
   300초에 앉아 있었으므로, 콜드 스타트 중인 **살아 있는** 형제가 회수되지 않은 pane과 함께
   `herdr-agent-start-failed [herdr: timeout]`으로 돌아왔다. 이제 명시적 240초이고 우리 300초 kill보다
   **낮다**: 둘이 경주하면 herdr가 져야 하고, 그래야 이름 붙은 답이 "no exit status"로 바뀌지 않는다
   (`HFC-START-READY-BOUND`). **날것 설치 PC는 정확히 이 콜드 스타트 경우다.**
2. **셀이 자식을 호출자의 시계로 판정했다.** 같은 코드 두 런의 차이가 오직 호출자 launch 시간(56s vs 37s)이었고,
   느린 쪽만 자식에게 충분한 머리시간을 주었다. 자식은 이제 자기 시계로 바운드된다.
3. **오라클이 우리 프롬프트와 모순됐다.** 자식의 첫 도구 호출이 `entwurf_v2`이기를 요구했는데, 프레이밍은
   읽기 전용 확인을 **권유**한다 — Sonnet 자식이 그 권유를 받아들이자 게이트가 우리가 부탁한 행동을
   실패로 읽었다. 이제 읽기 전용 확인을 허용하고, 주장의 대상이던 것만 금지한다.

### 증거 표면 — 자식 transcript는 없다 `[측정 2026-09-18]`

이 스모크의 **모든** claude 세션(호출자·자식, 행동한 것·침묵한 것)이 실HOME `~/.claude/projects/`에도, 격리
XDG 루트 어디에도 없다 — **도구를 두 번 성공시킨 자식조차**. HOME은 이 런타임들에게 실제값이므로 격리
부작용이 아니다. 따라서 이 레일의 증거 표면은 **herdr agent status + entwurf 자신의 hook 저널 둘뿐**이고,
`ab5c860` 이후 LIVE 셀은 매 런 그 둘을 receipts에 적는다. 자식이 무엇을 생각했는지 묻는 가설은 이 레일에서
검증할 수 없다 — 물을 수 있는 것은 자식이 무엇을 **했는지**다.

## 15. same-id pi resume — #157 G1a

> **상태: source `c2032093`에서 native Pi test-owned LIVE n=1 관측(2026-11-01).** 실제 Herdr caller의 public resume → 동일 gid/native session → protocol 응답 → 무턴 transcript bytes → 기억 회수를 PATH 보완 private fixture에서 확인했다. [BASELINE의 날짜별 관측](../BASELINE.md)과 [결정적 receipt](https://github.com/junghan0611/entwurf/issues/157#issuecomment-6553792285)가 범위와 한계를 소유한다. pristine HOME, 다른 backend, timeout 경계 또는 release gate 통과로 확대하지 않는다.

> **Claude Code(#157 stage 4): source 계약과 2026-11-02 test-owned n=1 두 건.** 두 런 모두 pre-final 후보로 실 Herdr 0.9.5 private server에서 공개 resume를 불렀고, pane 직계 자식 = marker owner = kernel pid 조인으로 `receiver-armed`를 냈다. 첫 런(H2)은 recall 미측정이고 둘째 런(N2)은 blind recall까지 쟀다. 두 런의 창 안에서 운영 vendor 설치면이 바뀌었다 — H2에서는 launcher가 그 런의 fixture를 가리키게 됐고(이후 복구), N2에서는 그 런 fixture의 vendor staging 생성과 같은 순간 옛 버전 하나가 사라졌다. 쓴 pid는 둘 다 기록되지 않았다. [BASELINE](../BASELINE.md)이 subject·한계·운영 영향을 소유한다. LIVE·release gate, tmux 경로, 설치된 plugin runtime pin으로 확대하지 않는다.

- **소유.** record·per-gid lock·dormancy 증명·same-gid control socket observation은 그대로 `entwurf-v2-visible-resume.ts`의 것이다. 이 레일의 `herdr-resume-call.ts`는 launch만 한다. rail은 fresh와 **같은** 공통 rail root `fresh-call-dispatch.ts`가 Herdr Core 표식과 정확한 `HERDR_ENV=1`을 함께 읽어 고르되(`selectResumeRail`; 둘 다 있으면 `rail-markers-ambiguous`로 거절), fresh와 분리된 resume 진입점 `dispatchResumeLaunch`에서 고른다. 고정 tmux launch 매핑을 그 진입점에 넘기는 것은 공유 launcher `visible-resume-launch.ts`(#173; #180부터는 도구 `entwurf_resume_call`만 쓴다. 사람 명령 `entwurf resume`은 `resume-in-place.ts`로 그 터미널에서 연다)이고, 이 모듈도 bridge(`mcp/entwurf-bridge/src/index.ts`)도 rail 사실이나 herdr 모듈을 직접 알지 않는다. v2는 herdr 모듈을 import하지 않고, 어느 레일이 돌았는지는 launch handle의 `rail`로만 안다.
- **agent start는 pi만.** pi-durable resume은 agent kind가 없어 이 agent start 경로가 아니라 §17의 `layout.apply`로 간다. Claude Code resume의 observation은 receiver marker owner pid를 연 pane의 **직계 자식** pid와 조인하는데, agent start는 명령을 pane의 셸에 입력하므로 그 직계 자식은 셸이다. 그래서 herdr 안의 Claude Code는 §17과 같은 `layout.apply` 한 번으로 열고(argv 벡터의 프로그램이 pane의 직계 자식이 된다), 만든 pane에 `pane.process_info`를 한 번 읽어 그 pid를 v2에 넘긴다(#157 stage 4). 읽지 못하면 관측은 `pane-process-unread`로 끝나며 기다리지도 닫지도 재시도하지도 않고, tmux로 가지 않는다. v2는 Claude Code launch handle을 tmux와 이 layout handle로 좁히며, 다른 handle이 오면 관측하지 않고 이름 붙여 throw한다.
- **재사용과 비재사용.** context, cwd 분류, caller `pane get`, tab create 응답 파서, `agent start` argv와 응답 파서, argv echo 대조, herdr 오류 코드, 조건부 회수(`reclaim` → `decideConditionalClose`)는 §5–§7의 것을 그대로 쓴다. fresh의 tab create **builder**는 callback env를 계약으로 싣기 때문에 쓰지 않는다. resume에는 callback·nonce·task·prompt·model override가 없고, runtime argv는 v2가 record에서 만든 그대로다. birth framing과 settle witness도 없다.
- **argv.** `tab create --workspace <caller workspace> --no-focus --cwd <transcript header cwd> --env PI_SESSION_ID= --env PI_AGENT_ID=` 다음 `agent start entwurf-resume-<16hex> --kind pi --pane <root pane> --timeout 240000 -- <record runtime argv>`. agent 이름은 호출마다 무작위이고 주소가 아니다.
- **결과 셋.** 생성 전 거절은 v2의 `launch-refused`(아무것도 없다). tab create 이후 실패는 v2의 `launch-failed`로, herdr 코드·recovery(`none` / `unknown` / `closed` / `orphan-unreclaimed`)·읽힌 경우의 생성 좌표를 원형 그대로 운반하며 "No window was opened"라고 말하지 않고 관측도 시작하지 않는다. launch 성공 뒤에만 독립 관측(same-gid socket)이 돈다. herdr의 ready와 `agent_session`은 garden 주소 가능성이 아니므로 기다리지 않는다. 관측 timeout이면 tab은 남고 lock은 풀리며 재시도·kill은 없다.
- **증거 등급.** 결정론 증명은 `pi-extensions/lib/herdr-resume-call.test.ts`(herdr 응답 표, 바이너리 없음), `entwurf-v2-visible-resume.test.ts`의 herdr describe 블록, 공통 root의 resume rail 선택을 재는 `check-fresh-call-dispatch`의 `FCD-RESUME-RAIL-SHARED`, 공유 launcher의 위임을 재는 `check-mux-resume-call`의 `MUXRESUME-HERDR-COMPOSED`다. Claude Code layout 경로는 `herdr-resume-call.test.ts`의 `HRESUME-CC-LAYOUT-VECTOR`·`HRESUME-CC-PANE-CHILD`·`HRESUME-CC-FAILURE-SHARED`와 v2의 `V2RESUME-CC-HERDR-JOIN`·`V2RESUME-CC-HERDR-PROCESS-UNREAD`·`V2RESUME-CC-HERDR-RENDER`가 잰다. 실 Herdr 0.9.5/aarch64와 native Pi 1.4.0 설치 provenance의 n=1은 위 BASELINE에 별도 기록했다. product socket observation은 connect 수락이고, 그 런의 별도 owner `get_info` 응답·무턴 byte 비교·recall은 서로 다른 추가 증거다. 후속 post-stop root snapshot과 절차 예외를 보존하며, 이 관측은 영구 smoke gate나 release acceptance를 뜻하지 않는다.

## 16. pi-durable — `layout.apply` 한 번, #157 A-L1

> **상태: source 계약과 후보별 증거를 구분한다.** 이 절은 beside test와 기존 게이트가 재는 계약이다. 이전 A-L1 R13의 공개 pi-durable fresh n=1과 A-L1x R2의 공개 Pi caller-cwd n=1은 [BASELINE receipts](./baseline-receipts.md)의 날짜·subject·한계로 별도 기록했다. 후속 B3 owner-fence/supply가 합성된 현재 후보의 Native LIVE나 stage3 acceptance로 승계하지 않는다. G2/G3 raw 관측(herdr 0.9.5 aarch64, `[blob 2ecf19a9]` 고정본 소스, 바이너리 번들 schema protocol 22)은 설계 근거다. vendor encoder(`responses.rs`)와 Layout schema 원천 파일은 읽지 않았다.

- **왜 다른 길인가.** herdr에는 pi-durable agent kind가 없다. `--kind pi`로 위장하면 herdr가 pi 프로그램을 그 이름으로 띄운다. 문서화된 CLI에는 layout mutation이 없고, argv **벡터**를 새 tab에서 exec하는 herdr 면은 `layout.apply`뿐이다(app-api-layouts.rs:117-140, pane.rs:2456-2500 — shell도 PTY 키 입력도 없다). 그래서 이 branch는 herdr CLI를 한 번도 부르지 않는다.
- **세 집합, 한 곳.** `scripts/herdr-rails.mjs`가 `HERDR_AGENT_START_BACKENDS`(pi, claude-code — `HERDR_AGENT_KIND`·`HERDR_CANONICAL_EXECUTABLE`의 key는 이것뿐), `HERDR_LAYOUT_LAUNCH_BACKENDS`(pi-durable), 그 합집합 `HERDR_FRESH_CALL_BACKENDS`(admission·거절 hint·metadata가 읽는다)를 따로 적는다. 두 launch 집합은 서로소다.
- **순서가 논증이다.** 공유 입력 계약 → cwd 선택과 분류 → `HERDR_SOCKET_PATH`(비어 있지 않은 절대경로, 아니면 `herdr-socket-path-missing` — 추측·탐색·기본값 없음) → 프레이밍 → tmux와 같은 pi-durable preflight(provider 분리 · 첫 입력 상한 · package · carrier/SDK verdict · unit) → 이 패키지 자신의 `run.sh`가 실행 가능한 regular file인지(`pi-durable-launcher-missing`, PATH 조회로 대체하지 않는다) → argv와 env 구성 → 같은 endpoint로 `pane.get` 한 번 → `layout.apply` 한 번. auth·login probe는 없다.
- **한 endpoint.** caller-pane 읽기와 mutation은 같은 명시 endpoint `HERDR_SOCKET_PATH`로 간다 — CLI로 읽고 socket으로 쓰면 각각 다른 서버에 닿을 수 있고, 거기서 `w1`은 다른 workspace다. 두 연결은 restart/rebind를 가로지르는 server-generation 불변을 **세우지 않는다**: 상속된 env 쌍(`HERDR_PANE_ID`, `HERDR_SOCKET_PATH`)의 유효성과 이 호출 동안의 endpoint 연속성은 이름 붙인 **가정**이고, generation·liveness manager는 더하지 않는다. `pane.get`도 물리적으로는 socket write이므로, 아래의 "정확히 하나"는 언제나 layout **mutation** write 하나를 뜻한다.
- **요청.** `{workspace_id: <읽은 workspace>, focus: false, root: {type: "pane", cwd: <명시>, command: [<pkg>/run.sh, "pi-durable", "--provider", …, "--entwurf-bootstrap", <payload>], env: {PI_SESSION_ID: "", PI_AGENT_ID: "", <callback 쌍>}}}`. 고정 packet builder 둘뿐이고 `tab_id`·label·split·ratio는 표현할 수 없다. 범용 RPC method·env·argv 공개면은 없다.
- **payload의 제어문자는 거절이 아니다.** 이 exec 경로에는 자기 Cc 규칙이 없다(pinned `layout_command`는 빈 벡터만 거부). 그래서 기존 `escapeRemainingControlChars`를 bootstrap payload 원소 **자기 층**에 적용해 DEL·C1까지 ASCII `\uXXXX`로 싣고, 기존 decoder(`bootstrap-payload.ts` `decodeBootstrapPayload`)가 원 프레이밍을 바이트 그대로 돌려받는다. 바깥 request JSON만 이스케이프하면 herdr의 decode가 그것을 다시 literal로 되돌린다. task 안의 NUL도 JSON escape로 전달되며, 실제 exec argv의 NUL과 다르다.
- **cwd는 항상 명시한다.** herdr의 생략 기본값은 대상 workspace의 **focused pane** cwd(app-api-layouts.rs:343-365)라 caller와 무관하다. 요청 cwd → 알려진 Codex caller의 **record** cwd → (Codex가 아닌 caller만) 이 프로세스 cwd. Codex caller에게 record cwd가 없으면 `codex-caller-cwd-unavailable`이고 프로세스 cwd로 조용히 넘어가지 않는다 — 그 프로세스의 디렉터리는 app-server의 것이다(#95 lane C). herdr의 `cwd`/`foreground_cwd`는 view라 쓰지 않는다. dispatch root는 herdr 쪽 요청을 `...request`가 아니라 **명시 field 목록**으로 만들어 thread id를 넘기지 않고, "record-backed Codex 시민인가"라는 boolean과 그 record cwd만 넘긴다(thread id는 tmux seat 입력으로 남고 tmux 요청은 그대로다). 이것은 Codex-in-herdr placement 인증이 아니다.
- **파서는 authority-bearing reduction이다**, vendor-schema validator가 아니다. envelope 먼저: top-level non-array object, 정확한 id, `result` XOR `error`(schema가 아니라 Entwurf 자체의 strict acceptance 정책), error arm은 비어 있지 않은 `code` 문자열과 `message` 문자열. `pane_info`는 `pane_id`·`terminal_id`·`tab_id` 비어 있지 않은 문자열, `focused` boolean, `revision` 0 이상 안전 정수, `agent_status`는 **존재만** 확인하고 해석·인증하지 않으며, `pane_id`가 caller와 같고 `workspace_id`가 비어 있지 않아야 한다. pane·layout·root는 non-null non-array object여야 하고, 아니면 거절 또는 unknown이다.

| layout 결과 | recovery | nonce |
|---|---|---|
| `pane.get` 실패(전송 · error arm · 파싱 · drift · workspace 없음) | 거절 — layout write 0 | 없음 |
| layout 연결 자체가 생기지 않음(`connect-failed`) | none · `herdr-layout-transport-failed` | 없음 |
| well-formed 일치 error, code ∈ {`workspace_not_found`, `invalid_layout`, `invalid_env`} — pinned handler가 첫 생성 전에만 내는 코드 | none · `herdr-layout-apply-refused` | 없음 |
| 그 밖의 code(`layout_apply_failed` 포함 — :143/:158/:196 및 생성 이후) | unknown · `herdr-layout-apply-failed` | 있음 |
| 연결 뒤 I/O 오류 · timeout · oversize · 개행 전 EOF | unknown · `herdr-layout-transport-failed` | 있음 |
| envelope 불량(양 arm · code/message 누락·타입 · null/array arm · 다른 id · JSON 아님) | unknown · `herdr-layout-reply-unparsable` | 있음 |
| success인데 이 launch의 echo가 아님 | unknown · `herdr-layout-reply-drift` | 있음 |
| `layout_apply` · 요청한 workspace · tab · boolean `zoomed` · root pane = `focused_pane_id` · cwd와 argv 정확한 echo | launch receipt | receipt |

  unknown은 **재전송 0, 닫기 0**이다. 연결 뒤의 unknown이 아는 것은 layout write가 **시도되었고** herdr에 닿았을 **수 있다**는 것뿐이고 — I/O 실패는 전체 전달 전에 일어날 수 있다 — 전달되었다고 말하지 않는다. 그런 unknown만 "형제가 아직 nonce로 콜백할 수 있다"고 말한다. 회수는 없다: layout 응답은 terminal id를 주지 않으므로 이 branch에는 create-receipt terminal이 없고, 따라서 연 것을 닫을 권한도 없다. echo는 실행 증거가 아니다.
- **진단은 표시용으로만 자른다.** 보고된 문자열(전송 원인 · code · message · workspace · tab · pane — caller-pane 읽기 거절에도 실린다)은 각각 256자에서 자르고(surrogate 쌍을 쪼개지 않는다) JSON 인용으로 렌더한다. 원시 응답 줄 전체에는 `HERDR_MAX_OUTPUT_BYTES` 바이트 상한이 있고, 넘으면 잘라 읽지 않고 `oversize`다. 그 줄의 바이트는 한 decode leaf(`decodeHerdrReplyBytes`)에서 모두 이어 붙인 뒤 한 번만 UTF-8로 읽는다. 모든 비교는 자르기 전의 완전한 원값으로 한다. 잘렸거나 미검증인 보고 값이 launch receipt·placement·close 권한으로 승격되는 경로는 없다.
- **receipt.** `launch: "layout-apply"`, model, cwd와 그 출처(`requested` / `codex-caller-record` / `caller-process`), runtime(`run.sh`), workspace·tab·pane(view), nonce. `focus: false`는 **요청값**이고 layout의 `focused_pane_id`는 tab 내부 focus라 tab이 실제로 unfocused라는 증명이 아니다 — receipt는 "requested unfocused + returned coordinates"까지이고 실제 view는 별도 LIVE의 몫이다. herdr에 agent kind가 없으니 herdr detection도 없고, peers placement 열은 unobserved로 읽힌다. 주소는 언제나 콜백 sender envelope이다.
- **두 후속 leaf.**
  - **A-L2 — RAILS 두 도메인.** status pane의 RAILS block은 공개 fresh-call 집합 셋을 두 그룹으로 보인다: agent start(`pi`, `claude-code`)와 layout 요청 하나(`pi-durable`). 각 backend 줄은 `RAIL_ENTRY_NOTE`와 `MODEL_SYNTAX_EXAMPLE` 한 줄씩이며, pi-durable 줄은 이 plugin이 activate하는 integration이 아니고 herdr agent kind가 없어 감지도 session 연결도 없다고 말한다. install narration은 이번 설치가 activate한 integration만 말하므로 agent-start 쪽만 다룬다.
  - **A-L1x — agent start의 caller cwd.** pi/claude-code의 `tab create`도 이제 항상 `--cwd`를 보낸다. 선택은 layout과 같은 `chooseHerdrLayoutCwd`다: 요청 cwd → 알려진 Codex caller의 record cwd(없으면 `codex-caller-cwd-unavailable`, 프로세스 cwd fallback 없음) → 그 밖의 caller는 이 프로세스 cwd. receipt는 cwd와 그 출처를 항상 싣는다. agent start argv·kind·model·identity·reclaim은 바뀌지 않았다. 일반 Pi caller의 생략 cwd는 A-L1x R2 n=1로 BASELINE에 별도 기록했다. Claude Code와 Codex caller의 경로는 source 계약이며 LIVE 미측정이고, 현재 B3 합성 후보의 Native LIVE를 뜻하지 않는다.
- **증거 등급.** 결정론: `pi-extensions/lib/herdr-layout-fresh-call.test.ts`(HLFC-*, 주입 endpoint 표와 실제 unix socket 위 production client, 이 coordinate는 `check-herdr-fresh-call`), `check-herdr-fresh-call`의 `HFC-PILOT-CLOSED`·`HFC-RAIL-IMPORT-FENCE`, `check-fresh-call-dispatch`의 `FCD-HERDR-PI-DURABLE-LAYOUT`·`FCD-HERDR-NO-THREAD-ID`. 이전 후보의 실 Herdr pi-durable 기동·콜백과 Pi caller-cwd 관측은 위 BASELINE의 R13/R2 범위만 인정하며, 현재 B3 합성 후보의 Native LIVE는 미측정이다.

## 17. same-id pi-durable resume — `layout.apply` 한 번, #157 B3

> **상태: source 계약과 후보별 증거를 구분한다.** 결정론 증명은 이 절이 이름 붙인 beside test와 로컬 FULL/package floor다. 공개 Herdr resume n=1은 최종 후보보다 앞선 후보(82b5ec36, 합성 fixture caller, [BASELINE receipts](./baseline-receipts.md))에서 잰 것이고, 최종 후보의 Native LIVE·tmux 경로·release gate로 승계하지 않는다.

- **소유.** record·per-gid lock·owner fence 예약(reserve)·철회(withdraw)·adoption observation은 `entwurf-v2-visible-resume.ts`의 것이다. 이 레일은 launch만 한다. 공통 rail root의 `launchHerdrResume`이 backend `pi-durable`을 §15의 agent start가 아니라 `herdrPiDurableResumeCall`로 보낸다 — herdr에 pi-durable agent kind가 없는 이유(§16)가 그대로다.
- **요청.** §16의 layout primitive를 그대로 쓰는 `layout.apply` 한 번. command는 `[<pkg>/run.sh, "pi-durable", "--entwurf-adopt", <닫힌 context>]`이고 그 argv는 v2가 예약에서 만든 그대로 통과한다. cwd는 예약된 record의 cwd, env map은 정확히 identity scrub(`PI_SESSION_ID: ""`, `PI_AGENT_ID: ""`)과 고정 다섯 이름(`PI_CODING_AGENT_DIR`과 네 `ENTWURF_META_*_DIR`)이다. callback·nonce·task·prompt·model은 없다. `--entwurf-adopt`는 bridge 전용 launch이지 운영자 selector가 아니다.
- **결과 셋.** layout write 전의 거절(context, cwd, socket path, package·carrier/SDK verdict, launcher, argv/env 제어문자, caller `pane.get`)은 v2에서 `launch-refused`이고 v2가 자기 예약을 철회한다. write 뒤는 §16 표의 같은 분류기라 `none` 또는 `unknown`뿐이며, 실패는 rail `herdr-layout`으로 표시되어 v2 receipt가 tab create 단계가 아니라 layout.apply 단계를 말한다. `none`이면 철회, `unknown`이면 예약을 유지하고 그 사실과 holder pid를 말한다. 성공 handle도 rail `herdr-layout`이고 agent 이름·terminal id가 없다.
- **관측.** launch 뒤 v2가 예약의 claim을 한 번의 고정 대기로 읽는다: 자식이 이 예약을 adopt했는가(`adopted`)는 readiness·liveness·attach·recall이 아니다. `not-yet-adopted`면 tab은 보이고, 예약이 adopt되지 않은 채 살아 있는 bridge 아래 있는 동안 같은 id의 resume은 거절되며 예약은 저절로 지워지지 않는다. herdr의 ready나 agent 상태는 읽지 않는다.
- **증거 등급.** 결정론: `pi-extensions/lib/herdr-resume-call.test.ts`의 `HRESUME-PD-*`(라우팅·write 전 거절·layout packet·성공 receipt·write 확실성·실패 rail), `entwurf-v2-visible-resume.test.ts`의 `V2RESUME-PD-*`. 공개 n=1은 위 상태 줄의 범위를 넘지 않는다.
