<script setup>
    import { Button } from "./ui/button";
    import { Textarea } from "./ui/textarea";
    import { useWalletStore } from "../stores/walletStore.js";
    const walletStore = useWalletStore();
    import { useAccountStore } from "../stores/accountStore.js";
    const accountStore = useAccountStore();
    import { ref, computed, onMounted } from 'vue';
    import { useI18n } from 'vue-i18n';
    import router from '../router/index.js';
    import { blockchainRequest } from '../lib/blockchainRequestHelper.js';

    const { t } = useI18n({ useScope: 'global' });

    let message = ref('');
    let result = ref('');
    let inProgress = ref(false);

    let account = computed(() => {
        try {
            return accountStore.getCurrentSafeAccount();
        } catch (error) {
            return null;
        }
    });

    async function sign() {
        if (!message.value || !account.value) {
            return;
        }

        inProgress.value = true;
        result.value = '';
        try {
            const request = {
                payload: {
                    account_id: account.value.accountID,
                    chain: account.value.chain
                }
            };
            const encryptedKey = accountStore.getSigningKey(request);
            const response = await blockchainRequest({
                methods: ['signMessage'],
                chain: account.value.chain,
                encryptedKey: encryptedKey,
                accountName: account.value.accountName,
                messageText: message.value
            });
            result.value = JSON.stringify(response.signMessage, undefined, 4);
        } catch (error) {
            console.log(error);
            result.value = String(error);
        } finally {
            inProgress.value = false;
        }
    }

    function clear() {
        message.value = '';
        result.value = '';
    }

    onMounted(() => {
        if (!walletStore.isUnlocked) {
            walletStore.logout();
            router.replace('/');
        }
    });
</script>

<template>
    <div class="flex flex-col items-center w-full p-4">
        <div class="w-full max-w-md space-y-3">
            <h4 class="text-lg font-semibold">
                {{ t('common.signMessage.title') }}
            </h4>
            <p class="text-sm text-muted-foreground">
                {{ t('common.signMessage.desc') }}
            </p>
            <p v-if="account" class="text-sm font-medium">
                {{ account.chain }}: {{ account.accountName }}
            </p>

            <div class="space-y-1">
                <p class="text-sm font-medium">{{ t('common.signMessage.messageLabel') }}</p>
                <Textarea
                    v-model="message"
                    rows="5"
                    :placeholder="t('common.signMessage.placeholder')"
                />
            </div>

            <div class="space-y-1">
                <p class="text-sm font-medium">{{ t('common.signMessage.resultLabel') }}</p>
                <Textarea
                    v-model="result"
                    disabled
                    rows="6"
                />
            </div>

            <div class="grid grid-cols-2 gap-2">
                <Button variant="outline" :disabled="inProgress" @click="sign">
                    {{ t('common.signMessage.signBtn') }}
                </Button>
                <Button variant="outline" @click="clear">
                    {{ t('common.signMessage.clearBtn') }}
                </Button>
            </div>
        </div>
    </div>
</template>
