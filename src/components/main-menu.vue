<script setup>
    import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "../components/ui/dropdown-menu";
    import {
        Menu, Home, Plus, KeyRound, Upload, Code, QrCode, Globe, AppWindow,
        Download, PenLine, ShieldCheck, Settings, BookOpen, LogOut
    } from "lucide-vue-next";
    import { useWalletStore } from "../stores/walletStore.js";
    const walletStore = useWalletStore();
    import { ref, computed, inject } from 'vue';
    import { useI18n } from 'vue-i18n';

    import router from '../router/index.js';
    import langSelect from "./lang-select.vue";
    const emitter = inject('emitter');

    let open = ref(false);
    let activePopups = ref(0);
    let currentSelection = ref();
    const { t } = useI18n({ useScope: 'global' });

    emitter.on('setMenuItem', response => {
        currentSelection.value = response;
    });

    let items = computed(() => {
        return [
            {
                text: t("common.actionBar.Home"),
                index: 0,
                icon: "home",
                url: "/dashboard"
            },
            {
                text: t("common.actionBar.New"),
                index: 1,
                icon: "add",
                url: "/add-account"
            },
            {
                text: t("common.actionBar.TOTP"),
                index: 2,
                icon: "generating_tokens",
                url: "/totp"
            },
            {
                text: t("common.actionBar.Local"),
                index: 3,
                icon: "upload",
                url: "/local"
            },
            {
                text: t("common.actionBar.RAW"),
                index: 4,
                icon: "raw_on",
                url: "/raw-link"
            },
            {
                text: t("common.actionBar.QR"),
                index: 5,
                icon: "qr_code_2",
                url: "/qr"
            },
            {
                text: t("common.actionBar.WWW"),
                index: 6,
                icon: "public",
                url: "/web"
            },
            {
                text: t("common.actionBar.dapps"),
                index: 7,
                icon: "app_registration",
                url: "/dapps"
            },
            {
                text: t("common.actionBar.Backup"),
                index: 8,
                icon: "download",
                url: "/backup"
            },
            {
                text: t("common.actionBar.SignMessage"),
                index: 9,
                icon: "edit",
                url: "/sign-message"
            },
            {
                text: t("common.actionBar.VerifyMessage"),
                index: 10,
                icon: "verified_user",
                url: "/verify-message"
            },
            {
                text: t("common.actionBar.Settings"),
                index: 11,
                icon: "settings",
                url: "/settings"
            },
            {
                text: t("common.actionBar.Documentation"),
                index: 12,
                icon: "book",
                url: null,
                action: 'doc'
            },
            {
                text: t("common.actionBar.Logout"),
                index: 13,
                icon: "logout",
                url: "/"
            }
        ]
    });

    const iconMap = {
        home: Home,
        add: Plus,
        generating_tokens: KeyRound,
        upload: Upload,
        raw_on: Code,
        qr_code_2: QrCode,
        public: Globe,
        app_registration: AppWindow,
        download: Download,
        edit: PenLine,
        verified_user: ShieldCheck,
        settings: Settings,
        book: BookOpen,
        logout: LogOut
    };

    function onChange(data) {
        if (
            activePopups.value > 0 &&
            items.value[data.index] &&
            items.value[data.index].url !== router.currentRoute.value.path
        ) {
            // Do not navigate away while an approval prompt is open.
            return;
        }

        currentSelection.value = data.index;

        if (items.value[data.index] && items.value[data.index].url === '/') {
            console.log('logout')
            walletStore.logout();
            router.replace("/");
            return;
        }

        if (items.value[data.index] && items.value[data.index].action === 'doc') {
            window.electron.createDoc({ page: 'index' });
            return;
        }

        if (items.value[data.index] && items.value[data.index].url) {
            router.replace(items.value[data.index].url);
        }
    }

    window.electron.onTimeout(async (args) => {
        console.log('wallet timed logout')
        walletStore.logout();
        router.replace("/");
    })

    window.electron.onActivePopups((count) => {
        activePopups.value = count;
    })

    window.electron.onForceLogout(() => {
        console.log('wallet forced logout (system lock/suspend)');
        walletStore.logout();
        router.replace("/");
    })
</script>

<template>
    <div>
        <DropdownMenu v-model:open="open">
            <DropdownMenuTrigger class="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow">
                <Menu class="h-5 w-5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent class="w-56">
                <DropdownMenuItem
                    v-for="item in items"
                    :key="item.icon"
                    :selected="currentSelection === item.index"
                    @select="onChange({ index: item.index })"
                >
                    <component :is="iconMap[item.icon]" class="h-4 w-4" />
                    <span>{{ item.text }}</span>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
        <langSelect location="small" />
    </div>
</template>
