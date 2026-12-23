import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  ClipboardCheck,
  LayoutDashboard,
  Menu,
  Monitor,
  Moon,
  Network,
  Sun,
  Workflow,
  type LucideIcon,
} from "lucide-react";

import { AppSidebar, isActivePath, NAV_GROUPS } from "@/components/poa/app-sidebar";
import { QuickCapture } from "@/components/loom/bits";
import { CommandPalette } from "@/components/poa/command-palette";
import { RecoveryBanner, ReminderStrip } from "@/components/poa/reminder-strip";
import { SessionFooter } from "@/components/poa/session-footer";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { oneOf, THEMES } from "@/lib/poa/schema";
import { SidebarProvider, SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useStore } from "@/state/store";

export function AppShell({ children }: { children: ReactNode }) {
  const { state, hydrated, update } = useStore();
  const pathname = useRouterState({ select: (router) => router.location.pathname });
  const section =
    NAV_GROUPS.flatMap((g) => g.items).find((item) => isActivePath(pathname, item.url))?.title ??
    "WORKLOOM";
  return (
    <SidebarProvider>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 grid h-14 grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-1 border-b bg-background/95 pr-2 pl-2 md:h-12 md:grid-cols-[auto_auto_minmax(0,1fr)_auto] md:gap-3 md:px-3">
            <SidebarTrigger aria-label="Toggle navigation" className="size-11 md:size-8" />
            <p className="min-w-0 truncate text-[16px] font-semibold tracking-[-0.02em] text-foreground md:text-sm md:font-medium">
              <span className="font-display font-bold tracking-[0.04em] md:hidden">WORKLOOM</span>
              <span className="hidden md:inline">{section}</span>
            </p>
            <CommandPalette />
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] text-muted-foreground xl:inline-flex">
                <span aria-hidden className="size-1.5 rounded-full bg-thread" />
                Demo · external actions simulated
              </span>
              <QuickCapture variant="header" />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="shrink-0"
                    aria-label={`Theme: ${state.settings.theme}. Change theme`}
                    disabled={!hydrated}
                  >
                    <Sun className="size-4 dark:hidden" />
                    <Moon className="hidden size-4 dark:block" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-44">
                  <DropdownMenuLabel>Theme</DropdownMenuLabel>
                  <DropdownMenuRadioGroup
                    value={state.settings.theme}
                    onValueChange={(v) => {
                      const theme = oneOf(THEMES, v);
                      if (theme) update((s) => ({ ...s, settings: { ...s.settings, theme } }));
                    }}
                  >
                    <DropdownMenuRadioItem value="light" className="min-h-10 md:min-h-0">
                      <Sun className="mr-2 size-4" /> Light
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="dark" className="min-h-10 md:min-h-0">
                      <Moon className="mr-2 size-4" /> Dark
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="system" className="min-h-10 md:min-h-0">
                      <Monitor className="mr-2 size-4" /> Match device
                    </DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>
          <main
            id="main-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-[72rem] flex-1 px-5 pt-7 pb-[calc(7rem+env(safe-area-inset-bottom))] outline-hidden sm:px-8 md:pb-16 lg:px-12 lg:pt-12"
          >
            {!hydrated ? (
              <div aria-busy="true" aria-label="Loading saved records" className="grid gap-4">
                <Skeleton className="h-8 w-56" />
                <Skeleton className="h-28 w-full" />
                <Skeleton className="h-64 w-full" />
              </div>
            ) : null}
            <div hidden={!hydrated}>
              <RecoveryBanner />
              {/* The overview lists the same items itself, under "Needs you". */}
              {pathname === "/" || pathname.startsWith("/diagrams/") ? null : <ReminderStrip />}
              {/* Keyed by path so each page eases in; tab changes within a page do not re-run it. */}
              <div key={pathname} className="animate-page">
                {children}
              </div>
              <SessionFooter />
            </div>
          </main>
        </div>
      </div>
      {/* The diagram canvas needs the whole screen; the capture button would sit on top of it. */}
      {pathname.startsWith("/diagrams/") ? null : <QuickCapture variant="fab" />}
      <BottomNav pathname={pathname} />
    </SidebarProvider>
  );
}

const BOTTOM_ITEMS: {
  title: string;
  url: "/" | "/work" | "/studio" | "/approvals";
  icon: LucideIcon;
}[] = [
  { title: "Home", url: "/", icon: LayoutDashboard },
  { title: "Work", url: "/work", icon: Network },
  { title: "Studio", url: "/studio", icon: Workflow },
  { title: "Approvals", url: "/approvals", icon: ClipboardCheck },
];

/** Phone navigation: the four daily destinations, and the full menu behind "More". */
function BottomNav({ pathname }: { pathname: string }) {
  const { state, hydrated } = useStore();
  const { setOpenMobile } = useSidebar();
  const awaiting = hydrated
    ? state.proposals.filter((p) => p.status === "Awaiting Approval").length +
      state.loom.approvals.filter((a) => a.status === "pending").length
    : 0;
  const cell =
    "relative flex min-h-[3.75rem] min-w-0 flex-col items-center justify-center gap-1 px-1 pt-2 pb-1.5 text-[11.5px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";
  return (
    <nav
      aria-label="Quick navigation"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {BOTTOM_ITEMS.map((item) => {
        const active = isActivePath(pathname, item.url);
        const count = item.url === "/approvals" ? awaiting : 0;
        return (
          <Link
            key={item.url}
            to={item.url}
            aria-current={active ? "page" : undefined}
            className={cn(cell, active && "text-foreground")}
          >
            {active ? (
              <span
                aria-hidden
                className="absolute inset-x-5 top-0 h-[3px] rounded-b-full bg-primary"
              />
            ) : null}
            <span className="relative">
              <item.icon aria-hidden className={cn("size-5", active && "text-primary-ink")} />
              {count > 0 ? (
                <span
                  aria-hidden
                  className="absolute -top-1.5 -right-3 min-w-4 rounded-full bg-thread px-1 text-center font-mono text-[10px] leading-4 font-semibold text-foreground dark:text-background"
                >
                  {count}
                </span>
              ) : null}
            </span>
            <span className="max-w-full truncate">{item.title}</span>
            {count > 0 ? <span className="sr-only">, {count} awaiting approval</span> : null}
          </Link>
        );
      })}
      <button
        type="button"
        className={cn(cell, "cursor-pointer")}
        onClick={() => setOpenMobile(true)}
      >
        <Menu aria-hidden className="size-5" />
        <span>More</span>
      </button>
    </nav>
  );
}