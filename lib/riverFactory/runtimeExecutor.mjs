import { spawn } from "node:child_process";

const SAFE_COMMANDS = new Set(["node --test", "npm test", "npm run build"]);
const OUTPUT_LIMIT = 1024 * 1024;

export function createRuntimeExecutor({ cwd, timeoutMs = 120000, verifyAcceptance } = {}) {
  if (!cwd) throw new Error("cwd required");
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error("timeoutMs must be positive");
  if (verifyAcceptance !== undefined && typeof verifyAcceptance !== "function") {
    throw new Error("verifyAcceptance must be a function");
  }

  return async task => {
    const command = task?.command;
    if (!SAFE_COMMANDS.has(command)) {
      return { testsPassed: false, acceptancePassed: false, failure: "command_not_allowlisted", retryable: false };
    }
    const [bin, ...args] = command.split(" ");
    return await new Promise(resolve => {
      let output = "", timer, killTimer, settled = false, truncated = false, timedOut = false, killSent = false, childClosed = false;
      const timeoutResult = () => ({ testsPassed: false, acceptancePassed: false, failure: "timeout", retryable: true, output, truncated });
      const finish = result => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearTimeout(killTimer);
        resolve(result);
      };
      const capture = chunk => {
        if (output.length < OUTPUT_LIMIT) output += chunk.toString().slice(0, OUTPUT_LIMIT - output.length);
        if (output.length >= OUTPUT_LIMIT) truncated = true;
      };
      const child = spawn(bin, args, {
        cwd,
        env: { PATH: process.env.PATH, HOME: process.env.HOME },
        shell: false,
        detached: process.platform !== "win32",
        stdio: ["ignore", "pipe", "pipe"]
      });
      const signalProcessTree = signal => {
        try {
          if (process.platform !== "win32" && child.pid) process.kill(-child.pid, signal);
          else child.kill(signal);
        } catch {
          try { child.kill(signal); } catch {}
        }
      };
      child.stdout.on("data", capture);
      child.stderr.on("data", capture);
      timer = setTimeout(() => {
        timedOut = true;
        signalProcessTree("SIGTERM");
        killTimer = setTimeout(() => {
          killSent = true;
          signalProcessTree("SIGKILL");
          if (childClosed) finish(timeoutResult());
          else killTimer = setTimeout(() => finish(timeoutResult()), 1000);
        }, 500);
      }, timeoutMs);
      child.on("error", error => finish({
        testsPassed: false,
        acceptancePassed: false,
        failure: error.message,
        retryable: false,
        output,
        truncated
      }));
      child.on("close", async code => {
        childClosed = true;
        if (timedOut) {
          if (killSent) finish(timeoutResult());
          return;
        }
        if (code !== 0) {
          finish({
            testsPassed: false,
            acceptancePassed: false,
            failure: "command_failed",
            retryable: true,
            exitCode: code,
            output,
            truncated
          });
          return;
        }
        if (!verifyAcceptance) {
          finish({
            testsPassed: true,
            acceptancePassed: false,
            failure: "acceptance_verifier_required",
            retryable: false,
            exitCode: code,
            output,
            truncated
          });
          return;
        }
        try {
          const verification = await verifyAcceptance({ task, output, exitCode: code });
          const passed = verification === true || verification?.passed === true;
          finish({
            testsPassed: true,
            acceptancePassed: passed,
            failure: passed ? null : "acceptance_failed",
            retryable: !passed,
            exitCode: code,
            output,
            truncated,
            verification
          });
        } catch (error) {
          finish({
            testsPassed: true,
            acceptancePassed: false,
            failure: "acceptance_verifier_error",
            verificationError: error?.message ?? String(error),
            retryable: false,
            exitCode: code,
            output,
            truncated
          });
        }
      });
    });
  };
}
