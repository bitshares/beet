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
    import AccountSelect from "./account-select";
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
        if (!walletStore.isUnlocked || router.currentRoute.value.path != "/raw-link") {
            console.log("Wallet must be unlocked for raw deeplinks to work.");
            window.electron.notify(t("common.raw.promptFailure"));
            return;
        }

        window.electron.resetTimer();
        deepLinkInProgress.value = true;

        let response;
        try {
            response = await blockchainRequest({
                methods: ["getRawLink"],
                chain: accountStore.getChain,
                requestBody: args.request,
                allowedOperations: settingsRows.value || []
            });
        } catch (error) {
            console.log(error);
            deepLinkInProgress.value = false;
            window.electron.notify(t("common.raw.failed"));
            return;
        }

        if (!response || !response.getRawLink) {
            console.log("Raw deeplink was not processed");
            window.electron.notify(t("common.raw.failed"));
            deepLinkInProgress.value = false;
            return;
        }

        console.log(response.getRawLink);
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
