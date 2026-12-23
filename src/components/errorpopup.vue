<script setup>
    import { Button } from "./ui/button";
    import { Textarea } from "./ui/textarea";
    import { ref, computed, watchEffect } from 'vue';
    import queryString from 'query-string';
    import { useI18n } from 'vue-i18n';

    const { t } = useI18n({ useScope: 'global' });

    let title = ref('');
    let message = ref('');
    let details = ref('');
    let context = ref('');
    let logs = ref([]);
    let copied = ref(false);

    let logsText = computed(() => {
        return logs.value
            .map((entry) => (typeof entry === 'string' ? entry : JSON.stringify(entry)))
            .join('\n');
    });

    function handleProp(target) {
        if (!window || !window.location || !window.location.search) {
            return '';
        }
        let qs;
        try {
            qs = queryString.parse(window.location.search);
        } catch (error) {
            console.log(error);
            return '';
        }
        if (!qs[target]) {
            return '';
        }
        return decodeURIComponent(qs[target]);
    }

    watchEffect(() => {
        const id = handleProp('id');
        if (!id) {
            return;
        }

        window.electron.getError(id);
        window.electron.onError(id, (data) => {
            title.value = data.title || 'Error';
            message.value = data.message || '';
            details.value = data.details || '';
            context.value = data.context || '';
            logs.value = data.logs || [];
        });
    });

    async function copyDetails() {
        try {
            await navigator.clipboard.writeText(
                [title.value, message.value, context.value, details.value]
                    .filter(Boolean)
                    .join('\n\n')
            );
            copied.value = true;
            setTimeout(() => { copied.value = false; }, 2000);
        } catch (error) {
            console.log(error);
        }
    }

    function close() {
        window.close();
    }
</script>

<template>
    <div class="flex flex-col w-full p-4 text-left">
        <h4 class="text-lg font-semibold text-destructive">
            {{ title }}
        </h4>

        <p v-if="message" class="my-2 text-sm">
            {{ message }}
        </p>

        <p v-if="context" class="my-2 text-xs text-muted-foreground">
            {{ context }}
        </p>

        <Textarea
            v-if="details"
            v-model="details"
            disabled
            rows="6"
            class="my-2"
        />

        <div v-if="logs && logs.length" class="my-2 space-y-1">
            <p class="text-sm font-medium">
                {{ t('common.popup.consoleLogs') }}
            </p>
            <Textarea
                v-model="logsText"
                disabled
                rows="5"
            />
        </div>

        <div class="mt-3 flex gap-2">
            <Button variant="outline" class="flex-1" @click="copyDetails">
                {{ copied ? t('common.copied') : t('common.popup.copy') }}
            </Button>
            <Button variant="outline" class="flex-1" @click="close">
                {{ t('common.close') }}
            </Button>
        </div>
    </div>
</template>
