/**
 * Renderer-side handlers for requests originating from the local web server.
 *
 * The socket.io server itself runs in the Electron main process
 * (`src/lib/BeetServer.js`). Anything that needs the wallet UI, the Vuex
 * stores or the blockchain API is executed here and returned over IPC.
 */

import sha256 from 'crypto-js/sha256.js';
import * as ed from '@noble/ed25519';

import { pinia } from '../stores/index.js';
import { useAccountStore } from '../stores/accountStore.js';
import { useOriginStore } from '../stores/originStore.js';

const accountStore = () => useAccountStore(pinia);
const originStore = () => useOriginStore(pinia);
import * as Actions from './Actions.js';
import {
    linkRequest,
    relinkRequest,
    getAccount,
    requestSignature,
    injectedCall,
    voteFor,
    signMessage,
    signNFT,
    messageVerification,
    transfer
} from './apiUtils.js';

/**
 * Build the link response sent back to the requesting application.
 * @param {Object} result
 * @returns {Object}
 */
function _getLinkResponse(result) {
    if (!result.isLinked == true && !result.link == true) {
        return {
            id: result.id,
            error: true,
            payload: {
                code: 6,
                message: "Could not link to Beet"
            }
        };
    }

    let response = {
        id: result.id,
        error: false,
        payload: {
            authenticate: true,
            link: true,
            chain: result.app ? result.chain : result.identity.chain,
            existing: result.existing,
            identityhash: result.identityhash,
            requested: {
                account: {
                    name: result.app
                        ? result.app.account_name
                        : result.identity.name,
                    id: result.app
                        ? result.app.account_id
                        : result.identity.id
                }
            }
        }
    };

    // todo: analyze why the account name is not set and treat the cause not the symptom
    if (!response.payload.requested.account.name) {
        const account = accountStore().accountlist.find(
            x => x.accountID == response.payload.requested.account.id
        );
        if (account) {
            response.payload.requested.account.name = account.accountName;
        }
    }

    return response;
}

const rejectRequest = (req, error) => {
    console.log(error);
    return {
        id: req.id,
        result: {
            isError: true,
            error: error
        }
    };
};

/**
 * Apply appropriate auth fields to the user request payload.
 * @param {Object} payload
 * @returns {Object}
 */
export function authHandler(payload) {
    if (!payload.identityhash) {
        // Comms authed but app not linked
        return Object.assign(payload, { authenticate: true, link: false });
    }

    let app = originStore().getBeetApp({ payload });
    if (!app || (!payload.origin == app.origin && !payload.appName == app.appName)) {
        // Reject authentication!
        return Object.assign(payload, { authenticate: false, link: false });
    }

    return Object.assign(payload, {
        authenticate: true,
        link: true,
        app: app
    });
}

/**
 * Handle a link/relink request from the web server.
 * @param {Object} req
 * @returns {Object} { ok, response, socketData } or { ok:false, error }
 */
export async function linkHandler(req) {
    let userResponse;
    try {
        if (req.type == 'link') {
            userResponse = await linkRequest(Object.assign(req, {}));
        } else {
            userResponse = await relinkRequest(Object.assign(req, {}));
        }
    } catch (error) {
        return { ok: false, error: rejectRequest(req, 'User rejected request') };
    }

    if (!userResponse || !userResponse.result) {
        return { ok: false, error: rejectRequest(req, 'User rejected request') };
    }

    let identityhash;
    let app;
    if (req.type == 'link') {
        let hashContents = `${req.browser} ${req.origin} ${req.appName} ${userResponse.result.chain} ${userResponse.result.id}`;
        try {
            identityhash = sha256(hashContents).toString();
        } catch (error) {
            return { ok: false, error: rejectRequest(req, error) };
        }

        let tempSecret;
        try {
            tempSecret = await ed.getSharedSecret(req.key, req.payload.pubkey);
        } catch (error) {
            return { ok: false, error: rejectRequest(req, error) };
        }
        let secret = ed.utils.bytesToHex(tempSecret);

        try {
            app = await originStore().addApp({
                appName: req.appName,
                identityhash: identityhash,
                origin: req.origin,
                account_id: userResponse.result.id,
                chain: userResponse.result.chain,
                injectables: req.injectables ?? [],
                secret: secret,
                next_hash: req.payload.next_hash
            });
        } catch (error) {
            return { ok: false, error: rejectRequest(req, error) };
        }
    } else {
        identityhash = userResponse.result.identityhash;
        app = originStore().getBeetApp({ payload: { identityhash: identityhash } });
    }

    // todo: why copy content of request?
    const status = Object.assign(req, {
        isLinked: true, // todo: can this also be called link?
        identityhash: identityhash,
        app: app,
        existing: false
    });

    return {
        ok: true,
        response: _getLinkResponse(status),
        socketData: {
            identityhash: status.identityhash,
            account_id: status.app ? status.app.account_id : undefined,
            chain: status.app ? status.app.chain : undefined,
            next_hash: status.app ? status.app.next_hash : undefined,
            secret: status.app ? status.app.secret : undefined
        }
    };
}

/**
 * Execute the wallet part of an API request from the web server.
 * @param {Object} apiobj
 * @returns {Object} { ok, status } or { ok:false, error }
 */
export async function apiHandler(apiobj) {
    let operationTypes = [];
    let blockchainActions = [
        Actions.SIGN_MESSAGE,
        Actions.SIGN_NFT,
        Actions.VERIFY_MESSAGE,
        Actions.TRANSFER,
        Actions.VOTE_FOR,
        Actions.INJECTED_CALL,
        Actions.REQUEST_SIGNATURE
    ];

    if (blockchainActions.includes(apiobj.type)) {
        try {
            const typesResponse = await window.electron.blockchainRequest({
                methods: ['getOperationTypes'],
                chain: apiobj.payload.chain
            });
            operationTypes = typesResponse.getOperationTypes || [];
        } catch (error) {
            console.log(error);
            return { ok: false, error: { code: 3, message: "Blockchain API failure" } };
        }
    }

    if (operationTypes.length) {
        // Check injected operation types are allowed
        let app = originStore().getBeetApp(apiobj);
        if (!app || (!apiobj.payload.origin == app.origin && !apiobj.payload.appName == app.appName)) {
            return { ok: false, error: { code: 3, message: "Request format issue." } };
        }

        let authorizedUse = true;
        if (app.injectables.length) {
            const parsed = await window.electron.blockchainRequest({
                methods: ['getOperations'],
                chain: apiobj.payload.chain,
                params: apiobj.payload.params
            });
            const operations = parsed.getOperations || [];
            for (let i = 0; i < operations.length; i++) {
                let operation = operations[i];
                if (!app.injectables.includes(operation[0])) {
                    authorizedUse = false;
                    break;
                }
            }

            if (!authorizedUse) {
                return { ok: false, error: { code: 3, message: "Unauthorized blockchain operations detected." } };
            }
        }
    }

    originStore().newRequest({
        identityhash: apiobj.payload.identityhash,
        next_hash: apiobj.payload.next_hash
    });

    let status;
    try {
        if (apiobj.type === Actions.GET_ACCOUNT) {
            status = await getAccount(apiobj);
        } else if (apiobj.type === Actions.REQUEST_SIGNATURE) {
            status = await requestSignature(apiobj);
        } else if (apiobj.type === Actions.INJECTED_CALL) {
            status = await injectedCall(apiobj);
        } else if (apiobj.type === Actions.VOTE_FOR) {
            status = await voteFor(apiobj);
        } else if (apiobj.type === Actions.SIGN_MESSAGE) {
            status = await signMessage(apiobj);
        } else if (apiobj.type === Actions.SIGN_NFT) {
            status = await signNFT(apiobj);
        } else if (apiobj.type === Actions.VERIFY_MESSAGE) {
            status = await messageVerification(apiobj);
        } else if (apiobj.type === Actions.TRANSFER) {
            status = await transfer(apiobj);
        }
    } catch (error) {
        console.log(error || "No status");
        return { ok: false, error: { code: 4, message: "Negative user response" } };
    }

    if (!status || !status.result || status.result.isError || status.result.canceled) {
        console.log("Issue occurred in approved prompt");
        return { ok: false, error: { code: 7, message: "API request unsuccessful" } };
    }

    return { ok: true, status };
}

/**
 * Execute an api request and return the resulting status (or null).
 * Shared by the deeplink input pages so they do not need a chain instance.
 * @param {Object} apiobj
 * @returns {Object|null} status
 */
export async function requestApi(apiobj) {
    const outcome = await apiHandler(apiobj);
    return outcome.ok ? outcome.status : null;
}

/**
 * Register the renderer-side web server bridge on the preload API.
 * Called once from app.js after the app is mounted.
 * @returns {void}
 */
export function registerWebBridge() {
    if (!window.electron || !window.electron.onWebAuthRequest) {
        return;
    }

    window.electron.onWebAuthRequest((payload) => {
        let result;
        try {
            result = authHandler(payload);
        } catch (error) {
            result = Object.assign(payload, { authenticate: false, link: false });
            console.log(error);
        }
        window.electron.webAuthResponse(result);
    });

    window.electron.onWebLinkRequest(async (data) => {
        let result;
        try {
            result = await linkHandler(data.request);
        } catch (error) {
            console.log(error);
            result = { ok: false, error: { code: 7, message: "Link request unsuccessful" } };
        }
        window.electron.webLinkResponse({ id: data.request.id, ...result });
    });

    window.electron.onWebApiRequest(async (apiobj) => {
        let result;
        try {
            result = await apiHandler(apiobj);
        } catch (error) {
            console.log(error);
            result = { ok: false, error: { code: 7, message: "API request unsuccessful" } };
        }
        window.electron.webApiResponse({ id: apiobj.id, ...result });
    });
}
