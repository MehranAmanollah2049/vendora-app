// A software passkey for the tests: an ES256 key that answers WebAuthn
// challenges the way a browser and authenticator do ("none" attestation), so
// the server's real checks run.
import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  sign,
} from "node:crypto";

type Cbor = number | string | Buffer | CborMap | Map<number, Cbor>;
interface CborMap {
  [key: string]: Cbor;
}

function head(major: number, n: number): Buffer {
  if (n < 24) return Buffer.from([(major << 5) | n]);
  if (n < 256) return Buffer.from([(major << 5) | 24, n]);
  const b = Buffer.alloc(3);
  b[0] = (major << 5) | 25;
  b.writeUInt16BE(n, 1);
  return b;
}

/** Just the CBOR WebAuthn needs: ints, text, bytes and maps. */
function cbor(value: Cbor): Buffer {
  if (typeof value === "number") {
    return value >= 0 ? head(0, value) : head(1, -1 - value);
  }
  if (typeof value === "string") {
    const text = Buffer.from(value);
    return Buffer.concat([head(3, text.length), text]);
  }
  if (Buffer.isBuffer(value))
    return Buffer.concat([head(2, value.length), value]);
  const entries: [Cbor, Cbor][] =
    value instanceof Map ? [...value] : Object.entries(value);
  return Buffer.concat([
    head(5, entries.length),
    ...entries.flatMap(([k, v]) => [cbor(k), cbor(v)]),
  ]);
}

const sha256 = (data: Buffer | string) =>
  createHash("sha256").update(data).digest();
const b64url = (b: Buffer) => b.toString("base64url");

export function softPasskey(
  rpId = "localhost",
  origin = "http://localhost:3000",
) {
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  const jwk = publicKey.export({ format: "jwk" });
  const credentialId = randomBytes(16);
  let signCount = 0;

  const clientData = (type: string, challenge: string, at = origin) =>
    Buffer.from(
      JSON.stringify({ type, challenge, origin: at, crossOrigin: false }),
    );
  // UP | UV, plus AT when the credential data follows.
  const authData = (attested: boolean) => {
    const count = Buffer.alloc(4);
    count.writeUInt32BE(signCount);
    const parts: Buffer[] = [
      sha256(rpId),
      Buffer.from([attested ? 0x45 : 0x05]),
      count,
    ];
    if (attested) {
      const idLength = Buffer.alloc(2);
      idLength.writeUInt16BE(credentialId.length);
      const coseKey = new Map<number, Cbor>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, Buffer.from(jwk.x!, "base64url")],
        [-3, Buffer.from(jwk.y!, "base64url")],
      ]);
      parts.push(Buffer.alloc(16), idLength, credentialId, cbor(coseKey));
    }
    return Buffer.concat(parts);
  };

  return {
    id: b64url(credentialId),
    /** What `navigator.credentials.create(...)` then `.toJSON()` gives. */
    create(challenge: string) {
      return {
        id: b64url(credentialId),
        rawId: b64url(credentialId),
        type: "public-key",
        clientExtensionResults: {},
        response: {
          clientDataJSON: b64url(clientData("webauthn.create", challenge)),
          attestationObject: b64url(
            cbor({ fmt: "none", attStmt: {}, authData: authData(true) }),
          ),
          transports: ["internal"],
        },
      };
    },
    /** What `navigator.credentials.get(...)` then `.toJSON()` gives. */
    get(challenge: string, { at = origin } = {}) {
      signCount += 1;
      const data = authData(false);
      const client = clientData("webauthn.get", challenge, at);
      const signature = sign(
        "sha256",
        Buffer.concat([data, sha256(client)]),
        privateKey,
      );
      return {
        id: b64url(credentialId),
        rawId: b64url(credentialId),
        type: "public-key",
        clientExtensionResults: {},
        response: {
          clientDataJSON: b64url(client),
          authenticatorData: b64url(data),
          signature: b64url(signature),
        },
      };
    },
  };
}
