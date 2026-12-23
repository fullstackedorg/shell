import { Command } from "./types";
import type { Shell } from "../shell";
import { fullstacked } from "./fullstacked";

// The same git as `fullstacked git`. A host that asks for a sign-in gets the
// shell's answer (its git-auth plugin, see shell.ts).
export const git: Command = {
    name: "git",
    description: "Run git commands",
    execute: async (args, shell, onCancel, env) => {
        const run = (...args: string[]) =>
            fullstacked.execute(["git", ...args], shell, onCancel, env);

        const [command, ...rest] = args;
        if (command === "tags") return run("tag", ...rest);
        // a new repository with its remote
        if (command === "init" && rest[0]?.includes("://")) {
            return (
                (await run("init")) || run("remote", "add", "origin", rest[0])
            );
        }
        if (command === "clone") {
            for (const [i, arg] of rest.entries()) {
                rest[i] = await saveCredentialsOf(arg, shell);
            }
        }
        return run(...(command ? [command, ...rest] : []));
    }
};

/** https://user:password@host/...: kept for the host, out of the repository */
async function saveCredentialsOf(arg: string, shell: Shell) {
    if (!arg.includes("://")) return arg;
    let url: URL;
    try {
        url = new URL(arg);
    } catch {
        return arg;
    }
    if (!url.username || !url.password) return arg;
    await shell.saveGitCredentials(
        url.host,
        decodeURIComponent(url.username),
        decodeURIComponent(url.password)
    );
    url.username = "";
    url.password = "";
    return url.toString();
}
