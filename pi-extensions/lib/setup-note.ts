/**
 * setup-note — two lines a launch or observation receipt adds when the caller may wait on silence (#178).
 *
 * A first-run or setup question in the sibling's own seat is one possible reason for silence. Entwurf
 * cannot see such a question and does not try to: this note only says where to look. It is rendered from the seat coordinate and the start cwd the receipt already prints.
 *
 * NO INPUT BUT THOSE TWO STRINGS, AND NO I/O. This module imports nothing. It reads no vendor
 * setting, trust store or account file, and it cannot express a flag, an answer or a verdict. It is
 * computed while a receipt is rendered, after the launch and its observation are over, so it can
 * change nothing about either.
 *
 * `unknown` is the only state it states: Entwurf holds no evidence that a question is waiting, and
 * none that it is not. The text never names a kind of question and never says one "is" waiting.
 *
 * The contract (where it appears, and where it does not) is owned by docs/mux-launch-rail.md.
 */

/** The receipt's own coordinates. `cwd` is absent when the receipt prints no start directory. */
export interface SetupNoteAt {
	/** The seat as the receipt names it, e.g. `window @3 pane %7`, `tab 2 pane 5`, `terminal t9`. */
	seat: string;
	/** The requested start directory the receipt prints. Never derived here. */
	cwd?: string;
}

/**
 * A coordinate as the note prints it. The note is two lines, and a directory name may hold a line break
 * or another control character, so each one is printed as a visible escape. Display only: the receipt's
 * own fields, the launch argv and the directory itself are not touched, and ordinary text is kept as it is.
 */
function shown(value: string): string {
	return value.replace(
		// C0 and C1 controls, DEL, and the two Unicode line separators.
		// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what this matches
		/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g,
		(c) =>
			c === "\n"
				? "\\n"
				: c === "\r"
					? "\\r"
					: c === "\t"
						? "\\t"
						: `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
	);
}

/** The note, starting with its own newline so a renderer appends it after its closing sentence. */
export function setupNote(at: SetupNoteAt): string {
	const where = at.cwd === undefined ? shown(at.seat) : `${shown(at.seat)} (cwd ${shown(at.cwd)})`;
	return (
		`\n  setup:    unknown — if nothing arrives, a first-run or setup question may be waiting in ${where}.\n` +
		`            Read its actual text there before choosing; Entwurf read no vendor settings and answered nothing.`
	);
}
