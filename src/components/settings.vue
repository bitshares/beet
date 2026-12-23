<script setup>
    import { Button } from "../components/ui/button";
    import { Input } from "../components/ui/input";
    import { Select } from "../components/ui/select";
    import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "../components/ui/card";
    import { Alert, AlertDescription } from "../components/ui/alert";
    import { useWalletStore } from "../stores/walletStore.js";
    const walletStore = useWalletStore();
    import { useAccountStore } from "../stores/accountStore.js";
    const accountStore = useAccountStore();
    import { useSettingsStore } from "../stores/settingsStore.js";
    const settingsStore = useSettingsStore();
    import { ref, computed, onMounted } from 'vue';
    import { useI18n } from 'vue-i18n';
    import router from '../router/index.js';

    const { t } = useI18n({ useScope: 'global' });

    const timeoutOptions = [
        { label: '1 minute', value: 1 },
        { label: '5 minutes', value: 5 },
        { label: '15 minutes', value: 15 },
        { label: '30 minutes', value: 30 },
        { label: '60 minutes', value: 60 },
        { label: 'Never', value: 0 },
    ];

    let selectedTimeout = ref(settingsStore.getLogoutTimeout);
    let storageBackend = ref();
    let saved = ref(false);

    let accounts = computed(() => accountStore.getAccountList);

    let pendingRemoval = ref(null);
    let removePassword = ref('');
    let removalError = ref('');
    let removalSuccess = ref('');

    async function saveTimeout() {
        await settingsStore.setLogoutTimeout({
            timeout: selectedTimeout.value
        });
        saved.value = true;
        setTimeout(() => { saved.value = false; }, 2000);
    }

    function askRemove(account) {
        pendingRemoval.value = account;
        removePassword.value = '';
        removalError.value = '';
        removalSuccess.value = '';
    }

    function cancelRemove() {
        pendingRemoval.value = null;
        removePassword.value = '';
    }

    async function confirmRemove() {
        if (!pendingRemoval.value || !removePassword.value) {
            return;
        }

        removalError.value = '';
        try {
            await accountStore.removeAccount({
                accountID: pendingRemoval.value.accountID,
                chain: pendingRemoval.value.chain,
                password: removePassword.value
            });
            removalSuccess.value = t('common.settings.removed');
            pendingRemoval.value = null;
            removePassword.value = '';
        } catch (error) {
            if (error === 'last_account') {
                removalError.value = t('common.settings.lastAccount');
            } else if (error === 'invalid_password') {
                removalError.value = t('common.settings.wrongPassword');
            } else {
                removalError.value = String(error);
            }
        }
    }

    const accountLabel = (account) => {
        return `${account.chain}: ${account.accountName || account.accountID}`;
    };

    onMounted(async () => {
        if (!walletStore.isUnlocked) {
            console.log('logging user out...');
            walletStore.logout();
            router.replace('/');
            return;
        }

        try {
            storageBackend.value = await window.electron.getSafeStorageBackend();
        } catch (error) {
            console.log(error);
        }
    });
</script>

<template>
    <div class="flex flex-col items-center w-full p-4">
        <div class="w-full max-w-md space-y-4">
            <h4 class="text-lg font-semibold">
                {{ t('common.actionBar.Settings') }}
            </h4>

            <Card>
                <CardHeader>
                    <CardTitle>{{ t('common.settings.logoutTitle') }}</CardTitle>
                    <CardDescription>{{ t('common.settings.logoutDesc') }}</CardDescription>
                </CardHeader>
                <CardContent class="space-y-2">
                    <Select
                        v-model="selectedTimeout"
                        :options="timeoutOptions"
                    />
                    <Button class="w-full" @click="saveTimeout">
                        {{ saved ? t('common.copied') : t('common.next_btn') }}
                    </Button>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>{{ t('common.settings.removeTitle') }}</CardTitle>
                    <CardDescription>{{ t('common.settings.removeDesc') }}</CardDescription>
                </CardHeader>
                <CardContent class="space-y-2">
                    <div
                        v-for="account in accounts"
                        :key="account.chain + account.accountID"
                        class="flex items-center justify-between gap-2"
                    >
                        <span class="text-sm truncate">{{ accountLabel(account) }}</span>
                        <Button
                            variant="outline"
                            size="sm"
                            @click="askRemove(account)"
                        >
                            {{ t('common.settings.button') }}
                        </Button>
                    </div>

                    <div v-if="pendingRemoval" class="space-y-2 pt-2">
                        <p class="text-sm">
                            {{ t('common.settings.prompt') }}
                        </p>
                        <Input
                            v-model="removePassword"
                            type="password"
                            :placeholder="t('common.password_placeholder')"
                        />
                        <Alert v-if="removalError" variant="destructive">
                            <AlertDescription>{{ removalError }}</AlertDescription>
                        </Alert>
                        <div class="flex gap-2">
                            <Button variant="outline" class="flex-1" @click="confirmRemove">
                                {{ t('common.settings.button') }}
                            </Button>
                            <Button variant="ghost" class="flex-1" @click="cancelRemove">
                                {{ t('common.back_btn') }}
                            </Button>
                        </div>
                    </div>

                    <Alert v-if="removalSuccess">
                        <AlertDescription>{{ removalSuccess }}</AlertDescription>
                    </Alert>
                </CardContent>
            </Card>

            <Card v-if="storageBackend">
                <CardHeader>
                    <CardTitle>{{ t('common.securityWarning.title') }}</CardTitle>
                </CardHeader>
                <CardContent>
                    <Alert :variant="storageBackend.available ? 'default' : 'destructive'">
                        <AlertDescription>
                            {{ t('common.securityWarning.text', { backend: storageBackend.backend }) }}
                            &mdash;
                            {{ storageBackend.available ? t('common.yes') : t('common.no') }}
                        </AlertDescription>
                    </Alert>
                </CardContent>
            </Card>

            <div class="grid grid-cols-2 gap-2">
                <Button variant="outline" @click="router.replace('/nodes')">
                    {{ t('common.nodes.label') }}
                </Button>
                <Button variant="outline" @click="router.replace('/backup')">
                    {{ t('common.backup_lbl') }}
                </Button>
            </div>
        </div>
    </div>
</template>
