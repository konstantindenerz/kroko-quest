/**
 * Ends a browser together with the test: after an error, an interrupt or a time limit as well as at the regular end.
 * Without this an aborted test leaves browsers behind that keep the machine busy.
 */
import { rmSync } from "node:fs";

const open = new Set();
const endAll = () => {
  for (const { proc, dir } of open) {
    try {
      proc.kill("SIGKILL");
    } catch {
      /* already gone */
    }
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
    } catch {
      /* a leftover in the temporary folder is harmless */
    }
  }
  open.clear();
};
process.on("exit", endAll);
for (const [signal, code] of [
  ["SIGINT", 130],
  ["SIGTERM", 143],
  ["SIGHUP", 129],
])
  process.on(signal, () => process.exit(code));

export function endWith(proc, dir) {
  const entry = { proc, dir };
  open.add(entry);
  proc.on("exit", () => open.delete(entry));
}
