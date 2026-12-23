# Connecting

`connect()` opens the socket connection to Beet, authenticates the application and returns a `BeetConnection` you reuse for every later call.

## Signature

```js
import { connect } from '@beetapp/beet-js';

const connection = await connect(
  appName,                 // your application name
  browser,                 // browser / runtime description
  origin,                  // website or app origin
  existingBeetConnection,  // optional: reuse a stored connection
  identity                 // optional: stored identity for relinking
);
```

> The source comments mention a `chain` argument, but the actual signature has `existingBeetConnection` and `identity`. The chain is chosen later in `link()`.

## What happens

1. A connection hash is derived: `sha256(browser + ' ' + origin + ' ' + appName)`.
2. Beet is probed over HTTPS (`60554`) and HTTP (`60555`) with `checkBeet`.
3. If neither answers, the call rejects with `Beet is offline`.
4. The socket connects (HTTPS first, HTTP as fallback) and sends an `authenticate` event containing `origin`, `appName`, `browser` and, when relinking, `identityhash`.
5. Beet answers `authenticated` with either `{ link: true, requested, ... }` (already linked) or `{ link: false, pub_key }` (new app waiting to link).

## Connection states

| Field | Meaning |
|-------|---------|
| `connected` | The socket is open |
| `authenticated` | Beet accepted the app's identity |
| `linked` | An account has been approved for this app |
| `identity` | The stored link data (`identityhash`, `chain`, `secret`, `next_id`, `requested`, ...) |
| `beetkey` | The ephemeral public key Beet issued for the initial link handshake |

Check `connection.connected`, `connection.authenticated` and `connection.linked` before sending requests.

## Reconnecting later

Store `connection.identity` (and the app/origin/browser values) after a successful link. On the next session:

```js
const connection = await connect(appName, browser, origin, null, storedIdentity);
await link('BTS', connection);
```

Because `identity.identityhash` is present, Beet treats this as a **relink** instead of a new link (see [Linking and Relinking](./linking.md)).
