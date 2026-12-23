# Raw Deeplink

The Raw Deeplink method processes `rawbeet://api/` requests. Unlike TOTP deeplinks, the payload is unencrypted, URL-encoded JSON.

## How It Works

A dApp builds a transaction, wraps it in the request envelope and opens `rawbeet://api/?chain=<CHAIN>&request=<json>`. Beet parses the payload, validates it against your permission scope and prompts you to approve or deny it.

## Setup

1. Open **Raw Deeplink** from the main menu.
2. Select the signing account.
3. Configure which operations are permitted.

## URL Format

```
rawbeet://api/?chain=<CHAIN>&request=<url_encoded_json>
```

| Parameter | Description |
|-----------|-------------|
| `chain` | Chain identifier (`BTS`, `BTS_TEST`, `BTC`, `BTC_TEST`) |
| `request` | URL-encoded request envelope |

## Request Envelope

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

See the [Developer Guide](../../developer-guide.md) for field descriptions.

## Processing

1. Beet receives the URL-encoded JSON.
2. The scheme prefix is stripped and the query parsed.
3. The JSON is parsed and the request shape validated.
4. The chain of the request must match the selected chain.
5. Operations are checked against your permission scope.
6. A prompt shows the operation details for approval.

> The wallet must be unlocked and the Raw Deeplink page open.

## Chain Pages

- [BTS / Graphene](./bts.md)
