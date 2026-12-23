import { Command } from "./types";
import { fullstacked } from "./fullstacked";

// The same as `fullstacked exec`
export const exec: Command = {
    name: "exec",
    description: "Execute a remote or local script",
    execute: (args, shell, onCancel, env) =>
        fullstacked.execute(["exec", ...args], shell, onCancel, env)
};

export default exec;
