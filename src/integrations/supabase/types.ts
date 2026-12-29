export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      achievements: {
        Row: {
          category: string;
          description: string;
          icon: string;
          id: string;
          metric: string;
          name: string;
          reward_eggs: number;
          sort: number;
          threshold: number;
        };
        Insert: {
          category: string;
          description: string;
          icon: string;
          id: string;
          metric: string;
          name: string;
          reward_eggs?: number;
          sort?: number;
          threshold: number;
        };
        Update: {
          category?: string;
          description?: string;
          icon?: string;
          id?: string;
          metric?: string;
          name?: string;
          reward_eggs?: number;
          sort?: number;
          threshold?: number;
        };
        Relationships: [];
      };
      bookmarks: {
        Row: {
          book_id: number;
          created_at: string;
          id: string;
          label: string | null;
          page: number;
          title: string;
          user_id: string;
        };
        Insert: {
          book_id: number;
          created_at?: string;
          id?: string;
          label?: string | null;
          page: number;
          title: string;
          user_id: string;
        };
        Update: {
          book_id?: number;
          created_at?: string;
          id?: string;
          label?: string | null;
          page?: number;
          title?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      collectibles: {
        Row: {
          cost_energy: number;
          description: string;
          id: string;
          kind: string;
          name: string;
          sort: number;
        };
        Insert: {
          cost_energy?: number;
          description: string;
          id: string;
          kind: string;
          name: string;
          sort?: number;
        };
        Update: {
          cost_energy?: number;
          description?: string;
          id?: string;
          kind?: string;
          name?: string;
          sort?: number;
        };
        Relationships: [];
      };
      dinosaur_inventory: {
        Row: {
          acquired_at: string;
          collectible_id: string;
          user_id: string;
        };
        Insert: {
          acquired_at?: string;
          collectible_id: string;
          user_id: string;
        };
        Update: {
          acquired_at?: string;
          collectible_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "dinosaur_inventory_collectible_id_fkey";
            columns: ["collectible_id"];
            isOneToOne: false;
            referencedRelation: "collectibles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          active_dinosaur_id: string | null;
          created_at: string;
          display_name: string;
          eggs: number;
          energy: number;
          id: string;
          onboarded: boolean;
          preferred_language: string;
          total_eggs_earned: number;
          updated_at: string;
          xp: number;
        };
        Insert: {
          active_dinosaur_id?: string | null;
          created_at?: string;
          display_name?: string;
          eggs?: number;
          energy?: number;
          id: string;
          onboarded?: boolean;
          preferred_language?: string;
          total_eggs_earned?: number;
          updated_at?: string;
          xp?: number;
        };
        Update: {
          active_dinosaur_id?: string | null;
          created_at?: string;
          display_name?: string;
          eggs?: number;
          energy?: number;
          id?: string;
          onboarded?: boolean;
          preferred_language?: string;
          total_eggs_earned?: number;
          updated_at?: string;
          xp?: number;
        };
        Relationships: [];
      };
      reading_progress: {
        Row: {
          authors: string | null;
          book_id: number;
          completed_at: string | null;
          cover_url: string | null;
          last_read_at: string;
          page: number;
          percent: number;
          title: string;
          total_pages: number;
          user_id: string;
        };
        Insert: {
          authors?: string | null;
          book_id: number;
          completed_at?: string | null;
          cover_url?: string | null;
          last_read_at?: string;
          page?: number;
          percent?: number;
          title: string;
          total_pages?: number;
          user_id: string;
        };
        Update: {
          authors?: string | null;
          book_id?: number;
          completed_at?: string | null;
          cover_url?: string | null;
          last_read_at?: string;
          page?: number;
          percent?: number;
          title?: string;
          total_pages?: number;
          user_id?: string;
        };
        Relationships: [];
      };
      reading_sessions: {
        Row: {
          active_seconds: number;
          book_id: number;
          eggs_awarded: number;
          ended_at: string | null;
          genre: string | null;
          id: string;
          pages_read: number;
          started_at: string;
          user_id: string;
          verified: boolean;
        };
        Insert: {
          active_seconds?: number;
          book_id: number;
          eggs_awarded?: number;
          ended_at?: string | null;
          genre?: string | null;
          id?: string;
          pages_read?: number;
          started_at?: string;
          user_id: string;
          verified?: boolean;
        };
        Update: {
          active_seconds?: number;
          book_id?: number;
          eggs_awarded?: number;
          ended_at?: string | null;
          genre?: string | null;
          id?: string;
          pages_read?: number;
          started_at?: string;
          user_id?: string;
          verified?: boolean;
        };
        Relationships: [];
      };
      reading_streaks: {
        Row: {
          current_streak: number;
          last_read_date: string | null;
          longest_streak: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          current_streak?: number;
          last_read_date?: string | null;
          longest_streak?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          current_streak?: number;
          last_read_date?: string | null;
          longest_streak?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      reward_rules: {
        Row: {
          description: string;
          key: string;
          value: number;
        };
        Insert: {
          description: string;
          key: string;
          value: number;
        };
        Update: {
          description?: string;
          key?: string;
          value?: number;
        };
        Relationships: [];
      };
      reward_transactions: {
        Row: {
          amount: number;
          created_at: string;
          currency: string;
          id: string;
          reason: string;
          ref: string;
          user_id: string;
        };
        Insert: {
          amount: number;
          created_at?: string;
          currency: string;
          id?: string;
          reason: string;
          ref: string;
          user_id: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          currency?: string;
          id?: string;
          reason?: string;
          ref?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      user_achievements: {
        Row: {
          achievement_id: string;
          earned_at: string;
          user_id: string;
        };
        Insert: {
          achievement_id: string;
          earned_at?: string;
          user_id: string;
        };
        Update: {
          achievement_id?: string;
          earned_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_achievements_achievement_id_fkey";
            columns: ["achievement_id"];
            isOneToOne: false;
            referencedRelation: "achievements";
            referencedColumns: ["id"];
          },
        ];
      };
      user_books: {
        Row: {
          authors: string | null;
          book_id: number;
          cover_url: string | null;
          created_at: string;
          id: string;
          status: string;
          subjects: string[];
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          authors?: string | null;
          book_id: number;
          cover_url?: string | null;
          created_at?: string;
          id?: string;
          status?: string;
          subjects?: string[];
          title: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          authors?: string | null;
          book_id?: number;
          cover_url?: string | null;
          created_at?: string;
          id?: string;
          status?: string;
          subjects?: string[];
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      user_dinosaurs: {
        Row: {
          created_at: string;
          id: string;
          nickname: string;
          skin_id: string | null;
          species_id: string;
          user_id: string;
          xp: number;
        };
        Insert: {
          created_at?: string;
          id?: string;
          nickname?: string;
          skin_id?: string | null;
          species_id: string;
          user_id: string;
          xp?: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          nickname?: string;
          skin_id?: string | null;
          species_id?: string;
          user_id?: string;
          xp?: number;
        };
        Relationships: [
          {
            foreignKeyName: "user_dinosaurs_skin_id_fkey";
            columns: ["skin_id"];
            isOneToOne: false;
            referencedRelation: "collectibles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_dinosaurs_species_id_fkey";
            columns: ["species_id"];
            isOneToOne: false;
            referencedRelation: "collectibles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      _award: {
        Args: {
          p_amount: number;
          p_currency: string;
          p_reason: string;
          p_ref: string;
          p_user: string;
        };
        Returns: boolean;
      };
      _check_achievements: { Args: { p_user: string }; Returns: Json };
      _rule: { Args: { k: string }; Returns: number };
      _update_streak: { Args: { p_user: string }; Returns: number };
      complete_book: { Args: { p_book_id: number }; Returns: Json };
      complete_quiz: {
        Args: {
          p_book_id: number;
          p_correct: number;
          p_quiz_ref: string;
          p_total: number;
        };
        Returns: Json;
      };
      convert_eggs: { Args: { p_eggs: number }; Returns: Json };
      equip_skin: {
        Args: { p_dinosaur_id: string; p_skin_id: string };
        Returns: undefined;
      };
      feed_dinosaur: { Args: { p_energy: number }; Returns: Json };
      finish_reading_session: {
        Args: {
          p_active_seconds: number;
          p_pages_read: number;
          p_session_id: string;
        };
        Returns: Json;
      };
      set_active_dinosaur: {
        Args: { p_dinosaur_id: string };
        Returns: undefined;
      };
      start_reading_session: {
        Args: { p_book_id: number; p_genre: string };
        Returns: string;
      };
      unlock_collectible: { Args: { p_collectible_id: string }; Returns: Json };
    };
    Enums: {
      [_ in never]: never;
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
    Enums: {},
  },
} as const;
