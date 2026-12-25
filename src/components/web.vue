<script setup>
    import { Button } from "../components/ui/button";
    import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "../components/ui/card";
    import { Alert, AlertDescription } from "../components/ui/alert";
    import { Badge } from "../components/ui/badge";
    import { useWalletStore } from "../stores/walletStore.js";
    const walletStore = useWalletStore();
    import { useAccountStore } from "../stores/accountStore.js";
    const accountStore = useAccountStore();
    import { ref, computed, watch, onMounted } from 'vue';
    import { useI18n } from 'vue-i18n';
    import router from '../router/index.js';
    import BeetDB from '../lib/BeetDB.js';
    import { blockchainRequest } from '../lib/blockchainRequestHelper.js';
    import AccountSelect from "./account-select";

    const { t } = useI18n({ useScope: 'global' });

    let chain = computed(() => {
        return accountStore.getChain;
    });

    let compatibleChain = ref(false);
    let sslCert = ref();
    let serverOnline = ref(false);
    let inProgress = ref(false);
    let proceed = ref(false);

    const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

    async function lookupSSL() {
        let db = BeetDB.ssl_data;
        let ssl_data;
        try {
            ssl_data = await db.toArray();
        } catch (error) {
            console.log(error);
        }

        if (
            !ssl_data ||
            !ssl_data.length ||
            !ssl_data[0].timestamp ||
            ssl_data[0].timestamp < Date.now() - THIRTY_DAYS
        ) {
            let retrievedSSL;
            try {
                retrievedSSL = await window.electron.fetchSSL();
            } catch (error) {
                console.error(error);
            }

            if (retrievedSSL && retrievedSSL.key && retrievedSSL.cert) {
                const { key, cert } = retrievedSSL;
                const record = { key, cert, timestamp: Date.now() };
                if (!ssl_data || !ssl_data.length) {
                    await db.add(record);
                } else {
                    await db.update(ssl_data[0].id, record);
                }
                sslCert.value = record;
            }
        } else {
            sslCert.value = ssl_data[0];
        }
    }

    async function launchServer() {
        if (!walletStore.isUnlocked) {
            return;
        }
        inProgress.value = true;
        try {
            const launched = await window.electron.launchServer({
                cert: sslCert.value ? sslCert.value.cert : null,
                key: sslCert.value ? sslCert.value.key : null
            });
            serverOnline.value = launched || { http: false, https: false };
        } catch (error) {
            console.error(error);
            serverOnline.value = { http: false, https: false };
        } finally {
            inProgress.value = false;
        }
    }

    async function closeServer() {
        inProgress.value = true;
        try {
            await window.electron.closeServer();
        } catch (error) {
            console.error(error);
        } finally {
            serverOnline.value = false;
            inProgress.value = false;
        }
    }

    watch(proceed, (value) => {
        if (value && !serverOnline.value) {
            launchServer();
        }
    });

    onMounted(async () => {
        if (!walletStore.isUnlocked) {
            console.log('logging user out...');
            walletStore.logout();
            router.replace('/');
            return;
        }

        if (chain.value) {
            try {
                const response = await blockchainRequest({
                    methods: ['supportsWeb'],
                    chain: chain.value
                });
                compatibleChain.value = !!response.supportsWeb;
            } catch (error) {
                console.log(error);
                compatibleChain.value = false;
            }
            await lookupSSL();
        }
    });
</script>

<template>
    <div class="flex flex-col items-center w-full p-4">
        <div class="w-full max-w-md space-y-4">
            <Card>
                <CardHeader>
                    <CardTitle>{{ t('common.www.label') }}</CardTitle>
                    <CardDescription>{{ t('common.www.description') }}</CardDescription>
                </CardHeader>
                <CardContent class="space-y-3">
                    <Alert v-if="!compatibleChain">
                        <AlertDescription>{{ t('common.www.unsupported') }}</AlertDescription>
                    </Alert>

                    <template v-else>
                        <AccountSelect />

                        <p class="text-sm">
                            {{ t('common.www.chosen', { chain: chain }) }}
                        </p>

                        <template v-if="!proceed">
                            <div class="flex gap-2">
                                <Button
                                    variant="outline"
                                    class="flex-1"
                                    @click="proceed = true"
                                >
                                    {{ t('yes') }}
                                </Button>
                                <Button
                                    variant="outline"
                                    class="flex-1"
                                    @click="router.replace('/dashboard')"
                                >
                                    {{ t('no') }}
                                </Button>
                            </div>
                        </template>

                        <template v-else>
                            <Alert>
                                <AlertDescription>
                                    {{ sslCert ? t('common.www.ready') : t('common.www.prompt') }}
                                </AlertDescription>
                            </Alert>

                            <div class="flex flex-wrap gap-2">
                                <Badge :variant="serverOnline && serverOnline.http ? 'default' : 'secondary'">
                                    HTTP: {{ serverOnline && serverOnline.http ? t('common.www.yes') : t('common.www.no') }}
                                </Badge>
                                <Badge :variant="serverOnline && serverOnline.https ? 'default' : 'secondary'">
                                    HTTPS: {{ serverOnline && serverOnline.https ? t('common.www.yes') : t('common.www.no') }}
                                </Badge>
                            </div>

                            <Button
                                v-if="serverOnline && !inProgress"
                                variant="outline"
                                class="w-full"
                                @click="closeServer"
                            >
                                {{ t('common.www.exit') }}
                            </Button>
                            <Button
                                v-if="!serverOnline && !inProgress"
                                variant="outline"
                                class="w-full"
                                @click="launchServer"
                            >
                                {{ t('common.www.init') }}
                            </Button>
                            <Button
                                v-if="inProgress"
                                disabled
                                class="w-full"
                            >
                                {{ t('common.www.loading') }}
                            </Button>
                        </template>

                        <Button
                            variant="ghost"
                            class="w-full"
                            @click="router.replace('/dashboard')"
                        >
                            {{ t('common.back_btn') }}
                        </Button>
                    </template>
                </CardContent>
            </Card>
        </div>
    </div>
</template>
