import { useQuery, useQueryClient } from '@tanstack/react-query';
import { request } from '../../api';
import { useWorkspace } from '../../components/UI';
import type { ProductCard, ProjectItem } from './data';
import type { VideoItem } from '../library/data';

export type CampaignStatus = 'PLANNING' | 'ACTIVE' | 'COMPLETED';

export const CAMPAIGN_STATUS_LABEL: Record<CampaignStatus, string> = {
  PLANNING: '筹备中',
  ACTIVE: '进行中',
  COMPLETED: '已结案',
};

export interface CampaignItem {
  id: string;
  clientId: string;
  name: string;
  status: CampaignStatus;
  period: string;
  description: string;
  subTeamId: string | null;
  subTeamName: string;
  isOwnTeam: boolean;
  canEdit: boolean;
  products: ProductCard[];
  tasks: ProjectItem[];
  videos: VideoItem[];
  skuCount: number;
  taskCount: number;
  videoCount: number;
  publishedCount: number;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignListResp {
  campaigns: CampaignItem[];
  subTeams: { id: string; name: string; isMember: boolean; visible: boolean }[];
  canManageTeams: boolean;
  mySubTeamIds: string[];
}

export interface SubTeamMemberInfo {
  username: string;
  displayName: string;
  role: string;
  roleLabel: string;
}

export interface SubTeamDetail {
  id: string;
  clientId: string;
  name: string;
  description: string;
  leadUsername: string | null;
  leadName: string | null;
  memberUsernames: string[];
  members: SubTeamMemberInfo[];
  campaignCount: number;
  taskCount: number;
  videoCount: number;
  publishedCount: number;
  sharedWithTeamIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SubTeamsPayload {
  canManage: boolean;
  mySubTeamIds: string[];
  visibleSubTeamIds: 'ALL' | string[];
  visibilityPairs: [string, string][];
  subTeams: SubTeamDetail[];
}

export function useCampaigns() {
  const { client } = useWorkspace();
  return useQuery({
    queryKey: [client.id, 'campaigns'],
    queryFn: () => request<CampaignListResp>(`/clients/${client.id}/campaigns`),
  });
}

export function useCampaignDetail(campId?: string) {
  const { client } = useWorkspace();
  return useQuery({
    queryKey: [client.id, 'campaign-detail', campId],
    queryFn: () => request<CampaignItem>(`/clients/${client.id}/campaigns/${campId}`),
    enabled: !!campId,
  });
}

export function useRefreshCampaigns() {
  const { client } = useWorkspace();
  const cache = useQueryClient();
  return () =>
    Promise.all([
      cache.invalidateQueries({ queryKey: [client.id, 'campaigns'] }),
      cache.invalidateQueries({ queryKey: [client.id, 'campaign-detail'] }),
      cache.invalidateQueries({ queryKey: [client.id, 'project-library'] }),
      cache.invalidateQueries({ queryKey: [client.id, 'video-library'] }),
      cache.invalidateQueries({ queryKey: [client.id, 'sub-teams'] }),
    ]);
}

export function useSubTeams() {
  const { client } = useWorkspace();
  return useQuery({
    queryKey: [client.id, 'sub-teams'],
    queryFn: () => request<SubTeamsPayload>(`/clients/${client.id}/sub-teams`),
  });
}

export function useRefreshSubTeams() {
  const { client } = useWorkspace();
  const cache = useQueryClient();
  return () =>
    Promise.all([
      cache.invalidateQueries({ queryKey: [client.id, 'sub-teams'] }),
      cache.invalidateQueries({ queryKey: [client.id, 'campaigns'] }),
      cache.invalidateQueries({ queryKey: [client.id, 'campaign-detail'] }),
      cache.invalidateQueries({ queryKey: [client.id, 'project-library'] }),
      cache.invalidateQueries({ queryKey: [client.id, 'video-library'] }),
      cache.invalidateQueries({ queryKey: ['team'] }),
    ]);
}
