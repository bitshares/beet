<script setup>
    import { Card, CardContent } from "./ui/card";
    import { Select } from "./ui/select";
    import { useAccountStore } from "../stores/accountStore.js";
    const accountStore = useAccountStore();
    import { watch, ref, computed } from "vue";
    import { useI18n } from 'vue-i18n';
    import {formatChain, formatAccount} from "../lib/formatter";
    const { t } = useI18n({ useScope: 'global' });

    let chosenAccount = ref(accountStore.getCurrentIndex);
    let selectedAccount = ref()

    /*
     * Retrieve the list of accounts for allocation to prop
     */
    let accounts = computed(() => {
        let accountList;
        try {
            accountList = accountStore.getSafeAccountList;
        } catch (error) {
            console.log(error);
            return [];
        }
        return accountList;
    });

    /*
     * Creating the select items
     * @returns {Array}
     */
    let accountOptions = computed(() => {
        let accountList;
        try {
            accountList = accountStore.getSafeAccountList;
        } catch (error) {
            console.log(error);
            return [];
        }

        let options = accountList.map((account, i) => {
            return {
                label: !account.accountID && account.trackId == 0
                    ? 'cta' // TODO: Replace
                    : `${formatChain(account.chain)}: ${formatAccount(account)}`,
                value: i
            };
        });

        return options;
    });

    /*
     * User selected from the account drop down menu
     */
    watch(chosenAccount, async (newVal, oldVal) => {
        if (newVal !== -1) {
            selectedAccount.value = accounts.value[newVal];
            accountStore.selectAccount({chain: accounts.value[newVal].chain, accountID: accounts.value[newVal].accountID}
            );
        }
    }, {immediate: true});
</script>

<template>
    <div class="p-2">
        <Card>
            <CardContent class="p-2">
                <Select
                    v-if="accountOptions.length"
                    id="account_select"
                    v-model="chosenAccount"
                    :options="accountOptions"
                    :placeholder="t('common.account')"
                />
            </CardContent>
        </Card>
    </div>
</template>
