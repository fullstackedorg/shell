import { Shell } from "../shell";

// What a command reads from the user while it runs (captureInput): a line,
// or a choice in a list. Ctrl+C resolves null.

const CTRL_C = "\u0003";
const ENTER = "\r";
const BACKSPACE = "\u007f";
const UP = "\u001b[A";
const DOWN = "\u001b[B";

/** Reads a line, echoed (pasting works); null on Ctrl+C. */
export function readLine(shell: Shell, prompt = ""): Promise<string | null> {
    return new Promise((resolve) => {
        let line = "";
        shell.write(prompt);
        shell.captureInput((data) => {
            if (data === CTRL_C) {
                shell.releaseInput();
                shell.write("^C\r\n");
                resolve(null);
                return;
            }
            for (const char of data) {
                if (char === ENTER || char === "\n") {
                    shell.releaseInput();
                    shell.write("\r\n");
                    resolve(line);
                    return;
                }
                if (char === BACKSPACE || char === "\b") {
                    if (line.length > 0) {
                        line = line.slice(0, -1);
                        shell.write("\b \b");
                    }
                    continue;
                }
                // escape sequences (arrows) aren't text
                if (char < " " || char === "\u001b") continue;
                line += char;
                shell.write(char);
            }
        });
    });
}

export type Choice = {
    label: string;
    hint?: string;
    selected?: boolean;
};

/**
 * A list to pick from with the arrows: Enter picks the highlighted one, or
 * with `multiple`, Space toggles and Enter confirms. Resolves the indexes
 * picked, null on Ctrl+C.
 */
export function choose(
    shell: Shell,
    choices: Choice[],
    options?: { multiple?: boolean }
): Promise<number[] | null> {
    const multiple = !!options?.multiple;
    const selected = choices.map((c) => !!c.selected);
    let cursor = 0;
    let drawn = false;

    const draw = () => {
        if (drawn) shell.write(`\u001b[${choices.length}A`);
        drawn = true;
        choices.forEach((choice, i) => {
            const pointer = i === cursor ? "\u001b[36m›\u001b[0m" : " ";
            const box = multiple ? (selected[i] ? "[x] " : "[ ] ") : "";
            const hint = choice.hint
                ? `  \u001b[90m${choice.hint}\u001b[0m`
                : "";
            shell.write(
                `\u001b[2K\r${pointer} ${box}${choice.label}${hint}\r\n`
            );
        });
    };

    return new Promise((resolve) => {
        draw();
        shell.captureInput((data) => {
            switch (data) {
                case CTRL_C:
                    shell.releaseInput();
                    shell.write("^C\r\n");
                    resolve(null);
                    return;
                case UP:
                    cursor = (cursor + choices.length - 1) % choices.length;
                    break;
                case DOWN:
                    cursor = (cursor + 1) % choices.length;
                    break;
                case " ":
                    if (multiple) selected[cursor] = !selected[cursor];
                    break;
                case ENTER:
                    shell.releaseInput();
                    resolve(
                        multiple
                            ? selected.flatMap((s, i) => (s ? [i] : []))
                            : [cursor]
                    );
                    return;
                default: {
                    // a number picks that line
                    const n = parseInt(data);
                    if (n >= 1 && n <= choices.length) cursor = n - 1;
                }
            }
            draw();
        });
    });
}
