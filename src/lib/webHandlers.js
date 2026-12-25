/**
 * Renderer-side store bridge for the main-process web server and API
 * dispatcher.
 *
 * Electron main has no IndexedDB and BeetDB's name/schema are unchanged, so
 * Pinia store reads/writes and i18n lookups stay here. All protocol,
 * authorization, link-secret and chain/key operations happen in main.
 */

import { pinia } from '../stores/index.js';
import { useAccountStore } from '../stores/accountStore.js';
import { useOriginStore } from '../stores/originStore.js';

const accountStore = () => useAccountStore(pinia);
const originStore = () => useOriginStore(pinia);

/**
 * Execute a narrow store query requested by the main process.
 * @param {String} action
 * @param {*} args
 * @returns {*}
 */
export function handleStoreRequest(action, args) {
    switch (action) {
        case 'getAppByIdentityHash':
            return originStore().getBeetApp({
                payload: { identityhash: args && args.identityhash }
            }) || null;

        case 'getAppByLink': {
            const apps = originStore().apps || [];
            return apps.find((x) =>
                x.appName === args.appName &&
                x.origin === args.origin &&
                x.chain === args.chain
            ) || null;
        }

        case 'getExistingLinks':
            return originStore().getExistingLinks(args) || [];

        case 'addApp':
            return originStore().addApp(args);

        case 'newRequest':
            return originStore().newRequest(args);

        case 'getSafeAccount':
            return accountStore().getSafeAccount(args) || null;

        case 'getSafeAccountList':
            return accountStore().getSafeAccountList || [];

        case 'getCurrentSafeAccount':
            return accountStore().getCurrentSafeAccount() || null;

        case 'getKeys': {
            const request = args || {};
            const list = accountStore().accountlist || [];
            const account = request.account_id
                ? list.find(
                    (x) => x.chain === request.chain &&
                        (x.accountID == request.account_id ||
                            x.accountName == request.account_id)
                )
                : list[accountStore().getCurrentIndex()];
            const keys = (account && account.keys) || {};
            return {
                active: keys.active || null,
                owner: keys.owner || null,
                memo: keys.memo || null
            };
        }

        case 'selectAccount':
            return accountStore().selectAccount(args);

        case 'translate':
            return typeof window.t === 'function'
                ? window.t(args.key, args.params)
                : args.key;

        default:
            throw new Error(`Unsupported store request: ${action}`);
    }
}

/**
 * Register the renderer-side store bridge on the preload API.
 * Called once from app.js after the app is mounted.
 * @returns {void}
 */
export function registerWebBridge() {
    if (!window.electron || !window.electron.onWebStoreRequest) {
        return;
    }

    window.electron.onWebStoreRequest(async (request) => {
        let outcome;
        try {
            outcome = {
                ok: true,
                value: await handleStoreRequest(
                    request && request.action,
                    request && request.args
                )
            };
        } catch (error) {
            console.log(error);
            outcome = {
                ok: false,
                error: error && error.message ? error.message : String(error)
            };
        }
        window.electron.webStoreResponse(outcome);
    });
}
