import { contextBridge } from 'electron';
import { safeSend, safeInvoke, safeOn } from './lib/ipcWrapper.js';

contextBridge.exposeInMainWorld('electron', {
    // MISC
    openURL: async (target) => safeSend('openURL', target),
    notify: async (msg) => safeSend('notify', msg),
    resetTimer: async () => safeSend('resetTimer'),
    setLogoutTimeout: async (minutes) => safeSend('setLogoutTimeout', minutes),
    onTimeout: (func) => {
        safeOn('timeout', func);
    },
    onForceLogout: (func) => {
        safeOn('forceLogout', func);
    },
    onActivePopups: (func) => {
        safeOn('activePopups', func);
    },

    // Seed handling (main process keeps the seed for the session)
    seed: (args) => safeSend('seeding', args),
    clearSeed: async () => safeSend('clearSeed'),

    // Key/chain helpers executed in the main process
    blockchainRequest: (args) => safeInvoke('blockchainRequest', args),
    decryptAndSign: (args) => safeInvoke('decryptAndSign', args),
    derivePubkeys: (args) => safeInvoke('derivePubkeys', args),
    calculateFee: (args) => safeInvoke('calculateFee', args),
    getRequiredSignatures: (args) => safeInvoke('getRequiredSignatures', args),
    decryptAndCreateMemo: (args) => safeInvoke('decryptAndCreateMemo', args),

    // Logging
    log: (args) => safeSend('log', args),
    sendError: (args) => safeSend('sendError', args),

    // Backup and restore
    downloadBackup: (backupData) => safeSend('downloadBackup', backupData),

    // Local web server (runs in the main process)
    launchServer: (args) => safeInvoke('launchServer', args),
    closeServer: () => safeSend('closeServer'),
    fetchSSL: () => safeInvoke('fetchSSL'),
    getSafeStorageBackend: () => safeInvoke('getSafeStorageBackend'),
    onWebAuthRequest: (func) => {
        safeOn('webAuthRequest', func);
    },
    webAuthResponse: (args) => safeSend('webAuthResponse', args),
    onWebLinkRequest: (func) => {
        safeOn('webLinkRequest', func);
    },
    webLinkResponse: (args) => safeSend('webLinkResponse', args),
    onWebApiRequest: (func) => {
        safeOn('webApiRequest', func);
    },
    webApiResponse: (args) => safeSend('webApiResponse', args),

    // Listening for raw/totp deeplink triggers
    onRawDeepLink: (func) => {
        safeOn('rawdeeplink', func);
    },
    onDeepLink: (func) => {
        safeOn('deeplink', func);
    },

    // Creating popups for prompts and receipts
    createPopup: (popupData) => safeSend('createPopup', popupData),
    popupApproved: (id, func) => {
        safeOn(`popupApproved_${id}`, func);
    },
    popupRejected: (id, func) => {
        safeOn(`popupRejected_${id}`, func);
    },
    createReceipt: (receiptData) => safeSend('createReceipt', receiptData),
    createDoc: (docData) => safeSend('createDoc', docData),
});
