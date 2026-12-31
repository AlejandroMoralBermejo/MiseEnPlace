export type SessionUser = {
  id: string;
  tenant_id: string;
  email: string;
  full_name: string;
  role: 'owner' | 'member';
};
