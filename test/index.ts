// The shell's own tests, run by the runtime's suite (npm test in the
// fullstacked repository picks up shell/test/index.ts). Only the parts of the
// shell that don't need the runtime's modules are imported here.
import assert from "node:assert";
import test, { suite } from "node:test";
import {
    formatContexts,
    parseContextId,
    parseKillArgs,
    parseLogsArgs
} from "../utils/contexts.ts";
import { parsePinArgs, PIN_HELP } from "../utils/pin.ts";
import { splitShellArgs } from "../utils/args.ts";

suite("shell - pin arguments", () => {
    test("short and long flags, quoting", () => {
        const args = splitShellArgs(
            `pin -i ./app-icon.png -n "Dock returns" "fullstacked://open/dock-returns?dock=3"`
        ).slice(1);
        assert.deepStrictEqual(parsePinArgs(args), {
            action: "pin",
            link: "fullstacked://open/dock-returns?dock=3",
            name: "Dock returns",
            icon: "./app-icon.png"
        });
        assert.deepStrictEqual(
            parsePinArgs([
                "--icon",
                "a.png",
                "--name",
                "A",
                "fullstacked://open/a"
            ]),
            { action: "pin", link: "fullstacked://open/a", name: "A", icon: "a.png" }
        );
        assert.deepStrictEqual(parsePinArgs(["fullstacked://open/a"]), {
            action: "pin",
            link: "fullstacked://open/a",
            name: undefined,
            icon: undefined
        });
        assert.deepStrictEqual(parsePinArgs(["--list"]), { action: "list" });
        assert.deepStrictEqual(parsePinArgs(["-l"]), { action: "list" });
        assert.deepStrictEqual(parsePinArgs(["--remove", "fullstacked://open/a"]), {
            action: "remove",
            link: "fullstacked://open/a"
        });
        assert.deepStrictEqual(parsePinArgs(["-h"]), { action: "help" });
    });

    test("missing link and bad options are errors", () => {
        for (const args of [
            [],
            ["-n", "A"],
            ["--remove"],
            ["-n"],
            ["-i"],
            ["--bogus", "fullstacked://open/a"],
            ["--list", "fullstacked://open/a"],
            ["fullstacked://open/a", "extra"],
            ["--remove", "-n", "A", "fullstacked://open/a"]
        ]) {
            assert.strictEqual(parsePinArgs(args).action, "error", args.join(" "));
        }
    });

    test("--help links to the docs", () => {
        assert.ok(PIN_HELP.some((l) => l.includes("docs.fullstacked.org/pin-a-project")));
        assert.ok(PIN_HELP.some((l) => l.includes("docs.fullstacked.org/links")));
    });
});

suite("shell - ps, kill, focus, reload", () => {
    test("ps output", () => {
        const lines = formatContexts([
            { id: 0, directory: "/", parent: null, children: [3], window: true, safe: false, transform: false, self: true },
            { id: 3, directory: "/demo", parent: 0, children: [], window: true, safe: false, transform: true, self: false },
            { id: 12, directory: "/tools/dock returns", parent: null, children: [], window: false, safe: false, transform: false, self: false }
        ]);
        assert.deepStrictEqual(lines, [
            "ID  PARENT  WINDOW  DIRECTORY",
            "0*  -       yes     /",
            "3   0       yes     /demo (transform)",
            "12  -       no      /tools/dock returns"
        ]);
    });

    test("context ids", () => {
        assert.strictEqual(parseContextId("0"), 0);
        assert.strictEqual(parseContextId("255"), 255);
        for (const bad of [undefined, "", "256", "-1", "1.5", "a", "0x1", "1000"]) {
            assert.strictEqual(parseContextId(bad), null, String(bad));
        }
    });

    test("kill arguments", () => {
        assert.deepStrictEqual(parseKillArgs(["3"]), { ids: [3], recursive: false });
        assert.deepStrictEqual(parseKillArgs(["-r", "3", "4"]), { ids: [3, 4], recursive: true });
        assert.deepStrictEqual(parseKillArgs(["--recursive", "3"]), { ids: [3], recursive: true });
        assert.deepStrictEqual(parseKillArgs(["--help"]), { help: true });
        assert.match((parseKillArgs([]) as any).error, /required/);
        assert.match((parseKillArgs(["x"]) as any).error, /not a context id/);
        assert.match((parseKillArgs(["-f", "3"]) as any).error, /unknown option/);
    });
});

suite("shell - logs arguments", () => {
    test("an id, with options on either side", () => {
        assert.deepStrictEqual(parseLogsArgs(["3"]), {
            id: 3,
            follow: false,
            json: false,
            level: undefined
        });
        assert.deepStrictEqual(
            parseLogsArgs(["--level", "warn", "3", "-f", "--json"]),
            { id: 3, follow: true, json: true, level: "warn" }
        );
        assert.deepStrictEqual(parseLogsArgs(["--help"]), { help: true });
    });

    test("anything else is an error", () => {
        for (const args of [[], ["1", "2"], ["demo"], ["-x", "1"], ["1", "--level"]]) {
            assert.ok("error" in parseLogsArgs(args), args.join(" "));
        }
    });
});
