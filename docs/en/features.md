# Features

Beet provides a focused set of features for managing blockchain accounts and signing transactions.

## Transaction Operations

- **Transfers** - send tokens to other accounts
- **Votes** - cast governance votes for witnesses, committee members or workers
- **Injected calls** - sign and broadcast arbitrary operations requested by dApps
- **Custom operations** - sign contract operations through the same approval flow

## Request Input Methods

- **TOTP deeplinks** (`beet://api/`) - passcode-encrypted, time-limited payloads
- **Raw deeplinks** (`rawbeet://api/`) - unencrypted, URL-encoded JSON
- **QR codes** - air-gapped scanning, dragging or uploading of a transaction payload
- **Local JSON files** - no size limit, useful for large operation batches
- **Local web server** - socket.io endpoint for web pages using the BeetJS library

## Security Features

- **Local key storage** - private keys are encrypted on your device and never uploaded
- **Password encryption** - wallet data is AES-encrypted with a key derived from your password (SHA-512)
- **Session timeout** - configurable inactivity logout, plus forced logout on system sleep, shutdown or lock
- **Sandboxed renderers** - the UI runs with `contextIsolation`, no Node integration, validated IPC and a strict CSP
- **Approval prompts** - every transaction must be reviewed before it is signed

## Backup & Restore

- **Encrypted backups** - export the wallet as an encrypted file
- **Restore anywhere** - import a backup on another Beet installation with your password
- **Legacy restore mode** - older backups remain importable

## Multi-Account Management

- Hold BitShares and Bitcoin accounts in the same wallet
- Switch accounts from the dashboard
- Per-account operation scope for each input method

## Network Configuration

- Per-chain node selection with a built-in list of endpoints
- Switch between public endpoints or your own
