# Troubleshooting

## The wallet will not unlock

- Check the password (case-sensitive).
- Try the **Legacy account** option for old wallets.
- If the wallet database is damaged, restore from a backup file.

## The app cannot connect to a node

- Open **Settings -> Change node** and pick another endpoint.
- Some public nodes are temporarily offline or rate-limited.
- Check your internet connection and firewall.

## A deeplink does nothing

- The wallet must be unlocked.
- The matching page (TOTP / Raw / QR / Local) must be open.
- The TOTP passcode may have expired - generate a new one.
- The operation type may not be in the configured permission scope.
- The URL may exceed the browser's ~2,048 character limit - use a JSON file instead.

## The web server is not reachable

- Start it from the **Web Server** page.
- Make sure no other application uses ports 60554/60555.
- Point the requesting app at `http://localhost:60555` (or HTTPS 60554).
- The server only accepts requests while the wallet is unlocked.

## The approval prompt closes immediately

- The requesting application may have cancelled the request.
- Another prompt with the same request id may already exist.
- The wallet may have auto-locked; unlock and retry.

## Keys were rejected during import

- Verify the key type matches what the chain requires (active/owner/memo or Bitcoin address key).
- For BitShares cloud accounts, try the legacy key mode.
- A duplicate account cannot be added twice to the same wallet.

## A transaction was approved but failed

- Insufficient balance for amount + fee.
- Expired transaction (rebuild and retry).
- Missing authority for one of the operations.
- The receiving account is on the blockchain blacklist (shown as a warning in the prompt).

## Where are the logs?

Run Beet from a terminal. Main-process and renderer logs go to stdout, and renderer errors can open the error window with details you can copy.
