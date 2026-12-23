<script setup>
    import { Button } from "../../ui/button";
    import { Input } from "../../ui/input";
    import { Progress } from "../../ui/progress";
    import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../../ui/table";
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

    let inProgress = ref(false);
    let substep1 = ref(true);
    let substep2 = ref(false);
    let wallet_file = ref(null);
    let bin_file_password = ref(null);
    let accounts = ref([]);
    let picked = ref([]);
    let passError = ref(false);
    let fileError = ref(false);

    watch(bin_file_password, () => { passError.value = false; });

    // function to remove account from accounts given an account id
    function removeAccount(id) {
        accounts.value = accounts.value.filter(x => x.id !== id);
    }

    function handleWalletSelect(e) {
        wallet_file.value = e.target.files[0];
    }

    async function _decryptBackup() {
        inProgress.value = true;

        let fileData;
        try {
            fileData = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = (evt) => resolve(evt.target.result);
                reader.onerror = reject;
                reader.readAsBinaryString(wallet_file.value);
            });
        } catch (error) {
            console.log(error);
            inProgress.value = false;
            fileError.value = true;
            window.electron.notify(t("common.error_text"));
            return;
        }

        let response;
        try {
            response = await blockchainRequest({
                methods: ["decryptBackup"],
                chain: props.chain,
                fileData: fileData,
                pass: bin_file_password.value
            });
        } catch (error) {
            console.log(error);
            inProgress.value = false;
            passError.value = true;
            bin_file_password.value = "";
            window.electron.notify(t("common.error_text"));
            return;
        }

        if (response && response.decryptBackup) {
            accounts.value = response.decryptBackup;
            substep1.value = false;
            substep2.value = true;
        } else {
            passError.value = true;
            bin_file_password.value = "";
            window.electron.notify(t("common.error_text"));
        }

        inProgress.value = false;
    }

    function _getPickedAccounts() {
        let pickedAccounts = [];
        let skipped = 0;
        for (let i in accounts.value) {
            let account = accounts.value[i];
            const duplicate = accountStore.accountlist.find(
                (x) => x.chain === props.chain && (x.accountName === account.name || x.accountID === account.name)
            );
            if (duplicate) {
                skipped++;
                continue;
            }
            pickedAccounts.push({
                account: {
                    accountName: account.name,
                    accountID: account.id,
                    chain: props.chain,
                    keys: {
                        active: account.active.key,
                        owner: account.owner.key,
                        memo: account.memo.key
                    }
                }
            });
        }
        
        if (skipped > 0) {
            window.electron.notify(t("common.account_already_added"));
        }

        if (pickedAccounts && pickedAccounts.length) {
            console.log('importing accounts');
            emitter.emit('accounts_to_import', pickedAccounts);
        }
    }

    function back() {
        emitter.emit('back', true);
    }

    async function next() {
        if (substep1.value) {
            await _decryptBackup()
        } else {
            _getPickedAccounts();
        }
    }
</script>

<template>
    <div id="step2" class="space-y-3">
        <template v-if="substep1 && inProgress">
            <Progress indeterminate />
            <p class="text-sm text-muted-foreground">
                {{ t('common.import_bin_progress') }}
            </p>
        </template>
        <template v-else-if="substep1">
            <p class="text-sm font-medium">
                {{ t('common.import_bin_file') }}
            </p>
            <input
                type="file"
                class="flex w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm file:border-0 file:bg-transparent file:text-sm file:font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                @change="handleWalletSelect"
            >
            <p class="text-sm font-medium">
                {{ t('common.import_bin_pass') }}
            </p>
            <Input
                v-model="bin_file_password"
                type="password"
                :class="passError ? 'border-red-500 focus-visible:ring-red-500' : ''"
            />
            <div class="flex flex-wrap gap-2 pt-2">
                <Button
                    v-if="wallet_file && bin_file_password"
                    variant="outline"
                    @click="next"
                >
                    {{ t('common.next_btn') }}
                </Button>
                <Button variant="outline" @click="back">
                    {{ t('common.back_btn') }}
                </Button>
            </div>
        </template>

        <template v-if="substep2">
            <div class="mt-3 overflow-x-auto">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead rowspan="2" class="align-middle">{{ t('common.table.name') }}</TableHead>
                            <TableHead rowspan="2" class="align-middle">{{ t('common.table.active') }}</TableHead>
                            <TableHead rowspan="2" class="align-middle">{{ t('common.table.owner') }}</TableHead>
                            <TableHead rowspan="2" class="align-middle">{{ t('common.table.memoKey') }}</TableHead>
                            <TableHead rowspan="2" class="align-middle">Import?</TableHead>
                        </TableRow>
                        <TableRow>
                            <TableHead class="align-middle">Propose</TableHead>
                            <TableHead class="align-middle">Remove?</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        <TableRow
                            v-for="account in accounts"
                            :key="account.id"
                            :class="{ 'opacity-50': !account.importable }"
                        >
                            <TableCell class="text-center align-middle">
                                {{ account.name }}<br>({{ account.id }})
                            </TableCell>
                            <TableCell class="text-center align-middle">
                                {{ account.active.canPropose ? 'Y' : 'N' }}
                            </TableCell>
                            <TableCell class="text-center align-middle">
                                {{ account.active.canTransact ? 'Y' : 'N' }}
                            </TableCell>
                            <TableCell class="text-center align-middle">
                                {{ account.owner.canPropose ? 'Y' : 'N' }}
                            </TableCell>
                            <TableCell class="text-center align-middle">
                                {{ account.owner.canTransact ? 'Y' : 'N' }}
                            </TableCell>
                            <TableCell class="text-center align-middle">
                                {{ account.memo.canSend ? 'Y' : 'N' }}
                            </TableCell>
                            <TableCell class="text-center align-middle">
                                <Button
                                    v-if="account.importable"
                                    variant="outline"
                                    size="sm"
                                    @click="removeAccount(account.id)"
                                >
                                    Remove
                                </Button>
                            </TableCell>
                        </TableRow>
                    </TableBody>
                </Table>
            </div>

            <div class="flex flex-wrap gap-2 pt-2">
                <Button variant="outline" @click="back">
                    {{ t('common.back_btn') }}
                </Button>

                <Button
                    v-if="substep1 && (!wallet_file || !bin_file_password)"
                    disabled
                    type="submit"
                >
                    {{ t('common.next_btn') }}
                </Button>

                <Button
                    v-if="accounts && accounts.length || (substep1 && wallet_file && bin_file_password)"
                    type="submit"
                    @click="next"
                >
                    {{ t('common.next_btn') }}
                </Button>

                <Button
                    v-if="substep2 && (!accounts || !accounts.length)"
                    disabled
                    type="submit"
                >
                    {{ t('common.next_btn') }}
                </Button>
            </div>
        </template>
    </div>
</template>
