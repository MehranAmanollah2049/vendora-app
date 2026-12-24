// Vercel's Express entry (PRD §16.2). It loads the app `pnpm build` compiled
// with our tsc, so Vercel's own TypeScript pass, which resolves some types
// differently and fails the build, never runs. Locally, `server.ts` is used.
import "express";

export { default } from "./dist/src/app.js";
