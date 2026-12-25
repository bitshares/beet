<script setup>
    import { cn } from "@/lib/utils"

    const props = defineProps({
        variant: { type: String, default: "default" },
        class: { type: [String, Array, Object], default: undefined }
    });

    const variantClass = () => props.variant === "destructive"
        ? "border-destructive/50 text-destructive [&>svg]:text-destructive"
        : "bg-background text-foreground";
</script>

<template>
    <div
        role="alert"
        :class="cn('relative w-full rounded-lg border p-4 [&>svg+div]:translate-y-[-3px] [&>svg]:absolute [&>svg]:left-4 [&>svg]:top-4 [&>svg]:text-foreground [&>svg~*]:pl-7', variantClass(), props.class)"
    >
        <slot />
    </div>
</template>
