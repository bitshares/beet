<script setup>
    import { Button } from "../../ui/button";
    import { Input } from "../../ui/input";
    import { Checkbox } from "../../ui/checkbox";
    import { Alert, AlertDescription } from "../../ui/alert";
    import { Progress } from "../../ui/progress";
    import {ref, onMounted, inject, watch} from "vue";
    import { useI18n } from 'vue-i18n';
    import { blockchainRequest } from "../../../lib/blockchainRequestHelper.js";
    import { useAccountStore } from "../../../stores/accountStore.js";
    const accountStore = useAccountStore();

    const emitter = inject('emitter');
    const { t } = useI18n({ useScope: 'global' });

    const props = defineProps({
        chain: {
            type: String,
            required: true,
            default: ''
        }
    });

    onMounted(() => {
        if (!["BTS", "BTS_TEST", "TUSC"].includes(props.chain)) {
            throw "Unsupported chain!";
        }
    })

    let accountname = ref("");
    let bitshares_cloud_login_password = ref("");
    let legacy = ref(false);

    let inProgress = ref();
    let errorOcurred = ref();
    let accountError = ref(false);
    let passError = ref(false);

    watch(accountname, () => { accountError.value = false; errorOcurred.value = false; });
    watch(bitshares_cloud_login_password, () => { passError.value = false; errorOcurred.value = false; });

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

        inProgress.value = true;
        errorOcurred.value = false;

        let response;
        try {
            response = await blockchainRequest({
                methods: ["verifyCloudAccount"],
                accountname: accountname.value,
                pass: bitshares_cloud_login_password.value,
                legacy: legacy.value,
                chain: props.chain
            });
        } catch (error) {
            console.log(error);
            errorOcurred.value = true;
            inProgress.value = false;
            return;
        }

        if (!response || response.verifyCloudAccountError || !response.verifyCloudAccount) {
            const errorKey = response && response.verifyCloudAccountError ? response.verifyCloudAccountError.key : null;
            console.log(response ? response.verifyCloudAccountError : 'No response');
            errorOcurred.value = true;
            inProgress.value = false;
            bitshares_cloud_login_password.value = "";
            if (errorKey === 'account_not_found') {
                accountError.value = true;
                window.electron.notify(t("common.account_not_found"));
            } else if (errorKey === 'invalid_key_error') {
                passError.value = true;
                window.electron.notify(t("common.invalid_key_error"));
            }
            return;
        }

        const { account, authorities } = response.verifyCloudAccount;
        inProgress.value = false;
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
            :placeholder="t('common.account_name',{ 'chain' : chain})"
            :class="accountError ? 'border-red-500 focus-visible:ring-red-500' : ''"
            :disabled="inProgress"
            required
        />

        <p class="text-sm">
            {{ t('common.btspass_cta') }}
        </p>
        <Input
            id="inputActive"
            v-model="bitshares_cloud_login_password"
            type="password"
            :placeholder="t('common.btspass_placeholder')"
            :class="passError ? 'border-red-500 focus-visible:ring-red-500' : ''"
            :disabled="inProgress"
            required
        />

        <label class="flex items-center gap-2 text-sm">
            <Checkbox v-model="legacy" />
            Legacy key mode
        </label>

        <div class="flex flex-wrap gap-2 pt-2">
            <Button variant="outline" @click="back">
                {{ t('common.back_btn') }}
            </Button>
            <Button
                v-if="accountname !== '' && bitshares_cloud_login_password !== '' && !inProgress && !errorOcurred"
                type="submit"
                @click="next"
            >
                {{ t('common.next_btn') }}
            </Button>
            <template v-if="accountname !== '' && bitshares_cloud_login_password !== '' && errorOcurred">
                <Button type="submit" @click="next">
                    {{ t('common.next2_btn') }}
                </Button>
            </template>
            <Button
                v-if="accountname === '' || bitshares_cloud_login_password === ''"
                disabled
                type="submit"
            >
                {{ t('common.next_btn') }}
            </Button>
        </div>

        <Alert v-if="accountname !== '' && bitshares_cloud_login_password !== '' && errorOcurred" variant="destructive">
            <AlertDescription>{{ t('common.error_text') }}</AlertDescription>
        </Alert>

        <div v-if="accountname !== '' && bitshares_cloud_login_password !== '' && inProgress" class="space-y-2">
            <Progress indeterminate />
            <p class="text-sm text-muted-foreground">Connecting to blockchain</p>
        </div>
    </div>
</template>
