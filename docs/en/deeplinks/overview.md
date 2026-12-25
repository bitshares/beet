# Deeplinks Overview

A deeplink is a request delivered to Beet by the operating system instead of by a local server. BitShares Beet registers two URL schemes:

- `beet://api/...` - the standard deeplink.
- `rawbeet://api/...` - the raw deeplink.

The request is the query string of the URL. It is decoded, decrypted and validated in the Electron main process before the wallet asks you to approve the transaction. A request is only processed when the wallet is unlocked and the page for that input method is open.

Four input methods are available:

| Method | Page | Encryption |
|---|---|---|
| TOTP deeplink | TOTP | XChaCha20-Poly1305, keyed by a short-lived code shown by the wallet |
| Raw deeplink | Raw Link | none (URL-encoded JSON) |
| QR code | QR Codes | same payload as a deeplink, scanned from an image/camera |
| JSON file | Local | none (file contents) |

Before an input method can process a request you may configure which operation types it is allowed to authorise.
