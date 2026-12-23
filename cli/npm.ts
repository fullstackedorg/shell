import { Command } from "./types";
import { fullstacked } from "./fullstacked";

// The same npm as `fullstacked npm`. Its scripts run in this shell.
export const npm: Command = {
    name: "npm",
    description: "Install packages and run scripts",
    execute: (args, shell, onCancel, env) =>
        fullstacked.execute(["npm", ...args], shell, onCancel, env)
};
