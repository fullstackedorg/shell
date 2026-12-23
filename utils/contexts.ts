// What ps, kill, focus, reload and logs print and read, without the runtime: tested
// on their own (test/index.ts)

export type ContextRow = {
    id: number;
    serial?: number;
    directory: string;
    parent?: number | null;
    children: number[];
    window: boolean;
    safe: boolean;
    transform: boolean;
    self: boolean;
};

// ps: one line per context, the shell's own marked
export function formatContexts(rows: ContextRow[]): string[] {
    const header = ["ID", "PARENT", "WINDOW", "DIRECTORY"];
    const lines = rows.map((row) => [
        String(row.id) + (row.self ? "*" : ""),
        row.parent == null ? "-" : String(row.parent),
        row.window ? "yes" : "no",
        row.directory +
            [
                row.transform ? " (transform)" : "",
                row.safe ? " (safe)" : ""
            ].join("")
    ]);
    const widths = header.map((h, i) =>
        Math.max(h.length, ...lines.map((l) => l[i].length))
    );
    const format = (cells: string[]) =>
        cells
            .map((cell, i) =>
                i === cells.length - 1 ? cell : cell.padEnd(widths[i])
            )
            .join("  ");
    return [format(header), ...lines.map(format)];
}

// a context id argument: 0 to 255
export function parseContextId(arg: string | undefined): number | null {
    if (arg === undefined || !/^\d{1,3}$/.test(arg)) return null;
    const id = Number(arg);
    return id <= 255 ? id : null;
}

export type KillArgs =
    | { help: true; error?: undefined }
    | { help?: false; error: string }
    | { help?: false; error?: undefined; ids: number[]; recursive: boolean };

// kill [-r|--recursive] <id>...
export function parseKillArgs(args: string[]): KillArgs {
    if (args.some((a) => a === "-h" || a === "--help" || a === "help")) {
        return { help: true };
    }
    let recursive = false;
    const ids: number[] = [];
    for (const arg of args) {
        if (arg === "-r" || arg === "--recursive") {
            recursive = true;
        } else if (arg.startsWith("-")) {
            return { error: `unknown option ${arg}` };
        } else {
            const id = parseContextId(arg);
            if (id === null) return { error: `not a context id: ${arg}` };
            ids.push(id);
        }
    }
    if (!ids.length) return { error: "a context id is required" };
    return { ids, recursive };
}

export type LogsArgs =
    | { help: true; error?: undefined }
    | { help?: false; error: string }
    | {
          help?: false;
          error?: undefined;
          id: number;
          follow: boolean;
          json: boolean;
          level?: string;
      };

// logs [-f|--follow] [--level <level>] [--json] <id>
export function parseLogsArgs(args: string[]): LogsArgs {
    if (args.some((a) => a === "-h" || a === "--help" || a === "help")) {
        return { help: true };
    }
    let follow = false;
    let json = false;
    let level: string | undefined;
    const ids: number[] = [];
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === "-f" || arg === "--follow") {
            follow = true;
        } else if (arg === "--json") {
            json = true;
        } else if (arg === "--level") {
            level = args[++i];
            if (!level) return { error: "--level needs a level" };
        } else if (arg.startsWith("--level=")) {
            level = arg.slice("--level=".length);
        } else if (arg.startsWith("-")) {
            return { error: `unknown option ${arg}` };
        } else {
            const id = parseContextId(arg);
            if (id === null) return { error: `not a context id: ${arg}` };
            ids.push(id);
        }
    }
    if (ids.length !== 1) return { error: "a context id is required" };
    return { id: ids[0], follow, json, level };
}
