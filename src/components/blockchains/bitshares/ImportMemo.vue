<script setup>
    import { Button } from "../../ui/button";
    import { Input } from "../../ui/input";
    import {ref, inject, watchEffect, watch} from "vue";
    const emitter = inject('emitter');
    import { useI18n } from 'vue-i18n';
    const { t } = useI18n({ useScope: 'global' });
    import { blockchainRequest } from "../../../lib/blockchainRequestHelper.js";
    import { useAccountStore } from "../../../stores/accountStore.js";
    const accountStore = useAccountStore();

    const props = defineProps({
        chain: {
            type: String,
            required: true,
            default: ''
        }
    });

    let accountname = ref("");
    let memopk = ref("");

    let accountError = ref(false);
    let memoError = ref(false);
    let inProgress = ref(false);

    watch(accountname, () => { accountError.value = false; });
    watch(memopk, () => { memoError.value = false; });

    let accessType = ref('account');
    let requiredFields = ref({ active: null, memo: null, owner: null });

    watchEffect(() => {
        async function initialize() {
            let response;
            try {
                response = await blockchainRequest({
                    methods: ["getAccessType", "getSignUpInput"],
                    chain: props.chain
                });
            } catch (error) {
                console.log(error);
                return;
            }

            if (response) {
                if (response.getAccessType !== undefined) {
                    accessType.value = response.getAccessType;
                }
                if (response.getSignUpInput) {
                    requiredFields.value = response.getSignUpInput;
                }
            }
        }

        if (props.chain) {
            initialize();
        }
    });

    function back() {
        emitter.emit('back', true);
    }

    async function next() {
        if (inProgress.value) {
            return;
        }

        const duplicate = accountStore.accountlist.find(
            (x) => x.chain === props.chain && x.accountName === accountname.value
        );
        if (duplicate) {
            accountError.value = true;
            window.electron.notify(t("common.account_already_added"));
            return;
        }

        let authorities = {};
        if (requiredFields.value.memo != null) {
            authorities.memo = memopk.value;
        }

        inProgress.value = true;
        let response;
        try {
            response = await blockchainRequest({
                methods: ["verifyAccount"],
                accountname: accountname.value,
                chain: props.chain,
                authorities: authorities
            });
        } catch (error) {
            console.log(error);
            inProgress.value = false;
            return;
        }

        if (!response || response.verifyAccountError || !response.verifyAccount) {
            const errorKey = response && response.verifyAccountError ? response.verifyAccountError.key : null;
            inProgress.value = false;
            if (errorKey === 'account_not_found') {
                accountError.value = true;
                window.electron.notify(t("common.account_not_found"));
            } else if (errorKey === 'invalid_key_error') {
                memoError.value = true;
                window.electron.notify(t("common.invalid_key_error"));
            } else {
                window.electron.notify(t("common.unverified_account_error"));
            }
            return;
        }

        inProgress.value = false;
        const account = response.verifyAccount;

        emitter.emit('accounts_to_import', [{
            account: {
                accountName: accountname.value,
                accountID: account.id,
                chain: props.chain,
                keys: authorities
            }
        }]);
    }
</script>

<template>
    <div id="step2" class="space-y-3">
        <p class="text-sm font-medium">
            {{ t('common.account_name', { 'chain' : chain}) }}
        </p>
        <Input
            id="inputAccount"
            v-model="accountname"
            type="text"
            :placeholder="t('common.account_name', { 'chain' : chain})"
            :class="accountError ? 'border-red-500 focus-visible:ring-red-500' : ''"
            :disabled="inProgress"
            required
        />

        <p class="text-sm">
            {{ t('common.keys_cta') }}
        </p>

        <template v-if="requiredFields.memo !== null">
            <p class="text-sm font-medium">
                {{ t('common.memo_authority') }}
            </p>
            <Input
                id="inputMemo"
                v-model="memopk"
                type="password"
                :placeholder="t('common.memo_authority_placeholder')"
                :class="memoError ? 'border-red-500 focus-visible:ring-red-500' : ''"
                :disabled="inProgress"
                required
            />
        </template>

        <p class="text-sm">
            {{ t('common.use_only_for_messages_and_proof') }}
        </p>

        <div class="flex flex-wrap gap-2 pt-2">
            <Button variant="outline" @click="back">
                {{ t('common.back_btn') }}
            </Button>

            <Button
                v-if="accountname !== ''"
                type="submit"
                :disabled="inProgress"
                @click="next"
            >
                {{ t('common.next_btn') }}
            </Button>
            <Button v-else disabled type="submit">
                {{ t('common.next_btn') }}
            </Button>
        </div>
    </div>
</template>
