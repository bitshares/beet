# Library Injection

Instead of building requests by hand you can let BeetJS override a blockchain library so that `sign()` / `broadcast()` are forwarded to the wallet.

## Usage

```js
import TransactionBuilder from 'bitsharesjs/lib/chain/src/TransactionBuilder';
import { connect, link } from '@beetapp/beet-js';

const connection = await connect(appName, browser, origin);
await link('BTS', connection);

connection.inject(TransactionBuilder, { sign: true, broadcast: true });

const tr = new TransactionBuilder();
tr.add_type_operation('transfer', { /* ... */ });
await tr.update_head_block();
await tr.set_required_fees();
tr.add_signer('inject_wif', publicKey);
await tr.finalize();
const result = await tr.broadcast();
```

## Supported injection points

| Chain | Library | Condition |
|-------|---------|-----------|
| `BTS`, `BTS_TEST`, `TUSC` | TransactionBuilder | prototype has `get_type_operation` |
| `STEEM` | steem-js | library has `broadcast` |
| `BNB_TEST` | binance-js | library has `placeOrder` |

Other chains are not supported by `inject()`.

## What gets overridden

`inject()` mutates the library prototype:

- **`add_signer(privateKey, publicKey)`** - the private key must be the literal string `"inject_wif"`; only the public key is stored in `signer_public_keys`.
- **`sign()`** - with `{sign:true, broadcast:true}` it only checks that the transaction is finalised and has signers, then marks it signed. Nothing is signed locally.
- **`broadcast()`** - sends `injectedCall` with `["signAndBroadcast", JSON.stringify(builder.toObject()), builder.signer_public_keys]` and resolves with Beet's broadcast result.

With `{sign:true, broadcast:false}`:

- **`sign()`** sends `["sign", ...]`, receives the signed transaction from Beet, verifies it matches the local one (ignoring signatures) and copies the signatures back.

`{sign:false, broadcast:true}` is not supported.

## Notes

- The wallet still shows an approval prompt and enforces the operation scope; injection only removes the boilerplate.
- The public keys passed to `add_signer` must match the linked account's keys.
- Never pass a real WIF: the override rejects anything except `"inject_wif"`.
