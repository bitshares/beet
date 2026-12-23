<script setup>
    import { Button } from "../components/ui/button";
    import { Card, CardContent } from "../components/ui/card";
    import { Badge } from "../components/ui/badge";
    import { Input } from "../components/ui/input";
    import { Alert, AlertDescription } from "../components/ui/alert";
    import { Skeleton } from "../components/ui/skeleton";
    import { useWalletStore } from "../stores/walletStore.js";
    const walletStore = useWalletStore();
    import { useAccountStore } from "../stores/accountStore.js";
    const accountStore = useAccountStore();
    import { useSettingsStore } from "../stores/settingsStore.js";
    const settingsStore = useSettingsStore();
    import { onMounted, watchEffect, watch, ref, computed, inject } from 'vue';
    import { useI18n } from 'vue-i18n';

    import { decryptTOTP } from "../lib/totp-crypto.js";

    import { blockchainRequest } from "../lib/blockchainRequestHelper.js";
    import { requestApi } from "../lib/webHandlers.js";
    import AccountSelect from "./account-select";
    import * as Actions from '../lib/Actions';
    import router from '../router/index.js';


    import Operations from "./blockchains/operations";

    const { t } = useI18n({ useScope: 'global' });
    const emitter = inject('emitter');

    let settingsRows = computed(() => { // last approved TOTP rows for this chain
        if (!walletStore.isUnlocked) {
            return;
        }

        let chain = accountStore.getChain
        let rememberedRows = settingsStore.getChainPermissions(chain);
        if (!rememberedRows || !rememberedRows.length) {
            return [];
        }

        return rememberedRows;
    });
    
    let supportsTOTP = ref(false);
    watchEffect(async () => {
        let chain = accountStore.getChain;
        if (!chain) return;
        try {
            const response = await blockchainRequest({
                methods: ["supportsTOTP"],
                chain: chain
            });
            supportsTOTP.value = !!response.supportsTOTP;
        } catch (error) {
            console.log(error);
            supportsTOTP.value = false;
        }
    });

    let selectedRows = ref();
    emitter.on('selectedRows', (data) => {
        selectedRows.value = data;
    })

    let opPermissions = ref();
    async function setScope(newValue) {
        opPermissions.value = newValue;
        if (newValue === 'AllowAll') {
            selectedRows.value = true;
            let chain = accountStore.getChain;
            let types = [];
            try {
                const response = await blockchainRequest({
                    methods: ["getOperationTypes"],
                    chain: chain
                });
                types = response.getOperationTypes || [];
            } catch (error) {
                console.log(error);
            }
            settingsStore.setChainPermissions({
                chain: chain,
                rows: types.map(type => type.id)
            });
        }
    }
    emitter.on('exitOperations', () => {
        opPermissions.value = null;
        selectedRows.value = null;
    })

    async function copyCode() {
        try {
            await navigator.clipboard.writeText(currentCode.value);
        } catch (error) {
            console.log(error);
        }
    }

    function goBack() {
        opPermissions.value = null;
        selectedRows.value = null;
        //
        timestamp.value = null;
        newCodeRequested.value = null;
        timeLimit.value = null;
        progress.value = 0;
    }

    let timestamp = ref();
    let newCodeRequested = ref(false);
    function requestCode() {
        newCodeRequested.value = true;
        timestamp.value = new Date();
    }
 
    let timeLimit = ref();
    function setTime(time) {
        timeLimit.value = time;
    }

    let progress = ref(0);
    watchEffect(() => {
        setInterval(
            () => {
                if (!timestamp.value) {
                    return;
                } else if (progress.value >= timeLimit.value) {
                    progress.value = 0;
                    newCodeRequested.value = false;
                    timestamp.value = null;
                } else {
                    let currentTimestamp = new Date();
                    var seconds = (currentTimestamp.getTime() - timestamp.value.getTime()) / 1000;
                    progress.value = seconds;
                }
            },
            1000
        );
    });

    let currentCode = ref();
    let copyContents = ref();
    watchEffect(async () => {
        if (timestamp && timestamp.value) {
            let code;
            try {
                const response = await blockchainRequest({
                    methods: ["totpCode"],
                    chain: accountStore.getChain,
                    timestamp: timestamp.value.getTime()
                });
                code = response.totpCode;
            } catch (error) {
                console.log(error);
                return;
            }
            currentCode.value = code;
            copyContents.value = {text: code, success: () => {console.log('copied code')}};
        }
    });

    let deepLinkInProgress = ref(false);
    window.electron.onDeepLink(async (args) => {
        /**
         * Deeplink
         */
        if (!walletStore.isUnlocked || router.currentRoute.value.path != "/totp") {
            console.log("Wallet must be unlocked for deeplinks to work.");
            window.electron.notify(t("common.totp.promptFailure"));
            return;
        }

        deepLinkInProgress.value = true;
        if (!currentCode.value) {
            console.log('No auth key')
            deepLinkInProgress.value = false;
            return;
        }

        let processedRequest;
        try {
            processedRequest = decodeURIComponent(args.request);
        } catch (error) {
            console.log('Processing request failed')
            deepLinkInProgress.value = false;
            return;
        }
        
        let decryptedData;
        try {
            decryptedData = decryptTOTP(processedRequest, currentCode.value);
        } catch (error) {
            console.log(error);
            deepLinkInProgress.value = false;
            return;
        }

        let request;
        try {
            request = JSON.parse(decryptedData);
        } catch (error) {
            console.log(error);
            deepLinkInProgress.value = false;
            return;
        }

        if (
            !request
            || !request.id
            || !request.payload
            || !request.payload.chain
            || !request.payload.method
            || request.payload.method === Actions.INJECTED_CALL && !request.payload.params
        ) {
            console.log('invalid request format')
            deepLinkInProgress.value = false;
            return;
        }
        
        let requestedChain = args.chain || request.payload.chain;
        let chain = accountStore.getChain;
        if (!requestedChain || chain !== requestedChain) {
            console.log("Incoming deeplink request for wrong chain");
            window.electron.notify(t("common.totp.failed"));
            deepLinkInProgress.value = false;
            return;
        }

        if (!Object.keys(Actions).map(key => Actions[key]).includes(request.payload.method)) {
            console.log("Unsupported request type rejected");
            return;
        }

        let blockchainActions = [
            Actions.TRANSFER,
            Actions.VOTE_FOR,
            Actions.INJECTED_CALL
        ];

        let apiobj = {
            id: request.id,
            type: request.payload.method,
            payload: request.payload
        };

        if (!blockchainActions.includes(apiobj.type)) {
            console.log({
                msg: "Unsupported request type rejected",
                apiobj
            })
            deepLinkInProgress.value = false;
            return;
        }

        if (!settingsRows.value.includes(apiobj.type)) {
            console.log("Unauthorized beet operation")
            deepLinkInProgress.value = false;
            return;
        }

        if (apiobj.type === Actions.INJECTED_CALL) {
            let operations = [];
            try {
                const parsed = await blockchainRequest({
                    methods: ["getOperations"],
                    chain: chain,
                    params: request.payload.params
                });
                operations = parsed.getOperations || [];
            } catch (error) {
                console.log(error)
            }

            let authorizedUse = false;
            for (let i = 0; i < operations.length; i++) {
                let operation = operations[i];
                if (settingsRows.value && settingsRows.value.includes(operation[0])) {
                    authorizedUse = true;
                    break;
                }
            }

            if (!authorizedUse) {
                console.log(`Unauthorized use of deeplinked ${chain} blockchain operation`);              
                deepLinkInProgress.value = false;
                return;
            }
            console.log("Authorized use of deeplinks")
        }

        let account = accountStore.getCurrentSafeAccount();
        if (!account) {
            console.log('No account')
            deepLinkInProgress.value = false;
            return;
        }

        let status;
        try {
            status = await requestApi(apiobj);
        } catch (error) {
            console.log({error: error || "No status"});
            deepLinkInProgress.value = false;
            return;
        }

        if (!status || !status.result || status.result.isError || status.result.canceled) {
            console.log("Issue occurred in approved prompt");
            deepLinkInProgress.value = false;
            return;
        }

        console.log(status);
        deepLinkInProgress.value = false;
    })
</script>

<template>
    <div v-if="settingsRows" class="flex flex-col items-center w-full p-4">
        <div class="w-full max-w-md space-y-3">
            <template v-if="supportsTOTP">
                <AccountSelect />

                <template v-if="deepLinkInProgress">
                    <p class="text-sm">{{ t('common.totp.inProgress') }}</p>
                    <Card>
                        <CardContent class="p-3">
                            <Skeleton class="h-4 w-full" />
                        </CardContent>
                    </Card>
                </template>

                <template v-else>
                    <p class="text-sm">{{ t('common.totp.label') }}</p>
                    <p class="text-xs text-muted-foreground">{{ t('common.totp.desc') }}</p>
                    <Card>
                        <CardContent class="space-y-3 p-4">
                            <template v-if="!opPermissions">
                                <p class="text-sm">{{ t('common.opPermissions.title.totp') }}</p>
                                <div class="flex flex-wrap gap-2">
                                    <Button @click="setScope('Configure')">{{ t('common.opPermissions.yes') }}</Button>
                                    <Button variant="outline" @click="setScope('AllowAll')">{{ t('common.opPermissions.no') }}</Button>
                                </div>
                            </template>
                            <template v-else-if="opPermissions == 'Configure' && !selectedRows">
                                <Operations />
                            </template>

                            <template v-if="opPermissions && settingsRows && selectedRows">
                                <div class="flex flex-wrap items-center gap-2">
                                    <Badge variant="secondary">
                                        {{ settingsRows ? settingsRows.length : 0 }} {{ t('common.totp.chosen') }}
                                    </Badge>
                                    <Badge v-if="settingsRows && settingsRows.length && newCodeRequested" variant="outline">
                                        {{ t('common.totp.time') }}: {{ timeLimit - progress.toFixed(0) }}s
                                    </Badge>
                                </div>

                                <div v-if="!newCodeRequested && settingsRows && settingsRows.length > 0 && !timeLimit" class="flex flex-wrap gap-2">
                                    <Button size="sm" @click="setTime(60)">60s</Button>
                                    <Button size="sm" @click="setTime(180)">3m</Button>
                                    <Button size="sm" @click="setTime(600)">10m</Button>
                                </div>

                                <Button v-if="!newCodeRequested && settingsRows && settingsRows.length > 0 && timeLimit" @click="requestCode">
                                    {{ t('common.totp.request') }}
                                </Button>

                                <div v-if="currentCode && newCodeRequested" class="flex items-center gap-2">
                                    <Input v-model="currentCode" readonly class="font-mono" />
                                    <Button variant="outline" size="sm" @click="copyCode">
                                        {{ t('common.popup.copy') }}
                                    </Button>
                                </div>

                                <Alert v-if="currentCode && newCodeRequested">
                                    <AlertDescription>{{ t('common.totp.warning') }}</AlertDescription>
                                </Alert>
                            </template>
                        </CardContent>
                    </Card>
                </template>

                <div class="flex gap-2">
                    <Button v-if="opPermissions && selectedRows" variant="outline" @click="goBack">
                        {{ t('common.qr.back') }}
                    </Button>
                    <router-link to="/dashboard" replace class="flex-1">
                        <Button variant="outline" class="w-full">{{ t('common.totp.exit') }}</Button>
                    </router-link>
                </div>
            </template>
            <p v-else class="text-sm text-muted-foreground">
                {{ t('common.totp.notSupported') }}
            </p>
        </div>
    </div>
</template>
