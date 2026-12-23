<script setup>
    import { inject } from 'vue';
    import { cn } from "@/lib/utils"

    const props = defineProps({
        class: { type: [String, Array, Object], default: undefined },
        align: { type: String, default: 'start' }
    });

    const dropdown = inject('dropdownMenu');
</script>

<template>
    <div
        v-if="dropdown.open.value"
        :class="cn('absolute z-50 mt-1 min-w-[10rem] overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md', props.align === 'end' ? 'right-0' : 'left-0', props.class)"
    >
        <slot />
    </div>
</template>
