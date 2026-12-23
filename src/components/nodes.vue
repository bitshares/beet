<script setup>
    import { Button } from "../components/ui/button";
    import { Select } from "../components/ui/select";
    import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "../components/ui/card";
    import { useWalletStore } from "../stores/walletStore.js";
    const walletStore = useWalletStore();
    import { useAccountStore } from "../stores/accountStore.js";
    const accountStore = useAccountStore();
    import { useSettingsStore } from "../stores/settingsStore.js";
    const settingsStore = useSettingsStore();
    import { ref, computed, watch, onMounted } from 'vue';
    import { useI18n } from 'vue-i18n';

    import { blockchains } from '../config/config.js';
    import router from '../router/index.js';

    const { t } = useI18n({ useScope: 'global' });

    const chainOptions = Object.keys(blockchains).map((key) => {
        return { label: key, value: key };
    });

    let selectedChain = ref(accountStore.getChain || 'BTS');
    let selectedNode = ref();

    let nodeOptions = computed(() => {
        const config = blockchains[selectedChain.value];
        const list = (config && config.nodeList) || [];
        return list.map((node) => {
            return { label: node.url, value: node.url };
        });
    });

    function refreshSelectedNode() {
        const stored = settingsStore.getNode;
        selectedNode.value = (stored && stored[selectedChain.value])
            ? stored[selectedChain.value]
            : (nodeOptions.value[0] ? nodeOptions.value[0].value : null);
    }

    watch(selectedChain, refreshSelectedNode, { immediate: true });

    async function save() {
        if (!selectedNode.value) {
            return;
        }
        await settingsStore.setNode({
            chain: selectedChain.value,
            node: selectedNode.value
        });
        router.replace('/settings');
    }

    onMounted(() => {
        if (!walletStore.isUnlocked) {
            console.log('logging user out...');
            walletStore.logout();
            router.replace('/');
        }
    });
</script>

<template>
    <div class="flex flex-col items-center w-full p-4">
        <div class="w-full max-w-md space-y-4">
            <Card>
                <CardHeader>
                    <CardTitle>{{ t('common.nodes.label') }}</CardTitle>
                    <CardDescription>{{ t('common.nodes.prompt') }}</CardDescription>
                </CardHeader>
                <CardContent class="space-y-3">
                    <div class="space-y-1">
                        <p class="text-sm font-medium">{{ t('common.nodes.selectChain') }}</p>
                        <Select
                            v-model="selectedChain"
                            :options="chainOptions"
                        />
                    </div>

                    <div class="space-y-1">
                        <p class="text-sm font-medium">{{ t('common.nodes.selectNode') }}</p>
                        <Select
                            v-model="selectedNode"
                            :options="nodeOptions"
                        />
                    </div>

                    <div class="flex gap-2 pt-2">
                        <Button
                            variant="outline"
                            class="flex-1"
                            @click="router.replace('/settings')"
                        >
                            {{ t('common.back_btn') }}
                        </Button>
                        <Button class="flex-1" @click="save">
                            {{ t('common.next_btn') }}
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </div>
    </div>
</template>
