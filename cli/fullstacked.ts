import { Command } from "./types";
import { Shell } from "../shell";
import { commands } from "./index";

export const fullstacked: Command = {
    name: "fullstacked",
    description: "Compile and run a FullStacked project",
    execute: async (
        args: string[],
        shell: Shell,
        onCancel: (handler: () => void) => void,
        env?: Record<string, string>
    ) => {
        const fullstackedMod = await import("fullstacked");
        const fullstackedLib = fullstackedMod.default || fullstackedMod;
        const cancelled = new AbortController();
        onCancel(() => {
            cancelled.abort();
            for (const rl of fullstackedLib.getActiveInterfaces()) {
                rl.close();
            }
        });
        const code = await fullstackedLib.execute(["fullstacked", ...args], {
            stdio: [shell, shell, shell],
            signal: cancelled.signal,
            // package.json's scripts: lines of this shell, with its commands
            scripts: {
                commands: () => Object.keys(commands),
                run: (line, project) => runIn(project, line, shell, env)
            }
        });
        return typeof code === "number" ? code : 0;
    }
};

async function runIn(
    folder: string,
    line: string,
    shell: Shell,
    env?: Record<string, string>
) {
    const before = process.cwd();
    process.chdir(folder);
    try {
        return await shell.executeLine(line, undefined, env);
    } finally {
        // `cd` in a script is the script's
        process.chdir(before);
    }
}

export default fullstacked;
