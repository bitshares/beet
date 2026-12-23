<script setup>
    import { Button } from "../ui/button";
    import { Alert, AlertDescription } from "../ui/alert";
    import { onMounted, computed} from "vue";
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

    let requestText = computed(() => {
        if (!props.request || !props.accounts.length) {
            return '';
        }

        return t(
            'operations.relink.request',
            {
                appName: props.request.appName,
                origin: props.request.origin,
                chain: props.request.chain,
                accountId: props.accounts[0].accountID
            }
        );
    });

    onMounted(() => {
        logger.debug("Relink Popup initialised");
    });

    function _clickedAllow() {
        window.electron.clickedAllow(
            {
                result: {
                    identityhash: props.request.payload.identityhash,
                    name: props.accounts[0].accountName,
                    chain: props.accounts[0].chain,
                    id: props.accounts[0].accountID,
                    success: true
                },
                request: {
                    id: props.request.id
                }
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
    <div
        v-if="props.request && props.accounts"
        class="space-y-3 p-2 text-left"
    >
        <div v-tooltip="t('operations.relink.request_tooltip')" class="text-sm">
            {{ requestText }} &#10068;
        </div>
        <div class="flex gap-2">
            <Button @click="_clickedAllow()">
                {{ t('operations.link.accept_btn') }}
            </Button>
            <Button variant="outline" @click="_clickedDeny()">
                {{ t('operations.link.reject_btn') }}
            </Button>
        </div>
    </div>
    <div
        v-else
        class="space-y-3 p-2 text-left"
    >
        <Alert v-if="!chainOperations" variant="destructive">
            <AlertDescription>
                {{ t('operations.relink.error') }}
            </AlertDescription>
        </Alert>
        <Button variant="outline" @click="_clickedDeny()">
            {{ t('operations.link.reject_btn') }}
        </Button>
    </div>
</template>
