<script setup>
    import { onMounted } from 'vue';
    import { useI18n } from 'vue-i18n';
    import langSelect from "./lang-select.vue";
    import RendererLogger from "../lib/RendererLogger";
    const logger = new RendererLogger();
    const { t } = useI18n({ useScope: 'global' });

    onMounted(() => {
        logger.debug("Standard Header mounted");
    });
</script>

<template>
    <div class="relative flex flex-col items-center justify-center w-full h-full text-center">
        <div class="absolute top-2 right-2">
            <langSelect location="guest" />
        </div>
        <img
            src="img/beet.png"
            alt="Beet"
            width="150"
            height="150"
        >
        <div class="text-2xl font-semibold">
            Beet
        </div>
        <h3 class="text-lg">
            {{ t("common.welcome" ) }}
        </h3>
    </div>
</template>
