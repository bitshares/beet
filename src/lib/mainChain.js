/**
 * Main-process chain/key helpers.
 *
 * These functions previously lived behind IPC handlers that the renderer
 * called. They are now callable directly by main-process modules so that
 * authorization, visualization, memo/fee processing and signing all happen
 * in main.
 */

import { PrivateKey } from 'bitsharesjs';
import { getBlockchain, decryptKey } from './mainRuntime.js';

export async function decryptAndSign({
    encryptedKey,
    chain,
    operation,
    broadcast = true,
    node = null
} = {}) {
    const wif = decryptKey(encryptedKey);
    if (!wif) throw new Error('Key decryption failed');

    const blockchain = await getBlockchain(chain, node || null);
    const transaction = await blockchain.sign(operation, wif);

    if (broadcast === false) {
        return {
            signed: transaction && transaction.toObject
                ? transaction.toObject()
                : transaction
        };
    }

    const result = await blockchain.broadcast(transaction);
    return { result };
}

export async function derivePubkeys({ encryptedKeys, chain } = {}) {
    const prefix = chain === 'BTS_TEST' ? 'TEST' : 'BTS';
    const pubkeys = { active: null, owner: null };
    for (const keyType of ['active', 'owner']) {
        const enc = encryptedKeys && encryptedKeys[keyType];
        if (!enc) continue;
        const wif = decryptKey(enc);
        if (!wif) continue;
        try {
            pubkeys[keyType] = PrivateKey.fromWif(wif)
                .toPublicKey()
                .toPublicKeyString(prefix);
        } catch (error) {
            console.log({ error, location: 'derivePubkeys', keyType });
        }
    }
    return pubkeys;
}

export async function calculateFee({ chain, operation, node = null } = {}) {
    const blockchain = await getBlockchain(chain, node || null);
    return { calculateFee: await blockchain.calculateFee(operation) };
}

export async function getRequiredSignatures({
    chain,
    operation,
    availableKeys,
    node = null
} = {}) {
    const blockchain = await getBlockchain(chain, node || null);
    return {
        getRequiredSignatures: await blockchain.getRequiredSignatures(
            operation,
            availableKeys
        )
    };
}

export async function decryptAndCreateMemo({
    chain,
    encryptedKey,
    from,
    to,
    nonce,
    message,
    node = null
} = {}) {
    const memoKey = decryptKey(encryptedKey);
    if (!memoKey) throw new Error('Key decryption failed');
    const blockchain = await getBlockchain(chain, node || null);
    return blockchain._createMemoObjectFromKeys(
        from,
        to,
        nonce ?? null,
        message,
        memoKey
    );
}
