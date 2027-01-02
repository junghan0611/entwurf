#!/usr/bin/env node
/**
 * hc-app — `entwurf hc-app connect (--socket <path> | --on <machine> --app <path>) | off | check`
 * (#183, #170): connect the Herdr App that shows this Herdr Core's terminals, once; choose standalone
 * launches on this core; or read the App placement decision for a tool call from this terminal. The decisions live in pi-extensions/lib/hc-app-cli.ts and
 * pi-extensions/lib/hc-app-connection.ts; this file is wiring, two streams and the exit code.
 *
 * EXIT: 0 done (check: the App admits it, or standalone) · 3 check: the App placement would be refused · 4 refused,
 * nothing written · 2 usage · 1 thrown.
 */
import { runHcAppCli } from "../pi-extensions/lib/hc-app-cli.ts";

try {
	process.exitCode = await runHcAppCli(process.argv.slice(2), process.env, {
		out: (text) => process.stdout.write(text),
		err: (text) => process.stderr.write(text),
	});
} catch (error) {
	process.stderr.write(`entwurf hc-app: ${error instanceof Error ? error.message : String(error)}\n`);
	process.exitCode = 1;
}
