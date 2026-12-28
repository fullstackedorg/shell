import runFn from "fullstacked/run";
import contexts from "fullstacked/contexts";
import pins from "fullstacked/pin";
import { Shell } from "../shell";
import { Command } from "./types";
import { fullstacked } from "./fullstacked";
import { parseArgs } from "./utils";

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
                "Usage: run [directory] [--bundle] [--logs] [-l <fullstacked://run/... link>]"
            );
            shell.writeln(
                "  --bundle     Bundle it into out/ and run it from there. By default, it runs from its sources, or from the bundle this terminal made last"
            );
            shell.writeln(
                "  --logs       Keep what it logs from its start: logs <id> prints it"
            );
            shell.writeln(
                "  -l, --deeplink  Hand the project a link once it runs; a pinned project that runs already comes to the front instead"
            );
            return 0;
        }
        // flags without a value: parseArgs would take the directory as theirs
        const valueless = ["--bundle", "--transform", "--logs"];
        const mode = ["--bundle", "--transform"].find((f) => args.includes(f));
        const logs = args.includes("--logs");
        const { positionals, flags } = parseArgs(
            args.filter((arg) => !valueless.includes(arg))
        );
        const target = positionals[0] || ".";
        const link = flags.l ?? flags.deeplink;

        // builds it with its plugins, then runs it
        const build = async (mode: string) => {
            const plugins = await pins.projectPlugins(target);
            return fullstacked.execute(
                [
                    mode,
                    ...(logs ? ["--logs"] : []),
                    ...plugins.flatMap((name) => ["-p", name]),
                    ...Object.entries(env ?? {}).flatMap(([key, value]) => [
                        "-e",
                        `${key}=${value}`
                    ]),
                    ...(typeof link === "string" ? ["-l", link] : []),
                    target
                ],
                shell,
                onCancel,
                env
            );
        };

        try {
            if (mode) return await build(mode);

            // a run link (a pin of a project that ships built): what is
            // built runs, never a build
            if (typeof link === "string") {
                const { resumed } = await pins.runLink(link, target, env);
                if (resumed) {
                    shell.writeln(
                        "Running already: brought to the front, link handed to it."
                    );
                }
                (document.activeElement as HTMLElement)?.blur?.();
                return 0;
            }

            const ctx = await runFn({ directory: target, env, logs });
            if ((await contexts.get(ctx)).transform) {
                // from its sources: they are prepared before its page opens
                await contexts.close(ctx);
                return await build("--transform");
            }
            window.fullstacked.open(ctx);
            (document.activeElement as HTMLElement)?.blur?.();
        } catch (e) {
            shell.writeln(`run: ${(e as Error).message}`);
            return 1;
        }

        return 0;
    }
};
