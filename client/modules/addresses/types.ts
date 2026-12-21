// Written from PRD §7.3. Unknown response fields are ignored.
export type Address = {
  id: string;
  /** "Home", "Work" or the person's own word. */
  label: string;
  recipientName: string;
  phone: string;
  country: string;
  city: string;
  line1: string;
  line2: string | null;
  postalCode: string | null;
  location: { lat: number; lng: number };
  isDefault: boolean;
};

/** A city guests can pick, already in the page's language. */
export type City = { id: string; name: string; country: string };

/** What the form sends: always the whole address. */
export type AddressInput = Omit<Address, "id" | "line2" | "postalCode"> & {
  line2?: string;
  postalCode?: string;
};

/** By name in the page's language; `code` is ISO-2. */
export type Country = { code: string; name: string };

export type Point = { lat: number; lng: number };

/** A place on the map, in the page's language where OpenStreetMap knows it. */
export type Place = {
  name: string;
  country: string;
  city: string | null;
  line1: string | null;
  postalCode: string | null;
  location: Point;
};
