# Examples

End-to-end BeetJS snippets. Each one assumes a running, unlocked Beet with the web server started and the **Web Server** page open.

## 1. Connect and link

```js
import { connect, link } from '@beetapp/beet-js';

const connection = await connect('My dApp', 'Chrome', 'https://app.example');

// The user picks an account and an operation scope in Beet.
await link('BTS', connection);

if (!connection.identity) {
  console.log('Link rejected');
} else {
  console.log('Linked to', connection.identity.requested.account.name);
}
```

Prompts: one link/account-choice prompt.

## 2. Relink in a later session

```js
import { connect, link } from '@beetapp/beet-js';

// identity was persisted after the first link
const identity = JSON.parse(localStorage.getItem('beetIdentity'));

const connection = await connect('My dApp', 'Chrome', 'https://app.example', null, identity);
await link('BTS', connection);
```

Prompts: one relink approval prompt.

## 3. Read the linked account

```js
const cached = connection.getAccount();          // from the link response
const account = await connection.requestAccount(); // asks Beet
```

## 4. Transfer

```js
const result = await connection.transfer({
  to: '1.2.123',
  amount: { amount: 100000, asset_id: '1.3.0' },
  memo: 'thanks!'
});
```

Prompts: a transfer prompt showing recipient, amount, memo and fee.

## 5. Vote

```js
const result = await connection.voteFor({ id: '1.6.123' });
```

Prompts: a vote prompt describing the witness / committee member / worker.

## 6. Sign and broadcast with library injection

```js
import TransactionBuilder from 'bitsharesjs/lib/chain/src/TransactionBuilder';

connection.inject(TransactionBuilder, { sign: true, broadcast: true });

const tr = new TransactionBuilder();
tr.add_type_operation('transfer', {
  fee: { amount: 0, asset_id: '1.3.0' },
  from: '1.2.100',
  to: '1.2.123',
  amount: { amount: 100000, asset_id: '1.3.0' }
});
await tr.update_head_block();
await tr.set_required_fees();
tr.add_signer('inject_wif', 'BTS6...'); // public key only
await tr.finalize();

const broadcastResult = await tr.broadcast();
```

Prompts: one transaction approval prompt.

## 7. Sign and verify a message

```js
const signed = await connection.signMessage('Prove I own this account');

const verified = await connection.verifyMessage(signed);
```

Prompts: a signature prompt, then a verification prompt.

## 8. Sign an NFT object

```js
const signed = await connection.signNFT({ nft_object: { name: 'My NFT', ... } });
```

Prompts: an NFT signature prompt.

## Error handling

```js
try {
  const result = await connection.transfer(payload);
} catch (error) {
  // { code, message } from Beet, or a transport error
  console.log('Request failed', error);
}
```

Common causes: the user rejected the prompt, the wallet locked, the operation is outside the configured scope, or the request hash was out of sync (relink needed).
