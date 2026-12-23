<script setup>
    import { Button } from "../components/ui/button";
    import { Input } from "../components/ui/input";
    import { Select } from "../components/ui/select";
    import { Card, CardContent } from "../components/ui/card";
    import { useWalletStore } from "../stores/walletStore.js";
    const walletStore = useWalletStore();
    import { useAccountStore } from "../stores/accountStore.js";
    const accountStore = useAccountStore();
    import { watch, ref, computed, onMounted, inject } from "vue";
    import { useI18n } from 'vue-i18n';

    import ImportCloudPass from "./blockchains/bitshares/ImportCloudPass";
    import ImportBinFile from "./blockchains/bitshares/ImportBinFile";
    import ImportMemo from "./blockchains/bitshares/ImportMemo";
    import ImportKeys from "./blockchains/ImportKeys";
    import ImportAddressBased from "./blockchains/address/ImportAddressBased";
    import router from '../router/index.js';
    import { blockchains } from "../config/config.js";
    import { blockchainRequest } from "../lib/blockchainRequestHelper.js";
    import RendererLogger from "../lib/RendererLogger";

    const logger = new RendererLogger();
    const { t } = useI18n({ useScope: 'global' });
    const emitter = inject('emitter');

    let importMethod = ref(null);
    let walletname = ref("");
    let password = ref("");
    let step = ref(1);
    let stepMessage = ref(t('common.step_counter', {step_no: 1}));

    watch(step, async (newVal, oldVal) => {
        if (newVal !== oldVal) {
            stepMessage.value = t('common.step_counter', {step_no: newVal});
        }
    }, {immediate: true});

    let s1c = ref("");
    let selectedChain = ref(0);
    let selectedImport = ref(0);

    let accounts_to_import = ref(null);
    let import_accounts = ref(null);
    let enterPassword = ref(null);
    let confirmPassword = ref(null);

    emitter.on('accounts_to_import', response => {
        if (response) {
            accounts_to_import.value = response;
            step.value = 3;
        }
    });

    emitter.on('back', response => {
        step.value -= 1;
    });

    onMounted(() => {
        logger.debug("Account-Add wizard Mounted");
    });

    /*
     * Check if the user has a wallet already
     */
    let userHasWallet = computed(() => {
        let hasWallet;
        try {
            hasWallet = walletStore.getHasWallet;
        } catch (error) {
            console.log(error);
            return [];
        }
        return hasWallet;
    });

    /*
     * Array of supported blockchains for select menu
     */
    let chainList = computed(() => {
        return Object.values(blockchains).sort((a, b) => {
            if (!!a.testnet != !!b.testnet) {
                return a.testnet ? 1 : -1;
            }
            return a.name > b.name;
        });
    });

    /*
     * Array of supported blockchains for select menu
     */
    let createNewWallet = computed(() => {
        return !walletStore.isUnlocked;
    });

    /*
     * Array of chain import methods for select menu
     */
    let importOptions = ref([]);

    async function loadImportOptions(chain) {
        if (!chain) {
            importOptions.value = [];
            return;
        }
        try {
            const response = await blockchainRequest({
                methods: ["getImportOptions"],
                chain: chain
            });
            importOptions.value = response.getImportOptions || [];
        } catch (error) {
            console.log(error);
            importOptions.value = [];
        }
    }

    let selectedImportOptions = computed(() => {
        return importOptions.value;
    });

    let chainOptions = computed(() => {
        return chainList.value.map((chain) => {
            return {
                label: chain.testnet
                    ? `Testnet: ${chain.name} (${chain.identifier})`
                    : `${chain.name} (${chain.identifier})`,
                value: chain.identifier
            };
        });
    });

    let importSelectOptions = computed(() => {
        return selectedImportOptions.value.map((option) => {
            return {
                label: t(`common.${option.translate_key}`),
                value: option
            };
        });
    });

    /*
     * Reset selections if the selectedChain changes
     */
    watch(selectedChain, async (newVal, oldVal) => {
        if (newVal !== oldVal) {
            selectedImport.value = 0;
        }
        await loadImportOptions(newVal);
    }, {immediate: true});

    /*
     * Returns the selected import type
     */
    let selectedImportOption = computed(() => {
        if (!selectedChain.value || !selectedChain.value) {
            return null;
        }

        let useImport = !selectedImport.value || !selectedImport.value
            ? selectedImportOptions.value[0]
            : selectedImport.value;

        if (!useImport) {
            return null;
        }

        return selectedImportOptions.value.find(option => { return option.type == useImport.type; });
    });

    /*
     * Return add account wizard to step 1
     */
    function step1() {
        step.value = 1;
    }

    /*
     * Second step of account wizard
     */
    function step2() {

        if (userHasWallet.value == true && createNewWallet.value == false) { // add to logged in wallet
            console.log('adding to existing wallet')
            step.value = 2;
            let fetchedName;
            try {
                fetchedName = walletStore.getWalletName;
            } catch (error) {
                console.log(error);
                return;
            }
            walletname.value = fetchedName;
            return;
        }

        if (walletname.value.trim() == "") {
            window.electron.notify(t("common.empty_wallet_error"));
            s1c.value = "is-invalid";
            return;
        }

        let walletList = walletStore.getWalletList;
        if (walletList.map(wallet => wallet.name).includes(walletname.value.trim())) {
            window.electron.notify(t("common.duplicate_wallet_error"));
            s1c.value = "is-invalid";
            return;
        }

        walletname.value = walletname.value.trim();
        step.value = 2;
    }

    /*
     * Notify user of errors
     */
    function _handleError(err) {
        if (err == "invalid") {
            window.electron.notify(t("common.invalid_password"));
        } else if (err == "update_failed") {
            window.electron.notify(t("common.update_failed"));
        } else if (err === 'Account already exists') {
            window.electron.notify(t("common.account_already_added"));
        } else if (err.key) {
            window.electron.notify(t(`common.${err.key}`));
        } else {
            window.electron.notify(err.toString());
        }
    }

    /*
     * Final third step of add account wizard.
     */
    async function addAccounts() {
        if (!accounts_to_import.value) {
            window.electron.notify(t(`common.addAccount.none_selected`));
            return;
        }

        if (password.value == "") {
            window.electron.notify(t(`common.confirm_pass_error`));
            return;
        }

        if ((!userHasWallet.value || createNewWallet.value) && password.value !== confirmPassword.value) {
            window.electron.notify(t(`common.confirm_pass_error`));
            return;
        }

        for (let i in accounts_to_import.value) {
            let account = accounts_to_import.value[i];
            if (!userHasWallet.value || createNewWallet.value) {
                try {
                    await walletStore.saveWallet({
                        walletname: walletname.value,
                        password: password.value,
                        walletdata: account.account
                    });
                } catch (error) {
                    console.log(error);
                    _handleError(error);
                }
            } else {
                account.password = password.value;
                account.walletname = walletname.value;

                try {
                    await accountStore.addAccount(account);
                } catch (error) {
                    console.log(error);
                    _handleError(error);
                }
            }
        }

        router.replace("/");
    }
</script>

<template>
    <div class="flex flex-col items-center w-full p-4">
        <div class="w-full max-w-md space-y-3">
            <h4 class="text-lg font-semibold">
                {{ stepMessage }}
            </h4>

            <Card v-if="step == 1" id="step1">
                <CardContent class="space-y-3 p-4">
                    <template v-if="createNewWallet">
                        <p v-tooltip="t('common.tooltip_friendly_cta')" class="text-sm font-medium">
                            {{ t('common.friendly_cta') }} &#10068;
                        </p>
                        <Input
                            id="inputWallet"
                            v-model="walletname"
                            type="text"
                            :class="s1c"
                            :placeholder="t('common.walletname_placeholder')"
                            required
                            @focus="s1c = ''"
                        />
                    </template>

                    <p v-tooltip="t('common.tooltip_chain_cta')" class="text-sm font-medium">
                        {{ t('common.chain_cta') }} &#10068;
                    </p>
                    <Select
                        id="chain-select"
                        v-model="selectedChain"
                        :options="chainOptions"
                        :placeholder="t('common.select_chain')"
                    />

                    <template v-if="selectedImportOptions.length > 0">
                        <p class="text-sm font-medium">
                            {{ t('common.bts_importtype_cta') }}
                        </p>
                        <Select
                            id="import-select"
                            v-model="selectedImport"
                            :options="importSelectOptions"
                            :placeholder="t('common.import_placeholder')"
                        />
                    </template>

                    <div class="flex flex-wrap gap-2 pt-2">
                        <router-link :to="createNewWallet ? '/' : '/dashboard'" replace>
                            <Button variant="outline">
                                {{ t('common.cancel_btn') }}
                            </Button>
                        </router-link>

                        <template v-if="selectedImportOptions.length > 0">
                            <Button v-if="selectedImport != 0" type="submit" @click="step2">
                                {{ t('common.next_btn') }}
                            </Button>
                            <Button v-else disabled type="submit">
                                {{ t('common.next_btn') }}
                            </Button>
                        </template>
                        <template v-else>
                            <Button v-if="walletname !== '' && selectedChain !== 0" type="submit" @click="step2">
                                {{ t('common.next_btn') }}
                            </Button>
                            <Button v-else disabled type="submit">
                                {{ t('common.next_btn') }}
                            </Button>
                        </template>
                    </div>
                </CardContent>
            </Card>

            <Card v-else-if="step == 2" id="step2">
                <CardContent class="p-4">
                    <ImportAddressBased
                        v-if="selectedImportOption.type == 'address/ImportAddressBased'"
                        v-model="importMethod"
                        :chain="selectedChain"
                    />
                    <ImportAddressBased
                        v-else-if="selectedImportOption.type == 'ImportAddressBased'"
                        v-model="importMethod"
                        :chain="selectedChain"
                    />
                    <ImportKeys
                        v-else-if="selectedImportOption.type == 'ImportKeys'"
                        v-model="importMethod"
                        :chain="selectedChain"
                    />
                    <ImportCloudPass
                        v-else-if="selectedImportOption.type == 'bitshares/ImportCloudPass'"
                        v-model="importMethod"
                        :chain="selectedChain"
                    />
                    <ImportBinFile
                        v-else-if="selectedImportOption.type == 'bitshares/ImportBinFile'"
                        v-model="importMethod"
                        :chain="selectedChain"
                    />
                    <ImportMemo
                        v-else-if="selectedImportOption.type == 'bitshares/ImportMemo'"
                        v-model="importMethod"
                        :chain="selectedChain"
                    />
                    <div v-else>
                        {{ t('common.noImportOption') }}
                    </div>
                </CardContent>
            </Card>

            <Card v-else-if="step == 3" id="step3">
                <CardContent class="space-y-3 p-4">
                    <p v-tooltip="t('common.tooltip_password_cta')" class="text-sm font-medium">
                        <span v-if="createNewWallet">
                            {{ t('common.password_cta') }} &#10068;
                        </span>
                        <span v-else>
                            {{ t('common.unlock_with_password_cta') }} &#10068;
                        </span>
                    </p>
                    <Input
                        id="inputPass"
                        v-model="password"
                        type="password"
                        :placeholder="t('common.password_placeholder')"
                        required
                    />
                    <template v-if="createNewWallet">
                        <p class="text-sm font-medium">
                            {{ t('common.confirm_cta') }}
                        </p>
                        <Input
                            id="inputConfirmPass"
                            v-model="confirmPassword"
                            type="password"
                            :placeholder="t('common.confirm_placeholder')"
                            required
                        />
                    </template>

                    <Button type="submit" @click="addAccounts">
                        {{ t('common.next_btn') }}
                    </Button>
                </CardContent>
            </Card>
        </div>
    </div>
</template>
