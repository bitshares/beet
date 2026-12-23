<script setup>
    import { Button } from "../components/ui/button";
    import { Card, CardContent } from "../components/ui/card";
    import { Badge } from "../components/ui/badge";
    import { Progress } from "../components/ui/progress";
    import { useWalletStore } from "../stores/walletStore.js";
    const walletStore = useWalletStore();
    import { useAccountStore } from "../stores/accountStore.js";
    const accountStore = useAccountStore();
    import { useSettingsStore } from "../stores/settingsStore.js";
    const settingsStore = useSettingsStore();
    import { ref, computed, inject, watchEffect } from 'vue';
    import { useI18n } from "vue-i18n";

    import { blockchainRequest } from "../lib/blockchainRequestHelper.js";
    import { requestApi } from "../lib/webHandlers.js";
    import AccountSelect from "./account-select";
    import * as Actions from "../lib/Actions";
    import router from "../router/index.js";


    import Operations from "./blockchains/operations";

    const { t } = useI18n({ useScope: "global" });
    const emitter = inject("emitter");

    let settingsRows = computed(() => {
        // last approved TOTP rows for this chain
        if (!walletStore.isUnlocked) {
            return;
        }

        let chain = accountStore.getChain;
        let rememberedRows =
            settingsStore.getChainPermissions(chain);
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
    emitter.on("selectedRows", (data) => {
        selectedRows.value = data;
    });

    let opPermissions = ref();
    async function setScope(newValue) {
        opPermissions.value = newValue;
        if (newValue === "AllowAll") {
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
                rows: types.map((type) => type.id),
            });
        }
    }
    emitter.on("exitOperations", () => {
        opPermissions.value = null;
        selectedRows.value = null;
    });

    function goBack() {
        opPermissions.value = null;
        selectedRows.value = null;
    }

    let deepLinkInProgress = ref(false);
    window.electron.onRawDeepLink(async (args) => {
        /**
         * Raw Deeplink
         */
        if (
            !walletStore.isUnlocked ||
            router.currentRoute.value.path != "/raw-link"
        ) {
            console.log("Wallet must be unlocked for raw deeplinks to work.");
            window.electron.notify(t("common.raw.promptFailure"));
            return;
        }

        deepLinkInProgress.value = true;

        let processedRequest;
        try {
            processedRequest = decodeURIComponent(args.request);
        } catch (error) {
            console.log("Processing request failed");
            deepLinkInProgress.value = false;
            return;
        }

        let request;
        try {
            request = JSON.parse(processedRequest);
        } catch (error) {
            console.log(error);
            deepLinkInProgress.value = false;
            return;
        }

        if (
            !request ||
            !request.id ||
            !request.payload ||
            !request.payload.chain ||
            !request.payload.method ||
            (request.payload.method === Actions.INJECTED_CALL &&
                !request.payload.params)
        ) {
            console.log("invalid request format");
            deepLinkInProgress.value = false;
            return;
        }

        let requestedChain = args.chain || request.payload.chain;
        let chain = accountStore.getChain;
        if (!requestedChain || chain !== requestedChain) {
            console.log("Incoming deeplink request for wrong chain");
            window.electron.notify(t("common.raw.failed"));
            deepLinkInProgress.value = false;
            return;
        }

        if (
            !Object.keys(Actions)
                .map((key) => Actions[key])
                .includes(request.payload.method)
        ) {
            console.log("Unsupported request type rejected");
            return;
        }

        let blockchainActions = [
            Actions.TRANSFER,
            Actions.VOTE_FOR,
            Actions.INJECTED_CALL,
        ];

        let apiobj = {
            id: request.id,
            type: request.payload.method,
            payload: request.payload,
        };

        if (!blockchainActions.includes(apiobj.type)) {
            console.log("Unsupported request type rejected");
            deepLinkInProgress.value = false;
            return;
        }

        if (settingsRows.value && !settingsRows.value.includes(apiobj.type)) {
            console.log("Unauthorized beet operation");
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
                console.log(error);
            }

            let authorizedUse = false;
            for (let i = 0; i < operations.length; i++) {
                let operation = operations[i];
                if (
                    settingsRows.value &&
                    settingsRows.value.includes(operation[0])
                ) {
                    authorizedUse = true;
                    break;
                }
            }

            if (!authorizedUse) {
                console.log(
                    `Unauthorized use of raw deeplinked ${chain} blockchain operation`
                );
                deepLinkInProgress.value = false;
                return;
            }
        //console.log("Authorized use of raw deeplinks")
        }

        let account = accountStore.getCurrentSafeAccount();
        if (!account) {
            console.log("No account");
            deepLinkInProgress.value = false;
            return;
        }

        let status;
        try {
            status = await requestApi(apiobj);
        } catch (error) {
            console.log(error || "No status");
            deepLinkInProgress.value = false;
            return;
        }

        if (
            !status ||
            !status.result ||
            status.result.isError ||
            status.result.canceled
        ) {
            console.log("Issue occurred in approved prompt");
            deepLinkInProgress.value = false;
            return;
        }

        console.log(status);
        deepLinkInProgress.value = false;
    });
</script>

<template>
    <div
        v-if="settingsRows"
        class="flex flex-col items-center w-full p-4"
    >
        <div class="w-full max-w-md space-y-3">
            <template v-if="supportsTOTP">
                <AccountSelect />

                <template v-if="deepLinkInProgress">
                    <p class="text-sm">{{ t("common.totp.inProgress") }}</p>
                    <Card>
                        <CardContent class="p-3">
                            <Progress indeterminate />
                        </CardContent>
                    </Card>
                </template>

                <template v-else>
                    <p class="text-sm">{{ t("common.raw.label") }}</p>
                    <p class="text-xs text-muted-foreground">{{ t("common.raw.desc") }}</p>
                    <Card>
                        <CardContent class="space-y-3 p-4">
                            <template v-if="!opPermissions">
                                <p class="text-sm">{{ t("common.opPermissions.title.rawLink") }}</p>
                                <div class="flex flex-wrap gap-2">
                                    <Button @click="setScope('Configure')">{{ t("common.opPermissions.yes") }}</Button>
                                    <Button variant="outline" @click="setScope('AllowAll')">{{ t("common.opPermissions.no") }}</Button>
                                </div>
                            </template>
                            <template v-else-if="opPermissions == 'Configure' && !selectedRows">
                                <Operations />
                            </template>

                            <template v-if="opPermissions && settingsRows && selectedRows">
                                <div class="flex flex-wrap items-center gap-2">
                                    <Badge variant="secondary">
                                        {{ settingsRows ? settingsRows.length : 0 }}
                                        {{ t("common.totp.chosen") }}
                                    </Badge>
                                    <Badge variant="outline">
                                        {{ t('common.raw.ready') }}
                                    </Badge>
                                </div>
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
                        {{ t("common.qr.back") }}
                    </Button>
                    <router-link
                        to="/dashboard"
                        replace
                        class="flex-1"
                    >
                        <Button variant="outline" class="w-full">
                            {{ t('common.raw.exit') }}
                        </Button>
                    </router-link>
                </div>
            </template>
            <p v-else class="text-sm text-muted-foreground">
                {{ t("common.totp.notSupported") }}
            </p>
        </div>
    </div>
</template>
