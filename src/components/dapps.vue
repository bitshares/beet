<script setup>
    import { Button } from "../components/ui/button";
    import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../components/ui/table";
    import { Tooltip } from "../components/ui/tooltip";
    import { useOriginStore } from "../stores/originStore.js";
    const originStore = useOriginStore();
    import { useAccountStore } from "../stores/accountStore.js";
    const accountStore = useAccountStore();
    import { onMounted, watchEffect, ref, computed } from 'vue';
    import { useI18n } from 'vue-i18n';
    import RendererLogger from "../lib/RendererLogger";
    import {formatAccount} from "../lib/formatter";
    import { blockchainRequest } from '../lib/blockchainRequestHelper.js';

    const { t } = useI18n({ useScope: 'global' });
    const logger = new RendererLogger();
    let tableData = ref();

    onMounted(() => {
        logger.debug("Settings Mounted");
    });

    function fetchDapps() {
        let storedDapps = [];
        for (let i = 0; i < accountStore.accountlist.length; i++) {
            let apps = originStore.walletAccessibleDapps(accountStore.accountlist[i].accountID, accountStore.accountlist[i].chain);
            if (typeof apps != 'undefined') {
                storedDapps = storedDapps.concat(apps);
            }
        }
        return storedDapps;
    }

    let dapps = computed(() => {
        let storedDapps = [];
        for (let i = 0; i < accountStore.accountlist.length; i++) {
            let apps = originStore.walletAccessibleDapps(accountStore.accountlist[i].accountID, accountStore.accountlist[i].chain);
            if (typeof apps != 'undefined') {
                storedDapps = storedDapps.concat(apps);
            }
        }
        return storedDapps;
    })

    function getDisplayString(accountID, chain) {
        let account = accountStore.getSafeAccount({account_id: accountID, chain: chain});
        return formatAccount(account);
    }

    let operationTypesByChain = ref({});
    watchEffect(async () => {
        if (!dapps.value || !dapps.value.length) {
            return;
        }
        const chains = [...new Set(dapps.value.map(dapp => dapp.chain))];
        const entries = await Promise.all(chains.map(async (chain) => {
            try {
                const response = await blockchainRequest({
                    methods: ['getOperationTypes'],
                    chain: chain
                });
                return [chain, response.getOperationTypes || []];
            } catch (error) {
                console.log(error);
                return [chain, []];
            }
        }));
        operationTypesByChain.value = Object.fromEntries(entries);
    });

    watchEffect(() => {
        if (dapps.value && dapps.value.length) {
            tableData.value = {
                data: dapps.value.map(dapp => {
                    let types = operationTypesByChain.value[dapp.chain] || [];

                    return {
                        appName: dapp.appName,
                        origin: dapp.origin,
                        displayString: getDisplayString(dapp.account_id, dapp.chain),
                        chain: dapp.chain,
                        injectables: dapp.injectables && dapp.injectables.length
                            ? dapp.injectables.length
                            : types.length,
                        actions: dapp.id
                    }
                }),
                thead: [
                    t('common.appname_lbl'),
                    t('common.origin_lbl'),
                    t('common.account_lbl'),
                    t('common.chain_lbl'),
                    t('common.actions_approvedOps'),
                    t('common.actions_lbl')
                ],
                tbody: ['appName', 'origin', 'displayString', 'chain', 'injectables', {slot: 'actions'}]
            };
        }
    });

    async function deleteDapp(dapp_id) {
        await originStore.removeApp(dapp_id);
        dapps.value = fetchDapps();
    }
</script>

<template>
    <div class="flex flex-col items-center w-full p-4">
        <div class="w-full max-w-2xl space-y-4">
            <p class="text-lg font-semibold underline text-center">
                {{ t('common.dapps_lbl') }}
            </p>

            <Table v-if="tableData">
                <TableHeader>
                    <TableRow>
                        <TableHead
                            v-for="header in tableData.thead"
                            :key="header"
                        >
                            {{ header }}
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    <TableRow
                        v-for="row in tableData.data"
                        :key="row.actions"
                    >
                        <TableCell>{{ row.appName }}</TableCell>
                        <TableCell>
                            <Tooltip :text="row.origin">
                                <span class="inline-block max-w-[10rem] truncate">{{ row.origin }}</span>
                            </Tooltip>
                        </TableCell>
                        <TableCell>{{ row.displayString }}</TableCell>
                        <TableCell>{{ row.chain }}</TableCell>
                        <TableCell>{{ row.injectables }}</TableCell>
                        <TableCell>
                            <Button
                                size="sm"
                                @click="deleteDapp(row.actions)"
                            >
                                {{ t('common.delete_btn') }}
                            </Button>
                        </TableCell>
                    </TableRow>
                </TableBody>
            </Table>

            <p v-else class="text-center text-sm text-muted-foreground">
                <em>{{ t('common.no_dapps_linked') }}</em>
            </p>

            <router-link
                to="/dashboard"
                replace
                class="block"
            >
                <Button variant="outline" class="w-full">
                    Exit dApps
                </Button>
            </router-link>
        </div>
    </div>
</template>
