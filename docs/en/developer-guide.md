# Developer Guide

Everything needed to integrate a dApp with Beet. It assumes you have a transaction ready to sign and want the user to approve it in the wallet.

## Choosing an Input Method

Beet accepts transaction requests through several channels. Pick based on transaction size and workflow:

| Method | Capacity | Best for |
|--------|----------|----------|
| [Raw Deeplink](./deeplinks/raw/overview.md) | ~5-6 simple operations | One-click browser handoff |
| [TOTP Deeplink](./deeplinks/totp/overview.md) | ~5-6 simple operations | Same, encrypted in transit |
| [QR Code](./deeplinks/qr/overview.md) | ~1,000 bytes recommended | Air-gapped or cross-device signing |
| [JSON File](./deeplinks/json-file/overview.md) | Unlimited | Large batches, offline workflows |
| Local web server (BeetJS) | Streaming | Web apps that hold a socket connection |

## The Request Envelope

Raw deeplinks, TOTP deeplinks and JSON files wrap the transaction in the same envelope:

```json
{
  "type": "api",
  "id": "3f9a2b1c-4d5e-6f70-8a9b-0c1d2e3f4a5b",
  "payload": {
    "method": "injectedCall",
    "params": ["signAndBroadcast", "<stringified transaction>", []],
    "appName": "My dApp",
    "chain": "BTS",
    "browser": "web browser",
    "origin": "app.example"
  }
}
```

| Field | Required | Notes |
|-------|----------|-------|
| `type` | Yes | Always `"api"` |
| `id` | Yes | UUID v4 recommended |
| `payload.method` | Yes | Usually `"injectedCall"` |
| `payload.params` | Yes | `[action, stringifiedTx, []]` |
| `payload.chain` | Yes | Must match the wallet's active chain (`BTS`, `BTS_TEST`, `BTC`, `BTC_TEST`) |
| `payload.appName` | No | Shown in the approval prompt |
| `payload.browser` | No | Shown in the approval prompt |
| `payload.origin` | No | Shown in the approval prompt |

QR codes are the exception: they carry a bare transaction object without the envelope. The wallet builds the envelope after scanning.

## Encoding Pipelines

| Method | Pipeline |
|--------|----------|
| Raw Deeplink | `JSON.stringify` -> `encodeURIComponent` |
| TOTP Deeplink (v1) | `JSON.stringify` -> XChaCha20-Poly1305 -> base64 -> base64 -> `encodeURIComponent` |
| TOTP Deeplink (legacy) | `JSON.stringify` -> AES -> base64 -> base64 -> `encodeURIComponent` |
| JSON File | `JSON.stringify` |
| QR Code | `JSON.stringify` of the bare transaction object |

## Worked Example: a BitShares Transfer

### 1. Build the transaction

```js
import { v4 as uuidv4 } from "uuid";
import TransactionBuilder from "bitsharesjs/lib/chain/src/TransactionBuilder";

async function buildTransaction(opTypes, operations) {
  const tr = new TransactionBuilder();

  for (let i = 0; i < operations.length; i++) {
    const op = { ...operations[i] };

    // Memo messages must be bytes, not strings
    if (op.memo && typeof op.memo.message === "string") {
      op.memo.message = Buffer.from(op.memo.message, "utf-8");
    }

    tr.add_type_operation(opTypes[i], op);
  }

  await tr.update_head_block();
  await tr.set_required_fees();
  tr.set_expire_seconds(7200);
  tr.finalize();

  return tr;
}
```

### 2. Wrap it in the envelope

```js
function buildEnvelope(chain, tr) {
  return {
    type: "api",
    id: uuidv4(),
    payload: {
      method: "injectedCall",
      params: ["signAndBroadcast", JSON.stringify(tr.toObject()), []],
      appName: "My dApp",
      chain: chain,
      browser: "web browser",
      origin: "app.example",
    },
  };
}
```

### 3. Emit each format

```js
const tr = await buildTransaction(["transfer"], [transferOp]);
const envelope = buildEnvelope("BTS", tr);
const json = JSON.stringify(envelope);

// Raw deeplink
const rawUrl = `rawbeet://api/?chain=BTS&request=${encodeURIComponent(json)}`;

// JSON file (data URI for browser download)
const fileHref = `data:text/json;charset=utf-8,${encodeURIComponent(json)}`;

// TOTP deeplink (requires the passcode from the wallet)
const encrypted = encryptTOTP(json, totpCode);
const wire = Buffer.from(encrypted, "utf-8").toString("base64");
const totpUrl = `beet://api/?chain=BTS&request=${encodeURIComponent(wire)}`;

// QR code - bare transaction object, no envelope
const qrValue = JSON.stringify(tr.toObject());
```

`encryptTOTP` is the `encryptTOTP` function from `src/lib/totp-crypto.js` (v1 wire format).

## Chain Differences

### BitShares (Graphene)

- Transactions are built with `TransactionBuilder` and serialized via `toObject()`.
- Operations are `[opTypeId, opPayload]` pairs with numeric type IDs.
- QR codes carry the full transaction object including `operations`.
- Authorization is matched against the numeric operation type.

### Bitcoin

- Accounts are addresses derived from WIF keys.
- Requests carry a signed transaction; there is no memo field.
- Authorization is per address.

## Common Pitfalls

**Chain mismatch.** If `payload.chain` does not match the chain selected in the wallet, the request is rejected before the user sees anything.

**Wrong page open.** Deeplinks only register while the matching page is active (TOTP, Raw, QR or Local) and the wallet is unlocked.

**Operation outside permission scope.** Users configure which operation types a page may authorize. Operations outside that scope are dropped silently. If nothing happens, have the user re-check the scope selection.

**Memo message as string.** Graphene memo messages must be bytes (`Buffer.from(message, "utf-8")`) before being added to a transaction.

**URL too long.** Chromium-based browsers silently discard URLs beyond roughly 2,048 characters. Measure before shipping and fall back to file download.

**Expired TOTP passcode.** The code is valid only for its window. If decryption fails, generate a fresh code and retry.

## Graceful Degradation

Measure the encoded payload and hide methods that cannot carry it:

```js
const json = JSON.stringify(envelope);
const rawUrlLength =
  `rawbeet://api/?chain=${chain}&request=`.length +
  encodeURIComponent(json).length;

const qrLength = JSON.stringify(tr.toObject()).length;

const canUseDeeplink = rawUrlLength < 2048;
const canUseQR = qrLength < 1200;
```

Keep the file download always available.

## Testing Checklist

- Transaction broadcasts successfully through each method you offer
- Chain identifier matches the target network
- The longest realistic transaction still fits URL and QR limits
- Oversized transactions degrade to file download instead of failing silently
- Memo-carrying operations encode correctly
- Expired TOTP codes surface a clear retry path
