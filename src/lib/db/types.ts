/**
 * Row types for the public schema. Hand-maintained: keep in sync with database/migrations
 * (see docs/DATABASE_SCHEMA.md).
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Relationship<Table extends string, Column extends string, Referenced extends string> = {
  foreignKeyName: `${Table}_${Column}_fkey`;
  columns: [Column];
  isOneToOne: false;
  referencedRelation: Referenced;
  referencedColumns: ["id"];
};

type Table<
  Row,
  Required extends keyof Row,
  Rels extends Relationship<string, string, string>[] = [],
  Optional extends keyof Row = Exclude<keyof Row, Required>,
> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Pick<Row, Optional>>;
  Update: Partial<Row>;
  Relationships: Rels;
};

export type PlanRow = {
  id: string;
  name: string;
  monthly_credits: number;
  max_brands: number;
  max_projects: number;
  sort_order: number;
  updated_at: string;
};

export type AIFeatureRow = {
  id: string;
  name: string;
  credit_cost: number;
  enabled: boolean;
  updated_at: string;
};

export type ProfileRow = {
  id: string;
  email: string | null;
  display_name: string | null;
  avatar_url: string | null;
  locale: "en" | "tr";
  plan_id: string;
  is_suspended: boolean;
  username: string;
  bio: string | null;
  follower_count: number;
  following_count: number;
  /** Weekly digest email (opt-in). */
  digest_opt_in: boolean;
  digest_sent_at: string | null;
  created_at: string;
  updated_at: string;
};

export type UserRoleRow = { user_id: string; role: "admin"; granted_at: string; granted_by: string | null };

export type BrandRow = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  industry: string | null;
  target_audience: string | null;
  tone_of_voice: string | null;
  brand_personality: string | null;
  preferred_language: string;
  brand_colors: string[];
  typography: string | null;
  preferred_phrases: string[];
  forbidden_phrases: string[];
  products: string | null;
  website_url: string | null;
  logo_file: string | null;
  created_at: string;
  updated_at: string;
};

export type ProjectRow = {
  id: string;
  user_id: string;
  brand_id: string | null;
  title: string;
  description: string | null;
  project_type: "campaign" | "social" | "visual" | "brand" | "other";
  status: "active" | "archived";
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CampaignRow = {
  id: string;
  user_id: string;
  project_id: string | null;
  brand_id: string | null;
  title: string;
  objective: string;
  platform: string;
  input_data: Json;
  status: "draft" | "generated";
  workflow_stage: WorkflowStage;
  created_at: string;
  updated_at: string;
};

export type WorkflowStage = "draft" | "review" | "approved" | "published";

/** Comment or approval left by a client on a presentation link. */
export type ShareFeedbackRow = { id: string; token: string; slide: number; kind: "comment" | "approval"; author_name: string; body: string; created_at: string };

/** A/B headline poll shared by link; votes are anonymous hashes. */
export type PollRow = { id: string; token: string; user_id: string; asset_id: string | null; question: string; options: string[]; closed_at: string | null; created_at: string };

/** Shareable brand guide link. */
export type BrandGuideRow = { token: string; brand_id: string; user_id: string; view_count: number; created_at: string };

export type AssetType = "campaign" | "visual_prompt" | "assistant_note" | "text" | "scene_3d" | "brand_check";

export type GeneratedAssetRow = {
  id: string;
  user_id: string;
  project_id: string | null;
  brand_id: string | null;
  campaign_id: string | null;
  asset_type: AssetType;
  title: string;
  content: Json;
  search_text: string;
  metadata: Json;
  provider: string | null;
  model: string | null;
  is_favorite: boolean;
  created_at: string;
  updated_at: string;
};

export type PromptTemplateRow = {
  id: string;
  user_id: string | null;
  title: string;
  description: string | null;
  category: string;
  template: string;
  variables: string[];
  language: string;
  tags: string[];
  visibility: "private" | "public" | "system";
  like_count: number;
  fork_count: number;
  comment_count: number;
  source_template_id: string | null;
  published_at: string | null;
  hidden_at: string | null;
  created_at: string;
  updated_at: string;
};

/** Public author data (the `profile_cards` view — never includes email). */
export type ProfileCard = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  follower_count: number;
  following_count: number;
  created_at: string;
};

export type PostKind = "campaign" | "visual_prompt" | "scene_3d";

export type CommunityPostRow = {
  id: string;
  user_id: string;
  source_asset_id: string | null;
  kind: PostKind;
  title: string;
  caption: string | null;
  content: Json;
  tags: string[];
  like_count: number;
  comment_count: number;
  hidden_at: string | null;
  /** Set when the post was entered into a challenge (once, at publish time). */
  challenge_id: string | null;
  /** Shown first on the author's profile (max three). */
  pinned: boolean;
  created_at: string;
};

export type ChallengeKind = "any" | PostKind;

export type ChallengeRow = {
  id: string;
  title_en: string;
  title_tr: string;
  body_en: string;
  body_tr: string;
  kind: ChallengeKind;
  starts_at: string;
  ends_at: string;
  created_by: string | null;
  created_at: string;
};

/** Presentation link for a campaign; the token is the URL secret. */
export type ShareLinkRow = {
  token: string;
  asset_id: string;
  user_id: string;
  view_count: number;
  created_at: string;
};

export type CommentRow = {
  id: string;
  user_id: string;
  target_type: "post" | "prompt";
  target_id: string;
  body: string;
  hidden_at: string | null;
  created_at: string;
};

export type NotificationType =
  | "prompt_like"
  | "post_like"
  | "prompt_comment"
  | "post_comment"
  | "follow"
  | "prompt_fork"
  | "share_comment"
  | "share_approval";

export type NotificationRow = {
  id: number;
  user_id: string;
  actor_id: string | null;
  type: NotificationType;
  target_type: "prompt" | "post" | "user" | "asset" | null;
  target_id: string | null;
  read_at: string | null;
  created_at: string;
};

export type ReportReason = "spam" | "abuse" | "sexual" | "copyright" | "other";
export type ReportTarget = "prompt" | "post" | "comment" | "user";

export type ContactMessageRow = {
  id: string;
  name: string;
  email: string;
  topic: string;
  message: string;
  created_at: string;
};

export type AdminAuditLogRow = {
  id: number;
  actor_id: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  details: Json;
  created_at: string;
};

export type GenerationJobRow = {
  id: string;
  user_id: string;
  feature: string;
  provider: string;
  model: string;
  status: "running" | "succeeded" | "failed";
  idempotency_key: string;
  input_metadata: Json;
  output_asset_id: string | null;
  usage_units: number;
  error_code: string | null;
  created_at: string;
  completed_at: string | null;
};

export type UsageLedgerRow = {
  id: number;
  user_id: string;
  job_id: string | null;
  event_type: "reserve" | "release" | "adjustment";
  units: number;
  period: string;
  idempotency_key: string;
  metadata: Json;
  created_at: string;
};

export type Database = {
  vyra_app: {
    Tables: {
      plans: Table<PlanRow, "id" | "name" | "monthly_credits" | "max_brands" | "max_projects">;
      ai_features: Table<AIFeatureRow, "id" | "name" | "credit_cost">;
      profiles: Table<ProfileRow, "id", [Relationship<"profiles", "plan_id", "plans">]>;
      user_roles: Table<UserRoleRow, "user_id" | "role">;
      brands: Table<BrandRow, "name">;
      projects: Table<ProjectRow, "title", [Relationship<"projects", "brand_id", "brands">]>;
      campaigns: Table<
        CampaignRow,
        "title" | "objective" | "platform" | "input_data",
        [Relationship<"campaigns", "project_id", "projects">, Relationship<"campaigns", "brand_id", "brands">]
      >;
      generated_assets: Table<
        GeneratedAssetRow,
        "asset_type" | "title" | "content",
        [
          Relationship<"generated_assets", "project_id", "projects">,
          Relationship<"generated_assets", "brand_id", "brands">,
          Relationship<"generated_assets", "campaign_id", "campaigns">,
        ]
      >;
      prompt_templates: Table<PromptTemplateRow, "title" | "category" | "template">;
      contact_messages: Table<ContactMessageRow, "name" | "email" | "message">;
      admin_audit_logs: Table<AdminAuditLogRow, "action" | "target_type">;
      generation_jobs: Table<
        GenerationJobRow,
        "user_id" | "feature" | "provider" | "model" | "idempotency_key" | "usage_units",
        [Relationship<"generation_jobs", "output_asset_id", "generated_assets">]
      >;
      usage_ledger: Table<UsageLedgerRow, "user_id" | "event_type" | "units" | "period" | "idempotency_key">;
    };
    Views: { [_ in never]: never };
    Functions: {
      is_admin: { Args: Record<string, never>; Returns: boolean };
      get_my_usage: { Args: Record<string, never>; Returns: Json };
      reserve_generation: {
        Args: {
          p_user_id: string;
          p_feature: string;
          p_idempotency_key: string;
          p_provider: string;
          p_model: string;
          p_input_metadata?: Json;
        };
        Returns: Json;
      };
      complete_generation: {
        Args: {
          p_job_id: string;
          p_asset_type: string;
          p_title: string;
          p_content: Json;
          p_search_text: string;
          p_metadata?: Json;
          p_project_id?: string | null;
          p_brand_id?: string | null;
          p_campaign_id?: string | null;
        };
        Returns: string;
      };
      fail_generation: {
        Args: { p_job_id: string; p_error_code: string; p_refund?: boolean };
        Returns: undefined;
      };
      admin_usage_summary: { Args: { p_days?: number }; Returns: Json };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
