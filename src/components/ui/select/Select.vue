<script setup>
    import { cn } from "@/lib/utils"

    const props = defineProps({
        options: { type: Array, default: () => [] },
        placeholder: { type: String, default: "" },
        class: { type: [String, Array, Object], default: undefined },
        disabled: { type: Boolean, default: false }
    });

    const model = defineModel();
</script>

<template>
    <select
        v-model="model"
        :disabled="props.disabled"
        :class="cn('flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50', props.class)"
    >
        <option v-if="props.placeholder" disabled value="">
            {{ props.placeholder }}
        </option>
        <option
            v-for="option in props.options"
            :key="option.value"
            :value="option.value"
        >
            {{ option.label }}
        </option>
    </select>
</template>
