import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Mirrors supabase/schema.sql. Regenerate with the Supabase CLI
// (`supabase gen types typescript`) once the schema is applied.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          username: string | null
          avatar_url: string | null
          created_at: string
          updated_at: string
        }
        Insert: { id: string; username?: string | null; avatar_url?: string | null; created_at?: string; updated_at?: string }
        Update: { id?: string; username?: string | null; avatar_url?: string | null; created_at?: string; updated_at?: string }
        Relationships: []
      }
      habits: {
        Row: {
          id: string
          user_id: string
          name: string
          icon: string | null
          color: string | null
          frequency: string
          archived: boolean
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          icon?: string | null
          color?: string | null
          frequency?: string
          archived?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          icon?: string | null
          color?: string | null
          frequency?: string
          archived?: boolean
          created_at?: string
        }
        Relationships: []
      }
      habit_logs: {
        Row: {
          id: string
          habit_id: string
          user_id: string
          completed_on: string
          note: string | null
          created_at: string
        }
        Insert: { id?: string; habit_id: string; user_id: string; completed_on: string; note?: string | null; created_at?: string }
        Update: { id?: string; habit_id?: string; user_id?: string; completed_on?: string; note?: string | null; created_at?: string }
        Relationships: []
      }
      focus_sessions: {
        Row: {
          id: string
          user_id: string
          habit_id: string | null
          duration_minutes: number
          started_at: string
          completed: boolean
        }
        Insert: {
          id?: string
          user_id: string
          habit_id?: string | null
          duration_minutes: number
          started_at?: string
          completed?: boolean
        }
        Update: {
          id?: string
          user_id?: string
          habit_id?: string | null
          duration_minutes?: number
          started_at?: string
          completed?: boolean
        }
        Relationships: []
      }
      daily_logs: {
        Row: {
          id: string
          user_id: string
          log_date: string
          water_count: number
          sleep_hours: number
          non_negotiables: Json
          damage_report: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          log_date?: string
          water_count?: number
          sleep_hours?: number
          non_negotiables?: Json
          damage_report?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          log_date?: string
          water_count?: number
          sleep_hours?: number
          non_negotiables?: Json
          damage_report?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      quit_streaks: {
        Row: {
          id: string
          user_id: string
          name: string
          slip_count: number
          last_reset_at: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          slip_count?: number
          last_reset_at?: string
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          slip_count?: number
          last_reset_at?: string
          created_at?: string
        }
        Relationships: []
      }
      life_wheel: {
        Row: {
          id: string
          user_id: string
          mind: number
          body: number
          craft: number
          money: number
          discipline: number
          peace: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          mind?: number
          body?: number
          craft?: number
          money?: number
          discipline?: number
          peace?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          mind?: number
          body?: number
          craft?: number
          money?: number
          discipline?: number
          peace?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      focus_nodes: {
        Row: {
          id: string
          user_id: string
          parent_id: string | null
          label: string
          completed: boolean
          position: number
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          parent_id?: string | null
          label: string
          completed?: boolean
          position?: number
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          parent_id?: string | null
          label?: string
          completed?: boolean
          position?: number
          created_at?: string
        }
        Relationships: []
      }
      time_blocks: {
        Row: {
          id: string
          user_id: string
          title: string
          day_of_week: number
          start_hour: number
          duration_hours: number
          category: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          title: string
          day_of_week: number
          start_hour: number
          duration_hours?: number
          category?: string
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          day_of_week?: number
          start_hour?: number
          duration_hours?: number
          category?: string
          created_at?: string
        }
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: { [_ in never]: never }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

// Type alias for the typed Supabase client
export type TypedSupabaseClient = SupabaseClient<Database>

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/**
 * True when both Supabase env vars are present, so the app can show a
 * setup screen instead of crashing on an invalid client.
 */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

// Create a Supabase client that is fully typed with the Database schema.
// Use `as any` to bypass TypeScript's strict inference when placeholder
// credentials are used. The Database types are preserved for IntelliSense.
export const supabase = createClient<Database>(
  supabaseUrl ?? 'https://placeholder.supabase.co',
  supabaseAnonKey ?? 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
) as any as SupabaseClient<Database>
