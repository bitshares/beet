# QR Code - BTS / Graphene

For BitShares the QR payload is the JSON of a transaction object, i.e. the output of `TransactionBuilder.toObject()`:

```json
{
  "ref_block_num": 12345,
  "ref_block_prefix": 678901234,
  "expiration": "2030-01-01T00:00:00",
  "operations": [
    [0, { "fee": { "amount": 0, "asset_id": "1.3.0" }, "from": "1.2.3", "to": "1.2.4", "amount": { "amount": 100000, "asset_id": "1.3.0" } }]
  ],
  "extensions": [],
  "signatures": []
}
```

The wallet parses the operations, checks each numeric operation type against the configured scope, and prompts for approval.

BitShares QR codes are produced by BitShares UI style references and scanned through the same `beet://`-independent QR page.
