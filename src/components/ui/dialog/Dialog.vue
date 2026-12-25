<script setup>
    import { watch, onBeforeUnmount } from "vue"
    import { cn } from "@/lib/utils"

    const props = defineProps({
        title: { type: String, default: "" },
        class: { type: [String, Array, Object], default: undefined }
    });

    const open = defineModel('open', { default: false });

    function close() {
        open.value = false;
    }

    function onKey(event) {
        if (event.key === 'Escape') {
            close();
        }
    }

    watch(open, (isOpen) => {
        if (isOpen) {
            document.addEventListener('keydown', onKey);
        } else {
            document.removeEventListener('keydown', onKey);
        }
    });

    onBeforeUnmount(() => {
        document.removeEventListener('keydown', onKey);
    });
</script>

<template>
    <Teleport to="body">
        <div v-if="open" class="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div class="absolute inset-0 bg-black/50" @click="close" />
            <div
                role="dialog"
                aria-modal="true"
                :class="cn('relative z-10 max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-lg border bg-background p-6 shadow-lg', props.class)"
            >
                <h2 v-if="props.title" class="mb-3 text-lg font-semibold">
                    {{ props.title }}
                </h2>
                <slot />
                <div class="mt-4 flex justify-end gap-2">
                    <slot name="footer" />
                </div>
            </div>
        </div>
    </Teleport>
</template>
