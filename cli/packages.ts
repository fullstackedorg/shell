import { Command } from "./types";
import { npm } from "./npm";

export const packages: Command = {
    name: "packages",
    description: "Manage packages, like npm",
    execute: npm.execute
};
