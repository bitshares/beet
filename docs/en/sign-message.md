# Sign Message

The Sign Message page signs an arbitrary text message with one of your account keys. It proves account ownership without broadcasting a transaction.

## How It Works

Beet signs the message with your account's **memo key** when one exists, otherwise the **active key**. The encrypted key is decrypted in the main process only for the signing call.

## Signing a Message

1. Open **Sign Message** from the main menu.
2. Select the account.
3. Enter the message text.
4. Click **Sign Message**.
5. Copy the JSON result from the result area.

## Signature Format

The result is a JSON object containing the chain, public key, original message and signature. Graphene chains (BitShares) use their native signature format; Bitcoin addresses use their own signing scheme.

The signature is valid only for the exact message text and signing key.

## Use Cases

- **Ownership proof** - show you control an account without spending funds
- **Off-chain authentication** - sign a challenge for login
- **Document attestation** - sign a document hash

## Security Notes

- Signing a message does not authorize any blockchain transaction.
- Be cautious with messages from untrusted sources - they cannot move funds but can be used for social engineering.
