<script setup>
    import { Button } from "../ui/button";
    import { Alert, AlertDescription } from "../ui/alert";
    import { Card, CardContent } from "../ui/card";
    import { onMounted, computed } from "vue";
    import { useI18n } from 'vue-i18n';
    import RendererLogger from "../../lib/RendererLogger";

    const { t } = useI18n({ useScope: 'global' });
    const logger = new RendererLogger();

    const props = defineProps({
        request: {
            type: Object,
            required: true,
            default() {
                return {}
            }
        },
        payload: {
            type: Object,
            required: true,
            default() {
                return {}
            }
        },
        warning: {
            type: String,
            required: false,
            default() {
                return ''
            }
        }
    });

    let acceptText = computed(() => {
        if (!props.payload) {
            return '';
        }
        return props.payload.generic.acceptText ?? t('operations.rawsig.accept_btn');
    });

    let rejectText = computed(() => {
        if (!props.payload) {
            return '';
        }
        return props.payload.generic.rejectText ?? t('operations.rawsig.reject_btn');
    });

    let votePrompt = computed(() => {
        if (!props.payload) {
            return '';
        }
        return props.payload.generic.details.split(/\r?\n/);
    });

    let warning = computed(() => {
        if (!props.warning || !props.warning.length) {
            return;
        }
        return props.warning;
    });

    onMounted(() => {
        logger.debug("Req Popup initialised");
    });

    function _clickedAllow() {
        window.electron.clickedAllow(
            {
                result: {success: true},
                request: {id: props.request.id}
            }
        );
    }

    function _clickedDeny() {
        window.electron.clickedDeny(
            {
                result: {canceled: true},
                request: {id: props.request.id}
            }
        );
    }
</script>

<template>
    <div class="space-y-3 p-2 text-left">
        <p class="text-sm font-medium">
            {{ props.payload.generic.message }}:
        </p>

        <Card>
            <CardContent class="p-2">
                <ul class="space-y-1">
                    <li
                        v-for="item in votePrompt"
                        :key="item"
                        class="text-sm"
                    >
                        {{ item }}
                    </li>
                </ul>
            </CardContent>
        </Card>

        <Alert v-if="warning">
            <AlertDescription>
                {{
                    warning === "serverError"
                        ? t("operations.transfer.server_error")
                        : t("operations.transfer.detected_scammer")
                }}
            </AlertDescription>
        </Alert>

        <div class="flex gap-2">
            <Button @click="_clickedAllow()">
                {{ acceptText }}
            </Button>
            <Button variant="outline" @click="_clickedDeny()">
                {{ rejectText }}
            </Button>
        </div>
    </div>
</template>
