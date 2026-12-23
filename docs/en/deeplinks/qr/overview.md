# QR Code Deeplink

The QR page reads a transaction payload from a camera, a dragged image or an uploaded image file.

## How It Works

1. Open **QR Codes** and configure the allowed operations.
2. Choose **Scan**, **Drag** or **Upload**.
3. Beet decodes the QR contents, parses the transaction and checks it against your scope.
4. If authorized, the approval prompt appears.

QR codes carry the bare transaction object (no request envelope); the wallet constructs the request itself. This method is useful for air-gapped signing, where the transaction travels between devices as an image.

## Chain Pages

- [BTS / Graphene](./bts.md)
