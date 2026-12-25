<script setup>
    import { Button } from "./ui/button";
    import { Card, CardContent, CardFooter } from "./ui/card";
    import { Dialog } from "./ui/dialog";
    import { Textarea } from "./ui/textarea";
    import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "./ui/collapsible";
    import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationPrevious, PaginationNext } from "./ui/pagination";
    import { computed, ref, watch, watchEffect } from "vue";
    import queryString from "query-string";
    import { useI18n } from 'vue-i18n';

    import langSelect from "./lang-select.vue";

    const { t } = useI18n({ useScope: 'global' });

    function handleProp(target) {
        if (!window || !window.location || !window.location.search) {
            return '';
        }

        let qs;
        try {
            qs = queryString.parse(window.location.search);
        } catch (error) {
            console.log(error);
            return;
        }

        if (!qs[target]) {
            return;
        }

        let qsTarget = qs[target];
        let decoded = decodeURIComponent(qsTarget);
        return decoded;
    }

    const type = ref();
    const toSend = ref();
    const chain = ref();
    const accountName = ref();
    const target = ref();
    const warning = ref();
    const visualizedParams = ref();
    const request = ref();
    const moreRequest = ref();
    const result = ref();
    const moreResult = ref();
    const notifyTXT = ref();

    const payload = ref();
    const accounts = ref();
    const existingLinks = ref();

    watchEffect(() => {
        const id = handleProp('id');

        window.electron.getReceipt(id);

        window.electron.onReceipt(id, (data) => {
            if (data.type) {
                type.value = data.type;
            }
            if (data.toSend) {
                toSend.value = data.toSend;
            }
            if (data.chain) {
                chain.value = data.chain;
            }
            if (data.accountName) {
                accountName.value = data.accountName;
            }
            if (data.target) {
                target.value = data.target;
            }
            if (data.warning) {
                warning.value = data.warning;
            }
            if (data.receipt) {
                visualizedParams.value = JSON.parse(data.receipt.visualizedParams);
            }
            if (data.request) {
                request.value = data.request;
                moreRequest.value = JSON.stringify(data.request, undefined, 4);
            }
            if (data.result) {
                result.value = data.result;
                moreResult.value = JSON.stringify(data.result, undefined, 4);
            }
            if (data.payload) {
                payload.value = JSON.parse(data.payload);
            }
            if (data.accounts && data.request) {
                const parsedAccounts = JSON.parse(data.accounts);
                const parsedRequest = JSON.parse(data.request);
                const filteredAccounts = parsedAccounts.filter(account => parsedRequest.payload.chain === account.chain);
                accounts.value = filteredAccounts;
            }
            if (data.existingLinks) {
                existingLinks.value = JSON.parse(data.existingLinks);
            }
            if (data.notifyTXT) {
                notifyTXT.value = data.notifyTXT;
            }
        });
    })

    let openOPReq = ref(false);
    let openOPRes = ref(false);
    let openOpDetails = ref(false);
    let page = ref(1);

    let jsonData = ref("");
    let resultData = ref("");
    let resultID = ref("");
    let resultBlockNum = ref(1);
    let resultTrxNum = ref(1);
    let resultExpiration = ref("");
    let resultSignatures = ref("");

    const hexToString = (hex) => {
        const bytes = new Uint8Array(hex.match(/.{1,2}/g).map((byte) => parseInt(byte, 16)));
        return new TextDecoder().decode(bytes);
    };

    // The operations namespace uses the chain name, with BTS_TEST folded
    // into BTS (the testnet shares the mainnet operation set).
    let operationNamespace = computed(() => {
        const chainName = chain.value === "BTS_TEST" ? "BTS" : chain.value;
        return `operations.injected.${chainName || "BTS"}`;
    });

    watch(
        [page, visualizedParams, result],
        ([newPage, newVisualizedParams, newResult]) => {
            const currentPageValue = newPage > 0 ? newPage - 1 : 0;

            if (newVisualizedParams && newVisualizedParams.length) {
                let currentOp = JSON.parse(JSON.stringify(newVisualizedParams[currentPageValue].op));
                if (currentOp.memo && currentOp.memo.message) {
                    try {
                        currentOp.memo.message = hexToString(currentOp.memo.message);
                    } catch (error) {
                        console.error("Failed to decode memo message:", error);
                    }
                }
                jsonData.value = JSON.stringify(currentOp, undefined, 4);
            }

            if (Array.isArray(newResult) && newResult.length) {
                const tx = newResult[0];
                if (tx && tx.trx && tx.trx.operation_results) {
                    resultData.value = JSON.stringify(
                        tx.trx.operation_results[currentPageValue], undefined, 4
                    );
                }
                resultID.value = tx.id;
                resultBlockNum.value = tx.block_num;
                resultTrxNum.value = tx.trx_num;
                resultExpiration.value = tx.trx ? tx.trx.expiration : "";
                resultSignatures.value = tx.trx ? tx.trx.signatures : "";
            } else if (newResult && typeof newResult === "object") {
                resultData.value = JSON.stringify(newResult, undefined, 4);
                if (newResult.transaction_id) resultID.value = newResult.transaction_id;
                if (newResult.processed) resultBlockNum.value = newResult.processed.block_num;
            }
        },
        { immediate: true }
    );

    let opDetailsText = computed(() => {
        const lines = [];
        if (resultID.value) lines.push(t("operations.receipt.id", { resultID: resultID.value }));
        if (resultBlockNum.value) lines.push(t("operations.receipt.block", { resultBlockNum: resultBlockNum.value }));
        if (resultTrxNum.value) lines.push(t("operations.receipt.trxNum", { resultTrxNum: resultTrxNum.value }));
        if (resultExpiration.value) lines.push(t("operations.receipt.expiration", { resultExpiration: resultExpiration.value }));
        if (resultSignatures.value) lines.push(t("operations.receipt.signatures", { resultSignatures: resultSignatures.value }));
        return lines.join("\n");
    });

    async function copyToClipboard(_data) {
        try {
            await navigator.clipboard.writeText(typeof _data === "string" ? _data : JSON.stringify(_data));
        } catch (err) {
            console.error("Failed to copy: ", err);
        }
    }

    let openMoreRequest = ref(false);
    let openResult = ref(false);
</script>

<template>
    <div class="w-full overflow-y-auto p-2 text-left">
        <Collapsible default-open class="mb-2">
            <CollapsibleTrigger class="rounded-md p-2 text-sm font-medium hover:bg-accent">
                {{ t('common.popup.evaluate') }}
            </CollapsibleTrigger>
            <CollapsibleContent class="space-y-3 p-2">
                <div class="text-sm">{{ notifyTXT }}</div>

                <div v-if="!!visualizedParams">
                    <Card>
                        <CardContent class="space-y-2 p-4">
                            <div class="text-base font-semibold">
                                {{ t(visualizedParams[page > 0 ? page - 1 : 0].title) }}
                                <span v-if="visualizedParams.length > 1">({{ page }}/{{ visualizedParams.length }})</span>
                            </div>
                            <div class="text-sm">
                                {{ t(`${operationNamespace}.${visualizedParams[page > 0 ? page - 1 : 0].method}.headers.result`) }}
                            </div>
                            <div
                                v-for="row in visualizedParams[page > 0 ? page - 1 : 0].rows"
                                :key="row.key"
                                class="text-xs text-muted-foreground"
                            >
                                {{ t(`${operationNamespace}.${visualizedParams[page > 0 ? page - 1 : 0].method}.rows.${row.key}`, row.params) }}
                            </div>
                        </CardContent>
                        <CardFooter class="flex flex-wrap gap-2">
                            <Button variant="outline" @click="openOPReq = true">
                                {{ t('common.popup.request') }}
                            </Button>
                            <Button variant="outline" @click="openOPRes = true">
                                {{ t('common.popup.result') }}
                            </Button>
                            <Button variant="outline" @click="openOpDetails = true">
                                {{ t('common.popup.details') }}
                            </Button>
                        </CardFooter>
                    </Card>

                    <Pagination v-if="visualizedParams.length > 1" class="mt-2">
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
                </div>
            </CollapsibleContent>
        </Collapsible>

        <Collapsible v-if="result" class="mb-2">
            <CollapsibleTrigger class="rounded-md p-2 text-sm font-medium hover:bg-accent">
                {{ t('common.popup.result') }}
            </CollapsibleTrigger>
            <CollapsibleContent class="p-2">
                <Button variant="outline" @click="openResult = true">
                    {{ t('common.popup.result') }}
                </Button>
            </CollapsibleContent>
        </Collapsible>

        <Collapsible v-if="moreRequest" class="mb-2">
            <CollapsibleTrigger class="rounded-md p-2 text-sm font-medium hover:bg-accent">
                {{ t('common.popup.request') }}
            </CollapsibleTrigger>
            <CollapsibleContent class="p-2">
                <Button variant="outline" @click="openMoreRequest = true">
                    {{ t('common.popup.request') }}
                </Button>
            </CollapsibleContent>
        </Collapsible>

        <Collapsible class="mb-2">
            <CollapsibleTrigger class="rounded-md p-2 text-sm font-medium hover:bg-accent">
                {{ t('common.abSettings') }}
            </CollapsibleTrigger>
            <CollapsibleContent class="p-2">
                <langSelect location="prompt" />
            </CollapsibleContent>
        </Collapsible>
    </div>

    <Dialog
        v-model:open="openOPReq"
        :title="visualizedParams && visualizedParams.length > 1
            ? `${t('common.popup.keywords.request')} (${page}/${visualizedParams.length})`
            : t('common.popup.keywords.request')"
    >
        <Textarea v-model="jsonData" disabled rows="8" />
        <template #footer>
            <Button variant="outline" @click="copyToClipboard(jsonData)">
                {{ t('common.popup.copy') }}
            </Button>
        </template>
    </Dialog>

    <Dialog
        v-model:open="openOPRes"
        :title="visualizedParams && visualizedParams.length > 1
            ? `${t('common.popup.keywords.result')} (${page}/${visualizedParams.length})`
            : t('common.popup.keywords.result')"
    >
        <Textarea v-model="resultData" disabled rows="8" />
        <template #footer>
            <Button variant="outline" @click="copyToClipboard(resultData)">
                {{ t('common.popup.copy') }}
            </Button>
        </template>
    </Dialog>

    <Dialog
        v-model:open="openOpDetails"
        :title="t('common.popup.details')"
    >
        <Textarea :model-value="opDetailsText" disabled rows="8" />
        <template #footer>
            <Button variant="outline" @click="copyToClipboard(opDetailsText)">
                {{ t('common.popup.copy') }}
            </Button>
        </template>
    </Dialog>

    <Dialog
        v-model:open="openResult"
        :title="t('common.popup.result')"
    >
        <Textarea v-model="moreResult" disabled rows="8" />
        <template #footer>
            <Button variant="outline" @click="copyToClipboard(moreResult)">
                {{ t('common.popup.copy') }}
            </Button>
        </template>
    </Dialog>

    <Dialog
        v-model:open="openMoreRequest"
        :title="t('common.popup.request')"
    >
        <Textarea v-model="moreRequest" disabled rows="8" />
        <template #footer>
            <Button variant="outline" @click="copyToClipboard(moreRequest)">
                {{ t('common.popup.copy') }}
            </Button>
        </template>
    </Dialog>
</template>
