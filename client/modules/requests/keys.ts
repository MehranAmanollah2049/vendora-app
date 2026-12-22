export const requestKeys = {
  all: ["requests"] as const,
  mine: () => [...requestKeys.all, "mine"] as const,
};
