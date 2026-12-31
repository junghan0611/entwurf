                                                                                                     
             
	               
	            
	           
	          
	          
	              
	               
	           
                                    
import {
	Box,
	               
	Container,
	               
	fuzzyFilter,
	getKeybindings,
	Input,
	Markdown,
	ProcessTerminal,
	ScrollView,
	                
	SelectList,
	                     
	Spacer,
	                
	setCapabilityOverrides,
	setKeybindings,
	              
	Text,
	TruncatedText,
	TuiAltScreen,
	VStack,
	visibleWidth,
} from "@earendil-works/pi-tui";
import { getAgentDir } from "entwurf-pi-dist:config.js";
import { KeybindingsManager } from "entwurf-pi-dist:core/keybindings.js";
                                                                      
import { createAllToolRenderers } from "entwurf-pi-dist:core/tools/renderers/index.js";
import { AssistantMessageComponent } from "entwurf-pi-dist:modes/interactive/components/assistant-message.js";
import { CustomEditor } from "entwurf-pi-dist:modes/interactive/components/custom-editor.js";
import { DynamicBorder } from "entwurf-pi-dist:modes/interactive/components/dynamic-border.js";
import { formatTokens } from "entwurf-pi-dist:modes/interactive/components/footer.js";
import { keyText } from "entwurf-pi-dist:modes/interactive/components/keybinding-hints.js";
import {                       WorkingStatusIndicator } from "entwurf-pi-dist:modes/interactive/components/status-indicator.js";
import { ToolExecutionComponent,                    } from "entwurf-pi-dist:modes/interactive/components/tool-execution.js";
import { UserMessageComponent } from "entwurf-pi-dist:modes/interactive/components/user-message.js";
import { editInExternalEditor, stopForExternalEditor } from "entwurf-pi-dist:modes/interactive/external-editor.js";
import { getEditorTheme, getMarkdownTheme, initTheme, theme } from "entwurf-pi-dist:modes/interactive/theme/theme.js";
import { InteractiveThemeController } from "entwurf-pi-dist:modes/interactive/theme/theme-controller.js";
import {                      readClipboardImage } from "entwurf-pi-dist:utils/clipboard-image.js";
import { RESTING_REASONS, RootStatusSink, rootStatusFact } from "./program-status.js";
import {
	agentOf,
	                       
	                 
	                       
	            
	                 
	                 
	sameTarget,
} from "./runtime.js";

const SELECT_THEME                  = {
	selectedPrefix: (text) => theme.fg("accent", text),
	selectedText: (text) => theme.fg("accent", text),
	description: (text) => theme.fg("muted", text),
	scrollInfo: (text) => theme.fg("dim", text),
	noMatch: (text) => theme.fg("warning", text),
};

/** A filterable list in place of the editor. */
class ListSelector extends Container                      {
	         #input = new Input();
	         #listContainer = new Container();
	         #items              ;
	         #onSelect                         ;
	         #onCancel            ;
	#list            ;
	#focused = false;

	constructor(title        , items              , onSelect                         , onCancel            ) {
		super();
		this.#items = items;
		this.#onSelect = onSelect;
		this.#onCancel = onCancel;
		this.#list = this.#build(items);
		this.addChild(new DynamicBorder());
		this.addChild(new Spacer(1));
		this.addChild(new Text(theme.fg("accent", theme.bold(title)), 1, 0));
		this.addChild(this.#input);
		this.addChild(new Spacer(1));
		this.addChild(this.#listContainer);
		this.addChild(new DynamicBorder());
	}

	get focused()          {
		return this.#focused;
	}
	set focused(value         ) {
		this.#focused = value;
		this.#input.focused = value;
	}

	handleInput(data        )       {
		const keybindings = getKeybindings();
		const forwarded = ["tui.select.up", "tui.select.down", "tui.select.confirm", "tui.select.cancel"]         ;
		if (forwarded.some((action) => keybindings.matches(data, action))) {
			this.#list.handleInput(data);
			return;
		}
		this.#input.handleInput(data);
		const query = this.#input.getValue();
		const filtered =
			query.length === 0 ? this.#items : fuzzyFilter(this.#items, query, (item) => `${item.label} ${item.value}`);
		this.#list = this.#build(filtered);
	}

	#build(items              )             {
		const list = new SelectList(items, 10, SELECT_THEME);
		list.onSelect = (item) => this.#onSelect(item.value);
		list.onCancel = this.#onCancel;
		this.#listContainer.clear();
		this.#listContainer.addChild(list);
		return list;
	}
}

/**
 * Choose one of the sessions `--resume` lists (#143) before any of them opens: the /agents list on a screen of its
 * own, stopped before the session's TUI starts. Resolves the chosen value, or undefined when cancelled.
 */
export function pickDurableSession(title        , items              )                              {
	initTheme();
	const ui = new TuiAltScreen(new ProcessTerminal(), false, getAgentDir());
	setKeybindings(KeybindingsManager.create());
	return new Promise((resolve) => {
		let done = false;
		const finish = (value                    )       => {
			if (done) return;
			done = true;
			ui.stop();
			resolve(value);
		};
		const selector = new ListSelector(title, items, finish, () => finish(undefined));
		ui.addChild(selector);
		ui.setFocus(selector);
		ui.start();
	});
}

/** The summary that replaced earlier context: collapsed to one line until expanded. */
class CompactionComponent extends Box {
	         #summary        ;

	constructor(summary        , expanded         ) {
		super(1, 1, (text) => theme.bg("customMessageBg", text));
		this.#summary = summary;
		this.setExpanded(expanded);
	}

	setExpanded(expanded         )       {
		this.clear();
		this.addChild(new Text(theme.fg("customMessageLabel", theme.bold("[compaction]")), 0, 0));
		this.addChild(new Spacer(1));
		this.addChild(
			expanded
				? new Markdown(this.#summary, 0, 0, getMarkdownTheme(), {
						color: (text        ) => theme.fg("customMessageText", text),
					})
				: new Text(
						theme.fg("customMessageText", "Earlier context summarized (") +
							theme.fg("dim", keyText("app.tools.expand")) +
							theme.fg("customMessageText", " to expand)"),
						0,
						0,
					),
		);
	}
}

/** The line a running subagent's tool call shows until its output arrives. It names no command (#178). */
export function subagentWorkingText(child        )         {
	return `Subagent ${child} is working.`;
}

/**
 * The footer's hint line after the conversation label: the model, the thinking level and the keys and commands
 * worth a reminder. `/agents` is not among them (#178): the command still works when typed, it is only not advertised.
 */
export function durableFooterHints(parts   
	                       
	                          
	                               
	                             
	                          
	                        
	                       
 )         {
	return ` · ${parts.model} · thinking:${parts.thinking} (${parts.thinkingCycle}) · ${parts.modelSelect} or /model · /compact · /tasks · ${parts.followUp} follow-up · ${parts.editor} edit draft · ${parts.clear} exit`;
}

                           
	                           
	                             
	              
	             
	                    
	                      
	                                                                                                    
	                    
	                                                                                                                                          
	                                                                      
 

/** What the session's screen supplies itself: the two lists it mounts, and its exit. */
                                      
	                    
	                           
	             
 

/** The decoded size of a base64 payload, for a label that never carries the payload itself. */
function decodedBytes(data        )         {
	const padding = data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0;
	return Math.floor((data.length * 3) / 4) - padding;
}

function mebibytes(bytes        )         {
	return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

/**
 * This screen's own bounds on pasted images; no provider states them. `readBytes` refuses a clipboard image right after
 * the reader returns it, before this app copies or fits it; it does not bound the reader (wl-paste, xclip, the native
 * clipboard), which has already held what it read. `images` and `draftBytes` bound what may wait: how many fitted
 * images, and their base64 together.
 */
export const PASTE_LIMITS = { readBytes: 32 * 1024 * 1024, images: 8, draftBytes: 24 * 1024 * 1024 }         ;

const PASTE_DROPPED =
	"Paste discarded: the shown conversation changed, the paste was dropped, or the screen closed while the image was read.";

/**
 * Images pasted into the editor and not yet sent, all fitted for ONE target: the conversation shown, its model and
 * that model's limits when the first was pasted. They leave only when an input carrying them is admitted, or the user
 * drops them; a refused send leaves them where they are. One clipboard read at a time, and one send at a time,
 * reserved synchronously, so a second key press cannot send the same images again. A switch of the shown
 * conversation, /detach and close let go of a read in flight: what it returns is discarded. What it shows is each
 * image's type and size, never its data.
 */
export class ImageDraft {
	#images                = [];
	/** Moved by a switch of the shown conversation, /detach and close: a read begun before is let go. */
	#epoch = 0;
	#shown                            ;
	#closed = false;
	/** The epoch a read in flight began in, let go or not: a second read waits for it to return. */
	#reading                    ;
	#sending                                    ;
	/** Switches of the shown conversation asked for and not yet done. */
	#switching = 0;
	#listener             = () => {};

	onChange(listener            )       {
		this.#listener = listener;
	}

	/** What the waiting images were fitted for. */
	get target()                          {
		return this.#images[0]?.target;
	}

	get images()                         {
		return [...this.#images];
	}

	/** A read that still counts is in flight. */
	get reading()          {
		return this.#reading !== undefined && this.live(this.#reading);
	}

	get sending()          {
		return this.#sending !== undefined;
	}

	/** The conversation the screen shows. */
	get shown()                             {
		return this.#shown;
	}

	/**
	 * A read that still counts, a send, or a switch of the shown conversation is in flight: a line that is no local
	 * command waits for it, so a send never starts in one conversation and settles in another.
	 */
	get busy()          {
		return this.reading || this.sending || this.#switching > 0;
	}

	/**
	 * Switch the shown conversation through `run`, unless a send is in flight: refused then, by the returned reason, so
	 * a refused send's line always comes back to the conversation it was typed in.
	 */
	switchTo(run                     )                     {
		if (this.#sending !== undefined) {
			return "Not switched: the pasted images are being sent. Switch once that send is admitted or refused.";
		}
		this.#switching++;
		this.#listener();
		void run().finally(() => {
			this.#switching--;
			this.#listener();
		});
		return undefined;
	}

	/** A switch of the shown conversation was asked for and is not done: the screen still shows the one before. */
	get switching()          {
		return this.#switching > 0;
	}

	/** Whether /detach means this draft (images wait, or a read that still counts is in flight) or is an ordinary line. */
	get holdsAnything()          {
		return this.#images.length > 0 || this.reading;
	}

	/** Whether a read begun with `token` still counts. */
	live(token        )          {
		return token === this.#epoch && !this.#closed;
	}

	/** The conversation now shown; another than before lets go of a read in flight. */
	show(conversation                )       {
		if (conversation === this.#shown) return;
		this.#shown = conversation;
		this.#epoch++;
		this.#listener();
	}

	close()       {
		this.#closed = true;
		this.#epoch++;
		this.#listener();
	}

	/** Begin a read for `target`: its token, or why not. */
	begin(target             )                                          {
		if (this.#closed) return { refusal: "Image not attached: the screen is closing." };
		if (this.#reading !== undefined) {
			return { refusal: "Image not attached: an earlier paste is still being read. Paste again once it is done." };
		}
		const refusal = this.#refusal(target, 0);
		if (refusal !== undefined) return { refusal };
		this.#reading = this.#epoch;
		this.#listener();
		return { token: this.#epoch };
	}

	/**
	 * End the read `token` began, with the image it fitted, if any. Undefined when nothing is to be said: added, or
	 * nothing to add; otherwise why it was not added. A read let go of is discarded.
	 */
	finish(token        , pasted                         )                     {
		this.#reading = undefined;
		let refusal                    ;
		if (pasted !== undefined) {
			refusal = this.live(token) ? this.#refusal(pasted.target, pasted.image.data.length) : PASTE_DROPPED;
			if (refusal === undefined) this.#images.push(pasted);
		}
		this.#listener();
		return refusal;
	}

	/** Why an image for `target`, `bytes` of base64, cannot join the waiting ones. */
	#refusal(target             , bytes        )                     {
		const waiting = this.target;
		if (waiting !== undefined && !sameTarget(waiting, target)) {
			return waiting.conversation !== target.conversation
				? `Image not attached: images pasted for conversation ${waiting.conversation} are waiting. Send them there, or drop them with /detach.`
				: `Image not attached: the waiting images were fitted for ${waiting.model}, and the conversation now uses ${target.model}. Drop them with /detach first.`;
		}
		if (this.#images.length >= PASTE_LIMITS.images) {
			return `Image not attached: ${PASTE_LIMITS.images} images are waiting, the most one message takes here.`;
		}
		const total = this.#images.reduce((sum, pasted) => sum + pasted.image.data.length, 0) + bytes;
		if (total > PASTE_LIMITS.draftBytes) {
			return `Image not attached: the waiting images would come to ${mebibytes(total)}; the most is ${mebibytes(PASTE_LIMITS.draftBytes)}. Send or drop (/detach) the ones waiting first.`;
		}
		return undefined;
	}

	/** Every waiting image, reserved for one send; undefined while another send is in flight or none waits. */
	reserve()                                     {
		if (this.#sending !== undefined || this.#images.length === 0) return undefined;
		this.#sending = [...this.#images];
		this.#listener();
		return this.#sending;
	}

	/** The reserved send ended. Admitted, its images leave; otherwise they wait again. One pasted meanwhile stays. */
	settle(admitted         )       {
		const sent = this.#sending ?? [];
		this.#sending = undefined;
		if (admitted) this.#images = this.#images.filter((pasted) => !sent.includes(pasted));
		this.#listener();
	}

	/** /detach: drop the waiting images and let go of a read in flight; what it dropped, or undefined while a send carries them. */
	clear()                                                   {
		if (this.#sending !== undefined) return undefined;
		const dropped = { images: this.#images.length, reading: this.reading };
		this.#images = [];
		this.#epoch++;
		this.#listener();
		return dropped;
	}

	/** The line above the editor while images wait or a read counts, naming another conversation when they go there. */
	describe()                     {
		const parts           = [];
		const target = this.target;
		if (target !== undefined) {
			const each = this.#images.map(
				(pasted) => `${pasted.image.mimeType} ${Math.ceil(decodedBytes(pasted.image.data) / 1024)} KiB`,
			);
			const where = target.conversation === this.#shown ? "" : ` for conversation ${target.conversation}`;
			const count = this.#images.length === 1 ? "1 image" : `${this.#images.length} images`;
			parts.push(
				this.sending
					? `${count} attached${where} (${each.join(", ")}): sending; Enter waits until it is admitted`
					: `${count} attached${where} (${each.join(", ")}): sent with your next message; /detach drops them`,
			);
		}
		if (this.reading) parts.push("reading a pasted image; Enter waits, /detach drops it");
		return parts.length === 0 ? undefined : parts.join(" · ");
	}
}

/**
 * Whether the editor keeps `text` rather than sending it: a read or a send is in flight, and it is no line the screen
 * handles itself. `/detach` is one of those then, as a busy draft always holds something to drop.
 */
export function heldLine(draft            , text        )          {
	const trimmed = text.trim();
	const local =
		trimmed === "/model" ||
		trimmed === "/tasks" ||
		trimmed === "/agents" ||
		trimmed === "/detach" ||
		trimmed === "/unsent" ||
		trimmed === "/compact" ||
		trimmed.startsWith("/compact ");
	return draft.busy && !local;
}

/** How the screen pastes: the clipboard reader, the draft it fills, and a way to give back a line a send refused. */
                               
	                           
	                                            
	   
	                                                                                                                     
	                                                                                                                 
	                                                                                                                   
	                                                                                                                 
	   
	                                                                                                          
	                                                   
	                                                       
	                                                                                                              
	                                                               
 

/**
 * The handlers of one durable session's editor. A line sent with Enter and a line sent with the follow-up key take
 * the SAME route: `/model`, `/tasks`, `/agents` and `/compact` are handled here and never reach the model, whichever
 * key sent them; anything else is submitted, trimmed, as a steer or a follow-up; an empty line does nothing.
 *
 * With `paste`, the paste key fixes its target (the shown conversation, its model and limits) when pressed, reads one
 * image, bounds it, fits it for that target and adds it to the draft. While images wait, the next line that is no
 * local command (an empty one included) is sent WITH them, as one input to their target, and they leave the draft only
 * once that input is admitted; a refused send keeps them and gives the line back (`DurablePaste.restoreText`), and a
 * line goes out with them only while its conversation has no unsent line waiting, which `/unsent` brings back. While a
 * read or a send is in flight such a line is held, and given back. `/detach` drops the draft while it holds something;
 * otherwise it is an ordinary line. Local commands never take the images.
 */
export function durableHandlers(
	controller       
		                  
		          
		               
		           
		         
		                 
		               
		                
		                
		          
	 ,
	local                     ,
	paste               ,
)           {
	const draft = paste?.draft;
	const route = (text        , mode                      )       => {
		const trimmed = text.trim();
		if (paste !== undefined && draft !== undefined) {
			if (trimmed === "/detach" && draft.holdsAnything) {
				const dropped = draft.clear();
				const what =
					dropped === undefined
						? undefined
						: [
								...(dropped.images === 0 ? [] : [`${dropped.images} pasted image(s)`]),
								...(dropped.reading ? ["the image being read"] : []),
							].join(" and ");
				controller.notify(
					"info",
					what === undefined
						? "Not dropped: the pasted images are being sent. If that send is refused, run /detach again."
						: `Dropped ${what}.`,
				);
				return;
			}
			if (trimmed === "/agents" && draft.sending) {
				controller.notify(
					"info",
					"Not switched: the pasted images are being sent. Switch once that send is admitted or refused.",
				);
				return;
			}
			if (trimmed === "/unsent") {
				const restored = paste.restoreUnsent();
				if (restored === "none") controller.notify("info", "Nothing unsent in this conversation.");
				else if (restored === "editor-busy") {
					controller.notify("info", "Not restored: empty the editor first. The unsent line stays kept.");
				}
				return;
			}
			if (heldLine(draft, trimmed)) {
				if (trimmed) paste.restoreText(trimmed, draft.shown);
				controller.notify(
					"info",
					"Held: a pasted image is being read or sent, or the conversation is being switched. Send it again once that is done.",
				);
				return;
			}
		}
		const waiting = draft?.images.length ?? 0;
		if (!trimmed && waiting === 0) return;
		if (trimmed === "/model") local.selectModel();
		else if (trimmed === "/tasks") void controller.toggleTasks();
		else if (trimmed === "/agents") local.selectConversation();
		else if (trimmed === "/compact" || trimmed.startsWith("/compact ")) {
			void controller.compact(trimmed.slice("/compact".length).trim() || undefined);
		} else if (paste !== undefined && draft !== undefined && waiting > 0) {
			// Reserved here, synchronously: a second press finds the draft sending and is held.
			// The conversation the line was typed in: a refused line comes back only there.
			const origin = draft.shown;
			const giveBack = ()       => {
				if (!trimmed) return;
				const where = paste.restoreText(trimmed, origin);
				if (where === "kept") {
					controller.notify(
						"info",
						"Your line is kept for the conversation it was typed in: /unsent there, in an empty editor, brings it back.",
					);
				} else if (where === "occupied") {
					controller.notify(
						"error",
						"Your line was not kept: an earlier unsent line already waits for that conversation (/unsent there).",
					);
				}
			};
			// A slot is never overwritten, so a line goes out with images only while its conversation's slot is empty.
			if (trimmed && paste.hasUnsent(origin)) {
				paste.restoreText(trimmed, origin);
				controller.notify(
					"info",
					"Not sent: an unsent line waits for this conversation. /unsent brings it back; send again after.",
				);
				return;
			}
			const images = draft.reserve();
			if (images === undefined) {
				// Not reached past `heldLine`; should it be, the line is given back rather than dropped.
				giveBack();
				return;
			}
			void controller
				.submitImages(trimmed, images, mode)
				.catch(() => false)
				.then((admitted) => {
					draft.settle(admitted);
					if (!admitted) giveBack();
				});
		} else void controller.submit(trimmed, mode);
	};
	const pasteImage = async (paste              )                => {
		let target             ;
		try {
			target = controller.pasteTarget();
		} catch (error) {
			controller.notify("error", `Image not attached: ${error instanceof Error ? error.message : String(error)}`);
			return;
		}
		const begun = paste.draft.begin(target);
		if ("refusal" in begun) {
			controller.notify("error", begun.refusal);
			return;
		}
		let pasted                         ;
		let said                                                          ;
		try {
			const clipboard = await paste.readImage();
			if (!paste.draft.live(begun.token)) said = { level: "info", message: PASTE_DROPPED };
			else if (clipboard === null) said = { level: "info", message: "The clipboard holds no image." };
			else if (clipboard.bytes.byteLength > PASTE_LIMITS.readBytes) {
				said = {
					level: "error",
					message: `Image not attached: the clipboard image is ${mebibytes(clipboard.bytes.byteLength)}; the most a paste takes is ${mebibytes(PASTE_LIMITS.readBytes)}.`,
				};
			} else pasted = await controller.prepareImage(clipboard.bytes, clipboard.mimeType, target);
		} catch (error) {
			said = { level: "error", message: `Paste failed: ${error instanceof Error ? error.message : String(error)}` };
		} finally {
			const refusal = paste.draft.finish(begun.token, pasted);
			if (refusal !== undefined) said = { level: refusal === PASTE_DROPPED ? "info" : "error", message: refusal };
		}
		if (said !== undefined) controller.notify(said.level, said.message);
	};
	return {
		submit: (text) => route(text, "steer"),
		followUp: (text) => route(text, "followUp"),
		abort: () => void controller.abort(),
		exit: local.exit,
		selectModel: local.selectModel,
		cycleThinking: () => void controller.cycleThinking(),
		...(paste === undefined ? {} : { pasteImage: () => void pasteImage(paste) }),
	};
}

/**
 * The lines above the editor: first what stays true for as long as it is true, the session's failure, the
 * compaction failure a conversation keeps until a compaction produces a summary, the run that ended without an
 * answer until another run starts, and a view that stopped updating; then the latest notices.
 */
export function durableNotices(view             )                                               {
	const lines                                      = [];
	if (view.failure !== undefined) {
		const cause = view.failure.error === undefined ? "" : `: ${view.failure.error}`;
		lines.push({
			level: "error",
			message: `Session failed${cause}. It takes no more input, and a tool still running may take a while to stop. Close this session, then reopen it with --continue.`,
		});
	}
	const live = (view.conversation.docs["pi.live"] ?? {})             ;
	const compaction = live.compactionFailure;
	if (compaction !== undefined) {
		lines.push({ level: "error", message: `Compaction failed (${compaction.trigger}): ${compaction.error}` });
	}
	// SDK 1.5 keeps why the newest run ended without an answer. A resting reason is not a failure and draws no line:
	// the user's own stop (the answer it cut off already says so), a reset, a continue with nothing to answer. The
	// list is the program status's own (`RESTING_REASONS`), so the screen and the terminal's status agree.
	const run = live.runFailure;
	if (run !== undefined && !RESTING_REASONS.includes(run.reason)) {
		const detail = run.detail === undefined ? "" : ` (${run.detail})`;
		lines.push({ level: "error", message: `No answer: ${run.reason}${detail}` });
	}
	for (const [part, error] of Object.entries(view.stalled ?? {})) {
		if (error === undefined) continue;
		const what = part === "tasks" ? "The task panel" : "The conversation";
		lines.push({ level: "error", message: `${what} stopped updating: ${error}` });
	}
	return [...lines, ...view.notices.slice(-4)];
}

/**
 * The live background-task badge: the dock's first row, never shrunk, so live background work stays on
 * screen however small the terminal gets. It counts the graph's background tasks whatever their kind and
 * names the ones that are not running; with none it renders nothing and the dock is upstream's.
 */
export class TaskBadge                      {
	#count = 0;
	#detail = "";

	get count()         {
		return this.#count;
	}

	set(graph                       )       {
		const nodes = Object.values(graph?.tasks ?? {}).filter((node) => node.background);
		const tally = (state        , match                                  )           => {
			const n = nodes.filter(match).length;
			return n === 0 ? [] : [`${n} ${state}`];
		};
		this.#count = nodes.length;
		this.#detail = [
			...tally("aborting", (node) => node.abortRequested),
			...tally("completing", (node) => !node.abortRequested && node.state.status === "completing"),
			...tally("waiting", (node) => !node.abortRequested && node.state.status === "waiting"),
			...tally("sleeping", (node) => !node.abortRequested && node.state.status === "sleeping"),
			...tally("pending", (node) => !node.abortRequested && node.state.status === "pending"),
		].join(", ");
	}

	/** The widest form that fits, padded when there is room; narrower terminals drop detail, then words. */
	render(width        )           {
		const n = this.#count;
		if (n === 0) return [];
		const tasks = `⏳ ${n} ${n === 1 ? "task" : "tasks"}`;
		const detailed = this.#detail ? [`${tasks} (${this.#detail})`] : [];
		const forms = [...detailed, tasks, `⏳ ${n}`, `⏳${n}`, `*${n}`, "*+", "*"];
		for (const form of forms) {
			if (visibleWidth(form) < width) return [theme.fg("accent", ` ${form}`)];
			if (visibleWidth(form) === width) return [theme.fg("accent", form)];
		}
		return [theme.fg("accent", "*")];
	}

	invalidate()       {}
}

/**
 * The screen: the transcript above the dock. The badge is the dock's first row and never shrinks, so the
 * renderer, which clips from the bottom, drops the editor and the footer before it; a one-row terminal
 * with live background work shows the badge instead of the transcript.
 */
export function durableLayout(transcript           , badge           , dock                       )         {
	return new VStack([
		{
			component: transcript,
			basis: 0,
			grow: 1,
			shrink: 1,
			minSize: 1,
			visible: (viewport) => badge.count === 0 || viewport.height > 1,
		},
		{
			component: new VStack([{ component: badge, shrink: 0 }, ...dock]),
			basis: "auto",
			grow: 0,
			shrink: 1,
			minSize: 1,
		},
	]);
}

/**
 * The durable session's screen. Exported, with the terminal a parameter, so the carrier's own test can drive it on a
 * fake terminal; the session's TUI passes nothing and draws on the process's terminal.
 */
export class DurableTui {
	static          #renderers                                = createAllToolRenderers();
	         #ui              ;
	         #chat = new Container();
	         #taskBadge = new TaskBadge();
	         #tasks = new Container();
	         #queue = new Container();
	         #notices = new Container();
	/** The pasted images waiting for the next message: one line above the editor, empty without any. */
	         #attachments = new Text("", 1, 0);
	         #draft                        ;
	/** Lines a refused send gave back that could not go to the editor, one per conversation (`restoreText`). */
	         #unsent = new Map                                    ();
	/** Set by `stop()`: nothing settling later draws or edits. */
	#stopped = false;
	/** Set while an external editor owns the terminal and the draft. */
	#editing = false;
	         #footer = new Container();
	         #footerStats = new Text("", 1, 0);
	         #footerHints = new Text("", 1, 0);
	         #editorContainer = new Container();
	         #editor              ;
	         #cwd        ;
	/** The newest card per call ID; provider call IDs may repeat across turns. */
	         #tools = new Map                                ();
	/** Every card shown, also older ones whose call ID a later turn reused. */
	         #cards                           = [];
	/** Call IDs whose cards the streaming answer created; its entry takes them over. */
	         #streamingCalls = new Set        ();
	         #summaries                        = [];
	/** Tool output and summaries shown in full; toggled like pi. */
	#expanded = false;
	/** One key per transcript item on screen, in order (`keyOf`). */
	#renderedKeys           = [];
	#streaming                                       ;
	#indicator                             ;
	#statusText = "";
	/** Set when the transcript was rebuilt: the next render repaints the screen and shows the end. */
	#rebuilt = false;
	#transcript            ;
	/** The root citizen's program status (OSC 7501, #178), through the same terminal the screen is drawn on. */
	         #rootStatus                ;

	constructor(cwd        , handlers          , terminal           = new ProcessTerminal(), draft             ) {
		this.#cwd = cwd;
		this.#draft = draft;
		this.#rootStatus = new RootStatusSink((status) => terminal.setProgramStatus(status));
		this.#ui = new TuiAltScreen(terminal, false, getAgentDir());
		const keybindings = KeybindingsManager.create();
		setKeybindings(keybindings);
		this.#editor = new CustomEditor(this.#ui, getEditorTheme(), keybindings, {
			paddingX: 1,
			embedWorkingStatus: true,
		});
		this.#editor.onSubmit = handlers.submit;
		if (handlers.pasteImage !== undefined) this.#editor.onPasteImage = handlers.pasteImage;
		const external = handlers.externalEditor;
		if (external !== undefined)
			this.#editor.onAction("app.editor.external", () => void this.#editExternally(external));
		draft?.onChange(() => {
			// A read, send or switch settling after the screen stopped draws nothing.
			if (this.#stopped) return;
			this.#syncAttachments();
			this.#syncHold();
			this.#ui.requestRender();
		});
		// Enter on a held line does nothing, the line staying where it is; see `heldLine`.
		if (draft !== undefined) this.#editor.onChange = () => this.#syncHold();
		this.#editor.onEscape = handlers.abort;
		this.#editor.onCtrlD = handlers.exit;
		this.#editor.onAction("app.clear", handlers.exit);
		this.#editor.onAction("app.model.select", handlers.selectModel);
		this.#editor.onAction("app.thinking.cycle", handlers.cycleThinking);
		this.#editor.onAction("app.tools.expand", () => {
			this.#expanded = !this.#expanded;
			for (const component of [...this.#cards, ...this.#summaries]) component.setExpanded(this.#expanded);
			this.#ui.requestRender();
		});
		this.#editor.onAction("app.message.followUp", () => {
			// Expanded as Enter expands it: a large paste is a marker in the editor (upstream's follow-up does the same).
			const text = this.#editor.getExpandedText().trim();
			if (this.#held(text)) return;
			if (!text && (this.#draft?.images.length ?? 0) === 0) return;
			this.#editor.setText("");
			handlers.followUp(text);
		});

		this.#editorContainer.addChild(this.#editor);
		this.#footer.addChild(this.#footerStats);
		this.#footer.addChild(this.#footerHints);
		// One empty line between the transcript and everything below it.
		const content = new Container();
		content.addChild(this.#chat);
		content.addChild(new Spacer(1));
		const transcript = new ScrollView(content, { follow: "end", primary: true, overscroll: "chain" });
		this.#transcript = transcript;
		for (const component of [
			this.#chat,
			this.#taskBadge,
			this.#tasks,
			this.#queue,
			this.#notices,
			this.#attachments,
			this.#editorContainer,
			this.#footer,
		]) {
			this.#ui.addChild(component);
		}
		this.#ui.setLayoutRoot(
			durableLayout(transcript, this.#taskBadge, [
				{ component: this.#tasks, shrink: 1, minSize: 0 },
				{ component: this.#queue, shrink: 1, minSize: 0 },
				{ component: this.#notices, shrink: 1, minSize: 0 },
				{ component: this.#attachments, shrink: 1, minSize: 0 },
				{ component: this.#editorContainer, shrink: 1, minSize: 3 },
				{ component: this.#footer, shrink: 1, minSize: 0 },
			]),
		);
		this.#ui.setFocus(this.#editor);
	}

	get ui()               {
		return this.#ui;
	}

	start()       {
		this.#ui.start();
	}

	stop()       {
		this.#stopped = true;
		this.#discardTools();
		this.#indicator?.dispose();
		// Already stopped for the external editor, which has the terminal now: a second stop would reset it under that editor.
		if (!this.#editing) this.#ui.stop();
	}

	/**
	 * Hand the terminal and the draft to the external editor, as pi does, and put what it saved back in this editor.
	 * Nothing is sent: only Enter sends. The session goes on meanwhile and its screen is redrawn after. A run that
	 * fails leaves the draft as it was. Attached images are not the editor's text and stay attached.
	 */
	async #editExternally(external                                         )                {
		if (this.#editing || this.#stopped) return;
		if (this.#draft?.switching) {
			// The draft would come back to another conversation than the one it was opened from.
			external.failed("Editor not opened: the shown conversation is switching. Press the key again once it has.");
			return;
		}
		this.#editing = true;
		let failed                    ;
		try {
			// Expanded: a large paste is a marker in this editor, and the file must hold its text.
			const content = this.#editor.getExpandedText();
			stopForExternalEditor(this.#ui);
			const result = await editInExternalEditor({ command: external.command(), content });
			if (result.status === "failed") failed = result.message;
			else if (!this.#stopped) this.#editor.setText(result.content);
		} finally {
			this.#editing = false;
			if (!this.#stopped) {
				this.#ui.start();
				this.#ui.requestRender(true);
			}
		}
		if (failed !== undefined && !this.#stopped) external.failed(failed);
	}

	/** Finish every card: a running bash card keeps a timer until it gets a final result. */
	#discardTools()       {
		for (const component of this.#cards) component.updateResult({ content: [], isError: false }, false);
		this.#cards.length = 0;
		this.#tools.clear();
		this.#streamingCalls.clear();
	}

	mount(component           )       {
		this.#editorContainer.clear();
		this.#editorContainer.addChild(component);
		this.#ui.setFocus(component);
		this.#ui.requestRender();
	}

	restoreEditor()       {
		this.mount(this.#editor);
	}

	/**
	 * Give back a line a refused send took (see `DurablePaste.restoreText`). The editor is set only while it is empty, so
	 * what was typed since, a large paste's marker included, stays as it is, and so does a draft an external editor holds; the line itself is whole, never a marker.
	 */
	restoreText(text        , origin                            )                                             {
		if (this.#stopped) return "stopped";
		if (!this.#editing && origin === this.#draft?.shown && this.#editor.getText().trim() === "") {
			this.#editor.setText(text);
			this.#ui.requestRender();
			return "editor";
		}
		if (this.#unsent.has(origin)) return "occupied";
		this.#unsent.set(origin, text);
		this.#syncAttachments();
		this.#ui.requestRender();
		return "kept";
	}

	hasUnsent(origin                            )          {
		return this.#unsent.has(origin);
	}

	restoreUnsent()                                                {
		if (this.#stopped) return "stopped";
		const shown = this.#draft?.shown;
		const text = this.#unsent.get(shown);
		if (text === undefined) return "none";
		if (this.#editor.getText().trim() !== "") return "editor-busy";
		this.#unsent.delete(shown);
		this.#editor.setText(text);
		this.#syncAttachments();
		this.#ui.requestRender();
		return "editor";
	}

	#held(text        )          {
		return this.#draft !== undefined && heldLine(this.#draft, text);
	}

	#syncHold()       {
		this.#editor.disableSubmit = this.#held(this.#editor.getText());
	}

	#syncAttachments()       {
		const draft = this.#draft?.describe();
		const parts = [
			...(draft === undefined ? [] : [draft]),
			...(this.#unsent.has(this.#draft?.shown) ? ["an unsent line waits: /unsent"] : []),
		];
		this.#attachments.setText(parts.length === 0 ? "" : theme.fg("accent", parts.join(" · ")));
	}

	apply(view             )       {
		const live = (view.conversation.docs["pi.live"] ?? {})             ;
		// The active transcript, not the window: every entry of the active range, head marker first (#155 D1).
		this.#syncTranscript(view.transcript.items);
		const message = live.generation?.message                                ;
		// A partial without its entry was dropped, for example by a retry: render the transcript again.
		if (message === undefined && this.#streaming !== undefined) this.#rebuild(view.transcript.items);
		if (message !== undefined) this.#syncStreaming(message);
		for (const slot of live.tools ?? []) {
			if (slot.status === "pending") continue;
			const component = this.#tool(slot.name, slot.callId);
			component.setArgsComplete();
			if (slot.status !== "running") continue;
			component.markExecutionStarted();
			const child = (slot.details                                           )?.conversationId;
			if (slot.output === undefined && child !== undefined) {
				const text = subagentWorkingText(child);
				component.updateResult({ content: [{ type: "text", text }], details: slot.details, isError: false }, true);
			} else if (slot.output !== undefined) {
				component.updateResult(
					{ content: [{ type: "text", text: slot.output }], details: slot.details, isError: false },
					true,
				);
			}
		}
		this.#taskBadge.set(view.tasks);
		this.#syncTasks(view.tasksPanel ? view.tasks : undefined);
		this.#syncQueue((view.conversation.docs["pi.inbox"] ?? { items: [] })              );
		this.#syncNotices(view);
		this.#draft?.show(view.conversation.conversation.id);
		this.#syncAttachments();
		this.#editor.borderColor = theme.getThinkingBorderColor(agentOf(view.conversation).thinkingLevel ?? "off");
		// A failed session's live state is its last one; nothing is working any more.
		this.#syncStatus(view.failure === undefined ? live : {});
		this.#rootStatus.apply(rootStatusFact(view));
		this.#syncFooter(view);
		if (this.#rebuilt) this.#transcript.scrollToEnd();
		this.#ui.requestRender(this.#rebuilt);
		this.#rebuilt = false;
	}

	#syncTasks(graph                       )       {
		this.#tasks.clear();
		if (graph === undefined) return;
		const nodes = Object.values(graph.tasks);
		const lines           = [theme.fg("accent", `Tasks (${nodes.length} live, /tasks to hide)`)];
		// A conversation-owned task sits under the task that owns its conversation, when that task is live.
		const owned = new Set(nodes.flatMap((node) => node.conversations));
		const children = (node               ) =>
			nodes.filter(
				(candidate) =>
					candidate.owner === node.id ||
					(candidate.owner === undefined && node.conversations.includes(candidate.conversationId)),
			);
		const visit = (node               , depth        )       => {
			lines.push(`${"  ".repeat(depth + 1)}${describeTask(node)}`);
			for (const child of children(node)) visit(child, depth + 1);
		};
		for (const node of nodes) {
			if (node.owner === undefined && !owned.has(node.conversationId)) visit(node, 0);
		}
		for (const line of lines) this.#tasks.addChild(new TruncatedText(theme.fg("muted", line), 1, 0));
	}

	#syncQueue(inbox            )       {
		this.#queue.clear();
		for (const item of inbox.items) {
			const text =
				item.mode === "write" ? `<${String(item.entry.kind)}>` : userText(item.content                          );
			this.#queue.addChild(new TruncatedText(theme.fg("muted", `[${item.mode}] ${text}`), 1, 0));
		}
	}

	#syncNotices(view             )       {
		this.#notices.clear();
		for (const item of durableNotices(view)) {
			const color = item.level === "error" ? "error" : item.level === "warning" ? "warning" : "muted";
			this.#notices.addChild(new TruncatedText(theme.fg(color, item.message), 1, 0));
		}
	}

	#syncStatus(live           )       {
		const generation = live.generation;
		const compaction = live.compactions?.[0];
		const runningTool = live.tools?.find((slot) => slot.status === "running");
		let text = "";
		if (generation?.retry !== undefined) {
			text = `Retrying (attempt ${generation.attempt + 1}): ${generation.retry.error}`;
		} else if (generation?.deferred !== undefined) text = "Waiting for deferred response...";
		else if (compaction !== undefined) {
			text = compaction.retry
				? `Retrying ${compaction.trigger} compaction (attempt ${compaction.attempt + 1})...`
				: `Compacting (${compaction.trigger})...`;
		} else if (runningTool !== undefined) text = `Running ${runningTool.name}... (esc to abort)`;
		else if (live.run !== undefined) text = "Working... (esc to abort)";
		if (text === this.#statusText) return;
		this.#statusText = text;
		this.#indicator?.dispose();
		this.#indicator = text
			? new WorkingStatusIndicator(this.#ui, text, undefined, (part) => this.#editor.borderColor(part))
			: undefined;
		this.#editor.setWorkingStatusIndicator(this.#indicator);
	}

	#syncFooter(view             )       {
		const agent = agentOf(view.conversation);
		const usage = totalUsage((view.conversation.docs["pi.usage"] ?? { models: {}, tools: {} })              );
		const stats           = [];
		if (usage.input) stats.push(`↑${formatTokens(usage.input)}`);
		if (usage.output) stats.push(`↓${formatTokens(usage.output)}`);
		if (usage.cacheRead) stats.push(`R${formatTokens(usage.cacheRead)}`);
		if (usage.cacheWrite) stats.push(`W${formatTokens(usage.cacheWrite)}`);
		stats.push(`$${usage.cost.total.toFixed(3)}`);
		const contextWindow =
			view.models.find((model) => model.provider === agent.model?.provider && model.modelId === agent.model.modelId)
				?.contextWindow ?? 0;
		if (contextWindow > 0) {
			const tokens = contextTokens(entriesOf(view.transcript.items));
			const percent = tokens === undefined ? undefined : (tokens / contextWindow) * 100;
			const text = `${percent === undefined ? "?" : percent.toFixed(1)}%/${formatTokens(contextWindow)}`;
			stats.push(percent !== undefined && percent > 90 ? theme.fg("error", text) : text);
		}
		this.#footerStats.setText(theme.fg("dim", `${stats.join(" ")}  ${view.session.cwd}`));
		const model = agent.model === undefined ? "no model" : `${agent.model.provider}/${agent.model.modelId}`;
		const shown = view.conversations.find((candidate) => candidate.id === view.conversation.conversation.id);
		const label = shown?.label ?? `conversation ${view.conversation.conversation.id}`;
		this.#footerHints.setText(
			`${theme.fg(label === "main" ? "dim" : "accent", label)}${theme.fg(
				"dim",
				durableFooterHints({
					model,
					thinking: agent.thinkingLevel ?? "off",
					thinkingCycle: keyText("app.thinking.cycle"),
					modelSelect: keyText("app.model.select"),
					followUp: keyText("app.message.followUp"),
					editor: keyText("app.editor.external"),
					clear: keyText("app.clear"),
				}),
			)}`,
		);
	}

	#syncTranscript(items                           )       {
		// The transcript grows at its end. A compaction or reset starts a new active range, its head marker first,
		// which replaces what came before (#155 D1).
		const keys = items.map(keyOf);
		if (this.#renderedKeys.some((key, index) => keys[index] !== key)) this.#rebuild(items);
		for (const item of items.slice(this.#renderedKeys.length)) {
			this.#addItem(item);
			this.#renderedKeys.push(keyOf(item));
		}
	}

	#rebuild(items                           )       {
		this.#chat.clear();
		this.#discardTools();
		this.#summaries.length = 0;
		this.#rebuilt = true;
		this.#renderedKeys = [];
		this.#streaming = undefined;
		for (const item of items) {
			this.#addItem(item);
			this.#renderedKeys.push(keyOf(item));
		}
	}

	#addItem(item                )       {
		if (item.kind === "entry") this.#addEntry(item.entry);
		// The runtime's active transcript holds entries only; these two placeholders are the SDK item type's other kinds
		// (#156 owns any load-more input).
		else if (item.kind === "earlier") this.#addText("[earlier entries not shown]");
		else this.#addText("[missing entries, loading...]");
	}

	#addEntry(entry             )       {
		const message = entry.model?.[0];
		if (entry.kind === "pi.user" && message?.role === "user") {
			this.#chat.addChild(new Spacer(1));
			this.#chat.addChild(new UserMessageComponent(userText(message.content)));
		} else if (entry.kind === "pi.assistant" && message?.role === "assistant") {
			const component = this.#streaming ?? new AssistantMessageComponent();
			if (this.#streaming === undefined) this.#chat.addChild(component);
			this.#streaming = undefined;
			component.updateContent(message, false);
			// Only a tool-calling answer runs its calls; an aborted, failed, or truncated one never does.
			const ran = message.stopReason === "toolUse";
			for (const content of message.content) {
				if (content.type !== "toolCall") continue;
				const streamed = this.#streamingCalls.has(content.id);
				// Only cards the stream already showed are kept for calls that never run.
				if (!ran && !streamed) continue;
				const card = this.#tool(content.name, content.id, content.arguments, !streamed);
				card.setArgsComplete();
				if (!ran) {
					const text = "Not run: the answer was interrupted.";
					card.updateResult({ content: [{ type: "text", text }], isError: true }, false);
				}
			}
			this.#streamingCalls.clear();
		} else if (entry.kind === "pi.tool-result" && message?.role === "toolResult") {
			const result = message                     ;
			this.#tool(result.toolName, result.toolCallId).updateResult(result);
		} else if (entry.kind === "pi.compaction") {
			const summary = new CompactionComponent(
				message?.role === "user" ? userText(message.content) : "",
				this.#expanded,
			);
			this.#summaries.push(summary);
			this.#chat.addChild(new Spacer(1));
			this.#chat.addChild(summary);
		} else if (entry.kind === "pi.reset") this.#addText("[new context]");
	}

	#syncStreaming(message                  )       {
		if (this.#streaming === undefined) {
			this.#streaming = new AssistantMessageComponent();
			this.#chat.addChild(this.#streaming);
		}
		this.#streaming.updateContent(message, true);
		for (const content of message.content) {
			if (content.type !== "toolCall") continue;
			this.#tool(content.name, content.id, content.arguments, !this.#streamingCalls.has(content.id));
			this.#streamingCalls.add(content.id);
		}
	}

	#addText(text        )       {
		this.#chat.addChild(new Spacer(1));
		this.#chat.addChild(new Text(theme.fg("muted", text), 1, 0));
	}

	/** The card of a call; `fresh` starts a new one for a call ID an earlier turn used. */
	#tool(name        , callId        , args          , fresh = false)                         {
		const existing = fresh ? undefined : this.#tools.get(callId);
		if (existing !== undefined) {
			if (args !== undefined) existing.updateArgs(args);
			return existing;
		}
		const component = new ToolExecutionComponent(
			name,
			callId,
			args ?? {},
			{},
			DurableTui.#renderers[name],
			this.#ui,
			this.#cwd,
		);
		component.setExpanded(this.#expanded);
		this.#chat.addChild(component);
		this.#cards.push(component);
		this.#tools.set(callId, component);
		return component;
	}
}

/** A task's line in the tasks panel: a sleeping task says when it wakes, a blocked one why it cannot run. */
export function describeTask(node               )         {
	const state = node.state;
	const status =
		state.status === "waiting"
			? `waiting on ${state.on.join(", ")}`
			: state.status === "completing"
				? `completing (${state.outcome})`
				: state.status === "sleeping"
					? `sleeping ${state.phase} until ${state.until === undefined ? "a signal" : localTime(state.until)}`
					: `${state.status} ${state.phase}`;
	const flags = [
		node.background ? "background" : "",
		node.abortRequested ? "aborting" : "",
		node.blocked !== undefined ? `blocked:${node.blocked}` : "",
	].filter(Boolean);
	const owned = node.conversations.length > 0 ? ` owns conversation ${node.conversations.join(", ")}` : "";
	return `${node.kind} #${node.id}: ${status}${flags.length > 0 ? ` [${flags.join(", ")}]` : ""}${owned}`;
}

/** Epoch milliseconds as local wall-clock time, `YYYY-MM-DD HH:MM:SS`. */
function localTime(epoch        )         {
	const at = new Date(epoch);
	const pad = (n        ) => String(n).padStart(2, "0");
	return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}:${pad(at.getMinutes())}:${pad(at.getSeconds())}`;
}

/** A user message as one line of text: its text, then `{N images}` for its images, never their data. */
export function userText(content                        )         {
	if (typeof content === "string") return content;
	const text = content
		.filter((block) => block.type === "text")
		.map((block) => block.text)
		.join("");
	const images = content.filter((block) => block.type === "image").length;
	if (images === 0) return text;
	const count = images === 1 ? "{1 image}" : `{${images} images}`;
	return text === "" ? count : `${text} ${count}`;
}

function totalUsage(state            )        {
	const total        = {
		input: 0,
		output: 0,
		cacheRead: 0,
		cacheWrite: 0,
		totalTokens: 0,
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
	};
	for (const usage of [...Object.values(state.models), ...Object.values(state.tools)]) {
		total.input += usage.input;
		total.output += usage.output;
		total.cacheRead += usage.cacheRead;
		total.cacheWrite += usage.cacheWrite;
		total.cost.total += usage.cost.total;
	}
	return total;
}

/** The entries of transcript items, in ID order. */
function entriesOf(items                           )                {
	return items.flatMap((item) => (item.kind === "entry" ? [item.entry] : []));
}

/** What was rendered for an item stays valid while the same key stays in the same place. */
function keyOf(item                )         {
	if (item.kind === "entry") return `entry:${item.entry.id}`;
	return item.kind === "gap" ? `gap:${item.after}:${item.upTo}` : "earlier";
}

/** Context size from the newest successful answer after the newest compaction; unknown before one. */
function contextTokens(entries                        )                     {
	// Entries a summary keeps and those it replaced are older than it; only later answers measure the new context.
	const compacted = Math.max(0, ...entries.filter((entry) => entry.kind === "pi.compaction").map((entry) => entry.id));
	for (const entry of [...entries].reverse()) {
		const message = entry.model?.[0];
		if (entry.id < compacted || entry.kind !== "pi.assistant" || message?.role !== "assistant") continue;
		if (message.stopReason === "aborted" || message.stopReason === "error") continue;
		const usage = message.usage;
		return usage.totalTokens || usage.input + usage.output + usage.cacheRead + usage.cacheWrite;
	}
	return undefined;
}

export async function runDurableTui(
	source                   ,
	controller                   ,
	settings                 ,
)                {
	setCapabilityOverrides(settings.getTerminalCapabilityOverrides());
	// The system theme until the controller resolves the user's theme against the terminal's colors.
	initTheme();
	let exit = ()       => {};
	const exited = new Promise      ((resolve) => {
		exit = resolve;
	});
	let view             ;
	const draft = new ImageDraft();

	const selectModel = ()       => {
		const snapshot = source.current();
		const current = agentOf(snapshot.conversation).model;
		const isCurrent = (model                                       ) =>
			model.provider === current?.provider && model.modelId === current.modelId;
		const items               = [...snapshot.models]
			.sort((left, right) => Number(isCurrent(right)) - Number(isCurrent(left)))
			.map((model) => ({
				value: `${model.provider}/${model.modelId}`,
				label: model.modelId,
				description: model.provider,
			}));
		const selector = new ListSelector(
			"Select model:",
			items,
			(value) => {
				view.restoreEditor();
				const separator = value.indexOf("/");
				void controller.setModel({ provider: value.slice(0, separator), modelId: value.slice(separator + 1) });
			},
			() => view.restoreEditor(),
		);
		view.mount(selector);
	};

	const selectConversation = ()       => {
		const snapshot = source.current();
		const items               = [...snapshot.conversations].reverse().map((candidate) => ({
			value: String(candidate.id),
			label: candidate.label,
			description: `${candidate.id === snapshot.conversation.conversation.id ? "(shown) " : ""}${candidate.title ?? ""}`,
		}));
		const selector = new ListSelector(
			"Switch to:",
			items,
			(value) => {
				view.restoreEditor();
				const refusal = draft.switchTo(() => controller.switchConversation(Number(value)                  ));
				if (refusal !== undefined) controller.notify("info", refusal);
			},
			() => view.restoreEditor(),
		);
		view.mount(selector);
	};

	view = new DurableTui(
		source.current().session.cwd,
		{
			...durableHandlers(
				controller,
				{ selectModel, selectConversation, exit },
				{
					draft,
					readImage: () => readClipboardImage(),
					restoreText: (text, origin) => view.restoreText(text, origin),
					hasUnsent: (origin) => view.hasUnsent(origin),
					restoreUnsent: () => view.restoreUnsent(),
				},
			),
			externalEditor: {
				command: () => settings.getExternalEditorCommand(),
				failed: (message) => controller.notify("error", message),
			},
		},
		undefined,
		draft,
	);

	// pi's theme handling: the theme setting (also light/dark pairs) resolved against the terminal's reported colors.
	const themes = new InteractiveThemeController(view.ui, {
		getSettingsManager: () => settings,
		showError: (message) => console.error(message),
		onChanged: () => view.ui.requestRender(),
	});
	const unsubscribe = source.subscribe(() => view.apply(source.current()));
	view.start();
	themes.applyFromSettings();
	view.apply(source.current());
	await exited;
	unsubscribe();
	// A read still in flight is let go: what it returns is discarded, not fitted.
	draft.close();
	themes.dispose();
	view.stop();
}
