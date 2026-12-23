# Deeplinks Overview

A deeplink is a request delivered to Beet by the operating system instead of by a local server. BitShares Beet registers two URL schemes:

- `beet://api/...` - the standard deeplink.
- `rawbeet://api/...` - the raw deeplink.

The request is the query string of the URL. The wallet validates the scheme, parses the parameters and asks you to approve the transaction. A request is only processed when the wallet is unlocked and the page for that input method is open.

Four input methods are available:

| Method | Page | Encryption |
|---|---|---|
| TOTP deeplink | TOTP | AES, keyed by a short-lived code shown by the wallet |
| Raw deeplink | Raw Link | none (URL-encoded JSON) |
| QR code | QR Codes | same payload as a deeplink, scanned from an image/camera |
| JSON file | Local | none (file contents) |

Before an input method can process a request you may configure which operation types it is allowed to authorise.
