import {
  FileText,
  FolderTree,
  Image,
  Inbox,
  LayoutDashboard,
  MessageSquare,
  Newspaper,
  PanelsTopLeft,
  Scale,
  Settings,
  ShieldCheck,
  Tags,
  Users,
  Video,
} from 'lucide-react';
import type { AdminIconKey } from '../types';

interface AdminIconProps {
  readonly name: AdminIconKey;
  readonly className?: string;
}

export function AdminIcon({ name, className = 'h-4 w-4' }: AdminIconProps) {
  switch (name) {
    case 'layout-dashboard':
      return <LayoutDashboard className={className} aria-hidden="true" />;
    case 'file-text':
      return <FileText className={className} aria-hidden="true" />;
    case 'newspaper':
      return <Newspaper className={className} aria-hidden="true" />;
    case 'video':
      return <Video className={className} aria-hidden="true" />;
    case 'scale':
      return <Scale className={className} aria-hidden="true" />;
    case 'users':
      return <Users className={className} aria-hidden="true" />;
    case 'folder-tree':
      return <FolderTree className={className} aria-hidden="true" />;
    case 'tags':
      return <Tags className={className} aria-hidden="true" />;
    case 'message-square':
      return <MessageSquare className={className} aria-hidden="true" />;
    case 'inbox':
      return <Inbox className={className} aria-hidden="true" />;
    case 'panels-top-left':
      return <PanelsTopLeft className={className} aria-hidden="true" />;
    case 'image':
      return <Image className={className} aria-hidden="true" />;
    case 'shield-check':
      return <ShieldCheck className={className} aria-hidden="true" />;
    case 'settings':
      return <Settings className={className} aria-hidden="true" />;
  }
}
