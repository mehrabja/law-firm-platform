/**
 * Strictly typed Supabase PostgreSQL Database schema definition.
 * Mirrors supabase/migrations/20260401000001..000004 (Phase 4).
 *
 * When a live Supabase project is provisioned, you can also verify/regenerate
 * types using:
 *   npx supabase gen types typescript --project-id <project-ref> > src/types/supabase.ts
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type AppRole = 'admin' | 'editor' | 'lawyer' | 'reviewer';
export type PublicationStatus = 'draft' | 'in_review' | 'published' | 'archived';
export type ConsultationStatus = 'new' | 'reviewing' | 'contacted' | 'completed' | 'archived';
export type CommentStatus = 'pending' | 'approved' | 'rejected' | 'spam';
export type CommentTargetType = 'article' | 'blog' | 'video';
export type VideoProcessingStatus = 'draft' | 'uploading' | 'processing' | 'ready' | 'errored';
export type CategoryScope = 'article' | 'blog' | 'video' | 'shared';
export type MediaVisibility = 'public' | 'private';
export type EditorialLayoutType = 'split' | 'monograph' | 'band';
export type PreferredContactMethod = 'phone' | 'email' | 'in_person' | 'video';

interface TableDef<Row, Insert, Update> {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
}

export interface Database {
  public: {
    Tables: {
      profiles: TableDef<
        {
          id: string;
          full_name: string;
          email: string;
          role: AppRole;
          is_active: boolean;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id: string;
          full_name?: string;
          email: string;
          role?: AppRole;
          is_active?: boolean;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          full_name?: string;
          email?: string;
          role?: AppRole;
          is_active?: boolean;
          avatar_url?: string | null;
          updated_at?: string;
        }
      >;
      site_settings: TableDef<
        {
          id: string;
          brand_name_fa: string;
          brand_name_en: string;
          tagline_fa: string;
          legal_disclaimer_fa: string;
          primary_phone: string;
          primary_email: string;
          primary_address: string;
          office_hours: string;
          social_links: Json;
          navigation_config: Json;
          seo_defaults: Json;
          prelaunch_mode: boolean;
          comments_enabled: boolean;
          last_publish_triggered_at: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          brand_name_fa: string;
          brand_name_en?: string;
          tagline_fa?: string;
          legal_disclaimer_fa?: string;
          primary_phone?: string;
          primary_email?: string;
          primary_address?: string;
          office_hours?: string;
          social_links?: Json;
          navigation_config?: Json;
          seo_defaults?: Json;
          prelaunch_mode?: boolean;
          comments_enabled?: boolean;
          last_publish_triggered_at?: string | null;
          updated_by?: string | null;
        },
        {
          brand_name_fa?: string;
          brand_name_en?: string;
          tagline_fa?: string;
          legal_disclaimer_fa?: string;
          primary_phone?: string;
          primary_email?: string;
          primary_address?: string;
          office_hours?: string;
          social_links?: Json;
          navigation_config?: Json;
          seo_defaults?: Json;
          prelaunch_mode?: boolean;
          comments_enabled?: boolean;
          last_publish_triggered_at?: string | null;
          updated_by?: string | null;
        }
      >;
      pages: TableDef<
        {
          id: string;
          slug: string;
          title: string;
          subtitle: string;
          hero_section: Json;
          sections: Json;
          status: PublicationStatus;
          is_demo: boolean;
          seo_title: string;
          seo_description: string;
          published_at: string | null;
          author_profile_id: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          slug: string;
          title: string;
          subtitle?: string;
          hero_section?: Json;
          sections?: Json;
          status?: PublicationStatus;
          is_demo?: boolean;
          seo_title?: string;
          seo_description?: string;
          published_at?: string | null;
          author_profile_id?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
        },
        {
          slug?: string;
          title?: string;
          subtitle?: string;
          hero_section?: Json;
          sections?: Json;
          status?: PublicationStatus;
          is_demo?: boolean;
          seo_title?: string;
          seo_description?: string;
          published_at?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
        }
      >;
      practice_areas: TableDef<
        {
          id: string;
          slug: string;
          display_order: number;
          title: string;
          english_subtitle: string;
          summary: string;
          intro: string;
          editorial_layout: EditorialLayoutType;
          scope_of_services: Json;
          matters_handled: Json;
          firm_approach: Json;
          key_deliverables: Json;
          cover_media_id: string | null;
          status: PublicationStatus;
          featured: boolean;
          is_demo: boolean;
          seo_title: string;
          seo_description: string;
          published_at: string | null;
          created_by: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          slug: string;
          display_order?: number;
          title: string;
          english_subtitle?: string;
          summary?: string;
          intro?: string;
          editorial_layout?: EditorialLayoutType;
          scope_of_services?: Json;
          matters_handled?: Json;
          firm_approach?: Json;
          key_deliverables?: Json;
          cover_media_id?: string | null;
          status?: PublicationStatus;
          featured?: boolean;
          is_demo?: boolean;
          seo_title?: string;
          seo_description?: string;
          published_at?: string | null;
          created_by?: string | null;
        },
        {
          slug?: string;
          display_order?: number;
          title?: string;
          english_subtitle?: string;
          summary?: string;
          intro?: string;
          editorial_layout?: EditorialLayoutType;
          scope_of_services?: Json;
          matters_handled?: Json;
          firm_approach?: Json;
          key_deliverables?: Json;
          cover_media_id?: string | null;
          status?: PublicationStatus;
          featured?: boolean;
          is_demo?: boolean;
          seo_title?: string;
          seo_description?: string;
          published_at?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
        }
      >;
      lawyers: TableDef<
        {
          id: string;
          profile_id: string | null;
          slug: string;
          full_name: string;
          english_name: string;
          role_title: string;
          seniority_label: string;
          short_bio: string;
          full_bio: Json;
          focus_areas: Json;
          education: Json;
          experience: Json;
          memberships: Json;
          languages: Json;
          public_email: string | null;
          public_phone: string | null;
          portrait_media_id: string | null;
          verified_credentials: boolean;
          status: PublicationStatus;
          featured: boolean;
          is_demo: boolean;
          seo_title: string;
          seo_description: string;
          published_at: string | null;
          created_by: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          profile_id?: string | null;
          slug: string;
          full_name: string;
          english_name?: string;
          role_title?: string;
          seniority_label?: string;
          short_bio?: string;
          full_bio?: Json;
          focus_areas?: Json;
          education?: Json;
          experience?: Json;
          memberships?: Json;
          languages?: Json;
          public_email?: string | null;
          public_phone?: string | null;
          portrait_media_id?: string | null;
          verified_credentials?: boolean;
          status?: PublicationStatus;
          featured?: boolean;
          is_demo?: boolean;
          seo_title?: string;
          seo_description?: string;
          published_at?: string | null;
          created_by?: string | null;
        },
        {
          profile_id?: string | null;
          slug?: string;
          full_name?: string;
          english_name?: string;
          role_title?: string;
          seniority_label?: string;
          short_bio?: string;
          full_bio?: Json;
          focus_areas?: Json;
          education?: Json;
          experience?: Json;
          memberships?: Json;
          languages?: Json;
          public_email?: string | null;
          public_phone?: string | null;
          portrait_media_id?: string | null;
          verified_credentials?: boolean;
          status?: PublicationStatus;
          featured?: boolean;
          is_demo?: boolean;
          seo_title?: string;
          seo_description?: string;
          published_at?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
        }
      >;
      legal_articles: TableDef<
        {
          id: string;
          slug: string;
          title: string;
          subtitle: string;
          excerpt: string;
          body_json: Json;
          key_takeaways: Json;
          legal_disclaimer: string;
          reading_minutes: number;
          author_lawyer_id: string | null;
          primary_category_id: string | null;
          cover_media_id: string | null;
          status: PublicationStatus;
          featured: boolean;
          is_demo: boolean;
          seo_title: string;
          seo_description: string;
          published_at: string | null;
          created_by: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          slug: string;
          title: string;
          subtitle?: string;
          excerpt?: string;
          body_json?: Json;
          key_takeaways?: Json;
          legal_disclaimer?: string;
          reading_minutes?: number;
          author_lawyer_id?: string | null;
          primary_category_id?: string | null;
          cover_media_id?: string | null;
          status?: PublicationStatus;
          featured?: boolean;
          is_demo?: boolean;
          seo_title?: string;
          seo_description?: string;
          published_at?: string | null;
          created_by?: string | null;
        },
        {
          slug?: string;
          title?: string;
          subtitle?: string;
          excerpt?: string;
          body_json?: Json;
          key_takeaways?: Json;
          legal_disclaimer?: string;
          reading_minutes?: number;
          author_lawyer_id?: string | null;
          primary_category_id?: string | null;
          cover_media_id?: string | null;
          status?: PublicationStatus;
          featured?: boolean;
          is_demo?: boolean;
          seo_title?: string;
          seo_description?: string;
          published_at?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
        }
      >;
      blog_posts: TableDef<
        {
          id: string;
          slug: string;
          title: string;
          excerpt: string;
          body_json: Json;
          reading_minutes: number;
          author_lawyer_id: string | null;
          primary_category_id: string | null;
          cover_media_id: string | null;
          status: PublicationStatus;
          featured: boolean;
          is_demo: boolean;
          seo_title: string;
          seo_description: string;
          published_at: string | null;
          created_by: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          slug: string;
          title: string;
          excerpt?: string;
          body_json?: Json;
          reading_minutes?: number;
          author_lawyer_id?: string | null;
          primary_category_id?: string | null;
          cover_media_id?: string | null;
          status?: PublicationStatus;
          featured?: boolean;
          is_demo?: boolean;
          seo_title?: string;
          seo_description?: string;
          published_at?: string | null;
          created_by?: string | null;
        },
        {
          slug?: string;
          title?: string;
          excerpt?: string;
          body_json?: Json;
          reading_minutes?: number;
          author_lawyer_id?: string | null;
          primary_category_id?: string | null;
          cover_media_id?: string | null;
          status?: PublicationStatus;
          featured?: boolean;
          is_demo?: boolean;
          seo_title?: string;
          seo_description?: string;
          published_at?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
        }
      >;
      educational_videos: TableDef<
        {
          id: string;
          slug: string;
          title: string;
          summary: string;
          description: string;
          key_takeaways: Json;
          primary_category_id: string | null;
          presenter_lawyer_id: string | null;
          cover_media_id: string | null;
          duration_display: string;
          duration_seconds: number | null;
          mux_upload_id: string | null;
          mux_asset_id: string | null;
          mux_playback_id: string | null;
          processing_status: VideoProcessingStatus;
          last_mux_event_id: string | null;
          last_mux_event_digest: string | null;
          status: PublicationStatus;
          featured: boolean;
          is_demo: boolean;
          seo_title: string;
          seo_description: string;
          published_at: string | null;
          created_by: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          slug: string;
          title: string;
          summary?: string;
          description?: string;
          key_takeaways?: Json;
          primary_category_id?: string | null;
          presenter_lawyer_id?: string | null;
          cover_media_id?: string | null;
          duration_display?: string;
          duration_seconds?: number | null;
          mux_upload_id?: string | null;
          mux_asset_id?: string | null;
          mux_playback_id?: string | null;
          processing_status?: VideoProcessingStatus;
          last_mux_event_digest?: string | null;
          status?: PublicationStatus;
          featured?: boolean;
          is_demo?: boolean;
          seo_title?: string;
          seo_description?: string;
          published_at?: string | null;
          created_by?: string | null;
        },
        {
          slug?: string;
          title?: string;
          summary?: string;
          description?: string;
          key_takeaways?: Json;
          primary_category_id?: string | null;
          presenter_lawyer_id?: string | null;
          cover_media_id?: string | null;
          duration_display?: string;
          duration_seconds?: number | null;
          mux_upload_id?: string | null;
          mux_asset_id?: string | null;
          mux_playback_id?: string | null;
          processing_status?: VideoProcessingStatus;
          last_mux_event_id?: string | null;
          last_mux_event_digest?: string | null;
          status?: PublicationStatus;
          featured?: boolean;
          is_demo?: boolean;
          seo_title?: string;
          seo_description?: string;
          published_at?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
        }
      >;
      categories: TableDef<
        {
          id: string;
          slug: string;
          name: string;
          description: string;
          scope: CategoryScope;
          sort_order: number;
          is_demo: boolean;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          slug: string;
          name: string;
          description?: string;
          scope?: CategoryScope;
          sort_order?: number;
          is_demo?: boolean;
        },
        {
          slug?: string;
          name?: string;
          description?: string;
          scope?: CategoryScope;
          sort_order?: number;
          is_demo?: boolean;
        }
      >;
      tags: TableDef<
        {
          id: string;
          slug: string;
          name: string;
          is_demo: boolean;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          slug: string;
          name: string;
          is_demo?: boolean;
        },
        {
          slug?: string;
          name?: string;
          is_demo?: boolean;
        }
      >;
      article_tags: TableDef<
        { article_id: string; tag_id: string; created_at: string },
        { article_id: string; tag_id: string },
        never
      >;
      blog_tags: TableDef<
        { blog_post_id: string; tag_id: string; created_at: string },
        { blog_post_id: string; tag_id: string },
        never
      >;
      article_categories: TableDef<
        { article_id: string; category_id: string },
        { article_id: string; category_id: string },
        never
      >;
      blog_categories: TableDef<
        { blog_post_id: string; category_id: string },
        { blog_post_id: string; category_id: string },
        never
      >;
      lawyer_practice_areas: TableDef<
        { lawyer_id: string; practice_area_id: string },
        { lawyer_id: string; practice_area_id: string },
        never
      >;
      article_practice_areas: TableDef<
        { article_id: string; practice_area_id: string },
        { article_id: string; practice_area_id: string },
        never
      >;
      video_practice_areas: TableDef<
        { video_id: string; practice_area_id: string },
        { video_id: string; practice_area_id: string },
        never
      >;
      video_related_articles: TableDef<
        { video_id: string; article_id: string },
        { video_id: string; article_id: string },
        never
      >;
      faqs: TableDef<
        {
          id: string;
          group_slug: string;
          group_title: string;
          question: string;
          answer: string;
          practice_area_id: string | null;
          sort_order: number;
          status: PublicationStatus;
          is_demo: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          group_slug?: string;
          group_title?: string;
          question: string;
          answer: string;
          practice_area_id?: string | null;
          sort_order?: number;
          status?: PublicationStatus;
          is_demo?: boolean;
          created_by?: string | null;
        },
        {
          group_slug?: string;
          group_title?: string;
          question?: string;
          answer?: string;
          practice_area_id?: string | null;
          sort_order?: number;
          status?: PublicationStatus;
          is_demo?: boolean;
        }
      >;
      testimonials: TableDef<
        {
          id: string;
          client_label: string;
          client_role: string;
          quote: string;
          practice_area_id: string | null;
          has_consent: boolean;
          is_approved: boolean;
          approved_by: string | null;
          approved_at: string | null;
          status: PublicationStatus;
          is_demo: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          client_label: string;
          client_role?: string;
          quote: string;
          practice_area_id?: string | null;
          has_consent?: boolean;
          is_approved?: boolean;
          status?: PublicationStatus;
          is_demo?: boolean;
          created_by?: string | null;
        },
        {
          client_label?: string;
          client_role?: string;
          quote?: string;
          practice_area_id?: string | null;
          has_consent?: boolean;
          is_approved?: boolean;
          approved_by?: string | null;
          approved_at?: string | null;
          status?: PublicationStatus;
          is_demo?: boolean;
        }
      >;
      case_studies: TableDef<
        {
          id: string;
          slug: string;
          title: string;
          practice_area_id: string | null;
          summary: string;
          anonymized_outcome: string;
          body_json: Json;
          verified_by_firm: boolean;
          status: PublicationStatus;
          is_demo: boolean;
          seo_title: string;
          seo_description: string;
          published_at: string | null;
          created_by: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          slug: string;
          title: string;
          practice_area_id?: string | null;
          summary?: string;
          anonymized_outcome?: string;
          body_json?: Json;
          verified_by_firm?: boolean;
          status?: PublicationStatus;
          is_demo?: boolean;
          seo_title?: string;
          seo_description?: string;
          published_at?: string | null;
          created_by?: string | null;
        },
        {
          slug?: string;
          title?: string;
          practice_area_id?: string | null;
          summary?: string;
          anonymized_outcome?: string;
          body_json?: Json;
          verified_by_firm?: boolean;
          status?: PublicationStatus;
          is_demo?: boolean;
          seo_title?: string;
          seo_description?: string;
          published_at?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
        }
      >;
      offices: TableDef<
        {
          id: string;
          slug: string;
          name: string;
          city: string;
          role_label: string;
          address: string;
          postal_note: string;
          phone_display: string;
          phone_href: string;
          email: string;
          hours: string;
          appointment_note: string;
          services_available: Json;
          cover_media_id: string | null;
          sort_order: number;
          status: PublicationStatus;
          is_demo: boolean;
          seo_title: string;
          seo_description: string;
          published_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          slug: string;
          name: string;
          city: string;
          role_label?: string;
          address?: string;
          postal_note?: string;
          phone_display?: string;
          phone_href?: string;
          email?: string;
          hours?: string;
          appointment_note?: string;
          services_available?: Json;
          cover_media_id?: string | null;
          sort_order?: number;
          status?: PublicationStatus;
          is_demo?: boolean;
          seo_title?: string;
          seo_description?: string;
          published_at?: string | null;
        },
        {
          slug?: string;
          name?: string;
          city?: string;
          role_label?: string;
          address?: string;
          postal_note?: string;
          phone_display?: string;
          phone_href?: string;
          email?: string;
          hours?: string;
          appointment_note?: string;
          services_available?: Json;
          cover_media_id?: string | null;
          sort_order?: number;
          status?: PublicationStatus;
          is_demo?: boolean;
          seo_title?: string;
          seo_description?: string;
          published_at?: string | null;
        }
      >;
      consultation_requests: TableDef<
        {
          id: string;
          full_name: string;
          phone: string;
          normalized_phone: string;
          email: string | null;
          practice_area_slug: string | null;
          preferred_contact_method: PreferredContactMethod;
          summary: string;
          privacy_consent: boolean;
          status: ConsultationStatus;
          assigned_lawyer_id: string | null;
          internal_notes: string;
          ip_hash: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          full_name: string;
          phone: string;
          normalized_phone?: string;
          email?: string | null;
          practice_area_slug?: string | null;
          preferred_contact_method?: PreferredContactMethod;
          summary: string;
          privacy_consent: boolean;
          status?: ConsultationStatus;
          assigned_lawyer_id?: string | null;
          internal_notes?: string;
          ip_hash?: string | null;
        },
        {
          status?: ConsultationStatus;
          assigned_lawyer_id?: string | null;
          internal_notes?: string;
        }
      >;
      comments: TableDef<
        {
          id: string;
          target_type: CommentTargetType;
          target_id: string;
          author_name: string;
          author_email: string;
          body: string;
          status: CommentStatus;
          moderated_by: string | null;
          moderated_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          target_type: CommentTargetType;
          target_id: string;
          author_name: string;
          author_email: string;
          body: string;
          status?: CommentStatus;
        },
        {
          status?: CommentStatus;
          moderated_by?: string | null;
          moderated_at?: string | null;
        }
      >;
      activity_logs: TableDef<
        {
          id: string;
          actor_profile_id: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          metadata: Json;
          created_at: string;
        },
        {
          id?: string;
          actor_profile_id?: string | null;
          action: string;
          entity_type: string;
          entity_id?: string | null;
          metadata?: Json;
        },
        never
      >;
      media_metadata: TableDef<
        {
          id: string;
          bucket_id: 'public-media' | 'private-documents';
          storage_path: string;
          file_name: string;
          mime_type: string;
          size_bytes: number;
          width: number | null;
          height: number | null;
          alt_text: string;
          caption: string | null;
          visibility: MediaVisibility;
          uploaded_by: string | null;
          is_demo: boolean;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          bucket_id: 'public-media' | 'private-documents';
          storage_path: string;
          file_name: string;
          mime_type: string;
          size_bytes: number;
          width?: number | null;
          height?: number | null;
          alt_text?: string;
          caption?: string | null;
          visibility?: MediaVisibility;
          uploaded_by?: string | null;
          is_demo?: boolean;
        },
        {
          alt_text?: string;
          caption?: string | null;
          width?: number | null;
          height?: number | null;
        }
      >;
    };
    Views: {
      public_site_settings: {
        Row: {
          id: string;
          brand_name_fa: string;
          brand_name_en: string;
          tagline_fa: string;
          legal_disclaimer_fa: string;
          primary_phone: string;
          primary_email: string;
          primary_address: string;
          office_hours: string;
          social_links: Json;
          navigation_config: Json;
          seo_defaults: Json;
          prelaunch_mode: boolean;
          comments_enabled: boolean;
          updated_at: string;
        };
        Relationships: [];
      };
      public_pages: {
        Row: Omit<
          Database['public']['Tables']['pages']['Row'],
          'status' | 'author_profile_id' | 'reviewed_by' | 'reviewed_at' | 'created_at'
        >;
        Relationships: [];
      };
      public_practice_areas: {
        Row: Omit<
          Database['public']['Tables']['practice_areas']['Row'],
          'status' | 'created_by' | 'reviewed_by' | 'reviewed_at' | 'created_at'
        >;
        Relationships: [];
      };
      public_lawyers: {
        Row: Omit<
          Database['public']['Tables']['lawyers']['Row'],
          'profile_id' | 'status' | 'created_by' | 'reviewed_by' | 'reviewed_at' | 'created_at'
        >;
        Relationships: [];
      };
      public_legal_articles: {
        Row: Omit<
          Database['public']['Tables']['legal_articles']['Row'],
          'status' | 'created_by' | 'reviewed_by' | 'reviewed_at' | 'created_at'
        >;
        Relationships: [];
      };
      public_blog_posts: {
        Row: Omit<
          Database['public']['Tables']['blog_posts']['Row'],
          'status' | 'created_by' | 'reviewed_by' | 'reviewed_at' | 'created_at'
        >;
        Relationships: [];
      };
      public_educational_videos: {
        Row: Omit<
          Database['public']['Tables']['educational_videos']['Row'],
          'mux_upload_id' | 'mux_asset_id' | 'last_mux_event_id' | 'last_mux_event_digest' | 'status' | 'created_by' | 'reviewed_by' | 'reviewed_at' | 'created_at'
        >;
        Relationships: [];
      };
      public_faqs: {
        Row: Omit<
          Database['public']['Tables']['faqs']['Row'],
          'status' | 'created_by' | 'created_at'
        >;
        Relationships: [];
      };
      public_testimonials: {
        Row: {
          id: string;
          client_label: string;
          client_role: string;
          quote: string;
          practice_area_id: string | null;
          is_demo: boolean;
          created_at: string;
        };
        Relationships: [];
      };
      public_case_studies: {
        Row: Omit<
          Database['public']['Tables']['case_studies']['Row'],
          'verified_by_firm' | 'status' | 'created_by' | 'reviewed_by' | 'reviewed_at' | 'created_at'
        >;
        Relationships: [];
      };
      public_comments: {
        Row: {
          id: string;
          target_type: CommentTargetType;
          target_id: string;
          author_name: string;
          body: string;
          created_at: string;
        };
        Relationships: [];
      };
      public_offices: {
        Row: Omit<Database['public']['Tables']['offices']['Row'], 'status' | 'created_at'>;
        Relationships: [];
      };
    };
    Functions: {
      consume_public_rate_limit: {
        Args: {
          p_scope: string;
          p_ip_hash: string;
          p_max_requests: number;
          p_window_seconds: number;
        };
        Returns: {
          allowed: boolean;
          retry_after_seconds: number;
          request_count: number;
        }[];
      };
      claim_publish_rebuild: {
        Args: {
          p_claim_token: string;
          p_cooldown_seconds: number;
          p_lock_seconds: number;
        };
        Returns: {
          allowed: boolean;
          retry_after_seconds: number;
        }[];
      };
      complete_publish_rebuild: {
        Args: {
          p_claim_token: string;
          p_succeeded: boolean;
        };
        Returns: boolean;
      };
    };
    Enums: {
      app_role: AppRole;
      publication_status: PublicationStatus;
      consultation_status: ConsultationStatus;
      comment_status: CommentStatus;
      comment_target_type: CommentTargetType;
      video_processing_status: VideoProcessingStatus;
      category_scope: CategoryScope;
      media_visibility: MediaVisibility;
      editorial_layout_type: EditorialLayoutType;
    };
    CompositeTypes: Record<string, never>;
  };
}
