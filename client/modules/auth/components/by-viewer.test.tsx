import { QueryClientProvider } from "@tanstack/react-query";
import { act } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";

import { authKeys } from "../queries";
import { ByViewer } from "./by-viewer";

it("hydrates like its HTML when the profile is known already", async () => {
  const tree = (client = makeQueryClient()) => (
    <QueryClientProvider client={client}>
      <ByViewer guest="Sign in" member={() => "Bell"} />
    </QueryClientProvider>
  );
  const box = document.createElement("div");
  box.innerHTML = renderToString(tree());
  const client = makeQueryClient();
  client.setQueryData(authKeys.me(), null);
  const onRecoverableError = vi.fn();
  const root = await act(() =>
    Promise.resolve(hydrateRoot(box, tree(client), { onRecoverableError })),
  );
  expect(onRecoverableError).not.toHaveBeenCalled();
  expect(box.textContent).toBe("Sign in");
  act(() => root.unmount());
});
