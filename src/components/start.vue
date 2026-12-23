<script setup>
    import { useOriginStore } from "../stores/originStore.js";
    const originStore = useOriginStore();
    import { useWalletStore } from "../stores/walletStore.js";
    const walletStore = useWalletStore();
    import { ref, onMounted, computed } from 'vue';

    import { Button } from '../components/ui/button';
    import { Input } from '../components/ui/input';
    import { Select } from '../components/ui/select';

    import { useI18n } from 'vue-i18n';
    const { t } = useI18n({ useScope: 'global' });
    import router from '../router/index.js';
    import RendererLogger from "../lib/RendererLogger";
    const logger = new RendererLogger();

    let hasWallet = computed(() => {
        return walletStore.getHasWallet;
    })

    let walletlist = computed(() => {
        return walletStore.getWalletList;
    })

    let walletOptions = computed(() => {
        let wallets = walletStore.getWalletList;

        return wallets.map((wallet, i) => {
            return {label: wallet.name, value: i}
        });
    })

    let walletpass = ref("");
    let selectedWallet = ref(0);
    let passincorrect = ref("");
    let legacy = ref(false);

    onMounted(() => {
        logger.debug("Start screen mounted");
        walletStore.loadWallets({}).catch(() => {});
        originStore.loadApps();
    });

    function unlockWallet() {
        walletStore
            .getWallet({
                wallet_id: walletlist.value[selectedWallet.value].id,
                wallet_pass: walletpass.value,
                legacy: legacy.value
            })
            .then(async () => {
                try {
                    await walletStore.confirmUnlock();
                } catch (error) {
                    console.log(error);
                }
                walletpass.value = "";
                router.replace("/dashboard");
            })
            .catch(() => {
                passincorrect.value = "invalid";
                window.electron.notify(
                    t('common.start.invalid_password')
                );
            });
    }
</script>

<template>
    <div class="flex flex-col items-center justify-center min-h-screen w-full p-6 text-center">
        <div class="w-full max-w-sm space-y-4">
            <template v-if="!hasWallet">
                <p class="text-sm text-muted-foreground">
                    <em>{{ t('common.no_wallet') }}</em>
                </p>

                <router-link
                    to="/create"
                    replace
                    class="block"
                >
                    <Button class="w-full">
                        {{ t('common.start_cta') }}
                    </Button>
                </router-link>

                <p class="text-sm text-muted-foreground">
                    <em>{{ t('common.restore_lbl') }}</em>
                </p>

                <router-link
                    to="/restore"
                    replace
                    class="block"
                >
                    <Button variant="outline" class="w-full">
                        {{ t('common.restore_cta') }}
                    </Button>
                </router-link>
            </template>

            <template v-else>
                <div class="text-left">
                    <label
                        for="wallet-select"
                        class="block text-sm font-medium mb-1"
                    >
                        {{ t('common.start.wallet_name') }}
                    </label>
                    <Select
                        id="wallet-select"
                        v-model="selectedWallet"
                        :options="walletOptions"
                        @change="passincorrect=''"
                    />
                </div>

                <Input
                    id="inputPassword"
                    v-model="walletpass"
                    type="password"
                    :placeholder="t('common.password_placeholder')"
                    :class="passincorrect ? 'border-red-500 focus-visible:ring-red-500' : ''"
                    required
                    @focus="passincorrect=''"
                />

                <label class="flex items-center gap-2 text-sm">
                    <input
                        v-model="legacy"
                        type="checkbox"
                        class="h-4 w-4 rounded border-input accent-primary"
                    >
                    Legacy account
                </label>

                <Button
                    type="submit"
                    class="w-full"
                    @click="unlockWallet"
                >
                    {{ t('common.unlock_cta') }}
                </Button>

                <hr class="my-2 w-full border-border">

                <router-link
                    to="/create"
                    replace
                    class="block"
                >
                    <Button variant="outline" class="w-full">
                        {{ t('common.create_cta') }}
                    </Button>
                </router-link>

                <router-link
                    to="/restore"
                    replace
                    class="block"
                >
                    <Button variant="outline" class="w-full">
                        {{ t('common.restore_cta') }}
                    </Button>
                </router-link>
            </template>

            <p class="text-xs text-muted-foreground pt-2">
                &copy; 2019-2023 BitShares
            </p>
        </div>
    </div>
</template>
