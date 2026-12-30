#!/usr/bin/env node
import { main } from "./cli.js";
process.exitCode = await main(process.argv.slice(2), {
  out: (s) => { process.stdout.write(s + "\n"); }, err: (s) => { process.stderr.write(s + "\n"); },
  env: process.env, sleep: (ms) => new Promise((r) => setTimeout(r, ms)), now: Date.now,
});
