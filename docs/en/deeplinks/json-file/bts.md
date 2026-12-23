# JSON File - BTS / Graphene

Build the same envelope as a raw deeplink and save it as a `.json` file:

```js
import { v4 as uuidv4 } from "uuid";
import TransactionBuilder from "bitsharesjs/lib/chain/src/TransactionBuilder";

async function buildBtsJsonRequest(operations) {
  const tr = new TransactionBuilder();

  for (const op of operations) {
    tr.add_type_operation(op.name, op.data);
  }

  await tr.update_head_block();
  await tr.set_required_fees();
  tr.set_expire_seconds(7200);
  tr.finalize();

  return JSON.stringify({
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
  }, null, 2);
}
```

Save the output, open the **Local** page in Beet and upload it. There is no size limit beyond available memory.
