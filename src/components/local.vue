<script setup>
    import { Button } from "../components/ui/button";
    import { Card, CardContent } from "../components/ui/card";
    import { Progress } from "../components/ui/progress";
    import { useWalletStore } from "../stores/walletStore.js";
    const walletStore = useWalletStore();
    import { useAccountStore } from "../stores/accountStore.js";
    const accountStore = useAccountStore();
    import { useSettingsStore } from "../stores/settingsStore.js";
    const settingsStore = useSettingsStore();
    import { ref, computed, inject, watchEffect } from 'vue';
    import { useI18n } from 'vue-i18n';
    import { v4 as uuidv4 } from 'uuid';

    import AccountSelect from "./account-select";
    import Operations from "./blockchains/operations";
    import * as Actions from '../lib/Actions';

    import { blockchainRequest } from "../lib/blockchainRequestHelper.js";
    import { requestApi } from "../lib/webHandlers.js";

    const { t } = useI18n({ useScope: 'global' });
    const emitter = inject('emitter');

    let opPermissions = ref();
    let selectedRows = ref();
    let inProgress = ref(false);

    emitter.on('selectedRows', (data) => {
        selectedRows.value = data;
    })

    emitter.on('exitOperations', () => {
        opPermissions.value = null;
        selectedRows.value = null;
    })

    function goBack() {
        opPermissions.value = null;
        selectedRows.value = null;
    }

    let settingsRows = computed(() => { // last approved operation rows for this chain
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

    let supportsLocal = ref(false);
    watchEffect(async () => {
        let chain = accountStore.getChain;
        if (!chain) return;
        try {
            const response = await blockchainRequest({
                methods: ["supportsLocal"],
                chain: chain
            });
            supportsLocal.value = !!response.supportsLocal;
        } catch (error) {
            console.log(error);
            supportsLocal.value = false;
        }
    });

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

    function onChange(a) {
        const file = a[0].sourceFile;
        file.text().then(async (data) => {
            inProgress.value = true;

            let request;
            try {
                request = JSON.parse(data);
            } catch (error) {
                console.log(error);
                inProgress.value = false;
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
                inProgress.value = false;
                return;
            }

            let requestedChain = request.payload.chain;
            let chain = accountStore.getChain;
            if (!requestedChain || chain !== requestedChain) {
                console.log("Incoming uploaded request for wrong chain");
                window.electron.notify(t("common.local.promptFailure"));
                inProgress.value = false;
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
                console.log('Unsupported request type rejected')
                inProgress.value = false;
                return;
            }

            if (!settingsRows.value.includes(apiobj.type)) {
                console.log("Unauthorized beet operation")
                inProgress.value = false;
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
                    console.log(`Unauthorized use of local ${chain} blockchain operation`);              
                    inProgress.value = false;
                    return;
                }
                console.log("Authorized use of local json upload")
            }

            let account = accountStore.getCurrentSafeAccount();
            if (!account) {
                console.log('No account')
                inProgress.value = false;
                return;
            }

            let status;
            try {
                status = await requestApi(apiobj);
            } catch (error) {
                console.log(error || "No status")
                inProgress.value = false;
                return;
            }

            if (!status || !status.result || status.result.isError || status.result.canceled) {
                console.log("Issue occurred in approved prompt");
                inProgress.value = false;
                return;
            }

            window.electron.notify(t("common.local.promptSuccess"));
            inProgress.value = false;
        }).catch((error) => {
            inProgress.value = false;
            alert("An error ocurred reading the file :" + error.message);
        });
    }

</script>

<template>
    <div
        v-if="settingsRows"
        class="flex flex-col items-center w-full p-4"
    >
        <div class="w-full max-w-md space-y-3">
            <template v-if="supportsLocal">
                <AccountSelect />

                <Card v-if="!selectedRows">
                    <CardContent class="space-y-3 p-4">
                        <template v-if="!opPermissions">
                            <p class="text-sm">{{ t('common.opPermissions.title.local') }}</p>
                            <div class="flex flex-wrap gap-2">
                                <Button @click="setScope('Configure')">{{ t('common.opPermissions.yes') }}</Button>
                                <Button variant="outline" @click="setScope('AllowAll')">{{ t('common.opPermissions.no') }}</Button>
                            </div>
                        </template>
                        <template v-else-if="opPermissions == 'Configure' && !selectedRows">
                            <Operations />
                        </template>
                    </CardContent>
                </Card>

                <template v-if="opPermissions && settingsRows && selectedRows">
                    <Card>
                        <CardContent class="space-y-2 p-4">
                            <template v-if="!inProgress">
                                <h3 class="text-sm font-medium">{{ t('common.local.upload') }}</h3>
                                <p class="text-xs text-muted-foreground">{{ t('common.local.desc') }}</p>
                                <input
                                    type="file"
                                    accept="application/json"
                                    class="flex w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm file:border-0 file:bg-transparent file:text-sm file:font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                    @change="onChange($event)"
                                >
                            </template>
                            <template v-else>
                                <Progress indeterminate />
                                <h3 class="text-sm font-medium">{{ t('common.local.progress') }}</h3>
                            </template>
                        </CardContent>
                    </Card>
                </template>

                <div class="flex gap-2">
                    <Button
                        v-if="opPermissions && selectedRows"
                        variant="outline"
                        @click="goBack"
                    >
                        {{ t('common.local.back') }}
                    </Button>
                    <router-link
                        to="/dashboard"
                        replace
                        class="flex-1"
                    >
                        <Button variant="outline" class="w-full">
                            {{ t('common.local.exit') }}
                        </Button>
                    </router-link>
                </div>
            </template>
            <p v-else class="text-sm text-muted-foreground">
                {{ t('common.local.notSupported') }}
            </p>
        </div>
    </div>
</template>
