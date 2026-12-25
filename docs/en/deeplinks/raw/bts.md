# Raw Deeplink - BTS / Graphene

A complete BitShares raw deeplink.

```js
import { v4 as uuidv4 } from "uuid";
import TransactionBuilder from "bitsharesjs/lib/chain/src/TransactionBuilder";

async function buildBtsRawDeeplink(operations) {
  const tr = new TransactionBuilder();

  for (const op of operations) {
    tr.add_type_operation(op.name, op.data);
  }

  await tr.update_head_block();
  await tr.set_required_fees();
  tr.set_expire_seconds(7200);
  tr.finalize();

  const request = {
    type: "api",
    id: uuidv4(),
    payload: {
      method: "injectedCall",
      params: ["signAndBroadcast", JSON.stringify(tr.toObject()), []],
      appName: "My dApp",
      chain: "BTS",
      browser: "web browser",
      origin: "app.example",
    },
  };

  return `rawbeet://api/?chain=BTS&request=${encodeURIComponent(JSON.stringify(request))}`;
}
```

## Key Details

- `params[1]` is the stringified transaction object.
- The operation type IDs in the transaction are matched against the user's scope.
- The wallet pre-processes transfer memos: it re-encrypts them and recalculates the fee before signing.
