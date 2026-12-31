                                                             
                                                                
import { CodemodeSandbox } from "@earendil-works/pi-codemode";
import {
	createRegistry,
	               
	               
	                     
	              
	              
} from "@earendil-works/pi-durable";
import { CODEMODE_TOOL_NAME, createCodemodeExtension } from "@earendil-works/pi-durable/codemode";
import { NodeExecutionEnv } from "@earendil-works/pi-durable/env/node";
import { CodingTools } from "@earendil-works/pi-durable/tools";
import { applyHttpProxySettings, configureHttpDispatcher } from "entwurf-pi-dist:core/http-dispatcher.js";
import { findInitialModel, resolveCliModel } from "entwurf-pi-dist:core/model-resolver.js";
                                                                
                                                                      
import { createPiPrompt } from "./prompt.js";

/** pi's HTTP setup: proxy, idle timeouts, and one undici for fetch. Without it, some provider streams break off. */
export function configureHarnessHttp(settingsManager                 )       {
	applyHttpProxySettings(settingsManager.getGlobalSettings().httpProxy);
	configureHttpDispatcher(settingsManager.getHttpIdleTimeoutMs());
}

/** Harness settings read at every use from pi's settings as loaded at startup. */
export function createHarnessSettings(settingsManager                 )                  {
	return {
		get stream() {
			const provider = settingsManager.getProviderRetrySettings();
			const idle = settingsManager.getHttpIdleTimeoutMs();
			return {
				transport: settingsManager.getTransport(),
				timeoutMs: provider.timeoutMs ?? (idle === 0 ? 2147483647 : idle),
				maxRetryDelayMs: provider.maxRetryDelayMs,
				...(provider.maxRetries === undefined ? {} : { maxRetries: provider.maxRetries }),
			};
		},
		// Pi's own compaction settings, which carry no background policy: the SDK supplies its default background,
		// threshold, overflow and manual compaction (#146; #143 had forced background compaction off).
		get compaction() {
			return settingsManager.getCompactionSettings();
		},
		get retry() {
			return settingsManager.getRetrySettings();
		},
		get steeringMode() {
			return settingsManager.getSteeringMode();
		},
		get followUpMode() {
			return settingsManager.getFollowUpMode();
		},
	};
}

/** The VM memory limit pi gives a Code Mode script. */
const CODEMODE_MEMORY_LIMIT_BYTES = 256 * 1024 * 1024;

/** Whether pi's own tool selection, the profile's `defaultTools` with the project's on top, names Code Mode. */
function codemodeSelected(settingsManager                 )          {
	return settingsManager.getDefaultTools()?.includes(CODEMODE_TOOL_NAME) === true;
}

/**
 * The SDK's Code Mode as pi's `codemode.mode` `on`: one more tool beside the direct ones, whose scripts call the
 * session's callable tools (#189). Of `defaultTools` only the `codemode` entry is read here. It needs no close of its
 * own: a run's worker ends with the run, and the Harness's close aborts the runs.
 */
function createCodemode(settingsManager                 )            {
	const inlineBudget = settingsManager.getSettings().codemode?.inlineBudget;
	return createCodemodeExtension({
		sandbox: new CodemodeSandbox({ memoryLimitBytes: CODEMODE_MEMORY_LIMIT_BYTES }),
		...(typeof inlineBudget === "number" && Number.isFinite(inlineBudget) && inlineBudget >= 0
			? { inlineBudget }
			: {}),
	});
}

/**
 * Refuses a contact that would hand its mail drain to scripts. Reading marks the letters read, so the contact offers
 * `entwurf_inbox_read` to the model alone; the SDK reads a missing `callers` as both. A contact built before Code Mode
 * carries none, and beside this carrier it would open the drain without a word.
 */
export function assertInboxModelOnly(settingsManager                 , extensions                      )       {
	if (!codemodeSelected(settingsManager)) return;
	for (const { name: extension, tools = [] } of extensions) {
		for (const { name, callers } of tools) {
			if (name !== "entwurf_inbox_read" || (callers?.length === 1 && callers[0] === "model")) continue;
			throw new Error(
				`codemode-inbox-not-model-only: ${extension} offers entwurf_inbox_read to Code Mode scripts, which could mark mail read and drop it. If that is Entwurf's own contact, its compiled bridge may be older than this carrier: reinstall Entwurf, or run \`pnpm run build-bridge\` in a checkout`,
			);
		}
	}
}

/** What a selected Code Mode does not honor of pi's settings, to be said on screen; undefined when nothing. */
export function codemodeWarning(settingsManager                 )                     {
	if (!codemodeSelected(settingsManager) || settingsManager.getSettings().codemode?.mode !== "only") return undefined;
	return 'codemode.mode "only" is not supported in pi-durable: Code Mode is on and the direct tools stay offered.';
}

/** A registry with pi's coding tools and system prompt, and Code Mode when pi's settings select it. */
export function createCodingRegistry(settingsManager                 , cwd        )           {
	const registry = createRegistry();
	registry.install(CodingTools);
	registry.install(createPiPrompt(settingsManager, cwd));
	if (codemodeSelected(settingsManager)) registry.install(createCodemode(settingsManager));
	return registry;
}

/** One execution environment per directory, shared by every conversation in it. */
export class ExecutionEnvs {
	         #defaultCwd        ;
	         #envs = new Map                          ();

	constructor(defaultCwd        ) {
		this.#defaultCwd = defaultCwd;
	}

	         env = ({ cwd = this.#defaultCwd }           )                   => {
		let env = this.#envs.get(cwd);
		if (env === undefined) {
			env = new NodeExecutionEnv({ cwd });
			this.#envs.set(cwd, env);
		}
		return env;
	};

	async cleanup(context         )                {
		const envs = [...this.#envs.values()];
		this.#envs.clear();
		for (const env of envs) await env.cleanup(context);
	}
}

                               
	                          
	                                            
	                                  
 

/** The model a new root conversation starts with: an explicit `--provider`/`--model`, or pi's default resolution. */
export async function findInitialAgentModel(
	settingsManager                 ,
	modelRuntime              ,
	cli                                                         ,
)                        {
	if (cli !== undefined) {
		const resolved = resolveCliModel({ cliProvider: cli.provider, cliModel: cli.model, modelRuntime });
		if (resolved.error !== undefined || resolved.model === undefined) {
			throw new Error(`Could not resolve model: ${resolved.error ?? cli.model}`);
		}
		return {
			model: { provider: resolved.model.provider, modelId: resolved.model.id },
			...(resolved.thinkingLevel === undefined ? {} : { thinkingLevel: resolved.thinkingLevel }),
		};
	}
	const initial = await findInitialModel({
		scopedModels: [],
		isContinuing: false,
		defaultProvider: settingsManager.getDefaultProvider(),
		defaultModelId: settingsManager.getDefaultModel(),
		defaultThinkingLevel: settingsManager.getDefaultThinkingLevel(),
		modelRuntime,
	});
	return {
		...(initial.model === undefined
			? {}
			: {
					model: { provider: initial.model.provider, modelId: initial.model.id },
					thinkingLevel: initial.thinkingLevel,
				}),
		...(initial.fallbackMessage === undefined ? {} : { fallbackMessage: initial.fallbackMessage }),
	};
}
