# Frequently Asked Questions

## General

### What is Beet?
Beet is a desktop wallet and signing app for BitShares and Bitcoin. It manages accounts, signs transactions and interacts with dApps through deeplinks, QR codes and a local web server.

### Is Beet free?
Yes. Beet is open-source software released under the MIT license. The wallet charges no fees; you only pay normal blockchain network fees.

### Which operating systems are supported?
Windows, macOS and Linux (deb and AppImage packages).

## Accounts & Keys

### How many accounts can I manage?
There is no hard limit. A single wallet can hold BitShares and Bitcoin accounts.

### Can I import accounts from other wallets?
Yes - via private keys (WIF), a BitShares `.bin` wallet backup, a cloud-account password, or a Beet backup file.

### What happens if I lose my password?
The encrypted wallet cannot be decrypted without it. If you have a backup file and remember its password, restore it; otherwise the keys are unrecoverable by design.

## Transactions

### Why did my transaction fail?
Common reasons: insufficient balance, expired transaction, missing authority, a blocked account, or node connectivity. Errors are shown in the approval/error window.

### Can I cancel a submitted transaction?
No - once broadcast and included in a block it is irreversible. Review details before approving.

### How long do transactions take?
BitShares usually includes a transaction in the next block (a few seconds); Bitcoin confirmation depends on network fees and mining.

## Security

### Are my private keys safe?
They are encrypted locally and never sent to a server. Decryption happens only when needed for signing.

### Does Beet collect data?
No. Wallet data stays on your device.

## Technical

### Where is my wallet data stored?
In the `BeetDB` IndexedDB database inside Beet's application data directory, encrypted at rest.

### Can I run multiple instances?
Beet uses a single-instance lock on Windows and Linux so two copies cannot corrupt the same wallet data.

### How do I update Beet?
Install the new version over the old one; wallet data is preserved.
