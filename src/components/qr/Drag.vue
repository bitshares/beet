<script setup>
    import { Button } from "../ui/button";
    import { Card, CardContent } from "../ui/card";
    import { Alert, AlertDescription } from "../ui/alert";
    import { ref, inject } from 'vue';
    import { useI18n } from 'vue-i18n';
    import { QrcodeDropZone } from 'vue-qrcode-reader'

    const emitter = inject('emitter');

    const { t } = useI18n({ useScope: 'global' });
    let result = ref();
    let error = ref();
    let dragover = ref(false);

    /**
     * Dragged image QR attempt
     * @param {Array} detectedCodes
     */
    function onDetect (detectedCodes) {
        if (detectedCodes && detectedCodes.length) {
            error.value = null;
            result.value = true;
            emitter.emit('detectedQR', detectedCodes[0].rawValue);
        }
    }

    /**
     * Dragged image error
     * @param {Error} err
     */
    function onError (err) {
        if (err.name === 'DropImageFetchError') {
            error.value = t('common.qr.drag.error1');
        } else if (err.name === 'DropImageDecodeError') {
            error.value = t('common.qr.drag.error2');
        } else {
            error.value = t('common.qr.drag.error3');
        }
    }

    /**
     * @param {Boolean} isDraggingOver 
     */
    function onDragOver (isDraggingOver) {
        dragover.value = isDraggingOver;
    }

    function tryAgain() {
        result.value = null;
        error.value = null;
    }
</script>

<template>
    <div class="space-y-3">
        <template v-if="result && !error">
            <p class="text-sm">{{ t('common.qr.drag.successPrompt') }}</p>
            <Button variant="outline" @click="tryAgain">
                {{ t('common.qr.drag.successBtn') }}
            </Button>
        </template>
        <template v-else-if="!result && error">
            <Alert variant="destructive">
                <AlertDescription>{{ error }}</AlertDescription>
            </Alert>
            <Button variant="outline" @click="tryAgain">
                {{ t('common.qr.drag.successBtn') }}
            </Button>
        </template>
        <template v-else>
            <p class="text-sm">
                {{ t('common.qr.drag.title') }}
            </p>

            <Card class="mx-auto w-[200px]">
                <CardContent class="p-0">
                    <qrcode-drop-zone
                        @detect="onDetect"
                        @dragover="onDragOver"
                        @error="onError"
                    >
                        <div
                            class="flex h-[100px] w-[200px] items-center justify-center border-2 border-dashed border-primary text-center text-xs"
                            :class="{ 'bg-accent': dragover }"
                        >
                            {{ t('common.qr.drag.prompt') }}
                        </div>
                    </qrcode-drop-zone>
                </CardContent>
            </Card>
        </template>
    </div>
</template>
