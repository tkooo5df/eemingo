import { createContext, useContext, useState, useEffect, ReactNode, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import type { Workspace, WorkspaceMember, AppRole } from '@/types/database';

interface WorkspaceContextType {
  workspaces: Workspace[];
  currentWorkspace: Workspace | null;
  currentRole: AppRole | null;
  loading: boolean;
  setCurrentWorkspace: (workspace: Workspace) => void;
  createWorkspace: (name: string) => Promise<{ error: Error | null; workspace?: Workspace }>;
  refreshWorkspaces: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(undefined);

const CURRENT_WORKSPACE_STORAGE_KEY = 'current_workspace_id';

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [currentWorkspace, setCurrentWorkspace] = useState<Workspace | null>(null);
  const [currentRole, setCurrentRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);

  const persistCurrentWorkspaceId = (workspaceId: string | null) => {
    try {
      if (!workspaceId) {
        localStorage.removeItem(CURRENT_WORKSPACE_STORAGE_KEY);
        return;
      }
      localStorage.setItem(CURRENT_WORKSPACE_STORAGE_KEY, workspaceId);
    } catch {
      // Ignore storage errors (private mode, blocked storage, etc.)
    }
  };

  const getPersistedWorkspaceId = (): string | null => {
    try {
      return localStorage.getItem(CURRENT_WORKSPACE_STORAGE_KEY);
    } catch {
      return null;
    }
  };

  const setCurrentWorkspacePersisted = (workspace: Workspace) => {
    setCurrentWorkspace(workspace);
    persistCurrentWorkspaceId(workspace.id);
  };

  const attemptedAutoCreateRef = useRef(false);

  const fetchWorkspaces = async () => {
    // Ensure protected routes wait for workspace fetch after full page reloads (e.g. OAuth redirects)
    setLoading(true);

    if (!user) {
      setWorkspaces([]);
      setCurrentWorkspace(null);
      setCurrentRole(null);
      // Keep workspace loading 'true' while auth is still hydrating after a full page reload
      setLoading(authLoading);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('workspaces')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      setWorkspaces(data || []);
      
      // Restore persisted workspace or default to first
      const persistedId = getPersistedWorkspaceId();
      const restoredWorkspace = persistedId 
        ? data?.find(ws => ws.id === persistedId) 
        : null;
      
      if (data && data.length > 0 && !currentWorkspace) {
        const selectedWorkspace = restoredWorkspace || data[0];
        setCurrentWorkspace(selectedWorkspace);
        persistCurrentWorkspaceId(selectedWorkspace.id);
        
        // Fetch role for this workspace
        const { data: memberData } = await supabase
          .from('workspace_members')
          .select('role')
          .eq('workspace_id', selectedWorkspace.id)
          .eq('user_id', user.id)
          .single();
        
        setCurrentRole(memberData?.role as AppRole || null);
      } else if ((data?.length || 0) === 0 && !attemptedAutoCreateRef.current) {
        attemptedAutoCreateRef.current = true;
        const defaultName = 'My Workspace';
        const { error: createErr } = await supabase.from('workspaces').insert({ name: defaultName });
        if (!createErr) {
          const { data: refreshed } = await supabase
            .from('workspaces')
            .select('*')
            .order('created_at', { ascending: false });
          setWorkspaces(refreshed || []);
          const created = refreshed?.[0];
          if (created) {
            setCurrentWorkspace(created as Workspace);
            persistCurrentWorkspaceId((created as Workspace).id);
            const { data: memberData } = await supabase
              .from('workspace_members')
              .select('role')
              .eq('workspace_id', (created as Workspace).id)
              .eq('user_id', user.id)
              .single();
            setCurrentRole(memberData?.role as AppRole || null);
          }
        }
      }
    } catch (error) {
      console.error('Error fetching workspaces:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkspaces();
  }, [user, authLoading]);

  useEffect(() => {
    const fetchRole = async () => {
      if (!user || !currentWorkspace) {
        setCurrentRole(null);
        return;
      }

      const { data } = await supabase
        .from('workspace_members')
        .select('role')
        .eq('workspace_id', currentWorkspace.id)
        .eq('user_id', user.id)
        .single();

      setCurrentRole(data?.role as AppRole || null);
    };

    fetchRole();
  }, [currentWorkspace, user]);

  const createWorkspace = async (name: string) => {
    if (!user) return { error: new Error('Not authenticated') };

    try {
      // Create workspace without RETURNING to avoid RLS issues on INSERT ... RETURNING.
      // A DB trigger will automatically add the creator as OWNER in workspace_members.
      const { error: workspaceError } = await supabase
        .from('workspaces')
        .insert({ name });

      if (workspaceError) throw workspaceError;

      // Refresh workspaces (the newly created one will now be visible)
      await fetchWorkspaces();

      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  };

  return (
    <WorkspaceContext.Provider
      value={{
        workspaces,
        currentWorkspace,
        currentRole,
        loading,
        setCurrentWorkspace: setCurrentWorkspacePersisted,
        createWorkspace,
        refreshWorkspaces: fetchWorkspaces,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (context === undefined) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider');
  }
  return context;
}
