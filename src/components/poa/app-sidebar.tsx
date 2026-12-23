import { Link, useRouterState } from "@tanstack/react-router";
import {
  BarChart3,
  BookMarked,
  ClipboardCheck,
  FileSearch,
  FolderKanban,
  Gauge,
  Info,
  LayoutDashboard,
  Lightbulb,
  ListChecks,
  ListTodo,
  Network,
  NotebookPen,
  PenLine,
  Plug,
  Settings,
  Smartphone,
  SquareTerminal,
  Workflow,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { LoomMark } from "@/components/loom/bits";
import { reminders } from "@/lib/poa/tasks";
import { useStore } from "@/state/store";

type NavItem = { title: string; url: NavUrl; icon: LucideIcon };
type NavUrl =
  | "/"
  | "/integrations"
  | "/work"
  | "/studio"
  | "/monitor"
  | "/reports"
  | "/opportunities"
  | "/diagrams"
  | "/projects"
  | "/tasks"
  | "/workbench"
  | "/automation"
  | "/approvals"
  | "/research"
  | "/action-log"
  | "/decisions"
  | "/memory"
  | "/phone"
  | "/about"
  | "/settings";

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Operate",
    items: [
      { title: "Home", url: "/", icon: LayoutDashboard },
      { title: "Approval Centre", url: "/approvals", icon: ClipboardCheck },
      { title: "Automation Monitor", url: "/monitor", icon: Gauge },
    ],
  },
  {
    label: "Understand",
    items: [
      { title: "Work Intelligence", url: "/work", icon: Network },
      { title: "Reports", url: "/reports", icon: BarChart3 },
      { title: "Opportunities", url: "/opportunities", icon: Lightbulb },
    ],
  },
  {
    label: "Build",
    items: [
      { title: "Automation Studio", url: "/studio", icon: Workflow },
      { title: "Visual Workspace", url: "/diagrams", icon: PenLine },
      { title: "Integrations", url: "/integrations", icon: Plug },
    ],
  },
  {
    label: "Workspace",
    items: [
      { title: "Projects", url: "/projects", icon: FolderKanban },
      { title: "Tasks & Reviews", url: "/tasks", icon: ListTodo },
      { title: "AI Workbench", url: "/workbench", icon: SquareTerminal },
      { title: "Research & Drafts", url: "/research", icon: FileSearch },
      { title: "Built-in rules", url: "/automation", icon: Wrench },
      { title: "Decisions Log", url: "/decisions", icon: NotebookPen },
      { title: "Action Log", url: "/action-log", icon: ListChecks },
      { title: "Project Memory", url: "/memory", icon: BookMarked },
    ],
  },
  {
    label: "Device",
    items: [
      { title: "Phone workflows", url: "/phone", icon: Smartphone },
      { title: "Settings", url: "/settings", icon: Settings },
      { title: "About & readiness", url: "/about", icon: Info },
    ],
  },
];

export function isActivePath(pathname: string, url: string): boolean {
  return url === "/" ? pathname === "/" : pathname === url || pathname.startsWith(`${url}/`);
}

export function AppSidebar() {
  const { state: sidebarState, setOpenMobile, isMobile } = useSidebar();
  const collapsed = sidebarState === "collapsed" && !isMobile;
  const pathname = useRouterState({ select: (router) => router.location.pathname });
  const { state, hydrated } = useStore();
  const awaiting = hydrated
    ? state.proposals.filter((p) => p.status === "Awaiting Approval").length +
      state.loom.approvals.filter((a) => a.status === "pending").length
    : 0;
  const due = hydrated ? reminders(state, new Date()).total : 0;

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b px-3 py-3.5">
        <Link
          to="/"
          onClick={() => setOpenMobile(false)}
          className="flex items-center gap-2.5 rounded-md"
          aria-label="WORKLOOM, Home"
        >
          <LoomMark className="size-8 shrink-0" />
          {!collapsed ? (
            <span className="min-w-0 leading-tight">
              <span className="block font-display text-[16px] font-bold tracking-[0.04em] text-sidebar-foreground">
                WORKLOOM
              </span>
              <span className="block text-[11px] text-muted-foreground">Private demo</span>
            </span>
          ) : null}
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Main">
          {NAV_GROUPS.map((group) => (
            <SidebarGroup key={group.label} className="py-1.5">
              <SidebarGroupLabel className="label-mono h-7 text-[10px]">
                {group.label}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {group.items.map((item) => {
                    const active = isActivePath(pathname, item.url);
                    return (
                      <SidebarMenuItem key={item.url}>
                        <SidebarMenuButton
                          asChild
                          isActive={active}
                          tooltip={item.title}
                          className="relative h-11 rounded-lg text-[15px] transition-colors duration-150 md:h-8 md:text-sm data-[active=true]:font-medium data-[active=true]:text-sidebar-accent-foreground"
                        >
                          <Link to={item.url} onClick={() => setOpenMobile(false)}>
                            {active ? (
                              <span
                                aria-hidden
                                className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-primary"
                              />
                            ) : null}
                            <item.icon className={active ? "size-4 text-primary-ink" : "size-4"} />
                            <span>{item.title}</span>
                          </Link>
                        </SidebarMenuButton>
                        {item.url === "/approvals" && awaiting > 0 ? (
                          <SidebarMenuBadge
                            aria-label={`${awaiting} awaiting approval`}
                            className="rounded-sm bg-warning-soft px-1.5 font-mono text-warning"
                          >
                            {awaiting}
                          </SidebarMenuBadge>
                        ) : null}
                        {item.url === "/tasks" && due > 0 ? (
                          <SidebarMenuBadge
                            aria-label={`${due} due or overdue`}
                            className="rounded-sm bg-warning-soft px-1.5 font-mono text-warning"
                          >
                            {due}
                          </SidebarMenuBadge>
                        ) : null}
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
      {!collapsed ? (
        <SidebarFooter className="border-t px-3 py-3">
          <div className="grid gap-1.5 text-[11px] leading-snug text-muted-foreground">
            <p className="flex items-center gap-2">
              <span aria-hidden className="animate-beacon size-1.5 shrink-0 bg-success" />
              Saved in this browser only. No sync.
            </p>
            <p className="flex items-center gap-2">
              <span aria-hidden className="size-1.5 shrink-0 bg-muted-foreground/60" />
              External actions are simulated.
            </p>
          </div>
        </SidebarFooter>
      ) : null}
    </Sidebar>
  );
}