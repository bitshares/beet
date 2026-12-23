<script setup>
    import { inject } from 'vue';
    import { cn } from "@/lib/utils"

    const props = defineProps({
        class: { type: [String, Array, Object], default: undefined },
        selected: { type: Boolean, default: false }
    });

    const emit = defineEmits(['select']);
    const dropdown = inject('dropdownMenu');

    function onSelect() {
        dropdown.close();
        emit('select');
    }
</script>

<template>
    <button
        type="button"
        :class="cn('relative flex w-full cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground', props.selected ? 'bg-accent text-accent-foreground' : '', props.class)"
        @click="onSelect"
    >
        <slot />
    </button>
</template>
