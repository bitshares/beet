<script setup>
    import { useWalletStore } from "../stores/walletStore.js";
    const walletStore = useWalletStore();
    import { useAccountStore } from "../stores/accountStore.js";
    const accountStore = useAccountStore();
    import { useI18n } from 'vue-i18n';

    import { Button } from '../components/ui/button';

    const { t } = useI18n({ useScope: 'global' });

    async function downloadBackup() {
        let walletName = walletStore.getWalletName;
        let accounts = JSON.stringify(accountStore.getAccountList.slice());

        window.electron.downloadBackup(
            {
                walletName: walletName,
                accounts: accounts
            }
        );
    }
</script>

<template>
    <div class="flex flex-col items-center justify-center w-full p-6 text-center">
        <div class="w-full max-w-sm space-y-4">
            <p class="text-lg font-semibold underline">
                {{ t('common.backup_lbl') }}
            </p>

            <p class="text-sm text-justify text-muted-foreground">
                {{ t('common.backup_txt') }}
            </p>

            <Button
                class="w-full"
                type="button"
                @click="downloadBackup"
            >
                {{ t('common.backup_btn') }}
            </Button>

            <router-link
                to="/dashboard"
                replace
                class="block"
            >
                <Button variant="outline" class="w-full">
                    {{ t('common.settings.exit') }}
                </Button>
            </router-link>
        </div>
    </div>
</template>
