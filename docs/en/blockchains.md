# Blockchains

Beet supports two blockchains, exposed through a shared wallet interface. Each chain has its own page covering technical details and chain-specific behaviour.

## Supported Chains

| Blockchain | Symbol | Family | Testnet |
|------------|--------|--------|---------|
| [BitShares](./chains/bitshares/overview.md) | BTS | Graphene | Yes |
| [Bitcoin](./chains/bitcoin/overview.md) | BTC | UTXO / address based | Yes |

## Protocol Families

### Graphene (BitShares)

WebSocket RPC transport, ~3 second blocks, and operations identified by numeric type. BitShares accounts have owner, active and memo authorities.

### UTXO / address based (Bitcoin)

Address based keys over a UTXO transaction model. Beet imports WIF private keys, derives the address, and talks to a blockchain.info endpoint for balances and broadcasting.

## Testnets

Both chains provide a test network for rehearsing transactions without risking real assets. Testnets use separate chain IDs (or separate networks) and sometimes separate explorers; see each chain page.

## Node Selection

Beet ships with several RPC endpoints per chain. Switch between them under **Settings → Change node**, for example when a node becomes slow or unreachable.
