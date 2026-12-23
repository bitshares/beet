import { defineStore } from 'pinia';
import BeetDB from '../lib/BeetDB.js';

export const useWhitelistStore = defineStore('whitelist', {
    state: () => ({
        available: [],
        whitelist: {}
    }),

    actions: {
        loadWhitelist() {
            return new Promise((resolve, reject) => {
                BeetDB.whitelist.toArray().then((whitelist) => {
                    this.whitelist = whitelist;
                    resolve();
                }).catch(() => {
                    reject();
                });
            });
        },

        loadAvailable() {
            return new Promise((resolve, reject) => {
                BeetDB.whitelistable.toArray().then((whitelistable) => {
                    this.available = whitelistable;
                    resolve();
                }).catch(() => {
                    reject();
                });
            });
        },

        addWhitelist(payload) {
            return new Promise((resolve, reject) => {
                let db = BeetDB.whitelist;
                db.add(payload).then((id) => {
                    payload.id = id;
                    this.whitelist.push(payload);
                    resolve(payload);
                }).catch((err) => {
                    reject(err);
                });
            });
        }
    }
});
