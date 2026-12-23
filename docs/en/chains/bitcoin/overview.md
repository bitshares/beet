# Bitcoin

Bitcoin support is address-based. Beet stores private keys for Bitcoin addresses and can sign and broadcast Bitcoin transactions through the configured blockchain.info endpoint.

- Mainnet and testnet endpoints are configured separately.
- Explorer links go to blockchain.com (mainnet) or blockexplorer.com (testnet).
- The import method is **Import Address Based**: paste a WIF private key and Beet derives the address.

Bitcoin requests use the same approval window as other chains. Memo fields do not exist on Bitcoin.
