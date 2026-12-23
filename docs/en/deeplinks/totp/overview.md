# TOTP Deeplink

The TOTP Deeplink method generates time-limited passcodes for dApp interactions. A dApp encrypts the transaction request with the passcode and sends it to Beet through the `beet://api/` protocol.

## How It Works

1. Beet generates a 15-character code from `SHA-512(random UUID + timestamp)`.
2. The code is shown to the user and copied to the dApp.
3. The dApp encrypts the request using the code.
4. The encrypted output is base64-encoded, base64-encoded again for transport, and URL-encoded.
5. The dApp opens `beet://api/?chain=<CHAIN>&request=<payload>`.
6. Beet URL-decodes, base64-decodes and decrypts using the current code.
7. On success the operation is shown for approval.

The code expires with its window (60 seconds, 3 or 10 minutes), so the payload cannot be decrypted afterwards.

## Encryption

Two formats are accepted:

### v1 (current)

XChaCha20-Poly1305 with a key derived by a single SHA-256 of the passcode.

| Component | Algorithm |
|-----------|-----------|
| Key derivation | SHA-256(passcode) -> 32-byte key |
| Encryption | XChaCha20-Poly1305 (AEAD) |
| Nonce | 24 random bytes |
| Tag | 16 bytes (Poly1305) |

Wire format before Base64:

```
version(1) | nonce(24) | ciphertext_with_tag
```

The version byte is `0x01`. A fast KDF is appropriate because the passcode is single-use and short-lived; a memory-hard KDF would only slow the dApp down.

### Legacy (accepted for compatibility)

Older clients encrypted with AES, keyed directly by the passcode, then base64-encoded the ciphertext and base64-encoded it again for transport. Beet still accepts this format so existing integrations keep working.

## Setup

1. Open **TOTP Deeplink** from the main menu.
2. Select the account.
3. Configure which operations this input method may authorize.

## Permission Scopes

- **Yes - customize scope**: select individual operation types (recommended).
- **No - allow all operations**: allow every operation the chain reports.

## Generating a Passcode

1. Pick a time limit (60 seconds, 3 minutes or 10 minutes).
2. Click **Request passcode**.
3. Copy the code and give it to the dApp.
4. Watch the countdown.

> Do not share the passcode with anyone you do not trust. Anyone holding it can encrypt requests that Beet will decrypt and process within your configured scope until it expires.

## URL Format

```
beet://api/?chain=<CHAIN>&request=<url_encoded_double_base64_payload>
```

| Parameter | Description |
|-----------|-------------|
| `chain` | Chain identifier (`BTS`, `BTS_TEST`, `BTC`, `BTC_TEST`) |
| `request` | URL-encoded, double-base64-encoded encrypted payload |

## Chain Compatibility

TOTP deeplinks are supported on BitShares and Bitcoin. See [BTS / Graphene](./bts.md) for a complete BitShares example.
