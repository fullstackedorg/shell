import runFn from "fullstacked/run";
import bundler from "fullstacked/bundle";
import pins from "fullstacked/pin";
import { Shell } from "../shell";
import { Command } from "./types";
import { formatMessage, parseArgs } from "./utils";

export const run: Command = {
    name: "run",
    description: "Run the project",
    execute: async (
        args: string[],
        shell: Shell,
        onCancel: (handler: () => void) => void,
        env?: Record<string, string>
    ) => {
        if (
            args.includes("--help") ||
            args.includes("-h") ||
            args[0] === "help"
        ) {
            shell.writeln(
                "Usage: run [directory] [--transform] [--logs] [-l <fullstacked://run/... link>]"
            );
            shell.writeln(
                "  --transform  Run from the sources, without a bundle (beta)"
            );
            shell.writeln(
                "  --logs       Keep what it logs from its start: logs <id> prints it"
            );
            shell.writeln(
                "  -l, --deeplink  Hand the project a link once it runs; a pinned project that runs already comes to the front instead"
            );
            return 0;
        }
        // a flag without a value: parseArgs would take the directory as its value
        const transform = args.includes("--transform");
        const logs = args.includes("--logs");
        const { positionals, flags } = parseArgs(
            args.filter((arg) => arg !== "--transform" && arg !== "--logs")
        );
        const target = positionals[0] || ".";
        const link = flags.l ?? flags.deeplink;

        try {
            // a run link (a pin of a project that ships built): what is
            // built runs, never a build
            if (typeof link === "string" && !transform) {
                const { resumed } = await pins.runLink(link, target, env);
                if (resumed) {
                    shell.writeln(
                        "Running already: brought to the front, link handed to it."
                    );
                }
                (document.activeElement as HTMLElement)?.blur?.();
                return 0;
            }
            if (transform) {
                const result = await bundler.prepare(target);
                result.Warnings?.forEach((w) =>
                    shell.writeln(formatMessage(w))
                );
                result.Errors?.forEach((e) => shell.writeln(formatMessage(e)));
                if (result.Errors?.length) return 1;
            }
            const ctx = await runFn({
                directory: target,
                env,
                mode: transform ? "transform" : undefined,
                logs
            });
            window.fullstacked.open(ctx);
            (document.activeElement as HTMLElement)?.blur?.();
        } catch (e) {
            shell.writeln(`run: ${(e as Error).message}`);
            return 1;
        }

        return 0;
    }
};
