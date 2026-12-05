import pins from "fullstacked/pin";
import { Command } from "./types";
import { PIN_HELP, parsePinArgs } from "../utils/pin";

export const pin: Command = {
    name: "pin",
    description: "Pin a project: its own icon on this device",
    execute: async (args, shell) => {
        const parsed = parsePinArgs(args);
        switch (parsed.action) {
            case "help":
                PIN_HELP.forEach((line) => shell.writeln(line));
                return 0;
            case "error":
                shell.writeln(`pin: ${parsed.message}`);
                shell.writeln("Try pin --help");
                return 1;
            case "list": {
                const list = await pins.list();
                if (!list.length) {
                    shell.writeln("No pinned project.");
                    return 0;
                }
                for (const p of list) {
                    shell.writeln(`${p.name}`);
                    shell.writeln(`    ${p.link}`);
                }
                return 0;
            }
            case "remove":
                try {
                    const removed = await pins.unpin(parsed.link);
                    shell.writeln(`Unpinned ${removed.name}`);
                    return 0;
                } catch (e) {
                    shell.writeln(`pin: ${message(e)}`);
                    return 1;
                }
            case "pin":
                try {
                    const { pin, message: hostMessage } = await pins.pin(
                        parsed.link,
                        { name: parsed.name, icon: parsed.icon }
                    );
                    shell.writeln(`Pinned ${pin.name}`);
                    shell.writeln(`    ${pin.link}`);
                    hostMessage
                        ?.split("\n")
                        .forEach((line) => shell.writeln(line));
                    return 0;
                } catch (e) {
                    shell.writeln(`pin: ${message(e)}`);
                    return 1;
                }
        }
    }
};

// the core's errors come as "error from bridge: [<message>]"
function message(e: unknown) {
    const text = e instanceof Error ? e.message : String(e);
    return text.match(/^error from bridge: \[(.*)\]$/s)?.[1] ?? text;
}
