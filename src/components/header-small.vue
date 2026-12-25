<script setup>
    import { onMounted } from 'vue';
    import { useI18n } from 'vue-i18n';
    import RendererLogger from "../lib/RendererLogger";
    import langSelect from "./lang-select.vue";
    import MainMenu from "./main-menu.vue";

    const { t } = useI18n({ useScope: 'global' });
    const logger = new RendererLogger();

    onMounted(() => {
        logger.debug("Small Header mounted");
    });

    /*
            <ui-grid-cell
                class="smallHeader"
                columns="6"
            >
                <langSelect location="small" />
            </ui-grid-cell>
    */
</script>

<template>
    <div class="flex items-center justify-between w-full p-2">
        <MainMenu />
        <div class="flex items-center gap-2">
            <img
                class="h-8 w-8"
                src="img/beet.png"
                alt="Beet"
            >
            <h4 class="text-base font-semibold">
                Beet
            </h4>
        </div>
    </div>
</template>
