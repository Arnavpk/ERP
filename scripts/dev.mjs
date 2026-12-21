// Starts the backend (Express, :4000) and the frontend (Next.js, :3000) together for development.
//   npm run dev
// Each process keeps its own .env (backend/.env, frontend/.env). Ctrl+C stops both.
import { spawn } from "node:child_process";

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const procs = [
  ["backend ", "\x1b[36m", ["run", "dev", "-w", "backend"]],
  ["frontend", "\x1b[35m", ["run", "dev", "-w", "frontend"]],
].map(([name, color, args]) => {
  const child = spawn(npm, args, { stdio: ["inherit", "pipe", "pipe"], env: process.env });
  const prefix = `${color}[${name}]\x1b[0m `;
  const pipe = (stream, out) => stream.on("data", (buf) => out.write(buf.toString().replace(/^(?=.)/gm, prefix)));
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on("exit", (code) => {
    console.log(`${prefix}exited with code ${code}`);
    shutdown(code ?? 0);
  });
  return child;
});

let stopping = false;
function shutdown(code) {
  if (stopping) return;
  stopping = true;
  for (const p of procs) if (p.exitCode === null) p.kill("SIGTERM");
  setTimeout(() => process.exit(code), 500);
}
process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
