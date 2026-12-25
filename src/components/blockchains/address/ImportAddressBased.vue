<script setup>
    import { Button } from "../../ui/button";
    import { Input } from "../../ui/input";
    import {ref, inject, watchEffect} from "vue";
    const emitter = inject('emitter');
    import { useI18n } from 'vue-i18n';
    const { t } = useI18n({ useScope: 'global' });
    import { blockchainRequest } from "../../../lib/blockchainRequestHelper.js";

    const props = defineProps({
        chain: {
            type: String,
            required: true,
            default: ''
        }
    });

    let address = ref("");
    let activepk = ref("");

    let requiredFields = ref({ active: null, memo: null, owner: null });
    watchEffect(async () => {
        if (!props.chain) {
            return;
        }
        try {
            const response = await blockchainRequest({
                methods: ["getSignUpInput"],
                chain: props.chain
            });
            if (response.getSignUpInput) {
                requiredFields.value = response.getSignUpInput;
            }
        } catch (error) {
            console.log(error);
        }
    });

    function back() {
        emitter.emit('back', true);
    }

    async function next() {

        let authorities = {};
        if (requiredFields.value.active != null) {
            authorities.active = activepk.value;
        }

        let response;
        try {
            response = await blockchainRequest({
                methods: ["verifyAccount"],
                accountname: address.value,
                chain: props.chain,
                authorities: authorities
            });
        } catch (error) {
            console.error(error)
            return;
        }

        if (!response || response.verifyAccountError || !response.verifyAccount) {
            console.error(response ? response.verifyAccountError : 'No response');
            return;
        }

        const account = response.verifyAccount;

        emitter.emit('accounts_to_import', [{
            account: {
                accountName: address.value,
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
            {{ t('common.address_name', { 'chain' : chain}) }}
        </p>
        <Input
            id="inputAccount"
            v-model="address"
            type="text"
            :placeholder="t('common.address_name', { 'chain' : chain})"
            required
        />

        <p class="text-sm">
            {{ t('common.keys_cta') }}
        </p>

        <template v-if="requiredFields.public !== null">
            <p class="text-sm font-medium">
                {{ t('common.public_authority') }}
            </p>
            <Input
                id="inputActive"
                v-model="activepk"
                type="password"
                :placeholder="t('common.public_authority_placeholder')"
                required
            />
        </template>

        <div class="flex flex-wrap gap-2 pt-2">
            <Button variant="outline" @click="back">
                {{ t('common.back_btn') }}
            </Button>
            <Button
                v-if="address !== ''"
                type="submit"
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
