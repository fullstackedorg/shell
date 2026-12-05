import { Command } from "./types";
import { Shell } from "../shell";

export const exit: Command = {
    name: "exit",
    description: "exit the shell",
    execute: async (
        args: string[],
        shell: Shell,
        onCancel: (handler: () => void) => void
    ) => {
        if (
            args.includes("--help") ||
            args.includes("-h") ||
            args[0] === "help"
        ) {
            shell.writeln("Usage: exit [--all] [delay]");
            shell.writeln("");
            shell.writeln("  --all  also close the projects the shell ran (and theirs),");
            shell.writeln("         else they keep running");
            return 0;
        }
        const all = args.includes("--all") || args.includes("-a");
        const rest = args.filter((a) => a !== "--all" && a !== "-a");
        const delay = rest[0] ? parseInt(rest[0], 10) : undefined;
        await shell.exit(isNaN(delay) ? undefined : delay, all);
    }
};
