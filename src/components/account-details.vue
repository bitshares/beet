<script setup>
    import { Button } from "./ui/button";
    import { Card, CardContent } from "./ui/card";
    import { Table, TableBody, TableRow, TableCell } from "./ui/table";
    import { computed } from 'vue';
    import {formatChain} from "../lib/formatter";
    import { useI18n } from 'vue-i18n';
    const { t } = useI18n({ useScope: 'global' });

    const props = defineProps({
        account: {
            type: Object,
            required: true,
            default() {
                return {}
            }
        },
        explorer: {
            type: String,
            required: false,
            default() {
                return ''
            }
        },
        accessType: {
            type: String,
            required: false,
            default() {
                return ''
            }
        }
    });

    let chainLabel = computed(() => {
        return formatChain(props.account.chain);
    });

    let accessTypeLabel = computed(() => {
        return props.accessType == "account"
            ? t('common.account_details_name_lbl')
            : t('common.account_details_address_lbl');
    });

</script>

<template>
    <div class="p-2">
        <div class="flex items-center justify-between mb-2">
            <span class="text-sm font-medium">{{ t('common.account_details_lbl') }}</span>
            <ExternalLink
                v-if="explorer"
                :href="explorer"
            >
                {{ t('common.account_details_explorer_lbl') }}
            </ExternalLink>
        </div>

        <Card v-if="account">
            <CardContent class="p-0">
                <Table>
                    <TableBody>
                        <TableRow>
                            <TableCell class="font-medium">{{ t('common.account_details_chaim_lbl') }}</TableCell>
                            <TableCell class="text-right">{{ chainLabel }}</TableCell>
                        </TableRow>
                        <TableRow>
                            <TableCell class="font-medium">{{ accessTypeLabel }}</TableCell>
                            <TableCell class="text-right">{{ account.accountName }}</TableCell>
                        </TableRow>
                        <TableRow v-if="account.accountName != account.accountID">
                            <TableCell class="font-medium">{{ t('common.account_details_id_lbl') }}</TableCell>
                            <TableCell class="text-right">{{ account.accountID }}</TableCell>
                        </TableRow>
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
    </div>
</template>
