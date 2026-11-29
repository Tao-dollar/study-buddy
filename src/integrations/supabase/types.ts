export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      admin_users: {
        Row: {
          created_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      announcements: {
        Row: {
          body: string;
          created_at: string;
          created_by: string | null;
          ends_at: string | null;
          id: string;
          is_active: boolean;
          starts_at: string | null;
          title: string;
          updated_at: string;
        };
        Insert: {
          body: string;
          created_at?: string;
          created_by?: string | null;
          ends_at?: string | null;
          id?: string;
          is_active?: boolean;
          starts_at?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          created_by?: string | null;
          ends_at?: string | null;
          id?: string;
          is_active?: boolean;
          starts_at?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      app_settings: {
        Row: {
          default_notify_class_minutes: number;
          default_notify_deadline_day: boolean;
          default_notify_deadline_hour: boolean;
          default_notify_reading: boolean;
          id: boolean;
          maintenance_message: string;
          maintenance_mode: boolean;
          updated_at: string;
        };
        Insert: {
          default_notify_class_minutes?: number;
          default_notify_deadline_day?: boolean;
          default_notify_deadline_hour?: boolean;
          default_notify_reading?: boolean;
          id?: boolean;
          maintenance_message?: string;
          maintenance_mode?: boolean;
          updated_at?: string;
        };
        Update: {
          default_notify_class_minutes?: number;
          default_notify_deadline_day?: boolean;
          default_notify_deadline_hour?: boolean;
          default_notify_reading?: boolean;
          id?: boolean;
          maintenance_message?: string;
          maintenance_mode?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      courses: {
        Row: {
          code: string;
          color: string;
          created_at: string;
          id: string;
          lecturer: string | null;
          title: string | null;
          user_id: string;
        };
        Insert: {
          code: string;
          color?: string;
          created_at?: string;
          id?: string;
          lecturer?: string | null;
          title?: string | null;
          user_id?: string;
        };
        Update: {
          code?: string;
          color?: string;
          created_at?: string;
          id?: string;
          lecturer?: string | null;
          title?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      daily_tips: {
        Row: {
          content: string;
          created_at: string;
          day_of_week: number;
          id: string;
          is_active: boolean;
          updated_at: string;
        };
        Insert: {
          content: string;
          created_at?: string;
          day_of_week: number;
          id?: string;
          is_active?: boolean;
          updated_at?: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          day_of_week?: number;
          id?: string;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          body: string | null;
          created_at: string;
          id: string;
          link: string | null;
          read_at: string | null;
          source_id: string | null;
          source_type: string | null;
          title: string;
          user_id: string;
        };
        Insert: {
          body?: string | null;
          created_at?: string;
          id?: string;
          link?: string | null;
          read_at?: string | null;
          source_id?: string | null;
          source_type?: string | null;
          title: string;
          user_id?: string;
        };
        Update: {
          body?: string | null;
          created_at?: string;
          id?: string;
          link?: string | null;
          read_at?: string | null;
          source_id?: string | null;
          source_type?: string | null;
          title?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          church_unit: string | null;
          course_count: number | null;
          course_of_study: string | null;
          created_at: string;
          id: string;
          level: string | null;
          name: string | null;
          notify_class_minutes: number;
          notify_deadline_day: boolean;
          notify_deadline_hour: boolean;
          notify_reading: boolean;
          onboarded: boolean;
          preferred_study_times: string[] | null;
          reminder_time_of_day: string | null;
          reduce_motion: boolean;
          share_streaks: boolean;
          slot_minutes: number;
          theme: string;
          text_size: string;
          timetable_end: string;
          timetable_start: string;
          university: string | null;
          updated_at: string;
        };
        Insert: {
          church_unit?: string | null;
          course_count?: number | null;
          course_of_study?: string | null;
          created_at?: string;
          id: string;
          level?: string | null;
          name?: string | null;
          notify_class_minutes?: number;
          notify_deadline_day?: boolean;
          notify_deadline_hour?: boolean;
          notify_reading?: boolean;
          onboarded?: boolean;
          preferred_study_times?: string[] | null;
          reminder_time_of_day?: string | null;
          reduce_motion?: boolean;
          share_streaks?: boolean;
          slot_minutes?: number;
          theme?: string;
          text_size?: string;
          timetable_end?: string;
          timetable_start?: string;
          university?: string | null;
          updated_at?: string;
        };
        Update: {
          church_unit?: string | null;
          course_count?: number | null;
          course_of_study?: string | null;
          created_at?: string;
          id?: string;
          level?: string | null;
          name?: string | null;
          notify_class_minutes?: number;
          notify_deadline_day?: boolean;
          notify_deadline_hour?: boolean;
          notify_reading?: boolean;
          onboarded?: boolean;
          preferred_study_times?: string[] | null;
          reminder_time_of_day?: string | null;
          reduce_motion?: boolean;
          share_streaks?: boolean;
          slot_minutes?: number;
          theme?: string;
          text_size?: string;
          timetable_end?: string;
          timetable_start?: string;
          university?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          endpoint: string;
          id: string;
          p256dh: string;
          time_zone: string;
          user_id: string;
        };
        Insert: {
          auth: string;
          created_at?: string;
          endpoint: string;
          id?: string;
          p256dh: string;
          time_zone?: string;
          user_id?: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          endpoint?: string;
          id?: string;
          p256dh?: string;
          time_zone?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      push_notification_deliveries: {
        Row: {
          alert_key: string;
          created_at: string;
          id: string;
          sent_at: string | null;
          subscription_id: string;
        };
        Insert: {
          alert_key: string;
          created_at?: string;
          id?: string;
          sent_at?: string | null;
          subscription_id: string;
        };
        Update: {
          alert_key?: string;
          created_at?: string;
          id?: string;
          sent_at?: string | null;
          subscription_id?: string;
        };
        Relationships: [];
      };
      reading_goals: {
        Row: {
          active: boolean;
          course_code: string;
          created_at: string;
          id: string;
          minutes_per_session: number;
          preferred_days: number[] | null;
          preferred_time: string | null;
          sessions_per_week: number;
          user_id: string;
        };
        Insert: {
          active?: boolean;
          course_code: string;
          created_at?: string;
          id?: string;
          minutes_per_session?: number;
          preferred_days?: number[] | null;
          preferred_time?: string | null;
          sessions_per_week?: number;
          user_id?: string;
        };
        Update: {
          active?: boolean;
          course_code?: string;
          created_at?: string;
          id?: string;
          minutes_per_session?: number;
          preferred_days?: number[] | null;
          preferred_time?: string | null;
          sessions_per_week?: number;
          user_id?: string;
        };
        Relationships: [];
      };
      reading_sessions: {
        Row: {
          completed_at: string | null;
          created_at: string;
          goal_id: string | null;
          id: string;
          minutes_done: number | null;
          scheduled_at: string;
          started_at: string | null;
          user_id: string;
        };
        Insert: {
          completed_at?: string | null;
          created_at?: string;
          goal_id?: string | null;
          id?: string;
          minutes_done?: number | null;
          scheduled_at: string;
          started_at?: string | null;
          user_id?: string;
        };
        Update: {
          completed_at?: string | null;
          created_at?: string;
          goal_id?: string | null;
          id?: string;
          minutes_done?: number | null;
          scheduled_at?: string;
          started_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reading_sessions_goal_id_fkey";
            columns: ["goal_id"];
            isOneToOne: false;
            referencedRelation: "reading_goals";
            referencedColumns: ["id"];
          },
        ];
      };
      reminders: {
        Row: {
          completed_at: string | null;
          course_code: string | null;
          created_at: string;
          due_at: string;
          id: string;
          kind: Database["public"]["Enums"]["reminder_kind"];
          notes: string | null;
          priority: Database["public"]["Enums"]["priority_level"];
          repeat: Database["public"]["Enums"]["reminder_repeat"];
          snoozed_until: string | null;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          completed_at?: string | null;
          course_code?: string | null;
          created_at?: string;
          due_at: string;
          id?: string;
          kind?: Database["public"]["Enums"]["reminder_kind"];
          notes?: string | null;
          priority?: Database["public"]["Enums"]["priority_level"];
          repeat?: Database["public"]["Enums"]["reminder_repeat"];
          snoozed_until?: string | null;
          title: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          completed_at?: string | null;
          course_code?: string | null;
          created_at?: string;
          due_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["reminder_kind"];
          notes?: string | null;
          priority?: Database["public"]["Enums"]["priority_level"];
          repeat?: Database["public"]["Enums"]["reminder_repeat"];
          snoozed_until?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      timetable_entries: {
        Row: {
          color: string;
          course_code: string;
          course_id: string | null;
          created_at: string;
          day_of_week: number;
          end_time: string;
          id: string;
          kind: Database["public"]["Enums"]["entry_kind"];
          lecturer: string | null;
          one_off_date: string | null;
          repeat: Database["public"]["Enums"]["repeat_kind"];
          start_time: string;
          title: string | null;
          updated_at: string;
          user_id: string;
          venue: string | null;
        };
        Insert: {
          color?: string;
          course_code: string;
          course_id?: string | null;
          created_at?: string;
          day_of_week: number;
          end_time: string;
          id?: string;
          kind?: Database["public"]["Enums"]["entry_kind"];
          lecturer?: string | null;
          one_off_date?: string | null;
          repeat?: Database["public"]["Enums"]["repeat_kind"];
          start_time: string;
          title?: string | null;
          updated_at?: string;
          user_id?: string;
          venue?: string | null;
        };
        Update: {
          color?: string;
          course_code?: string;
          course_id?: string | null;
          created_at?: string;
          day_of_week?: number;
          end_time?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["entry_kind"];
          lecturer?: string | null;
          one_off_date?: string | null;
          repeat?: Database["public"]["Enums"]["repeat_kind"];
          start_time?: string;
          title?: string | null;
          updated_at?: string;
          user_id?: string;
          venue?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "timetable_entries_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
        ];
      };
      user_reports: {
        Row: {
          admin_notes: string | null;
          category: string;
          created_at: string;
          details: string;
          id: string;
          status: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          admin_notes?: string | null;
          category: string;
          created_at?: string;
          details: string;
          id?: string;
          status?: string;
          title: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          admin_notes?: string | null;
          category?: string;
          created_at?: string;
          details?: string;
          id?: string;
          status?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      clock_in_reading_session: {
        Args: { p_goal_id: string };
        Returns: string;
      };
      clock_out_reading_session: {
        Args: { p_session_id: string };
        Returns: string;
      };
      complete_reading_session: {
        Args: { p_session_id: string };
        Returns: string;
      };
      get_streak_leaderboard: {
        Args: Record<PropertyKey, never>;
        Returns: {
          best_streak: number;
          current_streak: number;
          display_name: string;
        }[];
      };
    };
    Enums: {
      entry_kind: "class" | "lab" | "tutorial" | "study";
      priority_level: "low" | "medium" | "high";
      reminder_kind: "assignment" | "test" | "exam" | "deadline" | "custom";
      reminder_repeat: "none" | "daily" | "weekly";
      repeat_kind: "weekly" | "once";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      entry_kind: ["class", "lab", "tutorial", "study"],
      priority_level: ["low", "medium", "high"],
      reminder_kind: ["assignment", "test", "exam", "deadline", "custom"],
      reminder_repeat: ["none", "daily", "weekly"],
      repeat_kind: ["weekly", "once"],
    },
  },
} as const;
