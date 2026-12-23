import { contextBridge } from 'electron';
import { safeSend, safeOn } from './lib/ipcWrapper.js';

contextBridge.exposeInMainWorld('electron', {
    getLocationSearch: () => window.location.search,
    sendError: async (errorData) => safeSend('sendError', errorData),
    resetTimer: async () => safeSend('resetTimer'),
    getReceipt: (id) => {
        safeSend(`get:receipt:${id}`);
    },
    onReceipt: (id, func) => {
        safeOn(`respond:receipt:${id}`, func);
    },
});
