# Welcome to Beet Documentation

Beet is a secure desktop wallet and signing application for BitShares and Bitcoin. This documentation helps you get started and make the most of your wallet.

## What is Beet?

Beet is a locally installed application that lets you:

- **Manage multiple blockchain accounts** in a single interface
- **Sign transactions** with private keys that never leave your device
- **Interact with dApps** through deeplinks, QR codes, local JSON files and the local web server
- **Back up and restore** your wallet with encrypted backup files

## Supported Blockchains

| Blockchain | Symbol | Family | Testnet |
|------------|--------|--------|---------|
| [BitShares](./chains/bitshares/overview.md) | BTS | Graphene | Yes |
| [Bitcoin](./chains/bitcoin/overview.md) | BTC | UTXO / address based | Yes |

See [Blockchains](./blockchains.md) for details.

## Wallet Operations

- [TOTP Deeplink](./deeplinks/totp/overview.md) - process passcode-encrypted deeplinks
- [Raw Deeplink](./deeplinks/raw/overview.md) - process unencrypted transaction payloads
- [QR Code](./deeplinks/qr/overview.md) - scan, drag or upload QR codes containing transaction data
- [JSON File](./deeplinks/json-file/overview.md) - load transaction payloads from disk
- **Sign Message** - sign arbitrary messages to prove account ownership
- **Verify Message** - verify a signed message against a public key

## Getting Help

- Check [Troubleshooting](./troubleshooting.md) for common issues
- Browse the [FAQ](./faq.md)
- Use the navigation sidebar to browse all pages
