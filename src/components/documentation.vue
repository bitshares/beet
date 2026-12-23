<script setup>
    import { Button } from "./ui/button";
    import { ref, computed, onMounted } from 'vue';
    import { useI18n } from 'vue-i18n';
    import { marked } from 'marked';
    import queryString from 'query-string';

    const { t, locale } = useI18n({ useScope: 'global' });

    let manifest = ref({ sections: [] });
    let currentPath = ref('index.md');
    let markdown = ref('');
    let loading = ref(true);
    let loadError = ref(false);

    const flatItems = computed(() => {
        const out = [];
        (manifest.value.sections || []).forEach((section) => {
            (section.items || []).forEach((item) => {
                out.push({ ...item, sectionTitleKey: section.titleKey });
            });
        });
        return out;
    });

    const currentTitleKey = computed(() => {
        const found = flatItems.value.find((x) => x.path === currentPath.value);
        return found ? found.titleKey : 'docs.title';
    });

    const rendered = computed(() => {
        try {
            return marked.parse(markdown.value || '');
        } catch (error) {
            console.log(error);
            return '';
        }
    });

    function initialPage() {
        if (!window.location.search) return 'index.md';
        try {
            const qs = queryString.parse(window.location.search);
            return qs.page ? decodeURIComponent(qs.page) : 'index.md';
        } catch (error) {
            return 'index.md';
        }
    }

    async function loadManifest() {
        try {
            manifest.value = await window.electron.readManifest();
        } catch (error) {
            console.log(error);
            manifest.value = { sections: [] };
        }
    }

    async function loadDoc(path) {
        loading.value = true;
        loadError.value = false;
        try {
            markdown.value = await window.electron.readDoc({
                locale: locale.value,
                path: path
            });
            currentPath.value = path;
        } catch (error) {
            console.log(error);
            markdown.value = '';
            loadError.value = true;
        } finally {
            loading.value = false;
        }
    }

    function close() {
        window.close();
    }

    function onContentClick(event) {
        const anchor = event.target.closest ? event.target.closest('a') : null;
        if (!anchor) return;
        const href = anchor.getAttribute('href');
        if (!href) return;

        if (href.startsWith('http://') || href.startsWith('https://')) {
            event.preventDefault();
            window.electron.openURL(href);
            return;
        }

        if (href.endsWith('.md') || href.startsWith('./') || href.startsWith('../')) {
            event.preventDefault();
            const base = currentPath.value.includes('/')
                ? currentPath.value.substring(0, currentPath.value.lastIndexOf('/') + 1)
                : '';
            const resolved = new URL(href, 'file:///' + base).pathname.replace(/^\//, '');
            loadDoc(resolved);
        }
    }

    onMounted(async () => {
        await loadManifest();
        await loadDoc(initialPage());
    });
</script>

<template>
    <div class="flex h-screen w-full">
        <div class="w-[240px] overflow-y-auto border-r p-2 text-left">
            <div
                v-for="section in manifest.sections"
                :key="section.titleKey"
                class="mb-2"
            >
                <div class="text-xs font-bold uppercase text-muted-foreground">
                    {{ t(section.titleKey) }}
                </div>
                <div
                    v-for="item in section.items"
                    :key="item.path"
                    class="cursor-pointer pl-2 text-sm"
                    :class="item.path === currentPath ? 'font-bold text-primary' : ''"
                    @click="loadDoc(item.path)"
                >
                    {{ t(item.titleKey) }}
                </div>
            </div>
        </div>

        <div class="flex-1 overflow-y-auto p-3 text-left">
            <div class="mb-2 flex items-center justify-between">
                <h4 class="text-lg font-semibold">{{ t(currentTitleKey) }}</h4>
                <Button variant="outline" size="sm" @click="close">
                    {{ t('common.popup.close') }}
                </Button>
            </div>

            <div v-if="loading" class="text-sm">{{ t('common.docs.loading') }}</div>
            <div v-else-if="loadError" class="text-sm text-destructive">{{ t('common.docs.error') }}</div>
            <div
                v-else
                class="docs-content text-sm"
                @click="onContentClick"
                v-html="rendered"
            />
        </div>
    </div>
</template>

<style>
.docs-content h1 { font-size: 1.5rem; font-weight: 700; margin: 1rem 0 0.5rem; }
.docs-content h2 { font-size: 1.25rem; font-weight: 700; margin: 1rem 0 0.5rem; }
.docs-content h3 { font-size: 1.1rem; font-weight: 600; margin: 0.75rem 0 0.5rem; }
.docs-content p { margin: 0.5rem 0; }
.docs-content ul { list-style: disc; padding-left: 1.5rem; margin: 0.5rem 0; }
.docs-content ol { list-style: decimal; padding-left: 1.5rem; margin: 0.5rem 0; }
.docs-content li { margin: 0.25rem 0; }
.docs-content code { background: #f1f1f1; padding: 0.1rem 0.3rem; border-radius: 0.25rem; }
.docs-content pre { background: #f5f5f5; padding: 0.75rem; overflow-x: auto; border-radius: 0.375rem; }
.docs-content a { color: #C7088E; text-decoration: underline; }
.docs-content table { border-collapse: collapse; margin: 0.5rem 0; }
.docs-content th, .docs-content td { border: 1px solid #ddd; padding: 0.3rem 0.6rem; }
</style>
