<script setup>
    import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "./ui/dropdown-menu";
    import { Button } from "./ui/button";
    import { Languages } from "lucide-vue-next";
    import { useSettingsStore } from "../stores/settingsStore.js";
    const settingsStore = useSettingsStore();
    import { ref, onMounted, computed, inject, defineProps } from 'vue';
    import { useI18n } from 'vue-i18n';
    import { defaultLocale, selectLocales, menuLocales } from "../config/i18n.js";
    import RendererLogger from "../lib/RendererLogger";

    const { t } = useI18n({ useScope: 'global' });
    const emitter = inject('emitter');
    const logger = new RendererLogger();

    const props = defineProps({
        location: {
            type: String,
            required: true,
            default() {
                return 'guest'
            }
        }
    });

    let location = computed(() => {
        return props.location;
    });

    let selected = ref(
        settingsStore.settings.locale?.iso ?? defaultLocale.iso
    );

    let open = ref(false);

    onMounted(() => {
        logger.debug("Language Selector mounted");
    });

    function menuClick() {
        open.value = true;
    }

    function onSelected(locale) {
        const detectedLocale = locale.value
        emitter.emit('i18n', detectedLocale);
        settingsStore.setLocale({locale: detectedLocale});
        selected.value = detectedLocale;
        open.value = false;
    }
</script>

<template>
    <DropdownMenu v-model:open="open">
        <DropdownMenuTrigger>
            <Button
                v-if="location === 'prompt'"
                variant="outline"
                size="sm"
                class="gap-2"
            >
                <Languages class="h-4 w-4" />
                {{ t('common.popup.language') }}
            </Button>
            <Button
                v-else
                variant="outline"
                size="icon"
                class="rounded-full"
                aria-label="Language"
            >
                <Languages class="h-4 w-4" />
            </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" class="max-h-64 overflow-y-auto">
            <DropdownMenuItem
                v-for="item in selectLocales"
                :key="item.value"
                @select="onSelected(item)"
            >
                {{ item.label }}
            </DropdownMenuItem>
        </DropdownMenuContent>
    </DropdownMenu>
</template>
