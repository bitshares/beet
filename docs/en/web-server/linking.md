# Linking and Relinking

Linking authorises your application to act for a specific Beet account on a specific chain. The user approves it once; later sessions can **relink** using stored identity data.

## Signature

```js
import { connect, link } from '@beetapp/beet-js';

const connection = await connect(appName, browser, origin);
await link('BTS', connection);   // chain defaults to 'ANY'
```

`link()` returns nothing. Read the result from `connection.identity`:

```js
if (!connection.identity) {
  console.log('Link rejected');
}
```

Chain identifiers accepted by the client: `ANY`, `BTS`, `BNB_TEST`, `STEEM`, `BTC`. Beet itself supports `BTS`, `BTS_TEST`, `BTC` and `BTC_TEST`.

## First link

1. `connect()` gets a `beetkey` from Beet.
2. The client generates an ephemeral ed25519 key pair.
3. A shared secret is computed with ECDH: `ed.getSharedSecret(privateKey, beetkey)`. The hex-encoded secret is kept in `identity.secret`.
4. A random `next_id` (UUID v4) is generated and `next_hash = sha256(next_id)`.
5. A `linkRequest` is sent with `{ chain, request, next_hash, pubkey }`.
6. Beet shows a prompt where the user selects the account and the allowed operation scope.
7. Beet answers with a `link` event containing `{ identityhash, chain, requested: { account }, ... }`.
8. The client stores the identity and sets up its HOTP generator from the shared secret.

```js
connection.identity = {
  apphash,
  identityhash,   // stable identifier of this app/account link
  chain,
  appName,
  secret,         // hex ECDH shared secret
  next_id,        // rotating request id
  requested       // { account: { id, name } }
};
```

## Relinking

If `identity.identityhash` exists when `link()` is called:

- `next_id` and `secret` are restored from the stored identity,
- a `relinkRequest` is sent with the stored `identityhash`,
- Beet verifies that the app is still known and asks the user to approve again,
- no new ECDH handshake is needed.

On a relink the response's `requested` object is merged into the stored identity with `Object.assign`, so fields such as `account` become available on `identity` afterwards.

This is why applications should persist the identity object between sessions (the BeetJS examples use `lowdb` for this).

## The HOTP chain

After linking, both sides create an HOTP generator:

```js
new OTPAuth.HOTP({
  issuer: 'Beet',
  label: 'BeetAuth',
  algorithm: 'SHA1',
  digits: 32,
  counter: 0,
  secret: OTPAuth.Secret.fromHex(identity.secret)
});
```

Each API request uses the next HOTP value as its AES key, and the counter is synchronised from the request id on both sides. This is the legacy BeetJS protocol behaviour; it is documented here for integrators, not as a design recommendation.

## Rejection

If the user denies the link, the request rejects, `identity` is set to `null`, and the connection stays usable for another attempt:

```js
try {
  await link('BTS', connection);
} catch (error) {
  console.log('Link rejected', error);
}
```
