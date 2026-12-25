# Methods

The methods on `BeetConnection` are thin wrappers around the `api` request. Each one (except `getAccount`) opens an approval prompt in Beet.

| Method | Sends | Resolves to |
|--------|-------|-------------|
| `getAccount()` | - (local) | `identity.account` or throws |
| `requestAccount()` | `getAccount` | Parsed account JSON |
| `requestSignature(payload)` | `requestSignature` | Raw response |
| `voteFor(payload)` | `voteFor` | Raw response |
| `injectedCall(payload)` | `injectedCall` | Raw response |
| `signMessage(text)` | `signMessage` | Parsed signed-message JSON |
| `signNFT(nft_object)` | `signNFT` | Parsed signed NFT JSON |
| `verifyMessage(signedMessage)` | `verifyMessage` | Verification result |
| `transfer(payload)` | `transfer` | Broadcast result |

> The library comments note that these API methods are currently BitShares-focused. Bitcoin accounts can be linked, but these wrappers are implemented against the BitShares wallet flow.

## getAccount

Returns the account data cached on the identity object. Does not contact Beet:

```js
const account = connection.getAccount(); // identity.account
```

`identity.account` is populated when a stored identity is merged with a relink response (it becomes `{ id, name }`). On a first link the chosen account is available as `identity.requested.account` instead, and `getAccount()` throws if neither is present.

## requestAccount

Asks Beet for the linked account:

```js
const account = await connection.requestAccount();
```

## transfer

```js
const result = await connection.transfer({
  to: '1.2.123',                 // account id or name
  amount: { amount: 100000, asset_id: '1.3.0' },
  memo: 'optional memo'
});
```

The wallet resolves the target account, warns about blacklisted accounts and asks you to approve the transfer.

## voteFor

```js
const result = await connection.voteFor({ id: '1.6.123' }); // witness / committee / worker object id
```

The wallet fetches the votable object, shows what you are voting for and builds the `account_update` operation.

## injectedCall

The generic entry point used by library injection:

```js
const result = await connection.injectedCall([
  'signAndBroadcast',
  JSON.stringify(transactionObject),
  ['PUBLIC_KEY_1']
]);
```

The first element is the action (`sign`, `signAndBroadcast` or `broadcast`), the second the stringified transaction, the third the public keys the app claims.

## signMessage / verifyMessage

```js
const signed = await connection.signMessage('Hello world');
const verified = await connection.verifyMessage(signed);
```

The signed result contains the chain, public key, original message and signature.

## signNFT

```js
const signed = await connection.signNFT({ nft_object: '...' });
```

The object is stringified before being sent and the signed result parsed back.
