import { Command } from "./types";
import { fullstacked } from "./fullstacked";

// TypeScript's compiler, from the core: nothing to install.
export const tsc: Command = {
    name: "tsc",
    description: "Type-check with TypeScript, short for fullstacked tsc",
    execute: (args, shell, onCancel, env) =>
        fullstacked.execute(["tsc", ...args], shell, onCancel, env)
};
