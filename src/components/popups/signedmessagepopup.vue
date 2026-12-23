<script setup>
    import { Button } from "../ui/button";
    import { Textarea } from "../ui/textarea";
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
        accounts: {
            type: Array,
            required: true,
            default() {
                return []
            }
        }
    });

    let textFieldContents = computed(() => {
        return JSON.stringify(JSON.parse(props.request.payload.params), undefined, 4)
    });

    let requestText = computed(() => {
        if (!props.request || !props.accounts) {
            return '';
        }
        return t("operations.message.request", {
            appName: props.request.payload.appName,
            origin: props.request.payload.origin,
            chain: props.accounts[0].chain,
            accountName: props.accounts[0].accountName
        });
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

    onMounted(() => {
        logger.debug("Signed message popup initialised");
    });
</script>

<template>
    <div class="space-y-3 p-2 text-left">
        <div class="text-sm">{{ requestText }}</div>
        <Textarea
            v-model="textFieldContents"
            disabled
            rows="5"
        />
        <div class="flex gap-2">
            <Button @click="_clickedAllow()">
                {{ t("operations.message.accept_btn") }}
            </Button>
            <Button variant="outline" @click="_clickedDeny()">
                {{ t("operations.message.reject_btn") }}
            </Button>
        </div>
    </div>
</template>
