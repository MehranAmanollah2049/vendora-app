export type Health = {
  api: "up";
  db: "up" | "down";
  apiVersion: number;
  commit: string;
};
