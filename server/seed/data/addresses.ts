// Saved addresses (PRD §3.20) of the buyers: `user@example.com` has the three
// of the `HeaderAddress` board, the others one each. The admin and the
// sellers have none, which shows the empty state.
import { Types } from "mongoose";

import type { AddressFields } from "../../src/modules/addresses/address.types.js";
import { oid } from "../ids.js";
import type { UserDoc } from "./users.js";

export type AddressDoc = AddressFields;

type Place = [
  label: string,
  phone: string,
  country: string,
  city: string,
  line1: string,
  line2: string | undefined,
  lat: number,
  lng: number,
];

/** The first one is the default. */
const PLACES: Record<string, Place[]> = {
  "user@example.com": [
    [
      "Home",
      "+9647500000101",
      "IQ",
      "Erbil",
      "60 Meter St",
      "Building 12, Apt 4",
      36.1912,
      44.0094,
    ],
    [
      "Work",
      "+9647500000101",
      "IQ",
      "Erbil",
      "Gulan St",
      "Empire Business Tower, Floor 9",
      36.2003,
      43.9736,
    ],
    [
      "Parents",
      "+9647500000102",
      "IQ",
      "Sulaymaniyah",
      "Salim St",
      "House 88",
      35.5617,
      45.4329,
    ],
  ],
  "user2@example.com": [
    [
      "Home",
      "+989120000103",
      "IR",
      "Tehran",
      "Valiasr St 1240",
      "Unit 6",
      35.7448,
      51.4101,
    ],
  ],
  "user3@example.com": [
    [
      "Home",
      "+9647700000104",
      "IQ",
      "Baghdad",
      "Karrada Dakhil St 31",
      undefined,
      33.3007,
      44.4312,
    ],
  ],
  "user4@example.com": [
    [
      "Home",
      "+9647500000105",
      "IQ",
      "Sulaymaniyah",
      "Goizha St 17",
      undefined,
      35.5731,
      45.4512,
    ],
  ],
  "user5@example.com": [
    [
      "Home",
      "+15125550106",
      "US",
      "Austin",
      "2400 S Congress Ave",
      "Apt 3",
      30.2411,
      -97.7526,
    ],
  ],
  "user6@example.com": [
    [
      "Home",
      "+989130000107",
      "IR",
      "Isfahan",
      "Chaharbagh Ave 210",
      "Unit 2",
      32.6507,
      51.6681,
    ],
  ],
  "user7@example.com": [
    [
      "Work",
      "+971500000108",
      "AE",
      "Dubai",
      "Sheikh Zayed Rd",
      "Office 1402",
      25.2185,
      55.2796,
    ],
  ],
  "user8@example.com": [
    [
      "Home",
      "+9647500000109",
      "IQ",
      "Duhok",
      "Barzan St 8",
      undefined,
      36.8669,
      42.9885,
    ],
  ],
  "user9@example.com": [
    [
      "Home",
      "+447700900110",
      "GB",
      "London",
      "18 Camden High St",
      "Flat 5",
      51.5349,
      -0.1389,
    ],
  ],
  "user10@example.com": [
    [
      "Home",
      "+989150000111",
      "IR",
      "Mashhad",
      "Sajjad Blvd 45",
      undefined,
      36.3167,
      59.5463,
    ],
  ],
};

/** A fixed id that sorts by `index`, as the list does after the default. */
function orderedId(key: string, index: number): Types.ObjectId {
  return new Types.ObjectId(
    index.toString(16).padStart(2, "0") + oid(key).toHexString().slice(2),
  );
}

export function buildAddresses(users: UserDoc[]): AddressDoc[] {
  return Object.entries(PLACES).flatMap(([email, places]) => {
    const user = users.find((u) => u.email === email)!;
    return places.map(
      ([label, phone, country, city, line1, line2, lat, lng], i) => ({
        _id: orderedId(`address:${email}:${label}`, i),
        userId: user._id,
        label,
        recipientName: user.name,
        phone,
        country,
        city,
        line1,
        ...(line2 && { line2 }),
        location: { lat, lng },
        isDefault: i === 0,
        createdAt: user.createdAt,
        updatedAt: user.createdAt,
      }),
    );
  });
}
