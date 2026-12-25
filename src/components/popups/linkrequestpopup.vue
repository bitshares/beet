<script setup>
    import { Button } from "../ui/button";
    import { Select } from "../ui/select";
    import { ref, onMounted, computed } from "vue";
    import RendererLogger from "../../lib/RendererLogger";
    import {formatChain, formatAccount} from "../../lib/formatter";

    import { useI18n } from 'vue-i18n';
    const { t } = useI18n({ useScope: 'global' });
    const logger = new RendererLogger();

    let chosenAccount = ref(-1);

    const props = defineProps({
        request: {
            type: Object,
            required: true,
            default() {
                return {}
            }
        },
        accounts: {
            type: Array,
            required: true,
            default() {
                return []
            }
        },
        existingLinks: {
            type: Array,
            required: false,
            default() {
                return []
            }
        }
    });

    let requestText = computed(() => {
        if (!props.request) {
            return '';
        }
        return t(
            'operations.link.request',
            {
                appName: props.request.appName,
                origin: props.request.origin,
                chain: props.request.chain
            }
        );
    });

    let secondText = computed(() => {
        return t('operations.link.request_fresh', {chain: props.request.chain });
    });

    /*
     * Creating the select items
     */
    let accountOptions = computed(() => {
        if (!props.accounts || !props.accounts.length) {
            return [];
        }

        return props.accounts.map((account, i) => {
            return {
                label: !account.accountID && account.trackId == 0
                    ? `account ${i}` // TODO: Replace placeholder!
                    : `${formatChain(account.chain)}: ${formatAccount(account)}`,
                value: i
            };
        });
    });

    onMounted(() => {
        logger.debug("Link Popup initialised");
    })

    function _clickedAllow() {
        let approvedAccount = props.accounts[chosenAccount.value];

        window.electron.clickedAllow(
            {
                result: {
                    name: approvedAccount.accountName,
                    chain: approvedAccount.chain,
                    id: approvedAccount.accountID
                },
                request: {
                    id: props.request.id
                }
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
        <div v-tooltip="t('operations.link.request_tooltip')" class="text-sm">
            {{ requestText }}
        </div>

        <div v-if="existingLinks.length > 0" class="text-sm">
            {{ secondText }}
        </div>

        <div v-if="accountOptions && accountOptions.length > 0">
            <Select
                id="account_select"
                v-model="chosenAccount"
                :options="accountOptions"
                :placeholder="t('operations.link.account_select')"
            />
        </div>
        <div v-else class="text-sm text-muted-foreground">
            {{ t('operations.link.account_missing') }}
        </div>

        <div v-if="chosenAccount == -1" class="flex gap-2">
            <Button disabled>
                {{ t('operations.link.accept_btn') }}
            </Button>
            <Button variant="outline" @click="_clickedDeny()">
                {{ t('operations.link.reject_btn') }}
            </Button>
        </div>
        <div v-else class="flex gap-2">
            <Button @click="_clickedAllow()">
                {{ t('operations.link.accept_btn') }}
            </Button>
            <Button variant="outline" @click="_clickedDeny()">
                {{ t('operations.link.reject_btn') }}
            </Button>
        </div>
    </div>
</template>
