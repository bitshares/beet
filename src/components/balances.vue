<script setup>
    import { Button } from "./ui/button";
    import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "./ui/table";
    import { Card, CardContent } from "./ui/card";
    import { Skeleton } from "./ui/skeleton";
    import { Alert, AlertDescription } from "./ui/alert";
    import { computed } from "vue";
    import { useI18n } from 'vue-i18n';

    const { t } = useI18n({ useScope: 'global' });

    const props = defineProps({
        balances: {
            type: Array,
            required: false,
            default() {
                return []
            }
        },
        isConnected: {
            type: Boolean,
            required: false,
            default: false
        },
        isConnecting: {
            type: Boolean,
            required: false,
            default: false
        }
    });

    const emit = defineEmits(['refresh']);

    let tableData = computed(() => {
        if (!props.balances || !props.balances.length) {
            return null;
        }

        return {
            data: props.balances.map(balance => {
                return {
                    balance: balance.balance.toLocaleString(
                        undefined,
                        { minimumFractionDigits: balance.precision }
                    ),
                    asset_name: balance.asset_name
                }
            }),
            thead: [
                {
                    value: t('common.balances.asset_name'),
                    sort: 'asc',
                    columnId: 'asset_name'
                },
                {
                    value: t('common.balances.balance'),
                    columnId: 'balance'
                },
            ],
            tbody: ['asset_name', 'balance'],
        };
    });

    function refresh() {
        emit('refresh', true);
        window.electron.resetTimer();
    }
</script>

<template>
    <div class="space-y-2 p-2">
        <div class="flex items-center justify-between">
            <span class="text-sm font-medium">{{ t('common.balances_lbl') }}</span>
            <Button
                v-if="isConnected || (balances && balances.length)"
                size="sm"
                @click="refresh()"
            >
                {{ t('common.balances.refresh') }}
            </Button>
            <Button
                v-else-if="!isConnected && !isConnecting"
                size="sm"
                variant="outline"
                @click="refresh()"
            >
                {{ t('common.balances.reconnect') }}
            </Button>
        </div>

        <Table v-if="tableData">
            <TableHeader>
                <TableRow>
                    <TableHead
                        v-for="header in tableData.thead"
                        :key="header.columnId"
                    >
                        {{ header.value }}
                    </TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                <TableRow
                    v-for="(row, index) in tableData.data"
                    :key="index"
                >
                    <TableCell
                        v-for="key in tableData.tbody"
                        :key="key"
                    >
                        {{ row[key] }}
                    </TableCell>
                </TableRow>
            </TableBody>
        </Table>

        <Alert v-if="balances && !balances.length && !isConnecting && isConnected">
            <AlertDescription>{{ t('common.balances.empty') }}</AlertDescription>
        </Alert>

        <Card v-if="isConnecting">
            <CardContent class="p-3">
                <Skeleton class="h-16 w-full" />
            </CardContent>
        </Card>

        <Alert v-if="!isConnected && !isConnecting" variant="destructive">
            <AlertDescription>{{ t('common.balances.error') }}</AlertDescription>
        </Alert>
    </div>
</template>
