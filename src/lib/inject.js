/**
 * Main-process injected-call pipeline.
 *
 * Ported from the BeetVault main-process `inject.js`: blocked-account scan,
 * visualization, popup construction, memo/fee preprocessing, signing-key
 * resolution and signing/broadcast all happen in the Electron main process.
 * The renderer only displays the prompt and the receipt.
 */

import * as Actions from './Actions.js';
import {
    promptApproval,
    notifyUser,
    showReceipt
} from './mainRuntime.js';
import {
    getCurrentSafeAccount,
    getKeys,
    translate
} from './storeBridge.js';
import {
    decryptAndSign,
    derivePubkeys,
    getRequiredSignatures,
    decryptAndCreateMemo,
    calculateFee
} from './mainChain.js';

const BTS_FAMILY = ['BTS', 'BTS_TEST'];
const REGEX_BTS = /1\.2\.\d+/g;

function isBadActor(actor, blockedAccounts) {
    return blockedAccounts.some((x) => x === actor);
}

const hexToString = (hex) => {
    const bytes = new Uint8Array(
        hex.match(/.{1,2}/g).map((byte) => parseInt(byte, 16))
    );
    return new TextDecoder().decode(bytes);
};

const stringToHex = (str) => {
    return Array.from(new TextEncoder().encode(str))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
};

/**
 * Resolve which stored key should sign a request.
 * For BitShares, ask the chain which of the available active/owner keys are
 * actually required (handles multi-key accounts).
 * @param {Object} request
 * @returns {Promise<String>} encrypted WIF
 */
async function _resolveSigningKey(request) {
    const chain = request.payload.chain;
    const keys = await getKeys({
        account_id: request.payload.account_id,
        chain
    });
    const activeKey = keys && keys.active;
    if (!activeKey) return activeKey;

    if (!BTS_FAMILY.includes(chain) || !request.payload.account_id) {
        return activeKey;
    }

    const ownerKey = keys.owner;
    if (!ownerKey) return activeKey;

    try {
        const pubkeys = await derivePubkeys({
            encryptedKeys: { active: activeKey, owner: ownerKey },
            chain
        });
        const available = Object.values(pubkeys).filter(Boolean);
        if (!available.length) return activeKey;

        const response = await getRequiredSignatures({
            chain,
            operation: request.payload.params,
            availableKeys: available
        });
        const required = (response && response.getRequiredSignatures) || [];
        if (required.includes(pubkeys.owner)) {
            return ownerKey;
        }
    } catch (error) {
        console.log({ error, location: '_resolveSigningKey' });
    }

    return activeKey;
}

/**
 * Re-encrypt incoming transfer memos and recalculate their fees before
 * signing. Only runs for BitShares requests; returns the request unchanged
 * on any parse/chain failure.
 * @param {Object} request
 * @returns {Promise<Object>}
 */
async function _preprocessMemoAndFees(request) {
    const chain = request.payload.chain;
    if (!BTS_FAMILY.includes(chain)) return request;
    if (!request.payload.params || !request.payload.params[1]) return request;

    let parsed;
    try {
        parsed = JSON.parse(request.payload.params[1]);
    } catch (error) {
        return request;
    }

    if (!parsed || !Array.isArray(parsed.operations) || !parsed.operations.length) {
        return request;
    }

    let changed = false;
    const operations = [];
    for (const operation of parsed.operations) {
        if (operation[0] !== 0 || !operation[1] || !operation[1].memo) {
            operations.push(operation);
            continue;
        }

        const memo = operation[1].memo;
        let keys;
        try {
            keys = await getKeys({ account_id: operation[1].from, chain });
        } catch (error) {
            console.log({ error, location: '_preprocessMemoAndFees.getKeys' });
        }
        const memoKey = keys && keys.memo;
        if (!memoKey || !memo.from || !memo.to || !memo.message) {
            operations.push(operation);
            continue;
        }

        let message;
        try {
            message = hexToString(memo.message);
        } catch (error) {
            operations.push(operation);
            continue;
        }

        let memoObject;
        try {
            memoObject = await decryptAndCreateMemo({
                encryptedKey: memoKey,
                chain,
                from: memo.from,
                to: memo.to,
                nonce: memo.nonce ?? undefined,
                message
            });
        } catch (error) {
            console.log({ error, location: '_preprocessMemoAndFees.decryptAndCreateMemo' });
        }

        if (!memoObject) {
            operations.push(operation);
            continue;
        }

        let updatedOperation = [operation[0], {
            ...operation[1],
            memo: {
                ...memoObject,
                message: stringToHex(memoObject.message)
            }
        }];

        try {
            const feeResponse = await calculateFee({
                chain,
                operation: updatedOperation
            });
            if (
                feeResponse &&
                feeResponse.calculateFee &&
                feeResponse.calculateFee.operations &&
                feeResponse.calculateFee.operations[0]
            ) {
                updatedOperation = feeResponse.calculateFee.operations[0];
            }
        } catch (error) {
            console.log({ error, location: '_preprocessMemoAndFees.calculateFee' });
        }

        operations.push(updatedOperation);
        changed = true;
    }

    if (!changed) return request;

    const params = [...request.payload.params];
    params[1] = JSON.stringify({ ...parsed, operations });
    return { ...request, payload: { ...request.payload, params } };
}

/**
 * Sign or broadcast an approved request from the main process.
 * @param {Object} request
 * @returns {Promise<Object>} `{ result }`
 */
export async function signOrBroadcast(request, receipt = null) {
    let finalResult;
    let notifyTXT = '';
    const txType = request.payload.params[0] ?? 'signAndBroadcast';

    if (txType === 'broadcast') {
        const blockchain = await getBlockchain(request.payload.chain);
        finalResult = await blockchain.broadcast(request.payload.params);
        notifyTXT = await translate('common.apiUtils.broadcast');
        notifyUser(notifyTXT);
        return { result: finalResult };
    }

    const activeKey = await _resolveSigningKey(request);
    const signResponse = await decryptAndSign({
        encryptedKey: activeKey,
        chain: request.payload.chain,
        operation: request.payload.params,
        broadcast: txType !== 'sign'
    });

    if (txType === 'sign') {
        finalResult = signResponse.signed;
        notifyTXT = await translate('common.apiUtils.sign');
    } else {
        finalResult = signResponse.result;
        notifyTXT = await translate('common.apiUtils.signAndBroadcast');
    }

    notifyUser(notifyTXT);

    if (receipt) {
        try {
            await showReceipt({
                request,
                result: finalResult,
                notifyTXT,
                receipt
            });
        } catch (error) {
            console.log(error);
        }
    }

    return { result: finalResult };
}

/**
 * Process an injected call entirely in main.
 *
 * @param {Object} blockchain - Chain instance.
 * @param {Object} apiobj - `{ id, type, payload }`.
 * @param {Array<Number>} [allowedOperations] - Authorized operation type ids.
 * @param {Object|null} [userAccount] - Optional resolved signer account.
 * @returns {Promise<Object>} `{ result }` on approval.
 */
export async function inject(
    blockchain,
    apiobj,
    allowedOperations = [],
    userAccount = null
) {
    if (!apiobj || !apiobj.payload) {
        throw { code: 3, message: 'Request format issue.' };
    }

    const request = apiobj;
    const chain = request.payload.chain;
    let isBlocked = false;
    let blockedAccounts;
    const foundIDs = [];

    if (chain === 'BTS') {
        stringifiedParams(request.payload.params).matchAll(REGEX_BTS)
            .forEach((match) => foundIDs.push(match[0]));

        if (foundIDs.length) {
            try {
                blockedAccounts = await blockchain.getBlockedAccounts();
            } catch (error) {
                console.log(error);
            }
            if (blockedAccounts) {
                isBlocked = foundIDs.some((id) => isBadActor(id, blockedAccounts));
            }
        }
    }

    let visualizedParams;
    try {
        visualizedParams = await blockchain.visualize(
            request.payload.params,
            allowedOperations
        );
    } catch (error) {
        console.log({ error, location: 'inject.visualize' });
        throw { code: 7, message: 'Visualization failure' };
    }

    if (chain === 'BTS' && !isBlocked && visualizedParams) {
        if (!blockedAccounts) {
            try {
                blockedAccounts = await blockchain.getBlockedAccounts();
            } catch (error) {
                console.log(error);
            }
        }
        stringifiedParams(visualizedParams).matchAll(REGEX_BTS)
            .forEach((match) => foundIDs.push(match[0]));
        if (blockedAccounts) {
            isBlocked = foundIDs.some((id) => isBadActor(id, blockedAccounts));
        }
    }

    const types = blockchain.getOperationTypes();
    const fromField = types.find((type) => type.method === request.type)?.from;

    let account = '';
    let visualizedAccount;
    if (BTS_FAMILY.includes(chain)) {
        if (!fromField || !fromField.length) {
            account = (await getCurrentSafeAccount()) || '';
        } else {
            try {
                visualizedAccount = await blockchain.visualize(
                    request.payload[fromField]
                );
            } catch (error) {
                console.log({ error, location: 'inject.visualizeAccount' });
                throw { code: 7, message: 'Visualization failure' };
            }
        }
    } else if (userAccount) {
        visualizedAccount = userAccount.accountName || userAccount.name || '';
    }

    if ((!visualizedAccount && !account) || !visualizedParams) {
        console.log('Missing required fields for injected call');
        throw { code: 7, message: 'API request injectedcall failure' };
    }

    const popupContents = {
        request,
        visualizedAccount: visualizedAccount || account.accountName,
        visualizedParams: JSON.stringify(visualizedParams)
    };

    if (foundIDs.length) {
        popupContents.isBlockedAccount = isBlocked;
    }
    if (chain === 'BTS' && (!blockedAccounts || !blockedAccounts.length)) {
        popupContents.serverError = true;
    }

    notifyUser(await translate('common.apiUtils.inject'));

    const approved = await promptApproval(popupContents);
    if (!approved || !approved.result || approved.result.isError || approved.result.canceled) {
        throw { code: 4, message: 'Negative user response' };
    }

    let reference = request;
    try {
        reference = await _preprocessMemoAndFees(request);
    } catch (error) {
        console.log({ error, location: 'inject._preprocessMemoAndFees' });
    }

    if (request.payload.memo) {
        let from;
        let to;
        if (request.payload.from) {
            from = request.payload.from;
            to = request.payload.to;
        } else if (request.payload.withdraw_from_account) {
            from = request.payload.withdraw_from_account;
            to = request.payload.withdraw_to_account;
        } else if (request.payload.issuer) {
            from = request.payload.issuer;
            to = request.payload.issue_to_account;
        }

        let memoObject;
        try {
            memoObject = blockchain._createMemoObject(
                from,
                to,
                request.payload.memo,
                request.payload.params?.optionalNonce,
                request.payload.params?.encryptMemo
            );
        } catch (error) {
            console.log({ error, location: 'inject.legacyMemo' });
        }
        reference = {
            ...reference,
            payload: { ...reference.payload, memo: memoObject }
        };
    }

    return signOrBroadcast(
        reference,
        approved.result.receipt
            ? {
                visualizedAccount: popupContents.visualizedAccount,
                visualizedParams: popupContents.visualizedParams
            }
            : null
    );
}

function stringifiedParams(value) {
    try {
        return JSON.stringify(value);
    } catch (error) {
        return '';
    }
}
