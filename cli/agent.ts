import * as agents from "fullstacked/agent";
import type { Event, HarnessInfo } from "fullstacked/agent";
import { Command } from "./types";
import { Shell } from "../shell";
import { parseArgs } from "./utils";
import { getConfig, setConfig } from "./config";
import { choose, readLine } from "../utils/input";
import { cyan, gray, green, red, yellow } from "../utils/colors";

// `agent`: coding agents (harnesses over ACP) in the shell, for direct
// conversations: a session ends with its conversation (/quit, Ctrl+C at an
// empty prompt, or the shell closing). See docs/architecture.md#agents.

const DEFAULT_KEY = "agent.default";

const HELP = `Usage: agent [--with <harness>] [-p "<prompt>"]
       agent <command>

Talks with a coding agent about the project in this folder.

  agent                     a conversation with the default agent
  agent --with <harness>    a conversation with another one
  agent -p "<prompt>"       one prompt, then exit

Commands:
  setup [--detected --yes]  find, install and sign in the agents you can use
  list                      the agents and their state
  install <harness>         install one
  login <harness>           sign one in
  default [<harness>]       show or set the default agent

In a conversation: /mode [<mode>] lists or switches modes, /cancel ends the
agent's turn (or Ctrl+C), /quit ends the conversation.`;

const crlf = (text: string) => text.replace(/\r?\n/g, "\r\n");

export const agent: Command = {
    name: "agent",
    description: "Work with a coding agent on this project",
    execute: async (args, shell, onCancel) => {
        const { flags, positionals } = parseArgs(args);
        if (flags.h || flags.help || positionals[0] === "help") {
            shell.writeln(crlf(HELP));
            return 0;
        }
        try {
            switch (positionals[0]) {
                case "setup":
                    return await setup(shell, !!flags.detected && !!flags.yes);
                case "list":
                    return await list(shell);
                case "install":
                    return await install(shell, positionals[1]);
                case "login":
                    return await login(shell, positionals[1], onCancel);
                case "default":
                    return await setDefault(shell, positionals[1]);
                case undefined:
                    return await converse(
                        shell,
                        flags.with as string,
                        typeof flags.p === "string" ? flags.p : undefined,
                        onCancel
                    );
                default:
                    shell.writeln(`agent: unknown command ${positionals[0]}`);
                    shell.writeln(crlf(HELP));
                    return 1;
            }
        } catch (e: any) {
            shell.writeln(red(`agent: ${e?.message ?? e}`));
            return 1;
        }
    }
};

async function harness(id: string): Promise<HarnessInfo> {
    const all = await agents.harnesses();
    const found = all.find((h) => h.id === id);
    if (!found) {
        throw new Error(
            `no agent ${id} (one of ${all.map((h) => h.id).join(", ")})`
        );
    }
    return found;
}

async function list(shell: Shell) {
    const all = await agents.harnesses();
    const preferred = await getConfig(DEFAULT_KEY);
    for (const h of all) {
        let state = h.available
            ? gray("not installed")
            : gray("not on this computer");
        if (h.installed) {
            const status = await agents.status(h.id).catch((): null => null);
            state =
                status?.signedIn === false
                    ? yellow("installed, not signed in")
                    : green("installed");
        }
        const found = h.detected
            ? gray(
                  `  (${h.detected.command} ${h.detected.version ?? ""} found)`
              )
            : "";
        const mark = h.id === preferred ? cyan(" default") : "";
        shell.writeln(
            `  ${h.id.padEnd(12)} ${`${h.name} ${h.version}`.padEnd(22)} ${state}${mark}${found}`
        );
    }
    return 0;
}

async function install(shell: Shell, id: string) {
    if (!id) throw new Error("which one? agent install <harness>");
    const h = await harness(id);
    if (h.installed) {
        shell.writeln(`${h.name} ${h.version} is installed`);
        return 0;
    }
    await installQuietly(shell, h);
    return 0;
}

async function installQuietly(shell: Shell, h: HarnessInfo) {
    const emitter = await agents.install(h.id);
    let last = "";
    emitter.on("progress", (p) => {
        const line =
            p.stage === "download"
                ? `Installing ${h.name}… ${Math.round((p.progress ?? 0) * 100)}%`
                : `Installing ${h.name}… ${p.stage === "npm" ? "packages" : p.stage}`;
        if (line !== last) {
            shell.write(`\u001b[2K\r${line}`);
            last = line;
        }
    });
    await emitter.duplex.promise();
    shell.write(`\u001b[2K\rInstalling ${h.name}… ${green("done")}\r\n`);
}

// signs a harness in with its first subscription sign-in, or the one picked
async function login(
    shell: Shell,
    id: string,
    onCancel?: (handler: () => void) => void
) {
    if (!id) throw new Error("which one? agent login <harness>");
    const h = await harness(id);
    if (!h.installed) await installQuietly(shell, h);
    const status = await agents.status(h.id);
    if (status.methods.length === 0) {
        shell.writeln(`${h.name} has no sign-in to run here`);
        return 1;
    }
    let method = status.methods[0];
    if (status.methods.length > 1) {
        shell.writeln(`Sign in to ${h.name} with:`);
        const picked = await choose(
            shell,
            status.methods.map((m) => ({ label: m.name, hint: m.description }))
        );
        if (!picked) return 1;
        method = status.methods[picked[0]];
    }
    return (await signIn(shell, h, method.id, onCancel)) ? 0 : 1;
}

async function signIn(
    shell: Shell,
    h: HarnessInfo,
    method: string,
    onCancel?: (handler: () => void) => void
): Promise<boolean> {
    shell.writeln(`Signing in to ${h.name}…`);
    const emitter = await agents.login(h.id, method);
    let failure = "";
    emitter.on("output", (text) => shell.write(crlf(text)));
    emitter.on("done", (error) => (failure = error));
    // what the user types goes to the sign-in (a code to paste)
    shell.captureInput((data) => {
        if (data === "\u0003") {
            emitter.duplex.end?.();
            return;
        }
        shell.write(data === "\r" ? "\r\n" : data);
        emitter.duplex.write(
            new TextEncoder().encode(data === "\r" ? "\n" : data)
        );
    });
    onCancel?.(() => emitter.duplex.end?.());
    try {
        await emitter.duplex.promise();
    } catch (e: any) {
        failure = e?.message ?? String(e);
    } finally {
        shell.releaseInput();
    }
    if (failure) {
        shell.writeln(red(`\r\nNot signed in: ${failure}`));
        return false;
    }
    shell.writeln(green(`\r\nSigned in to ${h.name}`));
    return true;
}

async function setDefault(shell: Shell, id?: string) {
    if (!id) {
        const current = await getConfig(DEFAULT_KEY);
        shell.writeln(current ?? "no default agent: agent setup picks one");
        return current ? 0 : 1;
    }
    const h = await harness(id);
    await setConfig(DEFAULT_KEY, h.id);
    shell.writeln(`Default agent: ${h.name}`);
    return 0;
}

async function setup(shell: Shell, detectedOnly: boolean) {
    shell.writeln("Looking for agents on this computer…");
    const all = (await agents.harnesses()).filter((h) => h.available);
    const ready: HarnessInfo[] = [];
    for (const h of all) {
        if (h.installed) {
            const status = await agents.status(h.id).catch((): null => null);
            const signedIn = status?.signedIn !== false;
            shell.writeln(
                `  ${green("✓")} ${h.name} ${h.version}   ${signedIn ? "signed in" : yellow("not signed in")}`
            );
            if (signedIn) ready.push(h);
        } else if (h.detected) {
            shell.writeln(
                `  ${cyan("·")} ${h.name}: ${h.detected.command} ${h.detected.version ?? ""} found`
            );
        }
    }
    if (!all.some((h) => h.installed || h.detected)) {
        shell.writeln("  · nothing found");
    }

    let picked: HarnessInfo[];
    if (detectedOnly) {
        picked = all.filter((h) => h.installed || h.detected);
    } else {
        shell.writeln(
            "\r\nWhich subscriptions do you have? (space to select, enter to confirm)"
        );
        const indexes = await choose(
            shell,
            all.map((h) => ({
                label: `${h.subscription.padEnd(40)} → ${h.name}`,
                hint: ready.includes(h) ? "already set up" : undefined,
                selected: h.installed || !!h.detected
            })),
            { multiple: true }
        );
        if (!indexes) return 1;
        picked = indexes.map((i) => all[i]);
    }

    for (const h of picked) {
        if (ready.includes(h)) continue;
        if (!h.installed) await installQuietly(shell, h);
        const status = await agents.status(h.id);
        if (status.signedIn !== false) {
            ready.push(h);
            continue;
        }
        if (detectedOnly || status.methods.length === 0) {
            shell.writeln(
                yellow(`${h.name} isn't signed in: agent login ${h.id}`)
            );
            continue;
        }
        if (await signIn(shell, h, status.methods[0].id)) ready.push(h);
    }

    const current = await getConfig(DEFAULT_KEY);
    if (ready.length > 0 && !ready.some((h) => h.id === current)) {
        await setConfig(DEFAULT_KEY, ready[0].id);
    }
    const preferred =
        ready.find((h) => h.id === (current ?? ready[0].id)) ?? ready[0];
    if (preferred) {
        shell.writeln(
            `\r\nDefault agent: ${preferred.name} (change with \`agent default\`)`
        );
    } else {
        shell.writeln("\r\nNo agent is ready yet.");
    }
    return 0;
}

// a conversation: the agent's messages stream in, its tool calls collapse to
// a line, its questions are answered inline
async function converse(
    shell: Shell,
    id: string | undefined,
    once: string | undefined,
    onCancel: (handler: () => void) => void
) {
    id = id ?? (await getConfig(DEFAULT_KEY));
    if (!id) throw new Error("no default agent: run agent setup");
    const h = await harness(id);
    if (!h.installed)
        throw new Error(`${h.name} isn't installed: agent install ${h.id}`);

    const session = await agents.start(h.id, { owned: true });
    const modes = (session.new as any)?.modes;
    shell.writeln(
        gray(
            `${h.name} in ${process.cwd()}${modes?.currentModeId ? `, mode ${modes.currentModeId}` : ""}. /quit to end.`
        )
    );

    const view = new View(shell, session.id);
    const emitter = await agents.events(session.id);
    emitter.on("event", (e) => view.show(e));
    const ended = emitter.duplex.promise().catch(() => {});

    let quitting = false;
    const quit = async () => {
        quitting = true;
        await agents.close(session.id).catch(() => {});
    };
    onCancel(() => {
        quit();
    });

    // while the agent works, Ctrl+C ends its turn (not the conversation)
    const duringTurn = (data: string) => {
        if (data === "\u0003") {
            shell.write(gray("^C"));
            agents.cancel(session.id).catch(() => {});
        }
    };
    view.resume = () => shell.captureInput(duringTurn);

    const turn = async (text: string) => {
        view.turnEnded = new Promise((resolve) => (view.endTurn = resolve));
        view.resume();
        try {
            await agents.prompt(session.id, text);
            await view.turnEnded;
        } finally {
            shell.releaseInput();
        }
    };

    try {
        if (once !== undefined) {
            await turn(once);
            return 0;
        }
        while (!quitting && !view.exited) {
            const line = await readLine(shell, cyan("› "));
            if (line === null) {
                if (view.exited) break;
                // Ctrl+C at the prompt ends the conversation
                break;
            }
            const text = line.trim();
            if (!text) continue;
            if (text === "/quit" || text === "/exit") break;
            if (text.startsWith("/mode")) {
                const mode = text.split(/\s+/)[1];
                const available = modes?.availableModes ?? [];
                if (!mode) {
                    shell.writeln(
                        available.length
                            ? available
                                  .map((m: any) => `  ${m.id}  ${gray(m.name)}`)
                                  .join("\r\n")
                            : "this agent has no modes"
                    );
                    continue;
                }
                await agents
                    .setMode(session.id, mode)
                    .then(() => shell.writeln(gray(`mode ${mode}`)))
                    .catch((e) => shell.writeln(red(e.message)));
                continue;
            }
            if (text === "/cancel") continue;
            await turn(text);
        }
        return 0;
    } finally {
        await quit();
        await ended;
    }
}

// renders a session's events in the shell
class View {
    turnEnded: Promise<void> = Promise.resolve();
    endTurn: () => void = () => {};
    // takes the keyboard back once a question is answered
    resume: () => void = () => {};
    exited = false;
    private atLineStart = true;
    private tools = new Map<string, string>();

    constructor(
        private shell: Shell,
        private session: string
    ) {}

    private write(text: string) {
        if (!text) return;
        this.shell.write(crlf(text));
        this.atLineStart = text.endsWith("\n");
    }

    private line(text: string) {
        if (!this.atLineStart) this.shell.write("\r\n");
        this.shell.write(crlf(text) + "\r\n");
        this.atLineStart = true;
    }

    async show(e: Event) {
        const data = e.data as any;
        switch (e.kind) {
            case "update":
                return this.update(data?.update);
            case "request":
                return this.request(data);
            case "turn-end":
                if (data?.error) this.line(red(data.error));
                else if (data?.stopReason && data.stopReason !== "end_turn")
                    this.line(gray(`(${data.stopReason})`));
                if (!this.atLineStart) this.line("");
                return this.endTurn();
            case "exit":
                this.exited = true;
                this.line(gray(`the agent exited (${data?.code})`));
                return this.endTurn();
        }
    }

    private update(update: any) {
        if (!update) return;
        switch (update.sessionUpdate) {
            case "agent_message_chunk":
                if (update.content?.type === "text")
                    this.write(update.content.text);
                return;
            case "tool_call": {
                this.tools.set(update.toolCallId, update.title);
                this.line(gray(`• ${update.title ?? update.kind ?? "tool"}`));
                this.diffs(update.content);
                return;
            }
            case "tool_call_update": {
                if (update.title)
                    this.tools.set(update.toolCallId, update.title);
                if (update.status === "failed") {
                    this.line(
                        red(
                            `  ✗ ${this.tools.get(update.toolCallId) ?? "tool"}`
                        )
                    );
                }
                this.diffs(update.content);
                return;
            }
            case "plan":
                this.line(
                    (update.entries ?? [])
                        .map((p: any) =>
                            gray(
                                `  ${p.status === "completed" ? "✓" : "·"} ${p.content}`
                            )
                        )
                        .join("\n")
                );
                return;
            case "current_mode_update":
                this.line(gray(`mode ${update.currentModeId}`));
                return;
        }
    }

    // edits as diffs: the lines removed and added
    private diffs(content: any[]) {
        for (const c of content ?? []) {
            if (c.type !== "diff") continue;
            const before = (c.oldText ?? "").split("\n");
            const after = (c.newText ?? "").split("\n");
            const removed = before.filter((l: string) => !after.includes(l));
            const added = after.filter((l: string) => !before.includes(l));
            this.line(gray(`  ${c.path}`));
            removed
                .slice(0, 20)
                .forEach((l: string) => this.line(red(`  - ${l}`)));
            added
                .slice(0, 20)
                .forEach((l: string) => this.line(green(`  + ${l}`)));
            if (removed.length > 20 || added.length > 20)
                this.line(gray("  …"));
        }
    }

    private async request(r: any) {
        if (r.method === "session/request_permission") {
            const title = r.params?.toolCall?.title ?? "the agent asks";
            this.line(yellow(`? ${title}`));
            this.diffs(r.params?.toolCall?.content);
            const options = r.params?.options ?? [];
            const picked = await choose(
                this.shell,
                options.map((o: any) => ({ label: o.name }))
            );
            const answer = picked
                ? {
                      outcome: {
                          outcome: "selected",
                          optionId: options[picked[0]].optionId
                      }
                  }
                : { outcome: { outcome: "cancelled" } };
            await agents.answer(this.session, r.id, answer).catch(() => {});
            this.atLineStart = true;
            this.resume();
            return;
        }
        if (r.method === "elicitation/create") {
            const p = r.params ?? {};
            this.line(yellow(`? ${p.message ?? "the agent asks"}`));
            if (p.mode === "url") {
                this.line(`  ${p.url}`);
                const ok = await readLine(
                    this.shell,
                    gray("  Enter once done, Ctrl+C to decline ")
                );
                await agents
                    .answer(this.session, r.id, {
                        action: ok === null ? "decline" : "accept"
                    })
                    .catch(() => {});
                this.resume();
                return;
            }
            const content: Record<string, any> = {};
            for (const [name, schema] of Object.entries<any>(
                p.requestedSchema?.properties ?? {}
            )) {
                let value: any;
                if (schema.enum || schema.oneOf) {
                    const values =
                        schema.enum ?? schema.oneOf.map((o: any) => o.const);
                    const picked = await choose(
                        this.shell,
                        values.map((v: any) => ({ label: String(v) }))
                    );
                    if (!picked) return this.decline(r.id);
                    value = values[picked[0]];
                } else {
                    const line = await readLine(
                        this.shell,
                        `  ${schema.title ?? name}: `
                    );
                    if (line === null) return this.decline(r.id);
                    value =
                        schema.type === "number" || schema.type === "integer"
                            ? Number(line)
                            : schema.type === "boolean"
                              ? /^(y|yes|true)$/i.test(line)
                              : line;
                }
                content[name] = value;
            }
            await agents
                .answer(this.session, r.id, { action: "accept", content })
                .catch(() => {});
            this.atLineStart = true;
            this.resume();
        }
    }

    private async decline(request: number) {
        await agents
            .answer(this.session, request, { action: "decline" })
            .catch(() => {});
        this.atLineStart = true;
        this.resume();
    }
}
