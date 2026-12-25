/**
 * Narrow main -> renderer bridge for BeetDB-backed wallet state.
 *
 * Electron main has no IndexedDB and the BeetDB name/schema must stay
 * unchanged, so Pinia store reads/writes and i18n string lookups stay in the
 * renderer. All chain, authorization and signing decisions are made in main
 * using the data returned by these queries.
 */

import { requestRenderer } from './rendererBridge.js';
import { getMainWindow } from './mainRuntime.js';

/**
 * Query a store value or perform a store action in the renderer.
 * @param {String} action
 * @param {*} args
 * @returns {Promise<*>}
 */
export async function storeQuery(action, args = null) {
    const win = getMainWindow();
    if (!win || win.isDestroyed()) {
        throw new Error('No renderer available');
    }

    const outcome = await requestRenderer(
        win.webContents,
        'webStoreRequest',
        'webStoreResponse',
        { action, args },
        30000
    );

    if (!outcome || !outcome.ok) {
        throw new Error(
            (outcome && outcome.error) || `Store request failed: ${action}`
        );
    }

    return outcome.value;
}

export const getAppByIdentityHash = (identityhash) =>
    storeQuery('getAppByIdentityHash', { identityhash });

export const getAppByLink = (linkReq) =>
    storeQuery('getAppByLink', linkReq);

export const getExistingLinks = (linkReq) =>
    storeQuery('getExistingLinks', linkReq);

export const addApp = (app) =>
    storeQuery('addApp', app);

export const newRequest = (payload) =>
    storeQuery('newRequest', payload);

export const getSafeAccount = (request) =>
    storeQuery('getSafeAccount', request);

export const getSafeAccountList = () =>
    storeQuery('getSafeAccountList');

export const getCurrentSafeAccount = () =>
    storeQuery('getCurrentSafeAccount');

export const getKeys = (request) =>
    storeQuery('getKeys', request);

export const selectAccount = (account) =>
    storeQuery('selectAccount', account);

export const translate = (key, params = null) =>
    storeQuery('translate', { key, params });
