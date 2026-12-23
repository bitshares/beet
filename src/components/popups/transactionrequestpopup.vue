<script setup>
    import { Button } from "../ui/button";
    import { Card, CardContent, CardFooter } from "../ui/card";
    import { Dialog } from "../ui/dialog";
    import { Textarea } from "../ui/textarea";
    import { Switch } from "../ui/switch";
    import { Alert, AlertDescription } from "../ui/alert";
    import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationPrevious, PaginationNext } from "../ui/pagination";
    import { computed, onMounted, ref, watchEffect } from "vue";
    import { useI18n } from 'vue-i18n';
    import {formatChain} from "../../lib/formatter";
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
        visualizedAccount: {
            type: String,
            required: true,
            default() {
                return ''
            }
        },
        visualizedParams: {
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

    let visualizedParams = computed(() => {
        if (!props.visualizedParams) {
            return {};
        }
        return JSON.parse(props.visualizedParams);
    });

    let open = ref(false);
    let page = ref(1);
    let receipt = ref(false);

    let tableTooltip = computed(() => {
        if (!props.request) {
            return '';
        }

        return t(
            'operations.rawsig.request',
            {
                appName: props.request.payload.appName,
                origin: props.request.payload.origin,
                chain: formatChain(props.request.payload.chain),
                accountName: props.visualizedAccount ? props.visualizedAccount : props.request.payload.account_id
            }
        );
    });

    let buttonText = computed(() => {
        if (!props.request) {
            return '';
        }

        return props.request.payload.params &&
            props.request.payload.params.length > 0 &&
            props.request.payload.params[0] == "sign"
            ? t('operations.rawsig.sign_btn')
            : t('operations.rawsig.sign_and_broadcast_btn')
    })

    onMounted(() => {
        logger.debug("Transaction request popup initialised");
    });

    let isApproving = ref(false);
    function _clickedAllow() {
        if (isApproving.value) return;
        isApproving.value = true;
        window.electron.clickedAllow(
            {
                result: {success: true, receipt: receipt.value},
                request: {id: props.request.id}
            }
        );
    }

    function _clickedDeny() {
        if (isApproving.value) return;
        isApproving.value = true;
        window.electron.clickedDeny(
            {
                result: {canceled: true},
                request: {id: props.request.id}
            }
        );
    }

    const hexToString = (hex) => {
        const bytes = new Uint8Array(hex.match(/.{1,2}/g).map((byte) => parseInt(byte, 16)));
        return new TextDecoder().decode(bytes);
    };

    let jsonData = ref("");
    watchEffect(() => {
        const current = visualizedParams.value[page.value - 1];
        if (!current || !current.op) {
            jsonData.value = "";
            return;
        }

        const currentOp = JSON.parse(JSON.stringify(current.op));
        if (currentOp.memo && currentOp.memo.message) {
            try {
                currentOp.memo.message = hexToString(currentOp.memo.message);
            } catch (error) {
                console.error("Failed to decode memo message:", error);
            }
        }
        jsonData.value = JSON.stringify(currentOp, undefined, 4);
    });
</script>
<template>
    <div class="space-y-2 p-2 text-left">
        <p class="text-sm">
            {{ tableTooltip }}
        </p>

        <Alert v-if="warning && warning.length" :variant="warning === 'blockedAccount' ? 'destructive' : 'default'">
            <AlertDescription>
                {{ t(`common.popup.warning.${warning}`) }}
            </AlertDescription>
        </Alert>

        <p class="text-sm">
            {{
                visualizedParams && visualizedParams.length > 1
                    ? t('operations.rawsig.summary', {numOps: visualizedParams.length})
                    : t('operations.rawsig.summary_single')
            }}
        </p>

        <div
            v-if="!!visualizedParams"
            class="space-y-3"
        >
            <Card>
                <CardContent class="space-y-2 p-4">
                    <div class="text-base font-semibold">
                        {{ t(visualizedParams[page - 1].title) }}
                        <span v-if="visualizedParams.length > 1">({{ page }}/{{ visualizedParams.length }})</span>
                    </div>
                    <div class="text-sm">
                        {{ t(`operations.injected.BTS.${visualizedParams[page - 1].method}.headers.request`) }}
                    </div>
                    <div
                        v-for="row in visualizedParams[page - 1].rows"
                        :key="row.key"
                        class="text-xs text-muted-foreground"
                    >
                        {{ t(`operations.injected.BTS.${visualizedParams[page - 1].method}.rows.${row.key}`, row.params) }}
                    </div>
                </CardContent>
                <CardFooter>
                    <Button
                        variant="outline"
                        @click="open = true"
                    >
                        {{ t('common.popup.request') }}
                    </Button>
                </CardFooter>
            </Card>

            <Pagination v-if="visualizedParams.length > 1">
                <PaginationContent>
                    <PaginationItem>
                        <PaginationPrevious @click="page = Math.max(1, page - 1)" />
                    </PaginationItem>
                    <PaginationItem>
                        <PaginationLink is-active>{{ page }}</PaginationLink>
                    </PaginationItem>
                    <PaginationItem>
                        <PaginationNext @click="page = Math.min(visualizedParams.length, page + 1)" />
                    </PaginationItem>
                </PaginationContent>
            </Pagination>

            <div class="flex items-center gap-2">
                <Switch id="enable-receipt" v-model="receipt" />
                <label for="enable-receipt" class="text-sm">
                    {{ t(`operations.rawsig.receipt.${receipt ? "yes" : "no"}`) }}
                </label>
            </div>

            <p class="text-sm font-medium">
                {{ t('operations.rawsig.request_cta') }}
            </p>
            <div class="flex gap-2 pb-4">
                <Button
                    v-if="!!visualizedParams"
                    @click="_clickedAllow()"
                >
                    {{ buttonText }}
                </Button>
                <Button
                    v-else
                    disabled
                >
                    {{ buttonText }}
                </Button>
                <Button variant="outline" @click="_clickedDeny()">
                    {{ t('operations.rawsig.reject_btn') }}
                </Button>
            </div>
        </div>
        <div v-else class="text-left">
            <pre>{{ t('operations.rawsig.loading') }}</pre>
        </div>
    </div>

    <Dialog
        v-model:open="open"
        :title="visualizedParams && visualizedParams.length > 1
            ? `${t(visualizedParams[page - 1].title)} (${page}/${visualizedParams.length})`
            : (visualizedParams ? t(visualizedParams[page - 1].title) : '')"
    >
        <Textarea
            v-model="jsonData"
            disabled
            rows="8"
        />
    </Dialog>
</template>
