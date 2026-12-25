<script setup>
    import { Button } from "../ui/button";
    import { Checkbox } from "../ui/checkbox";
    import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
    import { useAccountStore } from "../../stores/accountStore.js";
    const accountStore = useAccountStore();
    import { useSettingsStore } from "../../stores/settingsStore.js";
    const settingsStore = useSettingsStore();
    import { onMounted, watchEffect, ref, computed, inject } from 'vue';
    import { useI18n } from 'vue-i18n';
    import { blockchainRequest } from "../../lib/blockchainRequestHelper.js";

    const { t } = useI18n({ useScope: 'global' });
    const emitter = inject('emitter');

    function toggleRow(id) {
        const index = selectedRows.value.indexOf(id);
        if (index > -1) {
            selectedRows.value.splice(index, 1);
        } else {
            selectedRows.value.push(id);
        }
    }

    function saveRows() {
        if (selectedRows && selectedRows.value) {
            // save rows to account
            let chain = accountStore.getChain;
            settingsStore.setChainPermissions({
                chain: chain,
                rows: selectedRows.value
            });
            selectedRows.value = JSON.parse(JSON.stringify(settingsRows.value))
            emitter.emit('selectedRows', true);
        }
    }

    function goBack() {
        emitter.emit('exitOperations', true);
    }

    let thead = ref(['ID', 'Method', 'Info'])

    let tbody = ref([
        {
            field: 'id',
            fn: data => {
                return data.id
            }
        },
        {
            field: 'method',
            fn: data => {
                return t(`operations.injected.BTS.${data.method}.method`)
            }
        },
        {
            field: 'info',
            fn: data => {
                return t(`operations.injected.BTS.${data.method}.tooltip`)
            }
        }
    ]);

    let types = ref([]);
    watchEffect(async () => {
        // get operations
        let chain = accountStore.getChain;
        if (!chain) {
            return;
        }
        try {
            const response = await blockchainRequest({
                methods: ['getOperationTypes'],
                chain: chain
            });
            types.value = response.getOperationTypes || [];
        } catch (error) {
            console.log(error);
            types.value = [];
        }
    });

    let data = computed(() => {
        return types.value;
    });

    let settingsRows = computed(() => {
        // last approved TOTP rows for this chain
        let chain = accountStore.getChain
        let rememberedRows = settingsStore.getChainPermissions(chain);
        if (!rememberedRows || !rememberedRows.length) {
            return [];
        }

        return rememberedRows;
    });

    let hasSelectedNewRows = ref(false);
    let selectedRows = ref([]);
    onMounted(() => {
        selectedRows.value = settingsRows && settingsRows.value
            ? JSON.parse(JSON.stringify(settingsRows.value))
            : []
    })

    watchEffect(() => {
        if (selectedRows && settingsRows) {
            if (
                selectedRows.value && selectedRows.value.sort().join('') === settingsRows.value.sort().join('')
            ) {
                // initial setting of settingsrows
                hasSelectedNewRows.value = false;
            } else if (selectedRows.value && selectedRows.value.sort().join('') !== settingsRows.value.sort().join('')) {
                console.log('Selected a new row')
                hasSelectedNewRows.value = true;
            }
        } else {
            hasSelectedNewRows.value = false;
        }
    });
</script>

<template>
    <div class="space-y-3 p-2">
        <p class="text-sm">
            {{ t('common.totp.prompt') }}
        </p>
        <p
            v-if="!data || !data.length"
            class="text-sm text-muted-foreground"
        >
            {{ t('common.totp.unsupported') }}
        </p>
        <div v-else class="max-h-[250px] overflow-y-auto">
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead class="w-8" />
                        <TableHead
                            v-for="header in thead"
                            :key="header"
                        >
                            {{ header }}
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    <TableRow
                        v-for="item in data"
                        :key="item.id"
                    >
                        <TableCell>
                            <Checkbox
                                :model-value="selectedRows.includes(item.id)"
                                @update:model-value="toggleRow(item.id)"
                            />
                        </TableCell>
                        <TableCell
                            v-for="column in tbody"
                            :key="column.field"
                        >
                            {{ column.fn(item) }}
                        </TableCell>
                    </TableRow>
                </TableBody>
            </Table>
        </div>
        <div class="flex flex-wrap gap-2">
            <Button variant="outline" @click="goBack">
                {{ t('common.qr.back') }}
            </Button>
            <Button
                v-if="selectedRows && selectedRows.length"
                @click="saveRows"
            >
                {{ t('common.totp.save') }}
            </Button>
            <Button v-else disabled>
                {{ t('common.totp.save') }}
            </Button>
        </div>
    </div>
</template>
