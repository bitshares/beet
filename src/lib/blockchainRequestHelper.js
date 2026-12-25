/**
 * Renderer helper for main-process blockchain access.
 *
 * Adds the user's selected node for the chain (if any) to the request so the
 * main process connects to the same endpoint the UI is showing.
 */

import { pinia } from '../stores/index.js';
import { useSettingsStore } from '../stores/settingsStore.js';

/**
 * Send a blockchain request to the main process.
 *
 * @param {Object} args - Request arguments.
 * @param {string[]} args.methods - Chain methods to execute.
 * @param {string} args.chain - Blockchain identifier.
 * @returns {Promise<Object>} Map of method name to result.
 */
export async function blockchainRequest(args) {
    let node = null;
    try {
        const selected = useSettingsStore(pinia).getNode;
        node = selected ? selected[args.chain] : null;
    } catch (error) {
        console.log(error);
    }

    return window.electron.blockchainRequest({ ...args, node });
}
