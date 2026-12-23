<script setup>
    import { provide, ref, watch, onBeforeUnmount } from 'vue';

    const open = defineModel('open', { default: false });
    const root = ref(null);

    function toggle() {
        open.value = !open.value;
    }

    function close() {
        open.value = false;
    }

    function onDocumentClick(event) {
        if (root.value && !root.value.contains(event.target)) {
            close();
        }
    }

    watch(open, (isOpen) => {
        if (isOpen) {
            document.addEventListener('mousedown', onDocumentClick);
        } else {
            document.removeEventListener('mousedown', onDocumentClick);
        }
    });

    onBeforeUnmount(() => {
        document.removeEventListener('mousedown', onDocumentClick);
    });

    provide('dropdownMenu', { open, toggle, close });
</script>

<template>
    <div ref="root" class="relative inline-block">
        <slot />
    </div>
</template>
