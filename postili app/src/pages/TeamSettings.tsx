import { useEffect, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { 
  UserPlus, 
  Trash2, 
  Users,
  Crown,
  Shield,
  Pencil,
  Eye,
  Loader2
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useWorkspace } from '@/hooks/useWorkspace';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { motion } from 'framer-motion';
import type { AppRole, WorkspaceMember, Profile } from '@/types/database';

interface MemberWithProfile extends WorkspaceMember {
  profile?: Profile;
}

const roleConfig: Record<AppRole, { icon: React.ElementType; label: string; color: string }> = {
  OWNER: { icon: Crown, label: 'Owner', color: 'bg-yellow-500/10 text-yellow-600' },
  ADMIN: { icon: Shield, label: 'Admin', color: 'bg-primary/10 text-primary' },
  EDITOR: { icon: Pencil, label: 'Editor', color: 'bg-success/10 text-success' },
  VIEWER: { icon: Eye, label: 'Viewer', color: 'bg-muted text-muted-foreground' },
};

export default function TeamSettings() {
  const { currentWorkspace, currentRole } = useWorkspace();
  const { user } = useAuth();
  const { toast } = useToast();
  const [members, setMembers] = useState<MemberWithProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<AppRole>('EDITOR');
  const [inviting, setInviting] = useState(false);

  const canManage = currentRole === 'OWNER' || currentRole === 'ADMIN';

  useEffect(() => {
    if (!currentWorkspace) return;
    fetchMembers();
  }, [currentWorkspace]);

  const fetchMembers = async () => {
    if (!currentWorkspace) return;

    try {
      const { data, error } = await supabase
        .from('workspace_members')
        .select('*')
        .eq('workspace_id', currentWorkspace.id)
        .order('created_at', { ascending: true });

      if (error) throw error;

      // Fetch profiles for members
      const userIds = data?.map(m => m.user_id) || [];
      const { data: profiles } = await supabase
        .from('profiles')
        .select('*')
        .in('id', userIds);

      const membersWithProfiles = (data || []).map(member => ({
        ...member,
        profile: profiles?.find(p => p.id === member.user_id)
      })) as MemberWithProfile[];

      setMembers(membersWithProfiles);
    } catch (error) {
      console.error('Error fetching members:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleInvite = async () => {
    if (!currentWorkspace || !inviteEmail.trim() || !user) return;

    setInviting(true);
    try {
      // First check if user exists
      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('id')
        .eq('email', inviteEmail.toLowerCase())
        .maybeSingle();

      if (!existingProfile) {
        toast({
          title: 'User not found',
          description: 'This email is not registered. Ask them to sign up first.',
          variant: 'destructive',
        });
        return;
      }

      // Check if already a member
      const existing = members.find(m => m.user_id === existingProfile.id);
      if (existing) {
        toast({
          title: 'Already a member',
          description: 'This user is already a member of this workspace.',
          variant: 'destructive',
        });
        return;
      }

      // Add member
      const { error } = await supabase.from('workspace_members').insert({
        workspace_id: currentWorkspace.id,
        user_id: existingProfile.id,
        role: inviteRole,
        invited_by: user.id,
      });

      if (error) throw error;

      toast({ title: 'Success', description: 'Team member added!' });
      setDialogOpen(false);
      setInviteEmail('');
      setInviteRole('EDITOR');
      fetchMembers();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setInviting(false);
    }
  };

  const handleUpdateRole = async (memberId: string, newRole: AppRole) => {
    try {
      const { error } = await supabase
        .from('workspace_members')
        .update({ role: newRole })
        .eq('id', memberId);

      if (error) throw error;

      toast({ title: 'Updated', description: 'Role updated successfully' });
      fetchMembers();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  };

  const handleRemoveMember = async (memberId: string, memberRole: AppRole) => {
    if (memberRole === 'OWNER') {
      toast({
        title: 'Cannot remove owner',
        description: 'Workspace owners cannot be removed.',
        variant: 'destructive',
      });
      return;
    }

    if (!confirm('Are you sure you want to remove this member?')) return;

    try {
      const { error } = await supabase
        .from('workspace_members')
        .delete()
        .eq('id', memberId);

      if (error) throw error;

      toast({ title: 'Removed', description: 'Team member removed' });
      fetchMembers();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  };

  return (
    <AppLayout 
      title="Team"
      breadcrumbs={[{ label: 'Settings', href: '/settings' }, { label: 'Team' }]}
    >
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Team Members</h1>
            <p className="text-muted-foreground">
              Manage who has access to this workspace
            </p>
          </div>
          {canManage && (
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button className="gradient-primary border-0">
                  <UserPlus className="mr-2 h-4 w-4" />
                  Add Member
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add Team Member</DialogTitle>
                  <DialogDescription>
                    Invite someone to join this workspace
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="email">Email Address</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="colleague@example.com"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      They must have an account to be added
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label>Role</Label>
                    <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as AppRole)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ADMIN">Admin - Full access</SelectItem>
                        <SelectItem value="EDITOR">Editor - Create & schedule posts</SelectItem>
                        <SelectItem value="VIEWER">Viewer - View only</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    onClick={handleInvite}
                    disabled={!inviteEmail.trim() || inviting}
                    className="w-full"
                  >
                    {inviting ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <UserPlus className="mr-2 h-4 w-4" />
                    )}
                    Add Member
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>

        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Members ({members.length})
            </CardTitle>
            <CardDescription>
              People with access to this workspace
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-16 bg-muted rounded animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                {members.map((member, index) => {
                  const role = roleConfig[member.role];
                  const RoleIcon = role.icon;
                  const isCurrentUser = member.user_id === user?.id;
                  const initials = (
                    member.profile?.full_name?.slice(0, 2) ||
                    member.profile?.email?.slice(0, 2) ||
                    'U'
                  ).toUpperCase();

                  return (
                    <motion.div
                      key={member.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.05 }}
                      className="flex items-center justify-between p-4 rounded-lg border"
                    >
                      <div className="flex items-center gap-4">
                        <Avatar>
                          <AvatarFallback className="bg-primary text-primary-foreground">
                            {initials}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-medium">
                              {member.profile?.full_name || member.profile?.email || 'Unknown User'}
                            </span>
                            {isCurrentUser && (
                              <Badge variant="secondary">You</Badge>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {member.profile?.email}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        {canManage && member.role !== 'OWNER' && !isCurrentUser ? (
                          <Select
                            value={member.role}
                            onValueChange={(v) => handleUpdateRole(member.id, v as AppRole)}
                          >
                            <SelectTrigger className="w-[130px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="ADMIN">Admin</SelectItem>
                              <SelectItem value="EDITOR">Editor</SelectItem>
                              <SelectItem value="VIEWER">Viewer</SelectItem>
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge className={role.color}>
                            <RoleIcon className="h-3 w-3 mr-1" />
                            {role.label}
                          </Badge>
                        )}
                        {canManage && member.role !== 'OWNER' && !isCurrentUser && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() => handleRemoveMember(member.id, member.role)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
