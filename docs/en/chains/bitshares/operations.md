# BitShares Operations

Third-party applications request transactions through a single method, `injectedCall`. The transaction it carries can contain one or more BitShares operations.

The operations Beet can display and sign include transfers, limit orders, asset operations, account updates, vesting and worker operations, committee and witness operations, and the custom-operation family. The exact list shown in the scope selector comes from the connected chain's BitShares node.

## Permission scope

Before an input method (TOTP, raw, QR, JSON file, web server) may process a request, you select which operation types it can authorise. The selection is remembered per chain. If none of the operations in a request are permitted, the request is rejected without a prompt.

> The scope list is not an exhaustive list of everything the chain accepts; it is the set the wallet knows how to describe.
