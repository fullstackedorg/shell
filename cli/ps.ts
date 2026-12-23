import contexts, { type LogEntry, type LogOptions } from "fullstacked/contexts";
import { Command } from "./types";
import {
    formatContexts,
    parseContextId,
    parseKillArgs,
    parseLogsArgs
} from "../utils/contexts";

const DOCS = "Learn more: https://docs.fullstacked.org/running-projects";

function isHelp(args: string[]) {
    return args.some((a) => a === "-h" || a === "--help" || a === "help");
}

function message(e: unknown) {
    const text = e instanceof Error ? e.message : String(e);
    return text.match(/^error from bridge: \[(.*)\]$/s)?.[1] ?? text;
}

export const ps: Command = {
    name: "ps",
    description: "List the running projects",
    execute: async (args, shell) => {
        if (isHelp(args)) {
            shell.writeln("Usage: ps");
            shell.writeln("");
            shell.writeln(
                "The running contexts under the shell's root: id (* is the"
            );
            shell.writeln(
                "shell), the context that ran it, whether it has a window,"
            );
            shell.writeln("and its directory.");
            shell.writeln(DOCS);
            return 0;
        }
        formatContexts(await contexts.list()).forEach((line) =>
            shell.writeln(line)
        );
        return 0;
    }
};

export const kill: Command = {
    name: "kill",
    description: "Close a running project",
    execute: async (args, shell) => {
        const parsed = parseKillArgs(args);
        if (parsed.help) {
            shell.writeln("Usage: kill [-r|--recursive] <id>...");
            shell.writeln("");
            shell.writeln(
                "Closes a context and its window. The projects it ran keep"
            );
            shell.writeln("running, unless -r closes them too.");
            shell.writeln(DOCS);
            return 0;
        }
        if ("error" in parsed && parsed.error !== undefined) {
            shell.writeln(`kill: ${parsed.error}`);
            return 1;
        }
        if (!("ids" in parsed)) return 1;
        let code = 0;
        for (const id of parsed.ids) {
            try {
                await contexts.close(id, { recursive: parsed.recursive });
            } catch (e) {
                shell.writeln(`kill: ${message(e)}`);
                code = 1;
            }
        }
        return code;
    }
};

function oneId(
    name: string,
    args: string[],
    shell: Parameters<Command["execute"]>[1]
) {
    const positionals = args.filter((a) => !a.startsWith("-"));
    const id = parseContextId(positionals[0]);
    if (id === null || positionals.length !== 1) {
        shell.writeln(
            `${name}: ${positionals.length ? `not a context id: ${positionals.join(" ")}` : "a context id is required"}`
        );
        return null;
    }
    return id;
}

export const focus: Command = {
    name: "focus",
    description: "Bring a running project's window to the front",
    execute: async (args, shell) => {
        if (isHelp(args)) {
            shell.writeln("Usage: focus <id>");
            shell.writeln("");
            shell.writeln(
                "Brings the window of a running context to the front, or opens"
            );
            shell.writeln("one if it has none.");
            shell.writeln(DOCS);
            return 0;
        }
        const id = oneId("focus", args, shell);
        if (id === null) return 1;
        try {
            await contexts.focus(id);
            return 0;
        } catch (e) {
            shell.writeln(`focus: ${message(e)}`);
            return 1;
        }
    }
};

export const reload: Command = {
    name: "reload",
    description: "Reload a running project's page in place",
    execute: async (args, shell) => {
        if (isHelp(args)) {
            shell.writeln("Usage: reload <id>");
            shell.writeln("");
            shell.writeln(
                "Reloads the page of a context in its window, like a browser"
            );
            shell.writeln(
                "reload. Nothing is built. The projects it ran keep running."
            );
            shell.writeln(DOCS);
            return 0;
        }
        const id = oneId("reload", args, shell);
        if (id === null) return 1;
        try {
            await contexts.reload(id);
            return 0;
        } catch (e) {
            shell.writeln(`reload: ${message(e)}`);
            return 1;
        }
    }
};

export const logs: Command = {
    name: "logs",
    description: "Read what a running project logs",
    execute: async (args, shell, onCancel) => {
        const parsed = parseLogsArgs(args);
        if (parsed.help) {
            shell.writeln("Usage: logs [-f] [--level <level>] [--json] <id>");
            shell.writeln("");
            shell.writeln(
                "Prints what the page of a context logged: its console, uncaught"
            );
            shell.writeln(
                "errors and failed requests. They are kept from its start with"
            );
            shell.writeln("run --logs, otherwise from the first time you ask.");
            shell.writeln("");
            shell.writeln(
                "  -f, --follow  Go on with the ones that come, until Ctrl+C"
            );
            shell.writeln(
                "  --level       debug, log, info, warn or error: that one and worse"
            );
            shell.writeln("  --json        One entry in JSON on each line");
            shell.writeln(DOCS);
            return 0;
        }
        if (!("id" in parsed)) {
            shell.writeln(`logs: ${"error" in parsed ? parsed.error : ""}`);
            return 1;
        }
        const { id, follow, json } = parsed;
        const options = { level: parsed.level as LogOptions["level"] };
        const print = (entries: LogEntry[]) => {
            for (const entry of entries) {
                const text = json
                    ? JSON.stringify(entry)
                    : contexts.formatLog(entry);
                shell.writeln(text.replace(/\r?\n/g, "\r\n"));
            }
        };
        try {
            const { logs: kept } = await contexts.get(id);
            if (!kept) {
                shell.writeln(`The logs of ${id} are kept from now on.`);
            }
            if (!follow) {
                print(await contexts.logs(id, options));
                return 0;
            }
            const watching = await contexts.watchLogs(id, print, options);
            const cancelled = new Promise<void>((resolve) =>
                onCancel(() => {
                    watching.stop();
                    resolve();
                })
            );
            await Promise.race([watching.ended, cancelled]);
            return 0;
        } catch (e) {
            shell.writeln(`logs: ${message(e)}`);
            return 1;
        }
    }
};
