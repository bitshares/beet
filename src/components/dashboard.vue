<script setup>
    import { useWalletStore } from "../stores/walletStore.js";
    const walletStore = useWalletStore();
    import { useAccountStore } from "../stores/accountStore.js";
    const accountStore = useAccountStore();
    import { computed, inject, onMounted, watch, ref } from "vue";

    import Balances from "./balances";
    import AccountDetails from "./account-details";
    import AccountSelect from "./account-select";
    import { blockchainRequest } from '../lib/blockchainRequestHelper.js';

    const emitter = inject('emitter');

    let selectedAccount = computed(() => {
        if (!walletStore.isUnlocked) {
            return;
        }
        return accountStore.getCurrentSafeAccount()
    })

    let explorer = ref('');
    let accessType = ref('');
    let balances = ref([]);
    let isConnected = ref(false);
    let isConnecting = ref(false);
    let fetchQty = ref(1);

    /**
     * Fetch explorer link, access type and balances from the main process.
     * @param {Object} account
     */
    async function lookupBlockchain(account) {
        isConnecting.value = true;
        isConnected.value = false;
        balances.value = [];

        try {
            const response = await blockchainRequest({
                methods: ['getExplorer', 'getAccessType', 'getBalances'],
                chain: account.chain,
                account: account,
                accountname: account.accountName
            });

            if (response) {
                if (response.getExplorer !== undefined) {
                    explorer.value = response.getExplorer;
                }
                if (response.getAccessType !== undefined) {
                    accessType.value = response.getAccessType;
                }
                if (response.getBalances) {
                    balances.value = response.getBalances;
                    isConnected.value = true;
                }
            }
        } catch (error) {
            console.log(error);
            isConnected.value = false;
        } finally {
            isConnecting.value = false;
        }
    }

    watch([selectedAccount, fetchQty], async ([account]) => {
        if (!account) {
            return;
        }
        await lookupBlockchain(account);
    }, { immediate: true });

    /**
     * Set the initial menu value
     */
    onMounted(() => {
        emitter.emit('setMenuItem', 0);
    });
</script>

<template>
    <span
        class="container"
        style="min-height:700px;"
    >
        <AccountSelect />
        <span v-if="selectedAccount">
            <AccountDetails
                :account="selectedAccount"
                :explorer="explorer"
                :access-type="accessType"
            />
            <Balances
                :balances="balances"
                :is-connected="isConnected"
                :is-connecting="isConnecting"
                @refresh="fetchQty++"
            />
        </span>
    </span>
</template>
