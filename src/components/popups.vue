<script setup>
    import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "./ui/collapsible";
    import { Textarea } from "./ui/textarea";
    import { computed, watchEffect, ref } from "vue";
    import queryString from "query-string";
    import { useI18n } from 'vue-i18n';
    import { blockchainRequest } from "../lib/blockchainRequestHelper.js";

    import * as Actions from '../lib/Actions';

    import LinkRequestPopup from "./popups/linkrequestpopup";
    import ReLinkRequestPopup from "./popups/relinkrequestpopup";
    import IdentityRequestPopup from "./popups/identityrequestpopup";
    import GenericRequestPopup from "./popups/genericrequestpopup";
    import SignMessageRequestPopup from "./popups/signedmessagepopup";
    import TransactionRequestPopup from "./popups/transactionrequestpopup";
    import TransferRequestPopup from "./popups/transferrequestpopup";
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

    let type = ref();
    let toSend = ref();
    let chain = ref();
    let accountName = ref();
    let target = ref();
    let warning = ref();
    let visualizedAccount = ref();
    let visualizedParams = ref();
    let request = ref();
    let moreRequest = ref();
    let payload = ref();
    let accounts = ref();
    let existingLinks = ref();

    watchEffect(() => {
        const id = handleProp('id');

        window.electron.getPrompt(id);

        window.electron.onPrompt(id, (data) => {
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
            if (data.visualizedAccount) {
                visualizedAccount.value = data.visualizedAccount;
            }
            if (data.visualizedParams) {
                visualizedParams.value = data.visualizedParams;
            }
            if (data.request) {
                request.value = data.request;
                moreRequest.value = JSON.stringify(data.request, undefined, 4);
            }
            if (data.payload) {
                payload.value = JSON.parse(data.payload);
            }
            if (data.accounts && data.request) {
                const parsedAccounts = data.accounts;
                const parsedRequest = data.request;
                const filteredAccounts = parsedAccounts.filter(account => parsedRequest.payload.chain === account.chain);
                accounts.value = filteredAccounts;
            }
            if (data.existingLinks) {
                existingLinks.value = JSON.parse(data.existingLinks);
            }
        });
    })

    let chainOperations = ref([]);
    watchEffect(async () => {
        let thisType = type.value ?? payload.value?.type;
        if (thisType !== Actions.REQUEST_LINK) {
            chainOperations.value = [];
            return;
        }

        let thisChain = chain.value ?? request.value?.chain;
        let thisRequest = request.value ?? payload.value?.request;
        if (!thisChain || !thisRequest) {
            chainOperations.value = [];
            return;
        }

        let types = [];
        try {
            const response = await blockchainRequest({
                methods: ["getOperationTypes"],
                chain: thisChain
            });
            types = response.getOperationTypes || [];
        } catch (error) {
            console.log(error);
        }

        if (!thisRequest.injectables || !thisRequest.injectables.length) {
            // All operations are required
            chainOperations.value = types.map(type => {
                return {
                    text: !type.id === type.method
                        ? `${type.id}: ${type.method.replaceAll("_", " ")}`
                        : type.method.replaceAll("_", " "),
                    tooltip: t(`operations.injected.BTS.${type.method}.tooltip`)
                }
            });
            return;
        }

        let injectChips = [];
        for (let i = 0; i < thisRequest.injectables.length; i++) {
            // Subset of operations are required
            const currentInjection = thisRequest.injectables[i]; // id
            let foundCurrent = types.find(type => type.id === currentInjection.id);
            if (!foundCurrent) {
                injectChips = []; // invalid op will nullify link request
                break;
            } else {
                injectChips.push({
                    text: `${foundCurrent.id}: ` + t(`operations.injected.BTS.${foundCurrent.method}`),
                    tooltip: t(`operations.injected.BTS.${foundCurrent.method}.tooltip`)
                })
            }
        }
        if (!injectChips || !injectChips.length) {
            // Avoid rendering warning
            console.log('No valid operations found, skipping chain operations');
            chainOperations.value = null;
            return;
        }
        chainOperations.value = injectChips;
    });
</script>

<template>
    <div
        v-if="type && type !== '' && request"
        class="w-full overflow-y-auto p-2 text-left"
    >
        <Collapsible default-open class="mb-2">
            <CollapsibleTrigger class="rounded-md p-2 text-sm font-medium hover:bg-accent">
                {{ t('common.popup.preview') }}
            </CollapsibleTrigger>
            <CollapsibleContent class="p-2">
                <LinkRequestPopup
                    v-if="type === Actions.REQUEST_LINK && request && accounts"
                    :request="request"
                    :accounts="accounts"
                    :existing-links="existingLinks"
                />
                <ReLinkRequestPopup
                    v-else-if="type === Actions.REQUEST_RELINK && request && accounts"
                    :request="request"
                    :accounts="accounts"
                />
                <IdentityRequestPopup
                    v-else-if="type === Actions.GET_ACCOUNT && request && accounts"
                    :request="request"
                    :accounts="accounts"
                />
                <GenericRequestPopup
                    v-else-if="type === Actions.VOTE_FOR && request && payload"
                    :request="request"
                    :payload="payload"
                />
                <SignMessageRequestPopup
                    v-else-if="(type === Actions.SIGN_MESSAGE || type === Actions.SIGN_NFT) && request && accounts"
                    :request="request"
                    :accounts="accounts"
                />
                <TransferRequestPopup
                    v-else-if="type === Actions.TRANSFER && request && chain && accountName && target && toSend"
                    :request="request"
                    :chain="chain"
                    :account-name="accountName"
                    :target="target"
                    :warning="warning"
                    :to-send="toSend"
                />
                <div
                    v-else-if="(type === Actions.REQUEST_SIGNATURE || type === Actions.INJECTED_CALL) && request && visualizedParams && visualizedAccount"
                    class="overflow-y-auto pr-6"
                >
                    <TransactionRequestPopup
                        :request="request"
                        :visualized-params="visualizedParams"
                        :visualized-account="visualizedAccount"
                        :warning="warning"
                    />
                </div>
            </CollapsibleContent>
        </Collapsible>

        <Collapsible v-if="type === Actions.REQUEST_LINK && chainOperations && chainOperations.length" class="mb-2">
            <CollapsibleTrigger class="rounded-md p-2 text-sm font-medium hover:bg-accent">
                {{ t('common.popup.chainOperations') }}
            </CollapsibleTrigger>
            <CollapsibleContent>
                <div class="max-h-[200px] space-y-1 overflow-y-auto pl-4">
                    <div
                        v-for="(item, index) in chainOperations"
                        :key="'chain-op-' + index"
                    >
                        <div class="text-sm font-medium">{{ item.text }}</div>
                        <div class="text-xs text-muted-foreground break-words">{{ item.tooltip }}</div>
                    </div>
                </div>
            </CollapsibleContent>
        </Collapsible>

        <Collapsible v-if="moreRequest" class="mb-2">
            <CollapsibleTrigger class="rounded-md p-2 text-sm font-medium hover:bg-accent">
                {{ t('common.popup.request') }}
            </CollapsibleTrigger>
            <CollapsibleContent class="p-2">
                <Textarea v-model="moreRequest" disabled rows="8" />
            </CollapsibleContent>
        </Collapsible>

        <Collapsible v-if="payload" class="mb-2">
            <CollapsibleTrigger class="rounded-md p-2 text-sm font-medium hover:bg-accent">
                {{ t('common.popup.payload') }}
            </CollapsibleTrigger>
            <CollapsibleContent class="p-2">
                <Textarea v-model="payload" disabled rows="8" />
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
    <div v-else class="p-4 text-left">
        Error: Unable to load prompt.
    </div>
</template>
