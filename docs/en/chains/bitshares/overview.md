# BitShares

BitShares is a Graphene-based blockchain. Beet supports the BitShares mainnet and testnet.

## Accounts and keys

A BitShares account has:

- **active** authority - used for transfers and most operations,
- **owner** authority - used for account recovery and permission changes,
- **memo key** - used to encrypt and decrypt transfer memos.

Beet stores the active, owner and memo private keys you import. When signing, the wallet asks the chain which of the available keys the transaction actually requires, so owner keys are used only when the operation demands them.

## Import methods

- **Backup .bin file** - decrypt a BitShares wallet backup and import its accounts.
- **Cloud account password** - derive the active/owner/memo keys from an account name and password (legacy mode is available for old wallets).
- **Memo key** - import an account by name plus its memo key.

## Explorer

Accounts and transactions link to `blocksights.info`; testnet links include the testnet network parameter.
