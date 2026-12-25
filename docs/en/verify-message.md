# Verify Message

The Verify Message page confirms that a message was signed by a given key. It is the counterpart of Sign Message.

## Verifying a Message

1. Open **Verify Message** from the main menu.
2. Paste the signed message JSON.
3. Click **Verify Message**.
4. Read the result.

## Accepted Formats

Beet accepts two shapes:

```json
{
  "chain": "BTS",
  "publickey": "BTS...",
  "message": "Hello world",
  "signature": "1f..."
}
```

and the legacy BitShares envelope produced by the sign flow (`payload.params` with the original message and signature).

| Field | Required (compact form) | Description |
|-------|-------------------------|-------------|
| `chain` | Yes | Blockchain identifier (`BTS`, `BTS_TEST`, `BTC`, `BTC_TEST`) |
| `publickey` | Yes | Signer public key |
| `message` | Yes | Original message |
| `signature` | Yes | Cryptographic signature |

## Results

- **Signature is valid** - the signature matches the message and public key.
- **Signature is invalid** - wrong key, altered message or bad signature.

## Error Messages

- **Parse error** - input is not valid JSON.
- **Missing fields** - one or more required fields are absent.
- **Verification failed** - the chain could not verify the signature (unsupported chain, malformed key).
