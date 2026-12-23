# API Requests

Every wallet action after linking goes through `sendRequest('api', payload)`. The payload is encrypted, tied to a rotating request id, and resolved when Beet answers.

## Request lifecycle

```js
await connection.sendRequest('api', {
  method: 'getAccount',   // see Methods
  params: {}
});
```

1. `fetch_ids()` returns the current `next_id` and immediately rotates it:
   ```js
   const next_hash = sha256(newId);
   ```
   The client must be connected, authenticated and linked.
2. `payload.next_hash` is attached and the request id is set to the old id.
3. The HOTP counter is set from the request id and a key is generated.
4. The payload is AES-encrypted with that key.
5. The request is emitted to Beet and its promise is stored until the answer arrives.
6. Beet validates the hash, decrypts the payload, checks the request type and operation scope, prompts the user, and encrypts its response with the same key.
7. The client decrypts the response with the same HOTP value and resolves the promise.

## Response and errors

```js
// Beet response shape
{
  id,
  error: false,
  encrypted: true,
  payload          // AES ciphertext of the result
}
```

On failure Beet sends `error: true` with a plain payload:

| Code | Meaning |
|------|---------|
| 2 | Unexpected request hash - the connection should be reset and relinked |
| 3 | Could not decrypt, parse or encrypt the message |
| 4 | The user rejected the request |
| 5 | Wallet authentication error (locked or unlinked) |
| 6 | Could not link |
| 7 | The request was not successful |

The client resets itself on code 2 so the next request starts a fresh link/hash chain:

```js
if (msg.error) {
  if (msg.payload.code == 2) connection.reset();
  reject(msg.payload);
}
```

## Timeouts

Beet rejects an approval prompt that is not answered within 5 minutes and closes the prompt window. The client promise then rejects.

## Notes

- Only one request id is valid at a time per link: the hash chain means an out-of-order or replayed request is rejected with code 2.
- Keep requests sequential (`await` each one) rather than firing several at once.
