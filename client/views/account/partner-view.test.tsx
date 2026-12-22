import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import { authKeys } from "~/modules/auth/queries";
import type { User } from "~/modules/auth/types";
import type { MyRequests, PartnerRequest } from "~/modules/requests/types";

import { PartnerView } from "./partner-view";

vi.mock("~/i18n/navigation", () => ({
  useRouter: () => ({ back: vi.fn<() => void>() }),
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  usePathname: () => "/account/partner",
}));

const me: User = {
  id: "u1",
  name: "Sam",
  email: "sam@example.com",
  role: "user",
  storeId: null,
  avatarUrl: null,
  locale: "en",
  createdAt: "2026-12-01T10:00:00.000Z",
};
const store = {
  storeName: "Morgan Audio",
  storeSlug: "morgan-audio",
  description: "Speakers",
  businessType: "individual" as const,
  contact: { email: "sam@example.com", phone: "+14155550142" },
  address: { country: "US", city: "San Francisco", line1: "1 Market St" },
};
const sellerRequest = (
  status: PartnerRequest["status"],
  reason: string | null = null,
): PartnerRequest => ({
  id: "r1",
  type: "seller",
  status,
  store,
  reason,
  createdAt: "2026-12-20T10:00:00.000Z",
  updatedAt: "2026-12-20T10:00:00.000Z",
});

const none: MyRequests = {
  seller: null,
  admin: null,
  closeStore: null,
  store: null,
};

let fetchMock: ReturnType<typeof vi.fn>;
function serve(mine: MyRequests) {
  fetchMock = vi.fn((url: string, init?: RequestInit) =>
    Promise.resolve(
      init?.method === "POST"
        ? Response.json({ data: sellerRequest("cancelled") })
        : url.includes("/geo/countries")
          ? Response.json({ data: [{ code: "US", name: "United States" }] })
          : url.includes("/addresses")
            ? Response.json({ data: [] })
            : Response.json({ data: mine }),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
}
const posts = () =>
  fetchMock.mock.calls.filter(([, init]) => init?.method === "POST");

beforeEach(() => {
  document.cookie = "csrf_token=t";
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://vendora.app");
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: false,
    media,
    addEventListener() {},
    removeEventListener() {},
  }));
});

function show(user: User = me) {
  const client = makeQueryClient();
  client.setDefaultOptions({ queries: { retry: false } });
  client.setQueryData(authKeys.me(), user);
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <QueryClientProvider client={client}>
        <PartnerView />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}
const card = (name: string) => screen.findByRole("region", { name });

it("offers both requests when nothing was sent", async () => {
  serve(none);
  show();
  const seller = await card("Become a seller");
  expect(seller).toHaveTextContent("5% commission per sale");
  expect(
    within(seller).getByRole("button", { name: "Start my request" }),
  ).toBeInTheDocument();
  expect(
    within(await card("Become an admin")).getByRole("button", {
      name: "Request admin access",
    }),
  ).toBeInTheDocument();
});

it("shows a waiting request, and cancels it", async () => {
  serve({ ...none, seller: sellerRequest("pending") });
  show();
  const seller = await card("Become a seller");
  expect(seller).toHaveTextContent("Pending");
  expect(seller).toHaveTextContent("Request sent for “Morgan Audio”");
  await userEvent.click(
    within(seller).getByRole("button", { name: "Cancel request" }),
  );
  await waitFor(() => expect(posts()).toHaveLength(1));
  expect(String(posts()[0]![0])).toContain("/requests/r1/cancel");
});

it("shows the reason of a rejection, and an admin as done", async () => {
  serve({ ...none, seller: sellerRequest("rejected", "The name is taken.") });
  show({ ...me, role: "admin" });
  const seller = await card("Become a seller");
  expect(seller).toHaveTextContent("Reason: The name is taken.");
  expect(
    within(seller).getByRole("button", { name: "Request again" }),
  ).toBeInTheDocument();
  const admin = await card("Become an admin");
  expect(admin).toHaveTextContent("You're an admin now");
  expect(
    within(admin).getByRole("link", { name: "Open admin panel" }),
  ).toHaveAttribute("href", "/admin");
});

it("shows a seller their store and asks to close it", async () => {
  serve({
    ...none,
    store: { name: "Morgan Audio", slug: "morgan-audio", status: "active" },
  });
  show({ ...me, storeId: "s1" });
  const mine = await card("Your store");
  expect(screen.queryByRole("region", { name: "Become a seller" })).toBeNull();
  expect(mine).toHaveTextContent("Open");
  expect(mine).toHaveTextContent("vendora.app/stores/morgan-audio");
  await userEvent.click(
    within(mine).getByRole("button", { name: "Close store" }),
  );
  const dialog = await screen.findByRole("dialog");
  expect(dialog).toHaveTextContent("can't be undone");
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Ask to close" }),
  );
  await waitFor(() => expect(posts()).toHaveLength(1));
  expect(JSON.parse(String(posts()[0]![1]!.body))).toEqual({
    type: "close_store",
  });
});

it("shows a waiting close request with its cancel button", async () => {
  serve({
    ...none,
    store: { name: "Morgan Audio", slug: "morgan-audio", status: "active" },
    closeStore: {
      ...sellerRequest("pending"),
      type: "close_store",
      store: null,
    },
  });
  show({ ...me, storeId: "s1" });
  const mine = await card("Your store");
  expect(mine).toHaveTextContent("Closing requested for “Morgan Audio”");
  expect(
    within(mine).getByRole("button", { name: "Cancel request" }),
  ).toBeInTheDocument();
});

it("checks the seller form and shows the store link live", async () => {
  serve(none);
  show();
  await userEvent.click(
    await screen.findByRole("button", { name: "Start my request" }),
  );
  const dialog = await screen.findByRole("dialog");
  expect(dialog).toHaveTextContent("vendora.app/stores/your-store-name");
  await userEvent.type(
    within(dialog).getByLabelText("Store name"),
    "Morgan Audio!",
  );
  expect(dialog).toHaveTextContent("vendora.app/stores/morgan-audio");
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Send request" }),
  );
  expect(
    await within(dialog).findByText("Add a short description"),
  ).toBeInTheDocument();
  expect(posts()).toHaveLength(0);
});
