/**
 * Main-process wallet API dispatcher.
 *
 * Handles both linked-dApp web-server requests and deeplink/file/QR requests.
 * All authorization checks, visualization, prompt construction and signing
 * happen in main; only the prompt UI and BeetDB-backed store queries remain
 * in the renderer.
 */

import * as Actions from './Actions.js';
import {
    getBlockchain,
    decryptKey,
    notifyUser,
    promptApproval
} from './mainRuntime.js';
import {
    getAppByIdentityHash,
    getSafeAccount,
    getKeys,
    newRequest,
    translate
} from './storeBridge.js';
import { decryptAndSign } from './mainChain.js';
import { inject, signOrBroadcast } from './inject.js';

const BTS_FAMILY = ['BTS', 'BTS_TEST'];

const WEBSERVER_ACTIONS = [
    Actions.SIGN_MESSAGE,
    Actions.SIGN_NFT,
    Actions.VERIFY_MESSAGE,
    Actions.TRANSFER,
    Actions.VOTE_FOR,
    Actions.INJECTED_CALL,
    Actions.REQUEST_SIGNATURE
];

function apiError(code, message) {
    return { code, message };
}

async function approvedResult(popupData) {
    const approved = await promptApproval(popupData);
    if (
        !approved ||
        !approved.result ||
        approved.result.isError ||
        approved.result.canceled
    ) {
        throw apiError(4, 'Negative user response');
    }
    return approved.result;
}

/**
 * Verify the linked dApp and its authorized operation scope.
 * Only BitShares chains expose numeric operation types in Beet.
 */
async function _checkInjectables(apiobj, blockchain) {
    const chain = apiobj.payload.chain;
    if (!BTS_FAMILY.includes(chain)) return;
    if (!WEBSERVER_ACTIONS.includes(apiobj.type)) return;
    if (!apiobj.payload.identityhash) return;

    const app = await getAppByIdentityHash(apiobj.payload.identityhash);
    if (
        !app ||
        apiobj.payload.origin !== app.origin ||
        apiobj.payload.appName !== app.appName
    ) {
        throw apiError(3, 'Request format issue.');
    }

    if (!app.injectables || !app.injectables.length) return;

    const tr = await blockchain._parseTransactionBuilder(apiobj.payload.params);
    const operations = tr ? tr.operations : [];
    for (const operation of operations) {
        if (!app.injectables.includes(operation[0])) {
            throw apiError(3, 'Unauthorized blockchain operations detected.');
        }
    }
}

async function _getAccount(apiobj) {
    const app = await getAppByIdentityHash(apiobj.payload.identityhash);
    if (!app) throw apiError(3, 'No beetApp');

    const account = await getSafeAccount({
        account_id: app.account_id,
        chain: app.chain
    });
    notifyUser(await translate('common.apiUtils.getAccount'));
    return approvedResult({ request: apiobj, accounts: [account] });
}

async function _requestSignature(apiobj, blockchain) {
    const params = apiobj.payload.params;
    notifyUser(`Signature request type: ${params?.[0] ?? 'unknown'}`);

    const visualizedParams = await blockchain.visualize(params);
    const visualizedAccount = await blockchain.visualize(
        apiobj.payload.account_id
    );

    return approvedResult({
        request: apiobj,
        visualizedAccount,
        visualizedParams
    }).then(() => signOrBroadcast(apiobj));
}

async function _signMessage(apiobj, blockchain) {
    const app = await getAppByIdentityHash(apiobj.payload.identityhash);
    if (!app) throw apiError(3, 'No beetApp');

    const account = await getSafeAccount({
        account_id: app.account_id,
        chain: app.chain
    });
    notifyUser(await translate('common.apiUtils.signMessage'));

    const result = await approvedResult({
        request: apiobj,
        accounts: [account]
    });
    const keys = await getKeys({
        account_id: app.account_id,
        chain: app.chain
    });
    const wif = decryptKey(keys.memo || keys.active);
    if (!wif) throw apiError(7, 'Key decryption failed');

    const signedMessage = await blockchain.signMessage(
        wif,
        account.accountName,
        apiobj.payload.params
    );
    result.result = signedMessage;
    return result;
}

async function _signNFT(apiobj, blockchain) {
    const app = await getAppByIdentityHash(apiobj.payload.identityhash);
    if (!app) throw apiError(3, 'No beetApp');

    const account = await getSafeAccount({
        account_id: app.account_id,
        chain: app.chain
    });
    notifyUser(await translate('common.apiUtils.signNFT'));

    const result = await approvedResult({
        request: apiobj,
        accounts: [account]
    });
    const keys = await getKeys({
        account_id: app.account_id,
        chain: app.chain
    });
    const wif = decryptKey(keys.memo || keys.active);
    if (!wif) throw apiError(7, 'Key decryption failed');

    result.result = await blockchain.signNFT(wif, apiobj.payload.params);
    return result;
}

async function _verifyMessage(apiobj, blockchain) {
    const app = await getAppByIdentityHash(apiobj.payload.identityhash);
    const accounts = [];
    if (app) {
        const account = await getSafeAccount({
            account_id: app.account_id,
            chain: app.chain
        });
        if (account) accounts.push(account);
    }
    notifyUser(await translate('common.apiUtils.msgVerify'));

    await approvedResult({ request: apiobj, accounts });
    const verified = await blockchain.verifyMessage(apiobj);
    return { result: verified };
}

async function _transfer(apiobj, blockchain) {
    const app = await getAppByIdentityHash(apiobj.payload.identityhash);
    if (!app) throw apiError(3, 'No beetApp');

    const account = await getSafeAccount({
        account_id: app.account_id,
        chain: app.chain
    });
    const params = apiobj.payload.params;
    const toSend = await blockchain.format(params.amount);

    let targetID = params.to;
    if (!targetID.includes('1.2.')) {
        const targetAccount = await blockchain.getAccount(targetID);
        if (!targetAccount) throw apiError(3, 'Account not found');
        targetID = targetAccount.id;
    }

    let blockedAccounts;
    try {
        blockedAccounts = await blockchain.getBlockedAccounts();
    } catch (error) {
        console.log(error);
    }
    const isBlocked = blockedAccounts
        ? blockedAccounts.some((x) => x === targetID)
        : false;

    notifyUser(await translate('common.apiUtils.transfer'));

    await approvedResult({
        chain: account.chain,
        accountName: account.accountName,
        request: apiobj,
        toSend,
        target: targetID,
        serverError: !blockedAccounts || !blockedAccounts.length,
        isBlockedAccount: isBlocked
    });

    const keys = await getKeys({
        account_id: app.account_id,
        chain: app.chain
    });
    const activeKey = decryptKey(keys.active);
    if (!activeKey) throw apiError(7, 'Key decryption failed');

    const memoInput = params.memo
        ? {
            key: keys.memo ? decryptKey(keys.memo) : null,
            memo: params.memo
        }
        : undefined;

    const transferResult = await blockchain.transfer(
        activeKey,
        account.accountName,
        params.to,
        {
            amount: params.amount.amount || params.amount.satoshis,
            asset_id: params.amount.asset_id
        },
        memoInput,
        params.optionalNonce,
        params.encryptMemo
    );
    if (!transferResult) throw apiError(7, 'No blockchain transfer result');

    notifyUser(await translate('common.apiUtils.transferComplete'));
    return { result: transferResult };
}

async function _voteFor(apiobj, blockchain) {
    const payload = apiobj.payload;
    payload.action = 'vote';
    const mappedData = await blockchain.mapOperationData(payload);

    payload.generic = {
        title: await translate('operations.vote.title'),
        message: await translate('operations.vote.request', {
            appName: payload.appName,
            origin: payload.origin,
            entity: mappedData.entity,
            chain: payload.chain,
            accountName: payload.account_id
        }),
        details: mappedData.description,
        acceptText: await translate('operations.vote.accept_btn'),
        rejectText: await translate('operations.vote.reject_btn')
    };
    payload.vote_id = mappedData.vote_id;
    notifyUser(await translate('common.apiUtils.vote'));

    await approvedResult({ request: apiobj, payload });

    const app = await getAppByIdentityHash(payload.identityhash);
    if (!app) throw apiError(3, 'No beetApp');
    const approvedAccount = await getSafeAccount({
        account_id: app.account_id,
        chain: app.chain
    });
    const operation = await blockchain.getOperation(payload, approvedAccount);
    if (operation.nothingToDo) {
        return {
            result: {
                name: approvedAccount.accountName,
                chain: approvedAccount.chain,
                id: approvedAccount.accountID
            },
            request: { id: apiobj.id }
        };
    }

    const keys = await getKeys({
        account_id: approvedAccount.accountID,
        chain: payload.chain
    });
    const signResponse = await decryptAndSign({
        encryptedKey: keys.active,
        chain: payload.chain,
        operation,
        broadcast: true
    });
    if (!signResponse.result) throw apiError(7, 'No broadcast');
    return { result: signResponse.result };
}

/**
 * Dispatch an API request entirely in the main process.
 *
 * @param {Object} apiobj - `{ client, id, type, payload }`.
 * @param {Array<Number>} [allowedOperations] - Authorized operation type ids
 *   for deeplink/file/QR requests.
 * @returns {Promise<Object>} `{ result }` on approval.
 */
export async function dispatchApi(apiobj, allowedOperations = []) {
    if (!apiobj || !apiobj.payload || !apiobj.type) {
        throw apiError(3, 'Request format issue.');
    }

    const chain = apiobj.payload.chain;
    let blockchain;
    try {
        blockchain = await getBlockchain(chain);
    } catch (error) {
        console.log(error);
        throw apiError(3, 'Blockchain API failure');
    }
    if (!blockchain) throw apiError(3, 'Blockchain API failure');

    await _checkInjectables(apiobj, blockchain);

    if (apiobj.payload.identityhash) {
        await newRequest({
            identityhash: apiobj.payload.identityhash,
            next_hash: apiobj.payload.next_hash
        });
    }

    switch (apiobj.type) {
        case Actions.GET_ACCOUNT:
            return _getAccount(apiobj);
        case Actions.REQUEST_SIGNATURE:
            return _requestSignature(apiobj, blockchain);
        case Actions.INJECTED_CALL:
            return inject(blockchain, apiobj, allowedOperations);
        case Actions.VOTE_FOR:
            return _voteFor(apiobj, blockchain);
        case Actions.SIGN_MESSAGE:
            return _signMessage(apiobj, blockchain);
        case Actions.SIGN_NFT:
            return _signNFT(apiobj, blockchain);
        case Actions.VERIFY_MESSAGE:
            return _verifyMessage(apiobj, blockchain);
        case Actions.TRANSFER:
            return _transfer(apiobj, blockchain);
        default:
            throw apiError(3, 'Request type not supported.');
    }
}
