export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  content: string;
  createdAt: number;
  modelUsed?: string;
}

export interface JournalInteraction {
  id: string;
  userId: string;
  title: string;
  tags?: string[];
  summary?: string;
  mood?: string;
  isHidden?: boolean;
  mode: 'reflect' | 'summarize' | 'brainstorm';
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface VaultSecuritySettings {
  hasPin: boolean;
  pinHash?: string;
  pinSalt?: string;
  updatedAt?: number;
}

export interface AuthUserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  isAnonymous?: boolean;
}
