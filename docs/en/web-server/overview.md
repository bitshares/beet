# Web Server Integration

Beet can run a local socket.io server that lets web pages and desktop applications on the same computer talk to the wallet. The official client library is [BeetJS](https://github.com/bitshares/beet-js) (`@beetapp/beet-js`).

This section documents BeetJS 0.20.0, the version bundled in this repository under `beet-js-develop/`.

## Starting the server

1. Unlock the wallet.
2. Open **Web Server** from the main menu.
3. Select the chain and press **Start server**.

The server listens on:

| Protocol | Port | Endpoint |
|----------|------|----------|
| HTTPS | 60554 | `wss://local.get-beet.io:60554/` |
| HTTP | 60555 | `ws://localhost:60555` |

Beet serves a certificate for the HTTPS endpoint; browsers cannot validate it because it is self-signed, which is why the client connects with `rejectUnauthorized: false` for the `wss` endpoint. The server is bound to localhost only.

Only chains whose blockchain adapter supports web requests can start the server. BitShares supports it; Bitcoin does not (`supportsWeb`).

## Requirements

- The wallet must be unlocked. The server rejects requests when it is locked and the wallet's unlock state changes are enforced in the main process.
- Each request still has to be approved by the user in a prompt.
- The operations a web app may request are limited by the scope configured for the web server input method.

## Checking whether Beet is running

`checkBeet` probes both endpoints and resolves with a truthy value when a server answers:

```js
import { checkBeet } from '@beetapp/beet-js';

const https = await checkBeet(true, 60554);   // tries wss://local.get-beet.io
const http = await checkBeet(false, 60555);   // tries ws://localhost
console.log({ https, http });                 // 'HTTPS' / 'HTTP' / false
```

The server answers a `ping` event with `pong`.

## Typical flow

```text
connect()  -> opens the socket and authenticates the app
link()     -> user approves an account and operation scope
request... -> user approves each transaction / message
relink     -> reconnect later using the stored identity
```

- [Connecting](./connecting.md)
- [Linking and Relinking](./linking.md)
- [API Requests](./api-requests.md)
- [Methods](./methods.md)
- [Library Injection](./injection.md)
- [Examples](./examples.md)
