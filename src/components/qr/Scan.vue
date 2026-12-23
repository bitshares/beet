<script setup>
    import { Button } from "../ui/button";
    import { Card, CardContent } from "../ui/card";
    import { Progress } from "../ui/progress";
    import { ref, computed, inject, onMounted } from 'vue';
    import { useI18n } from 'vue-i18n';
    import { QrcodeStream } from 'vue-qrcode-reader'

    const { t } = useI18n({ useScope: 'global' });
    const emitter = inject('emitter');

    let camera = ref('auto');
    let cameraInitializing = ref(false);
    let cameraError = ref();
    let videoDevices = ref();

    /**
     * Camera started
     */
    function onCameraOn () {
        if (cameraError.value) {
            cameraError.value = false;
        }
        cameraInitializing.value = true;
    }

    /**
     * Camera stopped
     */
    function onCameraOff () {
        cameraInitializing.value = false;
    }

    /**
     * Camera or decoding error
     * @param {Error} error
     */
    function onError (error) {
        console.log(error)
        camera.value = 'off';
        cameraError.value = true;
        cameraInitializing.value = false;
    }

    let QRresult = ref();
    /**
     * Parsing the contents of the scanned QR code
     * @param {Array} detectedBarcodes
     */
    async function onDetect (detectedBarcodes) {
        if (!QRresult.value && detectedBarcodes.length > 0) {
            await timeout(1000);
            QRresult.value = detectedBarcodes[0].rawValue;
            camera.value = 'off';
            emitter.emit('detectedQR', detectedBarcodes[0].rawValue);
        }
    }

    /**
     * Try to switch between front/back camera
     * If camera is off -> turn it on
     */
    async function switchCamera () {
        if (camera.value === 'off') {
            console.log('turning on camera')
            camera.value = 'auto'
            cameraInitializing.value = false;
            cameraError.value = undefined;
            QRresult.value = undefined;
        } else if (camera.value === 'auto') {
            console.log('setting to front')
            camera.value = 'front'
        } else if (camera.value === 'front') {
            console.log('setting to rear')
            camera.value = 'rear'
        } else {
            camera.value = 'front'
        }
    }

    /**
     * Overlaying branding on detected qr
     * @param {Array} detectedCodes
     * @param {Canvas} ctx
     */
    function paintQR (detectedCodes, ctx) {
        for (const detectedCode of detectedCodes) {
            const [ firstPoint, ...otherPoints ] = detectedCode.cornerPoints

            ctx.textAlign = "center"
            var img = document.getElementById("beetScan");
            ctx.drawImage(img, firstPoint.x + 25, firstPoint.y + 10);
        }

        for (const detectedCode of detectedCodes) {
            const [ firstPoint, ...otherPoints ] = detectedCode.cornerPoints

            ctx.strokeStyle = "#C7088E";

            ctx.beginPath();
            ctx.moveTo(firstPoint.x, firstPoint.y);
            for (const { x, y } of otherPoints) {
                ctx.lineTo(x, y);
            }
            ctx.lineTo(firstPoint.x, firstPoint.y);
            ctx.closePath();
            ctx.stroke();
        }
    }

    /**
     * Waiting to paint branding
     * @param {Number} ms 
     */
    function timeout (ms) {
        return new Promise(resolve => {
            window.setTimeout(resolve, ms)
        })
    }

    onMounted(async () => {
        let enumeratedDevices = await navigator.mediaDevices.enumerateDevices();
        videoDevices.value = enumeratedDevices.filter(device => device.kind === 'videoinput');
    });
</script>

<template>
    <div class="space-y-3">
        <template v-if="!QRresult && camera !== 'off' && !cameraError">
            <p class="text-sm">
                {{ t('common.qr.scan.title') }}
            </p>
            <Card class="mx-auto h-[300px] w-[300px] overflow-hidden">
                <CardContent class="relative h-full p-0">
                    <qrcode-stream
                        :camera="camera"
                        :track="paintQR"
                        class="qrcode-stream-wrapper h-full w-full"
                        @camera-on="onCameraOn"
                        @camera-off="onCameraOff"
                        @error="onError"
                        @detect="onDetect"
                    >
                        <div v-if="cameraInitializing" class="absolute inset-0 flex items-center justify-center">
                            <Progress indeterminate class="w-2/3" />
                        </div>

                        <div class="hidden">
                            <img
                                id="beetScan"
                                src="img/beetSmall.png"
                                alt="Beet"
                            >
                        </div>

                        <video
                            class="qrcode-stream-camera"
                            autoplay
                            playsinline
                        />
                    </qrcode-stream>
                </CardContent>
            </Card>
            <Button
                v-if="videoDevices && videoDevices.length > 1"
                variant="outline"
                @click="switchCamera"
            >
                {{ t('common.qr.scan.switch') }}
            </Button>
        </template>
        <template v-else>
            <template v-if="cameraError">
                <p class="text-sm">{{ t('common.qr.scan.initFail') }}</p>
                <Button variant="outline" @click="switchCamera">
                    {{ t('common.qr.scan.again') }}
                </Button>
            </template>
            <template v-else>
                <p class="text-sm">{{ t('common.qr.scan.scanned') }}</p>
                <Button variant="outline" @click="switchCamera">
                    {{ t('common.qr.scan.another') }}
                </Button>
            </template>
        </template>
    </div>
</template>

<style>
.qrcode-stream-wrapper {
    max-width: 300px;
    max-height: 300px;
    overflow: hidden;
}

.qrcode-stream-camera {
    width: 100%;
    height: 100%;
}
</style>