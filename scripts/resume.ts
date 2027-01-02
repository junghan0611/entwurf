#!/usr/bin/env node
/**
 * resume — `entwurf resume [<garden-id>]`: reopen ONE dormant citizen under its own garden id, HERE,
 * in the terminal the command was typed in (#173, #180). With a garden id it goes straight to the
 * leaf; with none it shows a list to choose that id from. The decisions live in
 * pi-extensions/lib/resume-cli.ts and, behind it, in pi-extensions/lib/resume-in-place.ts (the
 * same-terminal mode: a pi, pi-durable or Claude Code citizen as a foreground child with this
 * terminal's stdio, each by its own dormancy contract; any other backend is refused there by name,
 * and the MCP verb entwurf_resume_call keeps the placement leaf); this file is argv, wiring, two
 * streams and the exit code.
 *
 * It submits no prompt. A target that is live, reserved, of another backend or not provably dormant
 * is refused by the leaf and nothing is opened — never a send, a focus, a placement launch or a new
 * session instead. While the citizen runs, nothing is printed here: the terminal is the child's.
 *
 * `--caller-cwd <dir>` is NOT an operator flag. run.sh puts it first, with the directory the command
 * was typed in, because run_ts changes directory before this file runs. It filters the list and
 * locates the bookmark file; it is never a launch directory. Typed by hand it lands after that pair,
 * where it is a dash word and a usage error.
 *
 * A pi-durable citizen opens with the operator's native module when `ENTWURF_RESUME_NATIVE_MODULE` names
 * one; resume-in-place.ts reads it, and it is not an argument of this command.
 *
 * EXIT: the child's own status once its process started here (its exit code, or 128 + its signal) ·
 * 4 refused, nothing opened (no terminal on a stream, the runtime not on PATH, a held lock, another
 * backend, a live or not provably dormant citizen) · 5 failed at the launch step (the text says what the
 * reservation became) · 6 the list was shown and nothing was chosen · 7 the list could not be shown
 * (store, bookmark file or terminal) · 2 usage: more than one
 * argument, a dash word, or no argument where there is no terminal · 1 the leaf threw (its own
 * message is printed; e.g. no record for that id, or the error it held back until the child ended).
 */
import { productionResumeCliDeps, runResumeCli } from "../pi-extensions/lib/resume-cli.ts";
import { runResumePicker } from "../pi-extensions/lib/resume-picker.ts";
import {
	listResumeFacts,
	processPickerIo,
	readResumePins,
	resumePickerHasTerminal,
} from "../pi-extensions/lib/resume-picker-production.ts";

const raw = process.argv.slice(2);
const handed = raw[0] === "--caller-cwd" && raw[1] !== undefined;
const callerCwd = handed ? (raw[1] as string) : null;
const argv = handed ? raw.slice(2) : raw;

const outcome = await runResumeCli(
	argv,
	productionResumeCliDeps({
		hasTerminal: resumePickerHasTerminal(),
		callerCwd,
		readPins: (cwd) => readResumePins(cwd),
		listFacts: (pins) => {
			// Reading every record and probing its rail is not instant on a long-lived host; say so, or
			// the terminal looks hung. On stderr, like the list itself.
			process.stderr.write("entwurf resume: reading the garden's records…\n");
			return listResumeFacts(pins);
		},
		pick: (listing) => runResumePicker(listing, processPickerIo()),
	}),
);
process.stdout.write(outcome.stdout);
process.stderr.write(outcome.stderr);
process.exitCode = outcome.exitCode;
