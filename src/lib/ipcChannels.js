/**
 * IPC Channel Allowlists
 *
 * Static lists of valid channel names for each IPC direction.
 * Dynamic channels use regex patterns for ID-based channels.
 *
 * IMPORTANT: These lists must be kept in sync with the preload scripts.
 * If a new IPC channel is added to preload.js or preloadModal.js,
 * it must also be added here.
 */

// Channels that the renderer sends via ipcRenderer.send()
export const SEND_CHANNELS = Object.freeze([
    'openURL',
    'notify',
    'resetTimer',
    'setLogoutTimeout',
    'seeding',
    'clearSeed',
    'createPopup',
    'createReceipt',
    'createDoc',
    'sendError',
    'downloadBackup',
    'clickedAllow',
    'clickedDeny',
    'modalError',
    'log',
    'closeServer',
    'webAuthResponse',
    'webLinkResponse',
    'webApiResponse',
]);

// Channels that the renderer calls via ipcRenderer.invoke()
export const INVOKE_CHANNELS = Object.freeze([
    'derivePubkeys',
    'calculateFee',
    'getRequiredSignatures',
    'decryptAndCreateMemo',
    'launchServer',
    'fetchSSL',
    'getSafeStorageBackend',
    'blockchainRequest',
    'decryptAndSign',
    'readDoc',
    'readManifest',
]);

// Channels that the renderer listens to via ipcRenderer.on()
export const LISTEN_CHANNELS = Object.freeze([
    'resetTimer',
    'timeout',
    'forceLogout',
    'rawdeeplink',
    'deeplink',
    'webAuthRequest',
    'webLinkRequest',
    'webApiRequest',
    'activePopups',
]);

// Dynamic channels (contain user-generated UUIDs)
// These are validated via regex patterns
const UUID_PATTERN = '[a-f0-9\\-]{36}';

export const DYNAMIC_SEND_PATTERNS = Object.freeze([
    new RegExp(`^get:prompt:${UUID_PATTERN}$`),
    new RegExp(`^get:receipt:${UUID_PATTERN}$`),
    new RegExp(`^get:error:${UUID_PATTERN}$`),
]);

export const DYNAMIC_LISTEN_PATTERNS = Object.freeze([
    new RegExp(`^popupApproved_${UUID_PATTERN}$`),
    new RegExp(`^popupRejected_${UUID_PATTERN}$`),
    new RegExp(`^respond:prompt:${UUID_PATTERN}$`),
    new RegExp(`^respond:receipt:${UUID_PATTERN}$`),
    new RegExp(`^respond:error:${UUID_PATTERN}$`),
]);
