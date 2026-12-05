// What the pin command reads, without the runtime: tested on its own

export type PinArgs =
    | { action: "help" }
    | { action: "error"; message: string }
    | { action: "list" }
    | { action: "remove"; link: string }
    | { action: "pin"; link: string; name?: string; icon?: string };

// pin [-i|--icon <png>] [-n|--name <name>] <link>
// pin --list
// pin --remove <link>
export function parsePinArgs(args: string[]): PinArgs {
    let name: string | undefined;
    let icon: string | undefined;
    let list = false;
    let remove = false;
    const positionals: string[] = [];

    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        const value = () => {
            const v = args[i + 1];
            i++;
            return v;
        };
        switch (arg) {
            case "-h":
            case "--help":
                return { action: "help" };
            case "-n":
            case "--name":
                name = value();
                if (name === undefined) {
                    return { action: "error", message: `${arg} needs a name` };
                }
                break;
            case "-i":
            case "--icon":
                icon = value();
                if (icon === undefined) {
                    return {
                        action: "error",
                        message: `${arg} needs a PNG file`
                    };
                }
                break;
            case "-l":
            case "--list":
                list = true;
                break;
            case "-r":
            case "--remove":
                remove = true;
                break;
            default:
                if (arg.startsWith("-") && arg.length > 1) {
                    return {
                        action: "error",
                        message: `unknown option ${arg}`
                    };
                }
                positionals.push(arg);
        }
    }

    if (list) {
        return positionals.length || remove || name || icon
            ? { action: "error", message: "--list takes nothing else" }
            : { action: "list" };
    }
    if (positionals.length === 0) {
        return {
            action: "error",
            message: remove ? "--remove needs a link" : "a link is required"
        };
    }
    if (positionals.length > 1) {
        return {
            action: "error",
            message: `one link at a time (quote it if it has spaces): ${positionals.join(" ")}`
        };
    }
    const link = positionals[0];
    if (remove) {
        return name || icon
            ? { action: "error", message: "--remove takes only a link" }
            : { action: "remove", link };
    }
    return { action: "pin", link, name, icon };
}

export const PIN_HELP = [
    "Usage: pin [-i|--icon <png>] [-n|--name <name>] <link>",
    "       pin --list",
    "       pin --remove <link>",
    "",
    "Pins a project on this device: its own icon (home screen, desktop,",
    "Applications folder or app grid) which opens it in FullStacked.",
    "",
    "  <link>         fullstacked://open/<project>?<params> (built, then run) or",
    "                 fullstacked://run/<project>?<params> (run as built),",
    "                 <project> a directory of the projects root. Its params",
    "                 reach the project's deeplink plugin. Each link is its",
    "                 own pin: the same link again replaces it.",
    "  -n, --name     The label (default: the project's directory name)",
    "  -i, --icon     A square PNG, 512x512 or larger (default: a monogram)",
    "  -l, --list     The pinned projects",
    "  -r, --remove   Unpin a link (or a project with one pin)",
    "",
    "Example:",
    '  pin -i ./app-icon.png -n "Dock returns" "fullstacked://open/dock-returns?dock=3"',
    "",
    "Learn more:",
    "  https://docs.fullstacked.org/pin-a-project",
    "  https://docs.fullstacked.org/links"
];
