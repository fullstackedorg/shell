import contexts from "fullstacked/contexts";
import { Command } from "./types";
import { formatContexts, parseContextId, parseKillArgs } from "../utils/contexts";
import { formatMessage } from "./utils";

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
            shell.writeln("The running contexts under the shell's root: id (* is the");
            shell.writeln("shell), the context that ran it, whether it has a window,");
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
            shell.writeln("Closes a context and its window. The projects it ran keep");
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

function oneId(name: string, args: string[], shell: Parameters<Command["execute"]>[1]) {
    const positionals = args.filter((a) => !a.startsWith("-"));
    const id = parseContextId(positionals[0]);
    if (id === null || positionals.length !== 1) {
        shell.writeln(`${name}: ${positionals.length ? `not a context id: ${positionals.join(" ")}` : "a context id is required"}`);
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
            shell.writeln("Brings the window of a running context to the front, or opens");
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
    description: "Rebuild a running project and reload it in place",
    execute: async (args, shell) => {
        if (isHelp(args)) {
            shell.writeln("Usage: reload <id>");
            shell.writeln("");
            shell.writeln("Builds the project of a context again and reloads its page in");
            shell.writeln("its window. The projects it ran keep running.");
            shell.writeln(DOCS);
            return 0;
        }
        const id = oneId("reload", args, shell);
        if (id === null) return 1;
        try {
            const result = await contexts.reload(id);
            result.Warnings.forEach((w) => shell.writeln(formatMessage(w)));
            if (result.Errors.length) {
                result.Errors.forEach((e) => shell.writeln(formatMessage(e)));
                return 1;
            }
            return 0;
        } catch (e) {
            shell.writeln(`reload: ${message(e)}`);
            return 1;
        }
    }
};
