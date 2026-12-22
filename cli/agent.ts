import { Command } from "./types";
import { fullstacked } from "./fullstacked";

// The shell of an app: `agent connect <url>` reaches an agent, the CLI runs
// them (see lib/agent/cli.ts in the core).
export const agent: Command = {
    name: "agent",
    description: "Work with coding agents, short for fullstacked agent",
    execute: (args, shell, onCancel, env) =>
        fullstacked.execute(["agent", ...args], shell, onCancel, env)
};
