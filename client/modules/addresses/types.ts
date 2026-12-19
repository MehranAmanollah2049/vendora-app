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
