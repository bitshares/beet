<script setup>
    import { Button } from "../components/ui/button";
    import { Input } from "../components/ui/input";
    import { Checkbox } from "../components/ui/checkbox";
    import { Separator } from "../components/ui/separator";
    import { useWalletStore } from "../stores/walletStore.js";
    const walletStore = useWalletStore();
    import { ref, onMounted, computed, watchEffect } from 'vue';
    import { useI18n } from 'vue-i18n';
    const { t } = useI18n({ useScope: 'global' });
    import aes from "crypto-js/aes.js";
    import ENC from 'crypto-js/enc-utf8.js';
    import sha512 from "crypto-js/sha512.js";
    import router from '../router/index.js';
    import RendererLogger from "../lib/RendererLogger";
    const logger = new RendererLogger();

    let backupPass = ref("");
    let fileError = ref(false);
    let passError = ref(false);
    let legacy = ref(false);

    let walletlist = computed(() => {
        return walletStore.getWalletList;
    })

    onMounted(() => {
        logger.debug("Restore wizard Mounted");
    });

    watchEffect(async () => {
        if (fileError.value === false) {
            document.getElementById('restoreWallet').classList.remove("error");
        } else {
            document.getElementById('restoreWallet').classList.add("error");
        }
    });

    watchEffect(async () => {
        if (passError.value === false) {
            document.getElementById('backupPass').classList.remove("error");
        } else {
            document.getElementById('backupPass').classList.add("error");
        }
    });

    function restore() {
        fileError.value = false;
        passError.value = false;

        if (!document.getElementById('restoreWallet').files[0]) {
            fileError.value = true;
            return;
        }

        if (backupPass.value === "") {
            passError.value = true;
            return;
        }

        const file = document.getElementById('restoreWallet').files[0];

        file.text().then(async (data) => {

            let decryptedData;
            try {
                decryptedData = await aes.decrypt(
                    data,
                    legacy.value
                        ? backupPass.value
                        : sha512(backupPass.value).toString()
                );
            } catch (error) {
                console.log(error);
                fileError.value = true;
                passError.value = true;
                walletStore.notifyUser({notify: "request", message: t('common.apiUtils.restore.decryptError')});
                return;
            }

            if (!decryptedData) {
                console.log("Wallet restore failed");
                fileError.value = true;
                passError.value = true;
                return;
            }

            let parsedData;
            try {
                parsedData = JSON.parse(decryptedData.toString(ENC));
            } catch (error) {
                console.log(`Invalid recovered wallet password: ${error}`);
                passError.value = true;
                walletStore.notifyUser({notify: "request", message: t('common.apiUtils.restore.invalidPassword')});
                return;
            }

            let existingWalletNames = walletlist.value.slice().map(wallet => wallet.name);
            if (existingWalletNames.includes(parsedData.wallet)) {
                fileError.value = true;
                passError.value = true;
                console.log("A wallet with the same name already exists, aborting wallet restoration");
                walletStore.notifyUser({notify: "request", message: t('common.apiUtils.restore.duplicate')});
                return;
            }

            try {
                await walletStore.restoreWallet({
                    backup: parsedData,
                    password: backupPass.value
                }
                );
                router.replace("/");
            } catch (error) {
                console.log(error);
                return;
            }
        }).catch((error) => {
            alert("An error ocurred reading the file :" + error.message);
        });
    }
</script>

<template>
    <div class="flex flex-col items-center justify-center w-full p-6">
        <div class="w-full max-w-sm space-y-4">
            <h4 class="text-lg font-semibold">
                {{ t('common.restore_lbl') }}
            </h4>

            <p
                v-tooltip="t('common.tooltip_backupfile_cta')"
                class="text-sm font-medium"
            >
                {{ t('common.backupfile_cta') }} &#10068;
            </p>

            <input
                id="restoreWallet"
                type="file"
                class="flex w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm file:border-0 file:bg-transparent file:text-sm file:font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                :placeholder="t('common.backup_placeholder')"
                required
            >

            <Separator />

            <p
                v-tooltip="t('common.tooltip_backuppass_cta')"
                class="text-sm font-medium"
            >
                {{ t('common.backuppass_cta') }} &#10068;
            </p>

            <Input
                id="backupPass"
                v-model="backupPass"
                type="password"
                :placeholder="t('common.password_placeholder')"
                required
            />

            <label class="flex items-center gap-2 text-sm">
                <Checkbox v-model="legacy" />
                Legacy account restoration
            </label>

            <div class="flex gap-2 pt-2">
                <router-link
                    to="/"
                    replace
                    class="flex-1"
                >
                    <Button variant="outline" class="w-full">
                        {{ t('common.cancel_btn') }}
                    </Button>
                </router-link>
                <Button
                    class="flex-1"
                    type="submit"
                    @click="restore"
                >
                    {{ t('common.restore_go_cta') }}
                </Button>
            </div>
        </div>
    </div>
</template>
