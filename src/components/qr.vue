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
    import QRDrag from "./qr/Drag";
    import QRScan from "./qr/Scan";
    import QRUpload from "./qr/Upload";
    import * as Actions from '../lib/Actions';

    import { injectedCall } from '../lib/apiUtils.js';
    import { blockchainRequest } from "../lib/blockchainRequestHelper.js";
    import { requestApi } from "../lib/webHandlers.js";

    const { t } = useI18n({ useScope: 'global' });
    const emitter = inject('emitter');

    let opPermissions = ref();
    let qrInProgress = ref(false);
    let isValidQR = ref();

    emitter.on('detectedQR', async (data) => {
        qrInProgress.value = true;
        // check if valid operation in QR code
        let refChain = accountStore.getChain;

        let qrTX;
        try {
            const response = await blockchainRequest({
                methods: ["handleQR"],
                chain: refChain,
                contents: data
            });
            qrTX = response.handleQR;
        } catch (error) {
            console.log(error);
            window.electron.notify(t("common.qr.promptFailure"));
            qrInProgress.value = false;
            return;
        }

        if (!qrTX) {
            console.log("Couldn't process scanned QR code, sorry.")
            window.electron.notify(t("common.qr.promptFailure"));
            qrInProgress.value = false;
            return;
        }

        let authorizedUse = false;
        for (let i = 0; i < qrTX.operations.length; i++) {
            let operation = qrTX.operations[i];
            if (settingsRows.value && settingsRows.value.includes(operation[0])) {
                authorizedUse = true;
                break;
            }
        }

        if (!authorizedUse) {
            console.log(`Unauthorized QR use of ${refChain} blockchain operation`);
            window.electron.notify(t("common.qr.promptFailure"));
            qrInProgress.value = false;
            return;
        }

        isValidQR.value = true;
        console.log('Authorized use of QR codes');

        let apiobj = {
            type: Actions.INJECTED_CALL,
            id: await uuidv4(),
            payload: {
                origin: 'localhost',
                appName: 'qr',
                browser: qrChoice.value,
                params: qrTX.transaction,
                chain: refChain
            }
        }

        let status;
        try {
            status = await requestApi(apiobj);
        } catch (error) {
            console.log(error)
            window.electron.notify(t("common.qr.promptFailure"));
            qrInProgress.value = false;
            return;
        }

        if (!status || !status.result || status.result.isError || status.result.canceled) {
            console.log("Issue occurred in approved prompt");
            window.electron.notify(t("common.qr.promptFailure"));
            qrInProgress.value = false;
            return;
        }

        console.log(status);
        window.electron.notify(t("common.qr.prompt_success"));
        qrInProgress.value = false;
    });

    let qrChoice = ref();
    let selectedRows = ref();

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

    function undoQRChoice () {
        qrChoice.value = null;
    }
 
    function setChoice(choice) {
        qrChoice.value = choice;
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

    let supportsQR = ref(false);
    watchEffect(async () => {
        let chain = accountStore.getChain;
        if (!chain) return;
        try {
            const response = await blockchainRequest({
                methods: ["supportsQR"],
                chain: chain
            });
            supportsQR.value = !!response.supportsQR;
        } catch (error) {
            console.log(error);
            supportsQR.value = false;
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

</script>

<template>
    <div
        v-if="settingsRows"
        class="flex flex-col items-center w-full p-4"
    >
        <div class="w-full max-w-md space-y-3">
            <template v-if="supportsQR">
                <template v-if="qrInProgress">
                    <p class="text-sm">{{ t('common.qr.progress') }}</p>
                    <Progress indeterminate />
                </template>
                <template v-else>
                    <AccountSelect />

                    <Card v-if="!selectedRows">
                        <CardContent class="space-y-3 p-4">
                            <template v-if="!opPermissions">
                                <p class="text-sm">{{ t('common.opPermissions.title.qr') }}</p>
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
                </template>

                <template v-if="opPermissions && settingsRows && selectedRows">
                    <template v-if="qrChoice && qrChoice === 'Scan'">
                        <QRScan />
                        <Button variant="outline" class="w-full" @click="undoQRChoice()">
                            {{ t('common.qr.back') }}
                        </Button>
                    </template>
                    <template v-else-if="qrChoice && qrChoice === 'Drag'">
                        <QRDrag />
                        <Button variant="outline" class="w-full" @click="undoQRChoice()">
                            {{ t('common.qr.back') }}
                        </Button>
                    </template>
                    <template v-else-if="qrChoice && qrChoice === 'Upload'">
                        <QRUpload />
                        <Button variant="outline" class="w-full" @click="undoQRChoice()">
                            {{ t('common.qr.back') }}
                        </Button>
                    </template>
                    <template v-else>
                        <p class="text-sm">{{ t('common.qr.main.title') }}</p>
                        <div class="flex flex-col gap-2">
                            <Button @click="setChoice('Drag')">{{ t('common.qr.main.drag') }}</Button>
                            <Button @click="setChoice('Scan')">{{ t('common.qr.main.scan') }}</Button>
                            <Button @click="setChoice('Upload')">{{ t('common.qr.main.upload') }}</Button>
                        </div>
                    </template>
                </template>

                <div class="flex gap-2">
                    <Button
                        v-if="opPermissions && selectedRows"
                        variant="outline"
                        @click="goBack"
                    >
                        {{ t('common.qr.back') }}
                    </Button>
                    <router-link
                        to="/dashboard"
                        replace
                        class="flex-1"
                    >
                        <Button variant="outline" class="w-full">
                            {{ t('common.qr.exit') }}
                        </Button>
                    </router-link>
                </div>
            </template>
            <p v-else class="text-sm text-muted-foreground">
                {{ t('common.qr.notSupported') }}
            </p>
        </div>
    </div>
</template>
