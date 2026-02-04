import { Link, useLocation } from 'react-router-dom';
import { 
  LayoutDashboard, 
  FileText, 
  Users, 
  Settings, 
  Share2,
  Activity,
  PlusCircle,
  LogOut,
  ChevronDown,
  Sparkles,
  CalendarDays
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { useWorkspace } from '@/hooks/useWorkspace';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';

const mainNavigation = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Posts', href: '/posts', icon: FileText },
  { name: 'Create Post', href: '/posts/new', icon: PlusCircle, highlight: true },
  { name: 'الخطة الشهرية', href: '/monthly-plan', icon: CalendarDays },
];

const manageNavigation = [
  { name: 'Connected Accounts', href: '/accounts', icon: Share2 },
  { name: 'Storage Admin', href: '/storage-admin', icon: FileText },
];

interface AppSidebarProps {
  side?: 'left' | 'right';
}

export function AppSidebar({ side = 'left' }: AppSidebarProps) {
  const location = useLocation();
  const { user, signOut } = useAuth();
  const { currentWorkspace, workspaces, setCurrentWorkspace } = useWorkspace();

  const userInitials = user?.email?.slice(0, 2).toUpperCase() || 'U';

  const isActive = (href: string) => {
    if (href === '/posts') {
      return location.pathname === '/posts' || location.pathname.startsWith('/posts/');
    }
    return location.pathname === href;
  };

  return (
    <Sidebar side={side} className={cn(side === 'right' ? "border-l" : "border-r", "border-sidebar-border")}>
      {/* Header with Logo */}
      <SidebarHeader className="border-b border-sidebar-border p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl gradient-primary shadow-glow">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          <div className="flex flex-col">
            <span className="text-base font-bold text-sidebar-foreground">
              Social Publisher
            </span>
            <span className="text-xs text-sidebar-foreground/60">
              Content Management
            </span>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent className="p-3">
        {/* Workspace Selector */}
        <SidebarGroup className="mb-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex w-full items-center justify-between rounded-xl bg-sidebar-accent/50 px-3 py-2.5 text-sm font-medium text-sidebar-accent-foreground hover:bg-sidebar-accent transition-all duration-200 group">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-primary status-dot-success" />
                  <span className="truncate">
                    {currentWorkspace?.name || 'Select Workspace'}
                  </span>
                </div>
                <ChevronDown className="h-4 w-4 shrink-0 opacity-60 group-hover:opacity-100 transition-opacity" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              {workspaces.map((workspace) => (
                <DropdownMenuItem
                  key={workspace.id}
                  onClick={() => setCurrentWorkspace(workspace)}
                  className={cn(
                    "cursor-pointer",
                    currentWorkspace?.id === workspace.id && 'bg-accent'
                  )}
                >
                  <div className="flex items-center gap-2">
                    <div className={cn(
                      "w-2 h-2 rounded-full",
                      currentWorkspace?.id === workspace.id ? "bg-primary" : "bg-muted-foreground/30"
                    )} />
                    {workspace.name}
                  </div>
                </DropdownMenuItem>
              ))}
              {workspaces.length > 0 && <DropdownMenuSeparator />}
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarGroup>

        {/* Main Navigation */}
        <SidebarGroup>
          <SidebarGroupLabel className="text-xs text-sidebar-foreground/50 px-2 mb-1">
            Main
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainNavigation.map((item) => (
                <SidebarMenuItem key={item.name}>
                  <SidebarMenuButton
                    asChild
                    isActive={isActive(item.href)}
                    className={cn(
                      "h-10 rounded-xl transition-all duration-200",
                      item.highlight && !isActive(item.href) && "text-primary hover:text-primary",
                      isActive(item.href) && "bg-sidebar-primary text-sidebar-primary-foreground shadow-glow"
                    )}
                  >
                    <Link to={item.href}>
                      <item.icon className="h-4 w-4" />
                      <span>{item.name}</span>
                      {item.highlight && !isActive(item.href) && (
                        <Badge variant="secondary" className="ml-auto text-[10px] px-1.5 py-0">
                          New
                        </Badge>
                      )}
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* Manage Navigation */}
        <SidebarGroup className="mt-4">
          <SidebarGroupLabel className="text-xs text-sidebar-foreground/50 px-2 mb-1">
            Manage
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {manageNavigation.map((item) => (
                <SidebarMenuItem key={item.name}>
                  <SidebarMenuButton
                    asChild
                    isActive={isActive(item.href)}
                    className={cn(
                      "h-10 rounded-xl transition-all duration-200",
                      isActive(item.href) && "bg-sidebar-primary text-sidebar-primary-foreground shadow-glow"
                    )}
                  >
                    <Link to={item.href}>
                      <item.icon className="h-4 w-4" />
                      <span>{item.name}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

      </SidebarContent>

      {/* Footer with User Info */}
      <SidebarFooter className="border-t border-sidebar-border p-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-sidebar-accent transition-all duration-200 group">
              <Avatar className="h-9 w-9 ring-2 ring-sidebar-accent">
                <AvatarFallback className="bg-gradient-to-br from-primary to-primary/60 text-primary-foreground text-sm font-semibold">
                  {userInitials}
                </AvatarFallback>
              </Avatar>
              <div className="flex flex-1 flex-col items-start text-sm">
                <span className="font-medium text-sidebar-foreground truncate max-w-[120px]">
                  {user?.email?.split('@')[0]}
                </span>
                <span className="text-xs text-sidebar-foreground/50">
                  Active User
                </span>
              </div>
              <ChevronDown className="h-4 w-4 text-sidebar-foreground/60 group-hover:text-sidebar-foreground transition-colors" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem asChild>
              <Link to="/settings" className="cursor-pointer">
                <Settings className="mr-2 h-4 w-4" />
                Settings
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={signOut} className="text-destructive cursor-pointer">
              <LogOut className="mr-2 h-4 w-4" />
              Sign Out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
