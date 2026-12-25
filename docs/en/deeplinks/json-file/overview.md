# JSON File Deeplink

The **Local** page reads a JSON request from a file. It has no practical size limit, making it the right choice for large operation batches.

## How It Works

1. Open **Local** and configure the allowed operations.
2. Upload a JSON file containing the request envelope.
3. Beet validates the chain, the method and the operation scope.
4. The approval prompt appears.

## File Contents

```json
{
  "type": "api",
  "id": "3f9a2b1c-4d5e-6f70-8a9b-0c1d2e3f4a5b",
  "payload": {
    "method": "injectedCall",
    "params": ["signAndBroadcast", "<stringified transaction>", []],
    "appName": "My dApp",
    "chain": "BTS",
    "browser": "web browser",
    "origin": "app.example"
  }
}
```

## Chain Pages

- [BTS / Graphene](./bts.md)
