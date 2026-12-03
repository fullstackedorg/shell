import gitLib from "fullstacked/git";
import type { Shell } from "../shell";
import { green, red } from "../utils/colors";
import fs from "fs";
import path from "path";

// git lfs track / untrack / ls-files. The core downloads LFS files on clone,
// checkout and pull, and uploads them on push: tracking is all left to do.

const lfsAttributes = "filter=lfs diff=lfs merge=lfs -text";

// written like git-lfs writes them: in .gitattributes a space ends the
// pattern and a leading # starts a comment
function escapePattern(pattern: string) {
    return pattern.replace(/ /g, "[[:space:]]").replace(/^#/, "\\#");
}

function attributesPath(directory: string) {
    return path.resolve(directory, ".gitattributes");
}

async function readAttributes(directory: string) {
    try {
        return await fs.promises.readFile(attributesPath(directory), "utf-8");
    } catch (e) {
        return "";
    }
}

// the escaped pattern of a line that sends files through LFS
function lfsPatternOf(line: string): string | null {
    const [pattern, ...attributes] = line.trim().split(/\s+/);
    if (!pattern || pattern.startsWith("#")) return null;
    return attributes.includes("filter=lfs") ? pattern : null;
}

async function track(directory: string, patterns: string[], shell: Shell) {
    const content = await readAttributes(directory);
    const tracked = content
        .split("\n")
        .map(lfsPatternOf)
        .filter((p): p is string => p !== null);

    if (patterns.length === 0) {
        shell.writeln("Listing tracked patterns");
        // as written, like git-lfs lists them
        tracked.forEach((p) => shell.writeln(`    ${p} (.gitattributes)`));
        return;
    }

    const added: string[] = [];
    for (const pattern of patterns) {
        const escaped = escapePattern(pattern);
        if (tracked.includes(escaped) || added.includes(escaped)) {
            shell.writeln(`"${pattern}" already supported`);
            continue;
        }
        added.push(escaped);
        shell.writeln(`Tracking "${pattern}"`);
    }

    if (added.length === 0) return;

    const prefix = content === "" || content.endsWith("\n") ? "" : "\n";
    const lines = added.map((p) => `${p} ${lfsAttributes}\n`).join("");
    await fs.promises.writeFile(
        attributesPath(directory),
        content + prefix + lines
    );
}

async function untrack(directory: string, patterns: string[], shell: Shell) {
    if (patterns.length === 0)
        throw new Error("Usage: git lfs untrack <pattern>...");

    const content = await readAttributes(directory);
    const escaped = patterns.map(escapePattern);
    const kept = content
        .split("\n")
        .filter((line) => !escaped.includes(lfsPatternOf(line) ?? ""));

    patterns.forEach((p) => shell.writeln(`Untracking "${p}"`));
    await fs.promises.writeFile(attributesPath(directory), kept.join("\n"));
}

async function lsFiles(directory: string, shell: Shell) {
    const files = await gitLib.lfsFiles(directory);
    files.forEach((file) =>
        shell.writeln(
            `${file.oid.substring(0, 10)} ${
                file.downloaded ? green("*") : red("-")
            } ${file.path}`
        )
    );
}

function printLfsHelp(shell: Shell) {
    shell.writeln("usage: git lfs <command> [<args>]\n");
    shell.writeln(
        "   track [<pattern>...]    Track files matching the patterns with Git LFS, or list the tracked patterns"
    );
    shell.writeln(
        "   untrack <pattern>...    Stop tracking files matching the patterns"
    );
    shell.writeln(
        "   ls-files                List the files stored in Git LFS (* downloaded, - pointer only)"
    );
    shell.writeln(
        "\nAfter track, add .gitattributes and the files: git add stores them in Git LFS."
    );
}

export async function gitLfs(args: string[], directory: string, shell: Shell) {
    const [command, ...rest] = args;
    switch (command) {
        case "track":
            return track(directory, rest, shell);
        case "untrack":
            return untrack(directory, rest, shell);
        case "ls-files":
            return lsFiles(directory, shell);
        default:
            printLfsHelp(shell);
    }
}
