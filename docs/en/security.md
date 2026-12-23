# Security

Security is a core priority in Beet. This page explains how your data is protected.

## How Your Keys Are Stored

Private keys are **never stored in plaintext**. When you create or import a wallet:

1. Your password is hashed with **SHA-512**.
2. Wallet data is encrypted with **AES** (crypto-js) using that hash as the key.
3. Encrypted data is stored in the local `BeetDB` (IndexedDB) database.

The wallet format is unchanged from previous Beet versions, so historical wallets keep working.

## Session Management

When you unlock your wallet:

- The password hash is kept **in memory only**, encrypted with the operating system keyring through Electron `safeStorage` when one is available.
- A configurable inactivity timer (default 5 minutes) locks the wallet automatically.
- System sleep, shutdown or lock-screen events force immediate logout.
- Manual logout clears the in-memory secret, disconnects blockchain sessions and closes open prompts.

## Encryption Systems

Beet uses separate schemes for long-lived wallet data and short-lived deeplinks:

| Use case | Key derivation | Cipher | Rationale |
|----------|----------------|--------|-----------|
| Wallet data & backups | SHA-512 password hash | AES | Compatibility with historical wallets |
| TOTP deeplinks (v1) | SHA-256 | XChaCha20-Poly1305 | Transient payloads - fast, authenticated |
| TOTP deeplinks (legacy) | Passcode directly | AES | Kept so existing integrators keep working |

Both deeplink schemes are short-lived and the wallet accepts the legacy format only as a fallback.

## Backup Security

Backup files are:

- Encrypted with your wallet password
- Written only after re-entering the password and validating a remote signature

Keep backups offline. Anyone with the file and your password can restore the wallet.

## Best Practices

1. **Use a strong, unique password** - long, mixed-case, with numbers and symbols.
2. **Store backups offline** - never keep an unencrypted copy.
3. **Set a short logout timeout** on shared or portable devices.
4. **Keep Beet updated** - security fixes are released regularly.
5. **Verify download sources** - only install Beet from official releases.
