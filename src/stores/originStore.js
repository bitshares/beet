import { defineStore } from 'pinia';
import BeetDB from '../lib/BeetDB.js';

export const useOriginStore = defineStore('origin', {
    state: () => ({
        apps: []
    }),

    getters: {
        walletAccessibleDapps: (state) => (account_id, chain) => {
            return state.apps.filter(x => x.chain == chain && x.account_id == account_id);
        },
        getExistingLinks: (state) => (appName, origin, chain) => {
            return state.apps.filter((x) => {
                return x.appName == appName && x.origin == origin && chain == "ANY" || x.chain == chain
            })
        },
        getBeetApp: (state) => (request) => {
            let matchingApps = state.apps.filter((x) => {
                return x.identityhash == request.payload.identityhash
            })

            if (!matchingApps || !matchingApps.length) {
                return;
            }

            return matchingApps[0];
        }
    },

    actions: {
        loadApps() {
            return new Promise((resolve, reject) => {
                BeetDB.apps.toArray().then((apps) => {
                    this.apps = apps;
                    resolve();
                }).catch(() => {
                    reject();
                });
            });
        },

        newRequest(payload) {
            return new Promise((resolve, reject) => {
                BeetDB.apps.where('identityhash').equals(payload.identityhash).modify({
                    next_hash: payload.next_hash
                }).then(() => {
                    this.loadApps();
                    resolve();
                }).catch((e) => {
                    reject(e);
                });
            });
        },

        removeApp(payload) {
            return new Promise((resolve, reject) => {
                let db = BeetDB.apps;
                db.where("id").equals(payload).delete().then(() => {
                    this.loadApps();
                }).catch((err) => {
                    reject(err);
                });
            });
        },

        addApp(payload) {
            return new Promise((resolve, reject) => {
                let db = BeetDB.apps;
                db.where("identityhash").equals(payload.identityhash).toArray().then((res) => {
                    if (res.length == 0) {
                        db.add(payload).then((id) => {
                            payload.id = id;
                            this.apps.push(payload);
                            resolve(payload);
                        }).catch((err) => {
                            reject(err);
                        });
                    } else {
                        db.update(res[0].id, payload).then((id) => {
                            payload.id = id;
                            this.apps.forEach((item, i) => {
                                if (item.identityhash == payload.identityhash) {
                                    this.apps[i] = payload;
                                }
                            });
                            resolve(payload);
                        }).catch((err) => {
                            reject(err);
                        });
                    }
                }).catch((err) => {
                    reject(err);
                });
            });
        }
    }
});
