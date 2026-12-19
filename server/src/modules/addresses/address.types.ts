import type { Types } from "mongoose";

/** PRD §3.20. */
export type AddressFields = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  label: string;
  recipientName: string;
  /** E.164. */
  phone: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
  city: string;
  line1: string;
  line2?: string;
  postalCode?: string;
  location: { lat: number; lng: number };
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
};

/** The `Address` shape the API returns (PRD §7.3). */
export type PublicAddress = {
  id: string;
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
