/**
 * Main-process runtime bridge.
 *
 * `background.js` owns the Electron windows, the session seed and the modal
 * helpers. This module exposes those capabilities to main-process modules
 * (`inject.js`, `mainApi.js`, `BeetServer.js`) without circular imports, so
 * approval prompts, receipts and key decryption happen entirely in main.
 */

import aes from 'crypto-js/aes.js';
import ENC from 'crypto-js/enc-utf8.js';

let runtime = {};

/**
 * Register the runtime capabilities provided by background.js.
 * @param {Object} impl
 */
export function setMainRuntime(impl) {
    runtime = impl || {};
}

export function getMainWindow() {
    return typeof runtime.getMainWindow === 'function'
        ? runtime.getMainWindow()
        : null;
}

export function getBlockchain(chain, node = null) {
    if (typeof runtime.getBlockchain !== 'function') {
        throw new Error('Main runtime not initialized');
    }
    return runtime.getBlockchain(chain, node);
}

export function isUnlocked() {
    return typeof runtime.isUnlocked === 'function' && runtime.isUnlocked();
}

export function getSeed() {
    return typeof runtime.getSeed === 'function' ? runtime.getSeed() : null;
}

export function decryptKey(encryptedKey) {
    const seed = getSeed();
    if (!seed || !encryptedKey) return null;
    try {
        return aes.decrypt(encryptedKey, seed).toString(ENC);
    } catch (error) {
        console.log(error);
        return null;
    }
}

export function notifyUser(message) {
    if (typeof runtime.notify === 'function') {
        runtime.notify(message);
    }
}

export function resetInactivity() {
    if (typeof runtime.resetTimeout === 'function') {
        runtime.resetTimeout();
    }
}

/**
 * Show an approval modal and await the user's decision, entirely in main.
 *
 * `createModal` sends approval results to `modalRequests[id].event.sender`.
 * Supplying a fake event lets the main process receive that decision directly
 * without routing it through the renderer's IPC listeners.
 *
 * @param {Object} popupData - Modal payload including `request.id` and `request.type`.
 * @returns {Promise<Object>} The approval argument (`{ id, result }`).
 */
export function promptApproval(popupData) {
    return new Promise((resolve, reject) => {
        if (typeof runtime.createModal !== 'function') {
            return reject(new Error('Modal launcher not initialized'));
        }
        const id = popupData && popupData.request && popupData.request.id;
        if (!id) {
            return reject(new Error('Missing popup request id'));
        }

        const approveChannel = `popupApproved_${id}`;
        const rejectChannel = `popupRejected_${id}`;
        let settled = false;

        const onApprove = (arg) => {
            if (settled) return;
            settled = true;
            resolve(arg);
        };
        const onReject = (arg) => {
            if (settled) return;
            settled = true;
            reject(arg);
        };

        const modalEvent = {
            sender: {
                send: (channel, arg) => {
                    if (channel === approveChannel) onApprove(arg);
                    else if (channel === rejectChannel) onReject(arg);
                }
            }
        };

        Promise.resolve()
            .then(() => runtime.createModal(popupData, modalEvent))
            .catch((error) => {
                if (!settled) {
                    settled = true;
                    reject(error);
                }
            });
    });
}

/**
 * Show a receipt window from the main process.
 * @param {Object} arg
 */
export async function showReceipt(arg) {
    if (typeof runtime.createReceipt !== 'function') return;
    const win = getMainWindow();
    await runtime.createReceipt(arg, {
        sender: win ? win.webContents : null
    });
}
