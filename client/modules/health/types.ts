/** `GET /health` (PRD §7.3). */
export type Health = {
  api: "up";
  db: "up" | "down";
  apiVersion: number;
  commit: string;
};
