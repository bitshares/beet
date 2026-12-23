<script setup>
    import { Button } from "./ui/button";
    import { Textarea } from "./ui/textarea";
    import { Alert, AlertDescription } from "./ui/alert";
    import { useWalletStore } from "../stores/walletStore.js";
    const walletStore = useWalletStore();
    import { useAccountStore } from "../stores/accountStore.js";
    const accountStore = useAccountStore();
    import { ref, onMounted } from 'vue';
    import { useI18n } from 'vue-i18n';
    import router from '../router/index.js';
    import { blockchainRequest } from '../lib/blockchainRequestHelper.js';

    const { t } = useI18n({ useScope: 'global' });

    let input = ref('');
    let status = ref('');
    let statusType = ref('');

    function clear() {
        input.value = '';
        status.value = '';
        statusType.value = '';
    }

    async function verify() {
        status.value = '';
        statusType.value = '';

        let parsed;
        try {
            parsed = JSON.parse(input.value);
        } catch (error) {
            status.value = t('common.verifyMessage.parseError');
            statusType.value = 'error';
            return;
        }

        let chain = parsed.chain;
        if (!chain) {
            try {
                chain = accountStore.getChain;
            } catch (error) {
                chain = null;
            }
        }

        if (!chain) {
            status.value = t('common.verifyMessage.missingFields', { fields: 'chain' });
            statusType.value = 'error';
            return;
        }

        try {
            if (parsed.payload && parsed.payload.params) {
                // Legacy Beet signed-message envelope
                const response = await blockchainRequest({
                    methods: ['verifyMessage'],
                    chain: chain,
                    signedMessage: parsed
                });
                const result = response.verifyMessage;
                if (result && result.result) {
                    status.value = t('common.verifyMessage.valid');
                    statusType.value = 'success';
                } else {
                    status.value = t('common.verifyMessage.invalid');
                    statusType.value = 'error';
                }
                return;
            }

            if (parsed.publickey && parsed.message && parsed.signature) {
                const response = await blockchainRequest({
                    methods: ['verifyString'],
                    chain: chain,
                    signature: parsed.signature,
                    publicKey: parsed.publickey,
                    string: parsed.message
                });
                const verified = response.verifyString;
                if (verified) {
                    status.value = t('common.verifyMessage.valid');
                    statusType.value = 'success';
                } else {
                    status.value = t('common.verifyMessage.invalid');
                    statusType.value = 'error';
                }
                return;
            }

            status.value = t('common.verifyMessage.missingFields', { fields: 'publickey, message, signature' });
            statusType.value = 'error';
        } catch (error) {
            console.log(error);
            status.value = t('common.verifyMessage.failed');
            statusType.value = 'error';
        }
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
                {{ t('common.verifyMessage.title') }}
            </h4>
            <p class="text-sm text-muted-foreground">
                {{ t('common.verifyMessage.desc') }}
            </p>

            <div class="space-y-1">
                <p class="text-sm font-medium">{{ t('common.verifyMessage.inputLabel') }}</p>
                <Textarea
                    v-model="input"
                    rows="8"
                    :placeholder="t('common.verifyMessage.placeholder')"
                />
            </div>

            <Alert v-if="status" :variant="statusType === 'success' ? 'default' : 'destructive'">
                <AlertDescription class="font-medium">
                    {{ status }}
                </AlertDescription>
            </Alert>

            <div class="grid grid-cols-2 gap-2">
                <Button variant="outline" @click="verify">
                    {{ t('common.verifyMessage.verifyBtn') }}
                </Button>
                <Button variant="outline" @click="clear">
                    {{ t('common.verifyMessage.clearBtn') }}
                </Button>
            </div>
        </div>
    </div>
</template>
