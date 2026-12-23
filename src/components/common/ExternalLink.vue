<script setup>
    import { ref } from 'vue';
    import { useI18n } from 'vue-i18n';

    import { Button } from '../ui/button';
    import { Dialog } from '../ui/dialog';

    const { t } = useI18n({ useScope: 'global' });

    const props = defineProps({
        href: { type: String, required: true }
    });

    const open = ref(false);

    function proceed() {
        window.electron.openURL(props.href);
        open.value = false;
    }
</script>

<template>
    <Button variant="outline" size="sm" @click="open = true">
        <slot />
    </Button>

    <Dialog v-model:open="open" :title="t('common.externalLink.title')">
        <p class="text-sm">
            {{ t('common.externalLink.navigateTo') }}
        </p>
        <p class="mt-2 break-all text-xs text-muted-foreground">
            {{ href }}
        </p>
        <template #footer>
            <Button variant="outline" @click="open = false">
                {{ t('common.cancel_btn') }}
            </Button>
            <Button @click="proceed">
                {{ t('common.externalLink.open') }}
            </Button>
        </template>
    </Dialog>
</template>
