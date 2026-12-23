<script setup>
    import { Button } from "../ui/button";
    import { Alert, AlertDescription } from "../ui/alert";
    import { Card, CardContent } from "../ui/card";
    import { Table, TableBody, TableRow, TableCell } from "../ui/table";
    import { onMounted, computed } from "vue";
    import { useI18n } from 'vue-i18n';
    import RendererLogger from "../../lib/RendererLogger";

    const { t } = useI18n({ useScope: 'global' });
    const logger = new RendererLogger();

    const props = defineProps({
        request: {
            type: Object,
            required: true,
            default() {
                return {}
            }
        },
        chain: {
            type: String,
            required: true,
            default() {
                return ''
            }
        },
        accountName: {
            type: String,
            required: true,
            default() {
                return ''
            }
        },
        target: {
            type: String,
            required: true,
            default() {
                return ''
            }
        },
        toSend: {
            type: String,
            required: true,
            default() {
                return ''
            }
        },
        warning: {
            type: String,
            required: false,
            default() {
                return ''
            }
        }
    });

    let message = computed(() => {
        if (!props.request || !props.chain || !props.accountName) {
            return '';
        }
        return t("operations.transfer.request", {
            appName: props.request.payload.appName,
            origin: props.request.payload.origin,
            chain: props.chain,
            accountName: props.accountName
        });
    });

    let to = computed(() => {
        if (!props.request) {
            return '';
        }
        return props.request.payload.params.to;
    });

    let target = computed(() => {
        if (!props.target) {
            return '';
        }
        return props.target;
    });

    let satoshis = computed(() => {
        if (!props.request) {
            return '';
        }
        return props.request.payload.params.amount.satoshis;
    });

    let asset_id = computed(() => {
        if (!props.request) {
            return '';
        }
        return props.request.payload.params.amount.asset_id;
    });

    let toSend = computed(() => {
        if (!props.toSend) {
            return '';
        }
        return props.toSend;
    });

    let toSendFee = computed(() => {
        if (!props.request) {
            return '';
        }
        return props.request.payload.params.toSendFee ?? null;
    });

    let memo = computed(() => {
        if (!props.request) {
            return '';
        }
        return props.request.payload.params.memo ?? null;
    });

    let warning = computed(() => {
        if (!props.warning || !props.warning.length) {
            return;
        }
        return props.warning;
    });

    let feeInSatoshis = computed(() => {
        if (!props.request) {
            return '';
        }
        return props.request.payload.params.feeInSatoshis ?? null;
    });

    onMounted(() => {
        logger.debug("Transfer request popup initialised");
    });

    function _clickedAllow() {
        window.electron.clickedAllow(
            {
                result: {success: true},
                request: {id: props.request.id}
            }
        );
    }

    function _clickedDeny() {
        window.electron.clickedDeny(
            {
                result: {canceled: true},
                request: {id: props.request.id}
            }
        );
    }
</script>
<template>
    <div class="space-y-3 p-2 text-left">
        <p class="text-sm">
            {{ message }}
        </p>

        <Card>
            <CardContent class="p-0">
                <Table>
                    <TableBody>
                        <TableRow>
                            <TableCell class="font-medium">{{ t("operations.transfer.to") }}</TableCell>
                            <TableCell class="text-right">{{ to }} ({{ target }})</TableCell>
                        </TableRow>
                        <TableRow>
                            <TableCell class="font-medium">{{ t("operations.transfer.amount") }}</TableCell>
                            <TableCell class="text-right">{{ toSend }} ({{ asset_id }})</TableCell>
                        </TableRow>
                        <TableRow v-if="memo">
                            <TableCell class="font-medium">{{ t("operations.transfer.memo") }}</TableCell>
                            <TableCell class="text-right break-all">{{ memo }}</TableCell>
                        </TableRow>
                        <TableRow v-if="toSendFee">
                            <TableCell class="font-medium">Fee</TableCell>
                            <TableCell class="text-right">{{ toSendFee }}</TableCell>
                        </TableRow>
                    </TableBody>
                </Table>
            </CardContent>
        </Card>

        <Alert v-if="warning">
            <AlertDescription>
                {{
                    warning === "serverError"
                        ? t("operations.transfer.server_error")
                        : t("operations.transfer.detected_scammer")
                }}
            </AlertDescription>
        </Alert>

        <div class="flex gap-2">
            <Button @click="_clickedAllow()">
                {{ t("operations.transfer.accept_btn") }}
            </Button>
            <Button variant="outline" @click="_clickedDeny()">
                {{ t("operations.transfer.reject_btn") }}
            </Button>
        </div>
    </div>
</template>
