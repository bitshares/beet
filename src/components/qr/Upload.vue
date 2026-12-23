<script setup>
    import { Button } from "../ui/button";
    import { Card, CardContent } from "../ui/card";
    import { ref, inject } from 'vue';
    import { useI18n } from 'vue-i18n';
    import { QrcodeCapture } from 'vue-qrcode-reader'

    const emitter = inject('emitter');
    const { t } = useI18n({ useScope: 'global' });
    let selected = ref();
    let qrContent = ref();

    function onDetect (detectedCodes) {
        if (detectedCodes && detectedCodes.length) {
            qrContent.value = true;
            emitter.emit('detectedQR', detectedCodes[0].rawValue);
        }
    }

    function uploadAnother () {
        qrContent.value = null;
        selected.value = null;
    }
</script>

<template>
    <div class="space-y-3">
        <template v-if="qrContent">
            <p class="text-sm">{{ t('common.qr.upload.detected') }}</p>
            <Button variant="outline" @click="uploadAnother">
                {{ t('common.qr.upload.another') }}
            </Button>
        </template>
        <template v-else>
            <p class="text-sm">
                {{ t('common.qr.upload.title') }}
            </p>
            <Card class="mx-auto w-[200px]">
                <CardContent class="p-2">
                    <qrcode-capture
                        :capture="selected"
                        @detect="onDetect"
                    />
                </CardContent>
            </Card>
        </template>
    </div>
</template>
